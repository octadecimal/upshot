import type { Slice, SliceReport, Task } from "../project.ts";
import { isClosed, phaseOf, type Segment, type WaitsFor } from "./segments.ts";
import { isRunning, isSession, timeOf } from "./work.ts";

/** How far a slice is now. `unknown` is work without a current phase, and `closed` a slice that will not be built. */
export type SliceStage = "not-started" | "planning" | "implementation" | "review" | "waiting" | "failed" | "merged" | "closed" | "unknown" | "queued";

export interface StageNow {
  stage: SliceStage;
  /** When this phase began, or `null` when the stage is no phase or nobody knows. */
  since: number | null;
  waitsFor: WaitsFor;
}

const ORDER = ["implementation", "review", "planning"] as const;

/** A phase is current only while a task works on it, or while the slice waits. */
export function stageOf(slice: Slice, tasks: readonly Task[], segments: readonly Segment[], reports: readonly SliceReport[] = []): StageNow {
  const only = (stage: SliceStage): StageNow => ({ stage, since: null, waitsFor: null });
  if (slice.state === "merged") return only("merged");
  if (isClosed(slice)) return only("closed");
  const last = segments.at(-1);
  const open = last?.to === Infinity ? last : undefined;
  if (open?.phase === "waiting") return { stage: "waiting", since: open.from, waitsFor: open.waitsFor };
  const running = new Set(tasks.filter((task) => isRunning(task) && !isSession(task)).map(phaseOf));
  const phase = ORDER.find((role) => running.has(role));
  if (phase !== undefined) return { ...only(phase), since: open?.phase === phase ? open.from : null };
  if (slice.state === "proposed") return only("not-started");
  if (open?.phase === "queued") return { ...only("queued"), since: open.from };
  // Task IDs can change on retry. Compare events across the whole slice.
  const transition = reports.at(-1);
  let latest = transition?.at ?? -Infinity;
  let failure = !tasks.length && last?.phase === "failed" ? last.to : -Infinity;
  for (const task of tasks) {
    if (isSession(task)) continue;
    const at = timeOf(task.endedAt ?? task.reportedAt ?? task.startedAt);
    if (at === null) continue;
    if (task.state === "failed") failure = Math.max(failure, at);
    else latest = Math.max(latest, at);
  }
  if (failure > latest) return { ...only("failed"), since: failure };
  if (transition?.state === "reset" && latest === transition.at) return only("not-started");
  return only(slice.state === "in progress" || segments.length > 0 ? "unknown" : "not-started");
}

/** A slice with one task that repeats its title needs no row for that task. */
export function showsTasks({ title }: Pick<Slice, "title">, tasks: readonly Task[]): boolean {
  const own = tasks.filter((task) => !isSession(task));
  return own.length > 1 || own.some((task) => task.title !== title);
}

/** The one task that its slice's row stands for, or `null` when the tasks have rows of their own or there are none. */
export function foldedTask(slice: Pick<Slice, "title">, tasks: readonly Task[]): Task | null {
  return showsTasks(slice, tasks) ? null : tasks[0] ?? null;
}
