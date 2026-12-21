import assert from "node:assert/strict";
import { test } from "node:test";

import { receiverReports } from "../../client/timeline/receiver-rows.ts";
import { expireProjectActivity, type AvailableProject } from "../../shared/project.ts";
import { aProject, aTask, at, NOON } from "./timeline-fixture.ts";

const summary: AvailableProject["summary"] = {
  coverage: "available", source: "Desktop", lastRead: NOON, expiresAt: NOON + 3000,
  plans: [{ key: "alpha", state: "active", slices: [{ id: "1", state: "in progress" }] }],
};
const sharing: AvailableProject["sharing"] = {
  localOnly: false, receiver: null, activityCoverage: "partial",
  sources: [{ name: "Desktop", status: "incomplete report", lastContact: NOON, expiresAt: NOON + 4000 }],
  waits: [{ id: "ci", machine: "Desktop", sliceRef: "alpha/1", state: "ci", at: NOON - 2000, expiresAt: NOON + 2000 }],
};

test("an unpublished slice keeps its exact known plan without becoming a slice row", () => {
  const project = aProject({ summary, tasks: [
    aTask("missing-slice", { sliceRef: "alpha/2" }),
    aTask("different-plan", { sliceRef: "alphax/2" }),
  ] });
  assert.deepEqual(receiverReports(project, [], "alpha").map(row => [row.plan, row.slice]), [["alpha", null], [null, null]]);
  assert.deepEqual(receiverReports(project, [], "alphax").map(row => [row.plan, row.slice]), [[null, null]]);
});

test("receiver Timeline places concurrent work and an explicit wait without inventing times", () => {
  const project = aProject({ summary, sharing, tasks: [
    aTask("first", { machine: "Desktop", startedAt: at("11:40"), expiresAt: NOON + 1000 }),
    aTask("second", { machine: "Laptop", role: "Review", startedAt: at("11:50"), expiresAt: NOON + 4000 }),
    aTask("untimed", { sliceRef: "alphax/1" }),
    aTask("pending", { state: "pending", startedAt: at("11:50"), sliceRef: null, planKey: "alpha.md" }),
  ], history: [aTask("past")] });
  const rows = receiverReports(project, [], "alpha");
  assert.deepEqual(rows.map(row => [row.kind, row.plan, row.slice, row.at]), [
    ["work", "alpha", "alpha/1", Date.parse(at("11:40"))],
    ["work", "alpha", "alpha/1", Date.parse(at("11:50"))],
    ["work", null, null, null],
    ["work", "alpha", null, null],
    ["wait", "alpha", "alpha/1", NOON - 2000],
  ]);
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  assert.deepEqual(receiverReports(expireProjectActivity(project, NOON + 1000), [], null), rows.slice(1));
  assert.deepEqual(receiverReports(expireProjectActivity(project, NOON + 2000), [], null), rows.slice(1, -1));
  const withoutSummary = receiverReports(expireProjectActivity(project, NOON + 3000), [], null);
  assert.ok(withoutSummary.every(row => row.plan === null && row.slice === null));
  const afterReset = receiverReports({ ...project, tasks: project.tasks.slice(1), sharing: { ...sharing, waits: [] } }, [], null);
  assert.deepEqual(afterReset, rows.slice(1, -1));
  const other = aProject({ id: "b".repeat(64), tasks: project.tasks });
  assert.ok(receiverReports(other, [], null).every(row => row.plan === null && !rows.some(one => one.id === row.id)));
});
