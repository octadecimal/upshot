import assert from "node:assert/strict";
import { test } from "node:test";

import { countHubPlanSlices } from "../../client/hub/model.ts";
import { hiddenWords, openPlanCount, stillOpenPlans } from "../../client/hub/still-open-model.ts";
import type { HubPlan } from "../../shared/hub.ts";
import type { Slice } from "../../shared/project.ts";

function plan(name: string, overrides: Partial<HubPlan> = {}): HubPlan {
  return { name, title: name, state: "active", startedAt: null, completedAt: null, firstSeenAt: null, unreadableSlices: 0, ...overrides };
}

function slices(planName: string, ...states: Slice["state"][]): Slice[] {
  return states.map((state, index) => ({
    id: String(index + 1), ref: `${planName}/${String(index + 1)}`, title: "Slice", state, authorizedOn: null, merge: null,
    gates: null, anchor: "slice", dependsOn: [], plan: planName, summary: "Slice", url: null, prs: [], ready: false,
    authorizedAt: null, startedAt: null, mergedAt: null, mergePr: null,
  }));
}

function kept(plans: readonly HubPlan[], all: readonly Slice[]): string[] {
  const counts = new Map(plans.map((one) => [one.name, countHubPlanSlices(one, all)]));
  return stillOpenPlans(plans, counts).map((one) => one.name);
}

test("still open keeps a plan with a proposed, authorized or in progress slice", () => {
  for (const state of ["proposed", "authorized", "in progress"] as const) {
    assert.deepEqual(kept([plan("a.md")], slices("a.md", "merged", state)), ["a.md"], state);
  }
});

test("still open leaves out plans with only merged or dropped slices, or none", () => {
  const plans = [plan("merged.md"), plan("not-kept.md"), plan("superseded-slices.md"), plan("dropped.md"), plan("empty.md")];
  const all = [
    ...slices("merged.md", "merged"),
    ...slices("not-kept.md", "not kept"),
    ...slices("superseded-slices.md", "superseded"),
    ...slices("dropped.md", "not kept", "superseded"),
  ];
  assert.deepEqual(kept(plans, all), []);
});

test("still open leaves out a replaced plan, with or without slices left open", () => {
  const plans = [plan("old.md", { state: "superseded" }), plan("old-broken.md", { state: "superseded", unreadableSlices: 1 })];
  assert.deepEqual(kept(plans, [...slices("old.md", "merged", "proposed"), ...slices("old-broken.md", "authorized")]), []);
});

test("still open keeps a plan whose slices could not all be read, and a complete plan with open slices", () => {
  const plans = [
    plan("partly.md", { unreadableSlices: 1 }),
    plan("unread.md", { unreadableSlices: 2 }),
    plan("contradiction.md", { state: "complete" }),
    plan("unknown.md", { state: null }),
  ];
  const all = [...slices("partly.md", "merged"), ...slices("contradiction.md", "in progress"), ...slices("unknown.md", "proposed")];
  assert.deepEqual(kept(plans, all), ["partly.md", "unread.md", "contradiction.md", "unknown.md"]);
});

test("the count leaves out a plan that may be done, and then says at least", () => {
  const plans = [plan("a.md"), plan("b.md", { unreadableSlices: 1 }), plan("c.md", { unreadableSlices: 1 })];
  const all = [...slices("a.md", "proposed"), ...slices("b.md", "merged"), ...slices("c.md", "proposed")];
  const counts = new Map(plans.map((one) => [one.name, countHubPlanSlices(one, all)]));
  assert.deepEqual(openPlanCount(stillOpenPlans(plans, counts), counts), { openCount: 2, atLeast: true });
  // An unread slice beside an open one leaves nothing in doubt.
  const sure = plans.filter((one) => one.name !== "b.md");
  assert.deepEqual(openPlanCount(stillOpenPlans(sure, counts), counts), { openCount: 2, atLeast: false });
});

test("still open keeps the order it was given", () => {
  const plans = [plan("c.md"), plan("a.md"), plan("b.md")];
  const all = [...slices("c.md", "proposed"), ...slices("a.md", "merged"), ...slices("b.md", "authorized")];
  assert.deepEqual(kept(plans, all), ["c.md", "b.md"]);
});

test("the hidden line says how many plans and how much activity are hidden", () => {
  assert.equal(hiddenWords(0, 0), "No plans are hidden.");
  assert.equal(hiddenWords(1, 0), "1 plan is hidden: it has nothing still open, or it was replaced.");
  assert.equal(hiddenWords(3, 0), "3 plans are hidden: they have nothing still open, or were replaced.");
  assert.equal(hiddenWords(0, 1), "No plans are hidden. 1 recent activity item is hidden too.");
  assert.equal(hiddenWords(1, 4), "1 plan is hidden: it has nothing still open, or it was replaced. 4 recent activity items are hidden too.");
});
