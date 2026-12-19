/** One limit, as the text of `/usage` gives it. `model` names the model family that has a limit of its own. */
export interface UsageLimit {
  window: "five_hour" | "seven_day";
  model: string | null;
  used: number;
  resetAt: number | null;
}

const FIRST_LINE = "You are currently using your subscription to power your Claude Code usage";
/** Claude Code then shows numbers that it saved earlier, without a date that could be read. */
const SAVED_EARLIER = /last-known usage/i;
const LIMIT = /^Current (session|week \(([^()]+)\)): (\d{1,3}(?:\.\d+)?)% used((?: · [^·]+)*)$/;
const DAY_OF_WEEK = /^day [1-7] of 7$/;
const RESET = /^resets (?:([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?, )?(\d{1,2})(?::(\d{2}))?(am|pm) \(([\w+/-]+)\)$/;
const FAMILY = /^([A-Za-z]{2,20})(?: only)?$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** The longest time until each window resets, with a moment for a clock that differs. */
const LONGEST = { five_hour: 5 * HOUR + 5 * MINUTE, seven_day: 7 * DAY + 5 * MINUTE };

/**
 * Reads the limits from the text that `/usage` prints, or gives null when anything in them is not in the known
 * form. The limits are the second paragraph. What follows may say anything and is not read.
 */
export function readUsage(text: string, now: number): UsageLimit[] | null {
  const [first, limits = ""] = text.replaceAll("\r\n", "\n").trim().split(/\n{2,}/);
  if (first !== FIRST_LINE || SAVED_EARLIER.test(text)) return null;
  const read = limits.split("\n").map((line) => readLimit(line, now));
  const known = read.filter((limit) => limit !== null);
  const names = new Set(known.map(({ window, model }) => `${window} ${model ?? ""}`));
  const isWhole = known.length === read.length && names.size === read.length && known.some(({ model }) => model === null);
  return isWhole ? known : null;
}

function readLimit(line: string, now: number): UsageLimit | null {
  const [, kind, scope, percent, rest = ""] = LIMIT.exec(line) ?? [];
  if (kind === undefined) return null;
  const window = kind === "session" ? "five_hour" : "seven_day";
  const [, family] = scope === undefined || scope === "all models" ? [] : FAMILY.exec(scope) ?? [];
  const model = family?.toLowerCase() ?? null;
  if (model === null && scope !== undefined && scope !== "all models") return null;
  const used = Number(percent);
  const details = rest.split(" · ").slice(1);
  const resets = details.filter((detail) => !(window === "seven_day" && DAY_OF_WEEK.test(detail)));
  const [reset, ...others] = resets;
  if (used > 100 || others.length > 0) return null;
  // A window that nothing was used of has not begun, so it has no end either.
  if (reset === undefined) return used === 0 ? { window, model, used, resetAt: null } : null;
  const resetAt = readReset(reset, now, LONGEST[window]);
  return resetAt === null ? null : { window, model, used, resetAt };
}

/**
 * The next moment that the text can mean, or null when that is further away than the window is long. Claude Code
 * leaves out the date of a reset within a day, and the year when it is this one.
 */
function readReset(text: string, now: number, longest: number): number | null {
  const [, month, day, year, hours, minutes = "0", half, zone = ""] = RESET.exec(text) ?? [];
  if (hours === undefined || Number(hours) < 1 || Number(hours) > 12 || Number(minutes) > 59) return null;
  const hour = Number(hours) % 12 + (half === "pm" ? 12 : 0);
  const today = wallClock(now, zone);
  if (today === null) return null;
  const monthIndex = month === undefined ? today.month : MONTHS.indexOf(month);
  const candidates = month === undefined
    ? [0, 1].map((later) => ({ year: today.year, day: today.day + later }))
    : (year === undefined ? [today.year, today.year + 1] : [Number(year)]).map((one) => ({ year: one, day: Number(day) }));
  for (const candidate of candidates) {
    const at = momentOf(Date.UTC(candidate.year, monthIndex, candidate.day, hour, Number(minutes)), zone);
    if (month !== undefined && (monthIndex < 0 || wallClock(at, zone)?.day !== Number(day))) return null;
    // Just after a reset, its time would be taken for tomorrow's.
    if (month === undefined && at <= now && now - at < 2 * MINUTE) return null;
    if (at > now) return at - now <= longest ? at : null;
  }
  return null;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  /** The same date and time, read as if it were UTC. */
  asUtc: number;
}

function wallClock(at: number, zone: string): WallClock | null {
  let parts: Map<string, number>;
  try {
    const format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    });
    parts = new Map(format.formatToParts(at).map(({ type, value }) => [type, Number(value)]));
  } catch {
    return null;
  }
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = ["year", "month", "day", "hour", "minute", "second"].map((name) => parts.get(name));
  return { year, month: month - 1, day, asUtc: Date.UTC(year, month - 1, day, hour, minute, second) };
}

/** The moment when a zone's clocks show a date and time, which is given as if it were UTC. */
function momentOf(shown: number, zone: string): number {
  let at = shown;
  // The second step corrects a guess that fell on the other side of a clock change.
  for (let step = 0; step < 2; step += 1) at += shown - (wallClock(at, zone)?.asUtc ?? shown);
  return at;
}
