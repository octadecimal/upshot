import { z } from "zod";

import { Problem } from "../http/index.ts";

/** A setting changed since the page read it. */
export class ChangedElsewhere extends Error {}
/** A refusal whose message the person may read. */
export class SettingRefused extends Error {}
/** A link, or a file that others can write to, stands where a setting belongs. */
export class UnsafePath extends Error {}

const READ_ONLY = new Set(["EACCES", "EPERM", "EROFS"]);
/** A path, or the words of a system error, which a page never gets. */
const INTERNAL = /[A-Za-z]:[\\/]|\\\\[^\\]+\\|(?:^|[\s'"`(])\/[^\s'"`)]+\/|\bE[A-Z]{3,}\b/;
const LONGEST = 240;

/** What a page hears about a failed change. The 3.x stores only throw plain errors, so their words tell the kinds apart. */
export function refusalOf(error: unknown): unknown {
  if (!(error instanceof Error)) return error;
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  if (error instanceof ChangedElsewhere || code === "REVISION_CONFLICT") {
    return new Problem(409, "changed-elsewhere", "This was changed somewhere else since you opened it. Nothing was saved.");
  }
  if (isUnsafe(error)) return new Problem(403, "unsafe-path", UNSAFE);
  if (READ_ONLY.has(code) || /readonly database/i.test(error.message)) {
    return new Problem(409, "read-only", "This PC does not let Upshot write to that file. Nothing was saved.");
  }
  // SQLite and the system name each of their errors with a code. The stores' own checks have none.
  if (code !== "" || "syscall" in error || error instanceof Problem || error instanceof z.ZodError) return error;
  return new Problem(400, "not-accepted", plain(error.message) ?? "The server did not accept this. Nothing was saved.");
}

/** Says in one line why something stored cannot be used, without any path on this PC. */
export function reasonOf(error: unknown): string {
  if (!(error instanceof Error)) return UNREADABLE;
  if (isUnsafe(error)) return UNSAFE;
  if (error instanceof z.ZodError) return UNREADABLE;
  return plain(error.message) ?? UNREADABLE;
}

const UNSAFE = "A link, or a file that others can change, stands where this setting belongs. Upshot leaves it alone.";
const UNREADABLE = "The file could not be read.";

/** The stores refuse links and files that others can change, each in its own words. */
export function isUnsafe(error: unknown): boolean {
  return error instanceof UnsafePath || error instanceof Error && /unsafe|symlink|hardlink|private learning directory|regular private local/i.test(error.message);
}

/** The first line of a message, unless it tells something about this PC. */
export function plain(message: string): string | null {
  const [line = ""] = message.trim().split(/\r?\n/, 1);
  return line === "" || INTERNAL.test(line) ? null : line.slice(0, LONGEST);
}
