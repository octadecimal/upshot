import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { SavedData } from "../../client/data/saved.ts";
import { countHubPlanSlices, groupHubPlansByDay, hubOpenWords, hubProjectOpenSummary, orderHubPlans, unavailableHubMessage, hubAffectsWords } from "../../client/hub/model.ts";
import { DEMO_SCENARIOS } from "../../demo/index.ts";
import { openDemoCore } from "../../server/data/index.ts";
import type { AvailableHub, HubPlan } from "../../shared/hub.ts";
import type { Slice } from "../../shared/project.ts";
import { isHubSection } from "../../shared/sections.ts";
import { temporaryFolder } from "./git-fixture.ts";
import { openStore } from "./store-fixture.ts";

function plan(name: string, firstSeenAt: string | null, overrides: Partial<HubPlan> = {}): HubPlan {
  return {
    name,
    title: name.replace(/\.md$/, ""),
    state: "active",
    startedAt: null,
    completedAt: null,
    firstSeenAt,
    unreadableSlices: 0,
    ...overrides,
  };
}

function slice(planName: string, id: string, state: Slice["state"]): Slice {
  return {
    id,
    ref: `${planName}/${id}`,
    title: `Slice ${id}`,
    state,
    authorizedOn: null,
    merge: null,
    gates: null,
    anchor: `slice-${id}`,
    dependsOn: [],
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

test("orderHubPlans puts dated plans newest-first, breaks ties by name, and places undated plans last by name", () => {
  const input: HubPlan[] = [
    plan("zeta.md", null),
    plan("alpha.md", null),
    plan("beta.md", "2026-12-20T10:00:00.000Z"),
    plan("aardvark.md", "2026-12-20T10:00:00.000Z"),
    plan("newest.md", "2026-12-22T09:00:00.000Z"),
  ];
  const { dated, undated } = orderHubPlans(input);
  assert.deepEqual(dated.map((p) => p.name), ["newest.md", "aardvark.md", "beta.md"]);
  assert.deepEqual(undated.map((p) => p.name), ["alpha.md", "zeta.md"]);
});

test("live updates that keep firstSeenAt unchanged never move a plan row", () => {
  const initial: HubPlan[] = [
    plan("first.md", "2026-12-22T10:00:00.000Z", { state: "proposed", title: "First" }),
    plan("second.md", "2026-12-21T10:00:00.000Z", { state: "active", title: "Second" }),
    plan("third.md", null, { state: "proposed", title: "Third" }),
  ];
  const updated: HubPlan[] = [
    plan("second.md", "2026-12-21T10:00:00.000Z", { state: "complete", title: "Renamed Second", unreadableSlices: 2 }),
    plan("third.md", null, { state: "active", title: "Updated Third" }),
    plan("first.md", "2026-12-22T10:00:00.000Z", { state: "superseded", title: "Archived First" }),
  ];
  const before = orderHubPlans(initial);
  const after = orderHubPlans(updated);
  assert.deepEqual(after.dated.map((p) => p.name), before.dated.map((p) => p.name));
  assert.deepEqual(after.undated.map((p) => p.name), before.undated.map((p) => p.name));
});

test("countHubPlanSlices and hubOpenWords cover every slice state, replaced plans, unreadable slices, and contradictions", () => {
  const activePlan = plan("active.md", "2026-12-20T10:00:00.000Z", { state: "active" });
  const activeSlices = [
    slice("active.md", "1", "proposed"),
    slice("active.md", "2", "authorized"),
    slice("active.md", "3", "in progress"),
    slice("active.md", "4", "merged"),
    slice("active.md", "5", "not kept"),
    slice("active.md", "6", "superseded"),
  ];
  const activeCounts = countHubPlanSlices(activePlan, activeSlices);
  assert.equal(activeCounts.open, 3);
  assert.equal(activeCounts.merged, 1);
  assert.equal(activeCounts.closedWithoutBuild, 2);
  assert.equal(activeCounts.countsTowardProjectOpen, true);
  assert.equal(hubOpenWords(activeCounts), "3 still open");

  const replacedPlan = plan("old.md", "2026-12-18T10:00:00.000Z", { state: "superseded" });
  const replacedSlices = [
    slice("old.md", "1", "merged"),
    slice("old.md", "2", "proposed"),
    slice("old.md", "3", "authorized"),
    slice("old.md", "4", "not kept"),
  ];
  const replacedCounts = countHubPlanSlices(replacedPlan, replacedSlices);
  assert.equal(replacedCounts.open, 2);
  assert.equal(replacedCounts.countsTowardProjectOpen, false);
  assert.equal(hubOpenWords(replacedCounts), "2 left open in a replaced plan");

  const emptyCounts = countHubPlanSlices(plan("empty.md", "2026-12-19T10:00:00.000Z"), []);
  assert.equal(hubOpenWords(emptyCounts), "No slices");

  const unreadableCounts = countHubPlanSlices(plan("broken.md", "2026-12-19T10:00:00.000Z", { unreadableSlices: 1 }), [
    slice("broken.md", "1", "merged"),
    slice("broken.md", "2", "authorized"),
  ]);
  assert.equal(hubOpenWords(unreadableCounts), "at least 1 still open");

  const contradictoryCounts = countHubPlanSlices(plan("contradict.md", "2026-12-19T10:00:00.000Z", { state: "complete" }), [
    slice("contradict.md", "1", "merged"),
    slice("contradict.md", "2", "in progress"),
  ]);
  assert.equal(contradictoryCounts.isContradictory, true);
  assert.equal(hubOpenWords(contradictoryCounts), "1 still open");

  const projectSummary = hubProjectOpenSummary([
    { counts: activeCounts },
    { counts: replacedCounts },
    { counts: unreadableCounts },
  ]);
  assert.deepEqual(projectSummary, { open: 4, atLeast: true });
});

test("groupHubPlansByDay groups by calendar day in the selected time zone", () => {
  const now = Date.UTC(2026, 11, 23, 12, 0);
  const { dated } = orderHubPlans([
    plan("today.md", "2026-12-23T08:00:00.000Z"),
    plan("earlier.md", "2026-12-20T15:00:00.000Z"),
  ]);
  const groups = groupHubPlansByDay(dated, "UTC", now);
  assert.deepEqual(groups.map((g) => g.label), ["Today", "Dec 20, 2026"]);
});

test("the hub demo scenario includes an invented project covering all Slice 2 fixture cases", async () => {
  assert.ok(DEMO_SCENARIOS.includes("hub"));
  const folder = join(temporaryFolder(), "hub-demo");
  openStore(folder);
  const core = openDemoCore({ home: folder, scenario: "hub", build: "0123456789ab", version: "5.0.0" });
  try {
    const sections = core.sections.list("pc");
    const hubSection = sections.find(isHubSection);
    assert.ok(hubSection?.data.status === "available");
    const hub: AvailableHub = hubSection.data;
    assert.equal(hub.name, "Harbor");
    assert.ok(hub.plans.some((p) => p.firstSeenAt === null), "undated plan");
    assert.ok(hub.plans.some((p) => p.state === "superseded"), "replaced plan");
    assert.ok(hub.plans.some((p) => p.state === "complete" && hub.slices.every((s) => s.plan !== p.name || s.state === "merged")), "finished plan");
    assert.ok(hub.plans.some((p) => p.state === "complete" && hub.slices.some((s) => s.plan === p.name && s.state !== "merged")), "contradictory plan");
    assert.ok(hub.plans.some((p) => p.unreadableSlices > 0), "unreadable slice plan");
    assert.ok(hub.plans.some((p) => p.unreadableSlices === 0 && !hub.slices.some((s) => s.plan === p.name)), "no-slices plan");
    assert.ok(hub.plans.some((p) => hub.slices.filter((s) => s.plan === p.name).length >= 10), "long plan");

    // Hub sections are never persisted to browser localStorage.
    const store = new Map<string, string>();
    const saved = new SavedData({
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => { store.set(k, v); },
      removeItem: (k) => { store.delete(k); },
    }, () => true, false);
    saved.write({ heardAt: core.now(), contactAt: core.now(), isDemo: false, sections });
    const loaded = saved.read(core.now());
    assert.ok(loaded);
    assert.ok(!loaded.sections.some(isHubSection), "hub sections must not be persisted in localStorage");
  } finally {
    await core.close();
  }
});

test("unavailableHubMessage uses truthful wording for no-default-branch and unreadable", () => {
  const noDefault = unavailableHubMessage("no-default-branch");
  assert.match(noDefault, /local-only/i);
  assert.match(noDefault, /origin\/HEAD/);
  assert.ok(!noDefault.startsWith("This repository has a remote"));
  const unreadable = unavailableHubMessage("unreadable");
  assert.match(unreadable, /planning index|commit/i);
  assert.ok(!unreadable.startsWith("The default branch commit could not be read"));
  const missing = unavailableHubMessage("missing-folder");
  assert.match(missing, /registered folder is missing/);
  assert.match(missing, /moved or renamed/);
});

test("the affected areas read as one line, with no separator before a lone unknown name", () => {
  assert.equal(hubAffectsWords(undefined), "Affected areas not recorded");
  assert.equal(hubAffectsWords({ areas: ["Search", "Accounts"], unknown: [] }), "Affects Search, Accounts");
  assert.equal(hubAffectsWords({ areas: [], unknown: ["Serach"] }), "Not a declared area: Serach");
  assert.equal(hubAffectsWords({ areas: ["Search"], unknown: ["Serach"] }), "Affects Search · Not a declared area: Serach");
});
