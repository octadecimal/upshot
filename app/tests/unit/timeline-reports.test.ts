import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { runningWork } from "../../client/running/tasks.ts";
import { readProject } from "../../server/builder/index.ts";
import { buildDashboardSnapshot, openRegistry, publishObservation, reconcileT3Observations } from "../../server/library/index.ts";
import { overviewOf, type SliceReport } from "../../shared/project.ts";
import { currentStage, isAtWork, phaseDuration, runningNow, timelineOf } from "../../shared/timeline/index.ts";
import { commit, plan, repository, temporaryFolder } from "./git-fixture.ts";
import { MINUTE } from "./timeline-fixture.ts";

const home = temporaryFolder();
function fixture(name: string) {
  const registry = openRegistry(home);
  const path = repository(home, name);
  const registration = registry.register(path, name);
  const set = (state: string) => commit(path, {
    "docs/plans/sync.md": plan("Sync", "active", "## Slices\n\n### Slice 1: Upload\n\n- **Status:** " + state + "\n"),
  });
  set("in progress");
  const runId = randomUUID();
  const sliceRef = "sync/1";
  const now = Date.now();
  const ago = (minutes: number) => now - minutes * MINUTE;
  const publish = (minutes: number, assignments: unknown[], reports: unknown[] = [], run = runId) =>
    publishObservation(registry, { version: 1, projectId: registration.id, runId: run, observedAt: ago(minutes), assignments, reports }, now);
  const transition = (minutes: number, state: SliceReport["state"], run = runId) =>
    publish(minutes, [], [{ sliceRef, state, at: ago(minutes) }], run);
  const task = (minutes: number, state: string, fields = {}) =>
    publish(minutes, [{ id: "upload", attemptId: "one", state, sliceRef, ...fields }]);
  const read = () => {
    const { section } = readProject({ registration, home, now, fresh: true, known: [] });
    assert.equal(section.state, "available");
    const node = timelineOf(section, null).plans[0]?.slices[0];
    assert.ok(node);
    return { section, node };
  };
  return { task, transition, read, ago, publish, now, set, registry, registration };
}

test("only the current coordinator can end a wait, even after two hours and ordinary publications", () => {
  const { transition, read, task, ago, publish } = fixture("waits");
  transition(160, "queued");
  task(150, "started", { startedAt: ago(150) });
  transition(140, "ci");
  transition(140, "ci");
  task(130, "started");
  const waiting = read();
  assert.equal(waiting.node.waitsFor, "ci");
  assert.equal(waiting.section.reports?.length, 2);
  assert.equal(waiting.section.tasks[0]?.evidence, "stale");
  const owner = randomUUID();
  transition(10, "dependency", owner);
  transition(7, "resumed");
  assert.equal(read().node.waitsFor, "dependency");
  assert.equal(read().section.sources.assignmentsObservedAt, new Date(ago(130)).toISOString());
  transition(6, "resumed", owner);
  assert.equal(read().node.stage, "unknown");
  transition(5, "queued", owner);
  transition(3, "cancelled", owner);
  assert.equal(read().node.stage, "unknown");
  assert.throws(() => publish(0, [], [{ sliceRef: "sync/1", at: ago(-1), state: "ci" }]));
  assert.throws(() => publish(0, [], [{ sliceRef: "sync/1", at: ago(1), state: "other" }]));
});

test("reload keeps the first reservation, a failed attempt and retry without duplicate live work", () => {
  const { task, read, ago, transition, now, set } = fixture("retry");
  transition(28, "queued");
  task(27, "reserved");
  task(25, "failed", { endedAt: ago(25) });
  assert.equal(read().node.stage, "failed");
  const attemptId = "two";
  task(15, "reserved", { attemptId });
  task(12, "pending", { attemptId });
  const pending = read();
  assert.equal(pending.node.stage, "queued");
  assert.equal(pending.section.activeCount.verified, 1);
  assert.equal(overviewOf([pending.section]).activeCount.verified, 0);
  task(5, "started", { attemptId, startedAt: ago(5) });
  task(4, "started", { id: "review", attemptId: "check", kind: "review", startedAt: ago(4) });
  const { section, node } = read();
  assert.equal(section.history?.length, 1);
  assert.equal(runningNow(section, null).count, 2);
  assert.equal(node.stage, "implementation");
  assert.equal(phaseDuration(node.segments, now, "queued"), 13 * MINUTE);
  assert.equal(phaseDuration(node.segments, now, "implementation"), 5 * MINUTE);
  assert.equal(phaseDuration(node.segments, now, "review"), null);
  set("merged in #12");
  assert.equal(read().node.stage, "merged");
});

test("a coordinator alone has no worker clock and a reset retires old work until the next attempt", () => {
  const { transition, task, read, set, ago, now } = fixture("reset");
  transition(30, "queued");
  const queued = read();
  assert.equal(queued.node.stage, "queued");
  assert.equal(queued.section.sources.assignments, "unavailable");
  assert.equal(queued.section.sources.assignmentsObservedAt, null);
  assert.equal(queued.section.activeCount.coverage, "incomplete");

  task(25, "failed", { startedAt: ago(28), endedAt: ago(25) });
  task(23, "started", { id: "review", attemptId: "review", kind: "review", startedAt: ago(23) });
  transition(20, "reset");
  set("authorized on Dec 20, 2026");
  const reset = read();
  assert.equal(reset.node.stage, "not-started");
  assert.equal(currentStage(reset.section, reset.node.slice).stage, "not-started");
  assert.equal(isAtWork(reset.node, { from: ago(60), to: now }), false);
  assert.equal(runningNow(reset.section, null).count, 0);
  assert.equal(phaseDuration(reset.node.segments, now, "queued"), 2 * MINUTE);
  task(15, "pending", { attemptId: "two" });
  assert.equal(read().node.stage, "queued");
  task(10, "started", { attemptId: "two", startedAt: ago(10) });
  const next = read();
  assert.equal(next.node.stage, "implementation");
  assert.equal(runningNow(next.section, null).count, 1);
  task(5, "failed", { attemptId: "two", endedAt: ago(5) });
  assert.equal(read().node.stage, "failed");
  transition(3, "cancelled");
  assert.notEqual(read().node.stage, "failed");
});

test("an unreadable run leaves a valid queue visible with a gap and no invented worker clock", () => {
  const { transition, task, read, ago, now, registry, registration } = fixture("mixed");
  transition(15, "queued");
  const folder = join(registry.store, "observations", registration.id);
  writeFileSync(join(folder, randomUUID() + ".json"), "private unreadable content", { mode: 0o600 });
  const input = { version: 1, projects: [], reads: [], bindings: [] };
  const check = (expected: "unavailable" | "partial", time: number | null) => {
    const { section, node } = read();
    assert.equal(node.stage, "queued");
    const work = runningWork({ listed: [section], projects: [section], inbox: null, projectId: null });
    assert.deepEqual(work.gaps.map(gap => gap.id), [registration.id]);
    assert.equal(work.running.length + work.quiet.length + work.unconfirmed, 0);
    assert.deepEqual(overviewOf([section]).activeCount, { verified: 0, coverage: "incomplete" });
    const reconciled = reconcileT3Observations(registry, input, now);
    const project = reconciled.projects.find(one => one.id === registration.id);
    assert.ok(project);
    assert.equal(project.assignmentsReadFailed, true);
    assert.equal(project.observedAt, time);
    assert.deepEqual(project.reports, [{ sliceRef: "sync/1", at: ago(15), state: "queued" }]);
    const snapshot = buildDashboardSnapshot([registration], reconciled, registration.id, now).projects[0];
    assert.ok(snapshot);
    assert.deepEqual(snapshot.reports, section.reports);
    for (const sources of [section.sources, snapshot.sources]) {
      assert.equal(sources.assignmentsReadFailed, true);
      assert.equal(sources.assignments, expected);
      assert.equal(sources.assignmentsObservedAt, time === null ? null : new Date(time).toISOString());
    }
    assert.doesNotMatch(JSON.stringify({ section, project, snapshot }), /private unreadable content|1970-01-01/);
  };
  check("unavailable", null);
  task(5, "pending");
  check("partial", ago(5));
});
