import type { InboxSection } from "../inbox.ts";
import type { Slice, SliceReport, Task } from "../project.ts";
import { answeredBy } from "./questions.ts";
import { before, isRunning, isSession, MINUTE, modelName, type Provider, providerOf, type Span, timeOf, workSpansOf } from "./work.ts";

/** What a stretch of a slice's time was. */
export type Phase = "planning" | "implementation" | "review" | "failed" | "waiting" | "merged" | "queued";
/** On whom a slice waits: on the person's answer, or on its agent to read the answer. A coordinator can also name a blocker. */
export type WaitsFor = "you" | "reply" | "ci" | "dependency" | "approval" | null;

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
const RANK: Readonly<Record<Phase, number>> = { waiting: 6, implementation: 5, review: 4, planning: 3, queued: 2, failed: 1, merged: 1 };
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
  const replied = answeredBy(inbox);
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

export function phaseOf({ state, role }: Pick<Task, "state" | "role">): Exclude<Phase, "waiting" | "merged" | "queued"> {
  if (state === "failed" || state === "cancelled") return "failed";
  if (role === "Review") return "review";
  return role === "Planning" ? "planning" : "implementation";
}

/** What happened on a slice and when, from its tasks, its questions and its plan, without overlaps. */
export function sliceSegments(slice: Slice, linked: readonly Task[], waits: readonly Wait[] = [], reports: readonly SliceReport[] = [], machineWaits: readonly Wait[] = [], live = false): Segment[] {
  const mergedAt = mergeTime(slice);
  const end = mergedAt ?? Infinity;
  const isOver = isClosed(slice) || slice.state === "merged";
  const tasks = linked.filter((task) => live || !isSession(task));
  const part = (span: Span | null, phase: Phase, more: Partial<Part> = {}): Part[] => {
    const inside = span === null || span.to <= span.from ? null : before(span, end);
    return inside === null ? [] : [{ ...inside, phase, waitsFor: null, rank: RANK[phase], task: null, ...more }];
  };
  const work = tasks.flatMap(task => workSpansOf(task).flatMap(span => {
    if (span.to === Infinity && isOver && mergedAt === null) {
      const to = timeOf(task.reportedAt);
      return to === null ? [] : part({ from: span.from, to }, phaseOf(task));
    }
    return part(span, phaseOf(task), { task });
  }));
  const recordedWaits = tasks.flatMap(task => task.recorded?.waits.flatMap(wait => wait.state === "queued"
    ? part(wait, "queued") : part(wait, "waiting", { waitsFor: wait.state, rank: 2.5 })) ?? []);
  const asked = waits.flatMap((wait) => wait.to === Infinity && isOver && mergedAt === null ? [] : part(wait, "waiting", { waitsFor: wait.waitsFor, rank: rankOf(wait) }));
  const reported = reports.flatMap(({ at: from, state }, i) => {
    let to = reports[i + 1]?.at ?? Infinity;
    if (state === "queued") {
      for (const task of tasks) {
        if (task.evidence === "unverified" || task.state === "reserved" || task.state === "pending") continue;
        const stop = timeOf(task.startedAt) ?? (task.state === "started" || task.state === "failed" || task.state === "cancelled"
          ? timeOf(task.endedAt ?? task.reportedAt) : null);
        if (stop !== null && stop >= from) to = Math.min(to, stop);
      }
    }
    if (to === Infinity && mergedAt === null && (isOver || slice.state === "proposed")) return [];
    if (state === "queued") return part({ from, to }, "queued");
    if (state === "dependency" || state === "ci" || state === "approval") return part({ from, to }, "waiting", { waitsFor: state });
    return [];
  });
  const reservations = tasks.flatMap(task => {
    if (live || task.evidence === "unverified") return [];
    const prestart = task.state === "reserved" || task.state === "pending";
    const from = timeOf(task.queuedAt ?? (prestart ? task.reportedAt : null));
    if (from === null) return [];
    const last = prestart && task.active && task.evidence === "current" && !isOver ? Infinity : timeOf(task.endedAt ?? task.reportedAt);
    const to = prestart ? last : timeOf(task.startedAt) ?? last;
    if (to === null) return [];
    const transition = reports.find(report => report.at >= from && (report.state === "cancelled" || report.state === "reset"));
    return part({ from, to: Math.min(to, transition?.at ?? Infinity) }, "queued");
  });
  const sharedWaits = machineWaits.flatMap(wait => part(wait, "waiting", { waitsFor: wait.waitsFor, rank: 2.5 }));
  const parts = [...work, ...asked, ...reported, ...reservations, ...sharedWaits, ...recordedWaits];
  const from = timeOf(slice.startedAt);
  if (!parts.length && mergedAt !== null && from !== null) return joined(part({ from, to: mergedAt }, "merged"));
  return joined(parts);
}

/** Two questions can wait at once. The one that needs the person comes first. */
function rankOf({ waitsFor }: Wait): number {
  return RANK.waiting + (waitsFor === "you" ? 2 : waitsFor === "reply" ? 1 : 0);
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

export function phaseDuration(segments: readonly Segment[], at: number, phase: Phase): number | null {
  return segments.some(segment => segment.phase === phase) ? lasted(segments, at, segment => segment.phase === phase) : null;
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
