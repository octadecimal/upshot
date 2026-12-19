import { shownZone } from "../zone/index.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** A time of day on a 24-hour clock, with the day when that is not today. Both are moments of the same clock. */
export function clockTime(time: number, now: number): string {
  const moment = new Date(time);
  const timeZone = shownZone();
  const clock = moment.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  if (dayOf(moment) === dayOf(new Date(now))) return clock;
  return `${moment.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone })}, ${clock}`;
}

function dayOf(moment: Date): string {
  return moment.toLocaleDateString("en-GB", { timeZone: shownZone() });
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
