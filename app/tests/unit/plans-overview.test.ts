import assert from "node:assert/strict";
import { test } from "node:test";

import { allocation, coverageOf, nameOf, recentWork, runningTasks, worktreeSummary } from "../../client/plans/work.ts";
import type { QuotaPool } from "../../shared/quota.ts";
import { project, task } from "./plans-fixture.ts";

/* The cases about coverage and worktrees are ported from `tests/work-dashboard.test.mts`. */

const NOW = Date.UTC(2026, 11, 19, 14, 32);
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

function pool(id: string, left: number | null, stale = false, unit = "%"): QuotaPool {
  return { id, provider: "claude", name: null, subscription: null, windows: [{ window: "weekly", remaining: left, reserved: null, available: null, unit, observedAt: null, resetAt: null, stale }] };
}

test("a task that did not name its model has an unknown one", () => {
  for (const model of [null, "", " ", "openai:"]) assert.equal(nameOf(model), "Unknown model");
  assert.equal(nameOf("claude-opus-5-5"), "Claude Opus 5.5");
});

test("only a task with current evidence runs, and a worktree never counts as one", () => {
  const one = project("Atlas", {
    tasks: [task("now"), task("old", { evidence: "stale" }), task("unsure", { evidence: "unverified" }), task("over", { active: false, state: "completed" })],
  });
  assert.deepEqual(runningTasks([one]).map(({ id }) => id), ["now"]);
  assert.deepEqual(runningTasks([{ id: "b".repeat(64), name: "Gone", state: "unavailable", reason: "invalid-data" }]), []);
});

test("the allocation counts running tasks for each model, the most used first, with what is left for it", () => {
  const tasks = [
    task("1", { model: "claude-opus-5-5", poolIds: ["claude", "claude-opus"] }), task("2", { model: "gpt-5.4", poolIds: ["codex"] }),
    task("3", { model: "gpt-5.4", poolIds: ["codex"] }), task("4", { poolIds: ["unknown"] }),
  ];
  const rows = allocation(tasks, [pool("claude", 41), pool("claude-opus", 12), pool("codex", 0, true)]);
  assert.deepEqual(rows.map(({ name, count, left, isStale }) => [name, count, left, isStale]), [
    // Zero, old and missing are different.
    ["GPT-5.4", 2, 0, true], ["Claude Opus 5.5", 1, 12, false], ["Unknown model", 1, null, false],
  ]);
  const leftOf = (one: QuotaPool) => allocation([task("1", { model: "m", poolIds: ["claude"] })], [one])[0]?.left;
  assert.equal(leftOf(pool("claude", null)), null);
  assert.equal(leftOf(pool("claude", 30, false, "percent")), 30);
  assert.equal(leftOf(pool("claude", 30, false, "credits")), null, "30 credits are not 30 percent");
});

test("coverage says what could not be read, and a missing worktree list does not make it incomplete", () => {
  const { sources } = project("Atlas");
  const words = (more: Partial<typeof sources>, coverage: "complete" | "incomplete" = "complete") => coverageOf(project("Atlas", { sources: { ...sources, ...more }, activeCount: { coverage, verified: 2 } }));
  assert.deepEqual(words({}), { isComplete: true, gaps: [] });
  assert.deepEqual(words({ worktrees: "unavailable" }), { isComplete: true, gaps: [] });
  assert.deepEqual(words({ plans: "partial" }), { isComplete: false, gaps: ["Some plans could not be read"] });
  assert.deepEqual(words({ plans: "unavailable" }, "incomplete"), { isComplete: false, gaps: ["The plans could not be read", "More tasks may be running than Upshot knows of"] });
  assert.deepEqual(words({ plans: "unavailable", noPlans: true }), { isComplete: true, gaps: [] }, "a project without plans has nothing to read");
  assert.deepEqual(words({ assignments: "stale" }, "incomplete"), { isComplete: false, gaps: ["The last word about its tasks is old"] });
  assert.deepEqual(words({ assignments: "unavailable" }, "incomplete"), { isComplete: false, gaps: ["No task has reported yet"] });
});

test("linked worktrees are counted with those that have changes, also when the list was cut", () => {
  const worktree = (index: number) => ({
    id: index.toString(16).padStart(64, "0"), label: "w", branch: null, head: null, detached: false, locked: false, prunable: false, dirty: index < 3, ahead: null, behind: null,
  });
  const { sources } = project("Atlas");
  const cut = project("Atlas", { worktrees: Array.from({ length: 32 }, (_, index) => worktree(index)), sources: { ...sources, worktreesTotal: 35 } });
  assert.deepEqual(worktreeSummary(cut), { count: "32 of 35", changed: 3 });
  assert.deepEqual(worktreeSummary(project("Atlas", { worktrees: [worktree(9)] })), { count: "1", changed: 0 });
  assert.equal(worktreeSummary(project("Atlas")), null);
});

test("the recent strip has a lane for each slice that was worked on, cut to the last two hours", () => {
  const one = project("Atlas", {
    tasks: [
      task("a", { sliceRef: "sync/2", startedAt: at(-150), endedAt: at(-60), active: false }),
      task("b", { sliceRef: "sync/2", startedAt: at(-60), role: "Review" }),
      task("c", { sliceRef: "sync/3", startedAt: at(-30), reportedAt: at(-20), evidence: "stale" }),
      task("d", { sliceRef: "sync/1", startedAt: at(-300), endedAt: at(-200), active: false }),
      task("e", { startedAt: at(-12), role: "Session" }),
      task("f", { sliceRef: "sync/4" }),
      task("g", { sliceRef: "sync/5", startedAt: at(5) }),
      task("h", { sliceRef: "sync/6", startedAt: at(-10), evidence: "unverified" }),
      task("i", { sliceRef: "sync/7", startedAt: at(-24), reportedAt: at(-18), active: false }),
    ],
  });
  assert.deepEqual(recentWork(one, NOW), [
    [{ role: "Implementation", from: 0, to: 50 }, { role: "Review", from: 50, to: 100 }],
    // It stops at its last report, because nobody knows how long it went on.
    [{ role: "Implementation", from: 75, to: 100 * 100 / 120 }],
    [{ role: "Implementation", from: 80, to: 85 }],
    [{ role: "Session", from: 90, to: 100 }],
  ]);
});
