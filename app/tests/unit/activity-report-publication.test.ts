import assert from "node:assert/strict";
import { test } from "node:test";

import { openRegistry, publishObservation, readObservations } from "../../server/library/index.ts";
import { readActivityReport } from "../../server/builder/activity-report.ts";
import { boundActivityMessage } from "../../server/machines/activity-publication.ts";
import { repository, temporaryFolder } from "./git-fixture.ts";

test("native proof expires and only a fresh started observation can renew it", () => {
  const registry = openRegistry(temporaryFolder());
  const projectId = registry.register(repository(temporaryFolder()), "Atlas").id;
  const runId = "b0000000-0000-0000-0000-000000000003";
  const publish = (observedAt: number, assignment: object) => publishObservation(registry, {
    version: 1, projectId, runId, observedAt, assignments: [{ id: "worker", attemptId: "attempt", ...assignment }],
  }, 80_000);
  const read = (now: number) => readActivityReport({ now, projectId, store: registry.store, grantId: "synthetic-native-grant",
    correlationKey: Buffer.alloc(32), samples: [], checkouts: [], sampleHealth: "disabled" });
  publish(10_000, { state: "pending" });
  assert.equal(read(10_000).children, undefined);
  assert.throws(() => publish(10_000, { state: "pending", verifiedChild: "a".repeat(64) }), /confirmed running child/);
  publish(10_001, { state: "started", verifiedChild: "a".repeat(64) });
  const observed = read(70_000);
  assert.equal(observed.children?.proofs.length, 1);
  assert.equal(read(70_001).children, undefined);
  assert.doesNotMatch(JSON.stringify(observed), /a{64}|"(worker|attempt)"/);
  publish(11_000, { state: "started" });
  publish(10_001, { state: "started", verifiedChild: "a".repeat(64) });
  assert.equal(read(12_000).children, undefined);
  publish(12_000, { state: "started", verifiedChild: "a".repeat(64) });
  publish(13_000, { state: "completed" });
  assert.equal(read(13_000).children, undefined);
});

test("older peers keep identical live activity bytes and child overflow cannot displace them", () => {
  const proofs = Array.from({ length: 128 }, (_, n) => ({
    key: n.toString(16).padStart(64, "0"), t3: true as const, environment: "f".repeat(64), observedAt: 5,
  }));
  const samples = Array.from({ length: 128 }, (_, n) => ({
    t3Key: n.toString(16).padStart(64, "0"), state: "started" as const, execution: { source: "reporter" as const }, observedAt: 5,
  }));
  const report = { version: 2 as const, grantId: "synthetic-child-grant",
    readHealth: "ok" as const, sampleHealth: "ok" as const, assignments: [], transitions: [], environments: [], samples };
  const base = { action: "report" as const, project: { id: "0".repeat(64), fingerprint: "0".repeat(64), generation: "00000000-0000-4000-8000-000000000001" },
    receiver: { id: "1".repeat(64), fingerprint: "0".repeat(64), generation: "00000000-0000-4000-8000-000000000002" },
    approval: "00000000-0000-4000-8000-000000000003", sentAt: 5 };
  const snapshot = { ...report, version: 3 as const, children: { coverage: "complete" as const, proofs } };
  for (const version of [1, 2]) assert.equal(
    JSON.stringify(boundActivityMessage({ ...base, version, snapshot })),
    JSON.stringify(boundActivityMessage({ ...base, version, snapshot: report })),
  );
  const result = boundActivityMessage({ ...base, version: 3, snapshot });
  assert.deepEqual(result.snapshot.samples, samples);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 35_000);
  assert.equal(result.snapshot.children?.coverage, "partial");
  assert.ok(result.snapshot.children.proofs.length < proofs.length);
});

test("a coordinator can publish exact execution and plan identity with a retry-safe attempt", () => {
  const registry = openRegistry(temporaryFolder());
  const projectId = registry.register(repository(temporaryFolder()), "Sync").id;
  const runId = "b0000000-0000-0000-0000-000000000001";
  const publish = (observedAt: number, fields: object) => publishObservation(registry, {
    version: 1, projectId, runId, observedAt,
    assignments: [{ id: "planning", attemptId: "first", kind: "plan", state: "started", ...fields }],
  }, 100);
  const executionEnvironment = "worker-environment";
  const t3AttemptId = "t3-0102030405060708090a0b0c";
  publish(40, { executionEnvironment, t3AttemptId, planKey: "sync" });
  publish(50, {});
  publish(40, { executionEnvironment, t3AttemptId, planKey: "sync" });
  const first = readObservations(registry.store, [{ id: projectId }], 100).projects[0]?.assignments[0];
  assert.deepEqual(
    [first?.executionEnvironment, first?.t3AttemptId, first?.planKey, first?.observedAt],
    [executionEnvironment, t3AttemptId, "sync", 50],
  );
  assert.throws(() => publish(60, { executionEnvironment: "another-worker" }), /attempt/);
  assert.throws(() => publish(60, { t3AttemptId: "t3-ff02030405060708090a0b0c" }), /attempt/);
  assert.throws(() => publish(60, { planKey: "elsewhere" }), /attempt/);
  assert.throws(() => publish(60, { sliceRef: "sync/1" }), /plan|attempt/i);
  assert.throws(() => publish(60, { executionEnvironment: "C:\\private\\host" }), /executionEnvironment/);
  assert.throws(() => publish(60, { attemptId: "second", t3AttemptId }), /another attempt/);
  publish(60, { attemptId: "second", t3AttemptId: "t3-ff02030405060708090a0b0c", planKey: "sync" });
});

test("a publication cannot exchange session, implementation and review identities", () => {
  const registry = openRegistry(temporaryFolder());
  const projectId = registry.register(repository(temporaryFolder()), "Sync").id;
  const runId = "b0000000-0000-0000-0000-000000000002";
  const publish = (observedAt: number, assignments: object[]) => publishObservation(registry, {
    version: 1, projectId, runId, observedAt, assignments,
  }, 100);
  const session = { id: "session", attemptId: "session", kind: "session", source: "t3", state: "started" };
  const review = { id: "review", attemptId: "review", kind: "review", state: "started", sliceRef: "sync/1" };
  const worker = { id: "worker", attemptId: "worker", state: "started", sliceRef: "sync/1" };
  publish(40, [session, review, worker]);
  assert.throws(() => publish(45, [{ id: session.id, attemptId: session.attemptId, state: "started",
    executionEnvironment: "worker", t3AttemptId: "t3-0102030405060708090a0b0c" }]), /attempt/i);
  assert.throws(() => publish(46, [{ ...worker, kind: "session", source: "t3" }]), /attempt/i);
  assert.throws(() => publish(47, [{ ...worker, kind: "review" }]), /attempt/i);
  assert.throws(() => publish(48, [{ ...review, kind: "plan" }]), /attempt/i);
  publish(50, [{ id: review.id, attemptId: review.attemptId, state: "started" }, worker]);
  const data = readObservations(registry.store, [{ id: projectId }], 100).projects[0];
  assert.equal(data?.assignmentsReadFailed, false);
  assert.deepEqual(data.assignments.map(row => [row.attemptId, row.kind, row.observedAt]), [
    ["session", "session", 40], ["review", "review", 50], ["worker", undefined, 50],
  ]);
});
