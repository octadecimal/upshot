import { statusSlices, type ConfirmedMerges, type DefaultPlanHistory, type PlanInfo } from "../../server/plan-tools/index.ts";
import { patternsOverlap } from "../../shared/path-patterns.ts";

import type { BuildOrder, BuildRecord } from "./order-schema.ts";

type Row = BuildOrder["slices"][number];
type MergeEdge = BuildOrder["mergeOrder"][number];

function reasonsFor(row: Row, picked: ReadonlySet<string>, own: ReadonlySet<string>, gate: string | null): string[] {
  const reasons: string[] = [];
  if (gate !== null) reasons.push(`gate: ${gate}`);
  if (row.state === "in progress" && !own.has(row.ref)) reasons.push("in progress under another build or ownership unconfirmed");
  if (row.state === "merged" || row.state === "not kept" || row.state === "superseded") reasons.push(row.state);
  for (const dep of row.dependsOn) {
    if (dep.resolved) continue;
    if (dep.target === null) reasons.push(`unresolved dependency: ${dep.text}`);
    else if (!picked.has(dep.target)) reasons.push(`dependency not picked: ${dep.target}`);
  }
  return reasons;
}

function topologicalWaves(nodes: readonly string[], edges: readonly MergeEdge[], blocked = new Set<string>()) {
  const prerequisites = new Map<string, string[]>();
  for (const { before, after } of edges) {
    const previous = prerequisites.get(after) ?? [];
    previous.push(before);
    prerequisites.set(after, previous);
  }
  const remaining = new Set(nodes);
  const waves: string[][] = [];
  while (remaining.size > 0) {
    const wave = [...remaining].filter((ref) =>
      prerequisites.get(ref)?.every((before) => !remaining.has(before) && !blocked.has(before)) ?? true);
    if (wave.length === 0) break;
    for (const ref of wave) remaining.delete(ref);
    waves.push(wave);
  }
  return { waves, remaining };
}

function pendingDependencies(row: Row) {
  return new Set(row.dependsOn.flatMap((dep) => !dep.resolved && dep.target !== null ? [dep.target] : []));
}

function inCycle(row: Row, pending: ReadonlyMap<string, Row>): boolean {
  const reachable = new Set(pendingDependencies(row));
  for (const ref of reachable) {
    if (ref === row.ref) return true;
    const next = pending.get(ref);
    if (next === undefined) continue;
    for (const dependency of pendingDependencies(next)) reachable.add(dependency);
  }
  return false;
}

function pairOverlap(first: Row, second: Row): BuildOrder["overlaps"][number] {
  const pair = { first: first.ref, second: second.ref };
  if (first.touches === null || second.touches === null) return { ...pair, status: "unknown" };
  const paths: [string, string][] = [];
  for (const a of first.touches) {
    for (const b of second.touches) {
      if (patternsOverlap(a, b)) paths.push([a, b]);
    }
  }
  return paths.length > 0 ? { ...pair, status: "shared", paths } : { ...pair, status: "none" };
}

export function planBuild(
  plans: readonly PlanInfo[], selectors: readonly string[], record: BuildRecord, history: DefaultPlanHistory | null,
  confirmed: ConfirmedMerges = new Map(),
): BuildOrder {
  const query = { dependencyTargets: true, history, confirmed };
  const allRows = statusSlices(plans, undefined, query) ?? [];
  const byRef = new Map(allRows.map((row) => [row.slice.ref, row]));
  // An earlier pick of this run: already running, or still authorized or queued.
  const earlier = new Set(record.inProgress.filter((ref) => {
    const row = byRef.get(ref);
    return row !== undefined && ["proposed", "authorized", "in progress"].includes(row.evidence.state) && row.historyBlocker === null;
  }));
  const own = new Set([...earlier].filter((ref) => byRef.get(ref)?.evidence.state === "in progress"));
  const picked = new Set<string>();
  for (const selector of selectors) {
    const rows = statusSlices(plans, selector, query);
    if (rows === undefined) throw new Error(`Unknown plan or slice: ${selector}.`);
    for (const row of rows) picked.add(row.slice.ref);
  }
  const explicit = new Set(picked);
  const considered = new Set(picked);
  for (const ref of considered) {
    for (const dep of byRef.get(ref)?.dependsOn ?? []) {
      if (dep.resolved || typeof dep.target !== "string") continue;
      considered.add(dep.target);
      if (earlier.has(dep.target)) picked.add(dep.target);
    }
  }
  const slices: Row[] = allRows.flatMap(({ plan, slice, dependsOn, evidence, historyBlocker }) => {
    if (!considered.has(slice.ref)) return [];
    // The coordinator's record wins over the plan where it names paths.
    const recorded = record.touches[slice.ref];
    const touches = recorded?.length ? recorded : slice.touches;
    const row: Row = {
      ref: slice.ref, id: slice.id, heading: slice.heading, anchor: slice.anchor, path: `docs/plans/${plan}`,
      state: evidence.state, merge: slice.merge ?? "after testing",
      disposition: own.has(slice.ref) ? "running" : "scheduled",
      reasons: [], touches: touches?.length ? [...new Set(touches)] : null, planTouches: slice.touches ?? null,
      dependsOn: dependsOn.map(({ text, target, resolved }) => ({ text, target: target ?? null, resolved })),
    };
    row.reasons = reasonsFor(row, picked, own, slice.gates);
    if (historyBlocker !== null) row.reasons.unshift(historyBlocker);
    if (!picked.has(row.ref)) row.reasons.unshift("prerequisite not picked");
    return [row];
  });
  const dependencyEdges = slices.flatMap((row) => Array.from(pendingDependencies(row),
    (before): MergeEdge => ({ before, after: row.ref, reason: "dependency" })));
  // Treat external and initially blocked prerequisites as nodes that cannot run.
  const scheduled = slices.filter((row) => row.reasons.length === 0);
  const blockedRefs = new Set(slices.filter((row) => row.reasons.length > 0).map((row) => row.ref));
  const { waves: possibleWaves, remaining } = topologicalWaves(
    scheduled.map((row) => row.ref), dependencyEdges, blockedRefs,
  );
  const cyclicOrWaiting = new Map(scheduled.filter((row) => remaining.has(row.ref)).map((row) => [row.ref, row]));
  const ordered = new Map(slices.map((row) => [row.ref, row]));
  const viable = new Set(possibleWaves.flat());
  // An earlier pick only participates if a viable explicit pick still needs it.
  const scheduledRefs = new Set([...explicit].filter((ref) => viable.has(ref)));
  for (const ref of scheduledRefs) {
    const row = ordered.get(ref);
    if (row === undefined) continue;
    for (const dependency of pendingDependencies(row)) if (viable.has(dependency)) scheduledRefs.add(dependency);
  }
  const dependencyWaves = possibleWaves.map((wave) => wave.filter((ref) => scheduledRefs.has(ref))).filter((wave) => wave.length > 0);
  for (const row of slices) {
    if (scheduledRefs.has(row.ref)) continue;
    row.disposition = "excluded";
    if (viable.has(row.ref)) row.reasons.push("only needed by excluded slices");
    if (row.reasons.length === 0 && inCycle(row, cyclicOrWaiting)) row.reasons.push("dependency cycle");
    for (const ref of pendingDependencies(row)) {
      if (picked.has(ref) && !scheduledRefs.has(ref)) row.reasons.push(`waits on excluded ${ref}`);
    }
  }

  const overlaps: BuildOrder["overlaps"] = [];
  const mergeOrder = dependencyEdges.filter(({ before, after }) => scheduledRefs.has(before) && scheduledRefs.has(after));
  // Orient shared-path edges in dependency order so they cannot introduce a cycle.
  const order = dependencyWaves.flatMap((wave) => [
    ...wave.filter((ref) => own.has(ref)),
    ...wave.filter((ref) => !own.has(ref)),
  ]);
  for (const [index, ref] of order.entries()) {
    const first = ordered.get(ref);
    if (first === undefined) continue;
    for (const later of order.slice(index + 1)) {
      const second = ordered.get(later);
      if (second === undefined) continue;
      const pair = pairOverlap(first, second);
      overlaps.push(pair);
      if (pair.status === "shared") mergeOrder.push({ before: ref, after: later, reason: "shared paths" });
    }
  }
  const { waves } = topologicalWaves(order, mergeOrder);
  return {
    version: 1, ...(confirmed.size > 0 ? { confirmed: Object.fromEntries(confirmed) } : {}),
    slices, dependencyWaves, waves, overlaps, mergeOrder,
  };
}
