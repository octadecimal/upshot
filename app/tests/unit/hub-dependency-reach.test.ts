import assert from "node:assert/strict";
import { test } from "node:test";

import { computeHubDependencyReach } from "../../client/hub/dependency-reach.ts";
import type { HubPlan } from "../../shared/hub.ts";
import type { Slice } from "../../shared/project.ts";

function plan(name: string, overrides: Partial<HubPlan> = {}): HubPlan {
  return {
    name,
    title: name.replace(/\.md$/, ""),
    state: "active",
    startedAt: null,
    completedAt: null,
    firstSeenAt: "2026-12-20T10:00:00.000Z",
    unreadableSlices: 0,
    ...overrides,
  };
}

function slice(
  planName: string,
  id: string,
  state: Slice["state"],
  dependsOn: Slice["dependsOn"] = [],
): Slice {
  return {
    id,
    ref: `${planName.replace(/\.md$/, "")}/${id}`,
    title: `Slice ${id}`,
    state,
    authorizedOn: null,
    merge: null,
    gates: null,
    anchor: `slice-${id}`,
    dependsOn,
    plan: planName,
    summary: `Slice ${id}`,
    url: null,
    prs: [],
    ready: state === "authorized",
    authorizedAt: null,
    startedAt: null,
    mergedAt: null,
    mergePr: null,
  };
}

function dep(target: string | null, text = target ?? "plain text dependency"): Slice["dependsOn"][number] {
  return { text, resolved: target !== null, target };
}

test("computeHubDependencyReach reports no dependents when every plan is readable", () => {
  const plans = [plan("a.md"), plan("b.md")];
  const slices = [slice("a.md", "1", "merged"), slice("b.md", "1", "proposed")];

  const reach = computeHubDependencyReach(plans, slices);
  const aReach = reach.get("a.md");
  assert.ok(aReach);
  assert.equal(aReach.sliceCount, 0);
  assert.equal(aReach.planCount, 0);
  assert.equal(aReach.openCount, 0);
  assert.equal(aReach.partialCoverage, false);
  assert.equal(aReach.summary, "No other plan depends on this");
  assert.deepEqual(aReach.byPlan, []);
});

test("computeHubDependencyReach counts direct cross-plan slices once, tracks open count, and ignores chains and same-plan deps", () => {
  const plans = [
    plan("core.md", { title: "Core" }),
    plan("alpha.md", { title: "Alpha" }),
    plan("beta.md", { title: "Beta" }),
    plan("chain.md", { title: "Chain" }),
  ];
  const slices = [
    slice("core.md", "1", "merged"),
    // Same-plan dependency must not count toward core.md reach.
    slice("core.md", "2", "proposed", [dep("core/1")]),
    // Plain-text dependency must not count.
    slice("alpha.md", "1", "in progress", [dep("core/1"), dep("core/2"), dep(null, "manual step")]),
    slice("alpha.md", "2", "merged", [dep("core/1")]),
    slice("alpha.md", "3", "not kept", [dep("core/2")]),
    slice("beta.md", "1", "superseded", [dep("core/1")]),
    // Transitive chain (chain/1 -> alpha/1 -> core/1) must not inflate core.md.
    slice("chain.md", "1", "authorized", [dep("alpha/1")]),
  ];

  const reach = computeHubDependencyReach(plans, slices);
  const coreReach = reach.get("core.md");
  assert.ok(coreReach);
  assert.equal(coreReach.sliceCount, 4);
  assert.equal(coreReach.planCount, 2);
  assert.equal(coreReach.openCount, 1);
  assert.equal(coreReach.partialCoverage, false);
  assert.equal(coreReach.summary, "Relied on by 4 slices in 2 plans, 1 still open");
  assert.deepEqual(
    coreReach.byPlan.map((g) => ({ plan: g.plan, refs: g.slices.map((s) => s.ref), openCount: g.openCount })),
    [
      { plan: "alpha.md", refs: ["alpha/1", "alpha/2", "alpha/3"], openCount: 1 },
      { plan: "beta.md", refs: ["beta/1"], openCount: 0 },
    ],
  );
});

test("computeHubDependencyReach handles closed dependents and several slices of one plan", () => {
  const plans = [plan("base.md"), plan("consumer.md")];
  const slices = [
    slice("base.md", "1", "merged"),
    slice("consumer.md", "1", "merged", [dep("base/1")]),
    slice("consumer.md", "2", "not kept", [dep("base/1")]),
    slice("consumer.md", "3", "superseded", [dep("base/1")]),
  ];

  const reach = computeHubDependencyReach(plans, slices);
  const baseReach = reach.get("base.md");
  assert.ok(baseReach);
  assert.equal(baseReach.sliceCount, 3);
  assert.equal(baseReach.planCount, 1);
  assert.equal(baseReach.openCount, 0);
  assert.equal(baseReach.summary, "Relied on by 3 slices in 1 plan, none still open");
});

test("computeHubDependencyReach uses 'at least' wording when any plan has unreadable slices and ignores plain text", () => {
  const plans = [
    plan("base.md"),
    plan("consumer.md"),
    plan("broken.md", { unreadableSlices: 2 }),
  ];
  const slices = [
    slice("base.md", "1", "merged"),
    slice("consumer.md", "1", "authorized", [dep("base/1")]),
    slice("broken.md", "1", "proposed", [dep(null, "depends on base in prose")]),
  ];

  const reach = computeHubDependencyReach(plans, slices);
  const baseReach = reach.get("base.md");
  assert.ok(baseReach);
  assert.equal(baseReach.partialCoverage, true);
  assert.equal(baseReach.sliceCount, 1);
  assert.equal(baseReach.summary, "Relied on by at least 1 slice in at least 1 plan, at least 1 still open");

  const consumerReach = reach.get("consumer.md");
  assert.ok(consumerReach);
  assert.equal(consumerReach.partialCoverage, true);
  assert.equal(consumerReach.sliceCount, 0);
  assert.equal(consumerReach.summary, "Relied on by at least 0 slices (some slices could not be read)");
});

test("computeHubDependencyReach excludes open slices of a superseded dependent plan from openCount", () => {
  const plans = [
    plan("base.md", { title: "Base" }),
    plan("old.md", { title: "Old plan", state: "superseded" }),
    plan("live.md", { title: "Live plan", state: "active" }),
  ];
  const slices = [
    slice("base.md", "1", "merged"),
    slice("old.md", "1", "proposed", [dep("base/1")]),
    slice("old.md", "2", "in progress", [dep("base/1")]),
    slice("live.md", "1", "authorized", [dep("base/1")]),
  ];

  const reach = computeHubDependencyReach(plans, slices);
  const baseReach = reach.get("base.md");
  assert.ok(baseReach);
  assert.equal(baseReach.sliceCount, 3);
  assert.equal(baseReach.planCount, 2);
  assert.equal(baseReach.openCount, 1);
  assert.equal(baseReach.summary, "Relied on by 3 slices in 2 plans, 1 still open");
  const oldGroup = baseReach.byPlan.find((g) => g.plan === "old.md");
  assert.ok(oldGroup);
  assert.equal(oldGroup.openCount, 0);
});
