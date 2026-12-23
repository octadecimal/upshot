import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { DEMO_SCENARIOS, type DemoScenario } from "../../demo/index.ts";
import { isQuiet } from "../../server/activity/index.ts";
import { type DataCore, openDemoCore } from "../../server/data/index.ts";
import type { InboxSection } from "../../shared/inbox.ts";
import { paragraphKey, type PlanSource } from "../../shared/plan.ts";
import { type AvailableProject, overviewOf, type ProjectSection } from "../../shared/project.ts";
import { isProjectSection, type Section } from "../../shared/sections.ts";
import { temporaryFolder } from "./git-fixture.ts";
import { openStore } from "./store-fixture.ts";

const home = temporaryFolder();
const cores = new Map<DemoScenario, DataCore>(DEMO_SCENARIOS.map((scenario) => {
  const folder = join(home, scenario);
  openStore(folder);
  return [scenario, openDemoCore({ home: folder, scenario, build: "0123456789ab", version: "4.0.0" })];
}));
for (const core of cores.values()) await core.close();

function sectionsOf(scenario: DemoScenario): Section[] {
  return cores.get(scenario)?.sections.list("pc") ?? [];
}

function projectsOf(scenario: DemoScenario): ProjectSection[] {
  return sectionsOf(scenario).flatMap((section) => isProjectSection(section) ? [section.data] : []);
}

function project(scenario: DemoScenario, name: string): AvailableProject {
  const found = projectsOf(scenario).find((one) => one.name === name);
  assert.ok(found?.state === "available", `${scenario} ${name}`);
  return found;
}

function inboxOf(scenario: DemoScenario): InboxSection {
  const section = sectionsOf(scenario).find(({ name }) => name === "inbox");
  assert.ok(section?.name === "inbox");
  return section.data;
}

const values = (scenario: DemoScenario) => JSON.stringify(sectionsOf(scenario));

test("every scenario has every section, and an overview that follows from its projects", () => {
  for (const scenario of DEMO_SCENARIOS) {
    const sections = sectionsOf(scenario);
    const names = new Set(sections.map(({ name }) => name));
    for (const name of ["overview", "quota", "inbox", "devices", "server"] as const) assert.ok(names.has(name), `${scenario} ${name}`);
    const overview = sections.find(({ name }) => name === "overview");
    assert.deepEqual(overview?.data, overviewOf(projectsOf(scenario)), scenario);
  }
});

test("the phone study's projects, plans and slices are there, and no plan has a problem", () => {
  const plans = ["Atlas", "Grove", "Relay"].map((name) => {
    const { slices, problems } = project("busy", name);
    assert.deepEqual(problems, []);
    return Object.entries(Object.groupBy(slices, ({ plan }) => plan)).map(([plan, own]) => `${plan} ${String(own?.length)}`);
  });
  assert.deepEqual(plans, [["sync.md 5", "carts.md 5", "media.md 3"], ["search.md 4", "onboard.md 3"], ["keys.md 3"]]);
  assert.deepEqual(project("timeline", "Atlas").plans.map(({ name }) => name), ["checkout.md", "media.md", "playtest.md", "engine.md", "sound.md"]);
  assert.deepEqual(project("timeline", "Atlas").problems, []);
});

test("a plan that only a worktree has is listed with its branch, and its text can be read", () => {
  const { id, planVersions, slices } = project("busy", "Relay");
  const version = planVersions.find(({ plan }) => plan === "hooks.md");
  assert.ok(version?.source.kind === "worktree");
  assert.equal(version.state, "proposed");
  assert.ok(!slices.some(({ plan }) => plan === "hooks.md"));
  const document = cores.get("busy")?.plan(id, "hooks.md", version.source);
  assert.equal(document?.slices.length, 4);
  assert.equal(document.hash, version.hash);
});

test("every listed version of a plan has its text, and the texts hold every kind of block", () => {
  const kinds = new Set<string>();
  for (const scenario of DEMO_SCENARIOS) {
    for (const one of projectsOf(scenario)) {
      for (const { plan, source, hash } of one.state === "available" ? one.planVersions : []) {
        const document = cores.get(scenario)?.plan(one.id, plan, source);
        assert.equal(document?.hash, hash);
        for (const block of document.blocks) kinds.add(block.type);
      }
    }
  }
  assert.deepEqual([...kinds].sort(), ["code", "heading", "item", "paragraph", "table"]);
});

test("the inbox has a question and a reply in each state, and every comment finds its paragraph unless it is outdated", () => {
  const { questions, replies } = inboxOf("busy");
  assert.deepEqual(new Set(questions.map(({ state }) => state)), new Set(["open", "answered", "withdrawn", "dismissed"]));
  assert.deepEqual(new Set(questions.map(({ answerIn }) => answerIn)), new Set(["dashboard", "chat"]));
  for (const kind of ["question", "paragraph"] as const) {
    assert.deepEqual(new Set(replies.filter(({ target }) => target.kind === kind).map(({ state }) => state)), new Set(["waiting", "picked-up", "done", "outdated"]), kind);
  }
  const keysOf = (projectId: string, plan: string, source: PlanSource) => cores.get("busy")?.plan(projectId, plan, source)?.blocks.map(({ paragraph }) => paragraphKey(paragraph)) ?? [];
  for (const { target, state } of replies) {
    if (target.kind === "question") {
      const question = questions.find(({ id }) => id === target.questionId);
      assert.equal(question !== undefined && target.revision < question.revision, state === "outdated");
    } else {
      assert.equal(keysOf(target.projectId, target.plan, target.source).includes(paragraphKey(target.paragraph)), state !== "outdated", target.excerpt);
    }
  }
  for (const { projectId, sliceRef } of questions) {
    const owner = projectsOf("busy").find(({ id }) => id === projectId);
    assert.ok(owner?.state === "available" && owner.slices.some(({ ref }) => ref === sliceRef), String(sliceRef));
  }
});

test("nothing needs the person on the quiet day", () => {
  const { questions, replies, readPlans } = inboxOf("quiet");
  assert.deepEqual(questions.filter(({ state }) => state === "open"), []);
  assert.deepEqual(replies.filter(({ state }) => state !== "done"), []);
  const proposed = projectsOf("quiet").flatMap((one) => one.state === "available" ? one.planVersions.filter(({ state }) => state === "proposed") : []);
  assert.deepEqual(readPlans.map(({ hash }) => hash), proposed.map(({ hash }) => hash));
});

test("tasks run, rest and go quiet as in the studies", () => {
  const tasks = ["Atlas", "Grove", "Relay"].flatMap((name) => project("busy", name).tasks);
  const quiet = tasks.filter(({ quietSince }) => quietSince !== null);
  assert.deepEqual(quiet.map(({ title, note, quietSince, noteAt }) => [title, note, quietSince, noteAt]), [
    ["Backfill job with checkpoints", "Backfilled 3 of 8 shards", "2026-12-19T13:44:00.000Z", "2026-12-19T13:44:00.000Z"],
  ]);
  assert.ok(isQuiet([0, 9, 18, 27].map((minute) => minute * 60_000), (27 + 48) * 60_000));
  assert.ok(values("timeline").includes('"role":"Session"'));
  assert.deepEqual(new Set(tasks.map(({ role }) => role)), new Set(["Planning", "Implementation", "Review"]));
});

test("quota has a full, a low, an empty, a stale and a missing reading", () => {
  const windows = [...sectionsOf("busy"), ...sectionsOf("timeline")].flatMap((section) => section.name === "quota" ? section.data.pools.flatMap((pool) => pool.windows) : []);
  for (const remaining of [100, 12, 0, null]) assert.ok(windows.some((window) => window.remaining === remaining), String(remaining));
  assert.ok(windows.some(({ stale }) => stale));
});

test("trouble has a stale project and one that is unavailable", () => {
  assert.deepEqual(sectionsOf("trouble").flatMap(({ name, stale }) => stale === null ? [] : [[name.slice(0, 8), stale]]), [["project:", { since: "2026-12-19T14:20:00.000Z", reason: "timeout" }]]);
  assert.deepEqual(projectsOf("trouble").map(({ name, state }) => [name, state]), [["Atlas", "available"], ["Grove", "available"], ["Relay", "unavailable"]]);
  assert.deepEqual(projectsOf("empty"), []);
});

test("no demo data holds a path or a moment after its clock", () => {
  for (const scenario of DEMO_SCENARIOS) {
    const server = sectionsOf(scenario).find(({ name }) => name === "server");
    assert.doesNotMatch(values(scenario), /[A-Za-z]:\\\\|\/(?:home|Users|tmp)\//);
    const now = server?.changedAt ?? "";
    const late = sectionsOf(scenario).filter(({ name }) => name !== "quota").flatMap(({ data }) => JSON.stringify(data).match(/\d{4}-\d\d-\d\dT[\d:.]+Z/g) ?? []).filter((time) => time > now);
    assert.deepEqual(late, [], scenario);
  }
});
