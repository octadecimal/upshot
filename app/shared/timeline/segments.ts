import type { InboxSection } from "../inbox.ts";
import type { AvailableProject, Slice, Task } from "../project.ts";
import { before, isRunning, isSession, MINUTE, modelName, type Provider, providerOf, type Span, spanOf, timeOf } from "./work.ts";

/** What a stretch of a slice's time was. `in-progress` means that the plan says so and no task is recorded. */
export type Phase = "planning" | "implementation" | "review" | "failed" | "waiting" | "merged" | "in-progress";
/** On whom a slice waits: on the person's answer, or on its agent to read the answer. `null` when only a gap shows that it waits. */
export type WaitsFor = "you" | "reply" | null;

/** A part of a segment that one model worked on. */
export interface Run extends Span {
  provider: Provider;
  model: string | null;
  taskIds: string[];
}

export interface Segment extends Span {
  phase: Phase;
  waitsFor: WaitsFor;
  /** Whether a task works on it now. */
  isGrowing: boolean;
  /** Whether every task that works on it now has been silent for much longer than usual. */
  isQuiet: boolean;
  runs: Run[];
}

export interface Wait extends Span {
  waitsFor: WaitsFor;
}

/** Where two phases overlap, the higher one shows. */
const RANK: Readonly<Record<Phase, number>> = { waiting: 6, review: 5, implementation: 4, planning: 3, failed: 2, "in-progress": 1, merged: 1 };
const LONG_WAIT = 15 * MINUTE;

/** A stretch of time before the overlaps are resolved. Only work has a task. */
interface Part extends Span {
  phase: Phase;
  waitsFor: WaitsFor;
  rank: number;
  task: Task | null;
}

/** When each slice waited for an answer: from the question until an agent picked the reply up. */
export function waitsOf(inbox: InboxSection | null, projectId: string): Map<string, Wait[]> {
  const waits = new Map<string, Wait[]>();
  // As in `needsYou`: an outdated reply is none, because the question changed after it.
  const replied = new Set(inbox?.replies.flatMap(({ state, target }) => state !== "outdated" && target.kind === "question" ? [target.questionId] : []));
  for (const question of inbox?.questions ?? []) {
    const { sliceRef, state } = question;
    if (question.projectId !== projectId || sliceRef === null) continue;
    const isOpen = state === "open";
    const to = isOpen ? Infinity : timeOf(question.closedAt);
    if (to === null) continue;
    const waitsFor = !isOpen ? null : replied.has(question.id) ? "reply" : "you";
    waits.set(sliceRef, [...waits.get(sliceRef) ?? [], { from: Date.parse(question.askedAt), to, waitsFor }]);
  }
  return waits;
}

export function isClosed({ state }: Pick<Slice, "state">): boolean {
  return state === "not kept" || state === "superseded";
}

/** When the slice merged, if that is known. */
export function mergeTime(slice: Pick<Slice, "state" | "mergedAt">): number | null {
  return slice.state === "merged" ? timeOf(slice.mergedAt) : null;
}

export function phaseOf({ state, role }: Pick<Task, "state" | "role">): Exclude<Phase, "waiting" | "merged" | "in-progress"> {
  if (state === "failed" || state === "cancelled") return "failed";
  if (role === "Review") return "review";
  return role === "Planning" ? "planning" : "implementation";
}

/** What happened on a slice and when, from its tasks, its questions and its plan, without overlaps. */
export function sliceSegments(slice: Slice, linked: readonly Task[], assignments: AvailableProject["sources"]["assignments"], waits: readonly Wait[] = []): Segment[] {
  const mergedAt = mergeTime(slice);
  const end = mergedAt ?? Infinity;
  const isOver = isClosed(slice) || slice.state === "merged";
  const tasks = linked.filter((task) => !isSession(task));
  const part = (span: Span | null, phase: Phase, more: Partial<Part> = {}): Part[] => {
    const inside = span === null ? null : before(span, end);
    return inside === null ? [] : [{ ...inside, phase, waitsFor: null, rank: RANK[phase], task: null, ...more }];
  };
  const work = tasks.flatMap((task) => part(spanOf(task), phaseOf(task), { task }));
  const asked = waits.flatMap((wait) => wait.to === Infinity && isOver && mergedAt === null ? [] : part(wait, "waiting", { waitsFor: wait.waitsFor, rank: rankOf(wait) }));
  const known = work.length > 0 ? part(gapAfter(slice, tasks, assignments), "waiting", { rank: 0 }) : recorded(slice, mergedAt).flatMap(({ phase, ...span }) => part(span, phase));
  return joined([...work, ...asked, ...known]);
}

/** Two questions can wait at once. The one that needs the person comes first. */
function rankOf({ waitsFor }: Wait): number {
  return RANK.waiting + (waitsFor === "you" ? 2 : waitsFor === "reply" ? 1 : 0);
}

/** What the plan and Git say about a slice that no task reported on. */
function recorded(slice: Slice, mergedAt: number | null): (Span & { phase: Phase })[] {
  const from = timeOf(slice.startedAt);
  if (from === null) return [];
  if (mergedAt !== null) return [{ phase: "merged", from, to: mergedAt }];
  return slice.state === "in progress" ? [{ phase: "in-progress", from, to: Infinity }] : [];
}

/**
 * The time since the last finished task, in which nobody worked on the slice. It counts as waiting only
 * when the tasks are known well enough to say so, and not after a failure or on a slice that is not to be built.
 */
function gapAfter(slice: Slice, tasks: readonly Task[], assignments: AvailableProject["sources"]["assignments"]): Span | null {
  const mergedAt = mergeTime(slice);
  if (assignments === "stale" || assignments === "unavailable" || slice.state === "proposed" || isClosed(slice)) return null;
  if (slice.state === "merged" && mergedAt === null) return null;
  if (tasks.some(({ active }) => active)) return null;
  const end = mergedAt ?? Infinity;
  const started = tasks.filter(({ startedAt }) => (timeOf(startedAt) ?? -Infinity) < end);
  const finished = started.flatMap((task) => {
    const span = task.state === "completed" ? spanOf(task) : null;
    return span === null ? [] : [{ task, to: Math.min(span.to, end) }];
  });
  if (finished.length === 0) return null;
  const last = Math.max(...finished.map(({ to }) => to));
  const isCertain = finished.every(({ task, to }) => to < last || (task.endedAt !== null && task.evidence === "current"));
  const isFailed = started.some((task) => phaseOf(task) === "failed" && stopOf(task) >= last);
  return isCertain && !isFailed && end > last ? { from: last, to: end } : null;

  /** The last known moment of a task that failed. One without any time may have failed at any moment. */
  function stopOf(task: Task): number {
    const known = [timeOf(task.startedAt), timeOf(task.endedAt) ?? spanOf(task)?.to ?? null].filter((time) => time !== null);
    return known.length === 0 ? Infinity : Math.min(Math.max(...known), end);
  }
}

/** Resolves the overlaps: at each moment the highest part shows, and of equal ones the latest. */
function joined(parts: readonly Part[]): Segment[] {
  const moments = [...new Set(parts.flatMap(({ from, to }) => [from, to]))].sort((a, b) => a < b ? -1 : 1);
  const segments: Segment[] = [];
  for (const [index, from] of moments.entries()) {
    const to = moments[index + 1];
    if (to === undefined) break;
    const here = parts.filter((part) => part.from <= from && part.to >= to);
    const [first, ...others] = here;
    if (first === undefined) continue;
    const shown = others.reduce((best, part) => part.rank > best.rank || (part.rank === best.rank && part.from > best.from) ? part : best, first);
    const running = here.flatMap(({ phase, task }) => phase === shown.phase && task !== null && isRunning(task) ? [task] : []);
    add(segments, {
      from, to, phase: shown.phase, waitsFor: shown.waitsFor,
      isGrowing: to === Infinity && running.length > 0,
      isQuiet: to === Infinity && running.length > 0 && running.every(({ quietSince }) => quietSince !== null),
      runs: shown.task === null ? [] : [{ from, to, provider: providerOf(shown.task), model: shown.task.model, taskIds: [shown.task.id] }],
    });
  }
  return segments;
}

function add(segments: Segment[], next: Segment): void {
  const last = segments.at(-1);
  if (last?.to !== next.from || last.phase !== next.phase || last.waitsFor !== next.waitsFor) {
    segments.push(next);
    return;
  }
  Object.assign(last, { to: next.to, isGrowing: next.isGrowing, isQuiet: next.isQuiet });
  const run = last.runs.at(-1);
  for (const later of next.runs) {
    const isSame = run?.provider === later.provider && run.model === later.model;
    if (isSame) Object.assign(run, { to: later.to, taskIds: [...new Set([...run.taskIds, ...later.taskIds])] });
    else last.runs.push(later);
  }
}

function lasted(segments: readonly Segment[], at: number, counts: (segment: Segment) => boolean): number {
  return segments.filter(counts).reduce((sum, { from, to }) => sum + Math.max(0, Math.min(to, at) - from), 0);
}

/** How long anyone worked on the slice. Time that failed or waited does not count, and tasks side by side count once. */
export function workedFor(segments: readonly Segment[], at: number): number {
  return lasted(segments, at, ({ phase }) => phase === "planning" || phase === "implementation" || phase === "review");
}

/** How long the last wait is, or was. */
export function waitedFor(segments: readonly Segment[], at: number): number {
  return lasted(segments.slice(-1), at, ({ phase }) => phase === "waiting");
}

/** Whether the slice waits for a quarter of an hour, or for longer than the work before it took. */
export function isLongWait(segments: readonly Segment[], at: number): boolean {
  const waited = waitedFor(segments, at);
  const worked = workedFor(segments, at);
  return waited >= LONG_WAIT || (worked > 0 && waited > worked);
}

/** The names of the models that worked on a segment, each once. */
export function modelsOf({ runs }: Pick<Segment, "runs">): string[] {
  return [...new Set(runs.flatMap(({ model }) => model === null ? [] : [modelName(model)]))];
}
