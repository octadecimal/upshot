import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { activityKey, HistorySamples, readLocalHistory } from "../../server/builder/index.ts";
import type { ObservedAttempt } from "../../server/library/index.ts";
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
  const read = (series?: HistorySamples) => readLocalHistory({ project, key, now, store, signal: new AbortController().signal,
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

test("enabled hook turns deduplicate without joining retries, and an unsafe directory fails closed", async () => {
  const f = fixture();
  writeFileSync(join(f.store, "hooks.json"), JSON.stringify({ version: 1, codexActivity: true }), { mode: 0o600 });
  const turn: ObservedAttempt = { id: "hook", attemptId: "turn-1", kind: "session", source: "codex-hook", sessionKey: hash(54),
    state: "completed", firstObservedAt: now - 20, observedAt: now - 3, startedAt: now - 20, endedAt: now - 3 };
  f.save([turn, { ...turn, attemptId: "turn-2", source: "claude-hook" }]);
  f.save([turn, { ...turn, attemptId: "turn-3" }]);
  const first = await f.read();
  assert.equal(first.evidence.length, 2);
  assert.ok(first.evidence.every(one => one.role === "session" && one.execution === "reporter"));
  renameSync(f.directory, `${f.directory}-old`);
  assert.deepEqual((await f.read()).evidence, []);
  writeFileSync(f.directory, "private path in an unusable source");
  await assert.rejects(f.read(), (error: unknown) => error instanceof Error && !error.message.includes(f.directory));
});
