import type { Startup } from "../../shared/startup.ts";

type Reason<Field extends "unavailable" | "problem"> = NonNullable<Startup[Field]>;

export const UNAVAILABLE: Readonly<Record<Reason<"unavailable">, string>> = {
  unsupported: "Upshot starts the dashboard at login on Windows only. On this PC you start it yourself.",
  "other-home": "This server uses another home folder than your login, so it cannot start at login.",
};
export const LOGIN: Readonly<Record<"blocked" | "broken", string>> = {
  blocked: "It was turned off in Windows, under Settings, Apps, Startup. Turn it on there, or with the switch here.",
  broken: "It is turned on, and a part that it needs is gone.",
};
export const PROBLEMS: Readonly<Record<Reason<"problem">, string>> = {
  "python-missing": "The Python that starts it was removed or moved.",
  "node-missing": "The Node.js that runs it was removed or moved.",
  "files-missing": "Its installed files were removed.",
};
/** Why the launcher gave up. */
export const ENDS: Readonly<Record<NonNullable<Startup["ended"]>["reason"], string>> = {
  crashed: "Every installed build kept crashing.",
  damaged: "The installed copy is damaged.",
  "other-server": "Another server of yours kept running.",
  "data-newer": "Its data was written by a newer version of Upshot.",
  "data-unreadable": "Its data file cannot be read.",
  "data-unsafe": "Its data file is not a private file of its own.",
  unknown: "The reason comes from another version of Upshot, so this page does not know it.",
};
