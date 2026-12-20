import assert from "node:assert/strict";
import { test } from "node:test";

import { openRegistry, publishObservation, readObservations } from "../../server/library/index.ts";
import { repository, temporaryFolder } from "./git-fixture.ts";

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
