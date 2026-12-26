import assert from "node:assert/strict";
import { test } from "node:test";

import { hubEntryWords, hubTimeline } from "../../client/hub/activity-model.ts";
import { keptWork, menuHints, stillApplies, threadWork } from "../../client/hub/keep-work.ts";
import { hiddenWords } from "../../client/hub/still-open-model.ts";
import type { HubActivityItem } from "../../shared/hub.ts";
import type { HubItem } from "../../shared/hub-items.ts";
import type { HubThread, HubThreads } from "../../shared/hub-threads.ts";

const AT = "2026-12-01T10:00:00.000Z";
const one = "1".repeat(64);
const two = "2".repeat(64);

const activity = (id: string, role: HubActivityItem["role"], ...sessions: string[]): HubActivityItem => (
  { id, title: "Same title", role, startedAt: AT, notFound: null, sessions });
const item = (id: string, type: string, sessions: string[] = [], startedAt: string | null = AT): HubItem => (
  { id, title: "Same title", type, startedAt, sessions, link: null, declined: null, plan: null });
const thread = (key: string): HubThread => ({ key, title: "A thread", state: "answered", startedAt: AT, changedAt: AT, link: null });
const read = (...threads: HubThread[]): HubThreads => ({ state: "read", threads, more: 0 });

const held = (items: HubItem[], recent: HubActivityItem[]) => keptWork(items, recent).oneOffs.map((oneOff) => oneOff.held.map(({ id }) => id));

test("kept activity is found by its ID or by a session, and never by its title", () => {
  assert.deepEqual(held([item("task", "Implementation", [one])], [activity("task", "Implementation", two)]), [["task"]]);
  // The record that named the work is gone, and the bare session stands for it.
  assert.deepEqual(held([item("task", "Implementation", [one])], [activity("session", "Session", one)]), [["session"]]);
  // A session that later got a record of its own.
  assert.deepEqual(held([item("session", "Session", [one])], [activity("task", "Planning", one)]), [["task"]]);
  // One session did two tasks. Keeping one of them leaves the other in recent activity.
  const tasks = [activity("first", "Implementation", one), activity("second", "Review", one)];
  assert.deepEqual(held([item("gone", "Implementation", [one])], tasks), [[]]);
  assert.deepEqual(held([item("session", "Session", [one])], tasks), [[]]);
  assert.deepEqual(keptWork([item("first", "Implementation", [one])], tasks).rest.map(({ id }) => id), ["second"]);
  assert.deepEqual(held([item("other", "Implementation")], [activity("task", "Implementation", one)]), [[]]);
});

test("a thread's row stands for the activity and the one-offs of exactly one of its sessions", () => {
  const rows = [thread(one), thread(two)];
  // "both" ran in two listed threads, so it keeps a row of its own.
  const both = "4".repeat(64);
  rows.push(thread(both));
  const recent = [activity("alone", "Session", one), activity("both", "Review", one, both)];
  const { oneOffs, rest } = keptWork([item("kept", "Session", [two]), item("gone", "Session", ["3".repeat(64)])], recent);
  const work = threadWork(oneOffs, rest, read(...rows), rows);
  assert.deepEqual([...work].map(([key, { activity: kept, oneOffs: own }]) => [key, kept.map(({ id }) => id), own.map(({ item: { id } }) => id)]),
    [[one, ["alone"], []], [two, [], ["kept"]]]);
  // Without a list of threads no row stands for anything.
  assert.equal(threadWork(oneOffs, rest, { state: "off" }, rows).size, 0);
});

test("one-offs have a type of their own, and a row that a choice moved stays until the view changes", () => {
  const { oneOffs } = keptWork([item("kept", "Session"), item("undated", "Session", [], null)], []);
  const recent = [activity("new", "Session")];
  const shown = (type: "plan" | "oneoff" | "activity" | null, stays = new Map<string, true>()) => {
    const { days, undated } = hubTimeline([], recent, type, "UTC", Date.parse(AT), [], [], new Map(), oneOffs, stays);
    return [...days.flatMap(({ items }) => items), ...undated].map(({ key }) => key);
  };
  assert.deepEqual(shown(null), ["work:kept", "work:new", "work:undated"]);
  assert.deepEqual(shown("oneoff"), ["work:kept", "work:undated"]);
  assert.deepEqual(shown("activity"), ["work:new"]);
  assert.deepEqual(shown("activity", new Map([["work:kept", true]])), ["work:kept", "work:new"]);
  assert.deepEqual(shown("oneoff", new Map([["work:new", true]])), ["work:kept", "work:new", "work:undated"]);
  assert.deepEqual(shown("plan"), []);
  assert.equal(hubEntryWords(hubTimeline([], recent, null, "UTC", Date.parse(AT), [], [], new Map(), oneOffs).days[0]?.items ?? []), "1 one-off · 1 recent");
});

test("Still open says how many one-offs it hides", () => {
  assert.equal(hiddenWords(0, 0, 0, 1), "No plans are hidden. 1 one-off is hidden too.");
  assert.equal(hiddenWords(0, 2, 3, 2), "No plans are hidden. 2 one-offs, 2 recent activity items and 3 threads are hidden too.");
});

test("two kept items of one session do not both claim its bare session", () => {
  const bare = [activity("session", "Session", one)];
  // Nothing says which of the two the bare session is, so neither holds it, and it stays in recent activity.
  const items = [item("first", "Implementation", [one]), item("second", "Review", [one])];
  assert.deepEqual(held(items, bare), [[], []]);
  assert.deepEqual(keptWork(items, bare).rest.map(({ id }) => id), ["session"]);
  // One item with two bare sessions does not say which of them it is either.
  assert.deepEqual(held([item("task", "Implementation", [one, two])], [activity("a", "Session", one), activity("b", "Session", two)]), [[]]);
});

test("a choice applies only while it still does what it says", () => {
  const items = [item("kept", "Session")];
  const record = [activity("kept", "Session")];
  const applies = (action: "keep" | "forget", isRemoval: boolean, kept: HubItem[], recent: HubActivityItem[], canRemove = true) =>
    stillApplies({ action, id: "kept", isRemoval }, kept, recent, canRemove);
  assert.equal(applies("forget", false, items, record), true);
  // The record went, so forgetting would delete for good, which only a removal may.
  assert.equal(applies("forget", false, items, []), false);
  assert.equal(applies("forget", true, items, []), true);
  assert.equal(applies("forget", true, items, [], false), false);
  assert.equal(applies("forget", false, [], record), false);
  assert.equal(applies("keep", false, [], record), true);
  assert.equal(applies("keep", false, items, record), false);
  assert.equal(applies("keep", false, [], []), false);
});

test("suggestions use a slice branch or the exact pull of one thread, never titles or competing plans", () => {
  const pull = { host: "github.com", repository: "example/demo", number: 42, state: "merged" as const };
  const first = { ...thread(one), pulls: [pull] };
  const sync = { name: "sync.md", title: "Same title", state: "active" as const, firstSeenAt: AT, startedAt: null, completedAt: null, unreadableSlices: 0 };
  const plans = [sync, { ...sync, name: "old.md" }];
  const slices = [
    { plan: "sync.md", ref: "sync/2a", id: "2a", prs: [{ number: 42, url: null }] },
    { plan: "old.md", ref: "old/1", id: "1", prs: [] },
  ];
  const work = item("task", "Session", [one, two]);
  const record = activity("task", "Session", one);
  const suggest = (branches: string[], list: HubThreads = read(), change: Partial<HubItem> = {}, partial = false, notFound: string | null = null) =>
    keptWork([{ ...work, ...change }], [{ ...record, branches, notFound }], { plans, slices, partial, list, origin: { host: "github.com", repository: "example/demo" } }).oneOffs[0]?.suggestion;
  assert.equal(suggest([]), undefined);
  assert.equal(suggest(["dev/sync-2a"])?.plan.name, sync.name);
  assert.equal(suggest(["not-sync-2a", "sync-2a-extra"]), undefined);
  assert.equal(suggest([], read(first))?.plan.name, sync.name);
  assert.equal(suggest([], read({ ...first, pulls: [{ ...pull, repository: "other/demo" }] })), undefined);
  assert.equal(suggest([], read(first, thread(two))), undefined);
  assert.equal(suggest([], { state: "read", threads: [first], more: 1, moreThreads: [two] }), undefined);
  assert.equal(suggest(["old-1"], read(first)), undefined);
  assert.equal(suggest(["old-1"], read(first), { declined: ["sync.md"] }), undefined);
  assert.equal(suggest(["sync-2a", "old-1"]), undefined);
  assert.equal(suggest(["sync-2a"], read(first))?.reasons.length, 2);
  assert.equal(suggest(["sync-2a"], read(first), {}, true), undefined);
  for (const stated of ["old", "old/9"]) assert.equal(suggest(["sync-2a"], read(first), {}, false, stated), undefined);
  assert.equal(suggest(["sync-2a"], read(), { plan: "old.md" }), undefined);
  assert.equal(suggest(["sync-2a"], read(), { declined: "all" }), undefined);
  assert.equal(suggest(["sync-2a"], read(), { declined: ["sync.md"] }), undefined);
  assert.equal(suggest(["old-1"], read(), { declined: ["sync.md"] })?.plan.name, "old.md");
});

test("an identical answer still applies in another window but is never retried or undone there", () => {
  const answer = { action: "attach" as const, id: "task", plan: null, was: null, suggestions: { before: null, after: ["sync.md"] } };
  const answered = { ...item("task", "Session"), declined: ["sync.md"] };
  assert.ok(stillApplies(answer, [answered], [], true));
  assert.ok(!stillApplies({ ...answer, isUndo: true }, [answered], [], true));
  assert.ok(!stillApplies(answer, [{ ...answered, plan: "sync.md" }], [], true));
  assert.ok(!stillApplies(answer, [{ ...answered, declined: "all" }], [], true));
});

test("Undo of an answer expires when another window changes it", () => {
  const undo = { action: "attach" as const, id: "task", plan: null, was: null, suggestions: { before: ["sync.md"], after: null }, isUndo: true };
  const applies = (declined: HubItem["declined"]) => stillApplies(undo, [{ ...item("task", "Session"), declined }], [], true);
  assert.equal(applies(["sync.md"]), true);
  assert.equal(applies(null), false);
  assert.equal(applies("all"), false);
});

test("choices on a row with several pieces of work tell them apart", () => {
  const work = (title: string, type: string, startedAt: string | null = AT) => ({ title, type, startedAt });
  assert.deepEqual(menuHints([work("A", "Review"), work("B", "Review")], "UTC"), ["A \u00b7 Review", "B \u00b7 Review"]);
  assert.deepEqual(menuHints([work("A", "Review"), work("A", "Planning")], "UTC"), ["A \u00b7 Review", "A \u00b7 Planning"]);
  assert.deepEqual(menuHints([work("A", "Review"), work("A", "Review", null)], "UTC"),
    ["A \u00b7 Review \u00b7 Dec 1, 10:00 AM", "A \u00b7 Review \u00b7 start date unknown"]);
});
