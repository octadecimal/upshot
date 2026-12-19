import { z } from "zod";

import { timeSchema } from "./values.ts";

/** What `GET /api/startup` answers, and `PUT /api/startup` after a change. */
export const startupSchema = z.object({
  /** Why starting at login cannot be turned on here, or null when it can. */
  unavailable: z.enum(["unsupported", "other-home"]).nullable(),
  /**
   * `blocked` means that the entry is there and Windows does not start it, because it was turned off in
   * Settings or the Task Manager. `broken` means that a part that the entry needs is gone, as `problem` says.
   */
  login: z.enum(["on", "off", "blocked", "broken"]),
  problem: z.enum(["python-missing", "node-missing", "files-missing"]).nullable(),
  /** The version and build that start at login. */
  installed: z.object({ version: z.string(), build: z.string() }).nullable(),
  /** Whether the server that answers starts again after a crash. One that was started by hand does not, until the next login. */
  restarts: z.boolean(),
  /** The last crash, by a short code, such as `exit-1` or `TypeError`. */
  lastCrash: z.object({ at: timeSchema, build: z.string(), reason: z.string() }).nullable(),
  /** Builds that kept crashing, which do not start again by themselves. */
  failedBuilds: z.array(z.string()),
  /** Why the launcher gave up, until it starts again. `unknown` is a reason of a later version. */
  ended: z.object({ at: timeSchema, reason: z.enum(["crashed", "damaged", "other-server", "data-newer", "data-unreadable", "data-unsafe", "unknown"]) }).nullable(),
});
export type Startup = z.infer<typeof startupSchema>;

/** Turning it off leaves the server that answers running. Its installed copy goes when a server stops cleanly. */
export const startupChangeSchema = z.strictObject({ login: z.enum(["on", "off"]) });
