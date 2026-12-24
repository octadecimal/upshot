import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { buildHubSection } from "../../server/builder/index.ts";
import { openDataCore } from "../../server/data/index.ts";
import {
  clearPlanHistoryCache,
  loadProjectPlans,
  loadVerifiedHubPlans,
  readPlanFirstSeen,
  readPlanHistory,
} from "../../server/library/index.ts";
import { parsePlans } from "../../server/plan-tools/index.ts";
import { PcSessions, type Session } from "../../server/sessions/index.ts";
import { hubSectionSchema } from "../../shared/hub.ts";
import { isHubSection, isProjectSection, type StreamEvent } from "../../shared/sections.ts";
import { startDemoServer } from "./demo-server.ts";
import { build, newHome, stopAtEnd } from "./fixtures.ts";
import { temporaryFolder } from "./git-fixture.ts";
import { openStore } from "./store-fixture.ts";
import { openStream } from "./stream-fixture.ts";

const ID = "b1".repeat(32);

function git(cwd: string, args: string[], env: NodeJS.ProcessEnv = {}): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Fixture Author",
      GIT_AUTHOR_EMAIL: "author@example.test",
      GIT_COMMITTER_NAME: "Fixture Author",
      GIT_COMMITTER_EMAIL: "author@example.test",
      ...env,
    },
  });
}

function writeFiles(root: string, files: Readonly<Record<string, string>>): void {
  for (const [rel, text] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, text, "utf8");
  }
}

function commitAt(root: string, message: string, iso: string): string {
  git(root, ["add", "-A"]);
  git(root, ["commit", "-q", "-m", message], { GIT_AUTHOR_DATE: iso, GIT_COMMITTER_DATE: iso });
  return git(root, ["rev-parse", "HEAD"]).trim();
}

function initRepo(branch = "main"): string {
  const root = temporaryFolder();
  git(root, ["init", "-q", "-b", branch]);
  git(root, ["config", "core.autocrlf", "false"]);
  return root;
}

function indexFor(...names: string[]): string {
  return [
    "# Planning index",
    "",
    "| Document | Read when |",
    "| --- | --- |",
    ...names.map((name) => `| [${name}](plans/${name}) | Test plan |`),
    "",
  ].join("\n");
}

function planDoc(title: string, state: string, slices: readonly string[] = []): string {
  const body = slices.length > 0 ? slices.join("\n\n") : "### Slice 1: First\n\n- **Status:** proposed\n\n**Outcome** Ship it.";
  return `# ${title}\n\n**Status:** ${state}\n\n## Slices\n\n${body}\n`;
}

function withOrigin(root: string, branch = "main", oid = "HEAD"): string {
  const resolved = git(root, ["rev-parse", oid]).trim();
  git(root, ["remote", "add", "origin", "../unused-origin"]);
  git(root, ["update-ref", `refs/remotes/origin/${branch}`, resolved]);
  git(root, ["symbolic-ref", "refs/remotes/origin/HEAD", `refs/remotes/origin/${branch}`]);
  git(root, ["branch", `--set-upstream-to=origin/${branch}`]);
  return resolved;
}

test("Hub reads only the single verified default-branch commit across dirty, behind, diverged, and feature-branch checkouts", () => {
  clearPlanHistoryCache();
  const root = initRepo("main");
  const t1 = "2026-12-01T10:00:00.000Z";
  const t2 = "2026-12-02T10:00:00.000Z";
  const t3 = "2026-12-03T10:00:00.000Z";

  writeFiles(root, {
    "docs/plans.md": indexFor("alpha.md"),
    "docs/plans/alpha.md": planDoc("Alpha v1", "proposed"),
  });
  const c1 = commitAt(root, "add alpha", t1);

  writeFiles(root, {
    "docs/plans.md": indexFor("alpha.md"),
    "docs/plans/alpha.md": planDoc("Alpha Committed", "active", [
      "### Slice 1: Core\n\n- **Status:** merged in #12\n\n**Outcome** Done.",
    ]),
  });
  const c2 = commitAt(root, "update alpha on default", t2);
  withOrigin(root, "main", c2);

  const expectCommitted = (label: string) => {
    const hub = buildHubSection({ id: ID, name: "Atlas", root });
    assert.equal(hub.status, "available", label);
    assert.equal(hub.branch, "origin/main", label);
    assert.equal(hub.commit, c2, label);
    assert.equal(hub.noPlans, false, label);
    assert.equal(hub.history, "available", label);
    assert.deepEqual(hub.plans.map((p) => ({ name: p.name, title: p.title, state: p.state, firstSeenAt: p.firstSeenAt, unreadableSlices: p.unreadableSlices })), [
      { name: "alpha.md", title: "Alpha Committed", state: "active", firstSeenAt: t1, unreadableSlices: 0 },
    ], label);
    assert.deepEqual(hub.slices.map((s) => ({ ref: s.ref, state: s.state })), [{ ref: "alpha/1", state: "merged" }], label);
  };

  // 1. Dirty checkout: different title, state, and extra local plan.
  writeFiles(root, {
    "docs/plans.md": indexFor("alpha.md", "dirty.md"),
    "docs/plans/alpha.md": planDoc("Alpha Dirty", "superseded", [
      "### Slice 1: Core\n\n- **Status:** proposed\n\n**Outcome** Dirty.",
    ]),
    "docs/plans/dirty.md": planDoc("Dirty Plan", "proposed"),
  });
  expectCommitted("dirty checkout");
  // Existing project reader still reads working tree when dirty.
  assert.equal(loadProjectPlans(root).loaded?.plans.some((p) => p.name === "dirty.md"), true);

  // Clean working tree before moving HEAD.
  rmSync(join(root, "docs", "plans", "dirty.md"));
  git(root, ["checkout", "--", "."]);

  // 2. Behind checkout (HEAD at c1, origin/main at c2).
  git(root, ["reset", "--hard", "-q", c1]);
  expectCommitted("behind checkout");

  // 3. Diverged checkout (local commit ahead of c1 while origin/main is at c2).
  writeFiles(root, {
    "docs/plans.md": indexFor("alpha.md", "local.md"),
    "docs/plans/alpha.md": planDoc("Alpha Diverged", "complete"),
    "docs/plans/local.md": planDoc("Local Diverged Plan", "active"),
  });
  commitAt(root, "diverge locally", t3);
  expectCommitted("diverged checkout");

  // 4. Feature-branch checkout with different plans.
  git(root, ["switch", "-q", "-c", "feat/other"]);
  writeFiles(root, {
    "docs/plans.md": indexFor("feature.md"),
    "docs/plans/feature.md": planDoc("Feature Only", "proposed"),
  });
  rmSync(join(root, "docs", "plans", "alpha.md"));
  rmSync(join(root, "docs", "plans", "local.md"));
  commitAt(root, "feature branch plans", "2026-12-04T10:00:00.000Z");
  expectCommitted("feature branch checkout");
});

test("Hub handles repositories without a remote, without a verified default branch, with no plans, and with unreadable commits", () => {
  clearPlanHistoryCache();

  // 1. Local-only repo (no remote) on master, dirty and feature-branch checkouts still read local master commit.
  const localOnly = initRepo("master");
  const t1 = "2026-12-01T08:00:00.000Z";
  writeFiles(localOnly, {
    "docs/plans.md": indexFor("solo.md"),
    "docs/plans/solo.md": planDoc("Solo Committed", "active"),
  });
  const masterOid = commitAt(localOnly, "initial master", t1);
  writeFiles(localOnly, { "docs/plans/solo.md": planDoc("Solo Dirty", "superseded") });
  const dirtyLocal = buildHubSection({ id: ID, name: "Solo", root: localOnly });
  assert.equal(dirtyLocal.status, "available");
  assert.equal(dirtyLocal.branch, "master");
  assert.equal(dirtyLocal.commit, masterOid);
  assert.equal(dirtyLocal.plans[0]?.title, "Solo Committed");
  assert.equal(dirtyLocal.plans[0].firstSeenAt, t1);

  git(localOnly, ["checkout", "--", "."]);
  git(localOnly, ["switch", "-q", "-c", "feature"]);
  writeFiles(localOnly, { "docs/plans/solo.md": planDoc("Solo Feature", "complete") });
  commitAt(localOnly, "feature edit", "2026-12-02T08:00:00.000Z");
  const featureLocal = buildHubSection({ id: ID, name: "Solo", root: localOnly });
  assert.equal(featureLocal.status, "available");
  assert.equal(featureLocal.branch, "master");
  assert.equal(featureLocal.commit, masterOid);
  assert.equal(featureLocal.plans[0]?.title, "Solo Committed");

  // 2. Repo with a remote but NO verified default branch -> unavailable, never falls back to working tree.
  const noDefault = initRepo("main");
  writeFiles(noDefault, {
    "docs/plans.md": indexFor("local.md"),
    "docs/plans/local.md": planDoc("Unverified Local", "active"),
  });
  commitAt(noDefault, "local only commit", t1);
  git(noDefault, ["remote", "add", "origin", "../unused-origin"]);
  const unverified = buildHubSection({ id: ID, name: "Unverified", root: noDefault });
  assert.deepEqual(unverified, { id: ID, name: "Unverified", status: "unavailable", reason: "no-default-branch" });

  // 3. Verified default commit with no plans -> available with noPlans: true.
  const emptyRepo = initRepo("main");
  writeFiles(emptyRepo, { "README.md": "# Hello\n" });
  const emptyOid = commitAt(emptyRepo, "init", t1);
  const emptyHub = buildHubSection({ id: ID, name: "Empty", root: emptyRepo });
  assert.equal(emptyHub.status, "available");
  assert.equal(emptyHub.branch, "main");
  assert.equal(emptyHub.commit, emptyOid);
  assert.equal(emptyHub.noPlans, true);
  assert.deepEqual(emptyHub.plans, []);
  assert.deepEqual(emptyHub.slices, []);

  // 4. Commit that cannot be read: symlink in docs/plans.md in the committed tree.
  const symlinkRepo = initRepo("main");
  writeFiles(symlinkRepo, {
    "other.md": "# Not allowed\n",
    "docs/plans/p.md": planDoc("P", "proposed"),
  });
  // Stage a symlink blob (mode 120000) directly in the Git index so the test is cross-platform.
  git(symlinkRepo, ["add", "other.md", "docs/plans/p.md"]);
  const linkOid = execFileSync("git", ["hash-object", "-w", "--stdin"], {
    cwd: symlinkRepo,
    input: "../other.md",
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  git(symlinkRepo, ["update-index", "--add", "--cacheinfo", `120000,${linkOid},docs/plans.md`]);
  git(symlinkRepo, ["commit", "-q", "-m", "symlink index"], { GIT_AUTHOR_DATE: t1, GIT_COMMITTER_DATE: t1 });
  const refused = buildHubSection({ id: ID, name: "Symlink", root: symlinkRepo });
  assert.deepEqual(refused, { id: ID, name: "Symlink", status: "unavailable", reason: "unreadable" });

  // 5. Commit whose tree object is corrupt/missing -> unreadable.
  const corruptRepo = initRepo("main");
  writeFiles(corruptRepo, {
    "docs/plans.md": indexFor("p.md"),
    "docs/plans/p.md": planDoc("Corrupt", "active"),
  });
  const corruptCommit = commitAt(corruptRepo, "add plan", t1);
  const treeOid = git(corruptRepo, ["rev-parse", `${corruptCommit}^{tree}`]).trim();
  const objPath = join(corruptRepo, ".git", "objects", treeOid.slice(0, 2), treeOid.slice(2));
  if (existsSync(objPath)) {
    rmSync(objPath, { force: true });
    const corrupt = loadVerifiedHubPlans(corruptRepo);
    assert.deepEqual(corrupt, { status: "unavailable", reason: "unreadable" });
  }
});

test("Hub default-branch resolution is independent of checked-out branch with absent, dangling, or competing remote refs", () => {
  clearPlanHistoryCache();
  const t1 = "2026-12-01T10:00:00.000Z";
  const t2 = "2026-12-02T10:00:00.000Z";
  const t3 = "2026-12-03T10:00:00.000Z";
  const t4 = "2026-12-04T10:00:00.000Z";

  // 1. The only default-named remote ref is origin/main, independent of the checkout.
  const absentHead = initRepo("main");
  writeFiles(absentHead, {
    "docs/plans.md": indexFor("alpha.md"),
    "docs/plans/alpha.md": planDoc("Alpha Main", "active"),
  });
  const absentOid = commitAt(absentHead, "initial main", t1);
  git(absentHead, ["remote", "add", "origin", "../unused-origin"]);
  git(absentHead, ["update-ref", "refs/remotes/origin/main", absentOid]);
  git(absentHead, ["branch", "--set-upstream-to=origin/main"]);

  const expectOriginMain = () => {
    const hub = buildHubSection({ id: ID, name: "AbsentHead", root: absentHead });
    assert.equal(hub.status, "available");
    assert.equal(hub.branch, "origin/main");
    assert.equal(hub.commit, absentOid);
  };
  expectOriginMain();
  const dashboardAbsent = loadProjectPlans(absentHead);
  assert.equal(dashboardAbsent.historyAnchor?.source, "origin/main");
  assert.equal(dashboardAbsent.historyAnchor.commitOid, absentOid);

  git(absentHead, ["switch", "-q", "-c", "feat/check"]);
  expectOriginMain();

  git(absentHead, ["checkout", "-q", "--detach", absentOid]);
  expectOriginMain();

  // Dangling or non-origin origin/HEAD -> also unavailable.
  git(absentHead, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/deleted"]);
  assert.deepEqual(loadVerifiedHubPlans(absentHead), { status: "unavailable", reason: "no-default-branch" });
  git(absentHead, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/heads/main"]);
  assert.deepEqual(loadVerifiedHubPlans(absentHead), { status: "unavailable", reason: "no-default-branch" });

  // 2. Competing/stale remote refs: origin/HEAD points at origin/master while origin/main exists
  // and local main tracks origin/main. Hub selects origin/master identically across main (aligned,
  // behind, diverged), feature branch, and detached HEAD, while Dashboard keeps its existing resolver.
  const competing = initRepo("master");
  writeFiles(competing, {
    "docs/plans.md": indexFor("master-plan.md"),
    "docs/plans/master-plan.md": planDoc("Master Default Plan", "active"),
  });
  const cMaster = commitAt(competing, "master plan", t1);

  git(competing, ["switch", "-q", "-c", "main"]);
  writeFiles(competing, {
    "docs/plans.md": indexFor("main-plan.md"),
    "docs/plans/main-plan.md": planDoc("Main Plan v1", "active"),
  });
  rmSync(join(competing, "docs", "plans", "master-plan.md"));
  const cMain1 = commitAt(competing, "main plan v1", t2);

  writeFiles(competing, {
    "docs/plans/main-plan.md": planDoc("Main Plan v2", "active"),
  });
  const cMain2 = commitAt(competing, "main plan v2", t3);

  git(competing, ["remote", "add", "origin", "../unused-origin"]);
  git(competing, ["update-ref", "refs/remotes/origin/master", cMaster]);
  git(competing, ["update-ref", "refs/remotes/origin/main", cMain2]);
  git(competing, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/master"]);
  git(competing, ["branch", "--set-upstream-to=origin/main"]);

  const expectOriginMaster = (label: string) => {
    const hub = buildHubSection({ id: ID, name: "Competing", root: competing });
    assert.equal(hub.status, "available", label);
    assert.equal(hub.branch, "origin/master", label);
    assert.equal(hub.commit, cMaster, label);
    assert.deepEqual(hub.plans.map((p) => p.title), ["Master Default Plan"], label);
  };

  // main aligned with origin/main
  expectOriginMaster("main aligned with origin/main");
  assert.equal(loadProjectPlans(competing).historyAnchor?.source, "origin/main");

  // main behind origin/main
  git(competing, ["reset", "--hard", "-q", cMain1]);
  expectOriginMaster("main behind origin/main");
  const dashboardBehind = loadProjectPlans(competing);
  assert.equal(dashboardBehind.sources.plansRef, "origin/main");
  assert.equal(dashboardBehind.sources.plansCheckoutBehind, 1);

  // main diverged from origin/main
  writeFiles(competing, {
    "docs/plans/main-plan.md": planDoc("Main Diverged Local", "superseded"),
  });
  commitAt(competing, "diverge main locally", t4);
  expectOriginMaster("main diverged from origin/main");

  // feature branch
  git(competing, ["switch", "-q", "-c", "feat/other"]);
  expectOriginMaster("feature branch");

  // detached HEAD at cMain2
  git(competing, ["checkout", "-q", "--detach", cMain2]);
  expectOriginMaster("detached HEAD");
});

test("Hub distinguishes tracked plan markdown without an index (unreadable) from a commit with no plan data (available empty)", () => {
  clearPlanHistoryCache();
  const t1 = "2026-12-01T10:00:00.000Z";
  const t2 = "2026-12-02T10:00:00.000Z";

  // 1. Tracked docs/plans/*.md without docs/plans.md -> unavailable (unreadable).
  const missingIndex = initRepo("main");
  writeFiles(missingIndex, {
    "docs/plans/orphan.md": planDoc("Orphan Plan", "active"),
  });
  const c1 = commitAt(missingIndex, "plan without index", t1);
  assert.deepEqual(loadVerifiedHubPlans(missingIndex), { status: "unavailable", reason: "unreadable" });
  assert.deepEqual(buildHubSection({ id: ID, name: "MissingIndex", root: missingIndex }), {
    id: ID,
    name: "MissingIndex",
    status: "unavailable",
    reason: "unreadable",
  });

  // Same behavior with verified remote origin/HEAD, while existing Dashboard loadProjectPlans on a
  // cleanly behind checkout keeps its unchanged null-loaded remote fallback.
  writeFiles(missingIndex, { "docs/plans/second.md": planDoc("Second Orphan", "proposed") });
  const c2 = commitAt(missingIndex, "second plan without index", t2);
  withOrigin(missingIndex, "main", c2);
  git(missingIndex, ["reset", "--hard", "-q", c1]);
  assert.deepEqual(buildHubSection({ id: ID, name: "MissingIndex", root: missingIndex }), {
    id: ID,
    name: "MissingIndex",
    status: "unavailable",
    reason: "unreadable",
  });
  const dashboardMissingIndex = loadProjectPlans(missingIndex);
  assert.equal(dashboardMissingIndex.loaded, null);
  assert.equal(dashboardMissingIndex.sources.plansRef, "origin/main");
  assert.equal(dashboardMissingIndex.sources.plansCheckoutBehind, 1);

  // 2. Commit with docs/ and non-plan assets under docs/plans/ (no docs/plans.md and no top-level
  // docs/plans/*.md) -> available empty with noPlans: true.
  const noPlans = initRepo("main");
  writeFiles(noPlans, {
    "README.md": "# No plans\n",
    "docs/guide.md": "# Guide\n",
    "docs/plans/mockups/v1.html": "<p>mockup</p>\n",
  });
  const emptyOid = commitAt(noPlans, "docs without plans", t1);
  withOrigin(noPlans, "main", emptyOid);
  const emptyHub = buildHubSection({ id: ID, name: "NoPlans", root: noPlans });
  assert.equal(emptyHub.status, "available");
  assert.equal(emptyHub.branch, "origin/main");
  assert.equal(emptyHub.commit, emptyOid);
  assert.equal(emptyHub.noPlans, true);
  assert.deepEqual(emptyHub.plans, []);
  assert.deepEqual(emptyHub.slices, []);
});

test("parser and Hub count slices left out across every malformed shape", () => {
  const text = [
    "# Broken Slices",
    "",
    "**Status:** active",
    "",
    "## Slices",
    "",
    "### Slice 1: Good slice",
    "",
    "- **Status:** proposed",
    "",
    "**Outcome** Valid.",
    "",
    "### Slice 2: Malformed field list",
    "",
    "- **Status:** almost done",
    "",
    "**Outcome** Bad state.",
    "",
    "### Slice 3: Missing field list",
    "",
    "Just prose.",
    "",
    "### Slice 4: Old status line",
    "",
    "Status: proposed",
    "",
    "### Invalid Heading With Status",
    "",
    "- **Status:** proposed",
    "",
    "**Outcome** No slice id.",
    "",
  ].join("\n");

  const [parsed] = parsePlans([{ name: "broken.md", text }]);
  assert.ok(parsed !== undefined);
  assert.equal(parsed.slices.length, 1);
  assert.equal(parsed.unreadableSlices, 4);

  const root = initRepo("main");
  writeFiles(root, { "docs/plans.md": indexFor("broken.md"), "docs/plans/broken.md": text });
  commitAt(root, "add broken plan", "2026-12-05T10:00:00.000Z");
  const hub = buildHubSection({ id: ID, name: "Broken", root });
  assert.equal(hub.status, "available");
  assert.equal(hub.plans[0]?.unreadableSlices, 4);
  assert.equal(hub.slices.length, 1);
});

test("firstSeenAt covers squash, merge, exact/modified/unreadable renames, re-add, malformed first version, and older authorization", () => {
  clearPlanHistoryCache();
  const root = initRepo("main");
  const t1 = "2026-12-01T10:00:00.000Z";
  const t2 = "2026-12-02T10:00:00.000Z";
  const t3 = "2026-12-03T10:00:00.000Z";
  const t4 = "2026-12-04T10:00:00.000Z";
  const t5 = "2026-12-05T10:00:00.000Z";
  const t6 = "2026-12-06T10:00:00.000Z";
  const t7 = "2026-12-07T10:00:00.000Z";
  const t8 = "2026-12-08T10:00:00.000Z";
  const t9 = "2026-12-09T10:00:00.000Z";

  // Commit 1 (squash): initial plans, including a malformed first version and an older authorization date.
  writeFiles(root, {
    "docs/plans.md": indexFor("squash.md", "exact-old.md", "mod-old.md", "readd.md", "malformed.md", "early-auth.md"),
    "docs/plans/squash.md": planDoc("Squash Plan", "active"),
    "docs/plans/exact-old.md": planDoc("Exact Rename", "active"),
    "docs/plans/mod-old.md": planDoc("Modified Rename", "active", [
      "### Slice 1: Shared Identity\n\n- **Status:** proposed\n\n**Outcome** Keep date.",
    ]),
    "docs/plans/readd.md": planDoc("Returned Plan", "proposed"),
    "docs/plans/malformed.md": "Not even a heading or status line yet.\n",
    "docs/plans/early-auth.md": planDoc("Early Auth", "active", [
      "### Slice 1: Backdated\n\n- **Status:** authorized on Nov 15, 2026\n\n**Outcome** Older auth.",
    ]),
  });
  commitAt(root, "initial squash", t1);

  // Commit 2: fix malformed plan (M) -> firstSeenAt must remain t1.
  writeFiles(root, {
    "docs/plans/malformed.md": planDoc("Fixed Malformed", "active"),
  });
  commitAt(root, "fix malformed plan", t2);

  // Feature branch created at t3, merged with --no-ff at t4 -> firstSeenAt must be t4 (merge commit on first-parent).
  git(root, ["switch", "-q", "-c", "feat/merged-plan"]);
  writeFiles(root, {
    "docs/plans.md": indexFor("squash.md", "exact-old.md", "mod-old.md", "readd.md", "malformed.md", "early-auth.md", "merged.md"),
    "docs/plans/merged.md": planDoc("Merged Plan", "active"),
  });
  commitAt(root, "add merged plan on branch", t3);
  git(root, ["switch", "-q", "main"]);
  git(root, ["merge", "--no-ff", "-q", "-m", "Merge feat/merged-plan", "feat/merged-plan"], {
    GIT_AUTHOR_DATE: t4,
    GIT_COMMITTER_DATE: t4,
  });

  // Commit 5: exact-content rename (exact-old.md -> exact-new.md) -> keeps t1.
  git(root, ["mv", "docs/plans/exact-old.md", "docs/plans/exact-new.md"]);
  writeFiles(root, {
    "docs/plans.md": indexFor("squash.md", "exact-new.md", "mod-old.md", "readd.md", "malformed.md", "early-auth.md", "merged.md"),
  });
  commitAt(root, "exact rename", t5);

  // Commit 6: modified rename (mod-old.md -> mod-new.md) + unrelated delete/add check -> mod-new keeps t1.
  rmSync(join(root, "docs", "plans", "mod-old.md"));
  writeFiles(root, {
    "docs/plans.md": indexFor("squash.md", "exact-new.md", "mod-new.md", "readd.md", "malformed.md", "early-auth.md", "merged.md"),
    "docs/plans/mod-new.md": planDoc("Modified Rename Updated", "active", [
      "### Slice 1: Shared Identity\n\n- **Status:** active\n\n**Outcome** Still same slice.",
    ].map((s) => s.replace("active", "in progress"))),
  });
  commitAt(root, "modified rename", t6);

  // Commit 7: delete readd.md.
  rmSync(join(root, "docs", "plans", "readd.md"));
  writeFiles(root, {
    "docs/plans.md": indexFor("squash.md", "exact-new.md", "mod-new.md", "malformed.md", "early-auth.md", "merged.md"),
  });
  commitAt(root, "delete readd", t7);

  // Commit 8: re-add readd.md -> dates from return (t8).
  writeFiles(root, {
    "docs/plans.md": indexFor("squash.md", "exact-new.md", "mod-new.md", "malformed.md", "early-auth.md", "merged.md", "readd.md"),
    "docs/plans/readd.md": planDoc("Returned Plan Again", "proposed"),
  });
  commitAt(root, "readd plan", t8);

  // Commit 9: unrelated delete (squash.md) + add (unrelated.md) in the same commit -> unrelated.md gets t9 when readable.
  rmSync(join(root, "docs", "plans", "squash.md"));
  writeFiles(root, {
    "docs/plans.md": indexFor("exact-new.md", "mod-new.md", "malformed.md", "early-auth.md", "merged.md", "readd.md", "unrelated.md"),
    "docs/plans/unrelated.md": planDoc("Totally Different Plan", "proposed", [
      "### Slice 9: Distinct\n\n- **Status:** proposed\n\n**Outcome** Different.",
    ]),
  });
  const head = commitAt(root, "replace with unrelated", t9);

  const hub = buildHubSection({ id: ID, name: "Dates", root });
  assert.equal(hub.status, "available");
  assert.equal(hub.history, "available");
  const byName = new Map(hub.plans.map((p) => [p.name, p]));
  assert.equal(byName.get("exact-new.md")?.firstSeenAt, t1);
  assert.equal(byName.get("mod-new.md")?.firstSeenAt, t1);
  assert.equal(byName.get("malformed.md")?.firstSeenAt, t1);
  assert.equal(byName.get("merged.md")?.firstSeenAt, t4);
  assert.equal(byName.get("readd.md")?.firstSeenAt, t8);
  assert.equal(byName.get("unrelated.md")?.firstSeenAt, t9);
  // Older authorization date (Nov 15, 2026) never moves firstSeenAt earlier than the commit (Dec 1).
  assert.equal(byName.get("early-auth.md")?.firstSeenAt, t1);
  assert.equal(hub.slices.find((s) => s.plan === "early-auth.md")?.authorizedOn, "Nov 15, 2026");

  // Rename without readable text (blob byte limit too small for rename check):
  // exact-new.md still keeps t1 (OID match needs no text), non-rename plans keep their dates,
  // while mod-new.md and unrelated.md (commits with unmatched A+D whose text cannot be read) become null!
  const unreadableRename = readPlanFirstSeen(root, head, { maxBlobBytes: 10 });
  assert.equal(unreadableRename.status, "available");
  assert.equal(unreadableRename.plans.get("exact-new.md"), t1);
  assert.equal(unreadableRename.plans.get("malformed.md"), t1);
  assert.equal(unreadableRename.plans.get("merged.md"), t4);
  assert.equal(unreadableRename.plans.get("readd.md"), t8);
  assert.equal(unreadableRename.plans.get("mod-new.md"), null);
  assert.equal(unreadableRename.plans.get("unrelated.md"), null);

  // Rename blob count limit = 0: same fail-closed behavior for possible non-exact renames.
  const zeroRenameBlobs = readPlanFirstSeen(root, head, { maxRenameBlobs: 0 });
  assert.equal(zeroRenameBlobs.status, "available");
  assert.equal(zeroRenameBlobs.plans.get("mod-new.md"), null);
  assert.equal(zeroRenameBlobs.plans.get("unrelated.md"), null);
  assert.equal(zeroRenameBlobs.plans.get("exact-new.md"), t1);
});

test("firstSeenAt survives history larger than the 16 MiB text limit, and fails closed on shallow clone and limits", () => {
  clearPlanHistoryCache();
  const root = initRepo("main");
  const tOld = "2026-11-01T10:00:00.000Z";
  const tBig = "2026-11-02T10:00:00.000Z";

  writeFiles(root, {
    "docs/plans.md": indexFor("oldest.md", "large.md"),
    "docs/plans/oldest.md": planDoc("Oldest Plan", "active", [
      "### Slice 1: Backdated\n\n- **Status:** authorized on Oct 15, 2026\n\n**Outcome** Older auth than first appearance.",
    ]),
    "docs/plans/large.md": planDoc("Large Plan", "active"),
  });
  commitAt(root, "add oldest and large", tOld);

  // Add 18 modifications of ~960 KiB each (~17.3 MiB total > 16 MiB MAX_TOTAL_BLOB_BYTES).
  const pad = "a".repeat(960 * 1024);
  let head = "";
  for (let i = 1; i <= 18; i += 1) {
    writeFiles(root, {
      "docs/plans/large.md": `${planDoc(`Large Plan ${String(i)}`, "active")}\n<!-- ${String(i)} ${pad} -->\n`,
    });
    head = commitAt(root, `modify large ${String(i)}`, new Date(Date.parse(tBig) + i * 60_000).toISOString());
  }

  // Existing text-based reader runs out of its 16 MiB total blob budget before reaching oldest.md.
  const textHistory = readPlanHistory(root, head, { bypassCache: true });
  assert.equal(textHistory.plans.get("oldest.md")?.createdAt ?? null, null);

  // Path-based firstSeenAt skips modified blobs and preserves oldest.md's exact date,
  // while startedAt falls back to the older Oct 15 authorization date.
  const hubBeyondTextLimit = buildHubSection({ id: ID, name: "BeyondTextLimit", root });
  assert.equal(hubBeyondTextLimit.status, "available");
  assert.equal(hubBeyondTextLimit.history, "available");
  const oldestPlan = hubBeyondTextLimit.plans.find((p) => p.name === "oldest.md");
  assert.equal(oldestPlan?.firstSeenAt, tOld);
  assert.equal(oldestPlan.startedAt, "2026-10-15T00:00:00.000Z");

  const firstSeen = readPlanFirstSeen(root, head, { bypassCache: true });
  assert.equal(firstSeen.status, "available");
  assert.equal(firstSeen.plans.get("oldest.md"), tOld);
  assert.equal(firstSeen.plans.get("large.md"), tOld);

  // Commit limit exceeded -> limit status, empty dates.
  const hitCommits = readPlanFirstSeen(root, head, { maxCommits: 0 });
  assert.equal(hitCommits.status, "limit");
  assert.equal(hitCommits.plans.size, 0);

  // Buffer limit exceeded -> limit status, empty dates.
  const hitBuffer = readPlanFirstSeen(root, head, { maxBuffer: 16 });
  assert.equal(hitBuffer.status, "limit");
  assert.equal(hitBuffer.plans.size, 0);

  // Timeout / deadline exceeded -> limit status, empty dates.
  const hitTimeout = readPlanFirstSeen(root, head, {
    runGitTextImpl: () => "false\n",
    runGitBufferImpl: () => {
      throw Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
    },
  });
  assert.equal(hitTimeout.status, "limit");
  assert.equal(hitTimeout.plans.size, 0);

  // Failed history read -> unavailable status, empty dates.
  const failed = readPlanFirstSeen(root, head, {
    runGitTextImpl: () => "false\n",
    runGitBufferImpl: () => {
      throw new Error("git crashed");
    },
  });
  assert.equal(failed.status, "unavailable");
  assert.equal(failed.plans.size, 0);

  // Shallow clone -> shallow status, dates null, plans still shown in Hub section.
  const shallowDest = temporaryFolder();
  rmSync(shallowDest, { recursive: true, force: true });
  execFileSync("git", ["clone", "-q", "--depth", "1", `file://${root.replaceAll("\\", "/")}`, shallowDest], {
    encoding: "utf8",
    windowsHide: true,
  });
  const shallowHub = buildHubSection({ id: ID, name: "Shallow", root: shallowDest });
  assert.equal(shallowHub.status, "available");
  assert.equal(shallowHub.history, "shallow");
  assert.equal(shallowHub.plans.length, 2);
  assert.deepEqual(shallowHub.plans.map((p) => p.firstSeenAt), [null, null]);
});

class PhoneSessions extends PcSessions {
  override find(token: string): ReturnType<PcSessions["find"]> {
    const session = super.find(token);
    return typeof session === "string" ? session : { ...session, audience: "phone" } satisfies Session;
  }
}

test("stream sends hub section only to PC sessions on open and live changes, leaving project section unchanged for both", async () => {
  const pcServer = await startDemoServer({ home: join(newHome(), "pc"), folder: build });
  stopAtEnd(pcServer);
  const phoneSessions = new PhoneSessions();
  const phoneServer = await startDemoServer({ home: join(newHome(), "phone"), folder: build, sessions: phoneSessions });
  stopAtEnd(phoneServer);

  const hubV1 = hubSectionSchema.parse({
    id: ID,
    name: "Atlas",
    status: "available",
    branch: "origin/main",
    commit: "a".repeat(40),
    noPlans: false,
    history: "available",
    plans: [{ name: "sync.md", title: "Offline sync", state: "active", startedAt: null, completedAt: null, firstSeenAt: "2026-12-01T10:00:00.000Z", unreadableSlices: 0 }],
    slices: [],
    problems: [],
  });
  const hubV2 = { ...hubV1, commit: "b".repeat(40) };

  pcServer.data.sections.set({ name: `hub:${ID}`, data: hubV1 });
  phoneServer.data.sections.set({ name: `hub:${ID}`, data: hubV1 });

  const pcToken = pcServer.sessions.trade(pcServer.sessions.createTicket());
  const phoneToken = phoneServer.sessions.trade(phoneServer.sessions.createTicket());
  assert.ok(pcToken !== null && phoneToken !== null);

  const pcStream = await openStream(pcServer.address, pcToken);
  const phoneStream = await openStream(phoneServer.address, phoneToken);
  const isReady = (event: StreamEvent) => event.event === "ready";
  await Promise.all([pcStream.until(isReady), phoneStream.until(isReady)]);

  const initialPcNames = pcStream.events.flatMap((e) => e.event === "section" ? [e.section.name] : []);
  const initialPhoneNames = phoneStream.events.flatMap((e) => e.event === "section" ? [e.section.name] : []);
  assert.ok(initialPcNames.includes(`hub:${ID}`));
  assert.ok(!initialPhoneNames.includes(`hub:${ID}`));
  assert.deepEqual(
    initialPcNames.filter((n) => n.startsWith("project:")),
    initialPhoneNames.filter((n) => n.startsWith("project:")),
  );

  // Live update to hub and a marker update to overview so both streams definitely flush.
  pcServer.data.sections.set({ name: `hub:${ID}`, data: hubV2 });
  phoneServer.data.sections.set({ name: `hub:${ID}`, data: hubV2 });
  const marker = { name: "overview" as const, data: { projects: [], activeCount: { coverage: "complete" as const, verified: 77 } } };
  pcServer.data.sections.set(marker);
  phoneServer.data.sections.set(marker);

  const sawMarker = (event: StreamEvent) => event.event === "section" && event.section.name === "overview" && event.section.data.activeCount.verified === 77;
  await Promise.all([pcStream.until(sawMarker), phoneStream.until(sawMarker)]);

  const pcHubUpdates = pcStream.events.filter((e) => e.event === "section" && isHubSection(e.section) && e.section.name === `hub:${ID}`);
  const phoneHubUpdates = phoneStream.events.filter((e) => e.event === "section" && isHubSection(e.section) && e.section.name === `hub:${ID}`);
  assert.equal(pcHubUpdates.length, 2);
  assert.equal(phoneHubUpdates.length, 0);

  pcStream.leave();
  phoneStream.leave();
});

test("openDataCore publishes hub section beside project section and keeps project section unchanged", async (t) => {
  const home = newHome();
  const { register } = openStore(home);
  const { id } = register("Atlas");
  const core = openDataCore({
    home,
    build: "0123456789ab",
    version: "4.0.0",
    workerFile: join(import.meta.dirname, "fake-worker.ts"),
    watchFolders: () => ({ follow: () => undefined, close: () => undefined }),
  });
  t.after(async () => { await core.close(); });
  await core.refresh();

  const projectSection = core.sections.get(`project:${id}`);
  const hubSection = core.sections.get(`hub:${id}`);
  assert.ok(projectSection !== undefined && isProjectSection(projectSection) && projectSection.data.state === "available");
  assert.ok(hubSection !== undefined && isHubSection(hubSection) && hubSection.data.status === "available");
  assert.equal(hubSection.data.branch, "main");
  assert.equal(hubSection.data.plans.length, 1);
  assert.equal(hubSection.data.plans[0]?.name, "sync.md");
  assert.ok(hubSection.data.plans[0].firstSeenAt !== null);
  assert.equal(core.sections.list("pc").some((s) => s.name === `hub:${id}`), true);
  assert.equal(core.sections.list("phone").some((s) => s.name === `hub:${id}`), false);
});

test("Hub carries each plan's header statements from the commit, and only the valid ones", () => {
  const root = initRepo();
  const areas = indexFor("old.md", "new.md", "gone.md").replace("| Document", "## Areas\n\n- Search\n\n## Search\n\n| Document");
  const header = (state: string, ...lines: string[]) => planDoc("Plan", state).replace(`**Status:** ${state}\n`, `**Status:** ${state}\n${lines.join("\n")}\n`);
  writeFiles(root, {
    "docs/plans.md": areas,
    "docs/plans/old.md": header("superseded", "**Area:** Search", "**Replaced by:** [New](new.md#slice-1-first)", "**Affects:** Search, Serach"),
    "docs/plans/new.md": header("active", "**Area:** Search", "**Retired:** Not on a complete plan."),
    "docs/plans/gone.md": header("complete", "**Area:** Search", "**Retired:** Its page was removed."),
  });
  commitAt(root, "plans", "2026-12-01T00:00:00Z");

  const section = buildHubSection({ id: ID, name: "Fixture", root });
  assert.ok(section.status === "available");
  const statements = Object.fromEntries(section.plans.map(({ name, replacedBy, retired, affects }) => [name, { replacedBy, retired, affects }]));
  assert.deepEqual(statements, {
    "old.md": {
      replacedBy: { text: "[New](new.md#slice-1-first)", targets: [{ plan: "new.md", slice: "new/1" }] },
      retired: undefined,
      affects: { areas: ["Search"], unknown: ["Serach"] },
    },
    "new.md": { replacedBy: undefined, retired: undefined, affects: undefined },
    "gone.md": { replacedBy: undefined, retired: "Its page was removed.", affects: undefined },
  });
});
