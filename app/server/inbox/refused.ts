import { z } from "zod";

import type { InboxRefusal } from "../../shared/inbox.ts";

/**
 * What kind of refusal it is. A route turns it into a status, and a command into an exit code.
 * `conflict` means that something else happened first, and `unsaved` that the PC could not write.
 */
export type RefusalKind = "invalid" | "conflict" | "not-allowed" | "not-found" | "unsaved";

/** The rules of the inbox do not allow this. The message is for whoever asked, and holds nobody's text. */
export class Refused extends Error {
  readonly kind: RefusalKind;
  readonly code: InboxRefusal | "wrong-key" | "too-many-questions" | "not-registered" | "no-plan" | "wrong-call";

  constructor(kind: RefusalKind, code: Refused["code"], message: string) {
    super(message);
    this.name = "Refused";
    this.kind = kind;
    this.code = code;
  }
}

const BUSY = 5;
const FULL = 13;
const sqliteErrorSchema = z.object({ errcode: z.int() });

/** What to say when the PC could not read or write the data now, or null for any other error. */
export function storageRefusal(error: unknown): Refused | null {
  const failed = sqliteErrorSchema.safeParse(error).data ?? sqliteErrorSchema.safeParse(error instanceof Error ? error.cause : null).data;
  // The lowest byte of SQLite's code says what failed, and the others say where.
  const code = (failed?.errcode ?? 0) & 0xff;
  if (code === BUSY) return new Refused("unsaved", "busy", "The dashboard's data is in use by another program. Nothing was changed. Try again.");
  return code === FULL ? new Refused("unsaved", "disk-full", "The disk is full, so nothing was changed. Make room, then try again.") : null;
}
