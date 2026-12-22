import type { AvailableProject, RecordedTiming, Task } from "../../shared/project.ts";
import type { TimelineProject } from "../../shared/timeline/index.ts";
import { type HistoryCopy, type HistoryEvidence, type HistorySourceStatus, unpackHistory } from "../../shared/timeline-history.ts";

type Plan = AvailableProject["plans"][number];
type Slice = AvailableProject["slices"][number];
const ROLE = { implementation: "Implementation", review: "Review", planning: "Planning", session: "Session", coordinator: "Planning" } as const;
const date = (at: number) => new Date(at).toISOString();

export function recordedTiming({ events }: HistoryEvidence): RecordedTiming {
  const start = events.find(event => event[0] === "start");
  const end = events.find(event => event[0] === "end");
  const samples = events.filter(event => event[0] === "sample" && event[3] === "started");
  const work: RecordedTiming["work"] = [];
  const waits: RecordedTiming["waits"] = [];
  const points: number[] = [];
  if (samples.length === 0 && start && end && start[1] < end[1]) work.push({ from: start[1], to: end[1] });
  for (const [index, event] of events.entries()) {
    const [kind, from] = event;
    if (kind === "sample" && event[3] === "started" && event[2] > from) {
      work.push({ from, to: event[2] });
    } else if (kind === "sample" && event[3] === "pending" && event[2] > from) {
      waits.push({ from, to: event[2], state: "queued" });
    } else if (kind === "transition") {
      const state = event[2];
      if (state === "queued" || state === "dependency" || state === "approval" || state === "ci") {
        const next = events.slice(index + 1).find(next => next[0] === "transition" || next[0] === "start" || next[0] === "end");
        if (next && next[1] > from) waits.push({ from, to: next[1], state });
        else points.push(from);
      } else points.push(from);
    } else points.push(from);
  }
  return { work, waits, points: [...new Set(points)], lastAt: Math.max(...events.map(item => item[0] === "sample" ? item[2] : item[1])),
    outcome: end?.[0] === "end" ? end[2] : null };
}

/** A title belongs to an exact key within this project and the selected reporting sources. */
function titles(rows: readonly HistoryEvidence[], keyOf: (row: HistoryEvidence) => readonly [string, string | null] | null) {
  const known = new Map<string, Set<string>>();
  for (const row of rows) {
    const item = keyOf(row);
    if (!item) continue;
    const [key, title] = item;
    const values = known.get(key) ?? new Set<string>();
    if (title !== null) values.add(title);
    known.set(key, values);
  }
  return known;
}

export function recordedProject(project: AvailableProject, copies: readonly HistoryCopy[], status: readonly HistorySourceStatus[], plan: string | null,
  hasDetails = false): TimelineProject {
  const liveSources = new Map(status.flatMap(row => row.scope === null || row.project !== project.id ? [] : [[row.scope, row.liveSource] as const]));
  const rows = copies.filter(copy => copy.scope.project === project.id).flatMap(({ scope, records }) => unpackHistory(records)
    .filter(row => plan === null || row.plan?.[0] === plan)
    .map(row => ({ row, scope })));
  const evidence = rows.map(({ row }) => row);
  const planTitles = titles(evidence, row => row.plan);
  const sliceTitles = titles(evidence, row => row.plan && row.slice && [row.plan[0] + "/" + row.slice[0], row.slice[1]]);
  const plans = new Map(project.plans.map(row => [row.name, row]));
  const slices = new Map(project.slices.map(row => [row.ref, row]));
  for (const [name, titles] of planTitles) {
    const title = titles.size === 1 ? [...titles][0] ?? name : name;
    const existing = plans.get(name);
    plans.set(name, { ...existing, name, title: hasDetails && existing ? existing.title : title,
      state: existing?.state ?? null, startedAt: null, completedAt: null } satisfies Plan);
  }
  for (const [ref, titles] of sliceTitles) {
    const [name, id] = ref.split("/");
    if (!name || !id) continue;
    const title = titles.size === 1 ? [...titles][0] ?? ref : ref;
    const existing = slices.get(ref);
    slices.set(ref, existing ? { ...existing, title: hasDetails ? existing.title : title } : {
      id, ref, plan: name, title, state: "proposed",
      anchor: "", authorizedOn: null, merge: null, gates: null, dependsOn: [], summary: "",
      url: null, prs: [], ready: false, authorizedAt: null, startedAt: null, mergedAt: null, mergePr: null,
    } satisfies Slice);
  }
  const live = Map.groupBy(project.tasks, task => task.id);
  const matched = new Map<string, Task>();
  const recorded: Task[] = [];
  for (const { row, scope } of rows) {
    const timing = recordedTiming(row);
    const planKey = row.plan?.[0];
    const sliceRef = planKey !== undefined && row.slice ? planKey + "/" + row.slice[0] : null;
    const liveSource = liveSources.get(scope.scope);
    // Exact authenticated grant and attempt. The assignment hash includes its run and retry.
    const liveId = liveSource === undefined ? null : project.id + ":work:" + liveSource + ":" + row.attempt;
    const candidates = liveId === null ? undefined : live.get(liveId);
    const task = candidates?.length === 1 ? candidates[0] : undefined;
    const role = ROLE[row.role];
    if (task && liveId && task.role === role) {
      matched.set(liveId, { ...task, sliceRef: task.sliceRef ?? sliceRef,
        planKey: task.planKey ?? (sliceRef === null ? planKey : undefined), recorded: timing });
      continue;
    }
    const title = row.role === "coordinator" ? "Coordinator transition" : "Recorded " + role.toLowerCase();
    recorded.push({
      id: `recorded:${scope.scope}:${row.run}:${row.attempt}`, title, role, sliceRef,
      planKey: sliceRef === null ? planKey : undefined,
      source: null, active: false, evidence: "stale", state: timing.outcome ?? "started",
      startedAt: null, endedAt: timing.outcome === null ? null : date(row.events.find(event => event[0] === "end")?.[1] ?? timing.lastAt),
      reportedAt: date(timing.lastAt), recorded: timing, reporter: scope.source,
      machine: row.execution === "reporter" ? scope.source : null,
      note: null, noteAt: null, quietSince: null, prOpenedAt: null, ciGreenAt: null,
      harness: null, model: null, subscription: null, rationale: null, learning: null, poolIds: [],
    });
  }
  return { ...project, plans: [...plans.values()], slices: [...slices.values()],
    tasks: [...project.tasks.map(task => matched.get(task.id) ?? task), ...recorded] };
}
