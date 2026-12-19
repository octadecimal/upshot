/** The zone of every time on the page. Undefined is the zone of this computer. */
let chosen: "UTC" | undefined;

/** Puts every clock into the zone that the person chose. Only the live data calls this, before it draws the page again. */
export function showTimesIn(zone: "local" | "utc"): void {
  chosen = zone === "utc" ? "UTC" : undefined;
}

/** For a `timeZone` option of a date. */
export function shownZone(): "UTC" | undefined {
  return chosen;
}
