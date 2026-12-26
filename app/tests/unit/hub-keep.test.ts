import assert from "node:assert/strict";
import { test } from "node:test";

import { hubEntryWords, hubTimeline } from "../../client/hub/activity-model.ts";
import { keptWork, threadWork } from "../../client/hub/keep-work.ts";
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
  { id, title: "Same title", type, startedAt, sessions, link: null });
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
