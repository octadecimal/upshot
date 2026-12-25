import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { activityKey, HistorySamples, readLocalHistory } from "../../server/builder/index.ts";
import { checkoutName, type ObservedAttempt } from "../../server/library/index.ts";
import type { Sample } from "../../server/protocol/index.ts";
import { HISTORY_AGE } from "../../shared/timeline-history.ts";
import { newHome } from "./fixtures.ts";

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 21);
const key = Buffer.alloc(32, 43);
const hash = (n: number, digits = 64) => n.toString(16).padStart(digits, "0");
const project = hash(1);

function fixture() {
  const store = join(newHome(), "local");
  const directory = join(store, "observations", project);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const save = (assignments: ObservedAttempt[], reports: object[] = [], runId = randomUUID()) => {
    writeFileSync(join(directory, `${runId}.json`), JSON.stringify({ version: 1, projectId: project, runId, observedAt: now, assignments, reports }), { mode: 0o600 });
    return runId;
  };
  const read = (series?: HistorySamples, root: string | null = null) => readLocalHistory({ project, root, key, now, store, signal: new AbortController().signal,
    titles: { plans: [{ name: "survey.md", title: "Field survey" }], slices: [{ ref: "survey/Aa", title: "Set up markers" }] },
    ...(series && { samples: series.read(now) }) });
  return { directory, store, save, read };
}

function sample(n: number, at: number, change: Partial<Sample> = {}): Sample {
  return { checkout: project, sessionKey: hash(n), attemptId: `t3-${hash(n, 24)}`, observedAt: at, state: "started", ...change };
}

test("source history retains eligible retries and original clocks with only local plan titles", async () => {
  const f = fixture();
  const from = now - 71 * hour;
  const old = now - 73 * hour;
  const row: ObservedAttempt = { id: "local-account", attemptId: "retry-one", state: "completed", sliceRef: "survey/Aa",
    firstObservedAt: from, startedAt: from, endedAt: from + 30, observedAt: from + 30,
    title: "private assignment prompt", note: "private path C:/example", rationale: "private rationale", subscription: "private-account" };
  const retry = { ...row, attemptId: "retry-two", state: "started", observedAt: now - 5, firstObservedAt: now - 100, startedAt: now - 80 };
  delete retry.endedAt;
  const oldRecord = { ...row, id: "old", attemptId: "older", firstObservedAt: old, startedAt: old, endedAt: old + 30, observedAt: old + 30 };
  const run = f.save([row, retry, oldRecord], [{ sliceRef: "survey/Aa", at: from + 40, state: "ci" }]);
  const another = f.save([{ ...row, executionEnvironment: "desktop", attemptId: "parallel" }]);
  const result = await f.read();
  assert.equal(result.evidence.length, 4);
  assert.equal(result.rejected, 0);
  const recorded = result.evidence.find(one => one.attempt === activityKey(key, "assignment", run, row.id, row.attemptId));
  assert.ok(recorded);
  assert.deepEqual(recorded.events, [["start", from], ["end", from + 30, "completed"]]);
  assert.deepEqual(recorded.slice, ["Aa", "Set up markers"]);
  assert.deepEqual(recorded.plan, ["survey", "Field survey"]);
  assert.equal(recorded.execution, "unknown");
  assert.equal(result.evidence.find(one => one.run === activityKey(key, "coordinator-run", another))?.execution,
    activityKey(key, "environment", "desktop"));
  assert.doesNotMatch(JSON.stringify(result), /private|local-account|retry-one|parallel|older/);
});

test("samples preserve gaps, do not manufacture starts or ends, and disclose eviction", async () => {
  const series = new HistorySamples();
  const at = now - 40_000;
  const first = sample(1, at);
  series.observe([first], at, false);
  series.observe([sample(1, at + 5_000)], at + 5_000, false);
  series.observe([], at + 6_000, false);
  series.observe([sample(1, at + 10_000)], at + 10_000, false);
  series.observe([sample(1, at + 11_000)], at + 11_000, true);
  series.observe([sample(1, at + 12_000)], at + 12_000, false);
  assert.deepEqual(series.read(now).samples[0]?.spans, [
    ["sample", at, at + 5_000, "started"], ["sample", at + 10_000, at + 11_000, "started"],
    ["sample", at + 12_000, at + 12_000, "started"],
  ]);
  const f = fixture();
  for (let i = 2; i <= 1100; i++) series.observe([sample(i, at + 12_000 + i)], at + 12_000 + i, false);
  const catalog = await f.read(series);
  assert.equal(catalog.evidence.length, 1024);
  assert.equal(catalog.omittedGroups, 76);
  assert.equal(catalog.omittedEvents, 78);
  assert.equal(catalog.rejected, 0);
  assert.deepEqual((await f.read()).evidence, [], "a source restart cannot recreate sample-only work");
  assert.equal(series.read(now + HISTORY_AGE).omittedGroups, 0);
});

test("recent evidence gets read ahead of old runs and artifacts that exceed the read budget", async () => {
  const f = fixture();
  const old = now - 240 * hour;
  const row: ObservedAttempt = { id: "work", attemptId: "attempt", state: "started", firstObservedAt: old,
    startedAt: old, observedAt: old };
  for (let i = 0; i < 1030; i++) {
    const prefix = hash(i, 8);
    const name = `${prefix}-0000-4000-8000-000000000000`;
    const file = join(f.directory, `${name}.json`);
    writeFileSync(file, JSON.stringify({ version: 1, projectId: project, runId: name, observedAt: old,
      assignments: [row], ignored: " ".repeat(4300) }), { mode: 0o600 });
    utimesSync(file, old / 1000, old / 1000);
    writeFileSync(join(f.directory, `${name}.lock`), "");
  }
  const recent = "ffffffff-0000-4000-8000-000000000000";
  f.save([{ ...row, startedAt: now - 10, observedAt: now - 1, firstObservedAt: now - 20 }], [], recent);
  const result = await f.read();
  assert.deepEqual(result.evidence.map(one => one.attempt), [activityKey(key, "assignment", recent, row.id, row.attemptId)]);
  assert.ok(result.missing > 0);
  assert.equal(result.rejected, 0);
});

test("an exact T3 binding keeps coordinator identity and honors reset and execution boundaries", async () => {
  const f = fixture();
  const at = now - 10_000;
  const observed = sample(2, at, { executionEnvironment: "desktop", crossEnvironmentParent: true });
  const retry = sample(3, at + 3_000, { executionEnvironment: "desktop", crossEnvironmentParent: true });
  const early: ObservedAttempt = { id: "work", attemptId: "first", state: "started", sliceRef: "survey/Aa", t3AttemptId: observed.attemptId,
    firstObservedAt: at - 1, startedAt: at - 1, observedAt: at + 3_000, executionEnvironment: "desktop" };
  const run = f.save([early, { ...early, attemptId: "second", t3AttemptId: retry.attemptId, firstObservedAt: at + 2_000, startedAt: at + 2_000 },
    { ...early, attemptId: "other-machine", executionEnvironment: "laptop" }],
  [{ sliceRef: "survey/Aa", at: at + 2_000, state: "reset" }]);
  const series = new HistorySamples();
  series.observe([observed], at, false);
  series.observe([{ ...observed, observedAt: at + 2_500 }, retry], retry.observedAt, false);
  const result = await f.read(series);
  const find = (attempt: string) => result.evidence.find(row => row.attempt === activityKey(key, "assignment", run, "work", attempt));
  assert.deepEqual(find("first")?.events, [["start", at - 1], ["sample", at, at, "started"]]);
  assert.deepEqual(find("other-machine")?.events, [["start", at - 1]]);
  assert.equal(find("second")?.run, activityKey(key, "coordinator-run", run));
  assert.equal(result.evidence.filter(one => one.role === "coordinator").length, 1);
  assert.ok(result.missing > 0);
});

test("stored T3 evidence joins only exact eligible assignments without volatile samples", async () => {
  const f = fixture();
  const at = now - 1000;
  const given = sample(11, at);
  const owner: ObservedAttempt = { id: "work", attemptId: "recorded", state: "started", t3AttemptId: given.attemptId,
    sessionKey: given.sessionKey, firstObservedAt: at - 50, observedAt: at - 20, executionEnvironment: "desktop", sliceRef: "survey/Aa" };
  const t3: ObservedAttempt = { id: "t3-" + given.sessionKey.slice(0, 16), attemptId: given.attemptId, kind: "session", source: "t3",
    sessionKey: given.sessionKey, firstObservedAt: at - 45, startedAt: at - 30, observedAt: at, state: "started" };
  const ambiguous = sample(15, at);
  const keepSeparate = [
    { ...sample(12, at), owner: { sessionKey: hash(99) } },
    { ...sample(13, at), owner: { worktreeKey: hash(98) } },
    { ...sample(14, at), owner: { sliceRef: "survey/Bb" } },
    { ...ambiguous, owner: { executionEnvironment: "laptop" } },
  ];
  const run = f.save([owner, ...keepSeparate.map((item, i) => ({ ...owner, ...item.owner, sessionKey: item.owner.sessionKey ?? item.sessionKey,
    t3AttemptId: item.attemptId, attemptId: `independent-${String(i)}` }))],
  [{ sliceRef: "survey/Bb", state: "reset", at: at - 40 }]);
  f.save([{ ...owner, attemptId: "ambiguous", t3AttemptId: ambiguous.attemptId, sessionKey: ambiguous.sessionKey }]);
  f.save([t3, ...keepSeparate.map(item => ({ ...t3, id: `t3-${item.sessionKey.slice(-16)}`, attemptId: item.attemptId, sessionKey: item.sessionKey }))]);
  const result = await f.read();
  const joined = result.evidence.find(one => one.attempt === activityKey(key, "assignment", run, "work", "recorded"));
  assert.ok(joined);
  assert.deepEqual(joined.events, [["sample", at - 20, at - 20, "started"], ["start", at - 30], ["sample", at, at, "started"]]);
  assert.equal(joined.execution, activityKey(key, "environment", "desktop"));
  assert.equal(result.evidence.some(one => one.attempt === activityKey(key, "t3-attempt", given.attemptId)), false);
  for (const item of keepSeparate) assert.ok(result.evidence.some(one => one.attempt === activityKey(key, "t3-attempt", item.attemptId)));
});

test("an exact T3 attempt published before reconciliation joins with and without samples", async () => {
  const f = fixture();
  const at = now - 1_000;
  const exact = sample(21, at, { checkout: hash(91), executionEnvironment: "desktop" });
  const owner: ObservedAttempt = { id: "work", attemptId: "cli-binding", state: "started", t3AttemptId: exact.attemptId,
    firstObservedAt: at - 80, observedAt: at - 60, executionEnvironment: "desktop", sliceRef: "survey/Aa" };
  const run = f.save([owner]);
  f.save([{ id: "t3-session", attemptId: exact.attemptId, kind: "session", source: "t3", sessionKey: exact.sessionKey,
    worktreeKey: exact.checkout, firstObservedAt: at - 50, startedAt: at - 40, observedAt: at - 30, state: "started" }]);
  const attempt = activityKey(key, "assignment", run, owner.id, owner.attemptId);
  const cold = await f.read();
  assert.deepEqual(cold.evidence.map(row => row.attempt), [attempt]);
  assert.deepEqual(cold.evidence[0]?.events, [["sample", at - 60, at - 60, "started"], ["start", at - 40],
    ["sample", at - 30, at - 30, "started"]]);

  const series = new HistorySamples();
  series.observe([exact], at, false);
  const sampled = await f.read(series);
  assert.deepEqual(sampled.evidence.map(row => row.attempt), [attempt]);
  assert.deepEqual(sampled.evidence[0]?.events.at(-1), ["sample", at, at, "started"]);

  f.save([{ ...owner, sessionKey: exact.sessionKey }], [], run);
  assert.deepEqual((await f.read(series)).evidence, sampled.evidence, "a missing checkout hint is allowed on the linked checkout");

  f.save([{ ...owner, attemptId: "wrong-checkout", worktreeKey: hash(92) }], [], run);
  const mismatch = await f.read(series);
  assert.equal(mismatch.evidence.length, 2);
  assert.deepEqual(mismatch.evidence.find(row => row.role === "implementation")?.events, [["sample", at - 60, at - 60, "started"]]);
  assert.deepEqual(mismatch.evidence.find(row => row.role === "session")?.events.at(-1), ["sample", at, at, "started"]);

  const wrongMachine = new HistorySamples();
  wrongMachine.observe([{ ...exact, executionEnvironment: "laptop" }], at, false);
  f.save([owner], [], run);
  const environmentMismatch = await f.read(wrongMachine);
  assert.equal(environmentMismatch.evidence.length, 2);
  assert.deepEqual(environmentMismatch.evidence.find(row => row.attempt === attempt)?.events, [["sample", at - 60, at - 60, "started"]]);

  f.save([{ ...owner, attemptId: "second-owner", sessionKey: exact.sessionKey, worktreeKey: exact.checkout }]);
  assert.equal((await f.read()).evidence.length, 3, "an exact digest with two eligible owners is ambiguous");
});

test("a moved project's history joins the runs of its main folder, and not those of a worktree in the folder that it left", async () => {
  const f = fixture();
  const at = now - 1_000;
  const left = checkoutName({ id: project, path: "C:/new" }, project);
  assert.notEqual(left, project);
  const session = (given: Sample, more: Partial<ObservedAttempt> = {}): ObservedAttempt => ({ id: "t3-" + given.sessionKey.slice(-16), attemptId: given.attemptId,
    kind: "session", source: "t3", sessionKey: given.sessionKey, firstObservedAt: at - 45, startedAt: at - 30, observedAt: at - 20, state: "started", ...more });
  const owner = (given: Sample, more: Partial<ObservedAttempt> = {}): ObservedAttempt => ({ id: "work", attemptId: given.attemptId, state: "started",
    t3AttemptId: given.attemptId, sessionKey: given.sessionKey, firstObservedAt: at - 50, observedAt: at - 40, executionEnvironment: "desktop", ...more });
  const main = sample(31, at, { executionEnvironment: "desktop" });
  // The worktree there has a key equal to the project's ID, because that is the hash of the old folder.
  const linked = sample(32, at, { checkout: left, executionEnvironment: "desktop" });
  const run = f.save([owner(main), owner(linked, { worktreeKey: project })]);
  f.save([session(main), session(linked, { worktreeKey: project })]);
  const series = new HistorySamples();
  series.observe([main, linked], at, false);
  const { evidence } = await f.read(series, "C:/new");
  assert.deepEqual(evidence.map(row => row.attempt).sort(), [main, linked].map(one => activityKey(key, "assignment", run, "work", one.attemptId)).sort());
  for (const row of evidence) assert.deepEqual(row.events.at(-1), ["sample", at, at, "started"]);

  // A sample of the main folder is not one of that worktree.
  const wrong = new HistorySamples();
  wrong.observe([{ ...linked, checkout: project }], at, false);
  const apart = await f.read(wrong, "C:/new");
  assert.ok(apart.missing > 0);
  assert.equal(JSON.stringify(apart.evidence).includes(String(at) + "," + String(at)), false);
});

test("enabled hook turns deduplicate without joining retries, and an unsafe directory fails closed", async () => {
  const f = fixture();
  writeFileSync(join(f.store, "hooks.json"), JSON.stringify({ version: 1, codexActivity: true }), { mode: 0o600 });
  const turn: ObservedAttempt = { id: "hook", attemptId: "turn-1", kind: "session", source: "codex-hook", sessionKey: hash(54),
    state: "completed", firstObservedAt: now - 20, observedAt: now - 3, startedAt: now - 20, endedAt: now - 3 };
  const run = f.save([turn, { ...turn, attemptId: "turn-2", source: "claude-hook" }], [], "00000000-0000-4000-8000-000000000001");
  f.save([turn, { ...turn, attemptId: "turn-3" }], [], "00000000-0000-4000-8000-000000000002");
  const first = await f.read();
  assert.equal(first.evidence.length, 2);
  assert.ok(first.evidence.every(one => one.role === "session" && one.execution === "reporter"));
  assert.ok(first.evidence.some(one => one.attempt === activityKey(key, "assignment", run, turn.id, turn.attemptId)),
    "native Timeline history and live activity share the exact run/task/attempt key");
  renameSync(f.directory, `${f.directory}-old`);
  assert.deepEqual((await f.read()).evidence, []);
  writeFileSync(f.directory, "private path in an unusable source");
  await assert.rejects(f.read(), (error: unknown) => error instanceof Error && !error.message.includes(f.directory));
});
