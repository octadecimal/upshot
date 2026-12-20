const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long something takes or is ago, in its largest unit, such as `13m`. */
export function shortDuration(milliseconds: number): string {
  if (milliseconds < MINUTE) return "less than a minute";
  if (milliseconds < HOUR) return `${String(Math.floor(milliseconds / MINUTE))}m`;
  if (milliseconds < DAY) return `${String(Math.floor(milliseconds / HOUR))}h`;
  return `${String(Math.floor(milliseconds / DAY))}d`;
}

/** The same in its two largest units, such as `2h 05m`, where the smaller one matters. */
export function longDuration(milliseconds: number, brief = false): string {
  if (brief && milliseconds < MINUTE) return "<1m";
  if (milliseconds < HOUR) return shortDuration(milliseconds);
  if (milliseconds < DAY) return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % HOUR / MINUTE)).padStart(2, "0")}m`;
  return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % DAY / HOUR))}h`;
}
