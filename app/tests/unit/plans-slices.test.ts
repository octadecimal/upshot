import assert from "node:assert/strict";
import { test } from "node:test";

import { boardLanes, defaultSlice, filterSlices, planProgress, sliceStatus } from "../../client/plans/slices.ts";
import { richPlans, slice } from "./plans-fixture.ts";

/* Ported from `tests/slice-view.test.mjs`, which tests the 3.x views. */

const refs = (slices: readonly { ref: string }[]) => slices.map(({ ref }) => ref);
const open = { plan: null, showsMerged: false, status: null, query: "" };

test("each plan's progress counts its slices by state", () => {
  const progress = planProgress(richPlans());
  assert.deepEqual(progress.map(({ name, merged, total, inProgress, blocked, open: left }) => [name, merged, total, inProgress, blocked, left]), [
    ["release-24.md", 2, 5, 1, 1, 3], ["saved-views.md", 0, 4, 0, 1, 4], ["legacy-done.md", 1, 1, 0, 0, 0],
  ]);
  assert.deepEqual(planProgress({ plans: [], slices: [] }), []);
});

test("an authorized slice is ready or blocked, and every other state has its own word", () => {
  const { slices } = richPlans();
  assert.deepEqual(slices.map((one) => sliceStatus(one)), [
    "merged", "merged", "in progress", "blocked", "proposed", "ready", "blocked", "superseded", "not kept", "merged",
  ]);
});

test("open slices show first, and merged ones only when they are asked for", () => {
  const plans = richPlans();
  const all = filterSlices(plans, open);
  assert.equal(all.slices.length, 7);
  assert.equal(all.mergedCount, 3);
  assert.ok(!all.chips.some(({ key }) => key === "merged"));

  const one = filterSlices(plans, { ...open, plan: "release-24.md" });
  assert.deepEqual(refs(one.slices), ["release-24/3", "release-24/4", "release-24/5"]);
  assert.equal(one.mergedCount, 2);
  assert.deepEqual(one.chips, [
    { key: null, count: 3 }, { key: "in progress", count: 1 }, { key: "authorized", count: 1 }, { key: "blocked", count: 1 }, { key: "proposed", count: 1 },
  ]);

  const withMerged = filterSlices(plans, { ...open, plan: "release-24.md", showsMerged: true });
  assert.equal(withMerged.slices.length, 5);
  assert.ok(withMerged.chips.some(({ key, count }) => key === "merged" && count === 2));
});

test("a state's filter keeps that state, and one that cannot show anything is not used", () => {
  const plans = richPlans();
  assert.deepEqual(refs(filterSlices(plans, { ...open, plan: "release-24.md", status: "blocked" }).slices), ["release-24/4"]);
  const merged = filterSlices(plans, { ...open, status: "merged" });
  assert.equal(merged.status, null);
  assert.equal(merged.slices.length, 7);
  const empty = filterSlices(plans, { ...open, plan: "release-24.md", status: "superseded" });
  assert.deepEqual(empty.slices, []);
  assert.ok(empty.chips.some(({ key, count }) => key === "superseded" && count === 0), "the chosen filter stays, so that it can be left");
});

test("the search looks in the reference, title, summary and plan, for every word and in any case", () => {
  const find = (query: string) => refs(filterSlices(richPlans(), { ...open, showsMerged: true, query }).slices);
  assert.deepEqual(find("buffering MEMORY"), ["release-24/4"]);
  assert.deepEqual(find("saved-views/2"), ["saved-views/2"]);
  assert.deepEqual(find(" roving "), ["release-24/3"]);
  assert.deepEqual(find("saved views cloud"), ["saved-views/4"]);
  assert.deepEqual(find("nothing like this"), []);
});

test("a plan that is not among the slices' plans gives no slices, so the screen can say why", () => {
  assert.deepEqual(filterSlices(richPlans(), { ...open, plan: "hooks.md" }).slices, []);
});

test("the board has three lanes, and a fourth only for slices that were given up", () => {
  const release = boardLanes(richPlans(), { plan: "release-24.md", query: "" });
  assert.deepEqual(release.lanes.map(({ title, slices }) => [title, refs(slices)]), [
    ["In progress", ["release-24/3"]], ["Authorized", ["release-24/4"]], ["Proposed", ["release-24/5"]],
  ]);
  assert.deepEqual(refs(release.merged), ["release-24/1", "release-24/2"]);
  assert.equal(release.mergedCount, 2);

  const saved = boardLanes(richPlans(), { plan: "saved-views.md", query: "" });
  assert.deepEqual(saved.lanes.map(({ title }) => title), ["In progress", "Authorized", "Proposed", "Not kept or superseded"]);
  assert.deepEqual(refs(saved.lanes[3]?.slices ?? []), ["saved-views/4", "saved-views/3"]);
  assert.equal(saved.mergedCount, 0);

  const kept = { plans: [], slices: [slice("a/1", "superseded")] };
  assert.equal(boardLanes(kept, { plan: null, query: "" }).lanes[3]?.title, "Superseded");
});

test("the board's search also counts the merged slices that it leaves out", () => {
  const { merged, mergedCount, lanes } = boardLanes(richPlans(), { plan: "release-24.md", query: "export" });
  assert.deepEqual(refs(merged), ["release-24/2"]);
  assert.equal(mergedCount, 2);
  assert.deepEqual(lanes.flatMap(({ slices }) => refs(slices)), ["release-24/4"]);
});

test("the first slice to explain is one in progress, then a blocked one, then an authorized one", () => {
  const { slices } = richPlans();
  const without = (...states: string[]) => slices.filter((one) => !states.includes(sliceStatus(one)));
  assert.equal(defaultSlice(slices)?.ref, "release-24/3");
  assert.equal(defaultSlice(without("in progress"))?.ref, "release-24/4");
  assert.equal(defaultSlice(without("in progress", "blocked"))?.ref, "saved-views/1");
  assert.equal(defaultSlice(without("in progress", "blocked", "ready"))?.ref, "release-24/1");
  assert.equal(defaultSlice([]), null);
});
