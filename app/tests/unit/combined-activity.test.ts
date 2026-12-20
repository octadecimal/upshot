import assert from "node:assert/strict";
import { test } from "node:test";

import type { ActivityAssignment, ActivityReport } from "../../shared/activity-report.ts";
import { CombinedActivity, type ActivitySource } from "../../server/snapshots/combined.ts";

const key = (digit: string) => digit.repeat(64);
const now = 1_000_000;
const runKey = key("a");
const reference = { kind: "slice", key: "sync/28" } as const;
const assignment = (digit: string, t3: string): ActivityAssignment => ({
  kind: "current", assignmentKey: key(digit), runKey, reference, role: "implementation",
  state: "started", observedAt: now - 15_000, firstObservedAt: now - 20_000, t3Key: key(t3),
  execution: { source: "unknown" },
});
function machine(id: string, name: string, report: Partial<ActivityReport>): ActivitySource {
  return { id, name, deadline: now + 60_000,
    report: { version: 1, grantId: id, readHealth: "ok", sampleHealth: "ok", environments: [],
      assignments: [], transitions: [], samples: [], ...report } };
}

test("deduplicates an exact sample without collapsing two workers on one slice", () => {
  const combined = new CombinedActivity();
  const laptop = machine("laptop", "Laptop", { assignments: [assignment("1", "3")] });
  const pc = machine("pc", "Desktop", { assignments: [assignment("2", "4")], samples: [
    { t3Key: key("3"), observedAt: now - 100, state: "started", execution: { source: "reporter" } },
  ] });
  assert.equal(combined.collect([laptop, pc], now, 0).work.length, 2);
});

test("a run reset retires its old attempts and waits expire independent of another machine", () => {
  const combined = new CombinedActivity();
  const retired = assignment("1", "3");
  const pc = machine("pc", "Desktop", { assignments: [assignment("2", "4")] });
  const laptop = machine("laptop", "Laptop", {
    assignments: [retired],
    transitions: [{ runKey, sliceRef: reference.key, state: "ci", at: now - 100, lastResetAt: now - 1_000 }],
  });
  pc.deadline += 20_000;
  const first = combined.collect([laptop, pc], now, 0);
  assert.deepEqual(first.work.map(row => row.key), [key("2")]);
  assert.deepEqual(first.waits.map(({ machine, state }) => [machine, state]), [["Laptop", "ci"]]);

  const omission = machine("laptop", "Laptop", { assignments: [retired] });
  const after = combined.collect([omission, pc], now + 2_000, 2_000);
  assert.deepEqual(after.work.map(row => row.key), [key("2")]);
  assert.deepEqual(after.waits, []);

  // The wall clock moving backward on wake cannot extend either grant's report.
  const woke = combined.collect([laptop, pc], now - 20_000, 65_000);
  assert.deepEqual(woke.work.map(row => row.key), [key("2")]);
  assert.deepEqual(woke.waits, []);
});

test("retained terminals suppress exact samples through omissions but clear on revocation", () => {
  const combined = new CombinedActivity();
  const initial = assignment("1", "3");
  const worker = machine("worker", "Laptop", { samples: [
    { t3Key: key("3"), observedAt: now - 100, state: "started", execution: { source: "reporter" } },
    { t3Key: key("4"), observedAt: now - 80, state: "started", execution: { source: "reporter" } },
  ] });
  const pc = machine("pc", "Desktop", { assignments: [initial] });
  assert.deepEqual(combined.collect([pc, worker], now, 0).work.map(row => row.key), [key("1"), key("4")]);

  const ended = machine("pc", "Desktop", { assignments: [{
    kind: "suppression", assignmentKey: initial.assignmentKey, runKey, t3Key: key("3"),
    execution: { source: "unknown" }, observedAt: now,
  }] });
  assert.deepEqual(combined.collect([ended, worker], now, 0).work.map(row => row.key), [key("4")]);
  assert.deepEqual(combined.collect([worker], now, 0, new Set(["pc", "worker"])).work.map(row => row.key), [key("4")]);
  assert.deepEqual(combined.collect([worker], now, 0).work.map(row => row.key), [key("3"), key("4")]);
});

test("an expired assignment only labels a uniquely matching sample at its original phase time", () => {
  const combined = new CombinedActivity();
  const at = now + 3_600_000;
  const pc = machine("pc", "Desktop", { assignments: [{
    kind: "binding", assignmentKey: key("1"), t3Key: key("3"), runKey, execution: { source: "unknown" },
    reference, role: "review", observedAt: now, firstObservedAt: now,
  }] });
  const sample = { t3Key: key("3"), observedAt: at - 100, state: "started", execution: { source: "reporter" } } as const;
  const worker = machine("laptop", "Laptop", { samples: [sample] });
  pc.deadline = worker.deadline = at + 60_000;
  assert.deepEqual(combined.collect([pc, worker], at, 0).work.map(({ role, machine, observedAt }) => [role, machine, observedAt]),
    [["review", "Laptop", now]]);
  assert.deepEqual(combined.collect([worker], at, 0).work.map(({ role, machine }) => [role, machine]), [["session", "Laptop"]]);
});
