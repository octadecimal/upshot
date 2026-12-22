import assert from "node:assert/strict";
import { summaryPlanRows } from "../../shared/plan-summary.ts";
import { test } from "node:test";

import { liveTimelineProject } from "../../client/timeline/receiver-rows.ts";
import { expireProjectActivity, type AvailableProject } from "../../shared/project.ts";
import { rightNow, runningNow, timelineOf, viewOf, workIn } from "../../shared/timeline/index.ts";
import { aProject, aTask, at, NOON } from "./timeline-fixture.ts";

const plans = [{ key: "alpha", state: "active", slices: [{ id: "Aa", state: "in progress" }, { id: "2", state: "in progress" }, { id: "4", state: "merged" }] }] satisfies NonNullable<AvailableProject["summary"]>["plans"];
const sharing: AvailableProject["sharing"] = {
  localOnly: false, receiver: null, activityCoverage: "partial",
  sources: [
    { name: "Desktop", status: "incomplete report", lastContact: NOON, expiresAt: NOON + 4000 },
    { name: "Laptop", status: "current", lastContact: NOON, expiresAt: NOON + 4000 },
  ],
  waits: [
    { id: "ci", machine: "Desktop", sliceRef: "alpha/2", state: "ci", at: NOON - 2000, expiresAt: NOON + 2000 },
    { id: "other", machine: "Laptop", sliceRef: "alpha/aa", state: "approval", at: NOON - 2000, expiresAt: NOON + 2000 },
  ],
};

test("current work uses exact plan and letter slice keys, otherwise the project", () => {
  const project = aProject({ sharing, tasks: [
    aTask("slice", { sliceRef: "alpha/Aa", role: "Session" }),
    aTask("case", { sliceRef: "alpha/aa" }),
    aTask("missing-slice", { sliceRef: "alpha/3" }),
    aTask("closed", { sliceRef: "alpha/4" }),
    aTask("plan", { sliceRef: null, planKey: "alpha.md", state: "pending" }),
    aTask("stale", { sliceRef: "alpha/Aa", evidence: "stale" }),
  ] });
  const projected = liveTimelineProject(project, summaryPlanRows(plans), null, "alpha");
  const timeline = timelineOf(projected, null, true);
  const key = (id: string) => project.id + ":work:" + id;
  const plan = timeline.plans[0];
  assert.ok(plan);
  const [active, waiting] = plan.slices;
  assert.ok(active && waiting && timeline.others);
  assert.deepEqual(active.tasks.map(task => task.id), [key("slice")]);
  assert.deepEqual(plan.tasks?.map(task => task.id), [key("closed"), key("plan")]);
  assert.deepEqual(runningNow(projected, "alpha", true), { count: 2, isComplete: false });
  assert.deepEqual(rightNow(projected, timeline, null, "alpha", true).counts.waiting, { count: 1, isAtLeast: true });
  assert.deepEqual(timeline.others.tasks.map(task => task.id), [key("case"), key("missing-slice")]);
  assert.deepEqual(timeline.others.waits?.map(wait => wait.id), ["other"]);
  assert.equal(waiting.stage, "waiting");
  assert.deepEqual(waiting.segments.map(({ phase, from, to }) => [phase, from, to]), [["waiting", NOON - 2000, Infinity]]);
});

test("verified current jobs, waits and coverage are independent of unknown starts and history", () => {
  const project = aProject({ sharing, tasks: [
    aTask("first", { reporter: "Desktop", sliceRef: "alpha/Aa", startedAt: at("11:40"), expiresAt: NOON + 1000 }),
    aTask("second", { reporter: "Laptop", sliceRef: "alpha/Aa", role: "Review", startedAt: at("11:50"), expiresAt: NOON + 4000 }),
    aTask("untimed", { reporter: "Desktop", sliceRef: "alpha/Aa", startedAt: at("12:00") }),
    aTask("pending", { reporter: "Laptop", state: "pending", startedAt: at("11:55"), sliceRef: null, planKey: "alpha.md" }),
  ], history: [aTask("past", { startedAt: at("11:10") })] });
  const projected = liveTimelineProject(project, summaryPlanRows(plans), null, null);
  const shown = viewOf(timelineOf(projected, null, true), { plan: null, showsMerged: false, keep: null }, true);
  assert.deepEqual(runningNow(projected, null), { count: 3, isComplete: false });
  assert.deepEqual(workIn(shown), [{ from: Date.parse(at("11:50")), to: Infinity }, { from: Date.parse(at("11:40")), to: Infinity }]);
  const filtered = liveTimelineProject(project, summaryPlanRows(plans), "Laptop", null);
  assert.deepEqual(runningNow(filtered, null), { count: 1, isComplete: true });
  assert.deepEqual(filtered.sharing?.waits.map(wait => wait.id), ["other"]);
  const expired = expireProjectActivity(project, NOON + 2000);
  assert.equal(expired.state, "available");
  const after = liveTimelineProject(expired, summaryPlanRows(plans), null, null);
  assert.deepEqual(runningNow(after, null), { count: 2, isComplete: false });
  assert.deepEqual(after.sharing?.waits, []);
});
