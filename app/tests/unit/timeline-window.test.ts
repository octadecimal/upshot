import assert from "node:assert/strict";
import { test } from "node:test";

import type { AvailableProject } from "../../shared/project.ts";
import {
  cluster, concurrencyIn, earliestIn, LEAD, milestonesIn, modelName, panned, providerOf, type Span, ticksIn, timelineOf, viewOf, windowOf, workIn, zoomedTo,
} from "../../shared/timeline/index.ts";
import { aProject, aSlice, at, aTask, done, MINUTE, NOON } from "./timeline-fixture.ts";

const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const none = { tasks: [], others: [] };
const minutes = ({ from, to }: Span) => [from, to].map((time) => Math.round(time - NOON) / MINUTE);

test("a range ends a little after now, so that the running bars stand clear of the edge", () => {
  for (const [range, length] of [["30m", 30], ["2h", 120], ["6h", 360], ["24h", 1440]] as const) {
    const window = windowOf({ range, custom: null }, NOON, none);
    assert.deepEqual(minutes(window), [-length, Math.round(length * LEAD * MINUTE) / MINUTE]);
    assert.deepEqual([window.isLive, window.notice], [true, null]);
  }
});

test("all of the time starts with the earliest known moment, and has 30 days at most", () => {
  const all = (tasks: number[], others: number[] = []) => windowOf({ range: "all", custom: null }, NOON, { tasks, others });
  assert.equal(all([NOON - DAY, NOON - 6 * HOUR]).from, NOON - DAY);
  assert.equal(all([NOON - HOUR], [NOON - 3 * DAY]).from, NOON - 3 * DAY, "a plan that started before its first task");
  const capped = all([NOON - 76 * DAY, NOON - 36 * DAY, NOON - 30 * MINUTE]);
  assert.equal(capped.from, NOON - 30 * DAY);
  assert.match(capped.notice ?? "", /30 days.*2 older tasks/);
  assert.match(all([], [NOON - 31 * DAY]).notice ?? "", /30 days/);
  const untimed = all([NOON + HOUR]);
  assert.equal(untimed.from, NOON - 30 * MINUTE);
  assert.match(untimed.notice ?? "", /30 minutes/);
});

test("all of the time counts only what the view shows", () => {
  const project = aProject({
    plans: [{ name: "alpha.md" }],
    slices: [aSlice("alpha/1", { state: "merged", authorizedAt: at("01:00"), mergedAt: at("03:00") }), aSlice("alpha/2", { startedAt: at("10:00") })],
    tasks: [done("t", "02:00", "02:30"), done("u", "09:00", "09:30", { sliceRef: "alpha/2" })],
    milestones: [{ kind: "pr-merged", at: at("03:00"), plan: "alpha.md", sliceRef: "alpha/1", prNumber: 1, label: "" }],
  });
  const starts = (showsMerged: boolean) => {
    const view = { plan: null, showsMerged, keep: null };
    const { tasks, others } = earliestIn(project, viewOf(timelineOf(project, null), view), view);
    return [Math.min(...tasks), Math.min(...others)];
  };
  assert.deepEqual(starts(true), [Date.parse(at("02:00")), Date.parse(at("01:00"))]);
  // The diamond of a merge stays on the axis without merged work.
  assert.deepEqual(starts(false), [Date.parse(at("09:00")), Date.parse(at("03:00"))]);
});

test("an own window keeps its place while time passes", () => {
  const custom = { from: NOON - 2 * HOUR, to: NOON - HOUR };
  const window = windowOf({ range: "6h", custom }, NOON, none);
  assert.deepEqual([window.from, window.to, window.isLive], [custom.from, custom.to, false]);
});

test("panning moves the window by half its width, stops at now and is live again there", () => {
  const live = { range: "30m" as const, custom: null };
  const earlier = panned(live, NOON, none, -1);
  assert.ok(earlier);
  assert.deepEqual(minutes(earlier), [-45, -15]);
  const earliest = panned({ ...live, custom: earlier }, NOON, none, -1);
  assert.ok(earliest);
  assert.deepEqual(minutes(earliest), [-60, -30]);
  assert.deepEqual(panned({ ...live, custom: earliest }, NOON, none, 1), earlier);
  assert.equal(panned({ ...live, custom: earlier }, NOON, none, 1), null);
  assert.equal(panned(live, NOON, none, 1), null);
  // A minute later the same press still gets there.
  assert.equal(panned({ ...live, custom: earlier }, NOON + MINUTE, none, 1), null);
  const zoomed = { from: NOON - 50 * MINUTE, to: NOON - 40 * MINUTE };
  assert.deepEqual(minutes(panned({ ...live, custom: zoomed }, NOON, none, 1) ?? zoomed), [-45, -35]);
});

test("a drag zooms to its two ends in any direction, with a minute at least, and never past now", () => {
  const window = { from: 0, to: 120_000 };
  assert.deepEqual(zoomedTo(window, 132_000, 118_800, 120_000), { from: 60_000, to: 120_000 });
  assert.deepEqual(zoomedTo(window, 90_000, 18_000, 120_000), { from: 18_000, to: 90_000 });
  assert.deepEqual(zoomedTo({ from: 0, to: 1_800_000 }, 30_000, 48_000, 1_800_000), { from: 9_000, to: 69_000 });
  assert.deepEqual(zoomedTo({ from: 0, to: 130_000 }, 20_000, 130_000, 100_000), { from: 20_000, to: 100_000 });
});

const UTC = () => 0;
const clocks = (window: Span, offset: (time: number) => number = UTC) => ticksIn(window, offset).map(({ time }) => new Date(time).toISOString().slice(5, 19));

test("ticks stand at round times of the chosen zone and are never crowded", () => {
  assert.deepEqual(clocks({ from: Date.parse("2026-12-18T16:30:00Z"), to: Date.parse("2026-12-18T18:30:00Z") }).slice(0, 3), ["12-18T16:30:00", "12-18T16:45:00", "12-18T17:00:00"]);
  for (const length of [MINUTE, 30 * MINUTE, 2 * HOUR, 6 * HOUR, DAY, 30 * DAY]) {
    const count = ticksIn({ from: NOON - length, to: NOON }, UTC).length;
    assert.ok(count >= 4 && count <= 9, `${String(length / MINUTE)} minutes: ${String(count)} ticks`);
  }
  // Half an hour east of a whole hour, a tick at local midnight is at half past in UTC.
  const india = (5 * 60 + 30) * MINUTE;
  const local = ticksIn({ from: NOON - DAY, to: NOON }, () => india);
  assert.ok(local.every(({ time }) => (time + india) % (3 * HOUR) === 0));
  assert.deepEqual(local.filter(({ isMidnight }) => isMidnight).map(({ time }) => (time + india) % DAY), [0]);
});

test("ticks follow the clock through a change to summer time", () => {
  const change = Date.parse("2026-03-29T01:00:00Z");
  const berlin = (time: number) => (time < change ? 1 : 2) * HOUR;
  const list = ticksIn({ from: change - 12 * HOUR, to: change + 12 * HOUR }, berlin);
  assert.equal(list.length, 9, "from 15:00 to 15:00 a day later");
  assert.ok(list.every(({ time }) => (time + berlin(time)) % (3 * HOUR) === 0));
});

test("concurrency counts work side by side in half-open steps", () => {
  const work = [[-10, 5], [5, 25], [25, 30], [30, 61], [35, 55], [60, 90], [60, 61], [90, 100], [120, 150], [40, 40]].map(([from = 0, to = 0]) => ({ from, to }));
  assert.deepEqual(concurrencyIn(work, { from: 0, to: 120 }, 120, 4), { counts: [1, 2, 3, 1], peak: 3 });
  const empty = concurrencyIn([], { from: 0, to: 120 }, 120);
  assert.deepEqual([empty.counts.length, empty.peak], [48, 0]);
  // What runs is counted until the last moment that is known, and nothing is known after it.
  assert.deepEqual(concurrencyIn([{ from: 10, to: Infinity }], { from: 0, to: 120 }, 80, 4).counts, [1, 1, 1, 1]);
  assert.deepEqual(concurrencyIn([{ from: 10, to: Infinity }], { from: 100, to: 120 }, 80, 4).counts, [0, 0, 0, 0]);
});

test("work counts tasks and sessions that are known to have run, for what the view shows", () => {
  const project: AvailableProject = aProject({
    plans: [{ name: "alpha.md" }, { name: "done.md", state: "complete" }],
    slices: [aSlice("alpha/1", { state: "merged" }), aSlice("alpha/2"), aSlice("done/1", { state: "merged" })],
    tasks: [
      aTask("pre", { state: "pending", sliceRef: "alpha/2", startedAt: at("11:00") }),
      aTask("reserved", { state: "reserved", sliceRef: "alpha/2", startedAt: at("11:00") }),
      aTask("active", { sliceRef: "alpha/2", startedAt: at("11:30") }), done("merged", "10:00", "10:30"),
      aTask("failed", { sliceRef: "alpha/2", state: "failed", startedAt: at("11:00"), endedAt: at("11:10") }),
      aTask("stale", { sliceRef: "alpha/2", evidence: "stale", startedAt: at("11:05"), reportedAt: at("11:20") }),
      aTask("unverified", { sliceRef: "alpha/2", evidence: "unverified", startedAt: at("11:40") }),
      done("unverified-done", "10:15", "10:25", { sliceRef: "alpha/2", evidence: "unverified" }), aTask("untimed", { sliceRef: "alpha/2" }),
      done("complete", "09:00", "09:30", { sliceRef: "done/1" }), aTask("session", { role: "Session", sliceRef: null, startedAt: at("11:45") }),
    ],
  });
  const starts = (plan: string | null, showsMerged: boolean) => {
    const view = { plan, showsMerged, keep: null };
    return workIn(viewOf(timelineOf(project, null), view)).map(({ from }) => new Date(from).toISOString().slice(11, 16)).sort();
  };
  assert.deepEqual(starts(null, true), ["09:00", "10:00", "11:00", "11:05", "11:30", "11:45"]);
  assert.deepEqual(starts(null, false), ["11:00", "11:05", "11:30", "11:45"]);
  assert.deepEqual(starts("alpha.md", true), ["10:00", "11:00", "11:05", "11:30"]);
});

const milestone = (kind: AvailableProject["milestones"][number]["kind"], clock: string, plan: string, id: string | null, prNumber: number | null = null) =>
  ({ kind, at: at(clock), plan: `${plan}.md`, sliceRef: id === null ? null : `${plan}/${id}`, prNumber, label: `${kind} ${plan}` });
const MILESTONES = [
  milestone("pr-opened", "09:00", "alpha", "1", 12), milestone("ci-green", "10:00", "alpha", "1", 12), milestone("pr-merged", "11:00", "alpha", "1", 12),
  milestone("plan-finished", "11:03", "alpha", null), milestone("pr-opened", "10:30", "beta", "1", 15), milestone("pr-merged", "07:00", "alpha", "0", 9),
];

test("the axis has the milestones inside the window, in order, of the chosen plan", () => {
  const window = { from: Date.parse(at("08:00")), to: NOON };
  const kinds = (plan: string | null) => milestonesIn(MILESTONES, window, plan).map(({ kind, at: when }) => `${when.slice(11, 16)} ${kind}`);
  assert.deepEqual(kinds(null), ["09:00 pr-opened", "10:00 ci-green", "10:30 pr-opened", "11:00 pr-merged", "11:03 plan-finished"]);
  assert.deepEqual(kinds("beta.md"), ["10:30 pr-opened"]);
  assert.equal(new Set(milestonesIn(MILESTONES, window, null).map(({ id }) => id)).size, 5);
});

test("milestones that stand too close become one mark, which names the most important of them", () => {
  const window = { from: Date.parse(at("08:00")), to: NOON };
  const clusters = cluster(milestonesIn(MILESTONES, window, "alpha.md"), window);
  assert.deepEqual(clusters.map(({ items, primary }) => [items.length, primary.kind]), [[1, "pr-opened"], [1, "ci-green"], [2, "plan-finished"]]);
  assert.equal(clusters[2]?.time, (Date.parse(at("11:00")) + Date.parse(at("11:03"))) / 2);
});

test("a task's provider follows from what it says of itself, and a model has one readable name", () => {
  const provider = (fields: Partial<Parameters<typeof providerOf>[0]>) => providerOf({ poolIds: [], harness: null, subscription: null, model: null, source: null, ...fields });
  assert.equal(provider({ model: "openai:gpt-5.4" }), "codex");
  assert.equal(provider({ model: "Sol" }), "codex");
  assert.equal(provider({ model: "claude-opus-5-5" }), "claude");
  assert.equal(provider({ model: "gemini-4-neon" }), "antigravity");
  assert.equal(provider({ harness: "claude-code", model: "gpt-5.4" }), "claude", "the program that ran it comes first");
  assert.equal(provider({ poolIds: ["claude-subscription:max"] }), "claude");
  assert.equal(provider({ source: "antigravity-hook" }), "antigravity", "the hook that saw it, when nothing else is known");
  assert.equal(provider({ harness: "T3", source: "claude-hook" }), "claude");
  assert.equal(provider({ model: "gpt-5.4", source: "claude-hook" }), "codex", "the hook comes last");
  assert.equal(provider({ source: "t3" }), "other");
  assert.equal(provider({ poolIds: ["codex-chatgpt:demo:codex"] }), "codex");
  assert.equal(provider({ poolIds: ["antigravity:acct-a:gemini"] }), "antigravity");
  assert.equal(provider({ harness: "Claude Code", model: "custom-model" }), "claude");
  assert.equal(provider({ model: "solution" }), "other");
  assert.equal(provider({ model: "local-runner" }), "other");
  assert.equal(provider({}), "other");
  const names = ["openai:gpt-5.4", "gpt-5-4-mini", "anthropic:claude-opus-5-5-20260501", "claude-opus-5-5", "gemini-4-neon", "Opus 5.5", "sol", "gpt-5-4-codex", "Gemini 4 Neon", "o3-mini"].map(modelName);
  assert.deepEqual(names, ["GPT-5.4", "GPT-5.4 Mini", "Claude Opus 5.5", "Claude Opus 5.5", "Gemini 4 Neon", "Opus 5.5", "Sol", "GPT-5.4 Codex", "Gemini 4 Neon", "O3 Mini"]);
});
