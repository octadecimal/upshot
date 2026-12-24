import { readFileSync as readTemplate } from "node:fs";
import { parseArgs } from "node:util";
import { join } from 'node:path';

import { checkPlanDocs, loadPlans, parsePlans, readDefaultPlanHistory, sliceFields, statusSlices, type ResolvedDependency } from '../plan-tools/index.ts';
import { errorMessage } from './input.ts';
import { pluginRoot } from './layout.ts';
import { parseAuthorizedOnUtc, prSetKey, type PlanHistory } from './plan-history.ts';
import { sliceViewCode } from "./slice-view-code.ts";
import type { LoadedPlans } from './plan-source.ts';

const template = join(pluginRoot, 'tools', 'dashboard', 'slice-browser.html');
const assets = join(pluginRoot, 'assets', 'slice-browser');

interface SliceOptions {
  project?: string | undefined;
  githubRepo?: string | undefined;
  history?: { plans: Map<string, PlanHistory> } | null | undefined;
}
interface SliceCompletion {
  state: string;
  mergedAt: string | null;
}
export type SliceSnapshot = ReturnType<typeof buildSliceSnapshot>;

interface GraphSlice {
  ref: string;
  dependsOn: readonly { target?: string | null | undefined; resolved: boolean }[];
}

export function earliestIso(values: readonly unknown[]) {
  let bestMs = Infinity;
  let bestIso = null;
  for (const value of values) {
    if (typeof value !== "string" || !value) continue;
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) continue;
    if (ms < bestMs) {
      bestMs = ms;
      bestIso = new Date(ms).toISOString();
    }
  }
  return bestIso;
}

export function latestIso(values: readonly unknown[]) {
  let bestMs = -Infinity;
  let bestIso = null;
  for (const value of values) {
    if (typeof value !== "string" || !value) continue;
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) continue;
    if (ms > bestMs) {
      bestMs = ms;
      bestIso = new Date(ms).toISOString();
    }
  }
  return bestIso;
}

export function computePlanCompletedAt(planState: unknown, planSlices: readonly SliceCompletion[], planHist: PlanHistory | null = null) {
  if (!planHist || typeof planHist !== "object") return null;
  if (
    planState === "complete"
    && planHist.anchorState === "complete"
    && typeof planHist.completedAt === "string"
    && planHist.completedAt
  ) {
    return planHist.completedAt;
  }
  if (planState === "superseded") return null;
  const mergedSlices = planSlices.filter((slice) => slice.state === "merged");
  if (mergedSlices.length === 0) return null;
  const activeOrMerged = planSlices.filter((slice) => slice.state !== "not kept" && slice.state !== "superseded");
  if (activeOrMerged.length !== mergedSlices.length) return null;
  if (!mergedSlices.every((slice) => typeof slice.mergedAt === "string" && slice.mergedAt.length > 0)) {
    return null;
  }
  if (typeof planHist.anchorAllMergedAt !== "string" || !planHist.anchorAllMergedAt) {
    return null;
  }
  return latestIso([...mergedSlices.map((slice) => slice.mergedAt), planHist.anchorAllMergedAt]);
}

function describeSlice(lines: readonly string[], line: number) {
  const body = [];
  let afterFields = false;
  for (let index = line - 1; index < lines.length; index += 1) {
    const text = lines[index];
    if (text === undefined || /^#{1,3}\s/.test(text)) break;
    if (text.trim() === "") afterFields = true;
    if (afterFields) body.push(text);
  }
  const paragraphs = body.join("\n").trim().split(/\n\s*\n/);
  const outcome = paragraphs.find((paragraph) => paragraph.startsWith("**Outcome**"));
  return (outcome ?? paragraphs.find((paragraph) => !/^(Mockup:|Picked for a build)/.test(paragraph)) ?? "")
    .replace(/^\*\*Outcome\*\*\s*/, "")
    .replace(/\s+/g, " ");
}

/** Build one read-only project snapshot from the same parser and readiness query as the plans commands. */
export function buildSliceSnapshot({ indexText, plans, readDeliveryHistory }: LoadedPlans, { project, githubRepo, history }: SliceOptions = {}) {
  if (githubRepo !== undefined && !/^[\w-]+\/[\w.-]+$/.test(githubRepo)) {
    throw new Error("Expected --github-repo OWNER/REPO.");
  }
  const github = githubRepo === undefined ? null : "https://github.com/" + githubRepo;
  const sections = new Map(plans.map(({ name, text }) => [name, text.split(/\r?\n/)]));
  const options = { fields: sliceFields(indexText).fields };
  const parsed = parsePlans(plans, options);
  const deliveryHistory = parsed.some(({ slices }) => slices.length > 0) ? readDeliveryHistory?.() : undefined;
  const slices = (statusSlices(parsed, undefined, {
    dependencyTargets: true, ...(deliveryHistory === undefined ? {} : { history: deliveryHistory }),
  }) ?? []).map((row) => {
    const { id, ref, heading, anchor, authorizedOn, prs, gates, merge } = row.slice;
    const historyState = row.evidence.state;
    const state = historyState === "merged, unconfirmed" ? "merged" : historyState === "reverted" ? "proposed" : historyState;
    const path = "docs/plans/" + row.plan;
    const planHist = history?.plans.get(row.plan) ?? null;
    const sliceHist = planHist?.slices.get(id) ?? null;
    const validPrs = prs.filter((number) => Number.isSafeInteger(number) && number > 0);
    const authorizedAt = state === "proposed"
      ? null
      : (sliceHist?.authorizedAt ?? parseAuthorizedOnUtc(authorizedOn) ?? null);
    const startedAt = state === "proposed"
      ? null
      : (sliceHist?.startedAt ?? null);
    // Use the highest positive integer PR number when a merged slice lists multiple PRs.
    const mergePr = state === "merged" && validPrs.length > 0
      ? Math.max(...validPrs)
      : null;
    const mergedAt = state === "merged" && validPrs.length > 0
      ? (sliceHist?.mergedByPrSet.get(prSetKey(validPrs)) ?? null)
      : null;
    return {
      id, ref, state, authorizedOn, gates, merge, path, anchor, plan: row.plan,
      title: heading.replace(/^(?:Slice \S+|\d+[a-z]?\.)(?:\s*[:—–-])?\s*/, "") || heading,
      summary: describeSlice(sections.get(row.plan) ?? [], row.slice.line),
      planUrl: github === null ? null : github + "/blob/HEAD/docs/plans/" + encodeURIComponent(row.plan) + "#" + encodeURIComponent(anchor),
      prs: prs.map((number) => ({ number, url: github === null ? null : github + "/pull/" + String(number) })),
      dependsOn: row.dependsOn.map((dependency): ResolvedDependency => dependency),
      ready: row.ready,
      authorizedAt,
      startedAt,
      mergedAt,
      mergePr,
    };
  });
  const groups = parsed.map((planInfo) => {
    const { name, state } = planInfo;
    const heading = sections.get(name)?.find((line) => line.startsWith("# "))?.slice(2).trim();
    const title = heading === undefined || heading === "" ? name : heading;
    const planHist = history?.plans.get(name) ?? null;
    const planSlices = slices.filter((slice) => slice.plan === name);
    const planState = state ?? null;
    const startedAt = earliestIso([
      planHist?.createdAt ?? null,
      ...planSlices.flatMap((slice) => [slice.authorizedAt, slice.startedAt]),
    ]);
    const completedAt = computePlanCompletedAt(planState, planSlices, planHist);
    return { name, title, state: planState, startedAt, completedAt, unreadableSlices: planInfo.unreadableSlices };
  });
  return {
    project: project ?? "",
    plans: groups,
    slices,
    problems: checkPlanDocs(indexText, plans, options).problems,
    graph: layoutGraph(slices),
  };
}

/** In finish order, every slice appears after the dependencies reachable from it. */
function finishOrder(refs: string[], adjacency: Map<string, Set<string>>) {
  const seen = new Set();
  const ordered = [];
  for (const start of refs) {
    if (seen.has(start)) continue;
    seen.add(start);
    const stack: [string, SetIterator<string>][] = [[start, (adjacency.get(start) ?? new Set<string>()).values()]];
    while (stack.length) {
      const frame = stack.at(-1);
      if (!frame) break;
      const [ref, next] = frame;
      const step = next.next();
      if (step.done) {
        ordered.push(ref);
        stack.pop();
      } else if (!seen.has(step.value)) {
        seen.add(step.value);
        stack.push([step.value, (adjacency.get(step.value) ?? new Set<string>()).values()]);
      }
    }
  }
  return ordered;
}

function layoutGraph(slices: readonly GraphSlice[]) {
  const refs = slices.map(({ ref }) => ref);
  const forward = new Map(refs.map((ref) => [ref, new Set<string>()]));
  const reverse = new Map(refs.map((ref) => [ref, new Set<string>()]));
  const edges = [];
  for (const slice of slices) {
    for (const { target, resolved } of slice.dependsOn) {
      const outgoing = target == null ? undefined : forward.get(target);
      const incoming = reverse.get(slice.ref);
      if (target == null || !outgoing || !incoming || incoming.has(target)) continue;
      outgoing.add(slice.ref);
      incoming.add(target);
      edges.push({ from: target, to: slice.ref, resolved });
    }
  }

  // Collapse cycles before assigning depth, then keep their member slices individually selectable.
  const owner = new Map<string, number>();
  const components: { members: string[]; depth: number }[] = [];
  for (const ref of finishOrder(refs, forward).reverse()) {
    if (owner.has(ref)) continue;
    const members = [ref];
    const index = components.length;
    components.push({ members, depth: 0 });
    owner.set(ref, index);
    for (const member of members) {
      for (const prior of reverse.get(member) ?? []) {
        if (owner.has(prior)) continue;
        owner.set(prior, index);
        members.push(prior);
      }
    }
  }

  const cycles = [];
  for (const [index, { members, depth }] of components.entries()) {
    if (members.length > 1 || members.some(member => forward.get(member)?.has(member))) cycles.push(members);
    for (const ref of members) {
      for (const next of forward.get(ref) ?? []) {
        const target = owner.get(next);
        const component = target === undefined ? undefined : components[target];
        if (component && target !== index) component.depth = Math.max(component.depth, depth + 1);
      }
    }
  }

  const columns: string[][] = [];
  const independent = [];
  for (const slice of slices) {
    const ref = slice.ref;
    if (reverse.get(ref)?.size === 0 && forward.get(ref)?.size === 0) {
      independent.push(ref);
    } else {
      const index = owner.get(ref);
      const depth = index === undefined ? undefined : components[index]?.depth;
      if (depth === undefined) continue;
      columns[depth] ??= [];
      columns[depth].push(ref);
    }
  }
  return { columns, independent, edges, cycles };
}

/** Embed one snapshot for the existing companion. Escaping prevents data from ending the script element. */
export function renderSliceBrowser(snapshot: unknown) {
  const code = sliceViewCode;
  if (code === null) throw new Error("Build Upshot before rendering the standalone slice browser.");
  const payload = JSON.stringify(snapshot).replace(/[<>&]/g, (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"));
  return readTemplate(template, "utf8")
    .replace("<!-- SLICE_STYLE -->", () => readTemplate(join(assets, "slice-view.css"), "utf8"))
    .replace("<!-- SLICE_VIEW -->", () => code)
    .replace("<!-- SLICE_SNAPSHOT -->", () => payload);
}

export function runSliceBrowser(args: readonly string[], root = process.cwd()) {
  try {
    const { values } = parseArgs({ args: [...args], options: { project: { type: "string" }, "github-repo": { type: "string" } } });
    const loaded = loadPlans(root);
    if ("error" in loaded) throw new Error(loaded.error);
    const snapshot = buildSliceSnapshot(
      { ...loaded, readDeliveryHistory: () => readDefaultPlanHistory(root) },
      { project: values.project, githubRepo: values["github-repo"] },
    );
    return { code: 0, stdout: renderSliceBrowser(snapshot), stderr: "" };
  } catch (error) {
    return { code: 2, stdout: "", stderr: errorMessage(error) + "\nUsage: upshot dashboard slices [--project NAME] [--github-repo OWNER/REPO]" };
  }
}
