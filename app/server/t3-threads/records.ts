import type { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { type HubStart, MOST_STARTS, startReasonSchema, startStateSchema } from "../../shared/hub-threads.ts";
import { timeSchema } from "../../shared/values.ts";
import type { Database, Looked } from "../database/index.ts";
import { t3SessionKey } from "../library/index.ts";
import { FOLLOW_STARTS } from "./codes.ts";

const AREA = "hub-starts";

// A state that this version does not know promises nothing.
const rowSchema = z.object({
  press: z.uuid(), project: z.string(), title: z.string(), kind: z.string(), pressed_at: timeSchema,
  state: startStateSchema.catch("unclear"), reason: startReasonSchema.nullable().catch(null),
  thread: z.string().nullable(), environment: z.string().nullable(),
});

/** A start as it is stored, with T3's own IDs, which never leave the server. */
export type StartRecord = z.infer<typeof rowSchema>;
export type NewStart = Pick<StartRecord, "press" | "project" | "title" | "kind"> & { pressedAt: string; base: string | null };
/** How a start ended. */
export type Ended =
  | { state: "started"; thread: string; environment: string }
  | { state: "not-started"; reason: NonNullable<HubStart["reason"]> }
  | { state: "unclear" };

/** What the page gets of a record. */
export function shownStart({ press, title, kind, pressed_at: pressedAt, state, reason, thread }: Omit<StartRecord, "project" | "environment">): HubStart {
  return { press, title, kind, pressedAt, state, reason, thread: thread === null ? null : t3SessionKey(thread) };
}

/** Forgets a project's starts in a database that no server has to have open. An older file may have none. */
export function forgetStarts({ sql, versions }: Looked, project: string): void {
  if (versions.has(AREA)) sql.prepare("DELETE FROM hub_starts WHERE project = ?").run(project);
}

/** The threads that the Hub started. A record says only that, and nothing about what a thread does. */
export class StartRecords {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  /** A project's starts, newest first. */
  list(project: string): StartRecord[] {
    return this.#rows((sql) => sql.prepare("SELECT * FROM hub_starts WHERE project = ? ORDER BY pressed_at DESC, rowid DESC").all(project));
  }

  find(press: string): StartRecord | null {
    return this.#rows((sql) => sql.prepare("SELECT * FROM hub_starts WHERE press = ?").all(press))[0] ?? null;
  }

  /** Writes a start before anything runs for it. False when another one of the project has not ended. The failed one that it replaces goes. */
  begin({ press, project, title, kind, pressedAt, base }: NewStart, replaces: string | undefined): boolean {
    return this.#database.write(AREA, (sql) => {
      if (sql.prepare("SELECT 1 FROM hub_starts WHERE project = ? AND state = 'starting'").get(project) !== undefined) return false;
      if (replaces !== undefined) sql.prepare("DELETE FROM hub_starts WHERE press = ? AND project = ? AND state = 'not-started'").run(replaces, project);
      sql.prepare("INSERT INTO hub_starts (press, project, title, kind, pressed_at, state, base) VALUES (?, ?, ?, ?, ?, 'starting', ?)")
        .run(press, project, title, kind, pressedAt, base);
      // By arrival, because the clock can have been set back.
      sql.prepare(`DELETE FROM hub_starts WHERE project = ? AND rowid NOT IN (
        SELECT rowid FROM hub_starts WHERE project = ? ORDER BY rowid DESC LIMIT ?)`).run(project, project, MOST_STARTS);
      return true;
    });
  }

  /**
   * Writes how a start ended. False when it had ended already or its record is gone, which then stays as it is. T3's answer says
   * which start made a thread, so a record that was given that thread by hand meanwhile may have started again, and is unclear.
   */
  end(press: string, ended: Ended): boolean {
    const { state, reason, thread, environment } = { reason: null, thread: null, environment: null, ...ended };
    return this.#database.write(AREA, (sql) => {
      const changes = sql.prepare("UPDATE hub_starts SET state = ?, reason = ?, thread = ?, environment = ? WHERE press = ? AND state = 'starting'")
        .run(state, reason, thread, environment, press).changes;
      if (changes === 0) return false;
      if (thread !== null) {
        sql.prepare("UPDATE hub_starts SET state = 'unclear', thread = NULL, environment = NULL WHERE thread = ? AND environment = ? AND press <> ?")
          .run(thread, environment, press);
        sql.exec(FOLLOW_STARTS);
      }
      return true;
    });
  }

  /** The threads that any project's record already has, by environment and ID. */
  threads(): Set<string> {
    return new Set(this.#rows((sql) => sql.prepare("SELECT * FROM hub_starts WHERE thread IS NOT NULL").all())
      .map(({ thread, environment }) => `${String(environment)}/${String(thread)}`));
  }

  /**
   * Gives a start that may have started the thread that was found for it. False when it is unclear no more, another record has the
   * thread, or `mayBeOf` finds another start of the project that could have made it.
   */
  link(press: string, thread: string, environment: string, mayBeOf: (other: StartRecord, record: StartRecord) => boolean): boolean {
    return this.#database.write(AREA, (sql) => {
      const all = sql.prepare("SELECT * FROM hub_starts").all().flatMap((row) => rowSchema.safeParse(row).data ?? []);
      const record = all.find((one) => one.press === press);
      if (record?.state !== "unclear" || all.some((other) => other.project === record.project && mayBeOf(other, record))) return false;
      const isLinked = sql.prepare(`UPDATE hub_starts SET state = 'started', reason = NULL, thread = ?, environment = ?
        WHERE press = ? AND NOT EXISTS (SELECT 1 FROM hub_starts WHERE thread = ? AND environment = ?)`)
        .run(thread, environment, press, thread, environment).changes > 0;
      if (isLinked) sql.exec(FOLLOW_STARTS);
      return isLinked;
    });
  }

  /** A start that nothing in this server runs any more ended without a result, as after a crash. */
  settle(running: ReadonlySet<string>): void {
    const lost = this.#rows((sql) => sql.prepare("SELECT * FROM hub_starts WHERE state = 'starting'").all()).filter(({ press }) => !running.has(press));
    for (const { press } of lost) this.end(press, { state: "unclear" });
  }

  /** Forgets a start that has ended. False when there is none. */
  remove(project: string, press: string): boolean {
    return this.#database.write(AREA, (sql) => sql.prepare("DELETE FROM hub_starts WHERE press = ? AND project = ? AND state <> 'starting'").run(press, project).changes) > 0;
  }

  /** Forgets every start of a project that is not registered any more. */
  prune(isRegistered: (project: string) => boolean): void {
    const projects = this.#database.read((sql) => sql.prepare("SELECT DISTINCT project FROM hub_starts").all()).map(({ project }) => String(project));
    for (const project of projects.filter((one) => !isRegistered(one))) {
      this.#database.write(AREA, (sql) => sql.prepare("DELETE FROM hub_starts WHERE project = ?").run(project));
    }
  }

  /** A row that cannot be read hides no other. */
  #rows(query: (sql: DatabaseSync) => unknown[]): StartRecord[] {
    return this.#database.read(query).flatMap((row) => rowSchema.safeParse(row).data ?? []);
  }
}
