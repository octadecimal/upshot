import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { type ColorMode, PLAN_HUES, planColors } from "../../client/timeline/colors.ts";
import { legendOf } from "../../client/timeline/legend.ts";
import { cutOf, labelOf, piecesOf } from "../../client/timeline/pieces.ts";
import { axisWords, duration, hintOf, milestoneWords, phasesInWords, quietWords, stageWord, statusDetail, taskStatus, windowWords } from "../../client/timeline/words.ts";
import type { Slice, Task } from "../../shared/project.ts";
import { type SliceNode, timelineOf, viewOf } from "../../shared/timeline/index.ts";
import { anInbox, aProject, aQuestion, aSlice, at, aTask, done, MINUTE, NOON } from "./timeline-fixture.ts";

const halfHour = { from: NOON - 30 * MINUTE, to: NOON + 1.35 * MINUTE };
const hours = { from: NOON - 180 * MINUTE, to: NOON + 8 * MINUTE };

function nodeOf(slice: Slice, tasks: Task[] = [], inbox: Parameters<typeof timelineOf>[1] = null): SliceNode {
  const node = timelineOf(aProject({ plans: [{ name: "alpha.md" }], slices: [slice], tasks }), inbox).plans[0]?.slices[0];
  assert.ok(node);
  return node;
}

const claude = { harness: "claude-code", model: "claude-opus-5-5" };
const codex = { harness: "codex", model: "gpt-5.4" };
const everyPhase = nodeOf(aSlice("alpha/1"), [
  done("p", "09:40", "10:00", { role: "Planning", ...claude }), aTask("f", { state: "failed", startedAt: at("10:00"), endedAt: at("10:10"), ...codex }),
  done("i", "10:10", "11:00", claude), done("r", "11:00", "11:30", { role: "Review", ...codex }),
], anInbox([aQuestion(1, "alpha/1", "11:30")]));
const PLAN = "var(--plan)";
const fills = (node: SliceNode, mode: ColorMode) => piecesOf(node, mode, PLAN).map(({ phase, look, color }) => [phase, look, color]);

test("by status, each phase has its color, and only waiting is striped", () => {
  assert.deepEqual(fills(everyPhase, "status"), [
    ["planning", "solid", "var(--color-sky)"], ["failed", "low", "var(--color-rose)"], ["implementation", "solid", "var(--color-mint)"],
    ["review", "solid", "var(--color-violet)"], ["waiting", "hatched", "var(--color-amber)"],
  ]);
});

test("by model, the color is the provider's, and by plan the plan's, and waiting stays striped amber in both", () => {
  assert.deepEqual(fills(everyPhase, "model"), [
    ["planning", "solid", "var(--color-amber)"], ["failed", "low", "var(--color-rose)"], ["implementation", "solid", "var(--color-amber)"],
    ["review", "solid", "var(--color-sky)"], ["waiting", "hatched", "var(--color-amber)"],
  ]);
  assert.deepEqual(fills(everyPhase, "plan"), [
    ["planning", "solid", PLAN], ["failed", "low", "var(--color-rose)"], ["implementation", "solid", PLAN], ["review", "solid", PLAN], ["waiting", "hatched", "var(--color-amber)"],
  ]);
});

test("by model, a phase in which the provider changed has a part for each", () => {
  const node = nodeOf(aSlice("alpha/1"), [done("a", "11:00", "11:30", claude), aTask("b", { startedAt: at("11:30"), ...codex })]);
  assert.deepEqual(piecesOf(node, "model", PLAN).map(({ color, isFirst, isLast, cap }) => [color, isFirst, isLast, cap]), [["var(--color-amber)", true, false, null], ["var(--color-sky)", false, true, "live"]]);
  assert.equal(piecesOf(node, "status", PLAN).length, 1);
  // A task that says nothing of its model belongs to no provider.
  assert.deepEqual(fills(nodeOf(aSlice("alpha/1"), [aTask("a", { startedAt: at("11:00") })]), "model"), [["implementation", "solid", "var(--color-dim)"]]);
});

test("a merged slice is tinted by status, and a slice without a recorded task is only an outline", () => {
  const merged = nodeOf(aSlice("alpha/1", { state: "merged", mergedAt: at("11:40"), mergePr: 7 }), [done("i", "11:00", "11:30")]);
  assert.deepEqual(fills(merged, "status"), [["implementation", "tinted", "var(--color-merged)"]]);
  assert.deepEqual(fills(merged, "plan")[0], ["implementation", "solid", PLAN]);
  const span = nodeOf(aSlice("alpha/1", { startedAt: at("11:45") }));
  assert.deepEqual(fills(span, "status"), []);
  assert.equal(stageWord(span), "Unknown");
  const queued = nodeOf(aSlice("alpha/1"), [aTask("q", { state: "reserved" })]);
  for (const mode of ["plan", "status", "model"] as const) assert.deepEqual(fills(queued, mode), [["queued", "dashed", "var(--color-sub)"]]);
});

test("only a bar that still grows has a cap, and a quiet one another", () => {
  const caps = (tasks: Task[], inbox?: Parameters<typeof timelineOf>[1]) => piecesOf(nodeOf(aSlice("alpha/1"), tasks, inbox), "status", PLAN).map(({ cap }) => cap);
  const running = aTask("b", { startedAt: at("11:40"), role: "Review" });
  assert.deepEqual(caps([done("a", "11:00", "11:40"), running]), [null, "live"]);
  assert.deepEqual(caps([{ ...running, quietSince: at("11:45") }]), ["quiet"]);
  assert.deepEqual(caps([done("a", "11:00", "11:30")]), [null], "no wait inferred");
  assert.deepEqual(caps([{ ...running, evidence: "stale" }]), [null]);
  assert.deepEqual(caps([running], anInbox([aQuestion(1, "alpha/1", "11:50")])), [null, null]);
});

test("a bar that began before the window, or goes on after it, says so at that end", () => {
  const span = (from: number, to: number) => ({ from: NOON + from * MINUTE, to: NOON + to * MINUTE });
  const cut = (from: number, to: number, window = halfHour) => cutOf(span(from, to), window, NOON);
  assert.equal(cut(-40, -10), "start");
  assert.equal(cut(-20, -10), "");
  assert.equal(cut(-40, Infinity), "start");
  assert.equal(cut(-40, Infinity, span(-30, -10)), "start end");
  for (const [from, to] of [[-50, -40], [-40, -30], [1, 2], [1, Infinity]] as const) assert.equal(cut(from, to), "outside", `${String(from)} to ${String(to)}`);
});

test("the last part of a slice says its phase and how long it takes, and an earlier one its phase when there is room", () => {
  const labels = (node: SliceNode, window = hours) => piecesOf(node, "status", PLAN).map((piece) => labelOf(node, piece, window, NOON));
  assert.deepEqual(labels(everyPhase), ["", "", "Building", "Reviewing", "Waiting on you · 30m"]);
  const short = nodeOf(aSlice("alpha/1"), [done("a", "11:30", "11:57"), aTask("b", { role: "Review", startedAt: at("11:57") })]);
  assert.deepEqual(labels(short, halfHour), ["Building", "Reviewing · 3m"], "a tenth of the window");
  assert.deepEqual(labels(short), ["Building", ""], "too narrow for words");
  const asked = nodeOf(aSlice("alpha/1"), [aTask("a", { startedAt: at("11:00") })], anInbox([aQuestion(1, "alpha/1", "11:40")]));
  assert.equal(labels(asked).at(-1), "Waiting on you · 20m");
  const merged = (mergePr: number | null) => nodeOf(aSlice("alpha/1", { state: "merged", startedAt: at("10:00"), mergedAt: at("11:00"), mergePr }));
  assert.deepEqual([labels(merged(7)), labels(merged(null))], [["Merged · PR #7"], ["Merged"]]);
  assert.deepEqual(labels(nodeOf(aSlice("alpha/1", { startedAt: at("11:00") }))), []);
});

test("every stage has its own words, and the time that belongs to it", () => {
  const words = (node: SliceNode) => [stageWord(node), statusDetail(node, NOON)];
  assert.deepEqual(words(nodeOf(aSlice("alpha/1", { state: "authorized" }))), ["Not started", "–"]);
  assert.deepEqual(words(nodeOf(aSlice("alpha/1"), [aTask("a", { startedAt: at("10:21") })])), ["Building", "1h 39m"]);
  assert.deepEqual(words(nodeOf(aSlice("alpha/1"), [done("a", "11:00", "11:30"), aTask("b", { role: "Review", startedAt: at("11:30") })])), ["Reviewing", "1h 00m"]);
  assert.deepEqual(words(nodeOf(aSlice("alpha/1"), [aTask("a", { state: "failed", startedAt: at("11:00"), endedAt: at("11:30") })])), ["Failed", "30m ago"]);
  assert.deepEqual(words(nodeOf(aSlice("alpha/1", { state: "merged", mergedAt: at("09:00") }))), ["Merged", "3h 00m ago"]);
  assert.deepEqual(words(nodeOf(aSlice("alpha/1", { state: "merged" }))), ["Merged", "–"]);
  assert.deepEqual([stageWord(nodeOf(aSlice("alpha/1", { state: "not kept" }))), stageWord(nodeOf(aSlice("alpha/1", { state: "superseded" })))], ["Not kept", "Superseded"]);
  assert.equal(stageWord(everyPhase), "Waiting on you");
});

test("a slice outside the window says where it is instead of showing nothing", () => {
  const hint = (slice: Slice, tasks: Task[] = [], window = halfHour) => hintOf(nodeOf(slice, tasks), window, NOON);
  assert.deepEqual(hint(aSlice("alpha/1", { state: "merged", startedAt: at("08:00"), mergedAt: at("08:55"), mergePr: 181 })), { side: "start", text: "‹ merged 3h 05m ago · PR #181" });
  assert.deepEqual(hint(aSlice("alpha/1", { state: "authorized" }), [done("a", "08:00", "08:30", { evidence: "stale" })]), { side: "start", text: "‹ Outside this window" });
  const early = { from: NOON - 300 * MINUTE, to: NOON - 270 * MINUTE };
  assert.deepEqual(hint(aSlice("alpha/1"), [aTask("a", { startedAt: at("11:00") })], early), { side: "end", text: "Outside this window ›" });
  assert.deepEqual(hint(aSlice("alpha/1", { state: "authorized" })), { side: "now", text: "Not started" });
  assert.deepEqual(hint(aSlice("alpha/1", { state: "merged", mergePr: 45 })), { side: "now", text: "Merged · PR #45" });
  assert.equal(hint(aSlice("alpha/1"), [aTask("a", { startedAt: at("11:50") })]), null);
  assert.equal(hint(aSlice("alpha/1", { state: "merged", mergedAt: at("11:50") })), null, "its diamond is there");
});

test("a screen reader hears a slice's phases with their times", () => {
  assert.equal(phasesInWords(nodeOf(aSlice("alpha/1"), [done("a", "11:00", "11:30"), aTask("b", { role: "Review", startedAt: at("11:30") })]), "utc"),
    "Building from Fri 18 Dec, 11:00 to 11:30. Reviewing since Fri 18 Dec, 11:30.");
  assert.equal(phasesInWords(nodeOf(aSlice("alpha/1", { state: "authorized" })), "utc"), "");
});

test("a task says how long it worked, or why nobody knows", () => {
  const words = (changes: Partial<Task>) => taskStatus(aTask("a", changes), NOON);
  assert.equal(words({ startedAt: at("11:15") }), "45m");
  assert.equal(words({ state: "completed", startedAt: at("11:15"), endedAt: at("11:20") }), "5m");
  assert.equal(words({ state: "failed", startedAt: at("11:15"), endedAt: at("11:20") }), "Failed · 5m");
  assert.equal(words({ state: "cancelled" }), "Cancelled");
  assert.equal(words({ state: "pending" }), "Queued");
  assert.equal(words({ evidence: "stale", startedAt: at("09:00"), reportedAt: at("10:00") }), "Last seen 2h 00m ago");
  assert.equal(words({ evidence: "unverified", startedAt: at("09:00") }), "Not verified");
});

test("a slice is quiet since its last task fell silent, and not while another one reports", () => {
  const quiet = (id: string, since: string | null) => aTask(id, { startedAt: at("10:00"), quietSince: since === null ? null : at(since) });
  assert.equal(quietWords([quiet("a", "11:00"), quiet("b", "11:20")], NOON), "quiet for 40m");
  assert.equal(quietWords([quiet("a", "11:00"), quiet("b", null)], NOON), null);
  assert.equal(quietWords([done("a", "10:00", "11:00")], NOON), null);
});

test("times and lengths are short and exact", () => {
  assert.deepEqual([0, 59_000, 60_000, 3_599_000, 3_600_000, 65 * MINUTE, 1440 * MINUTE, 1560 * MINUTE].map(duration), ["<1m", "<1m", "1m", "59m", "1h 00m", "1h 05m", "1d 0h", "1d 2h"]);
  const window = (from: number, to: number, isLive = false) => windowWords({ from: NOON + from * MINUTE, to: NOON + to * MINUTE, isLive, notice: null }, NOON, "utc");
  assert.equal(window(-30, 1.35, true), "11:30 – 12:00 · Fri 18 Dec", "a live window ends at now");
  assert.equal(window(-60, -45), "11:00 – 11:15 · Fri 18 Dec");
  assert.equal(window(-1440, 65, true), "Thu 17 Dec, 12:00 – Fri 18 Dec, 12:00");
  assert.equal(window(-2, -1), "11:58:00 – 11:59:00 · Fri 18 Dec");
  const tick = (time: string, step: number, isMidnight = false) => axisWords({ time: Date.parse(time), isMidnight }, step, "utc");
  assert.deepEqual([tick("2026-12-18T11:30:00Z", 5 * MINUTE), tick("2026-12-18T11:30:10Z", 10_000), tick("2026-12-18T00:00:00Z", 180 * MINUTE, true)], ["11:30", "11:30:10", "18 Dec"]);
});

test("a milestone says what happened, to what and when", () => {
  const pin = { id: "x", kind: "pr-merged" as const, at: at("10:32"), time: Date.parse(at("10:32")), plan: "alpha.md", sliceRef: "alpha/1", prNumber: 12, label: "Ignored" };
  assert.equal(milestoneWords({ time: pin.time, items: [pin], primary: pin }, "utc"), "PR #12 merged, alpha/1, Fri 18 Dec, 10:32");
  const finished = { ...pin, kind: "plan-finished" as const, sliceRef: null, prNumber: null };
  assert.equal(milestoneWords({ time: pin.time, items: [pin, finished], primary: finished }, "utc"), "2 milestones: PR #12 merged, alpha/1, Fri 18 Dec, 10:32; Plan finished, alpha.md, Fri 18 Dec, 10:32");
});

test("the legend explains every look that the rows have, in each mode", () => {
  const project = aProject({
    plans: [{ name: "alpha.md", title: "Alpha" }, { name: "beta.md", title: "Beta" }],
    slices: [aSlice("alpha/1"), aSlice("beta/1", { startedAt: at("11:00") })],
    tasks: [aTask("f", { state: "failed", startedAt: at("11:00"), endedAt: at("11:10"), ...codex }), aTask("q", { startedAt: at("11:10"), quietSince: at("11:20"), ...claude }), aTask("s", { role: "Session", sliceRef: null, startedAt: at("11:30") })],
  });
  const shown = viewOf(timelineOf(project, null), { plan: null, showsMerged: true, keep: null });
  const legend = (mode: ColorMode, part = shown) => legendOf(part, mode, planColors(["alpha.md", "beta.md"]), (provider) => provider).map(({ name }) => name);
  const always = ["Waiting", "Merged", "Running now"];
  assert.deepEqual(legend("status"), ["Planning", "Building", "Reviewing", "Unknown", "Failed", "Ad-hoc session", ...always, "Quiet for long"]);
  assert.deepEqual(legend("model"), ["claude", "Not known", "Unknown", "Failed", ...always, "Quiet for long"]);
  assert.deepEqual(legend("plan"), ["Alpha", "Beta", "Unknown", "Failed", "Ad-hoc session", ...always, "Quiet for long"]);
  assert.deepEqual(legend("status", { plans: [], mergedSlices: 0, others: null }), ["Planning", "Building", "Reviewing", ...always]);
});

const css = await readFile(join(import.meta.dirname, "..", "..", "client", "timeline", "timeline.css"), "utf8");
const theme = await readFile(join(import.meta.dirname, "..", "..", "client", "styles.css"), "utf8");

test("plans keep their colors while others come and go, and share none while there are enough", () => {
  const names = Array.from({ length: PLAN_HUES }, (_, index) => `plan-${String(index)}.md`);
  assert.equal(new Set(planColors(names).values()).size, PLAN_HUES);
  assert.deepEqual(planColors(names.toReversed()).get("plan-3.md"), planColors(names).get("plan-3.md"), "their order does not matter");
  assert.equal(planColors([...names, "one-more.md"]).size, PLAN_HUES + 1);
  assert.equal(css.match(/--tl-plan-\d+: #[0-9a-f]{6}/g)?.length, PLAN_HUES);
});

test("the words in a bar stay readable on every fill", () => {
  const hex = (name: string) => [...(new RegExp(`--${name}: #([0-9a-f]{6})`).exec(css + theme)?.[1] ?? "").matchAll(/../g)].map(([part]) => Number.parseInt(part, 16));
  const luminance = (color: number[]) => {
    const [red = 0, green = 0, blue = 0] = color.map((part) => part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const surface = hex("color-surface");
  const ink = luminance(hex("color-on-fill"));
  const strength = Number(/--tl-fill: (\d+)%/.exec(css)?.[1]) / 100;
  for (const name of ["color-silver", "color-sky", "color-mint", "color-violet", "color-rose", "color-amber", "color-dim", ...Array.from({ length: PLAN_HUES }, (_, index) => `tl-plan-${String(index + 1)}`)]) {
    const fill = luminance(hex(name).map((part, index) => part * strength + (surface[index] ?? 0) * (1 - strength)));
    assert.ok((fill + 0.05) / (ink + 0.05) >= 4.5, `${name}: ${((fill + 0.05) / (ink + 0.05)).toFixed(2)}`);
  }
});
