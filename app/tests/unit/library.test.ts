import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { z } from "zod";

import { buildDashboardInsights, buildDashboardSnapshot, openRegistry, publishObservation, readObservations, runDashboard } from "../../server/library/index.ts";
import { readProject } from "../../server/builder/index.ts";
import { repository } from "./git-fixture.ts";

const home = realpathSync.native(mkdtempSync(join(tmpdir(), "upshot-library-")));
after(() => { rmSync(home, { recursive: true, force: true }); });
const root = join(home, "atlas");
mkdirSync(root);
execFileSync("git", ["init", "-q", root]);
const registry = openRegistry(home);
const project = registry.register(root, "Atlas");
const oldHome = process.env["HOME"];
const oldProfile = process.env["USERPROFILE"];
process.env["HOME"] = home;
process.env["USERPROFILE"] = home;
after(() => {
  if (oldHome === undefined) delete process.env["HOME"];
  else process.env["HOME"] = oldHome;
  if (oldProfile === undefined) delete process.env["USERPROFILE"];
  else process.env["USERPROFILE"] = oldProfile;
});

function publish(run: string, ...options: string[]) {
  return runDashboard([
    "publish", "--project", project.id, "--run", run, "--id", "backfill", "--attempt", "a1", "--state", "started", ...options,
  ]);
}

test("publish binds a shared pull to a verified registered origin, separately from wait reports", async () => {
  const path = repository(home, "ci-project");
  execFileSync("git", ["-C", path, "remote", "add", "origin", "git@github.com:team/maps.git"]);
  const id = registry.register(path, "Maps").id;
  const run = randomUUID();
  const publishPull = (pull: string) => runDashboard(["publish", "--project", id, "--run", run,
    "--slice", "atlas/Aa,atlas/5", "--pull-request", pull]);
  assert.equal((await publishPull("other/maps#12")).code, 2);
  assert.equal((await publishPull("team/maps#12")).code, 0);
  assert.deepEqual(registry.currentPulls(id, Date.now()).map(row => row.refs), [["atlas/Aa", "atlas/5"]]);
  execFileSync("git", ["-C", path, "remote", "set-url", "origin", "git@github.com:other/maps.git"]);
  assert.deepEqual(registry.currentPulls(id, Date.now()), []);
  assert.equal(readObservations(registry.store, [{ id }], Date.now()).projects[0]?.assignments.length ?? 0, 0);
});

function stored(run: string): unknown {
  const file: unknown = JSON.parse(readFileSync(join(home, ".upshot-dashboard", "observations", project.id, `${run}.json`), "utf8"));
  return z.object({ assignments: z.tuple([z.unknown()]) }).parse(file).assignments[0];
}

function tasks(options?: { taskDetails: boolean }): unknown {
  const now = Date.now();
  const snapshot: unknown = buildDashboardSnapshot([project], readObservations(registry.store, [project], now), project.id, now, options);
  return z.object({ projects: z.tuple([z.object({ tasks: z.array(z.unknown()) })]) }).parse(snapshot).projects[0].tasks;
}

test("publish keeps a note with the time of its report, and a later report without one leaves both", async () => {
  const run = randomUUID();
  const at = Date.now() - 60_000;
  assert.equal((await publish(run, "--note", "Backfilled 3 of 8 shards", "--observed-at", String(at))).code, 0);
  assert.equal((await publish(run)).code, 0);
  const record = z.object({ note: z.string(), noteAt: z.number(), observedAt: z.number() }).parse(stored(run));
  assert.equal(record.note, "Backfilled 3 of 8 shards");
  assert.equal(record.noteAt, at);
  assert.ok(record.observedAt > at);
  assert.equal((await publish(run, "--note", "Backfilled 4 of 8 shards")).code, 0);
  assert.equal(z.object({ note: z.string() }).parse(stored(run)).note, "Backfilled 4 of 8 shards");
});

test("publish accepts dispatch evidence and validates the exact flags before writing", async () => {
  const run = randomUUID();
  const dispatch = registry.register(repository(home, "dispatch"), "Dispatch");
  const send = (...flags: string[]) => runDashboard([
    "publish", "--project", dispatch.id, "--run", run, "--id", "planner", "--attempt", "first", "--state", "started", ...flags,
  ]);
  const digest = "t3-" + "a".repeat(24);
  assert.equal((await send("--kind", "plan", "--plan", "sync",
    "--execution-environment", "worker-environment", "--t3-attempt", digest)).code, 0);
  const fields = z.object({ planKey: z.string(), executionEnvironment: z.string(), t3AttemptId: z.string() });
  const stored = readObservations(registry.store, [dispatch], Date.now()).projects[0]?.assignments[0];
  assert.deepEqual(fields.parse(stored), { planKey: "sync", executionEnvironment: "worker-environment", t3AttemptId: digest });
  for (const flag of ["--plan", "--execution-environment", "--t3-attempt"]) {
    const result = await send(flag, "C:/private");
    assert.equal(result.code, 2);
    assert.ok(result.stderr.startsWith(`Invalid ${flag}`));
  }
});

for (const [label, note] of [["121 characters", "x".repeat(121)], ["a control character", "one\ttwo"], ["nothing", " "]] as const) {
  test(`publish refuses a note of ${label}`, async () => {
    const result = await publish(randomUUID(), "--note", note);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /^Invalid --note/);
  });
}

test("a snapshot identifies its tasks and their notes only when asked", () => {
  const details = { id: z.literal("backfill"), attemptId: z.literal("a1"), note: z.string(), noteAt: z.iso.datetime() };
  const [plain] = z.array(z.record(z.string(), z.unknown())).parse(tasks());
  assert.ok(plain !== undefined);
  for (const name of Object.keys(details)) assert.equal(name in plain, false, name);
  z.tuple([z.object(details)]).parse(tasks({ taskDetails: true }));
});

test("a snapshot takes its build details from the caller", () => {
  const snapshot = buildDashboardSnapshot([], null, undefined, 1, { buildInfo: { upshotVersion: "4.0.0", buildHash: "0123456789abcdef" } });
  assert.equal(snapshot.upshotVersion, "4.0.0");
  assert.equal(snapshot.buildHash, "0123456789abcdef");
});

test("the builder distinguishes absent, rejected and stale task reports", () => {
  const root = join(home, "freshness");
  execFileSync("git", ["init", "-q", root]);
  const registration = registry.register(root, "Freshness");
  const folder = join(registry.store, "observations", registration.id);
  const now = Date.now();
  const report = (observedAt: number) => publishObservation(registry, {
    version: 1, projectId: registration.id, runId: randomUUID(), observedAt,
    assignments: [{ id: "backfill", attemptId: "a1", state: "started" }],
  }, now);
  const read = () => {
    const { section } = readProject({ home, registration, now, fresh: true, known: [] });
    assert.equal(section.state, "available");
    return section;
  };
  const expectSources = (assignments: string, failed: boolean, time: string | null, verified = 0) => {
    const { sources, activeCount } = read();
    assert.equal(sources.assignments, assignments);
    assert.equal(sources.assignmentsReadFailed, failed);
    assert.equal(sources.assignmentsObservedAt, time);
    assert.deepEqual(activeCount, { coverage: "incomplete", verified });
  };
  expectSources("unavailable", false, null);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  expectSources("unavailable", false, null);
  rmSync(folder, { recursive: true });
  writeFileSync(folder, "not a directory", { mode: 0o600 });
  expectSources("unavailable", true, null);
  rmSync(folder);
  mkdirSync(folder, { mode: 0o700 });
  const reclaimed = join(folder, `${randomUUID()}.lock.${randomUUID()}.stale`);
  writeFileSync(reclaimed, "reclaimed lock", { mode: 0o600 });
  expectSources("unavailable", false, null);
  const invalid = join(folder, `${randomUUID()}.json`);
  writeFileSync(invalid, "private malformed data", { mode: 0o600 });
  expectSources("unavailable", true, null);
  const at = now - 3_600_000;
  report(at);
  expectSources("stale", true, new Date(at).toISOString());
  report(now);
  expectSources("partial", true, new Date(now).toISOString(), 1);
  assert.doesNotMatch(JSON.stringify(read()), /private malformed data|\.json/);
  rmSync(invalid);
  expectSources("partial", false, new Date(now).toISOString(), 1);
});

test("insights take their learning store from the caller", async () => {
  const opened: string[] = [];
  const openLearningStore = (folder: string) => {
    opened.push(folder);
    return { inspect: () => ({ enabled: true, chosen: true, outcomes: [] }) };
  };
  const { learning } = await buildDashboardInsights([], home, 1, { openLearningStore });
  assert.deepEqual([opened, learning.enabled, learning.error], [[home], true, null]);
});

test("capacity rejects inherited action names with the command diagnostic", async () => {
  for (const action of ["constructor", "toString", "__proto__"]) {
    const result = await runDashboard(["capacity", action]);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /^Invalid dashboard capacity command\./);
  }
});

test("snapshot carries unquantified holds and later rejections into quota decisions", () => {
  const now = Date.parse("2026-12-19T12:00:00Z");
  const poolId = "claude-subscription:team";
  const limit = { poolId, window: "five_hour" };
  const telemetry = { ...limit, source: "telemetry", observedAt: now - 5000, remaining: 80, unit: "%" };
  const hold = { ...limit, id: "active", expiresAt: now + 60_000 };
  const capacity = { pools: [{ id: poolId, windows: [limit.window] }], observations: [telemetry] };
  const overlay = { version: 1, workspacePoolIds: [poolId], projects: [] };
  for (const reservation of [hold, { ...hold, amount: "bad", unit: "%" }]) {
    const [storedPool] = buildDashboardSnapshot([], {
      ...overlay, capacity: { ...capacity, reservations: [reservation] },
    }, undefined, now).pools;
    assert.deepEqual([storedPool?.remaining, storedPool?.reserved, storedPool?.available], [80, null, null]);

    const [projectPool] = buildDashboardSnapshot([project], {
      ...overlay, capacity, projects: [{ id: project.id, observedAt: now, assignments: [
        { id: "task", state: "started", reservations: [reservation] },
      ] }],
    }, undefined, now).pools;
    assert.deepEqual([projectPool?.remaining, projectPool?.reserved, projectPool?.available], [80, null, null]);
  }
  const [rejected] = buildDashboardSnapshot([], {
    ...overlay, capacity: { ...capacity, observations: [
      telemetry, { ...limit, source: "rejection", observedAt: now - 1000, remaining: null, unit: null },
    ] },
  }, undefined, now).pools;
  assert.deepEqual([rejected?.remaining, rejected?.available], [0, 0]);
});

test("Build reports preserve letter slice IDs and survive normal assignment updates", async () => {
  const run = randomUUID();
  const args = ["publish", "--project", project.id, "--run", run, "--slice", "sync/Aa", "--report"];
  const at = Date.now() - 7_200_000;
  assert.equal((await runDashboard([...args, "queued", "--observed-at", String(at)])).code, 0);
  assert.equal((await publish(run, "--slice", "sync/Aa")).code, 0);
  assert.equal(z.object({ sliceRef: z.string() }).parse(stored(run)).sliceRef, "sync/Aa");
  for (const bad of [["other"], ["ci", "--id", "worker"], ["ci", "--observed-at", "-2"]]) {
    assert.equal((await runDashboard([...args, ...bad])).code, 2);
  }
  const data = readObservations(registry.store, [project], Date.now());
  assert.deepEqual(data.projects[0]?.reports, [{ sliceRef: "sync/Aa", at, state: "queued" }]);
});
