import { messagesOf } from "../steps/index.ts";

/** What the system knows about the login entry. `blocked` means that the person turned it off in the system's own settings. */
export type EntryState = "on" | "off" | "blocked";

/** A refusal whose message the person may read. Any other error can hold a path, so a page never gets its text. */
export class LoginRefused extends Error {}

/** Everything that went wrong as one error, which the person may read when they may read each part. */
export function joined(failures: readonly Error[]): Error {
  return failures.every((failure) => failure instanceof LoginRefused) ? new LoginRefused(messagesOf(failures)) : new Error(messagesOf(failures));
}

/**
 * Starting at login on one system. Windows is the only one so far. Another system gets a module of its own
 * with the same four functions.
 */
export interface LoginEntry {
  /** Why this system or home folder cannot have an entry, or null when it can. Nothing else runs then. */
  readonly unavailable: "unsupported" | "other-home" | null;
  look(): Promise<EntryState>;
  /** The program that the entry will run, or an error that says what is missing. */
  findProgram(): Promise<string>;
  /** Adds the login entry and the Start menu entry, or replaces them. Both run the script with that program. */
  add(program: string, script: string): Promise<void>;
  /** Removes both, also the second when the first stays. It is no error when they are gone. */
  remove(): Promise<void>;
}

export const noLoginEntry: LoginEntry = {
  unavailable: "unsupported",
  look: () => Promise.resolve("off"),
  findProgram: () => Promise.reject(new Error("Starting at login is not supported yet on this system.")),
  add: () => Promise.reject(new Error("Starting at login is not supported yet on this system.")),
  remove: () => Promise.resolve(),
};
