import assert from "node:assert/strict";
import { test } from "node:test";

import { alreadyHere, type Known } from "../../client/hub/already-here.ts";
import { withoutThreadRows } from "../../client/hub/same-session.ts";
import { harborActivity } from "../../demo/hub-activity.ts";
import { inventedThreads } from "../../demo/hub-threads.ts";
import { idOf } from "../../demo/project.ts";
import { t3SessionKey } from "../../server/library/index.ts";
import { shownThreads } from "../../server/t3-threads/reader.ts";
import type { HubActivityItem } from "../../shared/hub.ts";
import type { HubThread, HubThreads } from "../../shared/hub-threads.ts";

const plan = (title: string, time: string | null = null): Known => ({ kind: "plan", key: title, title, time });

test("what is already here shares words with the text: at most three, the closest and then the newest first", () => {
  const known = [
    plan("Hub view", "2026-12-23T10:00:00.000Z"), plan("Thread titles", "2026-12-15T10:00:00.000Z"),
    plan("The Hub shows a start date", "2026-12-01T10:00:00.000Z"), plan("A phone layout for the Hub", "2026-12-24T10:00:00.000Z"),
    plan("Receiver feeds"),
  ];
  assert.deepEqual(alreadyHere("The hub shows the wrong DATE\non a thread", known).map(({ title }) => title),
    ["The Hub shows a start date", "A phone layout for the Hub", "Hub view"]);
  assert.deepEqual(alreadyHere("the and for with that", known), [], "common words say nothing");
  assert.deepEqual(alreadyHere("hubs", known), [], "a part of a word is not the word");
  assert.deepEqual(alreadyHere("", known), []);
  assert.deepEqual(alreadyHere("ウェブ サーバー", [plan("ウェブの設定"), plan("別の話")]).map(({ title }) => title), ["ウェブの設定"]);
});

const key = (name: string) => t3SessionKey(name);
const thread = (name: string): HubThread => ({ key: key(name), title: name, state: "answered", startedAt: "2026-12-20T12:00:00.000Z", changedAt: "2026-12-20T12:00:00.000Z", link: null });
const item = (id: string, sessions?: string[]): HubActivityItem => ({ id, title: id, role: "Session", startedAt: null, notFound: null, ...(sessions === undefined ? {} : { sessions: sessions.map(key) }) });
const list: Extract<HubThreads, { state: "read" }> = { state: "read", threads: [thread("one"), thread("two")], more: 1, moreThreads: [key("old")] };

test("a thread's row stands for an activity item only when exactly one listed thread matches it", () => {
  const items = [
    item("no hash"), item("no match", ["elsewhere"]), item("one", ["one"]), item("one of two hashes", ["elsewhere", "two"]),
    item("several", ["one", "two"]), item("one shown and one older", ["one", "old"]), item("only an older one", ["old"]),
  ];
  assert.deepEqual(withoutThreadRows(items, list, list.threads).map(({ id }) => id), ["no hash", "no match", "several", "one shown and one older", "only an older one"]);
  assert.deepEqual(withoutThreadRows(items, list, [...list.threads, thread("old"), thread("elsewhere")]).map(({ id }) => id),
    ["no hash", "one of two hashes", "several", "one shown and one older"], "an older thread with a draft has a row too");
  for (const none of [null, { state: "off" }, { state: "closed" }] as const) assert.equal(withoutThreadRows(items, none, []), items);
});

test("the list names the threads that it does not show, so that a session with one of them keeps its row", () => {
  const listed = Array.from({ length: 52 }, (_none, index) => ({ id: String(index), projectId: "p", environmentId: "e", thread: thread(String(index)) }));
  const shown = shownThreads(listed);
  assert.deepEqual([shown.threads.length, shown.more, shown.moreThreads], [50, 2, [key("50"), key("51")]]);
  assert.equal("moreThreads" in shownThreads(listed.slice(0, 3)), false);
});

test("the demo's activity names sessions that are invented threads of Harbor", () => {
  const harbor = idOf(0xa4);
  const rows = inventedThreads({ list: harbor }, 0);
  assert.ok(Array.isArray(rows));
  const keys = new Set(rows.map((row: { threadId: string }) => t3SessionKey(row.threadId)));
  const sessions = harborActivity(0).items.flatMap((one) => one.sessions ?? []);
  assert.equal(sessions.length, 3);
  assert.deepEqual(sessions.filter((session) => !keys.has(session)), []);
});
