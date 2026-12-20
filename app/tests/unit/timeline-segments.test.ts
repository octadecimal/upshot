import assert from "node:assert/strict";
import { test } from "node:test";

import type { Slice, Task } from "../../shared/project.ts";
import { currentStage, isLongWait, timelineOf, type Segment, showsTasks, sliceSegments, stageOf, waitedFor, waitsOf, workedFor } from "../../shared/timeline/index.ts";
import { anInbox, aQuestion, aReply, aSlice, aProject, at, aTask, done, MINUTE, NOON } from "./timeline-fixture.ts";

const segments = sliceSegments;
const clock = (time: number) => time === Infinity ? "…" : new Date(time).toISOString().slice(11, 16);
const drawn = (list: readonly Segment[]) => list.map(({ phase, from, to }) => `${phase} ${clock(from)}-${clock(to)}`);
const phases = (list: readonly Segment[]) => list.map(({ phase }) => phase);

test("where tasks overlap, implementation comes before review, planning and a failure", () => {
  const list = segments(aSlice("alpha/1"), [
    done("p", "09:50", "10:05", { role: "Planning" }),
    done("i", "10:00", "10:30"),
    done("r", "10:15", "10:25", { role: "Review" }),
    aTask("f", { state: "failed", startedAt: at("10:20"), endedAt: at("10:40") }),
    // A session never counts as the slice's work, even when it names the slice.
    aTask("s", { role: "Session", source: "t3", startedAt: at("10:45") }),
  ]);
  assert.deepEqual(drawn(list), [
    "planning 09:50-10:00", "implementation 10:00-10:30", "failed 10:30-10:40",
  ]);
  assert.equal(workedFor(list, NOON), 40 * MINUTE, "what failed is not counted as work");
  // It ended with a failure, so it does not wait for anyone.
  assert.equal(waitedFor(list, NOON), 0);
  assert.equal(stageOf(aSlice("alpha/1"), [], list).stage, "failed");
});

test("a slice waits after a report, and a long wait stands out", () => {
  const wait = (from: string, to: string) => sliceSegments(aSlice("alpha/1"), [done("c", from, to)], [], [
    { sliceRef: "alpha/1", state: "ci", at: Date.parse(at(to)) },
  ]);
  const waiting = wait("11:30", "11:40");
  assert.deepEqual(drawn(waiting), ["implementation 11:30-11:40", "waiting 11:40-…"]);
  assert.equal(waitedFor(waiting, NOON), 20 * MINUTE);
  assert.ok(isLongWait(waiting, NOON));
  // Less than a quarter of an hour is long when the work before it was shorter.
  const short = wait("11:45", "11:50");
  assert.equal(workedFor(short, NOON), 5 * MINUTE);
  assert.ok(isLongWait(short, NOON));
  assert.ok(!isLongWait(wait("11:30", "11:50"), NOON));
});

test("a gap never implies a wait", () => {
  const finished = done("c", "11:00", "11:20");
  assert.ok(!phases(segments(aSlice("alpha/1"), [finished])).includes("waiting"));
  assert.deepEqual(drawn(segments(aSlice("alpha/1"), [finished, done("b", "11:30", "11:40")])),
    ["implementation 11:00-11:20", "implementation 11:30-11:40"]);
});

test("a ten minute queue ends when work starts and overlaps count only once", () => {
  const slice = aSlice("alpha/1");
  const tasks = [
    aTask("b", { startedAt: at("11:55") }), aTask("b2", { startedAt: at("11:56") }),
    aTask("r", { role: "Review", startedAt: at("11:57") }),
  ];
  const list = sliceSegments(slice, tasks, [], [{ sliceRef: slice.ref, state: "queued", at: Date.parse(at("11:45")) }]);
  assert.deepEqual(drawn(list), ["queued 11:45-11:55", "implementation 11:55-…"]);
  assert.equal(workedFor(list, NOON), 5 * MINUTE);
  assert.equal(stageOf(slice, tasks, list).stage, "implementation");
});

test("a merge ends an explicit wait at the Git milestone", () => {
  const slice = aSlice("alpha/1", { state: "merged", mergedAt: at("11:40") });
  const list = sliceSegments(slice, [], [], [{ sliceRef: slice.ref, state: "approval", at: Date.parse(at("11:10")) }]);
  assert.deepEqual(drawn(list), ["waiting 11:10-11:40"]);
  assert.equal(stageOf(slice, [], list).stage, "merged");
});

test("a merged slice ends at its merge, without inventing a wait", () => {
  const tasks = [done("i", "10:00", "10:30"), done("r", "10:30", "10:40", { role: "Review" })];
  const slice = (mergedAt: string | null) => aSlice("alpha/1", { state: "merged", mergedAt, mergePr: 41 });
  assert.deepEqual(drawn(segments(slice(at("11:00")), tasks)), ["implementation 10:00-10:30", "review 10:30-10:40"]);
  assert.deepEqual(drawn(segments(slice(at("10:40")), tasks)), ["implementation 10:00-10:30", "review 10:30-10:40"], "no wait when the merge followed at once");
  assert.deepEqual(drawn(segments(slice(at("10:35")), [...tasks, done("late", "10:50", "10:55")])), ["implementation 10:00-10:30", "review 10:30-10:35"]);
  assert.deepEqual(drawn(segments(slice(null), tasks)), ["implementation 10:00-10:30", "review 10:30-10:40"], "nobody knows when it merged");
  const old = [done("o", "10:00", "10:20", { evidence: "stale" })];
  assert.deepEqual(drawn(segments(slice(at("11:00")), old)), ["implementation 10:00-10:20"]);
});

test("a merged slice without recorded tasks is drawn from its start to its merge, or only at its merge", () => {
  const slice = (startedAt: string | null, mergedAt: string | null) => aSlice("alpha/1", { state: "merged", startedAt, mergedAt });
  assert.deepEqual(drawn(segments(slice(at("09:00"), at("10:00")), [])), ["merged 09:00-10:00"]);
  assert.deepEqual(segments(slice(null, at("10:00")), []), []);
  assert.deepEqual(segments(slice(at("09:00"), null), []), []);
  assert.equal(stageOf(slice(null, null), [], []).stage, "merged");
});

test("a slice in progress without a recorded task has no timed bar", () => {
  const list = segments(aSlice("alpha/1", { startedAt: at("11:45") }), []);
  assert.deepEqual(drawn(list), []);
  assert.equal(workedFor(list, NOON), 0);
  assert.deepEqual(segments(aSlice("alpha/1"), []), [], "without a start there is nothing to draw");
  assert.deepEqual(segments(aSlice("alpha/1", { state: "authorized", startedAt: at("11:45") }), []), []);
  // A recorded task says more than the start of the slice.
  const worked = segments(aSlice("alpha/1", { startedAt: at("11:30") }), [aTask("t", { startedAt: at("11:40") })]);
  assert.deepEqual(drawn(worked), ["implementation 11:40-…"]);
  assert.equal(worked[0]?.isGrowing, true);
});

test("one phase stays one segment while its tasks and models change", () => {
  const [only, ...others] = segments(aSlice("alpha/1"), [
    done("a", "11:00", "11:30", { model: "claude-opus-5-5", harness: "claude-code" }),
    aTask("b", { startedAt: at("11:20"), model: "gpt-5.4", harness: "codex" }),
  ]);
  assert.deepEqual(others, []);
  assert.deepEqual(only?.runs.map(({ provider, model, taskIds, from, to }) => [provider, model, taskIds, clock(from), clock(to)]), [
    ["claude", "claude-opus-5-5", ["a"], "11:00", "11:20"], ["codex", "gpt-5.4", ["b"], "11:20", "…"],
  ]);
  assert.ok(only.isGrowing);
});

test("a task with an old report ends at that report, and one that nothing verifies is not drawn", () => {
  const stale = segments(aSlice("alpha/1"), [aTask("s", { evidence: "stale", startedAt: at("11:35"), reportedAt: at("11:50") })]);
  assert.deepEqual(drawn(stale), ["implementation 11:35-11:50"]);
  assert.equal(stale[0]?.isGrowing, false);
  assert.deepEqual(segments(aSlice("alpha/1", { state: "authorized" }), [aTask("u", { evidence: "unverified", startedAt: at("11:45") })]), []);
});

test("a running segment is quiet only when every task in it is", () => {
  const quiet = aTask("q", { startedAt: at("11:00"), quietSince: at("11:20") });
  const isQuiet = (tasks: Task[]) => segments(aSlice("alpha/1"), tasks).at(-1)?.isQuiet;
  assert.equal(isQuiet([quiet]), true);
  assert.equal(isQuiet([quiet, aTask("w", { startedAt: at("11:10") })]), false);
  assert.equal(isQuiet([quiet, done("d", "11:10", "11:30")]), true);
});

test("a slice with an open question waits from when it was asked, and the words say on whom", () => {
  const slice = aSlice("alpha/1", { startedAt: at("11:00") });
  const tasks = [aTask("t", { startedAt: at("11:10") })];
  const ask = (changes = {}, replies: Parameters<typeof anInbox>[1] = []) =>
    sliceSegments(slice, tasks, waitsOf(anInbox([aQuestion(1, "alpha/1", "11:40", changes)], replies), "a".repeat(64)).get("alpha/1"));
  const open = ask();
  assert.deepEqual(drawn(open), ["implementation 11:10-11:40", "waiting 11:40-…"]);
  assert.deepEqual(stageOf(slice, tasks, open), { stage: "waiting", since: Date.parse(at("11:40")), waitsFor: "you" });
  const replied = ask({}, [aReply(1)]);
  assert.deepEqual([replied.at(-1)?.phase, replied.at(-1)?.waitsFor], ["waiting", "reply"]);
  // The question changed after the reply, so it needs the person again.
  assert.equal(ask({ revision: 2 }, [aReply(1, { state: "outdated" })]).at(-1)?.waitsFor, "you");
  const pickedUp = ask({ state: "answered", closedAt: at("11:50") }, [aReply(1, { state: "picked-up", pickedUpAt: at("11:50") })]);
  assert.deepEqual(drawn(pickedUp), ["implementation 11:10-11:40", "waiting 11:40-11:50", "implementation 11:50-…"]);
  assert.equal(stageOf(slice, tasks, pickedUp).stage, "implementation");
});

test("a question without a slice, of another project, or on a finished slice makes nothing wait", () => {
  assert.equal(waitsOf(anInbox([aQuestion(1, null, "11:40")]), "a".repeat(64)).size, 0);
  assert.equal(waitsOf(anInbox([aQuestion(1, "alpha/1", "11:40")]), "b".repeat(64)).size, 0);
  assert.equal(waitsOf(null, "a".repeat(64)).size, 0);
  const waits = waitsOf(anInbox([aQuestion(1, "alpha/1", "11:40")]), "a".repeat(64)).get("alpha/1");
  for (const state of ["superseded", "merged"] as const) assert.deepEqual(sliceSegments(aSlice("alpha/1", { state }), [], waits), [], state);
  const before = sliceSegments(aSlice("alpha/1", { startedAt: at("11:00") }), [], waits);
  assert.deepEqual(drawn(before), ["waiting 11:40-…"]);
});

test("a stage says what happens now, and history alone has no current phase", () => {
  const stage = (slice: Slice, tasks: Task[]) => stageOf(slice, tasks, segments(slice, tasks)).stage;
  const finished = done("c", "11:00", "11:20", { evidence: "stale" });
  assert.equal(stage(aSlice("alpha/1", { state: "authorized" }), []), "not-started");
  assert.equal(stage(aSlice("alpha/1", { state: "proposed" }), [finished]), "not-started");
  assert.equal(stage(aSlice("alpha/1"), []), "unknown");
  assert.equal(stage(aSlice("alpha/1"), [finished]), "unknown");
  assert.equal(stage(aSlice("alpha/1", { state: "authorized" }), [finished]), "unknown");
  assert.equal(stage(aSlice("alpha/1"), [aTask("p", { role: "Planning", startedAt: at("11:54") })]), "planning");
  assert.equal(stage(aSlice("alpha/1"), [aTask("r", { role: "Review" })]), "review", "it runs, though nobody knows since when");
  assert.equal(stage(aSlice("alpha/1", { state: "merged" }), [aTask("r")]), "merged");
  for (const state of ["not kept", "superseded"] as const) assert.equal(stage(aSlice("alpha/1", { state }), []), "closed");
});

test("a slice shows task rows for several tasks, or for one with a title of its own", () => {
  const slice = aSlice("alpha/1", { title: "Search" });
  assert.equal(showsTasks(slice, []), false);
  assert.equal(showsTasks(slice, [aTask("a", { title: "Search" })]), false);
  assert.equal(showsTasks(slice, [aTask("a", { title: "Search" }), aTask("s", { role: "Session", title: "Chat" })]), false);
  assert.equal(showsTasks(slice, [aTask("a", { title: "Replay tests" })]), true);
  assert.equal(showsTasks(slice, [aTask("a", { title: "Search" }), aTask("b", { title: "Search" })]), true);
});

test("a retry on another task supersedes failure, regardless of array order", () => {
  const slice = aSlice("alpha/1");
  const first = done("first", "10:00", "10:05", { state: "failed" });
  const second = done("second", "10:15", "10:25");
  for (const tasks of [[first, second], [second, first]]) {
    assert.equal(stageOf(slice, tasks, segments(slice, tasks)).stage, "unknown");
  }
});

test("only verified reservations supply queue time and waiting pauses a pending queue", () => {
  const slice = aSlice("alpha/1");
  const pending = aTask("pending", { state: "pending", queuedAt: at("11:00"), reportedAt: at("11:15") });
  for (const state of ["pending", "reserved", "completed"] as const) {
    assert.deepEqual(segments(slice, [{ ...pending, state, evidence: "unverified" }]), []);
  }
  const list = segments(slice, [pending], [], [
    { sliceRef: slice.ref, state: "dependency", at: Date.parse(at("11:05")) },
    { sliceRef: slice.ref, state: "resumed", at: Date.parse(at("11:10")) },
  ]);
  assert.deepEqual(drawn(list), ["queued 11:00-11:05", "waiting 11:05-11:10", "queued 11:10-…"]);
  assert.equal(stageOf(slice, [pending], list).stage, "queued");
});

test("inbox waits keep precedence over a concurrently reported machine phase", () => {
  const slice = aSlice("alpha/1");
  const project = aProject({ slices: [slice], plans: [{ name: slice.plan }],
    tasks: [aTask("remote", { sliceRef: slice.ref, startedAt: at("11:20"), machine: "Laptop", machineGroup: "remote" })],
    sharing: { localOnly: false, receiver: null, sources: [], waits: [] } });
  const question = aQuestion(1, slice.ref, "11:40");
  const stage = (inbox: ReturnType<typeof anInbox>) => timelineOf(project, inbox).plans[0]?.slices[0]?.waitsFor;
  assert.equal(stage(anInbox([question])), "you");
  assert.equal(stage(anInbox([question], [aReply(1, { sentAt: at("11:45") })])), "reply");
});

test("a project with pending sharing keeps a coordinator's local CI wait", () => {
  const slice = aSlice("alpha/1");
  const project = aProject({ slices: [slice], reports: [{ sliceRef: slice.ref, state: "ci", at: Date.parse(at("11:40")) }],
    sharing: { localOnly: false, receiver: null, sources: [{ name: "Laptop", status: "pending", lastContact: null }], waits: [] } });
  assert.equal(currentStage(project, slice).waitsFor, "ci");
});
