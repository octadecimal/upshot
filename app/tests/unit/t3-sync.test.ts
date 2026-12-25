import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { setImmediate as turn } from "node:timers/promises";
import { test, type TestContext } from "node:test";

import { run } from "../../cli/index.ts";
import { readProject } from "../../server/builder/index.ts";
import { openDataCore } from "../../server/data/index.ts";
import { createDemoHome, removeDemoHome } from "../../server/demo-home/index.ts";
import { openRegistry } from "../../server/library/index.ts";
import { startServer } from "../../server/listener/index.ts";
import { type Sample, type Target } from "../../server/protocol/index.ts";
import { CombinedActivity, receivedProject } from "../../server/snapshots/index.ts";
import { type Cli, consent, desktopCli, T3Sync } from "../../server/t3-sync/index.ts";
import { listThreads, showThread, WAITS_ON_WORKERS } from "../../server/t3-sync/reader.ts";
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

test("only matching running list and show evidence under an active parent identifies a child", async () => {
  const root = temporaryFolder();
  const target = { root, common: hash(root) };
  const signal = new AbortController().signal;
  // The installed CLI omits activeRunId from list and filters native subagent rows.
  const parent = { threadId: thread.threadId, projectId: thread.projectId, status: "running", latestRunId: thread.latestRunId };
  const listed = { threadId: "child", projectId: thread.projectId, status: "running", latestRunId: "child-run",
    delegatedFrom: { threadId: parent.threadId, environmentId: local } };
  const child = { ...listed, activeRunId: listed.latestRunId, worktreePath: null };
  for (const fixture of [
    { parent, list: listed, show: child, verified: true },
    { parent: { ...parent, status: "waiting", pendingBackgroundTasks: [{ kind: "subagent", childThreadId: "child" }] },
      list: listed, show: child, verified: true },
    { parent: { ...parent, status: "waiting", pendingBackgroundTasks: [{ kind: "monitor" }] }, list: listed, show: child },
    { parent: { ...parent, activeRunId: "another-parent-attempt" }, list: listed, show: child },
    { parent, list: { ...listed, relationshipToParent: "fork" }, show: child },
    { parent, list: listed, show: { ...child, parentThreadId: "another-parent" } },
    { parent: { ...parent, status: "idle" }, list: listed, show: child },
    { parent, list: listed, show: { ...child, status: "waiting" } },
  ]) {
    const cli: Cli = query => Promise.resolve(reply("list" in query ? [fixture.parent, fixture.list] : { thread: fixture.show }));
    const candidate = (await listThreads(cli, target, signal)).find(row => row.item.threadId === child.threadId);
    assert.ok(candidate);
    const sample = await showThread(cli, { ...target, id: hash(root) }, candidate, signal, () => first);
    assert.ok(sample !== WAITS_ON_WORKERS);
    assert.equal(sample?.verifiedChild, fixture.verified);
  }
});

async function until(predicate: () => boolean): Promise<void> {
  const limit = performance.now() + 20_000;
  while (!predicate()) {
    assert.ok(performance.now() < limit, "Expected a server update.");
    await turn();
  }
}

test("a sampled checkout beyond the worktree display supplies local and shared activity", async t => {
  const home = join(parent, "beyond-display");
  const store = openStore(home);
  const { id, root } = store.register("Atlas");
  for (let i = 0; i < 64; i++) {
    git(root, "worktree", "add", "-q", "--detach", join(home, `checkout-${String(i).padStart(2, "0")}`));
  }
  const linked = join(home, "late-checkout");
  git(root, "worktree", "add", "-q", "-b", "late-topic", linked);
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: first });
  store.publish(id, "started", { kind: "session", source: "codex-hook", worktreeKey: hash(linked) });
  const second = { ...thread, threadId: "another-thread", latestRunId: "another-run", activeRunId: "another-run" };
  const healthy = { ...thread, threadId: "healthy-thread", latestRunId: "healthy-run", activeRunId: "healthy-run" };
  const delegated = {
    ...thread, threadId: "delegated-thread", latestRunId: "delegated-run", activeRunId: "delegated-run", environmentId: local,
    delegatedFrom: { threadId: "foreign-coordinator", environmentId: "foreign" },
  };
  let checkout = linked;
  let rows: (Omit<typeof delegated, "activeRunId" | "environmentId" | "delegatedFrom"> & {
    activeRunId: string | null; environmentId?: string; delegatedFrom?: typeof delegated.delegatedFrom;
  })[] = [thread, second, delegated];
  let fail = false;
  const cli: Cli = query => {
    if (fail) return Promise.reject(new Error("T3 is unavailable."));
    if ("list" in query) return Promise.resolve(reply(rows));
    const current = rows.find(row => row.threadId === query.show);
    assert.ok(current);
    return Promise.resolve(reply({ thread: { ...current, worktreePath: current === healthy ? null : checkout } }));
  };
  const core = openDataCore({ home, version: "4.0.0", build: "0123456789ab", workerFile: join(import.meta.dirname, "fake-worker.ts"), cli });
  t.after(() => core.close());
  const project = () => {
    const section = core.sections.get(`project:${id}`);
    return section && "state" in section.data && section.data.state === "available" ? section.data : undefined;
  };
  const grant = "test-correlation-grant";
  const report = () => {
    const local = core.activityReport?.(id, grant, Buffer.alloc(32, 7));
    assert.ok(local);
    return local;
  };
  const combined = new CombinedActivity();
  const received = (sharing = true) => {
    const base = project();
    assert.ok(base);
    const snapshot = report();
    const current = Date.now();
    const peer = hash("desktop");
    return receivedProject({ ...base, tasks: [] }, { activity: () => ({
      localName: "Receiver", key: undefined,
      sources: sharing ? [{ grant, peer, name: "Desktop", lastContact: current, status: "online" }] : [],
      reports: sharing ? [{
        grant, peer, name: "Desktop", snapshot, seen: current, sentAt: current, receivedTick: performance.now(),
        target: { id, fingerprint: hash("atlas"), generation: "00000000-0000-4000-8000-000000000001" },
      }] : [],
    }) }, combined, current);
  };
  await core.refresh();
  assert.equal(project()?.worktrees.length, 32);
  assert.equal(project()?.sources.worktreesTotal, 65);
  writeFileSync(join(home, "checkout-probe"), linked);
  consent(home, true);
  const sync = core.sync;
  assert.ok(sync);
  sync.status();
  await until(() => sync.status().lastSuccess !== null || sync.status().failed);
  assert.equal(sync.status().failed, false, "T3 can sample the linked checkout beyond the display limit");
  assert.equal(report().samples.length, 0, "a candidate stays pending until the worker accepts it");
  assert.equal(report().sampleHealth, "ok");
  assert.equal(report().readHealth, "partial");
  await until(() => project()?.tasks.filter(task => task.title === "T3 · late-topic").length === 2);
  assert.equal(project()?.tasks.some(task => task.source === "codex-hook" && task.active), false);
  assert.deepEqual(report().samples.map(sample => sample.observedAt), [first, first, first]);
  assert.equal(report().samples.filter(sample => sample.boundOnly === true).length, 1);
  assert.equal(report().sampleHealth, "ok");
  assert.equal(report().readHealth, "ok", "the display cap does not limit verified activity coverage");
  assert.deepEqual(received().tasks?.map(task => task.machine), ["Desktop", "Desktop"]);
  const serialized = JSON.stringify(report());
  for (const value of [linked, hash(linked), "late-topic", thread.threadId, thread.latestRunId]) {
    assert.equal(serialized.includes(value), false);
  }
  const probes = readFileSync(join(home, "checkout-probes"), "utf8").trim().split("\n");
  assert.equal(probes.length, 1, "both sessions share one identity check and run no display or plan commands");
  const timeout = Number(/"timeout":(\d+)/.exec(probes[0] ?? "")?.[1]);
  assert.ok(timeout > 0 && timeout <= 400);

  const calls = () => readFileSync(join(home, "asked"), "utf8").split(id).length;
  const beforeRebuild = calls();
  writeFileSync(join(home, "behavior"), id + " wait");
  const rebuild = core.refresh();
  try {
    await until(() => calls() > beforeRebuild);
    assert.equal(report().readHealth, "ok", "a routine rebuild retains completed discovery");
    assert.equal(report().sampleHealth, "ok");
    assert.equal(report().samples.length, 3);
  } finally {
    writeFileSync(join(home, "go"), "");
    writeFileSync(join(home, "behavior"), "");
    await rebuild;
    rmSync(join(home, "go"));
  }

  checkout = join(home, "new-after-64");
  git(root, "worktree", "add", "-q", "--detach", checkout);
  writeFileSync(join(home, "checkout-probe"), checkout);
  rows = [thread, healthy];
  const tick = () => { t.mock.timers.tick(30_000); };
  tick();
  await until(() => project()?.tasks.some(task => task.title === "T3 · new-after-64") === true);
  assert.equal(project()?.sources.worktreesTotal, 65, "discovery refreshed the cached listing without rebuilding the display");
  assert.equal(report().sampleHealth, "ok");
  assert.equal(report().readHealth, "ok");

  writeFileSync(join(home, "checkout-timeout"), "");
  tick();
  await until(() => project()?.tasks.some(task => task.title === "T3 session" && task.active) === true && report().samples.length === 1);
  assert.equal(report().sampleHealth, "ok");
  assert.equal(report().readHealth, "partial");
  assert.equal(project()?.activeCount.coverage, "incomplete");
  const partial = received();
  assert.equal(partial.state === "available" && partial.activeCount.coverage, "incomplete");
  assert.deepEqual(partial.tasks?.map(task => [task.machine, task.source]), [["Desktop", null], ["Desktop", "t3"]],
    "eligible native work returns when its T3 replacement cannot be verified");
  rmSync(join(home, "checkout-timeout"));
  await core.refresh();
  assert.equal(report().sampleHealth, "ok");
  assert.equal(report().readHealth, "ok");
  assert.equal(report().samples.length, 2, "a timed-out sample keeps its age when retried");
  assert.deepEqual(report().samples.map(sample => sample.observedAt), [Date.now(), Date.now()]);

  git(root, "worktree", "remove", checkout);
  git(root, "worktree", "add", "-q", "--detach", checkout);
  await core.refresh();
  assert.equal(report().sampleHealth, "ok");
  assert.equal(report().readHealth, "partial");
  assert.equal(report().samples.length, 1, "an old sample cannot describe a replacement checkout at the same path");
  assert.equal(project()?.tasks.some(task => task.title === "T3 · new-after-64"), false);
  writeFileSync(join(home, "behavior"), id + " crash");
  await core.refresh();
  writeFileSync(join(home, "behavior"), "");
  await core.refresh();
  assert.equal(report().samples.length, 1, "restarting the worker cannot revive the rejected observation");

  const registry = openRegistry(home);
  const duplicate = registry.register(linked, "Duplicate registration");
  await core.refresh();
  assert.equal(report().samples.length, 0);
  registry.remove(duplicate.id);
  await core.refresh();
  tick();
  await until(() => report().samples.length === 2);
  assert.equal(received(false).tasks?.length, 0);
  fail = true;
  tick();
  await until(() => sync.status().failed);
  assert.equal(report().sampleHealth, "failed");
  assert.equal(received().sharing?.sources[0]?.status, "T3 read failed");
  assert.equal(received().sharing?.activityCoverage, "partial");
  tick();
  assert.equal(report().samples.length, 0);
  assert.equal(project()?.tasks.some(task => task.source === "t3" && task.active), false);
  fail = false;
  await turn();
  tick();
  await until(() => report().samples.length === 2);
  consent(home, false);
  assert.equal(report().sampleHealth, "disabled");
  assert.equal(report().samples.length, 0);
  assert.equal(project()?.tasks.some(task => task.source === "t3" && task.active), false);
  assert.deepEqual(received().tasks?.map(task => [task.machine, task.source]), [["Desktop", null]]);

  checkout = openStore(join(home, "other")).register("Other").root;
  consent(home, true);
  sync.status();
  await until(() => report().samples.length === 1);
  assert.equal(report().sampleHealth, "ok");
  assert.equal(report().readHealth, "partial");
  assert.equal(sync.status().lastSuccess, Date.now(), "a successful CLI poll can have incomplete checkout coverage");
  assert.equal(project()?.tasks.filter(task => task.source === "t3" && task.active).length, 1);
  assert.deepEqual(received().tasks?.map(task => [task.machine, task.source]), [["Desktop", null], ["Desktop", "t3"]]);

  checkout = linked;
  tick();
  await until(() => report().samples.length === 2);
  const beforeEnd = Date.now();
  const askedBeforeEnd = readFileSync(join(home, "asked"), "utf8").split(id).length;
  rows = [thread, { ...healthy, status: "idle", activeRunId: null }];
  writeFileSync(join(home, "behavior"), id + " wait");
  tick();
  try {
    await until(() => readFileSync(join(home, "asked"), "utf8").split(id).length > askedBeforeEnd &&
      sync.status().lastSuccess === Date.now());
    assert.deepEqual(report().samples.map(sample => sample.observedAt), [beforeEnd]);
    assert.deepEqual(project()?.tasks.filter(task => task.active).map(task => task.source), ["t3"]);
  } finally {
    writeFileSync(join(home, "go"), "");
    writeFileSync(join(home, "behavior"), "");
    await core.refresh();
    rmSync(join(home, "go"));
  }

  const candidates = Array.from({ length: 5 }, (_, i): Sample => ({
    sessionKey: hash("fair-session-" + String(i)), attemptId: "t3-" + hash("fair-attempt-" + String(i)).slice(0, 24),
    checkout: hash(join(home, "checkout-" + String(i === 0 ? 32 : i + 40))), observedAt: Date.now(), state: "started",
  }));
  const request = { home, registration: { id, path: root, name: "Atlas" }, now: Date.now(), fresh: false, known: [], samples: candidates };
  store.publish(id, "started", { kind: "session", source: "codex-hook", worktreeKey: candidates[0]?.checkout });
  const firstBuild = readProject(request);
  const secondBuild = readProject({ ...request, sampleProofs: firstBuild.sampleProofs });
  const thirdBuild = readProject({ ...request, sampleProofs: secondBuild.sampleProofs });
  assert.equal(firstBuild.sampleIndexes?.length, 4);
  assert.ok(firstBuild.section.tasks?.some(task => task.source === "codex-hook"));
  for (const built of [secondBuild, thirdBuild]) {
    assert.deepEqual(built.sampleIndexes, [0, 1, 2, 3, 4]);
    assert.ok(built.liveTasks);
    assert.equal(built.liveTasks.filter(task => task.source === "t3" && task.active).length, 5);
    assert.equal(built.liveTasks.some(task => task.source === "codex-hook"), false);
  }
  // The CLI shows four runs per poll. Only the fifth keeps its original observation and proof.
  let current = candidates;
  let latest = thirdBuild;
  for (let retained = 0; retained < candidates.length; retained++) {
    const now = request.now + retained + 1;
    current = current.map((sample, index) => index === retained ? sample : { ...sample, observedAt: now });
    const sampleProofs = latest.sampleProofs?.filter(({ index }) => index === retained);
    latest = readProject({ ...request, now, samples: current, sampleProofs });
    assert.deepEqual(latest.sampleIndexes, [0, 1, 2, 3, 4], "four fresh observations and the retained observation are accepted together");
    const tasks = latest.liveTasks;
    assert.ok(tasks);
    const running = Object.fromEntries(tasks.map(({ id, source, active, reportedAt }) => [id, { source, active, reportedAt }]));
    const expected = Object.fromEntries(current.map(sample => ["t3-" + sample.sessionKey.slice(0, 16), {
      source: "t3", active: true, reportedAt: new Date(sample.observedAt).toISOString(),
    }]));
    assert.deepEqual(running, expected, "the hook stays suppressed and each task keeps its own observation time");
  }
  git(root, "worktree", "remove", join(home, "checkout-00"));
  const promoted = readProject({ ...request, fresh: true, sampleProofs: thirdBuild.sampleProofs });
  assert.equal(promoted.section.state === "available" && promoted.section.worktrees.some(tree => tree.label === "checkout-32"), true);
  assert.deepEqual(promoted.sampleIndexes, [0, 1, 2, 3, 4], "promotion into the display retains the current proof");
  assert.equal(promoted.liveTasks?.some(task => task.source === "codex-hook"), false);
  const moved = join(home, "checkout-32");
  git(root, "worktree", "remove", moved);
  git(root, "worktree", "add", "-q", "--detach", moved);
  const replaced = readProject({ ...request, fresh: true, sampleProofs: promoted.sampleProofs });
  assert.deepEqual(replaced.sampleIndexes, [1, 2, 3, 4], "a replacement in the display invalidates its old proof");
  const pointer = join(home, "checkout-41", ".git");
  renameSync(pointer, pointer + ".original");
  writeFileSync(pointer, readFileSync(join(home, "checkout-42", ".git")));
  const checkCopiedPointer = readProject({ ...request, samples: candidates.slice(1, 3) });
  assert.deepEqual(checkCopiedPointer.sampleIndexes, [1], "a sibling's .git pointer cannot verify the sampled checkout");
});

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
  const grant = "test-correlation-grant";
  const report = () => core.activityReport?.(id, grant, Buffer.alloc(32));
  const original = report()?.samples[0]?.observedAt;
  const askedBeforePoll = readFileSync(join(home, "asked"), "utf8").split(id).length;
  writeFileSync(join(home, "behavior"), id + " wait");
  t.mock.timers.tick(30_000);
  try {
    await until(() => readFileSync(join(home, "asked"), "utf8").split(id).length > askedBeforePoll &&
      core.sync?.status().lastSuccess === Date.now());
    assert.deepEqual(project()?.tasks.map(task => task.source), ["t3"]);
    assert.deepEqual(report()?.samples.map(sample => sample.observedAt), [original]);
  } finally {
    writeFileSync(join(home, "go"), "");
    writeFileSync(join(home, "behavior"), "");
    await core.refresh();
    rmSync(join(home, "go"));
  }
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

test("a run in the main folder of a moved project is the project's, and one in a worktree in the old folder is not", async t => {
  const home = join(parent, "moved");
  const store = openStore(home);
  const { id, root } = store.register("Atlas");
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: first });
  const inOld = { ...thread, threadId: "old-folder", latestRunId: "old-run", activeRunId: "old-run" };
  let rows = [thread];
  const listed: string[] = [];
  const cli: Cli = query => {
    if ("list" in query) {
      listed.push(query.list);
      return Promise.resolve(reply(rows));
    }
    return Promise.resolve(reply({ thread: query.show === inOld.threadId ? { ...inOld, worktreePath: root } : thread }));
  };
  // On Windows, a folder with a watched folder in it cannot be renamed.
  const core = openDataCore({ home, version: "4.0.0", build: "0123456789ab", workerFile: join(import.meta.dirname, "fake-worker.ts"), cli,
    watchFolders: () => ({ follow: () => undefined, close: () => undefined }) });
  t.after(() => core.close());
  const { sync } = core;
  assert.ok(sync);
  await core.refresh();
  consent(home, true);
  sync.status();
  const running = () => {
    const section = core.sections.get(`project:${id}`);
    return section && "tasks" in section.data ? (section.data.tasks ?? []).filter(task => task.active).map(task => task.title).sort() : [];
  };
  await until(() => running().length === 1);
  const [main] = running();
  assert.deepEqual(sync.activity(id, Date.now()).samples.map(sample => sample.checkout), [id]);

  const to = join(home, "renamed");
  renameSync(root, to);
  openRegistry(home).move(id, to, true);
  git(to, "worktree", "add", "-q", "-b", "left-behind", root);
  rows = [thread, inOld];
  const shown: number[] = [];
  core.sections.subscribe(section => { if (section.name === `project:${id}`) shown.push(running().length); });
  await core.refresh();
  assert.deepEqual(sync.activity(id, Date.now()).samples, [], "what was seen in the old folder is not carried over");
  assert.ok(shown.length > 0);
  assert.deepEqual(shown.filter(count => count > 0), [], "nor shown once more in the new one");
  t.mock.timers.tick(30_000);
  await until(() => running().length === 2);
  assert.equal(listed.at(-1), to);
  assert.deepEqual(running(), [main, "T3 · left-behind"].sort());
  const checkouts = new Map(sync.activity(id, Date.now()).samples.map(sample => [sample.sessionKey, sample.checkout]));
  assert.equal(checkouts.get(hash("t3:" + thread.threadId)), id);
  assert.notEqual(checkouts.get(hash("t3:" + inOld.threadId)), id, "the hash of the old folder is the project's ID");
  const report = core.activityReport?.(id, "test-correlation-grant", Buffer.alloc(32, 7));
  assert.equal(report?.samples.length, 2);
  assert.equal(report.readHealth, "ok");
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
  return new Map(roots.map(root => [hash(root), { root, common: hash(root) }]));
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
  duplicate.set("other", { common: hash(home), root: home });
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
      { worktreePath: join(home, "missing") }].map(change => reply({ thread: { ...thread, ...change } }))]) {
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
  show = reply({ thread: { ...thread, worktreePath: "//remote/share" } });
  await tick();
  assert.equal(sync.status().failed, true);
  assert.equal(samples.length, 0, "an invalid checkout withdraws earlier evidence for the run");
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
    await cli({ show: delegatedId, messages: 6 }, signal);
    const prefix = [join(install, "T3 Code (Beta).exe"), join(install, "resources/server.asar/apps/server/dist/bin.mjs"), "thread"];
    assert.deepEqual(commands, [[...prefix, "list", "--project", profile, "--json"], [...prefix, "show", "--messages", "0", "--json", delegatedId],
      [...prefix, "show", "--messages", "6", "--json", delegatedId]]);
    for (const show of unsafeIds) await assert.rejects(cli({ show }, signal));
    await assert.rejects(cli({ list: "//other/share" }, signal));
    write(home, { "userdata/server-runtime.json": JSON.stringify({ ...runtime, origin: "http://remote:1234" }) });
    await assert.rejects(cli({ list: profile }, signal), { reason: "closed" });
    write(home, { "userdata/server-runtime.json": JSON.stringify(runtime) });
    symlinkSync(install, join(profile, "alias"), "junction");
    await assert.rejects(cli({ list: join(profile, "alias") }, signal));
    let changing = false;
    const restarted = desktopCli(profile, () => {
      changing = true;
      write(home, { "userdata/server-runtime.json": JSON.stringify({ ...runtime, startedAt: "later" }) });
      return Promise.resolve({ ended: "exited", code: 0, output: "[]" });
    }, env);
    await assert.rejects(restarted({ list: profile }, signal), /Read failed/);
    assert.ok(changing, "a T3 server that changes during a read is refused");
    rmSync(join(install, "resources/server.asar"));
    await assert.rejects(cli({ list: profile }, signal), { reason: "unsupported" });
    rmSync(join(home, "userdata/server-runtime.json"));
    await assert.rejects(cli({ list: profile }, signal), { reason: "unsupported" }, "nobody is told to open an app that is not installed");
    assert.equal(commands.length, 3);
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

test("bounded polls distinguish deferred roots and candidates from a failed read", async t => {
  const home = temporaryFolder();
  consent(home, true);
  const rows = Array.from({ length: 5 }, (_, index) => ({ ...thread, threadId: `worker-${String(index)}` }));
  const roots = new Map(Array.from({ length: 5 }, (_, index) => {
    const id = `r${String(index)}`;
    return [id, { root: home, common: hash(id) }];
  }));
  const sync = new T3Sync({ home, now: () => first, changed: () => undefined, cli: query => {
    if ("list" in query) return Promise.resolve(reply(rows));
    if (query.show === "worker-2") return Promise.reject(new Error("Read failed"));
    return Promise.resolve(reply({ thread: rows.find(row => row.threadId === query.show) }));
  } });
  t.after(() => sync.close());
  sync.follow(roots);
  await until(() => sync.status().failed);
  assert.equal(sync.activity("r0", first).sampleHealth, "failed");
  assert.equal(sync.activity("r0", first).deferred, true);
  assert.equal(sync.activity("r0", first).samples.length, 3);
  assert.equal(sync.activity("r4", first).sampleHealth, "unread");
  assert.equal(sync.activity("r4", first).deferred, true);
});

test("selected roots retain their latest coverage while a read is held", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: first });
  const home = temporaryFolder();
  consent(home, true);
  const roots = new Map([home, temporaryFolder()].map((root, index) => [`r${String(index)}`, { root, common: hash(root) }]));
  const secondRead = Promise.withResolvers<boolean>();
  const thirdRead = Promise.withResolvers<boolean>();
  const heldRoots: string[] = [];
  let held: Promise<boolean> | undefined;
  const sync = new T3Sync({ home, now: Date.now, changed: () => undefined, cli: async query => {
    if ("list" in query) {
      if (held && heldRoots.length === 0) {
        heldRoots.push(query.list);
        await held;
      }
      return reply([thread]);
    }
    return reply({ thread });
  } });
  t.after(() => { secondRead.resolve(true); thirdRead.resolve(true); sync.close(); });
  sync.follow(roots);
  await until(() => sync.status().lastSuccess === first);
  held = secondRead.promise;
  t.mock.timers.tick(30_000);
  await until(() => heldRoots.length > 0);
  for (const id of roots.keys()) {
    const activity = sync.activity(id, Date.now());
    assert.equal(activity.sampleHealth, "ok");
    assert.equal(activity.deferred, false);
    assert.deepEqual(activity.samples.map(row => row.observedAt), [first]);
  }
  secondRead.resolve(true);
  await until(() => sync.status().lastSuccess === Date.now());
  for (const id of roots.keys()) assert.deepEqual(sync.activity(id, Date.now()).samples.map(row => row.observedAt), [Date.now()]);

  const lastConfirmed = Date.now();
  const timeout = new AbortController();
  t.mock.method(AbortSignal, "timeout", () => timeout.signal);
  held = thirdRead.promise;
  heldRoots.length = 0;
  t.mock.timers.tick(30_000);
  await until(() => heldRoots.length > 0);
  timeout.abort();
  thirdRead.resolve(true);
  await until(() => sync.status().failed);
  for (const [id, { root }] of roots) {
    const activity = sync.activity(id, Date.now());
    const attempted = root === heldRoots[0];
    assert.equal(activity.sampleHealth, attempted ? "failed" : "ok");
    assert.equal(activity.deferred, !attempted);
    assert.deepEqual(activity.samples.map(row => row.observedAt), [lastConfirmed]);
  }
});

test("only a confirmed monitor-only wait without an active run leaves the project poll healthy", async t => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  const home = temporaryFolder();
  consent(home, true);
  const listed = {
    ...thread, status: "waiting", activeRunId: undefined, pendingBackgroundTasks: [{ kind: "monitor" }],
  };
  const shown = { ...listed, activeRunId: null };
  const sibling = { ...thread, threadId: "sibling", latestRunId: "sibling-run", activeRunId: "sibling-run" };
  const mixedTasks = [{ kind: "monitor" }, { kind: "subagent" }];
  let list: unknown = listed;
  let detail: unknown = shown;
  let samples: Sample[] = [];
  const sync = new T3Sync({
    home, now: Date.now, changed: (_, next) => { samples = next; },
    cli: query => Promise.resolve(reply("list" in query ? [list, sibling]
      : { thread: query.show === sibling.threadId ? sibling : detail })),
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  await turn();

  assert.equal(sync.status().failed, false);
  assert.equal(sync.status().lastSuccess, first);
  assert.deepEqual(samples.map(sample => sample.sessionKey), [hash("t3:sibling")]);

  for (const [label, listRow, showRow] of [
    ["unrelated detail", listed, { ...shown, threadId: "other" }],
    ["different project", listed, { ...shown, projectId: "other" }],
    ["different environment", listed, { ...shown, environmentId: "other" }],
    ["different status", listed, { ...shown, status: "running" }],
    ["running without an active run", { ...listed, status: "running" }, { ...shown, status: "running" }],
    ["running with a conflicting active run", thread, { ...thread, activeRunId: "other" }],
    ["different latest run", listed, { ...shown, latestRunId: "other" }],
    ["missing latest run", { ...listed, latestRunId: null }, { ...shown, latestRunId: null }],
    ["list has an active run", { ...listed, activeRunId: thread.activeRunId }, shown],
    ["show omits the active run field", listed, listed],
    ["missing list tasks", { ...listed, pendingBackgroundTasks: undefined }, shown],
    ["empty show tasks", listed, { ...shown, pendingBackgroundTasks: [] }],
    ["mixed list tasks", { ...listed, pendingBackgroundTasks: mixedTasks }, shown],
    ["mixed show tasks", listed, { ...shown, pendingBackgroundTasks: mixedTasks }],
    ["blocked wait", listed, { ...shown, blockedOnThreadWait: true }],
  ] as const) {
    list = listRow;
    detail = showRow;
    t.mock.timers.tick(30_000);
    await turn();
    assert.equal(sync.status().failed, true, label);
  }
});

test("a confirmed wait on workers leaves the read healthy and its coverage incomplete", async t => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  const home = temporaryFolder();
  consent(home, true);
  // T3 clears the active run of a parent that waits on workers, and its list leaves those workers out.
  const listed = { ...thread, status: "waiting", activeRunId: undefined,
    pendingBackgroundTasks: [{ kind: "subagent", childThreadId: "unlisted" }, { kind: "monitor" }] };
  const blocked = { ...listed, pendingBackgroundTasks: [], blockedOnThreadWait: true };
  const sibling = { ...thread, threadId: "sibling", latestRunId: "sibling-run", activeRunId: "sibling-run" };
  let list: unknown = thread;
  let detail: unknown = thread;
  const sync = new T3Sync({
    home, now: Date.now, changed: () => undefined,
    cli: query => Promise.resolve(reply("list" in query ? [list, sibling]
      : { thread: query.show === sibling.threadId ? sibling : detail })),
  });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  await turn();
  const read = () => {
    const { sampleHealth, deferred, samples } = sync.activity(hash(home), Date.now());
    return { sampleHealth, deferred, keys: samples.map(sample => sample.sessionKey).sort() };
  };
  const both = [hash("t3:" + thread.threadId), hash("t3:sibling")].sort();
  assert.deepEqual(read(), { sampleHealth: "ok", deferred: false, keys: both });

  for (const wait of [listed, blocked]) {
    list = wait;
    detail = { ...wait, activeRunId: null };
    t.mock.timers.tick(30_000);
    await turn();
    assert.equal(sync.status().failed, false);
    assert.deepEqual(read(), { sampleHealth: "ok", deferred: true, keys: [hash("t3:sibling")] });
  }

  for (const change of [{ latestRunId: "other" }, { status: "running" }, { pendingBackgroundTasks: [], blockedOnThreadWait: false }]) {
    detail = { ...blocked, activeRunId: null, ...change };
    t.mock.timers.tick(30_000);
    await turn();
    assert.equal(sync.status().failed, true, JSON.stringify(change));
  }
  list = detail = thread;
  t.mock.timers.tick(30_000);
  await turn();
  assert.deepEqual(read(), { sampleHealth: "ok", deferred: false, keys: both });
});

/** Replies after a delay under mocked timers, and refuses when the reader's limit comes first. */
function slowCli(t: TestContext, plan: (query: Parameters<Cli>[0]) => { after: number; value: unknown }): Cli {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: first });
  t.mock.method(AbortSignal, "timeout", (delay: number) => {
    const deadline = new AbortController();
    setTimeout(() => { deadline.abort(); }, delay);
    return deadline.signal;
  });
  return (query, signal) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => { reject(new Error("Read failed.")); });
    const { after, value } = plan(query);
    setTimeout(() => { resolve(reply(value)); }, after);
  });
}

async function pass(t: TestContext, seconds: number): Promise<void> {
  for (let quarter = 0; quarter < seconds * 4; quarter++) {
    t.mock.timers.tick(250);
    await turn();
  }
}

test("a long thread list has more time than one thread's detail", async t => {
  const home = temporaryFolder();
  consent(home, true);
  const delays = { list: 8_000, show: 0 };
  const cli = slowCli(t, query => "list" in query ? { after: delays.list, value: [thread] } : { after: delays.show, value: { thread } });
  const sync = new T3Sync({ home, now: Date.now, changed: () => undefined, cli });
  t.after(() => { sync.close(); });
  sync.follow(targets(home));
  // Each check comes just before the next poll starts.
  await pass(t, 29);
  assert.equal(sync.status().failed, false, "a list that takes eight seconds");
  delays.list = 11_000;
  await pass(t, 30);
  assert.equal(sync.status().failed, true, "a list that takes eleven seconds");
  Object.assign(delays, { list: 0, show: 0 });
  await pass(t, 30);
  assert.equal(sync.status().failed, false);
  delays.show = 5_000;
  await pass(t, 30);
  assert.equal(sync.status().failed, true, "a detail that takes five seconds");
});

for (const { slow, quick, list, show } of [
  { slow: 1, quick: 1, list: 8_000, show: 3_500 },
  { slow: 1, quick: 5, list: 8_000, show: 3_500 },
  { slow: 1, quick: 5, list: 9_500, show: 3_750 },
  { slow: 2, quick: 1, list: 9_500, show: 3_750 },
  { slow: 4, quick: 2, list: 9_500, show: 3_750 },
]) {
  test(`${String(slow)} slow and ${String(quick)} quick projects keep getting read with ${String(list)} ms lists`, async t => {
    const home = temporaryFolder();
    consent(home, true);
    const slowRoots = Array.from({ length: slow }, () => temporaryFolder());
    const roots = [...slowRoots, ...Array.from({ length: quick }, () => temporaryFolder())];
    const rows = Array.from({ length: 4 }, (_, index) => ({ ...thread, threadId: `slow-${String(index)}` }));
    const cli = slowCli(t, query => {
      if ("list" in query) return slowRoots.includes(query.list) ? { after: list, value: rows } : { after: 3_000, value: [thread] };
      return query.show === thread.threadId ? { after: 0, value: { thread } }
        : { after: show, value: { thread: rows.find(row => row.threadId === query.show) } };
    });
    const sync = new T3Sync({ home, now: Date.now, changed: () => undefined, cli });
    t.after(() => { sync.close(); });
    sync.follow(targets(...slowRoots));
    await pass(t, 29);
    sync.follow(targets(...roots));
    await pass(t, 30 * 10);
    // Past the start, every project still gets healthy reads.
    const healthy = new Map(roots.map(root => [root, 0]));
    for (let poll = 0; poll < 20; poll++) {
      await pass(t, 30);
      for (const root of roots) if (sync.activity(hash(root), Date.now()).sampleHealth === "ok") healthy.set(root, (healthy.get(root) ?? 0) + 1);
    }
    assert.ok([...healthy.values()].every(count => count >= 3), JSON.stringify([...healthy.values()]));
  });
}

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
    if (index === 1) assert.equal(calls[calls.indexOf(roots[0] ?? "") + 1], "thread-1");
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
  sync.follow(new Map([[id, { root, common: hash(root) }]]));
  await until(() => seen.length > 0);
  assert.deepEqual(seen, ["ok"]);
  assert.deepEqual(sync.activity(id, first + 60_000), { sampleHealth: "unread", samples: [], deferred: false });
  consent(home, false);
  assert.deepEqual(sync.activity(id, first), { sampleHealth: "disabled", samples: [], deferred: false });
});
