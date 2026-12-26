import { lstatSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

import { z } from "zod";

import { activity } from "./migrations/activity.ts";
import { alerts } from "./migrations/alerts.ts";
import { devices } from "./migrations/devices.ts";
import { hubCodes } from "./migrations/hub-codes.ts";
import { hubItems } from "./migrations/hub-items.ts";
import { hubStarts } from "./migrations/hub-starts.ts";
import { inbox } from "./migrations/inbox.ts";
import { quota } from "./migrations/quota.ts";
import { settings } from "./migrations/settings.ts";

/**
 * One area's schema changes, oldest first. A change's number is its place in the list, so a released one is never
 * edited, moved or removed. An area that has no tables yet has an empty list.
 */
export interface AreaMigrations {
  area: string;
  steps: readonly string[];
}

export const AREAS = [activity, devices, alerts, inbox, quota, settings, hubStarts, hubCodes, hubItems] as const;
const FILE = "dashboard.sqlite";
const LOCK_WAIT_MS = 5_000;
const CHECK_MS = 500;
const HOW_TO_WRITE = "PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON";

/** The file was written by a newer version of Upshot, or is not this database. Nothing in it was changed. */
export class DatabaseRefused extends Error {
  readonly reason: "newer" | "unreadable" | "unsafe";

  constructor(reason: DatabaseRefused["reason"], cause?: unknown) {
    super({
      newer: "The dashboard's data was written by a newer version of Upshot.",
      unreadable: "The dashboard's data file cannot be read.",
      unsafe: "The dashboard's data file is not a private file of its own.",
    }[reason], { cause });
    this.name = "DatabaseRefused";
    this.reason = reason;
  }
}

export interface Database {
  /** Reads in one transaction, so that every statement sees the same moment. */
  read<Result>(query: (sql: DatabaseSync) => Result): Result;
  /** Checks and changes in one transaction, then tells everyone who watches the area, in every process. */
  write<Result>(area: string, change: (sql: DatabaseSync) => Result): Result;
  /** Calls back after each change to an area. A change that another process made is seen within a second. */
  watch(area: string, changed: () => void): () => void;
  close(): void;
}

/** Opens the app's one database in `folder`, creating it and bringing every area up to date. */
export function openDatabase(folder: string, areas: readonly AreaMigrations[] = AREAS): Database {
  const file = join(folder, FILE);
  entriesOf(file);
  const sql = new DatabaseSync(file, { timeout: LOCK_WAIT_MS });
  try {
    // Looks first, because turning on the write-ahead log already changes the file.
    versionsIn(sql, areas);
    turnOnLog(sql);
    sql.exec(HOW_TO_WRITE);
    migrate(sql, areas);
    return new SharedDatabase(sql);
  } catch (error) {
    sql.close();
    throw refusalOf(error);
  }
}

/** The file with its log and the log's index, as far as they are there. One that is not a private file of its own is refused. */
function entriesOf(file: string) {
  const entries = ["", "-wal", "-shm"].map((suffix) => lstatSync(file + suffix, { throwIfNoEntry: false }));
  if (entries.some((entry) => entry !== undefined && (!entry.isFile() || entry.nlink > 1))) throw new DatabaseRefused("unsafe");
  return entries;
}

/** Another program held the database for as long as a write waits. */
export class InUse extends DatabaseRefused {
  constructor(cause: unknown) {
    super("unreadable", cause);
  }
}

/**
 * Changes a database that exists, whether or not a server has it open, and tells everyone who watches one of `areas`. It never
 * creates, migrates or upgrades it. Null when there is no file. An older file can lack an area, so `change` looks at `versions`
 * first. A file with anything from a newer version is refused, because this version does not know all that it holds. The look
 * comes first, because SQLite can change a file as soon as it is opened for writing, and again when it is closed.
 */
export function changeExisting<Result>(folder: string, areas: readonly string[], change: (looked: Looked) => Result): Result | null {
  const found = lookAt(folder, ({ sql }) => versionsIn(sql, AREAS));
  if (found === null) return null;
  if (found.size === 0) throw new DatabaseRefused("unreadable");
  const address = pathToFileURL(join(folder, FILE));
  // Without this SQLite would make the file again when it goes in this moment.
  address.searchParams.set("mode", "rw");
  let sql: DatabaseSync | undefined;
  try {
    sql = new DatabaseSync(address, { timeout: LOCK_WAIT_MS });
    sql.exec(HOW_TO_WRITE);
    const opened = sql;
    return transaction(opened, "IMMEDIATE", () => {
      const versions = versionsIn(opened, AREAS);
      const result = change({ sql: opened, versions });
      for (const area of areas) if (versions.has(area)) opened.prepare("UPDATE areas SET changes = changes + 1 WHERE area = ?").run(area);
      return result;
    });
  } catch (error) {
    throw refusalOf(error);
  } finally {
    if (sql?.isOpen === true) sql.close();
  }
}

function refusalOf(error: unknown): DatabaseRefused {
  if (error instanceof DatabaseRefused) return error;
  return busySchema.safeParse(error).success ? new InUse(error) : new DatabaseRefused("unreadable", error);
}

/** A look found a log that a server left without closing. Only a start of the dashboard reads it, because that changes files. */
export class LeftOpen extends DatabaseRefused {
  constructor() {
    super("unreadable");
  }
}

/** What a look at the database found: `versions` has the step that each area of the file is at. */
export interface Looked {
  sql: DatabaseSync;
  versions: ReadonlyMap<string, number>;
}

/**
 * Looks at the database as it is. It never creates, migrates or upgrades it, and makes no file that was not there when it looked.
 * Null when there is no file. A file that a newer version wrote is read too, so `query` checks the step of the area that it reads.
 * One case is left to SQLite: if a server closes between this look and the open, it has just deleted the log and its index, and
 * SQLite makes them again, empty.
 */
export function lookAt<Result>(folder: string, query: (looked: Looked) => Result): Result | null {
  const file = join(folder, FILE);
  const entries = entriesOf(file);
  if (entries[0] === undefined) return null;
  // A log without its index was left by a server that did not close. Reading it would make the index, so only a start reads it.
  if (entries[1] !== undefined && entries[2] === undefined) throw new LeftOpen();
  // While a server has the file open, it has a log and its index beside it, and reading through them changes neither. Without a
  // log nobody has it open, and only an immutable look keeps SQLite from creating one.
  const address = pathToFileURL(file);
  if (entries[1] === undefined) address.searchParams.set("immutable", "1");
  let sql: DatabaseSync | undefined;
  try {
    sql = new DatabaseSync(address, { readOnly: true, timeout: LOCK_WAIT_MS });
    const opened = sql;
    return transaction(opened, "DEFERRED", () => {
      const ready = opened.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'areas'").get() !== undefined;
      const rows = ready ? z.array(versionSchema).parse(opened.prepare("SELECT area, version FROM areas WHERE version > 0").all()) : [];
      return query({ sql: opened, versions: new Map(rows.map(({ area, version }) => [area, version])) });
    });
  } catch (error) {
    throw refusalOf(error);
  } finally {
    if (sql?.isOpen === true) sql.close();
  }
}

/** SQLite waits for a lock everywhere but here: it refuses at once when another process writes to a file that has no log yet. */
function turnOnLog(sql: DatabaseSync): void {
  const limit = performance.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      sql.exec("PRAGMA journal_mode = WAL");
      return;
    } catch (error) {
      if (!busySchema.safeParse(error).success || performance.now() > limit) throw error;
      Atomics.wait(PAUSE, 0, 0, 10);
    }
  }
}

const PAUSE = new Int32Array(new SharedArrayBuffer(4));
/** The low byte is the kind of error, and the rest says more about it. */
const busySchema = z.object({ errcode: z.int().refine((code) => (code & 0xff) === 5) });
const versionSchema = z.object({ area: z.string(), version: z.int().positive() });

function versionsIn(sql: DatabaseSync, areas: readonly AreaMigrations[]): Map<string, number> {
  const ready = sql.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'areas'").get() !== undefined;
  const rows = ready ? z.array(versionSchema).parse(sql.prepare("SELECT area, version FROM areas WHERE version > 0").all()) : [];
  const known = new Map(areas.map(({ area, steps }) => [area, steps.length]));
  if (rows.some(({ area, version }) => version > (known.get(area) ?? 0))) throw new DatabaseRefused("newer");
  return new Map(rows.map(({ area, version }) => [area, version]));
}

function migrate(sql: DatabaseSync, areas: readonly AreaMigrations[]): void {
  const behind = () => {
    const versions = versionsIn(sql, areas);
    return areas.filter(({ area, steps }) => (versions.get(area) ?? 0) < steps.length).map((one) => ({ ...one, from: versions.get(one.area) ?? 0 }));
  };
  // Two processes may open a new file at once. The second one waits here, and then finds nothing left to do.
  transaction(sql, "IMMEDIATE", () => {
    sql.exec("CREATE TABLE IF NOT EXISTS areas (area TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0, changes INTEGER NOT NULL DEFAULT 0) STRICT");
    for (const { area, steps, from } of behind()) {
      for (const step of steps.slice(from)) sql.exec(step);
      sql.prepare("INSERT INTO areas (area, version) VALUES (?, ?) ON CONFLICT (area) DO UPDATE SET version = excluded.version").run(area, steps.length);
    }
  });
}

function transaction<Result>(sql: DatabaseSync, kind: "DEFERRED" | "IMMEDIATE", work: () => Result): Result {
  sql.exec(`BEGIN ${kind}`);
  try {
    const result = work();
    sql.exec("COMMIT");
    return result;
  } catch (error) {
    if (sql.isTransaction) sql.exec("ROLLBACK");
    throw error;
  }
}

class SharedDatabase implements Database {
  readonly #sql: DatabaseSync;
  readonly #watchers = new Map<string, Set<() => void>>();
  readonly #timer: NodeJS.Timeout;
  #dataVersion: number;
  #changes: Map<string, number>;

  constructor(sql: DatabaseSync) {
    this.#sql = sql;
    this.#dataVersion = this.#readDataVersion();
    this.#changes = this.#readChanges();
    this.#timer = setInterval(() => { this.#look(); }, CHECK_MS);
    this.#timer.unref();
  }

  read<Result>(query: (sql: DatabaseSync) => Result): Result {
    return transaction(this.#sql, "DEFERRED", () => query(this.#sql));
  }

  write<Result>(area: string, change: (sql: DatabaseSync) => Result): Result {
    const result = transaction(this.#sql, "IMMEDIATE", () => {
      const changed = change(this.#sql);
      this.#sql.prepare("INSERT INTO areas (area, changes) VALUES (?, 1) ON CONFLICT (area) DO UPDATE SET changes = changes + 1").run(area);
      return changed;
    });
    this.#announce();
    return result;
  }

  watch(area: string, changed: () => void): () => void {
    const watchers = this.#watchers.get(area) ?? new Set();
    this.#watchers.set(area, watchers.add(changed));
    return () => { watchers.delete(changed); };
  }

  close(): void {
    clearInterval(this.#timer);
    this.#watchers.clear();
    if (this.#sql.isOpen) this.#sql.close();
  }

  /** SQLite raises `data_version` only when another connection committed, so a quiet check reads no table. */
  #look(): void {
    try {
      const version = this.#readDataVersion();
      if (version === this.#dataVersion) return;
      this.#announce();
      this.#dataVersion = version;
    } catch {
      // The file is locked or gone for the moment. The next check looks again.
    }
  }

  #announce(): void {
    const before = this.#changes;
    this.#changes = this.#readChanges();
    for (const [area, changes] of this.#changes) {
      if (changes !== (before.get(area) ?? 0)) for (const changed of this.#watchers.get(area) ?? []) changed();
    }
  }

  #readDataVersion(): number {
    return z.object({ data_version: z.number() }).parse(this.#sql.prepare("PRAGMA data_version").get()).data_version;
  }

  #readChanges(): Map<string, number> {
    const rows = z.array(z.object({ area: z.string(), changes: z.number() })).parse(this.#sql.prepare("SELECT area, changes FROM areas").all());
    return new Map(rows.map(({ area, changes }) => [area, changes]));
  }
}
