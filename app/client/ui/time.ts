import { shownZone } from "../zone/index.ts";

export { longDuration, shortDuration } from "../../shared/duration.ts";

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
