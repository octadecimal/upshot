import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { type TestContext, test } from "node:test";

import { buildDemo } from "../../demo/index.ts";
import { readPlanSet, readProject } from "../../server/builder/index.ts";
import { openRegistry, publishObservation } from "../../server/library/index.ts";
import { readSummary } from "../../server/machines/summary-source.ts";
import { readPlan } from "../../server/plans/index.ts";
import { CombinedActivity } from "../../server/snapshots/combined.ts";
import { receivedProject } from "../../server/snapshots/sharing.ts";
import type { ActivityReport } from "../../shared/activity-report.ts";
import { projectIn } from "../../shared/repository-projects.ts";
import { isHubSection, isProjectSection } from "../../shared/sections.ts";
import { newHome } from "./fixtures.ts";
import { git, repository, temporaryFolder, write } from "./git-fixture.ts";

const PROJECTS = ["Beacon", "Tidewater", "Quarry", "Shared"];
const DATE = "2026-12-01T10:00:00Z";

/** Each plan's row under its area. The list comes last, so that no other line of the index moves with it. */
function index(listed: boolean): string {
  const rows = [["Beacon", "beacon-map"], ["Tidewater", "tidewater-charts"], ["Quarry", "quarry-release"], ["Shared", "shared-parts"], ["Tooling", "repository-tools"]] as const;
  return [
    "# Planning index", "", "## Areas", "", "- Beacon", "- Tidewater", "- Quarry", "- Shared", "- Tooling", "",
    ...rows.flatMap(([area, name]) => [`## ${area}`, "", "| Plan |", "| --- |", `| [${name}](plans/${name}.md) |`,
      ...(area === "Tooling" ? ["| [loose-ends](plans/loose-ends.md) |"] : []), ""]),
    ...(listed ? ["## Projects", "", "- **Beacon:** `apps/beacon`", "- **Tidewater:** `apps/tidewater`", "- **Quarry:** `apps/quarry`", "- **Shared**", ""] : []),
  ].join("\n");
}
const plan = (title: string, area: string | null) => [
  `# ${title}`, "", "**Status:** active", ...(area === null ? [] : [`**Area:** ${area}`]), "",
  "## Slices", "", "### Slice 1: First", "", "- **Status:** proposed", "", "Text.", "",
].join("\n");

const FILES: Readonly<Record<string, string>> = {
  "docs/plans/beacon-map.md": plan("Map layers", "Beacon"),
  "docs/plans/tidewater-charts.md": plan("Tide charts", "Tidewater"),
  "docs/plans/quarry-release.md": plan("First release", "Quarry"),
  "docs/plans/shared-parts.md": plan("Interface parts", "Shared"),
  "docs/plans/repository-tools.md": plan("Repository tools", "Tooling"),
  "docs/plans/loose-ends.md": plan("Loose ends", null),
};

function commitFiles(root: string, files: Readonly<Record<string, string>>, ...more: string[]): void {
  write(root, files);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "docs: plans", ...more);
}

/** Lantern: a registered repository on `main` with six plans, and linked worktrees beside it. */
function lantern(listed: boolean, trees: readonly { branch: string; files?: Readonly<Record<string, string>> }[] = []) {
  const home = newHome();
  const root = repository(home, "lantern");
  git(root, "rm", "-q", "docs/plans/sync.md");
  process.env["GIT_AUTHOR_DATE"] = process.env["GIT_COMMITTER_DATE"] = DATE;
  commitFiles(root, { "docs/plans.md": index(listed), ...FILES });
  delete process.env["GIT_AUTHOR_DATE"];
  delete process.env["GIT_COMMITTER_DATE"];
  const parent = temporaryFolder();
  for (const [position, { branch, files }] of trees.entries()) {
    const folder = join(parent, `tree-${String(position)}`);
    git(root, "worktree", "add", "-q", "-b", branch, folder);
    if (files) commitFiles(folder, files);
  }
  const trail = () => { for (const [position] of trees.entries()) git(join(parent, `tree-${String(position)}`), "reset", "-q", "--hard", "main"); };
  const registry = openRegistry(home);
  const registration = registry.register(root, "Lantern");
  const runId = randomUUID();
  const report = (assignments: Record<string, unknown>[]) => {
    const observedAt = Date.now() + 1_000;
    publishObservation(registry, { version: 1, projectId: registration.id, runId, observedAt, assignments }, observedAt);
  };
  const read = () => {
    const built = readProject({ home, registration, now: Date.now() + 2_000, fresh: true, known: [] });
    const { section, hub, phoneHub } = built;
    assert.ok(section.state === "available");
    assert.ok(hub.status === "available");
    return { section, hub, phoneHub };
  };
  return { home, root, registration, report, read, trail };
}

const TREES = [
  { branch: "beacon-map-1", files: { "docs/plans/beacon-map.md": plan("Map layers, moved", "Tidewater") } },
  { branch: "dh/tidewater-charts-1" },
  { branch: "a-draft", files: { "docs/plans/quarry-export.md": plan("Export", "Quarry") } },
  { branch: "b-draft", files: { "docs/plans/quarry-export.md": plan("Export, again", "Shared") } },
  { branch: "shared-parts-9" },
];

const session = (name: string) => createHash("sha256").update(name).digest("hex");

test("each plan, version, task, worktree and activity of Lantern has one place, and the parts equal the whole", () => {
  const { report, read } = lantern(true, TREES);
  const tree = (branch: string) => {
    const found = read().section.worktrees.find((one) => one.branch === branch);
    assert.ok(found, branch);
    return found.id;
  };
  const beacon = tree("beacon-map-1");
  const tidewater = tree("dh/tidewater-charts-1");
  const task = (id: string, more: Record<string, unknown> = {}) => ({ id, attemptId: `${id}-1`, state: "completed", title: id, ...more });
  report([
    task("by-slice", { sliceRef: "beacon-map/1", worktreeKey: tidewater }),
    task("planning", { kind: "plan", planKey: "tidewater-charts" }),
    task("by-branch", { worktreeKey: beacon }),
    task("two-branches", { attemptId: "run-1", worktreeKey: beacon }),
    task("two-branches", { attemptId: "run-2", worktreeKey: tidewater }),
    task("nothing"),
    task("unlisted-plan", { kind: "plan", planKey: "repository-tools", worktreeKey: beacon }),
    task("gone-plan", { kind: "plan", planKey: "gone", worktreeKey: beacon }),
    task("draft-plan", { kind: "plan", planKey: "quarry-export" }),
    task("session", { kind: "session", source: "claude-hook", sessionKey: session("s"), worktreeKey: beacon }),
  ]);
  const { section, hub } = read();

  assert.deepEqual(section.projects, PROJECTS);
  assert.deepEqual(hub.projects, [
    { name: "Beacon", folder: "apps/beacon" }, { name: "Tidewater", folder: "apps/tidewater" }, { name: "Quarry", folder: "apps/quarry" }, { name: "Shared" },
  ]);
  assert.doesNotMatch(JSON.stringify(section), /apps\/(beacon|tidewater|quarry)/);

  const places = (items: readonly { name?: string; plan?: string; project?: string | undefined }[]) =>
    Object.fromEntries(items.map((one) => [one.name ?? one.plan ?? "", one.project ?? null]));
  const PLACES = {
    "beacon-map.md": "Beacon", "tidewater-charts.md": "Tidewater", "quarry-release.md": "Quarry", "shared-parts.md": "Shared",
    "repository-tools.md": null, "loose-ends.md": null,
  };
  assert.deepEqual(places(section.plans), PLACES);
  assert.deepEqual(places(hub.plans), PLACES);

  // The default branch's Area counts in every version, and a plan that is only in worktrees takes the first version's.
  const versions = section.planVersions.map(({ plan: name, source, project }) => [name, source.kind, project ?? null]);
  assert.deepEqual(versions.filter(([name]) => name === "beacon-map.md"), [["beacon-map.md", "default", "Beacon"], ["beacon-map.md", "worktree", "Beacon"]]);
  assert.deepEqual(versions.filter(([name]) => name === "quarry-export.md"), [["quarry-export.md", "worktree", "Quarry"], ["quarry-export.md", "worktree", "Quarry"]]);

  assert.deepEqual(Object.fromEntries(section.tasks.map((one) => [one.title === "First" ? "by-slice" : one.id, projectIn(section, one) ?? null])), {
    "by-slice": "Beacon", planning: "Tidewater", "by-branch": "Beacon", "two-branches": null, nothing: null,
    "unlisted-plan": null, "gone-plan": "Beacon", "draft-plan": "Quarry", session: "Beacon",
  });
  // A task that names a slice needs no label of its own.
  assert.equal(section.tasks.find((one) => one.sliceRef === "beacon-map/1")?.project, undefined);

  assert.deepEqual(Object.fromEntries(section.worktrees.map((one) => [one.branch, one.project ?? null])), {
    "beacon-map-1": "Beacon", "dh/tidewater-charts-1": "Tidewater", "a-draft": null, "b-draft": null, "shared-parts-9": null,
  });

  const activity = hub.activity?.items ?? [];
  assert.deepEqual(Object.fromEntries(activity.map((one) => [one.title, one.project ?? null])), {
    "by-branch": "Beacon", "two-branches": null, nothing: null, "gone-plan": "Beacon", "draft-plan": "Quarry", session: "Beacon",
  });

  // The parts equal the whole: every thing is in exactly one of the projects or in none.
  const entries: (string | undefined)[] = [...PROJECTS, undefined];
  for (const things of [section.plans, section.planVersions, section.worktrees, activity]) {
    assert.equal(entries.reduce((sum, entry) => sum + things.filter((one) => one.project === entry).length, 0), things.length);
  }
  assert.equal(entries.reduce((sum, entry) => sum + section.tasks.filter((one) => projectIn(section, one) === entry).length, 0), section.tasks.length);
});

/** Every program that a build starts, which the server starts only through `node:child_process`. */
function countPrograms(t: TestContext): () => number {
  let count = 0;
  for (const name of ["execFileSync", "spawnSync"] as const) {
    const real: unknown = childProcess[name];
    t.mock.method(childProcess, name, (...args: unknown[]) => {
      count += 1;
      assert.ok(typeof real === "function");
      const result: unknown = Reflect.apply(real, childProcess, args);
      return result;
    });
  }
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  return () => count;
}

test("without the section every section is as before, and the list costs no further Git command and changes no feed", (t) => {
  const { home, registration, root, report, read, trail } = lantern(false, [{ branch: "beacon-map-1" }]);
  const beacon = read().section.worktrees[0]?.id;
  report([{ id: "by-branch", attemptId: "a", state: "completed", title: "By branch", worktreeKey: beacon }]);
  const started = countPrograms(t);
  const measure = () => {
    const before = started();
    const built = read();
    const feed = JSON.stringify(readSummary(home, registration.id, () => 0));
    return { built, feed, programs: started() - before };
  };
  const bare = (value: unknown) => JSON.stringify(value)
    .replace(/(?<![0-9a-f])[0-9a-f]{40}(?![0-9a-f])/g, "<commit>")
    .replace(/"head":"[0-9a-f]+"/g, '"head":"<commit>"')
    .replace(/"(assignmentsObservedAt|observedAt|reportedAt)":("[^"]*"|\d+)/g, '"$1":"<time>"');
  const unlabelled = (value: unknown): unknown => JSON.parse(JSON.stringify(value), (key, one: unknown) => key === "projects" || key === "project" ? undefined : one);

  const without = measure();
  assert.ok(without.programs > 0, "the count sees Git");
  for (const section of [without.built.section, without.built.hub, without.built.phoneHub]) {
    assert.doesNotMatch(JSON.stringify(section), /"projects?":/);
  }

  write(root, { "docs/plans.md": index(true) });
  git(root, "add", "-A");
  process.env["GIT_COMMITTER_DATE"] = DATE;
  git(root, "commit", "-q", "--amend", "--no-edit", "--date", DATE);
  delete process.env["GIT_COMMITTER_DATE"];
  trail();
  // The new commit is read once first, as the bare one was, so that neither count holds a first read.
  read();
  const listed = measure();

  assert.equal(registration.id, listed.built.section.id);
  assert.deepEqual(listed.built.section.projects, PROJECTS);
  assert.equal(bare(unlabelled(listed.built.section)), bare(without.built.section));
  assert.equal(bare(unlabelled(listed.built.hub)), bare(without.built.hub));
  assert.equal(bare(listed.built.phoneHub), bare(without.built.phoneHub), "a phone's Hub gets no name and no label");
  assert.equal(bare(listed.feed), bare(without.feed));
  assert.equal(listed.programs, without.programs);
});

test("another machine's task and wait that name a plan or slice have its place", () => {
  const { read } = lantern(true);
  const { section } = read();
  const now = Date.now();
  const key = (name: string) => session(name);
  const report: ActivityReport = {
    version: 1, grantId: "laptop-grant-000000", readHealth: "ok", sampleHealth: "ok", environments: [], samples: [],
    assignments: [
      { kind: "current", assignmentKey: key("1"), runKey: key("r"), reference: { kind: "slice", key: "quarry-release/1" }, role: "implementation", state: "started", observedAt: now - 1_000, firstObservedAt: now - 2_000, execution: { source: "unknown" } },
      { kind: "current", assignmentKey: key("2"), runKey: key("r"), reference: { kind: "plan", key: "tidewater-charts" }, role: "planning", state: "started", observedAt: now - 1_000, firstObservedAt: now - 2_000, execution: { source: "unknown" } },
    ],
    transitions: [{ runKey: key("r"), sliceRef: "shared-parts/1", state: "ci", at: now - 1_000 }],
  };
  const receiver = { activity: () => ({ localName: "This PC", key: undefined,
    sources: [{ grant: report.grantId, peer: key("p"), name: "Laptop", status: "current", lastContact: now }],
    reports: [{ grant: report.grantId, peer: key("p"), name: "Laptop",
      target: { id: section.id, fingerprint: key("f"), generation: "00000000-0000-4000-8000-000000000001" },
      sentAt: now, seen: now, receivedTick: performance.now(), snapshot: report }] }) };
  const shared = receivedProject(section, receiver, new CombinedActivity(), now);
  assert.ok(shared.state === "available");
  const remote = shared.tasks.filter((one) => one.machine !== undefined);
  assert.deepEqual(remote.map((one) => projectIn(shared, one)).sort(), ["Quarry", "Tidewater"]);
  const waits = shared.sharing?.waits ?? [];
  assert.deepEqual(waits.map((one) => projectIn(shared, one)), ["Shared"]);
});

test("the demo's Lantern has four projects, a plan without an area and one that is only in a worktree", () => {
  const { sections } = buildDemo("combined", { content: readPlan, set: readPlanSet });
  const section = sections.filter(isProjectSection).map(({ data }) => data).find(({ name }) => name === "Lantern");
  const hub = sections.filter(isHubSection).map(({ data }) => data).find(({ name }) => name === "Lantern");
  assert.ok(section?.state === "available" && hub?.status === "available");

  assert.deepEqual(section.projects, PROJECTS);
  assert.deepEqual(hub.projects?.map(({ name }) => name), PROJECTS);
  assert.deepEqual(section.problems.filter((problem) => !problem.includes("Add an Area")), []);
  assert.deepEqual(section.plans.filter((one) => one.project === undefined).map(({ name }) => name), ["repository-scripts.md"]);
  assert.deepEqual(hub.plans.map(({ name, project }) => [name, project]), section.plans.map(({ name, project }) => [name, project]));
  assert.ok(!section.plans.some(({ name }) => name === "quarry-export.md"), "only the worktree has it");
  assert.equal(section.planVersions.find(({ plan: name }) => name === "quarry-export.md")?.project, "Quarry");
  assert.deepEqual(section.worktrees.map((one) => [one.branch, one.project]), [
    ["quarry-export-draft", undefined], ["beacon-map-layers-3", "Beacon"], ["tidewater-charts-2", "Tidewater"], ["try-a-library", undefined],
  ]);
  assert.deepEqual(hub.activity?.items.map((one) => one.project), ["Beacon", undefined]);
});
