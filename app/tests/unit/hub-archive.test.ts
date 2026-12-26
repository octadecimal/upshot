import assert from "node:assert/strict";
import { test } from "node:test";

import { archiveApplies, archivedRows, choiceKey, movedRows, ofView, planRow, remember } from "../../client/hub/archive-model.ts";
import { workRow } from "../../client/hub/keep-work.ts";
import type { HubArchived } from "../../shared/hub-items.ts";

const sync: HubArchived = { plan: "sync.md" };
const login: HubArchived = { plan: "login.md" };
const cold: HubArchived = { item: "cold" };
const SYNC = planRow("sync.md");
const LOGIN = planRow("login.md");

test("a plan is known by its file name and an item by its ID, and the two are never mixed up", () => {
  assert.deepEqual([...archivedRows([sync, cold])], [SYNC, workRow("cold")]);
  assert.equal(archivedRows([{ item: "sync.md" }]).has(SYNC), false);
});

test("the timeline leaves a line where something was archived in this view, by whatever window", () => {
  let memory = remember(null, "all", [sync]);
  // What was archived before the view opened has no line.
  assert.deepEqual([...movedRows(memory, false)], []);
  memory = remember(memory, "all", [sync, login]);
  assert.deepEqual([...movedRows(memory, false)], [LOGIN]);
  // Brought back, the row is there again. Archived once more, the line is.
  memory = remember(memory, "all", []);
  assert.deepEqual([...movedRows(memory, false)], []);
  memory = remember(memory, "all", [sync]);
  assert.deepEqual([...movedRows(memory, false)], [SYNC]);
  // Another view starts without lines.
  assert.deepEqual([...movedRows(remember(memory, "plans", [sync]), false)], []);
});

test("the archived view leaves a line where something was brought back, also when it came after the view opened", () => {
  let memory = remember(null, "archived", [sync]);
  memory = remember(memory, "archived", [sync, cold]);
  assert.deepEqual([...movedRows(memory, true)], []);
  memory = remember(memory, "archived", []);
  assert.deepEqual([...movedRows(memory, true)], [SYNC, workRow("cold")]);
});

test("before the first answer nothing counts as archived or moved", () => {
  const memory = remember(null, "all", null);
  assert.deepEqual([...movedRows(memory, false)], []);
  // The first answer is what the view starts from.
  assert.deepEqual([...movedRows(remember(memory, "all", [sync]), false)], []);
});

test("the same answer gives the same memory, so that drawing it again changes nothing", () => {
  const archived = [sync];
  const memory = remember(null, "all", archived);
  assert.equal(remember(memory, "all", archived), memory);
});

test("a view counts what is on its side, and also shows the lines, all in the order given", () => {
  const all = ["a.md", "b.md", "c.md"];
  const archived = archivedRows([{ plan: "a.md" }, { plan: "b.md" }]);
  const lines = new Set([planRow("b.md")]);
  assert.deepEqual(ofView(all, planRow, archived, false, lines), { here: ["c.md"], shown: ["b.md", "c.md"] });
  assert.deepEqual(ofView(all, planRow, archived, true, new Set([planRow("c.md")])), { here: ["a.md", "b.md"], shown: ["a.md", "b.md", "c.md"] });
  // A renamed plan has another file name, so nothing hides it.
  assert.deepEqual(ofView(["renamed.md"], planRow, archived, false, new Set()).here, ["renamed.md"]);
});

test("archiving applies to what is there and not archived, and bringing back to what is archived", () => {
  const archived = [sync];
  const plans = [{ name: "sync.md" }, { name: "login.md" }];
  const items = [{ id: "cold" }];
  const applies = (action: "archive" | "bring-back", what: HubArchived, has: Partial<Parameters<typeof archiveApplies>[1]> = {}) => (
    archiveApplies({ action, what }, { archived, items, plans, ...has }));
  assert.equal(applies("archive", sync), false);
  assert.equal(applies("archive", login), true);
  assert.equal(applies("archive", cold), true);
  assert.equal(applies("bring-back", sync), true);
  assert.equal(applies("bring-back", cold), false);
  // What is gone cannot be archived.
  assert.equal(applies("archive", cold, { items: [] }), false);
  assert.equal(applies("archive", login, { plans: [{ name: "sync.md" }] }), false);
  // Plans that cannot be read are not gone.
  assert.equal(applies("archive", login, { plans: null }), true);
  assert.equal(applies("archive", sync, { plans: null }), false);
});

test("every choice about one one-off has the same key, wherever it was made", () => {
  const archive = choiceKey({ action: "archive", what: cold });
  assert.equal(archive, workRow("cold"));
  assert.equal(choiceKey({ action: "keep", id: "cold" }), archive);
  assert.equal(choiceKey({ action: "forget", id: "cold", isRemoval: true }), archive);
  assert.notEqual(choiceKey({ action: "archive", what: { plan: "cold" } }), archive);
});
