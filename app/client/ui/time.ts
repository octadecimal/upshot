const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The zone of every time on the page. Undefined is the zone of this computer. */
let timeZone: "UTC" | undefined;

/** Puts every clock into the zone that the person chose. Only the live data calls this, before it draws the page again. */
export function showTimesIn(zone: "local" | "utc"): void {
  timeZone = zone === "utc" ? "UTC" : undefined;
}

/** A time of day on a 24-hour clock, with the day when that is not today. Both are moments of the same clock. */
export function clockTime(time: number, now: number): string {
  const moment = new Date(time);
  const clock = moment.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  if (dayOf(moment) === dayOf(new Date(now))) return clock;
  return `${moment.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone })}, ${clock}`;
}

function dayOf(moment: Date): string {
  return moment.toLocaleDateString("en-GB", { timeZone });
}

/** How long it is until something, in its two largest units, such as `4d 11h`. Null once it has passed. */
export function timeLeft(milliseconds: number): string | null {
  if (milliseconds <= 0) return null;
  if (milliseconds < MINUTE) return "less than a minute";
  const [days, hours, minutes] = [Math.floor(milliseconds / DAY), Math.floor(milliseconds % DAY / HOUR), Math.floor(milliseconds % HOUR / MINUTE)];
  const parts: [number, string][] = days > 0 ? [[days, "d"], [hours, "h"]] : [[hours, "h"], [minutes, "m"]];
  return parts.filter(([count]) => count > 0).map(([count, unit]) => `${String(count)}${unit}`).join(" ");
}

/** How long something takes or is ago, in its largest unit, such as `13m`. */
export function shortDuration(milliseconds: number): string {
  if (milliseconds < MINUTE) return "less than a minute";
  if (milliseconds < HOUR) return `${String(Math.floor(milliseconds / MINUTE))}m`;
  if (milliseconds < DAY) return `${String(Math.floor(milliseconds / HOUR))}h`;
  return `${String(Math.floor(milliseconds / DAY))}d`;
}
