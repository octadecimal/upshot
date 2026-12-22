import { longDuration } from "../../shared/duration.ts";
import type { Task } from "../../shared/project.ts";
import { type Count, type Gap, isInside, isRunning, type Mark, MINUTE, type Phase, type PlanNode, type Pin, type SliceNode, type Span, spanOf, type Tick, type TimeWindow, waitingLabel, type WaitsFor } from "../../shared/timeline/index.ts";

export type Zone = "local" | "utc";

/** How far the zone's clock is ahead of UTC at a moment. */
export function offsetIn(zone: Zone): (time: number) => number {
  return zone === "utc" ? () => 0 : (time) => -new Date(time).getTimezoneOffset() * MINUTE;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A date whose UTC fields are those of the zone's clock. */
function onClock(time: number, zone: Zone): Date {
  return new Date(time + offsetIn(zone)(time));
}

export function clock(time: number, zone: Zone, withSeconds = false): string {
  return onClock(time, zone).toISOString().slice(11, withSeconds ? 19 : 16);
}

function date(time: number, zone: Zone): string {
  const day = onClock(time, zone);
  return `${String(day.getUTCDate())} ${MONTHS[day.getUTCMonth()] ?? ""}`;
}

function day(time: number, zone: Zone): string {
  return `${DAYS[onClock(time, zone).getUTCDay()] ?? ""} ${date(time, zone)}`;
}

function moment(time: number, zone: Zone, withSeconds = false): string {
  return `${day(time, zone)}, ${clock(time, zone, withSeconds)}`;
}

/** How long something takes, in its two largest units. */
export function duration(milliseconds: number): string {
  return longDuration(milliseconds, true);
}

/** What the window shows. A live one ends at now, without the little that it shows after it. */
export function windowWords({ from, to, isLive }: TimeWindow, now: number, zone: Zone): string {
  const end = isLive ? now : to;
  const withSeconds = end - from < 5 * MINUTE;
  if (day(from, zone) !== day(end, zone)) return `${moment(from, zone, withSeconds)} – ${moment(end, zone, withSeconds)}`;
  return `${clock(from, zone, withSeconds)} – ${clock(end, zone, withSeconds)} · ${day(end, zone)}`;
}

/** The label of a tick. Where a day begins it is the date. */
export function axisWords({ time, isMidnight }: Tick, step: number, zone: Zone): string {
  return isMidnight ? date(time, zone) : clock(time, zone, step < MINUTE);
}

/** A phase as a bar names it. */
export function phaseWord(phase: Phase, waitsFor: WaitsFor): string {
  switch (phase) {
    case "planning": return "Planning";
    case "implementation": return "Building";
    case "review": return "Reviewing";
    case "failed": return "Failed";
    case "merged": return "Merged";
    case "queued": return "Queued";
    case "waiting":
      if (waitsFor === "ci") return "Waiting on CI";
      if (waitsFor === "dependency") return "Waiting on dependency";
      if (waitsFor === "approval") return "Waiting on approval";
      return waitsFor === null ? "Waiting" : waitingLabel(waitsFor);
  }
}

/** How far a slice is, as its row says it. */
export function stageWord({ stage, waitsFor, slice }: Pick<SliceNode, "stage" | "waitsFor" | "slice">): string {
  if (stage === "not-started") return "Not started";
  if (stage === "closed") return slice.state === "superseded" ? "Superseded" : "Not kept";
  return stage === "unknown" ? "Unknown" : phaseWord(stage, waitsFor);
}

export function breakdown({ counts }: PlanNode): string {
  const order = ["implementation", "review", "planning", "queued", "waiting", "failed", "unknown", "not-started", "closed", "merged"] as const;
  return order.flatMap(stage => {
    const count = counts[stage];
    const name = stage === "not-started" ? "not started" : stage === "unknown" || stage === "closed" ? stage : phaseWord(stage, null).toLowerCase();
    return count === undefined ? [] : [String(count) + " " + name];
  }).join(" · ");
}

/** How long a slice has taken, or how long ago it ended. */
export function statusDetail({ stage, segments, mergedAt, since, live }: SliceNode, at: number): string {
  const last = segments.at(-1);
  if (stage === "merged") return mergedAt === null ? "–" : `${duration(at - mergedAt)} ago`;
  if (stage === "failed") return since === null ? "–" : `${duration(at - since)} ago`;
  if (live) return since === null ? "–" : duration(at - since);
  if (stage === "closed" && last !== undefined) return `${duration(at - last.to)} ago`;
  const start = stage === "unknown" ? null : segments[0]?.from ?? null;
  return start === null ? "–" : duration(at - start);
}

export interface Hint {
  side: "start" | "end" | "now";
  text: string;
}

/** What a lane says when the window shows nothing of the slice. */
export function hintOf(node: SliceNode, window: Span, at: number): Hint | null {
  const { segments, mergedAt, slice } = node;
  const pr = slice.mergePr === null ? "" : ` · PR #${String(slice.mergePr)}`;
  if (segments.some((segment) => isInside(segment, window, at))) return null;
  if (mergedAt !== null && mergedAt >= window.from && mergedAt <= window.to) return null;
  const last = segments.at(-1);
  const end = mergedAt ?? last?.to ?? null;
  if (end === null) return { side: "now", text: slice.state === "merged" ? `Merged${pr}` : stageWord(node) };
  const isEarlier = Math.min(end, at) <= window.from;
  if (mergedAt !== null) return isEarlier ? { side: "start", text: `‹ merged ${duration(at - mergedAt)} ago${pr}` } : { side: "end", text: `merged later${pr} ›` };
  return isEarlier ? { side: "start", text: "‹ Outside this window" } : { side: "end", text: "Outside this window ›" };
}

/** A moment, with its day when that is not today's. `now` is today. */
export function timeWords(time: number, now: number, zone: Zone): string {
  return day(time, zone) === day(now, zone) ? clock(time, zone) : moment(time, zone);
}

/** From when to when something went on. What goes on ends at `now` in words only while anyone can know that. */
export function spanWords({ from, to }: Span, at: number, zone: Zone, isConnected: boolean): string {
  const start = timeWords(from, at, zone);
  if (to === Infinity && isConnected) return `${start} to now`;
  const end = Math.min(to, at);
  return `${start} to ${day(from, zone) === day(end, zone) ? clock(end, zone) : moment(end, zone)}`;
}

/** The phases of a slice with their times, for a screen reader. */
export function phasesInWords({ segments }: Pick<SliceNode, "segments">, zone: Zone): string {
  return segments.map(({ phase, waitsFor, from, to }) => {
    const start = `${phaseWord(phase, waitsFor)} ${to === Infinity ? "since" : "from"} ${moment(from, zone)}`;
    if (to === Infinity) return `${start}.`;
    return `${start} to ${day(from, zone) === day(to, zone) ? clock(to, zone) : moment(to, zone)}.`;
  }).join(" ");
}

/** What happened at a milestone. */
export function pinName({ kind, prNumber }: Pick<Pin, "kind" | "prNumber">): string {
  const pr = prNumber === null ? "PR" : `PR #${String(prNumber)}`;
  return { "pr-opened": `${pr} opened`, "ci-green": `Checks of ${pr} passed`, "pr-merged": `${pr} merged`, "plan-finished": "Plan finished" }[kind];
}

function pinWords(pin: Pin, zone: Zone): string {
  const { sliceRef, plan, time } = pin;
  return [pinName(pin), ...[sliceRef ?? plan].filter((place) => place !== null), moment(time, zone)].join(", ");
}

export function milestoneWords({ items }: Mark, zone: Zone): string {
  const words = items.map((pin) => pinWords(pin, zone));
  return words.length === 1 ? words.join("") : `${String(words.length)} milestones: ${words.join("; ")}`;
}

/** What a task's row says at its end: how long it worked, or why that is not known. */
export function taskStatus(task: Task, at: number): string {
  if (task.recorded && !task.active) return taskState(task, at).word;
  const span = spanOf(task);
  const length = span === null ? null : duration(Math.max(0, Math.min(span.to, at) - span.from));
  if (task.state === "reserved" || task.state === "pending") return "Queued";
  if (task.state === "failed" || task.state === "cancelled") return `${task.state === "failed" ? "Failed" : "Cancelled"}${length === null ? "" : ` · ${length}`}`;
  if (!task.active || isRunning(task)) return length ?? (task.active ? "Not started" : "–");
  return task.reportedAt === null || task.evidence === "unverified" ? "Not verified" : `Last seen ${duration(at - Date.parse(task.reportedAt))} ago`;
}

/** How a task stands, and for how long it worked. */
export function taskState(task: Task, at: number): { word: string; detail: string | null } {
  const { state, active, evidence, reportedAt } = task;
  const span = spanOf(task);
  const detail = span === null ? null : duration(Math.max(0, Math.min(span.to, at) - span.from));
  if (task.recorded && !active) {
    if (state === "failed" || state === "cancelled" || state === "completed") {
      return { word: { failed: "Failed", cancelled: "Cancelled", completed: "Completed" }[state], detail: null };
    }
    return { word: "Last confirmed observation", detail: null };
  }
  if (state === "reserved" || state === "pending") return { word: "Queued", detail: null };
  if (state === "failed") return { word: "Failed", detail };
  if (state === "cancelled") return { word: "Cancelled", detail };
  if (!active) return { word: "Finished", detail };
  if (isRunning(task)) return { word: "Running", detail };
  return { word: "Not verified", detail: reportedAt === null || evidence === "unverified" ? null : `last seen ${duration(at - Date.parse(reportedAt))} ago` };
}

/** A count as a tile shows it. A dash means that nobody knows, and a plus that there may be more. */
export function countWords(count: Count | null): string {
  return count === null ? "–" : `${String(count.count)}${count.isAtLeast ? "+" : ""}`;
}

/** What is missing, as a part of a sentence about a project. */
export function gapWords({ what, state }: Gap): string {
  return `its ${what} ${{ partial: "were read only in part", stale: "are out of date", unavailable: "could not be read" }[state]}`;
}

/** For how long everything that runs here has been silent, when that is much longer than usual. */
export function quietWords(tasks: readonly Task[], at: number): string | null {
  const running = tasks.filter(isRunning);
  const last = Math.max(...running.map(({ quietSince }) => quietSince === null ? Infinity : Date.parse(quietSince)));
  return running.length === 0 || last === Infinity ? null : `quiet for ${duration(at - last)}`;
}

export function machineWaitWord(state: "ci" | "approval" | "dependency"): string {
  return state === "ci" ? "Waiting for CI" : state === "approval" ? "Waiting for approval" : "Waiting for a dependency";
}
