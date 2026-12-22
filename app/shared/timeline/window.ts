import type { Starts } from "./plans.ts";
import { DAY, HOUR, MINUTE, type Span } from "./work.ts";

export const RANGES = ["30m", "2h", "6h", "24h", "72h", "all"] as const;
export type Range = typeof RANGES[number];

const LENGTHS: Readonly<Record<Exclude<Range, "all">, number>> = { "30m": 30 * MINUTE, "2h": 2 * HOUR, "6h": 6 * HOUR, "24h": DAY, "72h": 3 * DAY };
const LONGEST = 30 * DAY;
const SHORTEST = MINUTE;
/** How much of a live window lies after now, as a part of the time before it. */
export const LEAD = 0.045;

/** What the person chose to look at: a range that ends now, or an own window that stands still. */
export interface Choice {
  range: Range;
  custom: Span | null;
}

export interface TimeWindow extends Span {
  /** Whether the window follows now. */
  isLive: boolean;
  /** Why the window is not what its range says. */
  notice: string | null;
}

export function windowOf({ range, custom }: Choice, now: number, starts: Starts): TimeWindow {
  if (custom !== null) return { from: custom.from, to: custom.to, isLive: false, notice: null };
  const { from, notice } = range === "all" ? wholeTime(now, starts) : { from: now - LENGTHS[range], notice: null };
  return { from, to: now + (now - from) * LEAD, isLive: true, notice };
}

function wholeTime(now: number, { tasks, others }: Starts): { from: number; notice: string | null } {
  const known = [...tasks, ...others].filter((time) => time <= now);
  if (known.length === 0) return { from: now - LENGTHS["30m"], notice: "Nothing here has a known time, so this shows the last 30 minutes." };
  const earliest = known.reduce((a, b) => Math.min(a, b));
  const from = now - LONGEST;
  if (earliest >= from) return { from: Math.min(earliest, now - SHORTEST), notice: null };
  const older = tasks.filter((time) => time < from).length;
  return { from, notice: `This shows the last 30 days. ${older === 0 ? "Plans and slices" : older === 1 ? "1 older task" : `${String(older)} older tasks`} began before them.` };
}

/** The window half its width earlier or later, or `null` when that reaches now, where it is live again. */
export function panned(choice: Choice, now: number, starts: Starts, direction: -1 | 1): Span | null {
  const window = windowOf(choice, now, starts);
  const to = window.isLive ? now : window.to;
  const length = to - window.from;
  const shift = direction * length / 2;
  return to + shift >= now - length * LEAD ? null : { from: window.from + shift, to: to + shift };
}

/** The window between two moments, in any order. It has a minute at least, and ends at now at the latest. */
export function zoomedTo(window: Span, start: number, end: number, now: number): Span {
  const last = Math.min(window.to, now);
  const inside = (time: number) => Math.min(last, Math.max(window.from, time));
  const [a, b] = [inside(Math.min(start, end)), inside(Math.max(start, end))];
  const length = Math.min(last - window.from, Math.max(SHORTEST, b - a));
  const from = Math.max(window.from, Math.min(last - length, Math.round((a + b - length) / 2)));
  return { from, to: from + length };
}

const SECOND = 1000;
const STEPS = [10 * SECOND, 30 * SECOND, MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE, 15 * MINUTE, 30 * MINUTE, HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 4 * DAY] as const;
const MOST_TICKS = 8;

export interface Tick {
  time: number;
  /** Whether a day begins here, so that a label can name it. */
  isMidnight: boolean;
}

/** Round times inside the window, about `most` of them. `offsetAt` gives how far the chosen zone is ahead of UTC at a moment. */
export function ticksIn({ from, to }: Span, offsetAt: (time: number) => number, most = MOST_TICKS): Tick[] {
  const step = STEPS.find((length) => (to - from) / length <= most * (1 + LEAD)) ?? 4 * DAY;
  const ticks: Tick[] = [];
  // Counted on the zone's own clock, which a change to summer time moves.
  for (let clock = Math.ceil((from + offsetAt(from)) / step) * step; ; clock += step) {
    const time = clock - offsetAt(clock - offsetAt(from));
    if (time > to) return ticks;
    if (time >= from) ticks.push({ time, isMidnight: clock % DAY === 0 });
  }
}

/** How many of the spans were going on at once, as the most in each of equal steps up to `at`. */
export function concurrencyIn(work: readonly Span[], window: Span, at: number, steps = 48): { counts: number[]; peak: number } {
  const end = Math.min(window.to, at);
  const length = (end - window.from) / steps;
  if (length <= 0) return { counts: Array<number>(steps).fill(0), peak: 0 };
  // Where one ends as another begins, the end comes first.
  const changes = work
    .map(({ from, to }) => ({ from: Math.max(from, window.from), to: Math.min(to, end) }))
    .filter(({ from, to }) => to > from)
    .flatMap(({ from, to }) => [{ time: from, change: 1 }, { time: to, change: -1 }])
    .sort((a, b) => a.time - b.time || a.change - b.change);
  let running = 0;
  let next = 0;
  const counts = Array.from({ length: steps }, (_, step) => {
    const start = window.from + step * length;
    let most: number | null = null;
    for (let item = changes[next]; item !== undefined && (item.time <= start || item.time < start + length); item = changes[next]) {
      if (item.time > start) most = Math.max(most ?? 0, running);
      running += item.change;
      next += 1;
    }
    return Math.max(most ?? 0, running);
  });
  return { counts, peak: Math.max(...counts) };
}
