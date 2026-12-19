import type { Slice, Task } from "../project.ts";
import { isClosed, phaseOf, type Segment, type WaitsFor } from "./segments.ts";
import { isRunning, isSession } from "./work.ts";

/** How far a slice is now. `in-progress` is work without a current phase, and `closed` a slice that will not be built. */
export type SliceStage = "not-started" | "planning" | "implementation" | "review" | "waiting" | "failed" | "merged" | "closed" | "in-progress";

export interface StageNow {
  stage: SliceStage;
  /** When this phase began, or `null` when the stage is no phase or nobody knows. */
  since: number | null;
  waitsFor: WaitsFor;
}

const ORDER = ["review", "implementation", "planning"] as const;

/** A phase is current only while a task works on it, or while the slice waits. */
export function stageOf(slice: Slice, tasks: readonly Task[], segments: readonly Segment[]): StageNow {
  const only = (stage: SliceStage): StageNow => ({ stage, since: null, waitsFor: null });
  if (slice.state === "merged") return only("merged");
  if (isClosed(slice)) return only("closed");
  const last = segments.at(-1);
  if (last?.to === Infinity && last.phase !== "merged") return { stage: last.phase, since: last.from, waitsFor: last.waitsFor };
  const running = new Set(tasks.filter((task) => isRunning(task) && !isSession(task)).map(phaseOf));
  const untimed = ORDER.find((phase) => running.has(phase));
  if (untimed !== undefined) return only(untimed);
  if (slice.state === "proposed") return only("not-started");
  if (last?.phase === "failed") return only("failed");
  return only(slice.state === "in progress" || segments.length > 0 ? "in-progress" : "not-started");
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
