import type { AvailableProject, ProjectSection, Task } from "../../shared/project.ts";
import { bindingWindow, type QuotaPool } from "../../shared/quota.ts";
import { isRunning, modelName, type Provider, providerOf, spanOf } from "../../shared/timeline/index.ts";

/** What runs now, as far as Upshot knows: a task whose last report is recent. */
export function runningTasks(projects: readonly ProjectSection[]): Task[] {
  return projects.flatMap((project) => project.state === "available" ? project.tasks.filter(isRunning) : []);
}

/** A model's name for people, also when a task did not say which one it uses. */
export function nameOf(model: string | null): string {
  const name = modelName(model ?? "");
  return name === "" ? "Unknown model" : name;
}

export interface Allocation {
  model: string | null;
  name: string;
  provider: Provider;
  count: number;
  /** What is left of the tightest limit that its tasks use, in percent. `null` means that there is no reading, which is not the same as none left. */
  left: number | null;
  isStale: boolean;
}

/** How many tasks each model runs now, with the most used model first. */
export function allocation(tasks: readonly Task[], pools: readonly QuotaPool[]): Allocation[] {
  const byModel = Map.groupBy(tasks, ({ model }) => model);
  return [...byModel].map(([model, own]): Allocation => {
    const used = new Set(own.flatMap(({ poolIds }) => poolIds));
    const tightest = pools.filter(({ id }) => used.has(id))
      .flatMap((pool) => bindingWindow(pool) ?? [])
      .filter(({ unit }) => unit === "%" || unit === "percent")
      .sort((a, b) => (a.remaining ?? 0) - (b.remaining ?? 0))[0];
    const [first] = own;
    return {
      model, count: own.length, name: nameOf(model), provider: first === undefined ? "other" : providerOf(first),
      left: tightest?.remaining ?? null, isStale: tightest?.stale ?? false,
    };
  }).sort((a, b) => b.count - a.count);
}

/** Whether Upshot knows all that happens in a project, and if not, what is missing. */
export function coverageOf({ sources, activeCount }: AvailableProject): { isComplete: boolean; gaps: string[] } {
  const gaps: string[] = [];
  if (sources.plans === "partial") gaps.push("Some plans could not be read");
  else if (sources.plans === "stale") gaps.push("The plans are from an earlier read");
  else if (sources.plans === "unavailable" && !sources.noPlans) gaps.push("The plans could not be read");
  if (sources.assignments === "stale") gaps.push("The last word about its tasks is old");
  else if (sources.assignments === "unavailable") gaps.push("No task has reported yet");
  else if (sources.assignments === "partial" || activeCount.coverage === "incomplete") gaps.push("More tasks may be running than Upshot knows of");
  return { isComplete: gaps.length === 0, gaps };
}

/** How many linked worktrees a project has and how many of them hold changes, or null when it has none. */
export function worktreeSummary({ worktrees, sources }: AvailableProject): { count: string; changed: number } | null {
  const { length } = worktrees;
  if (length === 0) return null;
  const isCut = sources.worktreesTotal !== null && sources.worktreesTotal > length;
  return { count: isCut ? `${String(length)} of ${String(sources.worktreesTotal)}` : String(length), changed: worktrees.filter(({ dirty }) => dirty === true).length };
}

export const RECENT_HOURS = 2;
const RECENT = RECENT_HOURS * 60 * 60_000;

/** When one task ran, in percent of the recent time. */
export interface Span {
  role: Task["role"];
  from: number;
  to: number;
}

/** A project's last two hours: a lane for each slice that was worked on, and one for each session without a slice. */
export function recentWork({ tasks }: AvailableProject, now: number): Span[][] {
  const start = now - RECENT;
  const lanes = new Map<string, Span[]>();
  for (const task of tasks) {
    const { id, sliceRef, role } = task;
    const span = spanOf(task);
    if (span === null) continue;
    const from = Math.max(start, span.from);
    const to = Math.min(now, span.to);
    if (to <= from) continue;
    const lane = lanes.get(sliceRef ?? id) ?? [];
    lanes.set(sliceRef ?? id, lane);
    lane.push({ role, from: 100 * (from - start) / RECENT, to: 100 * (to - start) / RECENT });
  }
  const starts = (lane: readonly Span[]) => Math.min(...lane.map(({ from }) => from));
  return [...lanes.values()].sort((a, b) => starts(a) - starts(b));
}
