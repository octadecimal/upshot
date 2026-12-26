import type { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import type { HubActivityItem } from "../../shared/hub.ts";
import { type HubArchived, type HubItem, hubItemSchema, type HubItems as Kept } from "../../shared/hub-items.ts";
import type { HubThread } from "../../shared/hub-threads.ts";
import type { Database, Looked } from "../database/index.ts";

export const AREA = "hub-items";

/** A value that cannot be read costs the item only that value, because an item must not seem lost. */
const rowSchema = z.object({
  id: z.string(), title: z.string(), type: z.string(), started_at: hubItemSchema.shape.startedAt.catch(null),
  sessions: z.string().transform(sessionsOf),
  link: hubItemSchema.shape.link.catch(null),
}).transform(({ started_at: startedAt, ...row }): HubItem => ({ ...row, startedAt }));

function sessionsOf(text: string): string[] {
  try {
    return hubItemSchema.shape.sessions.parse(JSON.parse(text));
  } catch {
    return [];
  }
}

const archivedSchema = z.union([
  z.object({ plan: z.string(), item: z.null() }).transform(({ plan }) => ({ plan })),
  z.object({ plan: z.null(), item: z.string() }).transform(({ item }) => ({ item })),
]);

function itemsOf(sql: DatabaseSync, project: string): HubItem[] {
  return z.array(rowSchema).parse(sql.prepare("SELECT * FROM hub_items WHERE project = ? ORDER BY rowid").all(project));
}

/** Forgets what a project kept and archived, in a database that no server has to have open. An older file has neither. */
export function forgetItems({ sql, versions }: Looked, project: string): void {
  if (!versions.has(AREA)) return;
  sql.prepare("DELETE FROM hub_archived WHERE project = ?").run(project);
  sql.prepare("DELETE FROM hub_items WHERE project = ?").run(project);
}

/**
 * The work that a person kept, and what a person archived. Nothing here ends by itself, and no number of items is too many.
 * `isRegistered` is asked inside a write, so that nothing is added to a project while it is removed.
 */
export class HubItems {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  list(project: string): Kept {
    return this.#database.read((sql) => ({
      items: itemsOf(sql, project),
      archived: z.array(archivedSchema).parse(sql.prepare("SELECT plan, item FROM hub_archived WHERE project = ? ORDER BY rowid").all(project)),
    }));
  }

  /**
   * Keeps recent activity, and gives the ID of its item. Work that is kept already stays as it is. A session has another ID once the
   * record that named it is gone, so it is also known by its hash. Null when the project is gone.
   */
  keep(project: string, { id, title, role, startedAt, sessions = [] }: HubActivityItem, isRegistered: () => boolean): string | null {
    return this.#database.write(AREA, (sql) => {
      if (!isRegistered()) return null;
      const earlier = itemsOf(sql, project).find((item) => item.id === id
        || (role === "Session" && item.type === role && item.sessions.some((session) => sessions.includes(session))));
      if (earlier !== undefined) return earlier.id;
      sql.prepare("INSERT INTO hub_items (project, id, title, type, started_at, sessions) VALUES (?, ?, ?, ?, ?, ?)")
        .run(project, id, title, role, startedAt, JSON.stringify(sessions));
      return id;
    });
  }

  /** Forgets an item, and with it that it was archived. */
  forget(project: string, id: string): void {
    this.#database.write(AREA, (sql) => sql.prepare("DELETE FROM hub_items WHERE project = ? AND id = ?").run(project, id));
  }

  /** Archives a plan or a kept item. False when there is no such item, and null when the project is gone. */
  archive(project: string, what: HubArchived, isRegistered: () => boolean): boolean | null {
    return this.#database.write(AREA, (sql) => {
      if (!isRegistered()) return null;
      if ("item" in what && sql.prepare("SELECT 1 FROM hub_items WHERE project = ? AND id = ?").get(project, what.item) === undefined) return false;
      const [plan, item] = columnsOf(what);
      sql.prepare("INSERT INTO hub_archived (project, plan, item) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(project, plan, item);
      return true;
    });
  }

  bringBack(project: string, what: HubArchived): void {
    const [plan, item] = columnsOf(what);
    this.#database.write(AREA, (sql) => sql.prepare("DELETE FROM hub_archived WHERE project = ? AND plan IS ? AND item IS ?").run(project, plan, item));
  }

  /** Gives each item without a link that of its thread, when exactly one of the threads that T3 just listed is the item's. */
  link(project: string, threads: readonly Pick<HubThread, "key" | "link">[]): void {
    const found = this.list(project).items.flatMap(({ id, link, sessions }) => {
      const [thread, ...others] = link === null ? threads.filter(({ key }) => sessions.includes(key)) : [];
      return thread === undefined || thread.link === null || others.length > 0 ? [] : [{ id, link: thread.link }];
    });
    if (found.length === 0) return;
    this.#database.write(AREA, (sql) => {
      const save = sql.prepare("UPDATE hub_items SET link = ? WHERE project = ? AND id = ? AND link IS NULL");
      for (const { id, link } of found) save.run(link, project, id);
    });
  }

  /** Forgets everything of a project that is not registered any more, as after an older version removed it. */
  prune(isRegistered: (project: string) => boolean): void {
    const projects = this.#database.read((sql) => sql.prepare("SELECT project FROM hub_items UNION SELECT project FROM hub_archived").all())
      .map(({ project }) => String(project));
    for (const project of projects.filter((one) => !isRegistered(one))) {
      this.#database.write(AREA, (sql) => {
        // It can have been registered again since.
        if (!isRegistered(project)) forgetItems({ sql, versions: new Map([[AREA, 1]]) }, project);
      });
    }
  }
}

/** Gives a demo's database what its invented person has kept. */
export function seedItems(database: Database, project: string, kept: readonly { activity: HubActivityItem; link: string | null }[]): void {
  const items = new HubItems(database);
  for (const { activity, link } of kept) {
    items.keep(project, activity, () => true);
    if (link !== null) items.link(project, (activity.sessions ?? []).map((key) => ({ key, link })));
  }
}

function columnsOf(what: HubArchived): [plan: string | null, item: string | null] {
  return "plan" in what ? [what.plan, null] : [null, what.item];
}
