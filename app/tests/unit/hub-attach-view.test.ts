import assert from "node:assert/strict";
import { test } from "node:test";

import { archivedRows } from "../../client/hub/archive-model.ts";
import { attachedByPlan, findPlans, planFacts } from "../../client/hub/attach-model.ts";
import { stillApplies, type WorkChoice } from "../../client/hub/keep-work.ts";
import type { HubActivityItem, HubPlan } from "../../shared/hub.ts";
import type { HubItem } from "../../shared/hub-items.ts";

const AT = "2026-12-01T10:00:00.000Z";
const plan = (name: string, title: string, firstSeenAt: string | null = AT, state: HubPlan["state"] = "active"): HubPlan => (
  { name: `${name}.md`, title, state, startedAt: null, completedAt: null, firstSeenAt, unreadableSlices: 0 });
const item = (id: string, to: string | null, startedAt: string | null = AT): HubItem => (
  { id, title: `Title of ${id}`, type: "Session", startedAt, sessions: [], link: null, declined: null, plan: to });
const activity = (id: string): HubActivityItem => ({ id, title: `Title of ${id}`, role: "Session", startedAt: AT, notFound: null });

const plans = [
  plan("notes", "Early notes", null),
  plan("legacy", "Legacy cache", "2026-12-20T10:00:00.000Z", "superseded"),
  plan("warming", "Incremental cache warming", "2026-12-03T10:00:00.000Z"),
  plan("export", "Telemetry export", "2026-12-04T10:00:00.000Z", "complete"),
];
const found = (words: string, current: string | null = null) => findPlans(plans, words, current).map(({ name }) => name);

test("a plan is found by words of its name in any order, newest first, with replaced ones last", () => {
  assert.deepEqual(found(""), ["export.md", "warming.md", "notes.md", "legacy.md"]);
  assert.deepEqual(found("  WARM cache "), ["warming.md"]);
  assert.deepEqual(found("cache"), ["warming.md", "legacy.md"]);
  // Its file is a name of it too.
  assert.deepEqual(found("legacy"), ["legacy.md"]);
  assert.deepEqual(found("md"), []);
  assert.deepEqual(found("cache nothing"), []);
  assert.deepEqual(found("cache", "warming.md"), ["legacy.md"], "it is attached to that one already");
});

test("a plan in the list says its state, that it is archived, and when it started", () => {
  const now = Date.parse("2026-12-20T12:00:00.000Z");
  const facts = (one: HubPlan | undefined, isArchived = false) => one === undefined ? null : planFacts(one, isArchived, "UTC", now);
  assert.equal(facts(plans[1]), "superseded · Today");
  assert.equal(facts(plans[2]), "active · Dec 3");
  assert.equal(facts(plans[2], true), "active · archived · Dec 3");
  assert.equal(facts(plans[0]), "active · start date unknown");
  assert.equal(facts(plan("old", "Old", "2025-12-03T10:00:00.000Z", null)), "state unknown · Dec 3, 2025");
});

test("a plan lists what is attached to it, newest first, without what is archived", () => {
  const items = [item("undated", "a.md", null), item("old", "a.md"), item("new", "a.md", "2026-12-02T10:00:00.000Z"), item("free", null), item("other", "b.md"), item("hidden", "a.md")];
  const attached = attachedByPlan(items, archivedRows([{ item: "hidden" }, { plan: "b.md" }]));
  assert.deepEqual([...attached].map(([name, own]) => [name, own.map(({ id }) => id)]), [["a.md", ["new", "old", "undated"]], ["b.md", ["other"]]]);
});

test("a choice about a plan applies only while the item is where the person saw it", () => {
  const applies = (choice: Partial<WorkChoice>, items: HubItem[], recent: HubActivityItem[] = [activity("one")]) =>
    stillApplies({ action: "attach", id: "one", was: null, ...choice }, items, recent, true);
  assert.equal(applies({ plan: "a.md" }, [item("one", null)]), true);
  assert.equal(applies({ plan: "a.md" }, [item("one", "b.md")]), false);
  assert.equal(applies({ plan: "a.md" }, [item("one", "a.md")]), true, "another window made the same choice");
  assert.equal(applies({ plan: "a.md" }, []), false);
  // An Undo of a move goes once another window moved it again, and also once it is back already.
  assert.equal(applies({ plan: "a.md", was: "b.md", isUndo: true }, [item("one", "b.md")]), true);
  assert.equal(applies({ plan: "a.md", was: "b.md", isUndo: true }, [item("one", "c.md")]), false);
  assert.equal(applies({ plan: "a.md", was: "b.md", isUndo: true }, [item("one", "a.md")]), false);
  // Going back to recent activity, and a removal, would lose a plan that the page did not show.
  assert.equal(applies({ action: "forget" }, [item("one", "a.md")]), false);
  assert.equal(applies({ action: "forget", was: "a.md" }, [item("one", "a.md")]), true);
  assert.equal(applies({ action: "forget", isRemoval: true }, [item("one", "a.md")], []), false);
  assert.equal(applies({ action: "forget", was: "a.md" }, [item("one", "a.md")], []), false, "without its record that would delete it for good");
  assert.equal(applies({ action: "keep", plan: "a.md" }, []), true);
});
