import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { movedCommands } from "../../cli/entry.ts";
import { runHubCommand } from "../../cli/hub/index.ts";
import { run } from "../../cli/index.ts";
import { openDatabase } from "../../server/database/index.ts";
import {
  buildDashboardSnapshot, openRegistry, publishObservation, readObservations, readSessions,
} from "../../server/library/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { build } from "./fixtures.ts";
import { git, repository, temporaryFolder } from "./git-fixture.ts";

const HOUR = 60 * 60_000;
const BUILD = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const PLANNING = "33333333-3333-4333-8333-333333333333";

const statusSchema = z.looseObject({
  sessions: z.object({
    sessions: z.array(z.looseObject({
      kind: z.string(), state: z.string(), waitsFor: z.string().nullable(), plans: z.array(z.string()),
      slices: z.array(z.looseObject({ ref: z.string(), state: z.string(), report: z.string().nullable(), pullRequest: z.number().nullable() })),
    })),
    waiting: z.array(z.object({ source: z.string(), about: z.string().nullable(), what: z.string(), unknown: z.boolean() })),
    running: z.object({ slices: z.array(z.string()), complete: z.boolean() }).nullable(),
    unknown: z.array(z.string()),
    none: z.boolean(),
  }),
});

function setUp({ register = true } = {}) {
  const parent = temporaryFolder();
  const home = join(parent, "home");
  mkdirSync(home);
  const root = repository(parent);
  const registry = openRegistry(home);
  const id = register ? registry.register(root).id : "";
  const session = (...args: string[]) => run(["dashboard", "session", "--project-path", root, ...args], { home, folder: build });
  const say = async (uuid: string, ...args: string[]) => {
    const result = await session("--run", uuid, ...args);
    assert.equal(result.code, 0, result.stderr);
    return z.object({ published: z.boolean() }).loose().parse(JSON.parse(result.stdout));
  };
  const status = (now = Date.now()) => {
    const result = runHubCommand(["status", "--json"], home, root, now);
    assert.equal(result.code, 0, result.stderr);
    return statusSchema.parse(JSON.parse(result.stdout)).sessions;
  };
  const text = (now = Date.now()) => runHubCommand(["status"], home, root, now).stdout;
  const started = (runId: string, ...refs: string[]) => {
    const now = Date.now();
    publishObservation(registry, {
      version: 1, projectId: id, runId, observedAt: now,
      assignments: refs.map((sliceRef, number) => ({ id: `task-${String(number)}`, attemptId: `${runId}-${String(number)}`, state: "started", sliceRef, observedAt: now, startedAt: now })),
    }, now);
  };
  return { home, root, registry, id, session, say, status, text, started };
}

const appFolder = (home: string) => openPrivateFolder(home, { create: true });
const ledgerFile = ({ home, id }: { home: string; id: string }) => join(appFolder(home).path, `sessions-${id}.json`);

void test("a planning session that waits for an answer is listed and waits for you", async () => {
  const { say, status, text } = setUp();
  await say(PLANNING, "--kind", "plan", "--state", "waiting", "--for", "answer", "--plan", "sync");
  const found = status();
  assert.deepEqual(found.sessions.map(({ kind, state, waitsFor, plans }) => ({ kind, state, waitsFor, plans })),
    [{ kind: "plan", state: "waiting", waitsFor: "answer", plans: ["sync.md"] }]);
  assert.deepEqual(found.waiting, [{ source: "session", about: "sync", what: "plan session: answer", unknown: false }]);
  assert.deepEqual(found.running, { slices: [], complete: true });
  assert.match(text(), /Waiting for you:\n {2}plan session: answer \(sync\)/);
  assert.match(text(), /sessions:\n {6}plan {2}waiting for answer, seen /);
});

void test("sessions that write at once all keep their records", async () => {
  const { say, status } = setUp();
  const runs = Array.from({ length: 8 }, (_, number) => `${String(number)}4444444-4444-4444-8444-444444444444`);
  await Promise.all(runs.map((uuid) => say(uuid, "--kind", "slice", "--state", "working", "--slice", `sync/${uuid.slice(0, 1)}`)));
  const found = status();
  assert.equal(found.sessions.length, 8);
  assert.equal(found.running?.slices.length, 8);
});

void test("an ended session is gone, and a new report keeps when it began", async () => {
  const { home, id, say, status } = setUp();
  await say(BUILD, "--kind", "slice", "--state", "working", "--slice", "sync/1", "--branch", "sync-1", "--pull-request", "7");
  const began = readSessions(home, id).sessions[0]?.began;
  await say(BUILD, "--kind", "slice", "--state", "waiting", "--for", "checks", "--slice", "sync/1");
  const [record] = readSessions(home, id).sessions;
  assert.equal(record?.began, began);
  assert.equal(record?.branch, null);
  assert.deepEqual(status().waiting, []);
  await say(BUILD, "--end");
  assert.deepEqual(status().sessions, []);
});

void test("a session not seen for an hour is unknown, and one not seen for a week goes at the next write", async () => {
  const { home, id, say, status, text, started } = setUp();
  await say(BUILD, "--kind", "build", "--state", "waiting", "--for", "testing", "--plan", "sync");
  started(BUILD, "sync/2");
  const later = Date.now() + 2 * HOUR;
  const found = status(later);
  assert.equal(found.sessions[0]?.state, "unknown");
  assert.deepEqual(found.waiting.map(({ unknown }) => unknown), [true]);
  assert.deepEqual(found.running, { slices: [], complete: false });
  assert.match(text(later), /Slices running: at least 0, and more may run\./);
  assert.match(text(later), /unknown, was build session: testing/);

  const [record] = readSessions(home, id).sessions;
  writeFileSync(ledgerFile({ home, id }), JSON.stringify({ version: 1, sessions: [{ ...record, seen: Date.now() - 8 * 24 * HOUR }] }));
  await say(OTHER, "--kind", "brainstorm", "--state", "working");
  assert.deepEqual(readSessions(home, id).sessions.map((one) => one.run), [OTHER]);
});

void test("a damaged record is unknown and kept, and a damaged file is not written over", async () => {
  const { home, id, say, session, status, text } = setUp();
  await say(BUILD, "--kind", "slice", "--state", "working", "--slice", "sync/1");
  const [record] = readSessions(home, id).sessions;
  writeFileSync(ledgerFile({ home, id }), JSON.stringify({ version: 1, sessions: [record, { run: OTHER, kind: "later" }] }));
  assert.equal(status().running?.complete, false);
  assert.match(text(), /unknown: 1 session record cannot be read/);
  await say(PLANNING, "--kind", "plan", "--state", "working");
  assert.equal(readSessions(home, id).damaged, 1);

  writeFileSync(ledgerFile({ home, id }), "{");
  assert.equal(status().running, null);
  assert.match(text(), /Slices running: unknown\.\nWaiting for you:\n {2}unknown: the session ledger cannot be read/);
  const refused = await session("--run", BUILD, "--end");
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /Delete .*sessions-/);
  assert.equal(readFileSync(ledgerFile({ home, id }), "utf8"), "{");
});

void test("two builds at once show their own slices and one count of those that run", async () => {
  const { say, status, text, started, registry, id, root } = setUp();
  git(root, "remote", "add", "origin", "https://github.com/example/atlas.git");
  await say(BUILD, "--kind", "build", "--state", "working", "--plan", "sync");
  await say(OTHER, "--kind", "build", "--state", "working", "--plan", "search");
  started(BUILD, "sync/1", "sync/2");
  started(OTHER, "search/1");
  registry.publishPull(id, { repository: "example/atlas", number: 12, run: BUILD, refs: ["sync/3"], published: Date.now() }, false);
  const now = Date.now();
  publishObservation(registry, {
    version: 1, projectId: id, runId: OTHER, observedAt: now, assignments: [], reports: [{ sliceRef: "search/2", at: now, state: "approval" }],
  }, now);
  const found = status();
  assert.deepEqual(found.running, { slices: ["search/1", "sync/1", "sync/2"], complete: true });
  assert.deepEqual(found.sessions.map((one) => one.slices.map(({ ref, state, pullRequest }) => [ref, state, pullRequest])), [
    [["sync/1", "running", null], ["sync/2", "running", null], ["sync/3", "not running", 12]],
    [["search/1", "running", null], ["search/2", "not running", null]],
  ]);
  assert.deepEqual(found.waiting, [{ source: "slice", about: "search/2", what: "approval", unknown: false }]);
  assert.match(text(), /Slices running: 3 recorded\./);
  assert.match(text(), /Other sessions\n {2}build {2}working/);
});

void test("a build without a run file has unknown slices", async () => {
  const { say, status } = setUp();
  await say(BUILD, "--kind", "build", "--state", "working");
  const found = status();
  assert.equal(found.running?.complete, false);
  assert.deepEqual(found.unknown, ["a build has published no slices"]);
});

void test("a missing ledger, a missing inbox and a project that is not registered", async () => {
  const registered = setUp();
  const found = registered.status();
  assert.equal(found.none, true);
  assert.deepEqual(found.unknown, []);
  assert.match(registered.text(), /No session has been recorded for this project\./);

  const other = setUp({ register: false });
  assert.deepEqual(await other.say(BUILD, "--kind", "plan", "--state", "working"), { published: false, skipped: true, reason: "unregistered" });
  assert.equal(openPrivateFolder(other.home, { create: false }), null);
  assert.equal(other.status().running, null);
  assert.match(other.text(), /unknown: this project is not registered/);
});

void test("open questions of the inbox wait for you, and an inbox that cannot be read is unknown", () => {
  const { home, id, status, text } = setUp();
  const folder = appFolder(home).path;
  const database = openDatabase(folder);
  database.write("inbox", (sql) => {
    sql.prepare("INSERT INTO inbox_sessions (id, key_hash, provider, started_at) VALUES ('s', 'h', 'claude', '2026-12-25T00:00:00.000Z')").run();
    sql.prepare("INSERT INTO inbox_questions (id, session, record) VALUES (?, 's', ?)").run("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", JSON.stringify({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", projectId: id, plan: "sync.md", sliceRef: null, provider: "claude", text: "Which change wins?",
      detail: null, options: [], allowText: true, revision: 1, previous: null, askedAt: "2026-12-25T00:00:00.000Z", answerIn: "chat", state: "open",
    }));
  });
  database.close();
  assert.deepEqual(status().waiting, [{ source: "inbox", about: "sync.md", what: "Which change wins?", unknown: false }]);
  assert.match(text(), /inbox question: Which change wins\? \(sync\.md\)/);

  writeFileSync(join(folder, "dashboard.sqlite"), "not a database");
  assert.deepEqual(status().unknown, ["the inbox cannot be read"]);
});

void test("the ledger is in no feed", async () => {
  const { say, registry, started } = setUp();
  started(BUILD, "sync/1");
  const now = Date.now();
  const feed = () => JSON.stringify(buildDashboardSnapshot(registry.list(), readObservations(registry.store, registry.list(), now), undefined, now));
  const before = feed();
  await say(BUILD, "--kind", "build", "--state", "waiting", "--for", "merge", "--branch", "secret-branch");
  assert.equal(feed(), before);
});

void test("bad records are refused", async () => {
  const { session } = setUp();
  for (const args of [
    ["--kind", "slice", "--state", "waiting"],
    ["--kind", "slice", "--state", "working", "--for", "merge"],
    ["--kind", "slice", "--state", "working", "--branch", "a title with spaces"],
    ["--end", "--kind", "slice"],
    ["--kind", "slice", "--state", "working", "--title", "x"],
  ]) assert.equal((await session("--run", BUILD, ...args)).code, 2, args.join(" "));
});

void test("the small file lists the commands that moved", () => {
  assert.deepEqual(movedCommands, ["hub", "dashboard session", "dashboard remove"]);
});

void test("a queued report ends at the verified start after it", async () => {
  const { say, status, registry, id, started } = setUp();
  await say(BUILD, "--kind", "build", "--state", "working");
  const queued = Date.now() - 1_000;
  publishObservation(registry, {
    version: 1, projectId: id, runId: BUILD, observedAt: queued, assignments: [],
    reports: [{ sliceRef: "sync/1", at: queued, state: "queued" }, { sliceRef: "sync/2", at: queued, state: "queued" }],
  }, Date.now());
  started(BUILD, "sync/1");
  assert.deepEqual(status().sessions[0]?.slices.map(({ ref, state, report }) => [ref, state, report]), [["sync/1", "running", null], ["sync/2", "not running", "queued"]]);

  const now = Date.now();
  publishObservation(registry, {
    version: 1, projectId: id, runId: BUILD, observedAt: now,
    assignments: [{ id: "task-0", attemptId: `${BUILD}-0`, state: "completed", sliceRef: "sync/1", observedAt: now, endedAt: now }],
  }, now);
  assert.deepEqual(status().sessions[0]?.slices.map((slice) => slice.ref), ["sync/2"]);
});

void test("a completed worker without a start time ends a queued report", async () => {
  const { say, status, registry, id } = setUp();
  await say(BUILD, "--kind", "build", "--state", "working");
  const queued = Date.now() - 1_000;
  const now = Date.now();
  publishObservation(registry, {
    version: 1, projectId: id, runId: BUILD, observedAt: now,
    assignments: [{ id: "task", attemptId: "task-1", state: "completed", sliceRef: "sync/1", observedAt: now }],
    reports: [{ sliceRef: "sync/1", at: queued, state: "queued" }],
  }, now);
  assert.deepEqual(status().sessions[0]?.slices, []);
});

void test("a record seen after now is unknown", async () => {
  const { say, status } = setUp();
  await say(BUILD, "--kind", "slice", "--state", "working", "--slice", "sync/1");
  const found = status(Date.now() - HOUR);
  assert.equal(found.sessions[0]?.state, "unknown");
  assert.deepEqual(found.running, { slices: [], complete: false });
});

void test("only a fresh started attempt runs, and the strongest attempt gives a slice its state", async () => {
  const { say, status, registry, id } = setUp();
  await say(BUILD, "--kind", "build", "--state", "working");
  const now = Date.now();
  const old = now - 2 * HOUR;
  const attempt = (task: string, sliceRef: string, state: string, at: number, number = 0) =>
    ({ id: task, attemptId: `${task}-${String(number)}`, state, sliceRef, observedAt: at });
  const publish = (at: number, ...assignments: ReturnType<typeof attempt>[]) => {
    publishObservation(registry, { version: 1, projectId: id, runId: BUILD, observedAt: at, assignments }, at);
  };
  publish(old, attempt("stale-pending", "sync/1", "pending", old), attempt("stale-reserved", "sync/2", "reserved", old),
    attempt("replaced", "sync/6", "started", old));
  publish(now - 1_000, attempt("live", "sync/5", "started", now - 1_000));
  publish(now, attempt("pending", "sync/3", "pending", now), attempt("live", "sync/5", "started", now),
    attempt("other", "sync/5", "cancelled", now), attempt("replaced", "sync/6", "cancelled", now, 1),
    attempt("waits", "sync/6", "reserved", now));
  const found = status();
  assert.deepEqual(found.sessions[0]?.slices.map(({ ref, state }) => [ref, state]),
    [["sync/1", "unknown"], ["sync/2", "unknown"], ["sync/3", "reserved"], ["sync/5", "running"], ["sync/6", "reserved"]]);
  assert.deepEqual(found.running, { slices: ["sync/5"], complete: false });
});

void test("a time that no date can hold makes a record damaged", async () => {
  const { home, id, say, status } = setUp();
  await say(BUILD, "--kind", "slice", "--state", "working", "--slice", "sync/1");
  const [record] = readSessions(home, id).sessions;
  for (const field of ["began", "seen"]) {
    writeFileSync(ledgerFile({ home, id }), JSON.stringify({ version: 1, sessions: [{ ...record, [field]: 8.7e15 }] }));
    assert.deepEqual(status().unknown, ["1 session record cannot be read"], field);
  }
});

void test("a slice session names its slice", async () => {
  const { home, id, say, session, status } = setUp();
  const refused = await session("--run", BUILD, "--kind", "slice", "--state", "working");
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /names its slice/);
  await say(BUILD, "--kind", "slice", "--state", "working", "--slice", "sync/1");
  const [record] = readSessions(home, id).sessions;
  writeFileSync(ledgerFile({ home, id }), JSON.stringify({ version: 1, sessions: [{ ...record, slices: [] }] }));
  assert.deepEqual(status().running, { slices: [], complete: false });
});

void test("a write cannot change the kind of a run's record", async () => {
  const { home, id, say, session } = setUp();
  await say(BUILD, "--kind", "build", "--state", "working");
  const refused = await session("--run", BUILD, "--kind", "slice", "--state", "working", "--slice", "sync/1");
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /already records a build session/);
  assert.equal(readSessions(home, id).sessions[0]?.kind, "build");
});

/** `tools/upshot.mjs` beside a stand-in for the committed build. */
void test("a committed build without the list, or without the command in it, answers hub status the old way", () => {
  const plugin = temporaryFolder();
  mkdirSync(join(plugin, "tools"));
  mkdirSync(join(plugin, "dist"));
  copyFileSync(join(import.meta.dirname, "..", "..", "..", "tools", "upshot.mjs"), join(plugin, "tools", "upshot.mjs"));
  const ran = (dist: string, ...args: string[]) => {
    writeFileSync(join(plugin, "dist", "command.mjs"), dist);
    return spawnSync(process.execPath, [join(plugin, "tools", "upshot.mjs"), ...args], { encoding: "utf8" });
  };
  const said = (dist: string) => ran(dist, "hub", "status").stdout.trim();
  const old = "export const runHubCommand = () => ({ stdout: 'old', stderr: '', code: 0 });\n";
  const moved = "export const run = async () => ({ stdout: 'new', stderr: '', code: 0 });\n";
  assert.equal(said(old), "old");
  assert.equal(said(`${old}export const movedCommands = ["dashboard session"];\n${moved}`), "old");
  assert.equal(said(`${old}export const movedCommands = ["hub"];\n${moved}`), "new");
  const lacks = ran(`${old}${moved}`, "dashboard", "session", "--project", "x");
  assert.equal(lacks.status, 2);
  assert.match(lacks.stderr, /does not include upshot dashboard session/);
  assert.equal(lacks.stdout, "");
});
