const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** A time of day on a 24-hour clock, with the day when that is not today. Both are moments of the same clock. */
export function clockTime(time: number, now: number): string {
  const clock = new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (new Date(time).toDateString() === new Date(now).toDateString()) return clock;
  return `${new Date(time).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}, ${clock}`;
}

/** How long something takes or is ago, in its largest unit, such as `13m`. */
export function shortDuration(milliseconds: number): string {
  if (milliseconds < MINUTE) return "less than a minute";
  if (milliseconds < HOUR) return `${String(Math.floor(milliseconds / MINUTE))}m`;
  if (milliseconds < DAY) return `${String(Math.floor(milliseconds / HOUR))}h`;
  return `${String(Math.floor(milliseconds / DAY))}d`;
}

/** The same in its two largest units, such as `2h 05m`, where the smaller one matters. */
export function longDuration(milliseconds: number): string {
  if (milliseconds < HOUR) return shortDuration(milliseconds);
  if (milliseconds < DAY) return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % HOUR / MINUTE)).padStart(2, "0")}m`;
  return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % DAY / HOUR))}h`;
}
