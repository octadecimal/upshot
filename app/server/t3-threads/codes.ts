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
/** A clock that was set back can leave a press this far ahead. One further ahead says nothing about when it was. */
const CLOCK_STEP_MS = 5 * 60 * 1000;
const HIDDEN = "(not shown here)";
/** How many places of one text are looked up as a code. A run that would go past this is hidden without a look. */
const MOST_TRIED = 20_000;

const rowSchema = z.object({
  action: z.enum(["build", "merge"]), project: z.string(), repository: z.string().nullable(), folder: z.string().nullable(), subject: z.string(),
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

  /**
   * A text without the codes in it. Whatever follows "Hub code:" is hidden, and so is every run of 64 characters that is a code
   * of the records, wherever it stands and in capitals too: in a command, between marks or quoted alone. Any other value of
   * that form stays. A run that is too long to look up is hidden whole, because a code could stand in it.
   */
  hide(text: string): string {
    const RUN = /[0-9a-f]{64,}/gi;
    const marked = text.replace(/(Hub code: )[0-9a-f]{64}/gi, `$1${HIDDEN}`);
    // A code can stand anywhere in a longer run of such characters.
    const [tried, unchecked] = [new Set<string>(), new Set<string>()];
    let places = 0;
    for (const [run] of marked.matchAll(RUN)) {
      const more = run.length - 63;
      if (places + more > MOST_TRIED) {
        unchecked.add(run);
        continue;
      }
      places += more;
      const lower = run.toLowerCase();
      for (let at = 0; at < more; at += 1) tried.add(lower.slice(at, at + 64));
    }
    if (tried.size + unchecked.size === 0) return marked;
    const known = this.#database.read((sql) => {
      const has = sql.prepare("SELECT 1 FROM hub_codes WHERE hash = ?");
      return [...tried].filter((one) => has.get(hashOf(one)) !== undefined);
    });
    return marked.replace(RUN, (run) => {
      if (unchecked.has(run)) return HIDDEN;
      let shown = run;
      // The words that take a code's place are as long in small letters, so a place found there is the place here.
      for (const code of known) {
        for (let at = shown.toLowerCase().indexOf(code); at !== -1; at = shown.toLowerCase().indexOf(code)) shown = `${shown.slice(0, at)}${HIDDEN}${shown.slice(at + 64)}`;
      }
      return shown;
    });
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
 * The record of a code, read without changing the database. Null when there is no database, no such area, no such code, when the
 * code is older than 30 days or from a time that has not come, or when its project is not registered now. It throws when the
 * file cannot be read, or when a newer version wrote the area.
 */
export function sentWith(folder: string, code: string, now: number, isRegistered: (project: string) => boolean): Sent | null {
  if (!CODE.test(code)) return null;
  return lookAt(folder, ({ sql, versions }) => {
    const step = versions.get(AREA) ?? 0;
    if (step > KNOWN_STEP) throw new DatabaseRefused("newer");
    if (step === 0) return null;
    const row = sql.prepare("SELECT action, project, repository, folder, subject, pressed_at, thread FROM hub_codes WHERE hash = ?").get(hashOf(code));
    if (row === undefined) return null;
    const { action, project, repository, folder: registered, subject, pressed_at: pressedAt, thread } = rowSchema.parse(row);
    const pressed = Date.parse(pressedAt);
    if (!(pressed > now - KEPT_MS) || pressed > now + CLOCK_STEP_MS) return null;
    // A server deletes the records of a project that was removed, but none may have run since.
    if (!isRegistered(project)) return null;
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

/** The schemes of an address that Git takes as a URL. */
const SCHEMES = new Set(["https:", "http:", "ssh:", "git:", "git+ssh:", "ssh+git:", "ftp:", "ftps:", "file:"]);

/**
 * An address in one of three forms that are known to hold no secret afterwards: a URL with one of Git's schemes, without its name,
 * password, query and fragment; `host:path`, without a name before it; or a path on this PC. Null for anything else, such as a
 * remote helper's `name::address`, because nobody knows where such a form keeps a secret.
 */
export function withoutCredentials(address: string): string | null {
  if (address === "" || address.length > LONGEST_ADDRESS || /[\p{Cc}\s]/u.test(address)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(address)) {
    const parsed = URL.parse(address);
    if (parsed === null || !SCHEMES.has(parsed.protocol)) return null;
    parsed.username = "";
    parsed.password = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.href;
  }
  // A path on this PC: from the root, from a drive, or beside the folder.
  if (/^(?:[/\\]|[A-Za-z]:[/\\]|\.\.?[/\\])/.test(address)) return address;
  // The short form of an SSH address, such as `git@host:owner/name`. Whatever stands before the host can hold a password.
  const slash = address.search(/[/\\]/);
  const at = (slash === -1 ? address : address.slice(0, slash)).lastIndexOf("@");
  const short = address.slice(at + 1);
  return /^[A-Za-z0-9][A-Za-z0-9.-]+:[^:@?#]+$/.test(short) ? short : null;
}
