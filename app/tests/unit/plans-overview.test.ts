import assert from "node:assert/strict";
import { test } from "node:test";

import { allocation, coverageOf, modelName, providerOf, recentWork, runningTasks, worktreeSummary } from "../../client/plans/work.ts";
import type { QuotaPool } from "../../shared/quota.ts";
import { project, task } from "./plans-fixture.ts";

/* The cases about models, providers, coverage and worktrees are ported from `tests/work-dashboard.test.mjs`. */

const NOW = Date.UTC(2026, 11, 19, 14, 32);
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

function pool(id: string, left: number | null, stale = false, unit = "%"): QuotaPool {
  return { id, provider: "claude", name: null, subscription: null, windows: [{ window: "weekly", remaining: left, reserved: null, available: null, unit, observedAt: null, resetAt: null, stale }] };
}

test("a model has a name that people know, whatever form its identifier has", () => {
  const names = {
    "gemini-4-neon": "Gemini 4 Neon", "claude-opus-5-5": "Claude Opus 5.5", "anthropic:claude-sonnet-4-6-20260501": "Claude Sonnet 4.6",
    "openai:gpt-5.4": "GPT-5.4", "gpt-5-4-codex": "GPT-5.4 Codex", "Gemini 4 Neon": "Gemini 4 Neon", "o3-mini": "O3 Mini", sol: "Sol", "": "Unknown model",
  };
  for (const [raw, name] of Object.entries(names)) assert.equal(modelName(raw), name, raw);
  assert.equal(modelName(null), "Unknown model");
});

test("a task's provider comes from its pools, its program or its model", () => {
  const cases = [
    [{ poolIds: ["codex-chatgpt:demo:codex"] }, "codex"], [{ poolIds: ["claude-subscription:acct-a"] }, "claude"], [{ poolIds: ["antigravity:acct-a:gemini"] }, "antigravity"],
    [{ harness: "Claude Code", model: "custom-model" }, "claude"], [{ model: "gpt-5.4" }, "codex"], [{ model: "gemini-4-hydrogen" }, "antigravity"], [{ model: "local-runner" }, "other"], [{}, "other"],
  ] as const;
  for (const [more, provider] of cases) assert.equal(providerOf(task("a", { ...more, poolIds: "poolIds" in more ? [...more.poolIds] : [] })), provider, JSON.stringify(more));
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
    ],
  });
  assert.deepEqual(recentWork(one, NOW), [
    [{ role: "Implementation", from: 0, to: 50 }, { role: "Review", from: 50, to: 100 }],
    // It stops at its last report, because nobody knows whether it still runs.
    [{ role: "Implementation", from: 75, to: 100 * 100 / 120 }],
    [{ role: "Session", from: 90, to: 100 }],
  ]);
});
