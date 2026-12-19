import assert from "node:assert/strict";
import { test } from "node:test";

import { isSelection, nameIn, selectionIn, withSelection } from "../../client/timeline/selection.ts";

const read = (text: string) => selectionIn(new URLSearchParams(text));
const write = (text: string, selection: Parameters<typeof withSelection>[1]) => withSelection(new URLSearchParams(text), selection).toString();

test("the address holds one selection, a slice under the name that every screen uses", () => {
  assert.equal(read("project=a&slice=sync/3"), "slice:sync/3");
  assert.equal(read("item=task:t-1"), "task:t-1");
  assert.equal(read("item=sessions"), "sessions");
  assert.equal(read("project=a"), null);
  assert.equal(write("project=a&slice=sync/3", "plan:sync.md"), "project=a&item=plan%3Async.md");
  assert.equal(write("project=a&item=sessions", "slice:sync/3"), "project=a&slice=sync%2F3");
  assert.equal(write("project=a&item=sessions&plan=sync.md", null), "project=a&plan=sync.md");
});

test("what the address has that is no selection selects nothing", () => {
  for (const text of ["slice=", "item=", "item=task:", "item=slice:sync/3", "item=window:1", "item=<b>"]) assert.equal(read(text), null, text);
  assert.ok(!isSelection("sync/3"));
  assert.ok(isSelection("slice:sync/3"));
});

test("a name belongs to one kind, also when it has a colon itself", () => {
  assert.equal(nameIn("milestone:pr-merged:12", "milestone"), "pr-merged:12");
  assert.equal(nameIn("milestone:pr-merged:12", "task"), null);
  assert.equal(nameIn("sessions", "plan"), null);
  assert.equal(nameIn(null, "plan"), null);
});
