import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { run as command } from "../../cli/index.ts";
import { type AreaMigrations, AREAS, type Database, openDatabase } from "../../server/database/index.ts";
import { HubItems } from "../../server/hub-items/index.ts";
import { openRegistry, publishObservation, t3SessionKey } from "../../server/library/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import type { T3Cli } from "../../server/t3-sync/index.ts";
import { Codes } from "../../server/t3-threads/codes.ts";
import { StartRecords } from "../../server/t3-threads/records.ts";
import type { HubActivityItem } from "../../shared/hub.ts";
import { type HubArchived, hubItemsSchema, ITEMS_PATH, keptAnswerSchema } from "../../shared/hub-items.ts";
import { build, newHome, start } from "./fixtures.ts";
import { repository } from "./git-fixture.ts";
import { signInTo } from "./sign-in-fixture.ts";

export const NOTHING = { items: [], archived: [] };
export const yes = () => true;
export const threadKey = t3SessionKey("thread-1");
export const startedAt = "2026-12-20T10:00:00.000Z";
export const activity = (id: string, more: Partial<HubActivityItem> = {}): HubActivityItem => ({ id, title: `Title of ${id}`, role: "Implementation", startedAt, notFound: null, ...more });
export const itemOf = (id: string, more: object = {}) => ({ id, title: `Title of ${id}`, type: "Implementation", startedAt, sessions: [], link: null, declined: null, plan: null, ...more });
export const appFolder = (home: string) => openPrivateFolder(home, { create: true }).path;
export const fileOf = (home: string) => join(home, ".upshot-dashboard", "app", "dashboard.sqlite");

/** A registered project in a home folder of its own, with a way to report sessions and to lose them. */
export function registered() {
  const home = newHome();
  const root = repository(home, "atlas");
  const registry = openRegistry(home);
  const { id } = registry.register(root, "Atlas");
  const report = (...sessions: object[]) => {
    const now = Date.now();
    publishObservation(registry, { version: 1, projectId: id, runId: randomUUID(), observedAt: now, assignments: sessions.map((session) => ({
      kind: "session", source: "claude-hook", state: "completed", attemptId: randomUUID(), ...session,
    })) }, now);
  };
  return { home, root, registry, id, report, loseSessions: () => { rmSync(join(registry.store, "observations"), { recursive: true }); } };
}

/** Works in a project's database that no server has open. */
export function inDatabase<Result>(home: string, work: (items: HubItems, database: Database) => Result, areas: readonly AreaMigrations[] = AREAS): Result {
  const database = openDatabase(appFolder(home), areas);
  try {
    return work(new HubItems(database), database);
  } finally {
    database.close();
  }
}

export async function served(home: string, id: string, t3?: T3Cli) {
  const running = await start({ home, ...(t3 === undefined ? {} : { t3 }) });
  const ask = await signInTo(running, home);
  const post = (route: string, body: object) => ask("POST", `${ITEMS_PATH}/${route}`, { project: id, ...body });
  const list = async () => hubItemsSchema.parse((await ask("GET", `${ITEMS_PATH}?project=${id}`)).json());
  /** The Hub section takes a moment after a start, and longer on a busy machine. Asking slows down, because writes have a limit. */
  const eventually = async (route: string, body: object) => {
    for (let tries = 0; ; tries += 1) {
      const answer = await post(route, body);
      if (answer.statusCode !== 409 || tries === 40) return answer;
      await new Promise((resolve) => { setTimeout(resolve, Math.min(1_000, 25 * 2 ** tries)); });
    }
  };
  const keep = async (item: string) => {
    const answer = await eventually("keep", { id: item });
    assert.equal(answer.statusCode, 200, answer.body);
    return keptAnswerSchema.parse(answer.json());
  };
  return { running, ask, post, list, eventually, keep };
}

/** The database of 5.2.0, which has every area but this one, with a start of the Hub. */
export const before = AREAS.filter(({ area }) => area !== "hub-items");
export const begun = (database: Database, project: string) => {
  const press = randomUUID();
  const pressedAt = new Date().toISOString();
  new StartRecords(database).begin({ press, project, title: "A start", kind: "build", pressedAt, base: null }, undefined);
  new Codes(database).make({ action: "build", project, press, pressedAt, slice: "sync/1", repository: null, folder: "atlas" });
};
export const countOf = (home: string, table: string, project: string) => {
  const sql = new DatabaseSync(fileOf(home), { readOnly: true });
  try {
    return Number(sql.prepare(`SELECT count(*) AS found FROM ${table} WHERE project = ?`).get(project)?.["found"]);
  } finally {
    sql.close();
  }
};

/** A project with a record of each kind, beside another one with an item. */
export function withRecords(areas: readonly AreaMigrations[] = AREAS) {
  const project = registered();
  const other = project.registry.register(repository(project.home, "borea"), "Borea").id;
  inDatabase(project.home, (items, database) => {
    for (const one of [project.id, other]) {
      begun(database, one);
      if (areas !== AREAS) continue;
      items.keep(one, activity("one"), yes);
      for (const what of [{ item: "one" }, { plan: "sync.md" }] satisfies HubArchived[]) items.archive(one, what, yes);
    }
  }, areas);
  return { ...project, other, remove: (...args: string[]) => command(["dashboard", "remove", ...args], { home: project.home, folder: build }) };
}
