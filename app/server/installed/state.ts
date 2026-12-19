import * as z from "zod/mini";

import { waitForLock } from "../lock/index.ts";
import type { PrivateFolder } from "../private-folder/index.ts";

export const STATE_FILE = "startup.json";
/** Longer than a copy takes on a slow disk. */
const LOCK_LIMIT = 20_000;

const nameSchema = z.string().check(z.regex(/^\d[0-9A-Za-z.+-]{0,60}-[0-9a-f]{12}$/));
const crashSchema = z.looseObject({ at: z.number(), build: z.string(), reason: z.string() });

/** Why the launcher gave up. The `data` ones come from the server, and a new start cannot cure them. */
export const END_REASONS = ["crashed", "damaged", "other-server", "data-newer", "data-unreadable", "data-unsafe"] as const;
export type EndReason = (typeof END_REASONS)[number];

// A later version may add a field or a reason, and an older launcher must keep it.
const stateSchema = z.looseObject({
  /** The copy to start. This is the one pointer: changing it is what switches versions. */
  current: z.nullable(nameSchema),
  /** The copy to go back to when the current one keeps crashing. */
  previous: z.nullable(nameSchema),
  /** Whether the person wants the server to run now. A launcher that is between two starts reads it. */
  wanted: z.boolean(),
  /** The programs that the login entry uses. */
  node: z.string(),
  python: z.string(),
  /** Builds that kept crashing. None is offered or started again, unless the person asks for it. */
  failed: z.array(crashSchema),
  lastCrash: z.nullable(crashSchema),
  /** Set when the launcher gave up, until it starts again. The reason is one of `END_REASONS`, or a later version's. */
  ended: z.nullable(z.looseObject({ at: z.number(), reason: z.string() })),
});
export type StartupState = z.infer<typeof stateSchema>;

const NOTHING: StartupState = { current: null, previous: null, wanted: false, node: "", python: "", failed: [], lastCrash: null, ended: null };

/** What is installed for starting at login. A file that is missing or damaged says that nothing is. */
export function readState(folder: PrivateFolder): StartupState {
  const text = folder.read(STATE_FILE);
  if (text === null) return NOTHING;
  try {
    return stateSchema.parse(JSON.parse(text));
  } catch {
    return NOTHING;
  }
}

/**
 * Changes what is installed. Only one process does this at a time, and it decides from what it finds then, so
 * two updates at once cannot undo each other. `change` returns the new state, or the same one for no change.
 * After a change, `finish` tidies the files up before another process may change anything.
 */
export async function changeState(
  folder: PrivateFolder,
  change: (state: StartupState) => StartupState | Promise<StartupState>,
  finish: (state: StartupState) => Promise<void> = () => Promise.resolve(),
): Promise<StartupState> {
  const release = await waitForLock(folder, "startup.lock", LOCK_LIMIT);
  if (release === null) throw new Error("Another Upshot command is changing how the dashboard starts. Try again in a moment.");
  try {
    const before = readState(folder);
    const after = await change(before);
    if (after === before) return after;
    folder.write(STATE_FILE, `${JSON.stringify(after, null, 2)}\n`);
    await finish(after);
    return after;
  } finally {
    release();
  }
}

export function hasFailed(state: StartupState, build: string): boolean {
  return state.failed.some((failure) => failure.build === build);
}
