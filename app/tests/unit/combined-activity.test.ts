import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";

import { openDataCore } from "../../server/data/index.ts";
import { type MachineActivity, sharedProject } from "../../server/snapshots/sharing.ts";
import { expireProjectActivity, overviewOf } from "../../shared/project.ts";
import { currentStage } from "../../shared/timeline/index.ts";
import { build, newHome } from "./fixtures.ts";
import { openStore } from "./store-fixture.ts";
import { aProject, aSlice } from "./timeline-fixture.ts";
import type { ActivityAssignment, ActivityReport } from "../../shared/activity-report.ts";
import { CombinedActivity, type ActivitySource } from "../../server/snapshots/combined.ts";

const key = (digit: string) => digit.repeat(64);
const now = 1_000_000;
const runKey = key("a");
const reference = { kind: "slice", key: "sync/28" } as const;
const assignment = (digit: string, t3: string): Extract<ActivityAssignment, { kind: "current" }> => ({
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

test("two reporters agree on one child and only an exact active assignment gets the flag", () => {
  const combined = new CombinedActivity();
  const worker = assignment("1", "3");
  const proof = { key: key("3"), t3: true as const, environment: key("5"), observedAt: now - 10 };
  const children = { coverage: "partial" as const, proofs: [proof] };
  const coordinator = machine("coordinator", "Laptop", { version: 3, assignments: [worker], children });
  const executing = machine("executor", "Desktop", { version: 3, children, samples: [
    { t3Key: proof.key, execution: { source: "environment", key: proof.environment }, state: "started", observedAt: proof.observedAt },
  ] });
  const active = combined.collect([coordinator, executing], now, 0);
  assert.equal(active.subagents.verified, 1);
  assert.deepEqual(active.work.map(row => row.key), [worker.assignmentKey]);
  assert.equal(active.childUntil.get(worker.assignmentKey), proof.observedAt + 60_000);
  const rival = machine("rival", "Other", { version: 3, children: {
    ...children, proofs: [{ ...proof, environment: key("6") }],
  } });
  assert.equal(combined.collect([coordinator, executing, rival], now, 0).subagents.coverage, "unknown");
  const ended = machine("coordinator", "Laptop", { assignments: [
    { kind: "suppression", assignmentKey: worker.assignmentKey, runKey, t3Key: proof.key,
      observedAt: now + 1, execution: { source: "unknown" } },
  ] });
  assert.equal(combined.collect([ended, executing], now + 1, 1).subagents.verified, 0);
  assert.equal(combined.collect([executing], now + 1, 1).subagents.verified, 1, "revocation removes the former coordinator's evidence");
  assert.equal(combined.collect([executing], now + 60_000, 60_000).subagents.coverage, "unknown");
});

test("duplicates with agreeing execution count once and differing assignments remove slice attribution", () => {
  const first = assignment("1", "3");
  const second = assignment("2", "3");
  const t3Proof = { key: key("3"), t3: true as const, environment: key("5"), observedAt: now - 1 };
  for (const t3 of [true, false]) {
    const source = (id: string, row: typeof first) => machine(id, id, { version: 3, assignments: [
      t3 ? row : { ...row, t3Key: undefined },
    ], children: { coverage: "partial", proofs: [
      t3 ? t3Proof : { key: key("4"), assignment: row.assignmentKey, observedAt: row.observedAt },
    ] } });
    const local = source("Desktop", first);
    const agreeing = source("Laptop", second);
    const conflicting = source("Laptop", { ...second, reference: { kind: "slice", key: "sync/29" } });
    const combined = new CombinedActivity();
    const agreed = combined.collect([local, agreeing], now, 0);
    assert.equal(agreed.subagents.verified, 1);
    assert.deepEqual(agreed.work.map(row => row.reference), [reference]);
    const disputed = combined.collect([local, conflicting], now, 0);
    assert.equal(disputed.subagents.verified, 1);
    assert.deepEqual(disputed.work.map(row => row.reference), [{ kind: "project" }]);
  }
});

test("older pending sightings cannot replace a verified running row and staggered proofs expire separately", () => {
  const execution = { source: "environment", key: key("5") } as const;
  const pending = machine("first", "First", { samples: [
    { t3Key: key("3"), state: "pending", execution, observedAt: now - 50_000 },
  ] });
  const running = machine("second", "Second", { version: 3, samples: [
    { t3Key: key("3"), state: "started", execution, observedAt: now - 40_000 },
    { t3Key: key("4"), state: "started", execution, observedAt: now - 1_000 },
  ], children: { coverage: "partial", proofs: [
    { key: key("3"), t3: true, environment: execution.key, observedAt: now - 40_000 },
    { key: key("4"), t3: true, environment: execution.key, observedAt: now - 1_000 },
  ] } });
  const result = new CombinedActivity().collect([pending, running], now, 0);
  assert.deepEqual(result.work.map(row => row.state), ["started", "started"]);
  assert.equal(result.subagents.verified, 2);
  const project = aProject({ subagents: result.subagents });
  assert.equal(expireProjectActivity(project, now + 20_000).subagents?.verified, 1);
  assert.equal(expireProjectActivity(project, now + 20_000).subagents?.expiresAt, now + 59_000);
  assert.equal(expireProjectActivity(project, now + 59_000).subagents?.coverage, "unknown");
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

test("conflicting claimants retain current slice work without claiming either machine", () => {
  const report = (digit: string) => ({ assignments: [assignment(digit, "3")] });
  const pc = machine("pc", "Desktop", report("1"));
  const coordinator = machine("coordinator", "Other coordinator", report("2"));
  const laptop = machine("laptop", "Laptop", { samples: [
    { t3Key: key("3"), observedAt: now, state: "started", execution: { source: "reporter" } },
  ] });
  const combined = new CombinedActivity();
  const state = combined.collect([pc, coordinator, laptop], now, 0);
  assert.deepEqual(state.work.map(({ reference, machine }) => [reference, machine]),
    [[reference, null], [reference, null], [{ kind: "project" }, "Laptop"]]);
  const ended = machine("pc", "Desktop", {
    assignments: [{ kind: "suppression", assignmentKey: key("1"), runKey, t3Key: key("3"),
      observedAt: now, execution: { source: "unknown" } }],
  });
  const after = combined.collect([ended, coordinator, laptop], now, 0);
  assert.ok(after.work.some(row => row.key === key("2")));
});

test("two sampling sources leave the shared assignment's machine unverified", () => {
  const pc = machine("pc", "Desktop", { assignments: [assignment("1", "3")] });
  const report: Partial<ActivityReport> = { samples: [
    { t3Key: key("3"), observedAt: now, state: "started", execution: { source: "reporter" } },
  ] };
  const a = machine("a", "Laptop", report);
  const b = machine("b", "Spare", report);
  const { work } = new CombinedActivity().collect([pc, a, b], now, 0);
  assert.deepEqual(work.map(({ key, machine }) => [key, machine]),
    [[key("1"), null], [key("3"), "Laptop"], [key("3"), "Spare"]]);
});

test("re-observing the same pre-reset attempt cannot resurrect it after two hours", () => {
  const combined = new CombinedActivity();
  const resetAt = now - 1_000;
  const retired = assignment("1", "3");
  const first = machine("pc", "Desktop", {
    assignments: [retired], transitions: [{ runKey, sliceRef: reference.key, state: "reset", at: resetAt }],
  });
  assert.deepEqual(combined.collect([first], now, 0).work, []);
  for (let minutes = 30; minutes <= 150; minutes += 30) {
    const elapsed = minutes * 60_000;
    const at = now + elapsed;
    const observed = machine("pc", "Desktop", { assignments: [{ ...retired, observedAt: at }] });
    observed.deadline = at + 55_000;
    assert.deepEqual(combined.collect([observed], at, elapsed).work, []);
  }
});

function sharingFixture(project: string, instant = now) {
  const generation = "00000000-0000-4000-8000-000000000001";
  const active = new Map<string, ActivitySource>();
  const machines: MachineActivity = {
    sender: { destination: () => undefined },
    receiver: { activity: () => ({
      localName: "Office", key: undefined,
      sources: [...active.values()].map(({ id, name }) => ({
        grant: id, name, peer: key("a"), lastContact: instant, status: "online",
      })),
      reports: [...active.values()].map(({ id, name, report }) => ({
        grant: id, peer: key("a"), name, target: { id: project, fingerprint: key("b"), generation },
        snapshot: report, seen: instant, sentAt: instant, receivedTick: performance.now(),
      })),
    }) },
  };
  return { machines, active };
}

test("a sender-only Desktop retains its locally verified native child", async t => {
  const home = newHome();
  const store = openStore(home);
  const { id } = store.register("Atlas");
  store.publish(id, "started", { verifiedChild: key("5") });
  const { machines } = sharingFixture(id, Date.now());
  const core = openDataCore({ home, build: "001122334455", version: "4.1.0", workerFile: join(build, "worker.mjs") });
  t.after(() => core.close());
  let online = false;
  core.followMachines?.({ ...machines, sender: {
    destination: () => online ? { origin: "https://receiver.example.ts.net:8443", expiresAt: Date.now() + 60_000 } : null,
  } });
  const project = () => {
    const data = core.sections.get(`project:${id}`)?.data;
    assert.ok(data && "state" in data && data.state === "available");
    return data;
  };
  await core.refresh();
  assert.equal(project().subagents?.verified, 1);
  assert.equal(project().tasks.filter(task => task.verifiedChildUntil !== undefined).length, 1);
  online = true;
  await core.refresh();
  assert.equal(project().subagents?.verified, 1);
  store.publish(id, "started", { attemptId: "retry" });
  await core.refresh();
  assert.equal(project().subagents?.verified, 1);
  assert.equal(project().tasks.some(task => task.verifiedChildUntil !== undefined), false);
  store.publish(id, "completed");
  await core.refresh();
  assert.equal(project().subagents?.verified, undefined);
});

test("shared work and waits survive unavailable and divergent plans, reattach by exact ref, and expire offline", () => {
  const base = aProject({ plans: [{ name: "sync.md" }], slices: [aSlice("sync/28", { title: "Fix sync" })] });
  const slice = base.slices[0];
  assert.ok(slice);
  const { machines, active } = sharingFixture(base.id);
  active.set("laptop", machine("laptop", "Laptop", {
    assignments: [assignment("1", "3")],
    transitions: [{ runKey, sliceRef: "sync/29", state: "ci", at: now }],
  }));
  const combined = new CombinedActivity();
  const read = () => { throw new Error("The test has no correlated local activity."); };
  const unavailable = sharedProject({ id: base.id, name: base.name, state: "unavailable", reason: "no-answer" }, machines, combined, now, read);
  assert.equal(overviewOf([unavailable]).activeCount.verified, 1);
  const unresolved = unavailable.tasks?.[0];
  assert.ok(unresolved);
  assert.equal(unresolved.title, "sync/28");
  assert.equal(unavailable.sharing?.waits[0]?.sliceRef, "sync/29");
  const divergent = sharedProject({ ...base, slices: [aSlice("sync/29", { title: slice.title })] }, machines, combined, now, read);
  assert.equal(divergent.tasks?.[0]?.title, "sync/28");
  const attached = sharedProject(base, machines, combined, now, read);
  assert.equal(attached.state, "available");
  const resolved = attached.tasks[0];
  assert.ok(resolved);
  assert.equal(resolved.id, unresolved.id);
  assert.equal(resolved.title, slice.title);
  assert.equal(currentStage(attached, slice).stage, "implementation");
  const expired = expireProjectActivity(attached, now + 60_000);
  assert.equal(overviewOf([expired]).activeCount.verified, 0);
  assert.ok(expired.sharing);
  assert.deepEqual(expired.sharing.waits, []);
  assert.equal(expired.sharing.sources[0]?.status, "offline");
});

test("a transient sharing read failure keeps terminal ownership until the authenticated grant is removed", async t => {
  const home = newHome();
  const { id } = openStore(home).register("Atlas");
  const { machines, active } = sharingFixture(id);
  let failed = false;
  let time = now;
  const core = openDataCore({ home, build: "001122334455", version: "4.1.0", now: () => time,
    workerFile: join(build, "worker.mjs") });
  t.after(() => core.close());
  core.followMachines?.({ ...machines, receiver: { activity: project => {
    if (failed) throw new Error("Temporary read failure");
    return machines.receiver.activity(project);
  } } });
  const sampled = machine("laptop", "Laptop", { samples: [
    { t3Key: key("3"), observedAt: now, state: "started", execution: { source: "reporter" } },
  ] });
  const current = assignment("1", "3");
  active.set("laptop", sampled);
  active.set("office", machine("office", "Office", { assignments: [current] }));
  const running = () => {
    const section = core.sections.get(`project:${id}`)?.data;
    return section && "state" in section ? section.tasks?.filter(task => task.active) ?? [] : [];
  };
  await core.refresh();
  assert.deepEqual(running().map(row => row.sliceRef), ["sync/28"]);
  active.set("office", machine("office", "Office", { assignments: [
    { assignmentKey: current.assignmentKey, runKey, t3Key: key("3"), kind: "suppression",
      observedAt: now, execution: { source: "unknown" } },
  ] }));
  await core.refresh();
  assert.deepEqual(running(), []);
  failed = true;
  await core.refresh();
  assert.deepEqual(running(), []);
  failed = false;
  active.set("office", machine("office", "Office", {}));
  await core.refresh();
  assert.deepEqual(running(), []);
  active.delete("office");
  await core.refresh();
  assert.deepEqual(running().map(row => row.role), ["Session"]);
  time += 60_000;
  await core.refresh();
  assert.deepEqual(running(), []);
});
