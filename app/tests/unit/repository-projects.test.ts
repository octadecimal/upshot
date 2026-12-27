import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { utimesSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";

import { buildDemo } from "../../demo/index.ts";
import { readLocalActivity, readPlanSet, readProject, storeFolder } from "../../server/builder/index.ts";
import type { Sample } from "../../server/protocol/index.ts";
import { openRegistry, publishObservation } from "../../server/library/index.ts";
import { readDetail } from "../../server/machines/detail-source.ts";
import { readSummary } from "../../server/machines/summary-source.ts";
import { readPlan } from "../../server/plans/index.ts";
import { CombinedActivity } from "../../server/snapshots/combined.ts";
import { type MachineActivity, receivedProject, sharedProject } from "../../server/snapshots/sharing.ts";
import { consent } from "../../server/t3-sync/index.ts";
import { setImmediate as turn } from "node:timers/promises";
import { openDataCore } from "../../server/data/index.ts";
import type { ActivityReport } from "../../shared/activity-report.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { projectIn } from "../../shared/repository-projects.ts";
import { isHubSection, isProjectSection } from "../../shared/sections.ts";
import { build, newHome } from "./fixtures.ts";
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
  const report = (assignments: Record<string, unknown>[], observedAt = Date.now() + 1_000) => {
    publishObservation(registry, { version: 1, projectId: registration.id, runId, observedAt, assignments }, observedAt);
  };
  const read = (samples: Sample[] = []) => {
    const built = readProject({ home, registration, now: Date.now() + 2_000, fresh: true, known: [], samples });
    const { section, hub, phoneHub, liveTasks, hasProjectFolders } = built;
    assert.ok(section.state === "available");
    assert.ok(hub.status === "available");
    return { section, hub, phoneHub, liveTasks, hasProjectFolders };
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
  const { section, hub, hasProjectFolders } = read();

  assert.equal(hasProjectFolders, true);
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
  // The plan detail feed is sent only for an origin's default branch, and only for plans without a problem.
  process.env["GIT_AUTHOR_DATE"] = process.env["GIT_COMMITTER_DATE"] = DATE;
  commitFiles(root, { "docs/plans/loose-ends.md": plan("Loose ends", "Tooling") });
  delete process.env["GIT_AUTHOR_DATE"];
  delete process.env["GIT_COMMITTER_DATE"];
  trail();
  const origin = join(temporaryFolder(), "origin.git");
  git(root, "clone", "-q", "--bare", root, origin);
  git(root, "remote", "add", "origin", origin);
  git(root, "fetch", "-q", "origin");
  git(root, "remote", "set-head", "origin", "main");
  const beacon = read().section.worktrees[0]?.id;
  report([{ id: "by-branch", attemptId: "a", state: "completed", title: "By branch", worktreeKey: beacon }]);
  const started = countPrograms(t);
  const measure = () => {
    const before = started();
    const built = read();
    const feed = JSON.stringify(readSummary(home, registration.id, () => 0));
    const programs = started() - before;
    const activity = readLocalActivity({ projectId: registration.id, grantId: "local-observations", correlationKey: Buffer.alloc(32),
      now: Date.now() + 2_000, store: storeFolder(home), checkouts: [], discoveryComplete: true, samples: [], sampleHealth: "ok" }).report;
    return { built, feed, activity, detail: readDetail(home, registration.id), programs };
  };
  const bare = (value: unknown) => JSON.stringify(value)
    .replace(/(?<![0-9a-f])[0-9a-f]{40}(?![0-9a-f])/g, "<commit>")
    .replace(/"head":"[0-9a-f]+"/g, '"head":"<commit>"')
    .replace(/"(assignmentsObservedAt|observedAt|reportedAt)":("[^"]*"|\d+)/g, '"$1":"<time>"');
  const unlabelled = (value: unknown): unknown => JSON.parse(JSON.stringify(value), (key, one: unknown) => key === "projects" || key === "project" ? undefined : one);

  const without = measure();
  assert.ok(without.programs > 0, "the count sees Git");
  assert.equal(without.activity.assignments.length, 1);
  assert.notEqual(without.detail, "failed");
  for (const section of [without.built.section, without.built.hub, without.built.phoneHub]) {
    assert.doesNotMatch(JSON.stringify(section), /"projects?":/);
  }

  write(root, { "docs/plans.md": index(true) });
  git(root, "add", "-A");
  process.env["GIT_COMMITTER_DATE"] = DATE;
  git(root, "commit", "-q", "--amend", "--no-edit", "--date", DATE);
  delete process.env["GIT_COMMITTER_DATE"];
  git(root, "push", "-q", "--force", "origin", "main");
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
  assert.equal(bare(listed.activity), bare(without.activity), "the activity report");
  assert.deepEqual(listed.detail, without.detail, "the plan detail feed");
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

test("only the PC Hub gets all the plans named by a session shared between tasks", () => {
  const { home, registration, report, read } = lantern(true);
  const key = session("linked session");
  const turn = `t3-${"a".repeat(24)}`;
  const before = read();
  report([
    { id: "build-a", attemptId: "one", state: "completed", sessionKey: key, sliceRef: "beacon-map/1" },
    { id: "build-b", attemptId: "two", state: "completed", t3AttemptId: turn, sliceRef: "tidewater-charts/1" },
    { id: "t3-linked", attemptId: turn, state: "completed", kind: "session", source: "t3", sessionKey: key },
  ]);
  const { hub, phoneHub, section } = read();
  assert.deepEqual(hub.sessionPlans, [{ session: key, plans: ["beacon-map.md", "tidewater-charts.md"] }]);
  assert.deepEqual(phoneHub, before.phoneHub);
  const activity = readLocalActivity({ projectId: registration.id, grantId: "local-observations", correlationKey: Buffer.alloc(32),
    now: Date.now() + 2_000, store: storeFolder(home), checkouts: [], discoveryComplete: true, samples: [], sampleHealth: "ok" }).report;
  const feed = readSummary(home, registration.id, () => 0);
  const otherMachine = readDetail(home, registration.id);
  for (const payload of [section, phoneHub, feed, otherMachine, activity]) {
    const text = JSON.stringify(payload);
    assert.doesNotMatch(text, /sessionPlans/);
    assert.ok(!text.includes(key));
  }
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
    ["beacon-map-layers-3-1", undefined],
  ]);
  assert.deepEqual(hub.activity?.items.map((one) => one.project), ["Beacon", undefined]);
});

for (const live of [false, true]) {
  test(`a hook session and ${live ? "a live" : "a stored"} T3 session with one session key have one place on the task and the activity`, () => {
    const { registration, report, read } = lantern(true, TREES);
    const beacon = read().section.worktrees.find((one) => one.branch === "beacon-map-1")?.id;
    const sessionKey = session("both");
    const record = (id: string, source: string, more: Record<string, unknown> = {}) =>
      ({ id, attemptId: `${id}-1`, state: "started", title: "Session", kind: "session", source, sessionKey, ...more });
    const t3 = `t3-${sessionKey.slice(0, 16)}`;
    report([record("hooked", "claude-hook", { worktreeKey: beacon }), ...(live ? [] : [record(t3, "t3")])]);
    const sample: Sample = { sessionKey, attemptId: `t3-${sessionKey.slice(0, 24)}`, checkout: registration.id, observedAt: Date.now() + 1_500, state: "started" };
    // The sample is newer than the report, so it stays live beside the hook's record.
    const { section, hub, liveTasks } = read(live ? [sample] : []);
    const tasks = live ? liveTasks : section.tasks;
    assert.deepEqual(tasks?.map((one) => [one.id, projectIn(section, one)]), [[t3, "Beacon"]]);
    assert.deepEqual(hub.activity?.items.map((one) => one.project), ["Beacon"]);
  });
}

type Reference = Extract<ActivityReport["assignments"][number], { kind: "current" }>["reference"];

/** A sender's view of its own tasks. With `child`, one child proof names all of them. */
function shareLocal(section: AvailableProject, tasks: readonly (readonly [string, Reference])[], child = false): AvailableProject {
  const now = Date.now() + 2_000;
  const rows = tasks.map(([id, reference]) => ({
    id, row: { kind: "current" as const, assignmentKey: session(id), runKey: session("r"), reference, role: "implementation" as const,
      state: "started" as const, observedAt: now - 1_000, firstObservedAt: now - 2_000, execution: { source: "unknown" as const } },
  }));
  const report: ActivityReport = {
    version: child ? 3 : 2, grantId: "local-observations", readHealth: "ok", sampleHealth: "ok", environments: [], samples: [], transitions: [],
    assignments: rows.map(({ row }) => row),
    ...(child && { children: { coverage: "partial", proofs: rows.map(({ row }) => ({ key: session("child"), assignment: row.assignmentKey, observedAt: row.observedAt })) } }),
  };
  const machines: MachineActivity = {
    sender: { destination: () => null },
    receiver: { activity: () => ({ localName: "This PC", key: Buffer.alloc(32), sources: [], reports: [] }) },
  };
  const shared = sharedProject(section, machines, new CombinedActivity(), now,
    () => ({ report, ids: new Map(rows.map(({ id, row }) => [row.assignmentKey, id])) }));
  assert.ok(shared.state === "available");
  return shared;
}

test("sharing leaves a local task its place when the section does not show its plan", () => {
  const { report, read } = lantern(true, TREES);
  const beacon = read().section.worktrees.find((one) => one.branch === "beacon-map-1")?.id;
  const task = (id: string, planKey: string) => ({ id, attemptId: `${id}-1`, state: "started", title: id, kind: "plan", planKey, worktreeKey: beacon });
  report([task("gone-plan", "gone"), task("planning", "tidewater-charts")]);
  const { section } = read();
  const shared = shareLocal(section, [["gone-plan", { kind: "plan", key: "gone" }], ["planning", { kind: "plan", key: "tidewater-charts" }]]);

  const places = ({ tasks }: AvailableProject) => Object.fromEntries(tasks.map((one) => [one.id, projectIn(section, one)]));
  assert.deepEqual(places(section), { "gone-plan": "Beacon", planning: "Tidewater" });
  assert.deepEqual(places(shared), places(section));
  assert.ok(shared.tasks.every((one) => one.reporter === "This PC"), "both rows come from the sharing");
});

/** A task with a slice and one with a branch's label, each beside one that names something else. */
function conflicting(clock?: () => number) {
  const fixture = lantern(true, TREES);
  const beacon = fixture.read().section.worktrees.find((one) => one.branch === "beacon-map-1")?.id;
  const report = (id: string, more: Record<string, unknown>, verifiedChild?: string) => fixture.report([
    { id, attemptId: `${id}-1`, state: "started", title: id, ...more, ...(verifiedChild && { verifiedChild }) },
    { id: "other", attemptId: "other-1", state: "started", title: "other", sliceRef: "quarry-release/1", ...(verifiedChild && { verifiedChild }) },
  ], clock?.());
  return { ...fixture, beacon, report };
}

for (const [kind, id] of [["a slice", "by-slice"], ["a label", "by-branch"]] as const) {
  const fields = (beacon: string | undefined) => kind === "a slice" ? { sliceRef: "beacon-map/1" } : { worktreeKey: beacon };

  test(`a task with ${kind} and conflicting evidence has no place when a sender shares it`, () => {
    const { beacon, report, read } = conflicting();
    report(id, fields(beacon));
    const { section } = read();
    const reference: Reference = kind === "a slice" ? { kind: "slice", key: "beacon-map/1" } : { kind: "project" };
    const rows = [[id, reference], ["other", { kind: "slice", key: "quarry-release/1" }]] as const;
    const own = shareLocal(section, rows.slice(0, 1)).tasks.find((one) => one.reporter !== undefined);
    assert.ok(own);
    assert.equal(projectIn(section, own), "Beacon");

    const shared = shareLocal(section, rows, true).tasks.filter((one) => one.reporter !== undefined);
    assert.deepEqual(shared.map((one) => [one.sliceRef, projectIn(section, one)]), [[null, undefined]]);
  });

  test(`a task with ${kind} and conflicting evidence has no place beside its local child`, async (t) => {
    const { home, registration, beacon, report } = conflicting(() => Date.now());
    const core = openDataCore({ home, build: "001122334455", version: "4.1.0", workerFile: join(build, "worker.mjs") });
    t.after(() => core.close());
    const shown = async (verifiedChild?: string) => {
      report(id, fields(beacon), verifiedChild);
      await core.refresh();
      const data = core.sections.get(`project:${registration.id}`)?.data;
      assert.ok(data && "state" in data && data.state === "available");
      const task = data.tasks.find((one) => one.id === id || (kind === "a slice" && one.sliceRef === "beacon-map/1"));
      assert.ok(task);
      return { data, task };
    };
    const before = await shown();
    assert.equal(projectIn(before.data, before.task), "Beacon");

    const { data, task } = await shown(session("child"));
    assert.ok(task.verifiedChildUntil !== undefined);
    assert.deepEqual([task.sliceRef, projectIn(data, task)], [null, undefined]);
  });
}

/** What a read says about places: the names, and the labels on anything. */
const unplaced = (built: object) => assert.doesNotMatch(JSON.stringify(built), /"projects?":/);

test("a broken list on the default branch gives no names and no labels, names the problem, and leaves the rest", () => {
  const broken = lantern(true, TREES);
  commitFiles(broken.root, { "docs/plans.md": `${index(true)}- **Nowhere**\n` });
  broken.trail();
  const plain = lantern(false, TREES);
  const beacon = broken.read().section.worktrees.find((one) => one.branch === "beacon-map-1")?.id;
  broken.report([{ id: "by-branch", attemptId: "1", state: "started", title: "by-branch", worktreeKey: beacon }]);
  const { section, hub, phoneHub } = broken.read();

  unplaced({ section, hub, phoneHub });
  assert.equal(hub.activity?.items.length, 1);
  assert.ok(section.problems.some((problem) => problem.includes("Nowhere")), section.problems.join("\n"));
  assert.ok(hub.problems.some((problem) => problem.includes("Nowhere")), hub.problems.join("\n"));
  const without = plain.read();
  assert.deepEqual(section.plans, without.section.plans);
  assert.deepEqual(hub.plans, without.hub.plans);
  assert.deepEqual(hub.slices.map(({ ref }) => ref), without.hub.slices.map(({ ref }) => ref));
});

test("origin's default branch decides, not a registered checkout that is dirty, ahead and behind", () => {
  const { root, report, read } = lantern(true);
  const origin = join(temporaryFolder(), "origin.git");
  git(root, "clone", "-q", "--bare", root, origin);
  git(root, "remote", "add", "origin", origin);
  commitFiles(root, { "docs/note.md": "A later commit.\n" });
  git(root, "push", "-q", "origin", "main");
  git(root, "fetch", "-q", "origin");
  git(root, "remote", "set-head", "origin", "main");
  git(root, "reset", "-q", "--hard", "HEAD~1");
  commitFiles(root, { "docs/plans.md": `${index(false)}\n## Projects\n\n- **Shared**\n`, "docs/plans/beacon-map.md": plan("Map layers", "Tidewater") });
  write(root, { "docs/plans.md": index(false), "docs/plans/shared-parts.md": plan("Interface parts", "Quarry") });
  assert.equal(git(root, "rev-list", "--left-right", "--count", "origin/main...HEAD").trim(), "1\t1");
  assert.notEqual(git(root, "status", "--porcelain"), "");
  report([{ id: "planning", attemptId: "1", state: "started", title: "planning", kind: "plan", planKey: "beacon-map" }]);
  const { section, hub, hasProjectFolders } = read();

  assert.equal(hasProjectFolders, true);
  assert.deepEqual(section.projects, PROJECTS);
  assert.deepEqual(hub.projects?.map(({ name }) => name), PROJECTS);
  for (const plans of [section.plans, hub.plans]) {
    const places = Object.fromEntries(plans.map((one) => [one.name, one.project]));
    assert.deepEqual([places["beacon-map.md"], places["shared-parts.md"]], ["Beacon", "Shared"]);
  }
  assert.deepEqual(section.tasks.map((one) => projectIn(section, one)), ["Beacon"]);
});

test("a repository whose Hub section is unavailable has no names, also when its checkout has the section", () => {
  const { home, root, registration } = lantern(true, TREES);
  git(root, "branch", "-m", "work");
  const { section, hub, phoneHub } = readProject({ home, registration, now: Date.now(), fresh: true, known: [] });
  assert.equal(hub.status, "unavailable");
  assert.ok(section.state === "available");
  assert.ok(section.plans.length > 0);
  unplaced({ section, hub, phoneHub });
});

test("two plans of one project give its label, and two projects leave it to the counted slice branch", () => {
  const { root, report, read, trail } = lantern(true, TREES);
  commitFiles(root, { "docs/plans/shared-parts.md": plan("Interface parts", "Beacon") });
  trail();
  const tidewater = read().section.worktrees.find((one) => one.branch === "dh/tidewater-charts-1")?.id;
  const planning = (id: string, plans: readonly string[]) => plans.map((planKey) =>
    ({ id, attemptId: `${id}-${planKey}`, state: "started", title: id, kind: "plan", planKey, worktreeKey: tidewater }));
  const two = ["beacon-map", "quarry-release"];
  report([
    ...planning("one-project", ["beacon-map", "shared-parts"]),
    ...planning("two-projects", two),
    ...two.map((planKey) => ({ id: "no-branch", attemptId: planKey, state: "started", title: "no-branch", kind: "plan", planKey })),
  ]);
  const { section } = read();
  assert.deepEqual(Object.fromEntries(section.tasks.map((one) => [one.id, one.project ?? null])),
    { "one-project": "Beacon", "two-projects": "Tidewater", "no-branch": null });
});

for (const [when, time] of [["after the record's last report", (): Date => new Date(Date.now() + 3_600_000)], ["at an unknown time", (): Date => new Date(0)]] as const) {
  test(`a worktree switched ${when} gives no label on the task and none on the activity`, () => {
    const { root, report, read } = lantern(true, TREES);
    const beacon = read().section.worktrees.find((one) => one.branch === "beacon-map-1")?.id;
    report([{ id: "by-branch", attemptId: "1", state: "started", title: "by-branch", worktreeKey: beacon }]);
    const labels = () => {
      const { section, hub } = read();
      return [section.tasks.map((one) => one.project), hub.activity?.items.map((one) => one.project)];
    };
    assert.deepEqual(labels(), [["Beacon"], ["Beacon"]]);
    utimesSync(join(root, ".git", "worktrees", "tree-0", "HEAD"), time(), time());
    assert.deepEqual(labels(), [[undefined], [undefined]]);
  });
}

/** The task that the section shows, or a failure, with its place. */
function placeOf(section: AvailableProject, tasks: AvailableProject["tasks"] | undefined, id: string): string | undefined {
  const task = tasks?.find((one) => one.id === id);
  assert.ok(task, id);
  return projectIn(section, task);
}

/** Work that both a task and the Hub's activity show has one place. */
function agrees(section: AvailableProject, tasks: AvailableProject["tasks"], activity: readonly { id: string; project?: string | undefined }[]): void {
  for (const item of activity) {
    const task = tasks.find((one) => one.id === item.id);
    if (task) assert.equal(item.project, projectIn(section, task), item.id);
  }
}

const TWO_TASKS = [...TREES, { branch: "quarry-release-1" }];
const ORDERS = [["beacon-map", "tidewater-charts"], ["tidewater-charts", "beacon-map"]] as const;

for (const live of [false, true]) {
  for (const order of ORDERS) {
    for (const counted of [true, false]) {
      test(`a ${live ? "live" : "stored"} session that did ${order.join(" then ")} ${counted ? "with" : "without"} a counted branch is not placed by one of them`, () => {
        const { registration, report, read } = lantern(true, TWO_TASKS);
        const quarry = read().section.worktrees.find((one) => one.branch === "quarry-release-1")?.id;
        assert.ok(quarry);
        const sessionKey = session("two tasks");
        const now = Date.now();
        for (const [position, planKey] of order.entries()) {
          report([{ id: planKey, attemptId: `${planKey}-1`, state: "completed", title: planKey, kind: "plan", planKey, sessionKey }], now + 100 * position);
        }
        const id = live ? `t3-${sessionKey.slice(0, 16)}` : "goes-on";
        if (!live) {
          report([{ id, attemptId: `${id}-1`, state: "started", title: "Goes on", kind: "session", source: "claude-hook", sessionKey,
            ...(counted && { worktreeKey: quarry }) }], now + 1_000);
        }
        const sample: Sample = { sessionKey, attemptId: `t3-${sessionKey.slice(0, 24)}`,
          checkout: counted ? quarry : registration.id, observedAt: now + 1_500, state: "started" };
        const { section, hub, liveTasks } = read(live ? [sample] : []);
        const tasks = live ? liveTasks : section.tasks;

        assert.equal(placeOf(section, tasks, id), counted ? "Quarry" : undefined);
        assert.deepEqual([placeOf(section, tasks, "beacon-map"), placeOf(section, tasks, "tidewater-charts")], ["Beacon", "Tidewater"]);
        agrees(section, tasks ?? [], hub.activity?.items ?? []);
      });
    }
  }
}

test("a task keeps its own place when another task's session records have its ID", () => {
  const { report, read } = lantern(true, TREES);
  const sessionKey = session("borrowed");
  const now = Date.now();
  report([{ id: "alpha", attemptId: "alpha-1", state: "completed", title: "alpha", kind: "plan", planKey: "beacon-map" }], now);
  report([{ id: "beta", attemptId: "beta-1", state: "completed", title: "beta", kind: "plan", planKey: "tidewater-charts", sessionKey }], now + 100);
  report([{ id: "alpha", attemptId: "alpha-2", state: "completed", title: "alpha", kind: "session", source: "claude-hook", sessionKey }], now + 200);
  const { section, hub } = read();
  assert.deepEqual([placeOf(section, section.tasks, "alpha"), placeOf(section, section.tasks, "beta")], ["Beacon", "Tidewater"]);
  agrees(section, section.tasks, hub.activity?.items ?? []);
});

test("listed folders qualify live coverage through sync transitions without appearing in Hub", async t => {
  const { home, registration, report } = lantern(true);
  report([{ id: "finished", attemptId: "finished-1", title: "Finished", state: "completed", sliceRef: "beacon-map/1" }], Date.now() - 1000);
  write(home, { behavior: `${registration.id} complete-count` });
  let answer = Promise.withResolvers<{ environmentId: string; output: string }>();
  const core = openDataCore({
    home, build: "001122334455", version: "4.1.0", workerFile: join(build, "worker.mjs"),
    cli: () => answer.promise,
  });
  t.after(() => core.close());
  await core.refresh();
  const id = registration.id;
  const coverage = (expected: "complete" | "incomplete") => {
    const project = core.sections.get(`project:${id}`);
    const overview = core.sections.get("overview");
    assert.ok(project && isProjectSection(project) && project.data.state === "available");
    assert.equal(project.data.activeCount.coverage, expected, JSON.stringify(project.data.sources));
    assert.ok(overview?.name === "overview");
    assert.equal(overview.data.activeCount.coverage, expected);
  };
  const spin = async (predicate: () => boolean) => {
    const limit = performance.now() + 5000;
    while (!predicate()) {
      assert.ok(performance.now() < limit, "Expected a sync health transition");
      await turn();
    }
  };
  const sync = core.sync;
  assert.ok(sync);
  const hub = core.sections.get(`hub:${id}`);
  assert.ok(hub && isHubSection(hub) && hub.data.status === "available");
  assert.deepEqual(hub.data.projects, PROJECTS.map(name => ({ name })));
  coverage("complete");
  const readHealth = () => core.activityReport?.(id, "test-project-grant", new Uint8Array(32)).readHealth;
  assert.equal(readHealth(), "ok");
  const enable = (on: boolean) => {
    consent(home, on);
    assert.equal(sync.status().enabled, on);
    coverage(on ? "incomplete" : "complete");
    if (!on) assert.equal(readHealth(), "ok");
  };
  enable(true);
  assert.equal(sync.activity(id, Date.now()).sampleHealth, "unread");
  answer.resolve({ environmentId: "local", output: "[]" });
  await spin(() => sync.activity(id, Date.now()).sampleHealth === "ok");
  coverage("incomplete");
  assert.equal(readHealth(), "partial");
  enable(false);
  answer = Promise.withResolvers();
  enable(true);
  answer.reject(new Error("List failed"));
  await spin(() => sync.activity(id, Date.now()).sampleHealth === "failed");
  coverage("incomplete");
  enable(false);
});
