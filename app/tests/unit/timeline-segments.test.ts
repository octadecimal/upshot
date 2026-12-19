import assert from "node:assert/strict";
import { test } from "node:test";

import type { Slice, Task } from "../../shared/project.ts";
import { isLongWait, type Segment, showsTasks, sliceSegments, stageOf, waitedFor, waitsOf, workedFor } from "../../shared/timeline/index.ts";
import { anInbox, aQuestion, aReply, aSlice, at, aTask, done, MINUTE, NOON } from "./timeline-fixture.ts";

const segments = (slice: Slice, tasks: Task[], assignments: Parameters<typeof sliceSegments>[2] = "available") => sliceSegments(slice, tasks, assignments);
const clock = (time: number) => time === Infinity ? "…" : new Date(time).toISOString().slice(11, 16);
const drawn = (list: readonly Segment[]) => list.map(({ phase, from, to }) => `${phase} ${clock(from)}-${clock(to)}`);
const phases = (list: readonly Segment[]) => list.map(({ phase }) => phase);

test("where tasks overlap, review comes before implementation, planning and a failure", () => {
  const list = segments(aSlice("alpha/1"), [
    done("p", "09:50", "10:05", { role: "Planning" }),
    done("i", "10:00", "10:30"),
    done("r", "10:15", "10:25", { role: "Review" }),
    aTask("f", { state: "failed", startedAt: at("10:20"), endedAt: at("10:40") }),
    // A session never counts as the slice's work, even when it names the slice.
    aTask("s", { role: "Session", source: "t3", startedAt: at("10:45") }),
  ]);
  assert.deepEqual(drawn(list), [
    "planning 09:50-10:00", "implementation 10:00-10:15", "review 10:15-10:25", "implementation 10:25-10:30", "failed 10:30-10:40",
  ]);
  assert.equal(workedFor(list, NOON), 40 * MINUTE, "what failed is not counted as work");
  // It ended with a failure, so it does not wait for anyone.
  assert.equal(waitedFor(list, NOON), 0);
  assert.equal(stageOf(aSlice("alpha/1"), [], list).stage, "failed");
});

test("a slice waits from its last finished task until now, and a long wait stands out", () => {
  const waiting = segments(aSlice("alpha/1"), [done("c", "11:30", "11:40")]);
  assert.deepEqual(drawn(waiting), ["implementation 11:30-11:40", "waiting 11:40-…"]);
  assert.equal(waitedFor(waiting, NOON), 20 * MINUTE);
  assert.ok(isLongWait(waiting, NOON));
  // Less than a quarter of an hour is long when the work before it was shorter.
  const short = segments(aSlice("alpha/1"), [done("c", "11:45", "11:50")]);
  assert.equal(workedFor(short, NOON), 5 * MINUTE);
  assert.ok(isLongWait(short, NOON));
  assert.ok(!isLongWait(segments(aSlice("alpha/1"), [done("c", "11:30", "11:50")]), NOON));
});

test("a slice is only called waiting when what is known of its tasks is current and complete", () => {
  const finished = done("c", "11:00", "11:20");
  assert.ok(phases(segments(aSlice("alpha/1"), [finished])).includes("waiting"));
  const cases: [string, Slice, Task[], Parameters<typeof sliceSegments>[2]][] = [
    ["old assignments", aSlice("alpha/1"), [finished], "stale"],
    ["no assignments", aSlice("alpha/1"), [finished], "unavailable"],
    ["a finished task that nothing verifies", aSlice("alpha/1"), [{ ...finished, evidence: "unverified" }], "available"],
    ["a later task that runs", aSlice("alpha/1"), [finished, aTask("r", { role: "Review", startedAt: at("11:25") })], "available"],
    ["a task that failed without a start", aSlice("alpha/1"), [finished, aTask("f", { state: "failed", endedAt: at("11:30") })], "available"],
    ["a task that was cancelled without any time", aSlice("alpha/1"), [finished, aTask("f", { state: "cancelled" })], "available"],
    ["an earlier task with an old report", aSlice("alpha/1"), [finished, aTask("s", { evidence: "stale", startedAt: at("10:50"), reportedAt: at("11:10") })], "available"],
    ["an earlier task that nothing verifies", aSlice("alpha/1"), [finished, aTask("u", { evidence: "unverified", startedAt: at("10:50") })], "available"],
    ["a task that did not say when it ended", aSlice("alpha/1"), [{ ...finished, endedAt: null }], "available"],
    ["a slice that nobody authorized", aSlice("alpha/1", { state: "proposed" }), [finished], "available"],
    ["a slice that was given up", aSlice("alpha/1", { state: "not kept" }), [finished], "available"],
  ];
  for (const [name, slice, tasks, assignments] of cases) assert.ok(!phases(segments(slice, tasks, assignments)).includes("waiting"), name);
});

test("a merged slice ends at its merge, with the wait before it", () => {
  const tasks = [done("i", "10:00", "10:30"), done("r", "10:30", "10:40", { role: "Review" })];
  const slice = (mergedAt: string | null) => aSlice("alpha/1", { state: "merged", mergedAt, mergePr: 41 });
  assert.deepEqual(drawn(segments(slice(at("11:00")), tasks)), ["implementation 10:00-10:30", "review 10:30-10:40", "waiting 10:40-11:00"]);
  assert.deepEqual(drawn(segments(slice(at("10:40")), tasks)), ["implementation 10:00-10:30", "review 10:30-10:40"], "no wait when the merge followed at once");
  assert.deepEqual(drawn(segments(slice(at("10:35")), [...tasks, done("late", "10:50", "10:55")])), ["implementation 10:00-10:30", "review 10:30-10:35"]);
  assert.deepEqual(drawn(segments(slice(null), tasks)), ["implementation 10:00-10:30", "review 10:30-10:40"], "nobody knows when it merged");
  const old = [done("o", "10:00", "10:20", { evidence: "stale" })];
  assert.deepEqual(drawn(segments(slice(at("11:00")), old, "stale")), ["implementation 10:00-10:20"]);
});

test("a merged slice without recorded tasks is drawn from its start to its merge, or only at its merge", () => {
  const slice = (startedAt: string | null, mergedAt: string | null) => aSlice("alpha/1", { state: "merged", startedAt, mergedAt });
  assert.deepEqual(drawn(segments(slice(at("09:00"), at("10:00")), [])), ["merged 09:00-10:00"]);
  assert.deepEqual(segments(slice(null, at("10:00")), []), []);
  assert.deepEqual(segments(slice(at("09:00"), null), []), []);
  assert.equal(stageOf(slice(null, null), [], []).stage, "merged");
});

test("a slice in progress without a recorded task is drawn from its start until now", () => {
  const list = segments(aSlice("alpha/1", { startedAt: at("11:45") }), []);
  assert.deepEqual(drawn(list), ["in-progress 11:45-…"]);
  assert.equal(list[0]?.isGrowing, false, "nothing says that a task runs");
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
  const stale = segments(aSlice("alpha/1"), [aTask("s", { evidence: "stale", startedAt: at("11:35"), reportedAt: at("11:50") })], "stale");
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
    sliceSegments(slice, tasks, "available", waitsOf(anInbox([aQuestion(1, "alpha/1", "11:40", changes)], replies), "a".repeat(64)).get("alpha/1"));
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
  for (const state of ["superseded", "merged"] as const) assert.deepEqual(sliceSegments(aSlice("alpha/1", { state }), [], "available", waits), [], state);
  const before = sliceSegments(aSlice("alpha/1", { startedAt: at("11:00") }), [], "available", waits);
  assert.deepEqual(drawn(before), ["in-progress 11:00-11:40", "waiting 11:40-…"]);
});

test("a stage says what happens now, and history alone has no current phase", () => {
  const stage = (slice: Slice, tasks: Task[]) => stageOf(slice, tasks, segments(slice, tasks)).stage;
  const finished = done("c", "11:00", "11:20", { evidence: "stale" });
  assert.equal(stage(aSlice("alpha/1", { state: "authorized" }), []), "not-started");
  assert.equal(stage(aSlice("alpha/1", { state: "proposed" }), [finished]), "not-started");
  assert.equal(stage(aSlice("alpha/1"), []), "in-progress");
  assert.equal(stage(aSlice("alpha/1"), [finished]), "in-progress");
  assert.equal(stage(aSlice("alpha/1", { state: "authorized" }), [finished]), "in-progress");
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
