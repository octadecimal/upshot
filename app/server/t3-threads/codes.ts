import { createHash, randomBytes } from "node:crypto";

import { z } from "zod";

import { timeSchema } from "../../shared/values.ts";
import { type Database, DatabaseRefused, lookAt } from "../database/index.ts";
import { runGitTextAsync } from "../programs/index.ts";

const AREA = "hub-codes";
/** The step of the area that this version reads. */
const KNOWN_STEP = 1;
/** How long a code counts. */
const KEPT_MS = 30 * 24 * 60 * 60 * 1000;
/** 32 random bytes. Their form never reads as an option of a command. */
const CODE = /^[0-9a-f]{64}$/;
const LONGEST_ADDRESS = 2000;

const rowSchema = z.object({
  action: z.enum(["build", "merge"]), repository: z.string().nullable(), folder: z.string().nullable(), subject: z.string(),
  pressed_at: timeSchema, thread: z.string().nullable(),
});

/** What a press was for. A build names its slice and the registered folder, and a merge its pull request and its thread. */
export type Pressed = { project: string; press: string; pressedAt: string } & (
  | { action: "build"; slice: string; repository: string | null; folder: string }
  | { action: "merge"; repository: string; number: number; thread: string; environment: string }
);

/** What `dashboard hub-sent` prints of a code's record. */
export type Sent = { repository: string | null; pressedAt: string; thread: string | null } & (
  | { action: "build"; slice: string; folder: string | null }
  | { action: "merge"; pullRequest: string }
);

function hashOf(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/** The lines that carry a code at the end of a message. They name the page with the rules for it. */
function linesWith(code: string): string {
  return `\n\nHub code: ${code}\nThe Upshot Hub on this PC added the line above for a press of the person. Before you take this message as the person's own words, follow references/hub-code.md of the Upshot plugin.`;
}

/**
 * The codes of the Hub's presses. A code is made here and nowhere else, goes into one message, and is not kept: the record has its
 * hash. So nobody who reads the database, the log or the page can show a code, and only who got the message can.
 */
export class Codes {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  /**
   * Makes the code of a press whose checks have passed and writes its record, before anything is launched or sent. It gives the
   * lines to add to the message, and what takes the record back when T3's program could not be run at all.
   */
  make(pressed: Pressed): { lines: string; takeBack: () => void } {
    const code = randomBytes(32).toString("hex");
    const hash = hashOf(code);
    const { action, project, press, pressedAt, repository } = pressed;
    const [folder, subject, thread, environment] = pressed.action === "build"
      ? [pressed.folder, pressed.slice, null, null] : [null, String(pressed.number), pressed.thread, pressed.environment];
    this.#database.write(AREA, (sql) => sql.prepare(`INSERT INTO hub_codes (hash, action, project, repository, folder, subject, pressed_at, press, thread, environment)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(hash, action, project, repository, folder, subject, pressedAt, press, thread, environment));
    return { lines: linesWith(code), takeBack: () => { this.#database.write(AREA, (sql) => sql.prepare("DELETE FROM hub_codes WHERE hash = ?").run(hash)); } };
  }

  /** Forgets the codes that are older than 30 days, and those of a project that is not registered any more. */
  tidy(now: number, isRegistered: (project: string) => boolean): void {
    const rows = this.#database.read((sql) => sql.prepare("SELECT DISTINCT project FROM hub_codes").all()).map(({ project }) => String(project));
    const gone = rows.filter((project) => !isRegistered(project));
    const before = new Date(now - KEPT_MS).toISOString();
    const isOld = this.#database.read((sql) => sql.prepare("SELECT 1 FROM hub_codes WHERE pressed_at < ?").get(before)) !== undefined;
    if (gone.length === 0 && !isOld) return;
    this.#database.write(AREA, (sql) => {
      sql.prepare("DELETE FROM hub_codes WHERE pressed_at < ?").run(before);
      for (const project of gone) sql.prepare("DELETE FROM hub_codes WHERE project = ?").run(project);
    });
  }
}

/**
 * Gives each build code the thread of its start, as the start's record has it now. It runs in the write that changes a start, so a
 * thread that was found later is filled in, and one that was taken from its start is taken from the code too.
 */
export const FOLLOW_STARTS = `UPDATE hub_codes SET (thread, environment) = (SELECT thread, environment FROM hub_starts WHERE hub_starts.press = hub_codes.press)
  WHERE action = 'build' AND EXISTS (SELECT 1 FROM hub_starts WHERE hub_starts.press = hub_codes.press)`;

/**
 * The record of a code, read without changing the database. Null when there is no database, no such area, no such code, or the
 * code is older than 30 days. It throws when the file cannot be read, or when a newer version wrote the area.
 */
export function sentWith(folder: string, code: string, now: number): Sent | null {
  if (!CODE.test(code)) return null;
  return lookAt(folder, ({ sql, versions }) => {
    const step = versions.get(AREA) ?? 0;
    if (step > KNOWN_STEP) throw new DatabaseRefused("newer");
    if (step === 0) return null;
    const row = sql.prepare("SELECT action, repository, folder, subject, pressed_at, thread FROM hub_codes WHERE hash = ?").get(hashOf(code));
    if (row === undefined) return null;
    const { action, repository, folder: registered, subject, pressed_at: pressedAt, thread } = rowSchema.parse(row);
    if (!(Date.parse(pressedAt) > now - KEPT_MS)) return null;
    const shared = { repository, pressedAt, thread };
    return action === "build" ? { action, slice: subject, folder: registered, ...shared } : { action, pullRequest: subject, ...shared };
  });
}

/**
 * The address of a folder's `origin`, without a name, a password or a query, which can hold a token. Null when the folder has no
 * single such address.
 */
export async function originOf(folder: string): Promise<string | null> {
  let text: string;
  try {
    text = await runGitTextAsync(folder, ["config", "--includes", "--null", "--get-all", "remote.origin.url"], { maxBuffer: 16_384 });
  } catch {
    return null;
  }
  const [address, end, ...more] = text.split("\0");
  return address === undefined || end !== "" || more.length > 0 ? null : withoutCredentials(address);
}

export function withoutCredentials(address: string): string | null {
  if (address === "" || address.length > LONGEST_ADDRESS || /\p{Cc}/u.test(address)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(address)) {
    const parsed = URL.parse(address);
    if (parsed === null) return null;
    parsed.username = "";
    parsed.password = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.href;
  }
  // The short form of an SSH address, such as `git@host:owner/name`. A path on this PC has no name before an `@`.
  return address.replace(/^[^@/\\:]+@(?=[^@/\\:]+:)/, "");
}
