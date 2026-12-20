import assert from "node:assert/strict";
import { test } from "node:test";

import type { Slice, Task } from "../../shared/project.ts";
import { flatSlices, isPlanComplete, previewLanes, runningNow, summaryOf, timelineOf, type View, viewOf } from "../../shared/timeline/index.ts";
import { anInbox, aProject, aQuestion, aSlice, at, aTask, done, MINUTE, NOON } from "./timeline-fixture.ts";

const ALL: View = { plan: null, showsMerged: true, keep: null };
const merged = (ref: string, mergedAt: string | null, changes: Partial<Slice> = {}) => aSlice(ref, { state: "merged", mergedAt, ...changes });
const running = (id: string, sliceRef: string | null, from: string, changes: Partial<Task> = {}) => aTask(id, { sliceRef, startedAt: at(from), ...changes });
const hour = { from: NOON - 60 * MINUTE, to: NOON };

test("plans and slices with running work come first, then open ones, then finished ones, each the latest first", () => {
  const timeline = timelineOf(aProject({
    plans: [{ name: "done.md", state: "complete" }, { name: "open.md", state: "proposed" }, { name: "alpha.md" }, { name: "beta.md" }],
    slices: [
      merged("done/1", at("09:00")), aSlice("open/1", { state: "proposed" }),
      merged("alpha/1", at("08:00")), merged("alpha/2", at("10:00")), aSlice("alpha/3", { state: "authorized", authorizedAt: at("07:00") }),
      aSlice("alpha/4", { startedAt: at("11:00") }), aSlice("alpha/5"), aSlice("beta/1"),
    ],
    tasks: [running("t", "alpha/5", "11:30"), running("u", "beta/1", "11:50")],
  }), null);
  const view = viewOf(timeline, ALL);
  // Two plans that both run keep the order of the plans, so that they do not trade places while the person looks.
  assert.deepEqual(view.plans.map(({ node }) => node.name), ["alpha.md", "beta.md", "open.md", "done.md"]);
  assert.deepEqual(view.plans[0]?.slices.map(({ slice }) => slice.ref), ["alpha/5", "alpha/4", "alpha/3", "alpha/2", "alpha/1"]);
  assert.deepEqual(timeline.plans.find(({ name }) => name === "alpha.md")?.slices.map(({ slice }) => slice.id), ["1", "2", "3", "4", "5"], "its squares keep the plan's order");
});

test("a plan is complete when it says so, or when every slice that is to be built merged", () => {
  const slices = [merged("alpha/1", null), aSlice("alpha/2", { state: "not kept" })];
  assert.ok(isPlanComplete({ state: "active" }, slices));
  assert.ok(isPlanComplete({ state: "complete" }, [aSlice("alpha/1")]));
  assert.ok(!isPlanComplete({ state: "superseded" }, slices));
  assert.ok(!isPlanComplete({ state: "active" }, [...slices, aSlice("alpha/3", { state: "proposed" })]));
  assert.ok(!isPlanComplete({ state: "active" }, [aSlice("alpha/2", { state: "not kept" })]));
});

const twoPlans = aProject({
  plans: [{ name: "alpha.md" }, { name: "done.md", state: "complete", completedAt: at("09:30") }],
  slices: [merged("alpha/1", at("10:30")), aSlice("alpha/2"), merged("done/1", at("09:30"))],
  tasks: [running("a", "alpha/2", "11:30"), done("d", "09:00", "09:30", { sliceRef: "done/1" }), running("s", null, "11:45", { role: "Session", source: "t3" })],
});

test("without merged work, merged slices and complete plans are left out and counted", () => {
  const timeline = timelineOf(twoPlans, null);
  const shown = (view: Partial<View>) => {
    const { plans, mergedSlices, others } = viewOf(timeline, { ...ALL, ...view });
    return { plans: plans.map(({ node, slices }) => [node.name, ...slices.map(({ slice }) => slice.ref)]), mergedSlices, others: others !== null };
  };
  assert.deepEqual(shown({}), { plans: [["alpha.md", "alpha/2", "alpha/1"], ["done.md", "done/1"]], mergedSlices: 2, others: true });
  assert.deepEqual(shown({ showsMerged: false }), { plans: [["alpha.md", "alpha/2"]], mergedSlices: 2, others: true });
  // One plan alone has no sessions beside it.
  assert.deepEqual(shown({ plan: "alpha.md" }), { plans: [["alpha.md", "alpha/2", "alpha/1"]], mergedSlices: 1, others: false });
  // What is selected stays, so that a slice that merges does not vanish under the person.
  assert.deepEqual(shown({ showsMerged: false, keep: { plan: null, slice: "alpha/1" } }).plans, [["alpha.md", "alpha/2", "alpha/1"]]);
  assert.deepEqual(shown({ showsMerged: false, keep: { plan: "done.md", slice: null } }).plans, [["alpha.md", "alpha/2"], ["done.md"]]);
  assert.deepEqual(shown({ showsMerged: false, keep: { plan: null, slice: "done/1" } }).plans, [["alpha.md", "alpha/2"], ["done.md", "done/1"]]);
});

test("sessions and tasks without a known slice form one group, which comes first only while something in it runs", () => {
  const group = (tasks: Task[]) => timelineOf(aProject({ plans: [{ name: "alpha.md" }], slices: [aSlice("alpha/1")], tasks }), null).others;
  const past = done("s1", "10:00", "10:20", { sliceRef: null, role: "Session" });
  const idle = group([past, done("u", "11:00", "11:10", { sliceRef: "gone/4" }), running("linked", "alpha/1", "11:00")]);
  assert.deepEqual(idle && { ...idle, tasks: idle.tasks.map(({ id }) => id) }, { tasks: ["u", "s1"], sessions: 1, unlinked: 1, running: 0, providers: ["other"], lastAt: Date.parse(at("11:10")) });
  // A planner without a slice runs here as well, and not only a session.
  for (const role of ["Session", "Planning"] as const) assert.equal(group([past, running("r", null, "11:40", { role })])?.running, 1, role);
  // A session that names a slice is still a session.
  assert.equal(group([running("r", "alpha/1", "11:40", { role: "Session" })])?.sessions, 1);
  assert.equal(group([running("linked", "alpha/1", "11:00")]), null);
});

test("tasks that run come first, the latest first, and old or unverified ones stand with the finished ones", () => {
  const { others } = timelineOf(aProject({ tasks: [
    done("done", "11:00", "11:20"), running("older", null, "11:30"), running("newer", null, "11:50"),
    running("stale", null, "10:40", { evidence: "stale", reportedAt: at("10:50") }),
    aTask("failed", { state: "failed", startedAt: at("11:40"), endedAt: at("11:45") }),
    aTask("cancelled", { state: "cancelled", startedAt: at("11:10"), endedAt: at("11:15") }),
    running("unverified", null, "11:55", { evidence: "unverified" }),
  ].map((task) => ({ ...task, sliceRef: null })) }), null);
  assert.deepEqual(others?.tasks.map(({ id }) => id), ["newer", "older", "unverified", "failed", "done", "cancelled", "stale"]);
});

const many = (count: number) => aProject({
  plans: [{ name: "alpha.md" }],
  slices: Array.from({ length: count }, (_, index) => aSlice(`alpha/${String(index + 1)}`)),
  tasks: Array.from({ length: count }, (_, index) => running(`t${String(index)}`, `alpha/${String(index + 1)}`, "11:30")),
});

test("a closed plan previews up to six active slices and says how many more there are", () => {
  for (const [count, lanes, left] of [[1, 1, 0], [6, 6, 0], [8, 6, 2]] as const) {
    const [plan] = viewOf(timelineOf(many(count), null), ALL).plans;
    assert.ok(plan);
    const preview = previewLanes(plan.slices, hour, NOON);
    assert.deepEqual([preview.lanes.length, preview.left], [lanes, left]);
  }
});

test("a preview has only what the window shows, and a merged slice only with merged work", () => {
  const project = aProject({
    plans: [{ name: "alpha.md" }],
    slices: [merged("alpha/1", at("11:30"), { startedAt: at("11:10") }), merged("alpha/2", at("09:00"), { startedAt: at("08:00") }), aSlice("alpha/3"), aSlice("alpha/4", { state: "authorized" })],
    tasks: [aTask("f", { sliceRef: "alpha/3", state: "failed", startedAt: at("08:00"), endedAt: at("08:30") })],
  });
  const timeline = timelineOf(project, null);
  const refs = (showsMerged: boolean, window = hour) =>
    viewOf(timeline, { ...ALL, showsMerged }).plans.flatMap(({ slices }) => previewLanes(slices, window, NOON).lanes.map(({ slice }) => slice.ref));
  assert.deepEqual(refs(true), ["alpha/1"]);
  assert.deepEqual(refs(false), []);
  assert.deepEqual(refs(false, { from: Date.parse(at("08:10")), to: NOON }), ["alpha/3"]);
  assert.deepEqual(timeline.plans[0]?.counts, { merged: 2, failed: 1, "not-started": 1 });
});

test("a flat list has the slices that run first, then the latest, and leaves out those that never began", () => {
  const project = aProject({
    plans: [{ name: "alpha.md" }, { name: "beta.md" }],
    slices: [merged("alpha/1", at("11:50")), aSlice("alpha/2", { state: "authorized" }), aSlice("alpha/3"), aSlice("beta/1"), merged("beta/2", null)],
    tasks: [running("a", "alpha/3", "09:00"), done("b", "11:00", "11:20", { sliceRef: "beta/1" })],
  });
  assert.deepEqual(flatSlices(viewOf(timelineOf(project, null), ALL)).map(({ slice }) => slice.ref), ["alpha/3", "alpha/1", "beta/1", "beta/2"]);
});

test("the running count is the project's, or one plan's, and says when it is incomplete", () => {
  const project = { ...twoPlans, activeCount: { coverage: "incomplete" as const, verified: 2 } };
  assert.deepEqual(runningNow(project, null), { count: 2, isComplete: false });
  assert.deepEqual(runningNow(project, "alpha.md"), { count: 1, isComplete: false });
  assert.deepEqual(runningNow(twoPlans, "done.md"), { count: 0, isComplete: true });
});

test("a summary lists what needs attention, the longest first, and the three latest merges", () => {
  const project = aProject({
    plans: [{ name: "alpha.md" }],
    slices: [
      ...["08:00", "10:00", "09:00", "07:00"].map((clock, index) => merged(`alpha/${String(index + 1)}`, at(clock))), merged("alpha/5", null),
      aSlice("alpha/6"), aSlice("alpha/7"), aSlice("alpha/8"), aSlice("alpha/9"),
    ],
    tasks: [
      running("r6", "alpha/6", "11:50", { role: "Review" }), running("r7", "alpha/7", "11:20", { role: "Review" }),
      done("w8", "11:00", "11:30", { sliceRef: "alpha/8" }), running("b9", "alpha/9", "11:00"),
    ],
  });
  const summary = summaryOf(timelineOf(project, anInbox([aQuestion(1, "alpha/9", "11:40"), aQuestion(2, "alpha/8", "11:30")])));
  assert.deepEqual(summary.counts, { waiting: 2, inReview: 2, merged: 5 });
  assert.deepEqual(summary.needsAttention.map(({ slice, stage, since }) => [slice.id, stage, since]), [
    ["8", "waiting", Date.parse(at("11:30"))], ["9", "waiting", Date.parse(at("11:40"))], ["7", "review", Date.parse(at("11:20"))], ["6", "review", Date.parse(at("11:50"))],
  ]);
  assert.deepEqual(summary.latestMerges.map(({ slice }) => slice.id), ["2", "3", "1"]);
});

test("a project without plans has an empty timeline", () => {
  const timeline = timelineOf(aProject({}), null);
  assert.deepEqual([timeline.plans, timeline.others], [[], null]);
  assert.deepEqual(flatSlices(viewOf(timeline, ALL)), []);
});

test("a batch of 29 separates selection, queue, waits and verified workers even with hidden merges", () => {
  const plans = [{ name: "alpha.md" }];
  const slices = Array.from({ length: 29 }, (_, i) => {
    const ref = `alpha/${String(i + 1)}`;
    return i < 11 ? merged(ref, at("10:00")) : aSlice(ref, { startedAt: at("11:55") });
  });
  const initial = timelineOf(aProject({ plans, slices }), null);
  const unknown = initial.plans[0]?.slices.filter(({ stage }) => stage === "unknown");
  assert.equal(unknown?.length, 18);
  assert.ok(unknown.every(({ segments, isRunning }) => !isRunning && segments.length === 0));
  const tasks = [
    aTask("a", { state: "pending", sliceRef: "alpha/12" }), aTask("b", { state: "reserved", sliceRef: "alpha/13" }),
    ...[26, 27, 28, 29].map((id) => running(String(id), `alpha/${String(id)}`, "11:30", { role: id === 29 ? "Review" : "Implementation" })),
  ];
  const reports = slices.slice(13, 25).map(({ ref }, i) => ({
    sliceRef: ref, at: NOON - 5 * MINUTE, state: i < 10 ? "queued" as const : "ci" as const,
  }));
  const project = aProject({ plans, slices, tasks, reports, activeCount: { coverage: "complete", verified: 6 } });
  const [plan] = viewOf(timelineOf(project, null), { ...ALL, showsMerged: false }).plans;
  assert.ok(plan);
  assert.equal(plan.slices.length, 18);
  assert.deepEqual(plan.node.counts, { merged: 11, queued: 12, waiting: 2, implementation: 3, review: 1 });
  assert.equal(previewLanes(plan.slices, hour, NOON).lanes.slice(0, 4).filter(node => node.isRunning).length, 4);
  for (const filter of [null, "alpha.md"]) assert.equal(runningNow(project, filter).count, 4);
  assert.equal(project.activeCount.verified, 6);
});
