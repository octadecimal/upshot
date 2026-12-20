import type { LoginEntry } from "../../server/login/index.ts";

export interface CommandResult {
  stdout: string;
  stderr: string;
  code: number;
}

export interface CommandContext {
  /** The folder that holds the built files. */
  folder: string;
  /** The person's home folder. */
  home: string;
  /** Starting at login on this system. A test gives its own, because the real one belongs to the person. */
  login?: LoginEntry;
  /** Supplied standard input for an embedded command. */
  input?: string;
}

/** Runs one command with the arguments after its name. `null` says that this build does not have it. */
export type Command = (args: readonly string[], context: CommandContext) => Promise<CommandResult> | null;

export function succeeded(stdout: string): CommandResult {
  return { stdout, stderr: "", code: 0 };
}

export function failed(stderr: string, code = 1): CommandResult {
  return { stdout: "", stderr, code };
}
