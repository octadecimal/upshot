import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { setImmediate as turn } from "node:timers/promises";
import { test } from "node:test";

import { run } from "../../cli/index.ts";
import { readProject } from "../../server/builder/index.ts";
import { openDataCore } from "../../server/data/index.ts";
import { createDemoHome, removeDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/listener/index.ts";
import { type Sample, type Target } from "../../server/protocol/index.ts";
import { type Cli, consent, desktopCli, T3Sync } from "../../server/t3-sync/index.ts";
import { git, temporaryFolder, write } from "./git-fixture.ts";
import { openStore } from "./store-fixture.ts";

const parent = temporaryFolder();

test("sync is off by default, persists while stopped and updates the live server across restart", async () => {
  const home = temporaryFolder();
  const folder = join(import.meta.dirname, "../../../dist");
  const command = async (action: string) => {
    const result = await run(["dashboard", "t3-sync", action], { home, folder });
    assert.equal(result.code, 0, result.stderr);
    return result.stdout;
  };
  assert.match(await command("status"), /disabled.*thread.*messages/i);
  assert.match(await command("enable"), /enabled.*server stopped/i);
  assert.match(await command("status"), /enabled.*server stopped/i);
  const start = () => startServer({ home, folder, workerFile: join(import.meta.dirname, "fake-worker.ts") });
  const first = await start();
  assert.ok(first);
  try {
    assert.match(await command("status"), /enabled.*poll/i);
    assert.match(await command("disable"), /disabled/i);
    assert.match(await command("enable"), /enabled/i);
  } finally {
    await first.stop();
  }
  const second = await start();
  assert.ok(second);
  try {
    assert.match(await command("status"), /enabled.*poll/i);
    assert.match(await command("disable"), /disabled/i);
  } finally {
    await second.stop();
  }
  assert.match(await command("status"), /disabled/i);
});

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const local = "local";
const reply = (value: unknown) => ({ environmentId: local, output: JSON.stringify(value) });
const first = Date.UTC(2026, 11, 20);
const thread = {
  threadId: "private-thread", projectId: "private-project", title: "private-title",
  status: "running", latestRunId: "private-run", activeRunId: "private-run", worktreePath: null,
  pendingBackgroundTasks: [],
};

async function until(predicate: () => boolean): Promise<void> {
  const limit = performance.now() + 20_000;
  while (!predicate()) {
    assert.ok(performance.now() < limit, "Expected a server update.");
    await turn();
  }
}

test("live linked sessions suppress hooks without pruning reports, survive worker restart and expire on failures", async t => {
  const home = join(parent, "linked");
  const store = openStore(home);
  const { id, root } = store.register("Atlas");
  const linked = join(home, "branch");
  git(root, "worktree", "add", "-q", "-b", "topic", linked);
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: first });
  store.publish(id, "started", { kind: "session", source: "codex-hook", worktreeKey: hash(linked) });
  t.mock.timers.tick(3_600_000);
  let fail = false;
  let calls = 0;
  const cli: Cli = query => {
    calls++;
    if (fail) return Promise.reject(new Error("private-error"));
    return Promise.resolve(reply("list" in query ? [thread] : { thread: { ...thread, worktreePath: linked }, messages: ["private-message"] }));
  };
  const core = openDataCore({ home, version: "4.0.0", build: "0123456789ab", workerFile: join(import.meta.dirname, "fake-worker.ts"), cli });
  t.after(() => core.close());
  const project = () => {
    const section = core.sections.get(`project:${id}`);
    return section && "state" in section.data && section.data.state === "available" ? section.data : undefined;
  };
  const reports = () => core.database.read(sql => sql.prepare("SELECT * FROM reports").all());
  await core.refresh();
  const before = reports();
  assert.equal(before.length, 1);
  assert.equal(calls, 0);
  consent(home, true);
  core.sync?.status();
  await until(() => project()?.tasks[0]?.source === "t3");
  assert.deepEqual(project()?.activeCount, { verified: 1, coverage: "incomplete" });
  assert.equal(project()?.tasks.length, 1);
  assert.equal(project()?.tasks[0]?.title, "T3 · topic");
  assert.equal(project()?.tasks[0]?.startedAt, null);
  assert.equal(project()?.sources.assignmentsObservedAt, new Date(first).toISOString());
  assert.equal(project()?.sources.assignments, "stale");
  assert.doesNotMatch(JSON.stringify(project()), /private-|upshot-app-/);
  assert.deepEqual(reports(), before);
  writeFileSync(join(home, "behavior"), id + " crash");
  await core.refresh();
  writeFileSync(join(home, "behavior"), "");
  await core.refresh();
  assert.equal(project()?.tasks[0]?.source, "t3");
  t.mock.timers.tick(30_000);
  await until(() => calls >= 4 && core.sync?.status().lastSuccess === Date.now());
  await core.refresh();
  assert.deepEqual(reports(), before);
  fail = true;
  t.mock.timers.tick(30_000);
  await until(() => core.sync?.status().failed === true);
  assert.doesNotMatch(JSON.stringify(core.sync?.status()), /private/);
  assert.equal(project()?.tasks[0]?.source, "t3");
  t.mock.timers.tick(30_000);
  assert.equal(project()?.tasks[0]?.source, "codex-hook");
  assert.equal(project()?.tasks[0]?.reportedAt, new Date(first).toISOString());
  assert.deepEqual(reports(), before);
  fail = false;
  await turn();
  t.mock.timers.tick(30_000);
  await until(() => project()?.tasks[0]?.source === "t3");
  await core.refresh();
  const asked = () => readFileSync(join(home, "asked"), "utf8").split(id).length;
  const wasAsked = asked();
  writeFileSync(join(home, "behavior"), id + " wait");
  const refresh = core.refresh();
  try {
    await until(() => asked() > wasAsked);
    consent(home, false);
    core.sync?.status();
    assert.equal(project()?.tasks[0]?.source, "codex-hook");
  } finally {
    writeFileSync(join(home, "go"), "");
    await refresh;
  }
  assert.equal(project()?.tasks[0]?.source, "codex-hook");
  rmSync(join(home, ".upshot-dashboard", "projects", id + ".json"));
  await core.refresh();
  assert.equal(project(), undefined);
});

test("the demo refuses consent and a late read cannot undo revocation or shutdown", async t => {
  const demo = createDemoHome();
  try {
    assert.equal((await run(["dashboard", "t3-sync", "enable"], { home: demo })).code, 1);
    assert.equal(consent(demo), false);
  } finally {
    await removeDemoHome(demo);
  }
  const home = temporaryFolder();
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  consent(home, true);
  const pending = Promise.withResolvers<boolean>();
  const signals: AbortSignal[] = [];
  const changed: Sample[][] = [];
  const sync = new T3Sync({
    home, now: Date.now, changed: (_, samples) => changed.push(samples),
    cli: async (query, signal) => {
      signals.push(signal);
      await pending.promise;
      return reply("list" in query ? [thread] : { thread });
    },
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  t.mock.timers.tick(30_000);
  assert.equal(signals.length, 1);
  consent(home, false);
  sync.status();
  assert.equal(signals[0]?.aborted, true);
  pending.resolve(true);
  await turn();
  assert.deepEqual(changed, []);
  consent(home, true);
  sync.status();
  sync.close();
  assert.equal(signals[1]?.aborted, true);
  await turn();
  assert.deepEqual(changed, []);
});

function targets(...roots: string[]): Map<string, Target> {
  return new Map(roots.map(root => [hash(root), { root, common: hash(root), checkouts: [hash(root)] }]));
}

const requestId = "10000000-1111-4222-8333-444444444444";
const taskId = "20000000-1111-4222-8333-444444444444";
const delegatedId = `thread:delegated-task:command%3Amcp%3A${requestId}%3Adelegate-task%3A${taskId}`;
const delegatedRun = `run:thread:thread%3Adelegated-task%3Acommand%253Amcp%253A${requestId}%253Adelegate-task%253A${taskId}:ordinal:1`;
const unsafeIds = ["--help", "%2D%2Dhelp", "a%ZZ", "a%", "a\nb", "a b", "a&b", "a/b", "a".repeat(1025)];

test("mixed thread lists and details preserve escaped T3 identities without exposing them", async t => {
  const home = temporaryFolder();
  consent(home, true);
  const common = { projectId: "mcp:" + requestId, status: "running", pendingBackgroundTasks: [], title: "private-title" };
  const rows = [
    { ...common, threadId: "ordinary", latestRunId: "ordinary-run" },
    { ...common, threadId: "mcp:launch:" + "a".repeat(64), latestRunId: "run:thread:mcp%3Alaunch%3A" + "a".repeat(64) + ":ordinal:2" },
    { ...common, threadId: delegatedId, latestRunId: delegatedRun },
    { ...common, threadId: "linked", latestRunId: "linked-run", parentThreadId: delegatedId,
      delegatedFrom: { environmentId: local, threadId: delegatedId } },
  ];
  const shown: string[] = [];
  let samples: Sample[] = [];
  const sync = new T3Sync({
    home, now: Date.now, changed: (_, next) => { samples = next; },
    cli: query => {
      if ("list" in query) return Promise.resolve(reply(rows));
      shown.push(query.show);
      const item = rows.find(row => row.threadId === query.show);
      assert.ok(item);
      return Promise.resolve(reply({ thread: { ...item, worktreePath: null, activeRunId: item.latestRunId }, messages: [], error: null }));
    },
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  await turn();
  assert.deepEqual(shown, rows.map(row => row.threadId));
  assert.equal(sync.status().failed, false);
  assert.equal(samples.length, rows.length);
  assert.ok(samples.some(sample => sample.sessionKey === hash("t3:" + delegatedId) &&
    sample.attemptId === "t3-" + hash("t3:" + delegatedId + ":" + delegatedRun).slice(0, 24)));
  assert.doesNotMatch(JSON.stringify([samples, sync.status()]), /private-title|delegated-task|%3A|ordinary-run|10000000-1111/);
});

test("the CLI boundary rejects ambiguous, foreign, oversized and incomplete evidence then recovers", async t => {
  const home = temporaryFolder();
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  consent(home, true);
  let list = reply([thread]);
  let show = reply({ thread });
  let calls = 0;
  let samples: Sample[] = [];
  const sync = new T3Sync({
    home, now: Date.now, changed: (_, next) => { samples = next; },
    cli: query => {
      if ("list" in query) return Promise.resolve(list);
      calls++;
      return Promise.resolve(show);
    },
  });
  t.after(() => { sync.close(); });
  const tick = async () => { t.mock.timers.tick(30_000); await turn(); };
  const duplicate = targets(home);
  duplicate.set("other", { common: hash(home), root: home, checkouts: [] });
  sync.follow(duplicate);
  await turn();
  assert.equal(calls, 0);
  sync.follow(targets(home));
  for (const invalid of [reply([thread, thread]), ...unsafeIds.map(threadId => reply([{ ...thread, threadId }])),
    reply([{ ...thread, environmentId: "foreign" }]), { environmentId: local, output: "[" },
    { environmentId: local, output: " ".repeat(1024 * 1024) + "[]" }]) {
    list = invalid;
    await tick();
    assert.equal(sync.status().failed, true);
  }
  assert.equal(calls, 0);
  list = reply([thread]);
  for (const invalid of [{ ...reply({ thread }), environmentId: "other" }, reply({ thread, environmentId: "other" }),
    ...[{ projectId: "other" }, { threadId: "other" }, { activeRunId: null }, { status: "unknown" },
      { delegatedFrom: { threadId: "a", environmentId: "other" } }, { worktreePath: "//remote/share" },
      { worktreePath: temporaryFolder() }].map(change => reply({ thread: { ...thread, ...change } }))]) {
    show = invalid;
    await tick();
    assert.equal(sync.status().failed, true);
    assert.equal(samples.length, 0);
  }
  show = reply({ thread });
  await tick();
  assert.equal(sync.status().failed, false);
  assert.equal(samples.length, 1);
  assert.doesNotMatch(JSON.stringify(samples), /private-/);
  const waiting = { ...thread, status: "waiting", pendingBackgroundTasks: [{ kind: "subagent", childThreadId: "missing" }] };
  show = reply({ thread: waiting });
  await tick();
  assert.equal(samples.length, 0);
  show = reply({ thread });
  await tick();
  assert.equal(samples.length, 1);
  list = reply([{ ...thread, activeRunId: null, status: "idle" }]);
  await tick();
  assert.equal(samples.length, 0);
});

test("the Windows desktop entry uses the archive, an isolated environment and only a running loopback target",
  { skip: process.platform !== "win32" }, async () => {
    const profile = temporaryFolder();
    const home = join(profile, ".t3");
    const install = join(profile, "Programs", "t3code");
    const runtime = { version: 1, pid: process.pid, startedAt: "today", origin: "http://127.0.0.1:1234", port: 1234 };
    write(home, { "userdata/server-runtime.json": JSON.stringify(runtime), "userdata/environment-id": local });
    write(install, { "T3 Code (Beta).exe": "", "resources/server.asar": "" });
    const env = { LOCALAPPDATA: profile, SystemRoot: profile, PATH: profile, NODE_OPTIONS: "--invalid", SECRET: "private" };
    const commands: (readonly string[])[] = [];
    const cli = desktopCli(profile, ({ command, folder, env: received }) => {
      commands.push(command);
      assert.equal(folder, install);
      assert.deepEqual(received, { SystemRoot: profile, T3CODE_HOME: home, ELECTRON_RUN_AS_NODE: "1", T3CODE_DESKTOP_CLI_LAUNCHER: "1" });
      return Promise.resolve({ ended: "exited", code: 0, output: "[]" });
    }, env);
    const signal = new AbortController().signal;
    await cli({ list: profile }, signal);
    await cli({ show: delegatedId }, signal);
    const prefix = [join(install, "T3 Code (Beta).exe"), join(install, "resources/server.asar/apps/server/dist/bin.mjs"), "thread"];
    assert.deepEqual(commands, [[...prefix, "list", "--project", profile, "--json"], [...prefix, "show", "--messages", "0", "--json", delegatedId]]);
    for (const show of unsafeIds) await assert.rejects(cli({ show }, signal));
    await assert.rejects(cli({ list: "//other/share" }, signal));
    write(home, { "userdata/server-runtime.json": JSON.stringify({ ...runtime, origin: "http://remote:1234" }) });
    await assert.rejects(cli({ list: profile }, signal));
    write(home, { "userdata/server-runtime.json": JSON.stringify(runtime) });
    symlinkSync(install, join(profile, "alias"), "junction");
    await assert.rejects(cli({ list: join(profile, "alias") }, signal));
    rmSync(join(install, "resources/server.asar"));
    await assert.rejects(cli({ list: profile }, signal));
    assert.equal(commands.length, 2);
  });

test("historical foreign delegations contribute neither samples nor parent links", async t => {
  const home = temporaryFolder();
  consent(home, true);
  const parent = { ...thread, status: "waiting" };
  const foreign = { ...thread, threadId: "remote", delegatedFrom: { environmentId: "remote", threadId: parent.threadId } };
  const shown: string[] = [];
  let samples: Sample[] = [];
  const sync = new T3Sync({
    home, now: Date.now, changed: (_, next) => { samples = next; },
    cli: query => {
      if ("list" in query) return Promise.resolve(reply([parent, foreign, { ...foreign, threadId: "past", status: "idle", activeRunId: null }]));
      shown.push(query.show);
      return Promise.resolve(reply({ thread: parent }));
    },
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  await turn();
  assert.deepEqual(shown, [parent.threadId]);
  assert.equal(sync.status().failed, false);
  assert.equal(samples.length, 1);
});

test("a foreign coordinator can have an explicitly verified worker on this PC", async t => {
  const home = temporaryFolder();
  consent(home, true);
  const worker = {
    ...thread, environmentId: local, delegatedFrom: { environmentId: "another-pc", threadId: "private-parent" },
  };
  let samples: Sample[] = [];
  const sync = new T3Sync({
    home, now: Date.now, changed: (_, next) => { samples = next; },
    cli: query => Promise.resolve(reply("list" in query ? [worker] : { thread: worker })),
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  await turn();
  assert.equal(samples.length, 1);
  assert.equal(samples[0]?.crossEnvironmentParent, true);
  assert.equal(samples[0].executionEnvironment, local);
  assert.doesNotMatch(JSON.stringify(samples), /private-parent|another-pc/);
});

test("a waiting thread needs reliable detail and no unresolved or active children", async t => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  const home = temporaryFolder();
  consent(home, true);
  const waiting = { ...thread, status: "waiting", pendingBackgroundTasks: undefined };
  const child = { ...thread, threadId: "child", parentThreadId: thread.threadId, relationshipToParent: "subagent" };
  const historical = { ...child, status: "completed", activeRunId: null };
  let rows: unknown[] = [waiting];
  let detail: unknown = waiting;
  let samples: Sample[] = [];
  const sync = new T3Sync({
    home, now: Date.now, changed: (_, next) => { samples = next; },
    cli: query => Promise.resolve(reply("list" in query ? rows : { thread: query.show === child.threadId ? child : detail })),
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  await turn();
  assert.equal(samples.length, 0);
  const poll = async () => {
    t.mock.timers.tick(30_000);
    await turn();
    assert.equal(sync.status().failed, false);
    return samples.map(sample => sample.sessionKey);
  };
  const confirmed = { ...waiting, pendingBackgroundTasks: [], blockedOnThreadWait: false };
  detail = confirmed;
  assert.deepEqual(await poll(), [hash("t3:" + thread.threadId)]);
  rows = [confirmed, historical];
  assert.deepEqual(await poll(), [hash("t3:" + thread.threadId)]);
  rows = [waiting, child];
  assert.deepEqual(await poll(), [hash("t3:child")]);
  rows = [waiting, historical];
  detail = { ...confirmed, blockedOnThreadWait: true };
  assert.deepEqual(await poll(), []);
  rows = [{ ...waiting, pendingBackgroundTasks: [{ kind: "subagent" }] }];
  detail = confirmed;
  assert.deepEqual(await poll(), []);
});

test("removing roots during list and show leaves the rest of the poll intact", async t => {
  const home = temporaryFolder();
  consent(home, true);
  const [listing, skipped, showing, kept] = [temporaryFolder(), temporaryFolder(), temporaryFolder(), temporaryFolder()] as const;
  const listed: string[] = [];
  const changes: string[] = [];
  const list = Promise.withResolvers<boolean>();
  const show = Promise.withResolvers<boolean>();
  const sync = new T3Sync({
    home, now: Date.now, changed: id => changes.push(id),
    cli: async query => {
      if ("list" in query) {
        listed.push(query.list);
        if (query.list === listing) await list.promise;
        return reply([thread]);
      }
      if (listed.at(-1) === showing) await show.promise;
      return reply({ thread });
    },
  });
  t.after(() => { sync.close(); });
  const original = targets(listing, skipped, showing, kept);
  sync.follow(original);
  sync.follow(targets(showing, kept));
  sync.follow(original);
  list.resolve(true);
  await turn();
  sync.follow(targets(kept));
  sync.follow(original);
  show.resolve(true);
  await turn();
  assert.deepEqual(listed, [listing, showing, kept]);
  assert.deepEqual(changes, [hash(kept)]);
  assert.equal(sync.status().failed, false);
  assert.ok(sync.status().lastSuccess);
});

test("consecutive discovery slots advance independently of three known roots and threads", async t => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  const home = temporaryFolder();
  consent(home, true);
  const roots = Array.from({ length: 7 }, () => temporaryFolder());
  const rows = roots.map((_, i) => ({ ...thread, threadId: String(i) }));
  const discoveredRoots: string[] = [];
  const discoveredThreads: string[] = [];
  let root = "";
  const sync = new T3Sync({
    home, now: Date.now, changed: () => undefined,
    cli: query => {
      if ("list" in query) {
        root = query.list;
        if (roots.indexOf(root) < 3) return Promise.resolve(reply(rows));
        discoveredRoots.push(root);
        return Promise.resolve(reply([]));
      }
      const unconfirmed = Number(query.show) >= 3;
      if (unconfirmed && root === roots[0]) discoveredThreads.push(query.show);
      return Promise.resolve(reply({ thread: { ...thread, threadId: query.show,
        ...(unconfirmed ? { status: "idle", activeRunId: null } : {}) } }));
    },
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(...roots));
  await turn();
  for (let i = 0; i < 3; i++) {
    t.mock.timers.tick(30_000);
    await turn();
  }
  assert.deepEqual(discoveredRoots, roots.slice(3));
  assert.deepEqual(discoveredThreads, ["3", "4", "5", "6"]);
});

test("discovery rotates through projects and threads while reconfirming active sessions", async t => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  const home = temporaryFolder();
  consent(home, true);
  const roots = Array.from({ length: 7 }, () => temporaryFolder());
  const rows = Array.from({ length: 8 }, (_, index) => ({ ...thread, threadId: "thread-" + String(index) }));
  const seen = new Map<string, Set<string>>();
  const calls: string[] = [];
  let root = "";
  const sync = new T3Sync({
    home, now: Date.now, changed: () => undefined,
    cli: query => {
      if ("list" in query) {
        root = query.list;
        calls.push(root);
        return Promise.resolve(reply(rows.map(row => ({ ...row, projectId: hash(root) }))));
      }
      const shown = seen.get(root) ?? new Set<string>();
      seen.set(root, shown.add(query.show));
      calls.push(query.show);
      return Promise.resolve(reply({ thread: { ...thread, threadId: query.show, projectId: hash(root) } }));
    },
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(...roots));
  for (let index = 0; index < 32; index++) {
    await turn();
    assert.ok(calls.length <= 20);
    if (index === 1) assert.equal(calls[1], "thread-1");
    calls.length = 0;
    t.mock.timers.tick(30_000);
  }
  assert.equal(seen.size, roots.length);
  for (const ids of seen.values()) assert.equal(ids.size, rows.length);
});

test("stored T3 sessions win through their latest evidence time, including a terminal end", t => {
  t.mock.timers.enable({ apis: ["Date"], now: first });
  const home = temporaryFolder();
  const store = openStore(home);
  const { id, root } = store.register("Atlas");
  const sessionKey = hash("t3:one");
  const old = "t3-" + hash("t3:one:old").slice(0, 24);
  const current = "t3-" + hash("t3:one:current").slice(0, 24);
  const record = { id: "t3-" + sessionKey.slice(0, 16), attemptId: current, sessionKey, kind: "session", source: "t3" };
  const tasks = (observedAt: number, attemptId = old) => {
    const result = readProject({
      home, registration: { id, path: root, name: "Atlas" }, fresh: false, known: [], now: Date.now(),
      samples: [{ sessionKey, checkout: id, observedAt, state: "started", attemptId }],
    });
    assert.equal(result.section.state, "available");
    return result.liveTasks ?? result.section.tasks;
  };
  t.mock.timers.tick(1000);
  store.publish(id, "started", record);
  assert.deepEqual(tasks(first).map(row => row.reportedAt), [new Date(first + 1000).toISOString()]);
  t.mock.timers.tick(3000);
  store.publish(id, "completed", { ...record, observedAt: first + 2000, endedAt: first + 3000 });
  for (const at of [first, first + 2000, first + 3000]) assert.deepEqual(tasks(at).map(row => row.state), ["completed"]);
  assert.deepEqual(tasks(Date.now(), current).map(row => row.state), ["completed"]);
  assert.deepEqual(tasks(Date.now(), "t3-" + hash("t3:one:next").slice(0, 24)).map(row => row.active), [true]);
});

test("a terminal attempt wins, a later turn survives, and primary checkout hooks remain independent", () => {
  const home = temporaryFolder();
  const store = openStore(home);
  const { id, root } = store.register("Atlas");
  const sessionKey = hash("t3:one");
  const sample = { sessionKey, checkout: id, observedAt: Date.now() + 10, state: "started" as const };
  const attemptId = "t3-" + hash("t3:one:first").slice(0, 24);
  const read = (key: string) => readProject({
    home, registration: { id, path: root, name: "Atlas" }, fresh: false, known: [], now: sample.observedAt,
    samples: [{ ...sample, attemptId: key }],
  });
  store.publish(id, "started", { sessionKey, t3AttemptId: attemptId });
  assert.equal(read(attemptId).liveTasks, undefined);
  store.publish(id, "completed", { sessionKey });
  store.publish(id, "started", { id: "hook", attemptId: "hook-1", kind: "session", source: "codex-hook" });
  sample.observedAt = Date.now() + 1_000;
  assert.equal(read(attemptId).liveTasks, undefined);
  const later = read("t3-" + hash("t3:one:later").slice(0, 24));
  assert.deepEqual(later.liveTasks?.filter(task => task.active).map(task => task.source).sort(), ["codex-hook", "t3"]);
  assert.deepEqual(later.reports.map(report => report.taskId), ["hook"]);
  assert.equal(later.liveTasks.find(task => task.source === "t3")?.startedAt, null);
});

test("a timed out read cannot publish late output and the next cycle discovers work", async t => {
  const home = temporaryFolder();
  consent(home, true);
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  const timeout = new AbortController();
  const deadline = t.mock.method(AbortSignal, "timeout", () => timeout.signal);
  let samples: Sample[] = [];
  const sync = new T3Sync({
    home, now: Date.now, changed: (_, next) => { samples = next; },
    cli: query => {
      if ("show" in query) timeout.abort();
      return Promise.resolve(reply("list" in query ? [thread] : { thread }));
    },
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  await turn();
  assert.equal(sync.status().failed, true);
  assert.equal(samples.length, 0);
  deadline.mock.restore();
  t.mock.timers.tick(30_000);
  await turn();
  assert.equal(sync.status().failed, false);
  assert.equal(samples.length, 1);
  sync.follow(new Map());
  assert.equal(samples.length, 0);
});

test("the first visible T3 batch carries the health of the same read", async t => {
  const home = temporaryFolder();
  const { id, root } = openStore(home).register("Atlas");
  const cli: Cli = query => Promise.resolve(reply("list" in query ? [thread] : { thread, messages: [] }));
  const seen: string[] = [];
  const sync = new T3Sync({ home, now: () => first, cli, changed: (project, samples) => {
    if (samples.length) {
      const batch = sync.activity(project, first);
      assert.deepEqual(batch.samples, samples);
      seen.push(batch.sampleHealth);
    }
  } });
  t.after(() => sync.close());
  consent(home, true);
  sync.follow(new Map([[id, { root, common: hash(root), checkouts: [id] }]]));
  await until(() => seen.length > 0);
  assert.deepEqual(seen, ["ok"]);
  assert.deepEqual(sync.activity(id, first + 60_000), { sampleHealth: "unread", samples: [] });
  consent(home, false);
  assert.deepEqual(sync.activity(id, first), { sampleHealth: "disabled", samples: [] });
});
