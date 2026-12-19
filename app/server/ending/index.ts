import { writeSync } from "node:fs";

/**
 * What a server's process that ended says to the command or the launcher that started it. Three come from its
 * database. After `handedOver` the launcher starts the copy that is now the current one.
 */
export const EXIT_CODES = { stopped: 0, failed: 1, alreadyRunning: 3, newer: 4, unreadable: 5, unsafe: 6, handedOver: 7 } as const;
export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];

/** How a server's process ended. The reason is a short code and never a message, which could hold a path. */
export interface Ending {
  readonly code: number | null;
  readonly reason: string;
}

/** The argument that tells a server's process that a launcher started it and reads what it prints. */
export const LAUNCHED = "--launched";
const STANDARD_OUTPUT = 1;
const REASON = /^[\w.-]{1,60}$/;

/**
 * Tells the launcher how this process ends, before it does. A worker that is stuck behind a program keeps the
 * process alive after everything is closed, so its exit code alone would come too late.
 */
export function announceEnding({ code, reason }: Ending): void {
  try {
    writeSync(STANDARD_OUTPUT, `ending ${String(code)} ${REASON.test(reason) ? reason : "unnamed"}\n`);
  } catch {
    // The launcher is gone. Nobody is left to tell.
  }
}

/** The ending in what a server printed so far, or null while there is none. */
export function readEnding(printed: string): Ending | null {
  const [, code, reason] = /^ending (\d+) ([\w.-]{1,60})$/m.exec(printed) ?? [];
  return code === undefined || reason === undefined ? null : { code: Number(code), reason };
}
