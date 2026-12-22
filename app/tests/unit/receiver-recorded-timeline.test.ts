import assert from "node:assert/strict";
import { test } from "node:test";

import { recordedProject, recordedTiming } from "../../client/timeline/recorded.ts";
import { concurrencyIn, MINUTE, runningNow, workSpansOf } from "../../shared/timeline/index.ts";
import { type HistoryCopy, type HistoryEvidence, type HistorySourceStatus, packHistory } from "../../shared/timeline-history.ts";
import { aProject, aTask, NOON } from "./timeline-fixture.ts";

const first = NOON - 30 * MINUTE;
const attempt = "a".repeat(64);
const grant = "0e88b39b-2bb6-4fae-9f61-d26f236c1f89";
const scope = "aef57af2-6b6f-4b95-a39f-008fbb64793b";
const row: HistoryEvidence = {
  attempt, run: "b".repeat(64), plan: ["alpha", "Scoped plan"], slice: ["Aa", "Scoped slice"],
  role: "implementation", execution: "reporter",
  events: [
    ["sample", first, first + MINUTE, "started"],
    ["sample", first + 3 * MINUTE, first + 10 * MINUTE, "started"],
  ],
};

function copy(project: string, rows: HistoryEvidence[]): HistoryCopy {
  const records = packHistory(rows, { missing: 0, rejected: 0, omittedGroups: 0, omittedEvents: 0 });
  return { now: NOON, records, scope: { project, scope, revision: scope, source: "Laptop", expiresAt: NOON + MINUTE,
    readAt: NOON, evidenceOffset: 0, refresh: "ok", coverage: records.coverage } };
}

test("recorded samples leave gaps and a started observation without a finish stays bounded", () => {
  const timing = recordedTiming(row);
  assert.deepEqual(timing.work, [{ from: first, to: first + MINUTE }, { from: first + 3 * MINUTE, to: first + 10 * MINUTE }]);
  assert.equal(timing.outcome, null);
  const waits = recordedTiming({ ...row, events: [
    ["transition", first, "ci"], ["transition", first + MINUTE, "reset"],
    ["transition", first + 4 * MINUTE, "approval"],
  ] });
  assert.deepEqual(waits.waits, [{ from: first, to: first + MINUTE, state: "ci" }]);
  assert.deepEqual(waits.points, [first + MINUTE, first + 4 * MINUTE]);
  assert.deepEqual(recordedTiming({ ...row, events: [["sample", first, first, "started"]] }).work, []);
});

test("an exact scoped live handoff counts the attempt once alongside a concurrent retry", () => {
  const project = aProject({ plans: [], slices: [], tasks: [] });
  const key = project.id + ":work:" + grant + ":" + attempt;
  project.tasks = [aTask(key, { role: "Implementation", sliceRef: null, startedAt: new Date(first + 7 * MINUTE).toISOString() })];
  const statuses: HistorySourceStatus[] = [{ project: project.id, scope, liveSource: grant, source: "Laptop", state: "available" }];
  const recorded = recordedProject(project, [copy(project.id, [
    row, { ...row, attempt: "c".repeat(64), events: [["start", first + 5 * MINUTE], ["end", first + 12 * MINUTE, "completed"]] },
  ])], statuses, null);
  const [live] = recorded.tasks;
  assert.ok(live);
  assert.equal(live.id, key);
  assert.deepEqual(workSpansOf(live), [{ from: first, to: first + MINUTE }, { from: first + 3 * MINUTE, to: Infinity }]);
  assert.equal(live.sliceRef, "alpha/Aa");
  assert.equal(recorded.plans[0]?.title, "Scoped plan");
  assert.equal(recorded.slices[0]?.title, "Scoped slice");
  assert.equal(recorded.tasks.length, 2);
  assert.equal(runningNow(recorded, null, true).count, 1);
  assert.equal(concurrencyIn(recorded.tasks.flatMap(workSpansOf), { from: first, to: NOON }, NOON).peak, 2);
  const otherGrant = statuses.map(status => ({ ...status, liveSource: scope }));
  assert.equal(recordedProject(project, [copy(project.id, [row])], otherGrant, null).tasks.length, 2);
});

test("history titles use exact keys and are scoped to this project and plan", () => {
  const project = aProject({ plans: [], slices: [], tasks: [] });
  const lower = { ...row, attempt: "c".repeat(64), slice: ["aa", null] } satisfies HistoryEvidence;
  const evidence = copy(project.id, [row, lower]);
  const foreign = copy("f".repeat(64), [{ ...row, plan: ["foreign", "Private plan"] }]);
  const projected = recordedProject(project, [evidence, foreign], [], null);
  assert.deepEqual(projected.plans.map(plan => plan.title), ["Scoped plan"]);
  assert.deepEqual(projected.slices.map(slice => slice.title), ["Scoped slice", "alpha/aa"]);
  assert.deepEqual(recordedProject(project, [evidence], [], "elsewhere").tasks, []);
  assert.deepEqual(recordedProject(project, [], [], null).slices, []);
});
