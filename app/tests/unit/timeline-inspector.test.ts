import assert from "node:assert/strict";
import { test } from "node:test";

import { labelOf, piecesOf } from "../../client/timeline/pieces.ts";
import { selectionIn, withSelection } from "../../client/timeline/selection.ts";
import { subjectOf } from "../../client/timeline/subject.ts";
import { countWords, gapWords, spanWords, taskState, timeWords } from "../../client/timeline/words.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { foldedTask, isAtWork, lastNote, milestonesIn, openQuestions, rightNow, type Timeline, timelineOf } from "../../shared/timeline/index.ts";
import { anInbox, aProject, aQuestion, aReply, aSlice, at, aTask, done, MINUTE, NOON } from "./timeline-fixture.ts";

const alpha = { plans: [{ name: "alpha.md", title: "Alpha" }, { name: "beta.md", title: "Beta" }] };
const project = aProject({
  ...alpha,
  slices: [
    aSlice("alpha/1", { state: "merged", mergedAt: at("11:00"), mergePr: 7 }), aSlice("alpha/2", { title: "The second" }), aSlice("alpha/3"),
    aSlice("beta/1", { title: "Another plan" }), aSlice("beta/2", { state: "authorized" }),
  ],
  tasks: [
    aTask("build", { sliceRef: "alpha/2", startedAt: at("11:30") }), done("wait", "11:00", "11:20", { sliceRef: "alpha/3" }),
    aTask("check", { sliceRef: "beta/1", role: "Review", startedAt: at("11:40") }), done("loose", "10:00", "10:10", { sliceRef: null, title: "A loose one" }),
  ],
  reports: [{ sliceRef: "alpha/3", state: "ci", at: Date.parse(at("11:20")) }],
  milestones: [{ kind: "pr-merged", at: at("11:00"), plan: "alpha.md", sliceRef: "alpha/1", prNumber: 7, label: "The first" }],
  activeCount: { coverage: "complete", verified: 2 },
});
const timeline = timelineOf(project, anInbox([]));
const withSources = (sources: Partial<AvailableProject["sources"]>, changes: Partial<AvailableProject> = {}): AvailableProject => ({ ...project, ...changes, sources: { ...project.sources, ...sources } });

test("the overview counts a project, or only the plan that is shown", () => {
  const all = rightNow(project, timeline, anInbox([]), null);
  assert.deepEqual(all.counts, {
    running: { count: 2, isAtLeast: false }, waiting: { count: 1, isAtLeast: false }, inReview: { count: 1, isAtLeast: false }, merged: { count: 1, isAtLeast: false },
  });
  assert.deepEqual(all.gaps, []);
  assert.deepEqual(all.needsAttention.map(({ slice }) => slice.ref), ["alpha/3", "beta/1"]);
  assert.deepEqual(all.latestMerges.map(({ slice }) => slice.ref), ["alpha/1"]);
  const beta = rightNow(project, timeline, anInbox([]), "beta.md");
  assert.deepEqual([beta.counts.running?.count, beta.counts.waiting?.count, beta.counts.merged?.count], [1, 0, 0]);
  assert.deepEqual(beta.needsAttention.map(({ slice }) => slice.ref), ["beta/1"]);
});

test("a count is not complete when something that it rests on is missing, and the overview names that", () => {
  const stale = withSources({ assignments: "stale" }, { activeCount: { coverage: "incomplete", verified: 2 } });
  const now = rightNow(stale, timelineOf(stale, anInbox([])), anInbox([]), null);
  assert.deepEqual(now.gaps, [{ what: "tasks", state: "stale" }]);
  assert.equal(now.counts.running?.isAtLeast, true);
  assert.equal(now.counts.waiting?.isAtLeast, true);
  assert.deepEqual(now.counts.merged, { count: 1, isAtLeast: false }, "what merged comes from the plans");
  assert.deepEqual(rightNow(withSources({ plans: "partial" }), timeline, anInbox([]), null).counts.merged, { count: 1, isAtLeast: true });
  assert.deepEqual(rightNow(withSources({}, { activeCount: { coverage: "incomplete", verified: 2 } }), timeline, anInbox([]), null).gaps, [{ what: "tasks", state: "partial" }]);
  assert.deepEqual(rightNow(project, timeline, null, null).gaps, [{ what: "questions", state: "unavailable" }]);
  assert.deepEqual(gapWords({ what: "tasks", state: "stale" }), "its tasks are out of date");
  assert.equal(gapWords({ what: "plans", state: "partial" }), "its plans were read only in part");
});

test("what nobody could read is unknown, and not zero", () => {
  const none = withSources({ assignments: "unavailable" }, { tasks: [], activeCount: { coverage: "incomplete", verified: 0 } });
  const { counts } = rightNow(none, timelineOf(none, anInbox([])), anInbox([]), null);
  assert.equal(counts.running, null);
  assert.equal(counts.inReview, null);
  assert.equal(countWords(counts.running), "–");
  assert.equal(countWords({ count: 3, isAtLeast: true }), "3+");
  assert.equal(countWords({ count: 3, isAtLeast: false }), "3");
  const planless = withSources({ plans: "unavailable", noPlans: true });
  assert.deepEqual(rightNow(planless, timeline, anInbox([]), null).gaps, [], "a project that surely has no plans misses none");
});

test("a slice's open questions come with what the person can do, the ones that need them first", () => {
  const questions = [
    aQuestion(1, "alpha/2", "11:00"), aQuestion(2, "alpha/2", "11:10", { answerIn: "chat" }), aQuestion(3, "alpha/2", "11:20"),
    aQuestion(4, "alpha/2", "11:30", { revision: 2 }), aQuestion(5, "alpha/3", "11:30"), aQuestion(6, "alpha/2", "11:40", { state: "answered", closedAt: at("11:45") }),
  ];
  const inbox = anInbox(questions, [aReply(1), aReply(4, { state: "outdated" })]);
  const found = openQuestions(inbox, project.id, "alpha/2");
  assert.deepEqual(found.map(({ question, next }) => [question.askedAt, next]), [[at("11:20"), "answer"], [at("11:30"), "answer-again"], [at("11:10"), "chat"], [at("11:00"), "wait"]]);
  assert.deepEqual(openQuestions(inbox, "b".repeat(64), "alpha/2"), []);
  assert.deepEqual(openQuestions(null, project.id, "alpha/2"), []);
});

test("a selection means one thing of the project, and a name that is gone says what it was", () => {
  const pins = milestonesIn(project.milestones, { from: -Infinity, to: Infinity }, null);
  const subject = (selected: Parameters<typeof subjectOf>[0], from: Timeline = timeline) => subjectOf(selected, from, pins);
  const slice = subject("slice:alpha/2");
  assert.ok(slice?.kind === "slice" && slice.node.slice.ref === "alpha/2" && slice.plan.name === "alpha.md");
  const plan = subject("plan:beta.md");
  assert.ok(plan?.kind === "plan" && plan.plan.slices.length === 2);
  const task = subject("task:build");
  assert.ok(task?.kind === "task" && task.slice?.slice.ref === "alpha/2" && task.plan?.name === "alpha.md");
  const loose = subject("task:loose");
  assert.ok(loose?.kind === "task" && loose.slice === null);
  assert.equal(subject("sessions")?.kind, "sessions");
  const pin = subject(`milestone:${pins[0]?.id ?? ""}`);
  assert.ok(pin?.kind === "milestone" && pin.pin.prNumber === 7);
  assert.equal(subject(null), null);
  assert.deepEqual(subject("slice:alpha/9"), { kind: "gone", what: "slice", name: "alpha/9" });
  assert.deepEqual(subject("plan:gone.md"), { kind: "gone", what: "plan", name: "gone.md" });
  assert.deepEqual(subject("task:gone"), { kind: "gone", what: "task", name: null }, "an id says nothing to a person");
  assert.deepEqual(subject("milestone:gone"), { kind: "gone", what: "milestone", name: null });
  assert.deepEqual(subject("sessions", { ...timeline, others: null }), { kind: "gone", what: "sessions", name: null });
});

test("a slice whose only task repeats its title needs no row for it", () => {
  const slice = aSlice("alpha/1", { title: "The title" });
  const same = aTask("a", { title: "The title" });
  assert.equal(foldedTask(slice, [same]), same);
  assert.equal(foldedTask(slice, [same, aTask("b", { title: "The title" })]), null);
  assert.equal(foldedTask(slice, [aTask("a", { title: "Another title" })]), null);
  assert.equal(foldedTask(slice, []), null);
});

test("a phone shows what is being worked on, and of what merged only what the window has", () => {
  const halfHour = { from: NOON - 30 * MINUTE, to: NOON + MINUTE };
  const hours = { from: NOON - 120 * MINUTE, to: NOON + MINUTE };
  const refs = (window: typeof hours) => timeline.plans.flatMap(({ slices }) => slices).filter((node) => isAtWork(node, window)).map(({ slice }) => slice.ref);
  assert.deepEqual(refs(halfHour), ["alpha/2", "alpha/3", "beta/1"]);
  assert.deepEqual(refs(hours), ["alpha/1", "alpha/2", "alpha/3", "beta/1"]);
});

test("a narrow lane says less in its bars", () => {
  const node = timeline.plans[0]?.slices[1];
  assert.ok(node);
  const label = (minutes: number, room?: "narrow") => labelOf(node, piecesOf(node, "status", "")[0] ?? assert.fail(), { from: NOON - minutes * MINUTE, to: NOON }, NOON, room);
  assert.equal(label(60), "Building · 30m");
  assert.equal(label(60, "narrow"), "Building · 30m");
  assert.equal(label(120, "narrow"), "30m");
  assert.equal(label(240, "narrow"), "");
});

test("times say the day only when it is not today's", () => {
  assert.equal(timeWords(NOON - 30 * MINUTE, NOON, "utc"), "11:30");
  assert.equal(timeWords(NOON - 1440 * MINUTE, NOON, "utc"), "Thu 17 Dec, 12:00");
  const span = (from: number, to: number, isOver = false) => spanWords({ from: NOON + from * MINUTE, to: NOON + to * MINUTE }, NOON, "utc", !isOver);
  assert.equal(span(-90, -60), "10:30 to 11:00");
  assert.equal(span(-90, Infinity), "10:30 to now");
  assert.equal(span(-90, Infinity, true), "10:30 to 12:00", "while the server is away, nobody knows about now");
  assert.equal(span(-1500, -1440), "Thu 17 Dec, 11:00 to 12:00");
  assert.equal(span(-1500, -60), "Thu 17 Dec, 11:00 to Fri 18 Dec, 11:00");
});

test("a task says how it stands, and for how long when that is known", () => {
  assert.deepEqual(taskState(aTask("a", { startedAt: at("11:30") }), NOON), { word: "Running", detail: "30m" });
  assert.deepEqual(taskState(done("a", "11:00", "11:20"), NOON), { word: "Finished", detail: "20m" });
  assert.deepEqual(taskState(aTask("a", { state: "failed", startedAt: at("11:00"), endedAt: at("11:10") }), NOON), { word: "Failed", detail: "10m" });
  assert.deepEqual(taskState(aTask("a", { state: "pending" }), NOON), { word: "Queued", detail: null });
  assert.deepEqual(taskState(aTask("a", { startedAt: at("11:00"), evidence: "stale", reportedAt: at("11:15") }), NOON), { word: "Not verified", detail: "last seen 45m ago" });
  assert.deepEqual(taskState(aTask("a", { evidence: "unverified", reportedAt: null }), NOON), { word: "Not verified", detail: null });
});

test("where the address shows every project, the selection names its own", () => {
  const all = withSelection(new URLSearchParams("item=sessions"), "slice:sync/3", "b1");
  assert.equal(all.toString(), "slice=sync%2F3&of=b1");
  assert.equal(selectionIn(all), "slice:sync/3");
  assert.equal(withSelection(all, null).toString(), "");
  assert.equal(withSelection(all, "slice:sync/4").toString(), "slice=sync%2F4");
});

test("the last checkpoint is the latest one, and one without a time comes after every other", () => {
  const notes = (...times: (string | null)[]) => times.map((time, index) => aTask(String(index), { note: `note ${String(index)}`, noteAt: time === null ? null : at(time) }));
  assert.equal(lastNote(notes("01:00", null, "05:00"))?.note, "note 2");
  assert.equal(lastNote(notes(null, "05:00"))?.note, "note 1");
  assert.equal(lastNote(notes("05:00", null, "01:00"))?.note, "note 0");
  assert.equal(lastNote(notes(null, null))?.note, "note 0");
  assert.equal(lastNote([aTask("silent", { noteAt: at("05:00") })]), null);
});
