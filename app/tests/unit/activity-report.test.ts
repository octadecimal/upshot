import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { activityKey, readActivityReport } from "../../server/builder/index.ts";
import { openRegistry, publishObservation, t3AttemptId } from "../../server/library/index.ts";
import type { Sample } from "../../server/protocol/index.ts";
import { activityReportSchema } from "../../shared/activity-report.ts";
import type { SliceReport } from "../../shared/project.ts";
import { repository, temporaryFolder } from "./git-fixture.ts";

const correlationKey = Buffer.from(Array.from({ length: 32 }, (_, i) => i));
const grantId = "test-grant-id-001";
const runId = "a0000000-0000-0000-0000-000000000001";
const otherRun = "b0000000-0000-0000-0000-000000000002";
const privateThread = "PRIVATE_THREAD_HANDLE";
const privateRun = "PRIVATE_RUN_HANDLE";
const digest = t3AttemptId(privateThread, privateRun);
const nextDigest = t3AttemptId(privateThread, "follow-up");
const environment = "private-worker-environment";
const sliceRef = "sync/1";
const minute = 60_000;
const now = 999 * minute;
const task = { id: "private-task", attemptId: "private-attempt", state: "started", t3AttemptId: digest };
const privateFields = {
  title: "PRIVATE_TITLE", note: "PRIVATE_NOTE", modelId: "private-model", rationale: "PRIVATE_RATIONALE",
  worktreeKey: "b".repeat(64), path: "PRIVATE_PATH", remote: "PRIVATE_REMOTE", credential: "PRIVATE_CREDENTIAL",
};

function pc(name: string) {
  const home = temporaryFolder();
  const registry = openRegistry(home);
  const { id } = registry.register(repository(home, name), name);
  const publish = (at: number, updates: unknown[], reports: SliceReport[] = [], owner = runId) =>
    publishObservation(registry, { version: 1, projectId: id, runId: owner, observedAt: at, assignments: updates, reports }, now);
  const read = (options: Partial<Parameters<typeof readActivityReport>[0]> = {}) => readActivityReport({
    store: registry.store, projectId: id, now, grantId, correlationKey, checkouts: [id], samples: [], sampleHealth: "ok", ...options,
  });
  const sample = (fields: Partial<Sample> = {}): Sample => ({
    checkout: id, sessionKey: "c".repeat(64), attemptId: digest, observedAt: now - 1, state: "started", ...fields,
  });
  return { id, registry, publish, read, sample };
}

test("incomplete checkout discovery keeps verified work but cannot establish complete activity", () => {
  const one = pc("Discovery");
  const sample = one.sample();
  const report = one.read({ samples: [sample], discoveryComplete: false });
  assert.equal(report.readHealth, "partial");
  assert.equal(report.sampleHealth, "ok");
  assert.equal(report.samples.length, 1);
  assert.equal(one.read({ discoveryComplete: false }).readHealth, "partial");
  assert.equal(one.read({ discoveryComplete: true }).readHealth, "ok");
  assert.equal(one.read({ discoveryComplete: false, sampleHealth: "disabled" }).readHealth, "ok");
  assert.equal(one.read({ discoveryComplete: false, sampleHealth: "failed" }).sampleHealth, "failed");
});

test("recorded letter refs preserve case through assignments and transitions", () => {
  const one = pc("LetterRefs");
  const refs = ["sync/A", "sync/Aa", "sync/2a", "sync/old.2-beta"];
  one.publish(now - 1, refs.map((sliceRef, index) => ({ id: `job-${String(index)}`, attemptId: `job-${String(index)}`, state: "started", sliceRef })),
    refs.map(sliceRef => ({ sliceRef, state: "ci", at: now - 1 })));
  const { assignments, transitions } = one.read();
  assert.deepEqual(assignments.flatMap(row => row.kind === "current" && row.reference.kind === "slice" ? [row.reference.key] : []).sort(), refs.toSorted());
  assert.deepEqual(transitions.map(row => row.sliceRef).sort(), refs.toSorted());
});

test("canonical HMAC values use byte-length fields and distinct domains", () => {
  assert.equal(activityKey(correlationKey, "assignment", "run", "tásk", "attempt"),
    "9f7c9fbfc63d7610523495d522622a197f857fbd0edc4f1b08946ff6adde5af2");
  assert.equal(activityKey(correlationKey, "assignment", "a", "bc", "d"),
    "6dc187bcb498a018f28ae731a5999a033d8f1118d98880a5298ba96241dc820a");
  assert.equal(activityKey(correlationKey, "assignment", "ab", "c", "d"),
    "25ddf5ce4e2ff748ae1de41186343ba4f2038777e91af05ed545d24c950caf94");
  assert.equal(activityKey(correlationKey, "t3-attempt", "t3-0102030405060708090a0b0c"),
    "abbb9c35dfbea0a6998fc2ed5b911b4b9fcbf7ea8e693aa24921e7ea96e9694f");
  assert.equal(activityKey(correlationKey, "environment", "worker-environment"),
    "e1791f0eeeccc4e31cb67a57de18920555b49971b820bca57013ba0f3cd9e7c9");
  assert.equal(activityKey(correlationKey, "coordinator-run", "run"),
    "026c796ad508500e738324df6348e47970f10a34dd41ff3c7e42c76ed9ce21ed");
});

test("only the exact worker run matches across PCs in the same receiver project", () => {
  const coordinator = pc("coordinator");
  const worker = pc("worker");
  const at = now - 5 * minute;
  coordinator.publish(at, [{ ...task, sliceRef, executionEnvironment: environment, ...privateFields }]);
  const output = coordinator.read();
  const { assignments } = output;
  assert.deepEqual(assignments, [{
    kind: "current", assignmentKey: activityKey(correlationKey, "assignment", runId, task.id, task.attemptId),
    runKey: activityKey(correlationKey, "coordinator-run", runId),
    reference: { kind: "slice", key: sliceRef }, state: "started", role: "implementation",
    execution: { source: "environment", key: activityKey(correlationKey, "environment", environment) },
    t3Key: activityKey(correlationKey, "t3-attempt", digest), observedAt: at, firstObservedAt: at,
  }]);
  const options = { samples: [
    worker.sample({ executionEnvironment: environment }),
    worker.sample({ attemptId: nextDigest, executionEnvironment: environment }),
  ] };
  const { samples } = worker.read(options);
  assert.equal(samples.length, 2);
  assert.equal(samples[0]?.t3Key, assignments[0]?.t3Key);
  assert.deepEqual(samples[0]?.execution, assignments[0]?.execution);
  assert.notEqual(samples[1]?.t3Key, assignments[0]?.t3Key);
  assert.deepEqual(Object.keys(output).sort(), ["assignments", "environments", "grantId", "readHealth", "sampleHealth", "samples", "transitions", "version"]);
  for (const privateText of [...Object.values(privateFields), task.id, task.attemptId, privateThread, privateRun, digest, environment, coordinator.id]) {
    assert.ok(!JSON.stringify(output).includes(privateText));
  }
  for (const otherKey of [Buffer.alloc(32, 3), Buffer.alloc(32, 4)]) {
    const [other] = worker.read({ ...options, correlationKey: otherKey }).samples;
    assert.notEqual(other?.t3Key, samples[0]?.t3Key);
    assert.notDeepEqual(other?.execution, samples[0]?.execution);
  }
});

test("a fresh verification of the pre-reset attempt cannot recover its old binding", () => {
  const { publish, read, sample } = pc("reset-retry");
  publish(now - 5 * minute, [{ ...task, sliceRef }]);
  publish(now - 4 * minute, [], [{ sliceRef, state: "reset", at: now - 4 * minute }]);
  publish(now - 3 * minute, [{ id: task.id, attemptId: task.attemptId, state: "started" }]);
  const report = read({ samples: [sample()] });
  assert.equal(report.assignments[0]?.kind, "binding");
  assert.equal(report.samples.length, 1);
  publish(now - 2 * minute, [{ ...task, attemptId: "second", t3AttemptId: nextDigest, sliceRef }]);
  const retried = read({ samples: [sample(), sample({ attemptId: nextDigest })] });
  assert.equal(retried.assignments.length, 2);
  assert.equal(retried.assignments.find(row => row.kind === "current")?.t3Key, activityKey(correlationKey, "t3-attempt", nextDigest));
  assert.equal(retried.samples.length, 1);
  assert.equal(retried.samples[0]?.t3Key, activityKey(correlationKey, "t3-attempt", digest));
});

test("failed sampling is distinct from disabled sampling and a successful empty poll", () => {
  const { read, sample } = pc("read-health");
  assert.equal(read().sampleHealth, "ok");
  const failed = read({ sampleHealth: "failed", samples: [sample()] });
  assert.equal(failed.readHealth, "ok");
  assert.equal(failed.sampleHealth, "failed");
  assert.equal(failed.samples.length, 1);
  const disabled = read({ sampleHealth: "disabled", samples: [sample()] });
  assert.equal(disabled.sampleHealth, "disabled");
  assert.deepEqual(disabled.samples, []);
  const unread = read({ sampleHealth: "unread", samples: [sample()] });
  assert.equal(unread.sampleHealth, "unread");
  assert.deepEqual(unread.samples, []);
  assert.ok(!activityReportSchema.safeParse({ ...disabled, samples: failed.samples }).success);
});

test("legacy exact evidence binds a unique local run without making stale work current", () => {
  const { publish, read, sample } = pc("legacy");
  const observedAt = now - 4 * minute;
  const options = { samples: [sample(), sample({ attemptId: nextDigest })] };
  publish(observedAt, [{ ...task, sliceRef }, {
    id: "same-branch", attemptId: "unbound", state: "started", title: sliceRef, worktreeKey: "b".repeat(64),
  }]);
  const report = read(options);
  assert.equal(report.samples.length, 1);
  assert.equal(report.samples[0]?.t3Key, activityKey(correlationKey, "t3-attempt", nextDigest));
  assert.deepEqual(report.assignments[0]?.execution, { source: "reporter" });
  assert.equal(report.assignments[0].observedAt, observedAt);
  assert.deepEqual(report.assignments[1]?.kind === "current" && report.assignments[1].reference, { kind: "project" });
  assert.deepEqual(read().assignments[0]?.execution, { source: "unknown" });
  publish(observedAt, [{ ...task, sliceRef }], [], otherRun);
  const ambiguous = read(options);
  assert.equal(ambiguous.samples.length, 2);
  assert.equal(new Set(ambiguous.assignments.map(row => row.assignmentKey)).size, 3);
  assert.deepEqual(ambiguous.assignments[0]?.execution, { source: "unknown" });
});

test("an expired start sends context for one hour until its own reset or terminal evidence", () => {
  const { publish, read, sample } = pc("expiry");
  const at = now - 60 * minute;
  const otherRef = "sync/2";
  publish(at, [{ ...task, sliceRef }, { ...task, attemptId: "two", sliceRef: otherRef, t3AttemptId: nextDigest }]);
  publish(now - 4 * minute, [], [{ sliceRef, state: "reset", at: now - 4 * minute }], otherRun);
  const expired = read();
  assert.deepEqual(expired.assignments[0], {
    kind: "binding", role: "implementation", reference: { kind: "slice", key: sliceRef }, observedAt: at, firstObservedAt: at,
    assignmentKey: activityKey(correlationKey, "assignment", runId, task.id, task.attemptId),
    runKey: activityKey(correlationKey, "coordinator-run", runId),
    t3Key: activityKey(correlationKey, "t3-attempt", digest), execution: { source: "unknown" },
  });
  assert.equal(read({ now: now + 60 * minute }).assignments.length, 0);
  const [one] = read({ samples: [sample()] }).samples;
  assert.ok(one);
  assert.equal(one.t3Key, expired.assignments[0].t3Key);
  assert.equal(one.observedAt, now - 1);
  publish(now - 3 * minute, [], [{ sliceRef, state: "reset", at: now - 3 * minute }]);
  publish(now - 2 * minute, [], [{ sliceRef, state: "queued", at: now - 2 * minute }]);
  let report = read();
  assert.equal(report.assignments.length, 2);
  assert.ok(report.assignments.some(row => row.kind === "binding" && row.t3Key === activityKey(correlationKey, "t3-attempt", nextDigest)));
  assert.deepEqual(report.transitions[0], {
    runKey: activityKey(correlationKey, "coordinator-run", runId), sliceRef,
    state: "queued", at: now - 2 * minute, lastResetAt: now - 3 * minute,
  });
  publish(now - minute, [{ id: task.id, attemptId: "two", state: "completed" }]);
  report = read({ samples: [sample({ attemptId: nextDigest })] });
  assert.equal(report.samples.length, 0);
  assert.ok(report.assignments.some(row => row.kind === "suppression" && row.t3Key === activityKey(correlationKey, "t3-attempt", nextDigest)));
});

test("strict wire parsing and local read health reject malformed evidence without leaking it", () => {
  const { registry, id, publish, read, sample } = pc("partial");
  publish(now - minute, [
    { ...task, sliceRef },
    { id: "session", attemptId: "persisted", kind: "session", source: "t3", state: "started" },
  ]);
  writeFileSync(join(registry.store, "observations", id, otherRun + ".json"), '{"message":"PRIVATE_CORRUPT"}', { mode: 0o600 });
  const report = read({
    samples: [sample({ observedAt: now + 1 }), sample({ checkout: "f".repeat(64) }), sample({ observedAt: now - minute })],
  });
  assert.equal(report.readHealth, "partial");
  assert.equal(report.assignments.length, 1);
  assert.equal(report.samples.length, 0);
  assert.ok(!JSON.stringify(report).includes("PRIVATE_CORRUPT"));
  assert.ok(activityReportSchema.safeParse(report).success);
  assert.ok(!activityReportSchema.safeParse({ ...report, quota: [] }).success);
  assert.ok(!activityReportSchema.safeParse({ ...report, version: 4 }).success);
  const [row] = report.assignments;
  assert.ok(!activityReportSchema.safeParse({ ...report, assignments: [{ ...row, title: "private" }] }).success);
  assert.ok(!activityReportSchema.safeParse({ ...report, assignments: [{ ...row, execution: { source: "reporter", path: "private" } }] }).success);
  assert.throws(() => read({ correlationKey: Buffer.alloc(31) }), /correlation key/);
});
