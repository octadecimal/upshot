import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

import { type AreaMigrations, AREAS, changeExisting, type Database, DatabaseRefused, InUse, LeftOpen, openDatabase } from "../../server/database/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { temporaryFolder } from "./git-fixture.ts";

const home = temporaryFolder();
let count = 0;
function newFolder(): string {
  count += 1;
  const folder = join(home, String(count));
  mkdirSync(folder);
  return folder;
}

const quota: AreaMigrations = { area: "quota", steps: ["CREATE TABLE readings (id INTEGER PRIMARY KEY, remaining REAL) STRICT"] };
const inbox: AreaMigrations = { area: "inbox", steps: ["CREATE TABLE replies (id INTEGER PRIMARY KEY, text TEXT) STRICT"] };
const addReading = (database: Database, remaining: number) => database.write("quota", (sql) => sql.prepare("INSERT INTO readings (remaining) VALUES (?)").run(remaining));
const tables = (database: Database) => database.read((sql) => sql.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").all().map(({ name }) => String(name)));

function refusal(reason: string): (error: unknown) => boolean {
  return (error) => error instanceof DatabaseRefused && error.reason === reason;
}

test("two areas migrate in either order, and keep what they hold", () => {
  for (const [first, second] of [[quota, inbox], [inbox, quota]] as const) {
    const folder = newFolder();
    openDatabase(folder, [first]).close();
    const both = openDatabase(folder, [first, second]);
    assert.deepEqual(tables(both), ["areas", "readings", "replies"]);
    addReading(both, 5);
    both.close();
    const third: AreaMigrations = { ...quota, steps: [...quota.steps, "ALTER TABLE readings ADD COLUMN unit TEXT"] };
    const later = openDatabase(folder, [second, first].map((one) => one === quota ? third : one));
    assert.deepEqual(later.read((sql) => ({ ...sql.prepare("SELECT remaining, unit FROM readings").get() })), { remaining: 5, unit: null });
    later.close();
  }
});

test("a file from a newer version is refused and not changed", () => {
  const folder = newFolder();
  const newer = openDatabase(folder, [{ ...quota, steps: [...quota.steps, "CREATE TABLE later (id INTEGER) STRICT"] }, inbox]);
  addReading(newer, 5);
  newer.close();
  const file = join(folder, "dashboard.sqlite");
  // A later version may also store it in another way.
  const sql = new DatabaseSync(file);
  sql.exec("PRAGMA journal_mode = DELETE");
  sql.close();
  const before = readFileSync(file);
  assert.throws(() => openDatabase(folder, [quota, inbox]), refusal("newer"));
  assert.throws(() => openDatabase(folder, [{ ...quota, steps: [...quota.steps, "SELECT 1"] }]), refusal("newer"), "an area that this version lacks");
  assert.deepEqual(readFileSync(file), before);
});

test("a file that is not a database, or that has another name elsewhere, is refused and not changed", () => {
  const folder = newFolder();
  const file = join(folder, "dashboard.sqlite");
  writeFileSync(file, "Not a database, only some text that is long enough to have a header.".repeat(20));
  const before = readFileSync(file);
  assert.throws(() => openDatabase(folder), refusal("unreadable"));
  assert.deepEqual(readFileSync(file), before);

  const linked = newFolder();
  writeFileSync(join(linked, "other"), "");
  linkSync(join(linked, "other"), join(linked, "dashboard.sqlite"));
  assert.throws(() => openDatabase(linked), refusal("unsafe"));
});

test("a migration that fails leaves the file as it was", () => {
  const folder = newFolder();
  openDatabase(folder, [inbox]).close();
  assert.throws(() => openDatabase(folder, [inbox, { area: "quota", steps: [...quota.steps, "NOT SQL"] }]));
  const database = openDatabase(folder, [inbox, quota]);
  assert.deepEqual(tables(database), ["areas", "readings", "replies"]);
  database.close();
});

test("a change that throws is undone and tells nobody", () => {
  const database = openDatabase(newFolder(), [quota]);
  let told = 0;
  database.watch("quota", () => { told += 1; });
  assert.throws(() => database.write("quota", (sql) => {
    sql.exec("INSERT INTO readings (remaining) VALUES (1)");
    throw new Error("stop");
  }), /stop/);
  assert.equal(database.read((sql) => sql.prepare("SELECT * FROM readings").all().length), 0);
  assert.equal(told, 0);
  addReading(database, 1);
  assert.equal(told, 1);
  database.close();
});

const MODULE = pathToFileURL(join(import.meta.dirname, "../../server/database/index.ts")).href;

function inAnotherProcess(folder: string, code: string): string {
  const script = `import { openDatabase } from ${JSON.stringify(MODULE)}; const database = openDatabase(${JSON.stringify(folder)}, [${JSON.stringify(quota)}, ${JSON.stringify(inbox)}]); ${code}; database.close();`;
  return execFileSync(process.execPath, ["--input-type=module", "--eval", script], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

test("a write from another process is seen within a second, and only by those who watch its area", { timeout: 10_000 }, async (t) => {
  const folder = newFolder();
  const database = openDatabase(folder, [quota, inbox]);
  const seen: string[] = [];
  const { promise, resolve } = Promise.withResolvers<number>();
  database.watch("inbox", () => { seen.push("inbox"); });
  database.watch("quota", () => {
    seen.push("quota");
    resolve(performance.timeOrigin + performance.now());
  });
  const keepAlive = setInterval(() => undefined, 1_000);
  t.after(() => { clearInterval(keepAlive); });
  const wrote = Number(inAnotherProcess(folder, `
    database.write("quota", (sql) => sql.exec("INSERT INTO readings (remaining) VALUES (42)"));
    console.log(performance.timeOrigin + performance.now())`));
  const sawAt = await promise;
  assert.ok(sawAt - wrote < 1_000, `It took ${String(sawAt - wrote)} ms.`);
  assert.deepEqual(database.read((sql) => sql.prepare("SELECT remaining FROM readings").get()?.["remaining"]), 42);
  assert.deepEqual(seen, ["quota"]);
  database.close();
});

test("a write waits for another process that holds the lock", async () => {
  const folder = newFolder();
  const database = openDatabase(folder, [quota]);
  const script = `import { DatabaseSync } from "node:sqlite"; const sql = new DatabaseSync(process.argv[1]); sql.exec("BEGIN IMMEDIATE; INSERT INTO readings (remaining) VALUES (1)"); console.log("locked"); setTimeout(() => sql.exec("COMMIT"), 300);`;
  const other = spawn(process.execPath, ["--input-type=module", "--eval", script, join(folder, "dashboard.sqlite")], { stdio: ["ignore", "pipe", "ignore"] });
  await once(other.stdout, "data");
  addReading(database, 2);
  assert.equal(database.read((sql) => sql.prepare("SELECT * FROM readings").all().length), 2);
  if (other.exitCode === null) await once(other, "exit");
  database.close();
});

test("a new file that another process writes at that moment opens as soon as it is free", async () => {
  const folder = newFolder();
  const script = `import { DatabaseSync } from "node:sqlite"; const sql = new DatabaseSync(process.argv[1]); sql.exec("BEGIN IMMEDIATE"); console.log("writes"); setTimeout(() => sql.exec("COMMIT"), 300);`;
  const other = spawn(process.execPath, ["--input-type=module", "--eval", script, join(folder, "dashboard.sqlite")], { stdio: ["ignore", "pipe", "ignore"] });
  await once(other.stdout, "data");
  const database = openDatabase(folder, [quota]);
  addReading(database, 2);
  if (other.exitCode === null) await once(other, "exit");
  database.close();
});

test("many processes may open a new file at once", async () => {
  const folder = newFolder();
  const script = `import { openDatabase } from ${JSON.stringify(MODULE)}; const database = openDatabase(process.argv[1], [${JSON.stringify(quota)}]); database.write("quota", (sql) => sql.exec("INSERT INTO readings (remaining) VALUES (1)")); database.close();`;
  const codes = await Promise.all(Array.from({ length: 6 }, async () => {
    const other = spawn(process.execPath, ["--input-type=module", "--eval", script, folder], { stdio: "ignore" });
    await once(other, "exit");
    return other.exitCode;
  }));
  assert.deepEqual(codes, [0, 0, 0, 0, 0, 0]);
  const database = openDatabase(folder, [quota]);
  assert.equal(database.read((sql) => sql.prepare("SELECT * FROM readings").all().length), 6);
  database.close();
});

test("the app's own areas open in the app's private folder, with a write-ahead log", async () => {
  const folder = openPrivateFolder(newFolder(), { create: true }).path;
  assert.match(folder, /\.upshot-dashboard[\\/]app$/);
  const database = openDatabase(folder);
  assert.equal(new Set(AREAS.map(({ area }) => area)).size, AREAS.length);
  assert.ok(existsSync(join(folder, "dashboard.sqlite-wal")));
  database.close();
  await delay(0);
  const sql = new DatabaseSync(join(folder, "dashboard.sqlite"), { readOnly: true });
  assert.equal(sql.prepare("PRAGMA journal_mode").get()?.["journal_mode"], "wal");
  sql.close();
});

test("a change to a database that exists makes no file, keeps its versions, is undone when it throws, and is seen by a server", async (t) => {
  const add = (folder: string, provider: string) => changeExisting(folder, ["quota"], ({ sql, versions }) => {
    sql.prepare("INSERT INTO quota_readers (provider, state, scope) VALUES (?, 'on', 'x')").run(provider);
    return versions.get("quota");
  });
  const none = newFolder();
  assert.equal(add(none, "codex"), null);
  assert.deepEqual(readdirSync(none), []);

  const folder = newFolder();
  const older = AREAS.filter(({ area }) => area === "quota" || area === "inbox");
  openDatabase(folder, older).close();
  assert.equal(add(folder, "codex"), AREAS.find(({ area }) => area === "quota")?.steps.length);
  assert.deepEqual(readdirSync(folder), ["dashboard.sqlite"]);
  const database = openDatabase(folder, older);
  t.after(() => { database.close(); });
  const providers = () => database.read((sql) => sql.prepare("SELECT provider FROM quota_readers ORDER BY provider").all().map(({ provider }) => provider));
  assert.deepEqual(database.read((sql) => sql.prepare("SELECT area FROM areas ORDER BY area").all().map(({ area }) => area)), ["inbox", "quota"]);
  assert.throws(() => changeExisting(folder, ["quota"], ({ sql }) => {
    sql.exec("DELETE FROM quota_readers");
    throw new Error("stop");
  }), refusal("unreadable"));
  assert.deepEqual(providers(), ["codex"]);

  const seen = new Promise<void>((resolve) => { database.watch("quota", resolve); });
  const keepAlive = setInterval(() => undefined, 1_000);
  t.after(() => { clearInterval(keepAlive); });
  add(folder, "claude");
  await seen;
  assert.deepEqual(providers(), ["claude", "codex"]);

  const holder = new DatabaseSync(join(folder, "dashboard.sqlite"));
  holder.exec("BEGIN IMMEDIATE");
  assert.throws(() => add(folder, "other"), InUse);
  holder.exec("ROLLBACK");
  holder.close();
});

test("a change is refused before it touches a file that is empty, was left open or is newer", () => {
  const change = (folder: string) => changeExisting(folder, ["quota"], () => "changed");
  const empty = newFolder();
  writeFileSync(join(empty, "dashboard.sqlite"), "");
  assert.throws(() => change(empty), refusal("unreadable"));
  assert.deepEqual([readdirSync(empty), statSync(join(empty, "dashboard.sqlite")).size], [["dashboard.sqlite"], 0]);

  // What a newer version leaves when it is ended by force, with and without the log's index.
  const running = newFolder();
  openDatabase(running).close();
  const newer = openDatabase(running, [...AREAS, { area: "later", steps: ["CREATE TABLE later (x TEXT) STRICT"] }]);
  for (const [suffixes, isExpected] of [
    [["", "-wal"], (error: unknown) => error instanceof LeftOpen], [["", "-wal", "-shm"], refusal("newer")],
  ] as const) {
    const left = newFolder();
    for (const suffix of suffixes) copyFileSync(join(running, `dashboard.sqlite${suffix}`), join(left, `dashboard.sqlite${suffix}`));
    const bytes = () => ["", "-wal"].map((suffix) => readFileSync(join(left, `dashboard.sqlite${suffix}`), "latin1"));
    const before = bytes();
    assert.throws(() => change(left), isExpected);
    assert.ok(bytes().every((text, index) => text === before[index]), "the refused files were changed");
  }
  newer.close();
});

test("each kind of busy database is in use", () => {
  const folder = newFolder();
  openDatabase(folder).close();
  for (const [errcode, isInUse] of [[5, true], [261, true], [517, true], [6, false], [266, false]] as const) {
    assert.throws(() => changeExisting(folder, [], () => { throw Object.assign(new Error("SQLite"), { errcode }); }),
      (error) => error instanceof DatabaseRefused && error instanceof InUse === isInUse, String(errcode));
  }
});
