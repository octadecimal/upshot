import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs, { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { movedCommands } from "../../cli/entry.ts";
import { run as command } from "../../cli/index.ts";
import { openDataCore, openDemoCore } from "../../server/data/index.ts";
import { type AreaMigrations, AREAS, type Database, openDatabase } from "../../server/database/index.ts";
import { Pairing } from "../../server/devices/index.ts";
import { HubItems } from "../../server/hub-items/index.ts";
import { Identity } from "../../server/identity/index.ts";
import { buildDashboardSnapshot, openRegistry, publishObservation, readObservations, t3SessionKey } from "../../server/library/index.ts";
import { createServer, routesOf } from "../../server/listener/index.ts";
import { noLog } from "../../server/log/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import type { T3Cli } from "../../server/t3-sync/index.ts";
import { Codes } from "../../server/t3-threads/codes.ts";
import { StartRecords } from "../../server/t3-threads/records.ts";
import { type HubActivityItem, hubSectionSchema } from "../../shared/hub.ts";
import { type HubArchived, hubItemsSchema, ITEMS_PATH, keptAnswerSchema } from "../../shared/hub-items.ts";
import { type HubThread, T3_APP, THREADS_PATH } from "../../shared/hub-threads.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { startDemoServer } from "./demo-server.ts";
import { build, BUILD_INFO, newHome, start } from "./fixtures.ts";
import { repository } from "./git-fixture.ts";
import { signInTo } from "./sign-in-fixture.ts";

const NOTHING = { items: [], archived: [] };
const yes = () => true;
const threadKey = t3SessionKey("thread-1");
const startedAt = "2026-12-20T10:00:00.000Z";
const activity = (id: string, more: Partial<HubActivityItem> = {}): HubActivityItem => ({ id, title: `Title of ${id}`, role: "Implementation", startedAt, notFound: null, ...more });
const itemOf = (id: string, more: object = {}) => ({ id, title: `Title of ${id}`, type: "Implementation", startedAt, sessions: [], link: null, ...more });
const appFolder = (home: string) => openPrivateFolder(home, { create: true }).path;
const fileOf = (home: string) => join(home, ".upshot-dashboard", "app", "dashboard.sqlite");

/** A registered project in a home folder of its own, with a way to report sessions and to lose them. */
function registered() {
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
function inDatabase<Result>(home: string, work: (items: HubItems, database: Database) => Result, areas: readonly AreaMigrations[] = AREAS): Result {
  const database = openDatabase(appFolder(home), areas);
  try {
    return work(new HubItems(database), database);
  } finally {
    database.close();
  }
}

async function served(home: string, id: string, t3?: T3Cli) {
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

test("kept work stays after its session record is gone, a restart, and with T3 actions off", async () => {
  const { home, id, report, loseSessions } = registered();
  report({ id: "one", title: "Pin a plan", sessionKey: threadKey, startedAt: Date.parse(startedAt) }, { id: "bare", title: "No start" });
  const first = await served(home, id);
  const kept = await first.keep("one");
  assert.equal(kept.kept, "one");
  const one = { id: "one", title: "Pin a plan", type: "Session", startedAt, sessions: [threadKey], link: null };
  const bare = { id: "bare", title: "No start", type: "Session", startedAt: null, sessions: [], link: null };
  assert.deepEqual(kept.items, [one]);
  assert.deepEqual((await first.keep("bare")).items, [one, bare]);
  assert.equal((await first.eventually("archive", { what: { plan: "sync.md" } })).statusCode, 200);
  assert.equal((await first.post("archive", { what: { item: "bare" } })).statusCode, 200);
  loseSessions();
  await first.running.stop();

  const next = await served(home, id);
  assert.deepEqual(await next.list(), { items: [one, bare], archived: [{ plan: "sync.md" }, { item: "bare" }] });
  // Another window still shows the activity and keeps it again.
  assert.deepEqual((await next.keep("one")).items, [one, bare]);
  const brought = hubItemsSchema.parse((await next.post("bring-back", { what: { plan: "sync.md" } })).json());
  assert.deepEqual(brought.archived, [{ item: "bare" }]);
  // Forgetting an item forgets that it was archived, so keeping it again does not hide it.
  assert.deepEqual(hubItemsSchema.parse((await next.post("forget", { id: "bare" })).json()), { items: [one], archived: [] });
});

test("only what the Hub shows can be kept or archived, and the server takes everything but the ID from it", async () => {
  const { home, id, report } = registered();
  report({ id: "one", title: "Pin a plan" });
  const { keep, post, ask, list } = await served(home, id);
  await keep("one");
  const before = await list();
  for (const [route, body, status] of [
    ["keep", { id: "none" }, 409], ["keep", { id: "one", title: "Other" }, 400], ["keep", { id: "" }, 400], ["archive", { what: { item: "none" } }, 409],
    ["archive", { what: { plan: "none.md" } }, 409], ["archive", { what: { plan: "sync.md", item: "one" } }, 400], ["archive", { what: {} }, 400],
    ["forget", { id: "none" }, 200], ["bring-back", { what: { item: "one" } }, 200], ["keep", { project: "a".repeat(64), id: "one" }, 404],
  ] as const) assert.equal((await post(route, body)).statusCode, status, `${route} ${JSON.stringify(body)}`);
  assert.equal((await ask("GET", `${ITEMS_PATH}?project=${"a".repeat(64)}`)).statusCode, 404);
  assert.equal((await ask("GET", ITEMS_PATH)).statusCode, 400);
  assert.deepEqual(await list(), before);
});

test("two windows that keep the same work make one record", async () => {
  const { home, id, report } = registered();
  report({ id: "one", title: "Pin a plan" });
  const { keep, post, list } = await served(home, id);
  await keep("one");
  await post("forget", { id: "one" });
  const answers = await Promise.all(Array.from({ length: 5 }, () => keep("one")));
  assert.ok(answers.every(({ items, kept }) => kept === "one" && items.length === 1));
  await Promise.all(Array.from({ length: 5 }, () => post("archive", { what: { item: "one" } })));
  assert.deepEqual((await list()).archived, [{ item: "one" }]);

  // A session has another ID once the first record of it is gone, and a window can still show the old one.
  inDatabase(newHome(), (items, database) => {
    const session: Partial<HubActivityItem> = { role: "Session", sessions: [threadKey] };
    assert.equal(items.keep("a", activity("hook", session), yes), "hook");
    assert.equal(new HubItems(database).keep("a", activity("t3", session), yes), "hook");
    assert.equal(items.keep("a", activity("task", { sessions: [threadKey] }), yes), "task", "a task is work of its own");
    assert.equal(items.keep("b", activity("t3", session), yes), "t3", "another project has its own");
    assert.deepEqual([items.list("a").items.length, items.list("b").items.length], [2, 1]);
  });
});

test("no number of kept items is too many", () => {
  inDatabase(newHome(), (items) => {
    for (let index = 0; index < 520; index += 1) items.keep("a", activity(String(index)), yes);
    assert.deepEqual([items.list("a").items.length, items.list("a").items[0]?.id], [520, "0"]);
  });
});

test("a value that cannot be read costs an item only that value", () => {
  inDatabase(newHome(), (items, database) => {
    items.keep("a", activity("one"), yes);
    database.write("hub-items", (sql) => sql.exec("UPDATE hub_items SET type = 'Later', started_at = 'soon', sessions = '[', link = 'https://evil.example/'"));
    assert.deepEqual(items.list("a").items, [itemOf("one", { type: "Later", startedAt: null })]);
  });
});

/** The database of 5.2.0, which has every area but this one, with a start of the Hub. */
const before = AREAS.filter(({ area }) => area !== "hub-items");
const begun = (database: Database, project: string) => {
  const press = randomUUID();
  const pressedAt = new Date().toISOString();
  new StartRecords(database).begin({ press, project, title: "A start", kind: "build", pressedAt, base: null }, undefined);
  new Codes(database).make({ action: "build", project, press, pressedAt, slice: "sync/1", repository: null, folder: "atlas" });
};
const countOf = (home: string, table: string, project: string) => {
  const sql = new DatabaseSync(fileOf(home), { readOnly: true });
  try {
    return Number(sql.prepare(`SELECT count(*) AS found FROM ${table} WHERE project = ?`).get(project)?.["found"]);
  } finally {
    sql.close();
  }
};

test("a database from 5.2.0 keeps what it holds and gets the new area, and items outlive another area's change", () => {
  const { home, id } = registered();
  inDatabase(home, (_items, database) => { begun(database, id); }, before);
  inDatabase(home, (items, database) => {
    assert.deepEqual(items.list(id), NOTHING);
    assert.equal(new StartRecords(database).list(id).length, 1);
    items.keep(id, activity("one"), yes);
  });
  const later = AREAS.map((one) => one.area === "hub-items" ? { ...one, steps: [...one.steps, "ALTER TABLE hub_items ADD COLUMN plan TEXT"] } : one);
  inDatabase(home, (items) => { assert.deepEqual(items.list(id).items, [itemOf("one")]); }, later);
});

test("a moved project keeps its items", async () => {
  const { home, root, registry, id } = registered();
  inDatabase(home, (items) => { items.keep(id, activity("one"), yes); });
  renameSync(root, `${root} moved`);
  registry.move(id, `${root} moved`, true);
  const { list } = await served(home, id);
  assert.deepEqual((await list()).items, [itemOf("one")]);
});

const thread = (key: string, link: string | null): HubThread => ({ key, title: "T", state: "answered", startedAt, changedAt: startedAt, link });

test("an item gets T3's address once, and only when exactly one listed thread is its own", () => {
  inDatabase(newHome(), (items) => {
    const [first, second] = [t3SessionKey("first"), t3SessionKey("second")];
    items.keep("a", activity("both", { sessions: [first, second] }), yes);
    items.keep("a", activity("one", { sessions: [first] }), yes);
    items.keep("a", activity("bare"), yes);
    const links = () => items.list("a").items.map(({ link }) => link);
    items.link("a", [thread(first, null), thread(second, null)]);
    assert.deepEqual(links(), [null, null, null]);
    items.link("a", [thread(first, `${T3_APP}1`), thread(second, `${T3_APP}2`)]);
    assert.deepEqual(links(), [null, `${T3_APP}1`, null]);
    items.link("a", [thread(first, `${T3_APP}3`), thread(threadKey, `${T3_APP}4`)]);
    assert.deepEqual(links(), [`${T3_APP}3`, `${T3_APP}1`, null], "a known address stays");
  });
});

test("the list that the page asks T3 for gives an item its address, with no command of its own", async () => {
  const { home, id, report } = registered();
  report({ id: "one", title: "Pin a plan", sessionKey: threadKey });
  const asked: unknown[] = [];
  const row = { threadId: "thread-1", projectId: "p", title: "T", status: "completed", waitingForInput: false, link: `${T3_APP}pc/thread-1`, createdAt: startedAt, updatedAt: startedAt };
  const { ask, keep, list } = await served(home, id, (question) => {
    asked.push(question);
    return Promise.resolve({ environmentId: "this-pc", output: JSON.stringify([row]) });
  });
  await keep("one");
  const threads = () => ask("GET", `${THREADS_PATH}?project=${id}`);
  await threads();
  assert.deepEqual([asked.length, (await list()).items[0]?.link], [0, null], "nothing is asked with the switch off");
  await ask("PUT", `${THREADS_PATH}/switch`, { isOn: true });
  assert.equal((await threads()).statusCode, 200);
  assert.deepEqual([asked.length, (await list()).items[0]?.link], [1, row.link]);
});

/** A project with a record of each kind, beside another one with an item. */
function withRecords(areas: readonly AreaMigrations[] = AREAS) {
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
const TABLES = ["hub_items", "hub_archived", "hub_starts", "hub_codes"];
const countsOf = (home: string, project: string) => TABLES.map((table) => countOf(home, table, project));

test("removing a project with the server stopped deletes what the Hub kept of it, and nothing of another one", async () => {
  const { home, root, registry, id, other, remove } = withRecords();
  assert.deepEqual([countsOf(home, id), countsOf(home, other)], [[1, 2, 1, 1], [1, 2, 1, 1]]);
  const entry = registry.find(id);
  const removed = await remove(root);
  assert.deepEqual([removed.code, JSON.parse(removed.stdout), removed.stderr], [0, entry, ""]);
  assert.deepEqual([countsOf(home, id), countsOf(home, other)], [[0, 0, 0, 0], [1, 2, 1, 1]]);
  assert.deepEqual(registry.list().map((one) => one.id), [other]);
  assert.equal(registry.register(root, "Atlas").id, id);
  const { list } = await served(home, id);
  assert.deepEqual(await list(), NOTHING);
  const again = await remove("nothing here");
  assert.equal(again.code, 2);
  assert.match(again.stderr, /not registered[^]*Usage: upshot dashboard remove ID_OR_ROOT/);
  assert.equal((await remove(id, other)).code, 2);
  assert.equal((await remove("--force", id)).code, 2);
  assert.equal(registry.list().length, 2);
});

test("removing a project while the server runs leaves nothing to come back, also when it is registered again at once", async () => {
  const { home, root, registry, id, other, remove } = withRecords();
  const { list, post, ask } = await served(home, id);
  assert.equal((await list()).items.length, 1);
  assert.equal((await remove(id)).code, 0);
  for (const [route, body] of [["keep", { id: "one" }], ["archive", { what: { plan: "sync.md" } }]] as const) assert.equal((await post(route, body)).statusCode, 404);
  registry.register(root, "Atlas");
  assert.deepEqual(await list(), NOTHING);
  assert.equal(hubItemsSchema.parse((await ask("GET", `${ITEMS_PATH}?project=${other}`)).json()).items.length, 1);
});

test("what a page keeps while its project is removed goes too", () => {
  const { home, id, registry } = withRecords();
  inDatabase(home, (items) => {
    let calls = 0;
    registry.remove(id, (project) => {
      calls += 1;
      for (const item of items.list(project).items) items.forget(project, item.id);
      // The registration is still there after the first time, so a page can keep something.
      if (calls === 1) assert.equal(items.keep(project, activity("late"), () => registry.list().some((one) => one.id === project)), "late");
      else assert.equal(items.keep(project, activity("later"), () => registry.list().some((one) => one.id === project)), null);
    });
    assert.deepEqual([calls, items.list(id).items], [2, []]);
    assert.equal(items.archive(id, { plan: "sync.md" }, () => false), null);
  });
});

test("a page hears that the project is gone when it is removed between the check and the write, also when it is back at once", async (t) => {
  const id = "a".repeat(64);
  const core = openDemoCore({ home: newHome(), ...BUILD_INFO });
  core.sections.set({ name: `hub:${id}`, data: hubSectionSchema.parse({
    id, name: "Atlas", status: "available", branch: "main", commit: "a".repeat(40), noPlans: false, history: "available",
    plans: [], slices: [], problems: [], activity: { partial: false, items: [activity("one"), activity("two")] },
  }) });
  // What each question whether the project is registered hears. It is there once these are used up.
  let answers: boolean[] = [];
  const sessions = new PcSessions();
  const server = createServer({ data: { ...core, isRegistered: () => answers.shift() ?? true }, sessions, folder: build });
  t.after(async () => {
    await server.close();
    await core.close();
  });
  const origin = await server.listen({ host: "127.0.0.1", port: 0 });
  const headers = { host: new URL(origin).host, origin, authorization: `Bearer ${String(sessions.trade(sessions.createTicket()))}` };
  const post = async (route: string, body: object, ...registered: boolean[]) => {
    answers = registered;
    const answer = await server.inject({ method: "POST", url: `${ITEMS_PATH}/${route}`, headers, payload: { project: id, ...body } });
    return [answer.statusCode, /"code":"([^"]+)"/.exec(answer.body)?.[1]];
  };
  const items = new HubItems(core.database);
  const gone = [404, "project-gone"];
  assert.deepEqual(await post("keep", { id: "one" }, true, false), gone);
  assert.deepEqual(items.list(id), NOTHING);
  assert.deepEqual(await post("keep", { id: "one" }), [200, undefined]);
  assert.deepEqual(await post("archive", { what: { item: "one" } }, true, false), gone);
  assert.deepEqual(await post("archive", { what: { item: "two" } }), [409, "not-in-hub"]);
  assert.deepEqual(await post("archive", { what: { item: "one" } }), [200, undefined]);
  const before = items.list(id);
  assert.deepEqual(await post("bring-back", { what: { item: "one" } }, false), gone);
  assert.deepEqual(await post("forget", { id: "one" }, false), gone);
  assert.deepEqual(items.list(id), before);
});

test("a project that an older version removed loses its records when a server next looks", async () => {
  const { home, id, other, registry } = withRecords();
  registry.remove(id);
  await served(home, other);
  assert.deepEqual([countsOf(home, id).slice(0, 2), countsOf(home, other).slice(0, 2)], [[0, 0], [1, 2]]);
});

/** Every file of the app's folder but SQLite's own helpers, with its bytes. */
function contentsOf(home: string): Record<string, string> {
  return Object.fromEntries(readdirSync(appFolder(home)).filter((name) => !/-wal$|-shm$|\.lock$/.test(name)).map((name) => [name, readFileSync(join(appFolder(home), name), "latin1")]));
}

test("dashboard remove never creates or upgrades a database", async () => {
  const none = registered();
  assert.equal((await command(["dashboard", "remove", none.id], { home: none.home, folder: build })).code, 0);
  assert.deepEqual([none.registry.list(), existsSync(fileOf(none.home))], [[], false]);

  const { home, id, other, registry, remove } = withRecords(before);
  const versions = () => {
    const sql = new DatabaseSync(fileOf(home), { readOnly: true });
    try {
      return sql.prepare("SELECT area, version FROM areas ORDER BY area").all().map((row) => ({ ...row }));
    } finally {
      sql.close();
    }
  };
  const older = versions();
  assert.equal((await remove(id)).code, 0);
  assert.deepEqual([versions(), registry.list().length], [older, 1]);
  assert.deepEqual(["hub_starts", "hub_codes"].map((table) => [countOf(home, table, id), countOf(home, table, other)]), [[0, 1], [0, 1]]);
});

test("a database that is newer, damaged or locked stops the removal, which then removes nothing and says why", async () => {
  for (const areas of [
    AREAS.map((one) => one.area === "hub-items" ? { ...one, steps: [...one.steps, "SELECT 1"] } : one), [...AREAS, { area: "later", steps: ["SELECT 1"] }],
  ]) {
    const { home, id, registry, remove } = withRecords();
    openDatabase(appFolder(home), areas).close();
    const bytes = contentsOf(home);
    const refused = await remove(id);
    assert.equal(refused.code, 2);
    assert.match(refused.stderr, /written by a newer version of Upshot\..*nothing was removed\. Update this Upshot/);
    assert.deepEqual([contentsOf(home), registry.list().length], [bytes, 2]);
  }

  const damaged = registered();
  writeFileSync(join(appFolder(damaged.home), "dashboard.sqlite"), "Not a database, only some text.".repeat(50));
  const unread = await command(["dashboard", "remove", damaged.id], { home: damaged.home, folder: build });
  assert.match(unread.stderr, /cannot be read\..*nothing was removed\./);
  writeFileSync(`${fileOf(damaged.home)}-wal`, "");
  const leftOpen = await command(["dashboard", "remove", damaged.id], { home: damaged.home, folder: build });
  assert.match(leftOpen.stderr, /nothing was removed\. Start the dashboard once, then try again\./);
  assert.equal(damaged.registry.list().length, 1);

  const { home, id, registry, remove } = withRecords();
  const holder = new DatabaseSync(fileOf(home));
  holder.exec("BEGIN IMMEDIATE");
  const locked = await remove(id);
  holder.exec("ROLLBACK");
  holder.close();
  assert.equal(locked.code, 2);
  assert.match(locked.stderr, /Another program is using the dashboard's data, so nothing was removed\. Try again\./);
  assert.deepEqual([countsOf(home, id), registry.list().length], [[1, 2, 1, 1], 2]);
  assert.equal((await remove(id)).code, 0);
});

test("a registration that cannot be deleted leaves a message that tells what is gone", async (t) => {
  const { home, id, registry, remove } = withRecords();
  t.after(() => { syncBuiltinESMExports(); });
  const unlink = t.mock.method(fs, "unlinkSync", () => { throw Object.assign(new Error("Busy"), { code: "EBUSY" }); });
  syncBuiltinESMExports();
  const failed = await remove(id);
  unlink.mock.restore();
  syncBuiltinESMExports();
  assert.equal(failed.code, 2);
  assert.match(failed.stderr, /^What the Hub kept of this project is deleted, but its registration could not be removed\. Run the same command again\./);
  assert.deepEqual([countsOf(home, id), registry.list().length], [[0, 0, 0, 0], 2]);
  assert.equal((await remove(id)).code, 0);
});

test("records that a page wrote during the removal and that stay are reported, without what they are", async (t) => {
  const { home, root, id, registry, remove } = withRecords();
  t.after(() => { syncBuiltinESMExports(); });
  const page = new DatabaseSync(fileOf(home));
  const real = fs.unlinkSync;
  const unlink = t.mock.method(fs, "unlinkSync", (path: string) => {
    if (path.endsWith(`${id}.json`)) {
      page.prepare("INSERT INTO hub_items (project, id, title, type, sessions) VALUES (?, 'quetzal', 'Quetzal work', 'Session', '[]')").run(id);
      page.exec("BEGIN IMMEDIATE");
    }
    real(path);
  });
  syncBuiltinESMExports();
  const partly = await remove(id);
  unlink.mock.restore();
  syncBuiltinESMExports();
  page.exec("ROLLBACK");
  page.close();
  assert.deepEqual([partly.code, partly.stdout, registry.list().some((one) => one.id === id)], [1, "", false]);
  assert.match(partly.stderr, /^The project's registration is removed, but .* could not be deleted\. They may come back if you register it again/);
  assert.doesNotMatch(partly.stderr, /quetzal/i);
  assert.ok(!partly.stderr.includes(root) && !partly.stderr.includes(home));
  assert.equal(countOf(home, "hub_items", id), 1);
});

async function phone(t: TestContext) {
  const home = newHome();
  const data = openDemoCore({ home, ...BUILD_INFO });
  const stop = new CleanStop();
  const parts = { data, stop, now: data.now, log: noLog, identity: new Identity(), sessions: new PcSessions(), run: "run",
    process: { home, built: build, launched: false, stop: () => undefined } };
  const routes = routesOf(parts, () => null, BUILD_INFO);
  const [origin, owner] = ["https://pc.example.ts.net:8443", "person@example.test"];
  const paired = new Pairing(data.database, data.now, () => undefined);
  const server = createServer({ ...parts, folder: build, listener: "phone", phone: { owner, origin, paired, routes, ready: () => true, observe: () => undefined } });
  stop.add("database", data.close);
  t.after(() => stop.run(server));
  const headers = { host: new URL(origin).host, origin, "tailscale-user-login": owner };
  const answer = await server.inject({ method: "POST", url: "/api/pair", headers, payload: { code: paired.issue(), name: "Phone" } });
  return { routes, server, headers: { ...headers, authorization: `Bearer ${signInSchema.parse(answer.json()).token}` } };
}

test("only a signed-in page of this PC has the routes: no phone, no receiver, no other origin and no relay", async (t) => {
  const { routes, server, headers } = await phone(t);
  const own = routes.filter(({ path }) => path.startsWith(ITEMS_PATH));
  assert.deepEqual(own.map(({ method, path, audience, access }) => [method, path.slice(ITEMS_PATH.length), audience, access]), [
    ["GET", "", "pc", "session"], ["POST", "/keep", "pc", "session"], ["POST", "/forget", "pc", "session"], ["POST", "/archive", "pc", "session"], ["POST", "/bring-back", "pc", "session"],
  ]);
  for (const { method, path } of own) {
    assert.equal((await server.inject({ method, url: path, headers, ...(method === "GET" ? {} : { payload: {} }) })).statusCode, 404, path);
  }

  const demo = await startDemoServer({ home: newHome(), folder: build, receiverDemo: "live" });
  t.after(() => demo.stop());
  const token = demo.sessions.trade(demo.sessions.createTicket());
  const viewer = { host: new URL(demo.address).host, origin: demo.address, authorization: `Bearer ${String(token)}` };
  assert.equal((await demo.server.inject({ url: ITEMS_PATH, headers: viewer })).statusCode, 404);

  const { home, id } = registered();
  const { running, list } = await served(home, id);
  const pc = { host: new URL(running.address).host, origin: running.address };
  for (const [from, status] of [
    [pc, 401], [{ ...pc, origin: "http://evil.example" }, 403], [{ ...pc, "x-forwarded-for": "100.64.0.1" }, 403], [{ ...pc, host: "evil.example" }, 421],
  ] as const) assert.equal((await running.server.inject({ url: `${ITEMS_PATH}?project=${id}`, headers: from })).statusCode, status);
  assert.deepEqual(await list(), NOTHING);
});

test("no section, feed, snapshot, file or log gets an item or a count of them", async () => {
  const { home, id, report, loseSessions, registry } = registered();
  report({ id: "quetzal", title: "Quetzal work" });
  const { running, keep, post } = await served(home, id);
  await keep("quetzal");
  const archived = [{ item: "quetzal" }, { plan: "sync.md" }];
  for (const what of archived) assert.equal((await post("archive", { what })).statusCode, 200);
  assert.equal((await post("bring-back", { what: archived[0] })).statusCode, 200);
  assert.equal((await post("forget", { id: "quetzal" })).statusCode, 200);
  await keep("quetzal");
  assert.equal((await post("archive", { what: archived[0] })).statusCode, 200);
  loseSessions();
  await running.stop();

  const core = openDataCore({ home, build: BUILD_INFO.build, version: "5.2.0", workerFile: join(build, "worker.mjs") });
  try {
    const held = new HubItems(core.database).list(id);
    assert.deepEqual([held.items[0]?.title, held.archived], ["Quetzal work", archived.toReversed()]);
    await core.refresh();
    const sections = core.sections.list("pc");
    assert.ok(sections.some(({ name }) => name === `hub:${id}`) && sections.some(({ name }) => name === `project:${id}`));
    const feed = core.activityReport?.(id, randomUUID(), new Uint8Array(32));
    assert.ok(feed !== undefined);
    const snapshot = buildDashboardSnapshot(registry.list(), readObservations(registry.store, registry.list(), Date.now()), undefined, Date.now());
    const said = JSON.stringify([sections, core.sections.list("phone"), feed, snapshot]);
    assert.doesNotMatch(said, /quetzal|kept|archived/i);
  } finally {
    await core.close();
  }
  const files = readdirSync(home, { recursive: true, encoding: "utf8" }).map((name) => join(home, name)).filter((path) => statSync(path).isFile());
  const holding = files.filter((path) => /quetzal/i.test(readFileSync(path, "latin1")));
  assert.ok(holding.length > 0 && holding.every((path) => /dashboard\.sqlite(?:-wal)?$/.test(path)), holding.join());
  assert.doesNotMatch(readFileSync(files.find((path) => path.endsWith("server.log")) ?? "", "utf8"), /item|kept|archive/);
});

/** `tools/upshot.mjs` beside a stand-in for the committed build. */
test("a committed build without the moved remove runs the old one", () => {
  assert.ok(movedCommands.includes("dashboard remove"));
  const plugin = newHome();
  for (const folder of ["tools", "tools/dashboard", "dist"]) mkdirSync(join(plugin, folder));
  const tools = join(import.meta.dirname, "..", "..", "..", "tools");
  copyFileSync(join(tools, "upshot.mjs"), join(plugin, "tools", "upshot.mjs"));
  copyFileSync(join(tools, "dashboard", "cli.mjs"), join(plugin, "tools", "dashboard", "cli.mjs"));
  const says = (text: string) => `async (args) => ({ stdout: "${text} " + args.join(" "), stderr: "", code: 0 });\n`;
  writeFileSync(join(plugin, "dist", "cli.mjs"), `export const runDashboard = ${says("old")}`);
  const ran = (list: string, ...args: string[]) => {
    writeFileSync(join(plugin, "dist", "command.mjs"), `${list}export const run = ${says("new")}`);
    return spawnSync(process.execPath, [join(plugin, "tools", "upshot.mjs"), "dashboard", ...args], { encoding: "utf8" }).stdout.trim();
  };
  assert.equal(ran("", "remove", "x"), "old remove x");
  assert.equal(ran('export const movedCommands = ["dashboard session"];\n', "remove", "x"), "old remove x");
  assert.equal(ran('export const movedCommands = ["dashboard remove"];\n', "remove", "x"), "new dashboard remove x");
  assert.equal(ran('export const movedCommands = ["dashboard remove"];\n', "list"), "old list");
});
