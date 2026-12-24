import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { it, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { buildDashboardSnapshot, buildSliceSnapshot, loadVerifiedHubPlans, readSummaryPlanTexts } from "../../../server/library/index.ts";
import { runBuildCommand } from "../../../cli/build/index.ts";
import { run } from "../../../server/plan-tools/index.ts";
import { present } from "../present.ts";

const planPath = "docs/plans/atlas.md";
const authorized = "authorized on Dec 10, 2026";
const rows = z.array(z.looseObject({
  ref: z.string(), state: z.string(), source: z.enum(["file", "git", "unconfirmed"]),
  prs: z.array(z.number()), ready: z.boolean().optional(),
  deliveries: z.array(z.object({
    commit: z.string(), pr: z.union([z.number(), z.literal("unknown")]),
    revertedBy: z.string().nullable(),
    partial: z.literal(true).optional(),
  })),
  unconfirmedReason: z.string().optional(),
  firstChangedAt: z.string().nullable(), lastChangedAt: z.string().nullable(),
}));

function fixture(t: TestContext) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "upshot-deliveries-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const gitAt = (date: string | undefined, ...args: string[]) => execFileSync("git", [
    "-C", root, "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
    "-c", "commit.gpgSign=false", "-c", "core.hooksPath=.git/no-hooks", ...args,
  ], {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: date === undefined ? process.env : { ...process.env, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date },
  }).trim();
  const git = (...args: string[]) => gitAt(undefined, ...args);
  const file = (path: string, body: string) => {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body);
    git("add", "--", path);
  };
  const plan = (state: string, other = "proposed") => file(planPath, [
    "# Atlas", "", "**Status:** active", "",
    "## Slice 1: Search", "", "- **Status:** " + state, "",
    "## Slice 2: Filters", "", "- **Status:** " + authorized, "- **Depends on:** Slice 1", "",
    "## Slice 3: Saved queries", "", "- **Status:** " + other, "",
    "## Slice 4: Export", "", "- **Status:** merged in #7", "",
    "## Slice 5: Sorting", "", "- **Status:** " + authorized, "",
  ].join("\n"));
  const commit = (message: string, date?: string) => {
    gitAt(date, "commit", "--allow-empty", "-m", message);
    return git("rev-parse", "HEAD");
  };
  const publish = () => {
    git("update-ref", "refs/remotes/origin/trunk", "refs/heads/trunk");
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk");
  };
  const query = (command: string, ...args: string[]) => {
    const result = run(["plans", command, ...args, "--json"], root);
    assert.equal(result.code, 0, result.stderr);
    const output: unknown = JSON.parse(result.stdout);
    return rows.parse(output);
  };
  const status = (id: string) => present(query("status", "atlas/" + id)[0]);
  git("init", "-b", "trunk");
  file("docs/plans.md", "| Plan |\n| --- |\n| [Atlas](plans/atlas.md) |\n");
  plan(authorized);
  commit("Add the plan", "2026-12-10T09:00:00Z");
  return { root, git, file, commit, plan, publish, query, status };
}

function importDeliveries(f: ReturnType<typeof fixture>, count: number) {
  const original = readFileSync(join(f.root, planPath), "utf8");
  const data = (value: string) => `data ${String(Buffer.byteLength(value))}\n${value}\n`;
  const base = f.git("rev-parse", "HEAD");
  const stream = Array.from({ length: count }, (_, number) => [
    "commit refs/heads/trunk\ncommitter Test <test@example.invalid> 1797056400 +0000\n",
    data(`Deliver (#${String(number + 100)})\r\n\r\nReview complete.\r\n\r\n\r\nSlice: atlas/1\r\n`),
    ...(number === 0 ? [`from ${base}\n`] : []),
    `M 100644 inline ${planPath}\n`,
    data(`${original}\nRevision ${String(number)}\n`),
    "\n",
  ].join("")).join("");
  execFileSync("git", ["-C", f.root, "fast-import", "--quiet"], { input: stream, stdio: ["pipe", "pipe", "pipe"] });
  f.git("restore", "--source=HEAD", "--staged", "--worktree", "--", planPath);
  f.publish();
}

it("parses the pull request number from a raw CRLF squash subject", (t) => {
  const f = fixture(t);
  importDeliveries(f, 1);
  assert.equal(f.status("1").deliveries[0]?.pr, 100);
});

it("reads 200 deliveries from 200 distinct committed plan versions", (t) => {
  const f = fixture(t);
  importDeliveries(f, 200);
  assert.equal(f.status("1").deliveries.length, 200);
});

it("uses only the default branch and ignores a claim before authorization", (t) => {
  const f = fixture(t);
  f.commit("Mention a proposed slice (#28)\n\nSlice: atlas/3");
  f.commit("Edited squash message (#29)");
  f.plan(authorized, authorized);
  f.commit("Authorize the other slice", "2026-12-11T09:00:00Z");
  f.publish();
  f.git("switch", "-c", "atlas-1");
  f.commit("Local-only work\n\nSlice: atlas/1");
  assert.equal(f.status("1").state, "authorized");
  assert.equal(f.status("3").state, "authorized");
  assert.equal(f.status("4").state, "merged");
  assert.equal(f.status("1").firstChangedAt, "2026-12-10T09:00:00.000Z");
  assert.equal(f.status("1").lastChangedAt, "2026-12-11T09:00:00.000Z");
});

it("lists squash, merge and rebase deliveries but holds every unconfirmed dependency", (t) => {
  const f = fixture(t);
  const squash = f.commit("Add search (#31)\n\nSlice: atlas/1");
  f.git("switch", "-c", "atlas-1");
  f.file("search.txt", "search");
  f.commit("Handle special characters\n\nSlice-part: atlas/1");
  f.git("switch", "trunk");
  f.git("merge", "--no-ff", "atlas-1", "-m", "Merge pull request #32 from example/atlas-1");
  const merge = f.git("rev-parse", "HEAD");
  f.git("switch", "-c", "atlas-order");
  f.file("ordering.txt", "rebase this change");
  const beforeRebase = f.commit("Improve ordering\n\nSlice: atlas/1");
  f.git("switch", "trunk");
  f.commit("Update trunk");
  f.git("rebase", "trunk", "atlas-order");
  const rebase = f.git("rev-parse", "HEAD");
  assert.notEqual(rebase, beforeRebase);
  f.git("switch", "trunk");
  f.git("merge", "--ff-only", "atlas-order");
  f.publish();
  const row = f.status("1");
  assert.equal(row.state, "merged, unconfirmed");
  assert.equal(row.source, "git");
  assert.deepEqual(row.deliveries, [
    { commit: squash, pr: 31, revertedBy: null },
    { commit: merge, pr: 32, revertedBy: null, partial: true },
    { commit: rebase, pr: "unknown", revertedBy: null },
  ]);
  assert.equal(f.query("ready", "--all").find(({ ref }) => ref === "atlas/2")?.ready, false);
  assert.deepEqual(f.query("ready").map(({ ref }) => ref), ["atlas/5"]);
});

for (const finishFirst of [false, true]) {
  it(`keeps a reverted delivery out of readiness when Finish is ${finishFirst ? "earlier" : "later"}`, (t) => {
    const f = fixture(t);
    f.file("search.txt", "search");
    const delivery = f.commit("Add search (#41)\n\nSlice: atlas/1");
    const finish = () => {
      f.plan("merged in #41");
      f.commit("Record the delivery in the plan");
    };
    if (finishFirst) finish();
    f.git("revert", "--no-edit", delivery);
    const revert = f.git("rev-parse", "HEAD");
    f.publish();
    assert.equal(f.status("1").state, "reverted");
    if (!finishFirst) finish();
    f.publish();
    assert.equal(f.status("1").state, "reverted");
    assert.deepEqual(f.status("1").deliveries, [{ commit: delivery, pr: 41, revertedBy: revert }]);
    assert.equal(f.query("ready", "--all").find(({ ref }) => ref === "atlas/2")?.ready, false);
    assert.equal(f.status("4").state, "merged");
  });
}

for (const hasPart of [false, true]) {
  it(`honors reauthorization and a fresh delivery after reverting a ${hasPart ? "partial" : "full"} delivery`, (t) => {
    const f = fixture(t);
    f.file("search.txt", "search");
    const part = hasPart ? f.commit("Start search (#41)\n\nSlice-part: atlas/1") : null;
    f.file("results.txt", "search results");
    const delivery = f.commit("Finish search (#42)\n\nSlice: atlas/1");
    f.git("revert", "--no-edit", part ?? delivery);
    const revert = f.git("rev-parse", "HEAD");
    f.publish();
    assert.equal(f.status("1").state, "reverted");

    f.plan("authorized on Dec 12, 2026");
    f.commit("Authorize a fresh attempt");
    f.publish();
    const history = [
      ...(part === null ? [] : [{ commit: part, pr: 41, revertedBy: revert, partial: true }]),
      { commit: delivery, pr: 42, revertedBy: part === null ? revert : null },
    ];
    assert.equal(f.status("1").state, "authorized");
    assert.equal(f.status("1").source, "file");
    assert.deepEqual(f.status("1").deliveries, history);
    assert.deepEqual(f.query("ready").map(({ ref }) => ref), ["atlas/1", "atlas/5"]);

    f.file("new-search.txt", "new search results");
    const fresh = f.commit("Deliver fresh search (#43)\n\nSlice: atlas/1");
    f.publish();
    assert.equal(f.status("1").state, "merged, unconfirmed");
    assert.equal(f.status("1").source, "git");
    assert.deepEqual(f.status("1").deliveries, [...history, { commit: fresh, pr: 43, revertedBy: null }]);
    assert.deepEqual(f.query("ready").map(({ ref }) => ref), ["atlas/5"]);
  });
}

it("recognizes a revert of a historical PR recorded in the plan without a slice trailer", (t) => {
  const f = fixture(t);
  f.file("export.txt", "export");
  const commit = f.commit("Add export (#7)");
  f.git("revert", "--no-edit", commit);
  f.publish();
  assert.equal(f.status("4").state, "reverted");
  assert.deepEqual(f.status("4").prs, [7]);
});

it("keeps file states visible but starts nothing in a shallow clone", (t) => {
  const f = fixture(t);
  f.commit("Add search (#51)\n\nSlice: atlas/1");
  const clone = join(f.root, "clone");
  f.git("clone", "--depth=1", "--branch=trunk", pathToFileURL(f.root).href, clone);
  const results = run(["plans", "status", "atlas/1", "--json"], clone);
  assert.equal(results.code, 0, results.stderr);
  const output: unknown = JSON.parse(results.stdout);
  const row = present(rows.parse(output)[0]);
  assert.equal(row.state, "authorized");
  assert.equal(row.source, "unconfirmed");
  assert.deepEqual(row.deliveries, []);
  assert.equal(run(["plans", "ready", "--json"], clone).stdout, "[]");
  assert.equal(run(["plans", "check"], clone).code, 0);
});

it("projects delivery states consistently in live, Hub and shared plan snapshots", (t) => {
  const f = fixture(t);
  const states = () => {
    const dashboard = buildDashboardSnapshot([{ id: "atlas", name: "Atlas", path: f.root }], {}, "atlas");
    const hub = loadVerifiedHubPlans(f.root);
    assert.equal(hub.status, "ok");
    const live = present(present(dashboard.projects[0]).slices);
    const shared = buildSliceSnapshot(present(readSummaryPlanTexts(f.root)));
    return [live, buildSliceSnapshot(hub.loaded), shared].map(({ slices }) =>
      slices.filter(({ id }) => id === "1" || id === "2")
        .map(({ state, ready, mergePr }) => [state, ready, mergePr]));
  };
  f.publish();
  const open = [["authorized", true, null], ["authorized", false, null]];
  assert.deepEqual(states(), [open, open, open]);
  f.file("search.txt", "search");
  const delivery = f.commit("Add search (#63)\n\nSlice: atlas/1");
  f.publish();
  const merged = [["merged", false, null], ["authorized", false, null]];
  assert.deepEqual(states(), [merged, merged, merged]);
  f.git("revert", "--no-edit", delivery);
  f.publish();
  const held = [["proposed", false, null], ["authorized", false, null]];
  assert.deepEqual(states(), [held, held, held]);
});

it("lists a partial delivery without treating it as a merge", (t) => {
  const f = fixture(t);
  f.commit("First part (#70)\n\nSlice-part: atlas/1");
  f.publish();
  assert.equal(f.status("1").deliveries[0]?.partial, true);
  assert.equal(f.status("1").state, "authorized");
});

it("keeps the file state when only a partial delivery has landed and been reverted", (t) => {
  const f = fixture(t);
  f.file("part.txt", "first part");
  const part = f.commit("First part (#88)\n\nSlice-part: atlas/1");
  f.git("revert", "--no-edit", part);
  f.publish();
  assert.equal(f.status("1").state, "authorized");
  assert.ok(f.status("1").deliveries[0]?.revertedBy);
});

it("keeps quoted trailers out of an ordinary revert and restores the original delivery when undone", (t) => {
  const f = fixture(t);
  f.file("search.txt", "search");
  const delivered = f.commit("Deliver search (#89)\n\nSlice: atlas/1");
  f.git("revert", "--no-commit", delivered);
  const undone = f.commit('Revert "Deliver search (#89)"\n\nThis reverts commit ' + delivered + ".\n\nSlice: atlas/1\nSlice: atlas/5");
  f.publish();
  assert.equal(f.status("1").state, "reverted");
  assert.deepEqual(f.status("1").deliveries.map(({ commit }) => commit), [delivered]);
  assert.deepEqual(f.status("5").deliveries, []);
  f.git("revert", "--no-edit", undone);
  f.publish();
  assert.equal(f.status("1").state, "merged, unconfirmed");
  assert.deepEqual(f.status("1").deliveries.map(({ commit }) => commit), [delivered]);
});

it("accepts trailer paragraphs, including cherry-picks, and ignores prose and fenced examples", (t) => {
  const f = fixture(t);
  f.commit("Describe a multi-line subject\nSlice: atlas/1");
  f.commit("Describe the proposal\n\nSample text follows:\nSlice: atlas/1");
  f.commit("Show a format\n\n~~~text\n\nSlice: atlas/1\n\n~~~");
  f.publish();
  assert.deepEqual(f.status("1").deliveries, []);
  f.git("switch", "-c", "example");
  f.file("search.txt", "search");
  const original = f.commit("Deliver search\n\nSlice: atlas/1\nReviewed-by: Test\n\nLater squash paragraph");
  f.git("switch", "trunk");
  f.git("cherry-pick", original);
  f.publish();
  assert.equal(f.status("1").state, "merged, unconfirmed");
});

it("recognizes a GitHub revert only for this repository and ignores its delivery trailer", (t) => {
  const f = fixture(t);
  f.git("remote", "add", "origin", "https://github.com/sample/atlas.git");
  f.commit("Delivery (#73)\n\nSlice: atlas/1");
  f.commit("Undo elsewhere (#74)\n\nReverts other/atlas#73");
  f.publish();
  assert.equal(f.status("1").state, "merged, unconfirmed");
  f.commit("Undo at home (#75)\n\nReverts sample/atlas#73\n\nSlice: atlas/5");
  f.publish();
  assert.equal(f.status("1").state, "reverted");
  assert.deepEqual(f.status("5").deliveries, []);
});

it("reads each Git revert target and keeps a squash delivery for an unrelated change", (t) => {
  const f = fixture(t);
  const first = f.commit("First (#76)\n\nSlice: atlas/1");
  const second = f.commit("Second (#77)\n\nSlice: atlas/5");
  f.commit("Undo two changes and deliver filters (#78)\n\nThis reverts commit " + first +
    ".\nThis reverts commit " + second + ", reversing changes made to " + first + ".\n\nSlice: atlas/1\nSlice: atlas/5\nSlice: atlas/2");
  f.publish();
  assert.equal(f.status("1").state, "reverted");
  assert.equal(f.status("5").state, "reverted");
  assert.equal(f.status("2").state, "merged, unconfirmed");
  assert.deepEqual(f.status("1").deliveries.map(({ commit }) => commit), [first]);
  assert.deepEqual(f.status("5").deliveries.map(({ commit }) => commit), [second]);
});

it("ignores a copied claim from a side commit brought in by the reverted merge", (t) => {
  const f = fixture(t);
  f.git("switch", "-c", "side");
  f.file("search.txt", "search");
  f.commit("Deliver search\n\nSlice: atlas/1");
  f.git("switch", "trunk");
  f.git("merge", "--no-ff", "-m", "Merge pull request #90 from sample/side", "side");
  const merge = f.git("rev-parse", "HEAD");
  f.git("revert", "--no-commit", "-m", "1", merge);
  f.file("sorting.txt", "sort");
  f.commit("Deliver sorting (#91)\n\nThis reverts commit " + merge + ".\n\nSlice: atlas/1\nSlice: atlas/5");
  f.publish();
  assert.equal(f.status("1").state, "reverted");
  assert.deepEqual(f.status("1").deliveries.map(({ commit }) => commit), [merge]);
  assert.equal(f.status("5").state, "merged, unconfirmed");
});

it("drops a side-branch revert when the merge that brought it in is reverted", (t) => {
  const f = fixture(t);
  f.file("search.txt", "search");
  const delivered = f.commit("Deliver (#79)\n\nSlice: atlas/1");
  f.git("switch", "-c", "undo");
  f.git("revert", "--no-edit", delivered);
  f.git("switch", "trunk");
  f.git("merge", "--no-ff", "-m", "Merge pull request #80 from sample/undo", "undo");
  f.publish();
  assert.equal(f.status("1").state, "reverted");
  f.git("revert", "--no-edit", "-m", "1", "HEAD");
  f.publish();
  assert.equal(f.status("1").state, "merged, unconfirmed");
});

it("holds a stale plan, including its dependents, until the checkout contains the latest default change", (t) => {
  const f = fixture(t);
  f.plan("merged in #81");
  f.commit("Record prior delivery");
  f.git("branch", "stale");
  f.plan("in progress");
  const current = f.commit("Reopen search");
  f.publish();
  f.git("switch", "stale");
  const row = f.status("1");
  assert.equal(row.state, "merged");
  assert.equal(row.source, "unconfirmed");
  assert.match(row.unconfirmedReason ?? "", /latest default.branch change/);
  assert.deepEqual(f.query("ready"), []);
  f.git("switch", "--detach", current);
  assert.equal(f.status("1").source, "file");
});

it("carries dates and claims through a rename to another valid plan name", (t) => {
  const f = fixture(t);
  const delivered = f.commit("Deliver search (#82)\n\nSlice: atlas/1");
  f.git("mv", planPath, "docs/plans/Atlas_2.md");
  f.file("docs/plans.md", "| Plan |\n| --- |\n| [Atlas](plans/Atlas_2.md) |\n");
  f.commit("Rename the plan", "2026-12-13T09:00:00Z");
  f.publish();
  const row = present(f.query("status", "Atlas_2/1")[0]);
  assert.equal(row.state, "merged, unconfirmed");
  assert.equal(row.deliveries[0]?.commit, delivered);
  assert.equal(row.firstChangedAt, "2026-12-10T09:00:00.000Z");
  assert.equal(row.lastChangedAt, "2026-12-13T09:00:00.000Z");
  f.commit("Deliver sorting (#83)\n\nSlice: Atlas_2/5");
  f.publish();
  assert.equal(present(f.query("status", "Atlas_2/5")[0]).state, "merged, unconfirmed");
});

it("excludes symlinks and gitlinks from plan dates and authorization", (t) => {
  const f = fixture(t);
  const blob = f.git("rev-parse", "HEAD:" + planPath);
  const target = f.git("rev-parse", "HEAD");
  const path = "docs/plans/special.md";
  f.git("update-index", "--add", "--cacheinfo", "120000," + blob + "," + path);
  f.commit("Add a link", "2026-12-11T09:00:00Z");
  f.commit("Claim through a link\n\nSlice: special/1");
  f.git("update-index", "--cacheinfo", "160000," + target + "," + path);
  f.commit("Switch to a gitlink", "2026-12-12T09:00:00Z");
  f.file(path, "# Special\n\n**Status:** active\n\n## Slice 1: One\n\n- **Status:** " + authorized + "\n");
  f.file("docs/plans.md", "| Plan |\n| --- |\n| [Atlas](plans/atlas.md) |\n| [Special](plans/special.md) |\n");
  f.commit("Add the regular plan", "2026-12-13T09:00:00Z");
  f.publish();
  const row = present(f.query("status", "special/1")[0]);
  assert.equal(row.firstChangedAt, "2026-12-13T09:00:00.000Z");
  assert.deepEqual(row.deliveries, []);
});

it("keeps the default-branch resolution of a revert when the checkout edits the plan", (t) => {
  const f = fixture(t);
  f.file("search.txt", "search");
  const delivery = f.commit("Deliver (#84)\n\nSlice: atlas/1");
  f.git("revert", "--no-edit", delivery);
  f.plan("authorized on Dec 12, 2026");
  f.commit("Pick another attempt");
  f.publish();
  f.plan("in progress");
  assert.equal(f.status("1").state, "in progress");
});

for (const remote of [false, true]) {
  it(`uses the same default branch for the live Dashboard, Hub and CLI with ${remote ? "a tracking ref without origin/HEAD" : "no remote"}`, (t) => {
    const f = fixture(t);
    f.git("branch", "-m", "main");
    f.commit("Deliver (#85)\n\nSlice: atlas/1");
    if (remote) f.git("update-ref", "refs/remotes/origin/main", "HEAD");
    f.git("switch", "-c", "feature");
    const dashboard = buildDashboardSnapshot([{ id: "atlas", name: "Atlas", path: f.root }], {}, "atlas");
    const hub = loadVerifiedHubPlans(f.root);
    assert.equal(hub.status, "ok");
    assert.equal(f.status("1").state, "merged, unconfirmed");
    assert.equal(present(dashboard.projects[0]).slices?.slices.find(({ id }) => id === "1")?.state, "merged");
    assert.equal(buildSliceSnapshot(hub.loaded).slices.find(({ id }) => id === "1")?.state, "merged");
  });
}

it("shows a pushed slice branch as in progress, with its last commit date", (t) => {
  const f = fixture(t);
  f.publish();
  assert.equal(f.status("1").state, "authorized");
  f.git("switch", "-c", "work");
  f.commit("Start", "2026-12-12T10:00:00Z");
  const push = (name: string) => f.git("update-ref", "refs/remotes/origin/" + name, "HEAD");
  push("atlas-1");
  push("kd/atlas-5");
  push("atlas-3");
  f.git("switch", "trunk");
  const branch = (id: string) => present(f.status(id)).state;
  assert.equal(branch("1"), "in progress");
  assert.equal(branch("5"), "in progress");
  assert.equal(branch("3"), "proposed", "a branch grants no authority");
  assert.equal(branch("2"), "authorized");
  assert.deepEqual(f.query("ready").map(({ ref }) => ref), []);
  const text = run(["plans", "status", "atlas/1"], f.root);
  assert.match(text.stdout, /in progress {2}branch: atlas-1, last commit 2026-12-12/);
});

it("treats a merge as recorded only for the delivery the caller names", (t) => {
  const f = fixture(t);
  f.file("search.txt", "search");
  const delivery = f.commit("Add search (#41)\n\nSlice: atlas/1");
  f.publish();
  assert.equal(f.status("1").state, "merged, unconfirmed");
  const merged = ["--merged", "atlas/1@" + delivery];
  const confirmed = present(f.query("status", "atlas/1", ...merged)[0]);
  assert.deepEqual([confirmed.state, confirmed.source], ["merged", "git"]);
  assert.deepEqual(f.query("ready", ...merged).map(({ ref }) => ref), ["atlas/2", "atlas/5"]);
  const text = run(["plans", "status", "atlas/1", ...merged], f.root);
  assert.match(text.stdout, /atlas\/1 {2}merged in #41/);
  const rejected = (...args: string[]) => run(["plans", "ready", "--all", ...args], f.root);
  for (const value of ["atlas/1", "atlas/1@" + delivery.slice(0, 12), "atlas/9@" + delivery,
    "atlas/1@" + "0".repeat(40), "atlas/5@" + delivery]) {
    assert.equal(rejected("--merged", value).code, 2, value);
  }
  assert.equal(rejected("--merged").code, 2);
  assert.equal(rejected(...merged, "--merged", "atlas/1@" + "0".repeat(40)).code, 2);
  assert.equal(run(["plans", "stale", ...merged], f.root).code, 2);
  f.git("revert", "--no-edit", delivery);
  f.publish();
  assert.equal(rejected(...merged).code, 2);
});

it("never calls a slice merged or open from a shallow clone", (t) => {
  const f = fixture(t);
  f.file("search.txt", "search");
  const delivery = f.commit("Add search (#41)\n\nSlice: atlas/1");
  f.commit("Later work");
  const shallow = realpathSync.native(mkdtempSync(join(tmpdir(), "upshot-shallow-")));
  t.after(() => rmSync(shallow, { recursive: true, force: true }));
  execFileSync("git", ["clone", "-q", "--depth=1", pathToFileURL(f.root).href, shallow], { stdio: "ignore" });
  const output = run(["plans", "ready", "--all", "--json"], shallow);
  assert.equal(output.code, 0, output.stderr);
  const found = rows.parse(JSON.parse(output.stdout));
  assert.ok(found.length > 0 && found.every((row) => row.source === "unconfirmed" && row.ready === false));
  const confirmed = run(["plans", "ready", "--merged", "atlas/1@" + delivery], shallow);
  assert.equal(confirmed.code, 2);
  assert.match(confirmed.stderr, /history unavailable/);
});

it("checks a named merge even when the plan already records it", (t) => {
  const f = fixture(t);
  f.file("search.txt", "search");
  const delivery = f.commit("Add search (#41)\n\nSlice: atlas/1");
  f.plan("merged in #41");
  f.commit("Record search");
  f.publish();
  const merged = (commit: string) => run(["plans", "ready", "--merged", "atlas/1@" + commit], f.root);
  assert.equal(merged(delivery).code, 0, merged(delivery).stderr);
  assert.equal(merged("0".repeat(40)).code, 2, "a made-up commit");
  const shallow = realpathSync.native(mkdtempSync(join(tmpdir(), "upshot-shallow-")));
  t.after(() => rmSync(shallow, { recursive: true, force: true }));
  execFileSync("git", ["clone", "-q", "--depth=1", pathToFileURL(f.root).href, shallow], { stdio: "ignore" });
  assert.equal(run(["plans", "ready", "--merged", "atlas/1@" + delivery], shallow).code, 2, "a shallow clone");
  f.git("switch", "-q", "--detach", delivery);
  assert.equal(merged(delivery).code, 2, "a stale checkout");
});

it("refuses a merge named for an unknown slice in every query", (t) => {
  const f = fixture(t);
  f.publish();
  const value = "nonexistent/9@" + "0".repeat(40);
  for (const result of [
    run(["plans", "status", "--merged", value], f.root),
    run(["plans", "ready", "--merged=" + value], f.root),
    runBuildCommand(["plan", "atlas/1", "--merged", value], f.root),
    runBuildCommand(["plan", "atlas/1", "--merged=" + value], f.root),
  ]) {
    assert.equal(result.code, 2, result.stdout);
    assert.match(result.stderr, /Unknown slice: nonexistent\/9/);
  }
  const order = runBuildCommand(["plan", "atlas/5", "--json"], f.root);
  assert.equal(order.code, 0, order.stderr);
  const saved = z.looseObject({}).parse(JSON.parse(order.stdout));
  writeFileSync(join(f.root, "order.json"), JSON.stringify({ ...saved, confirmed: { "nonexistent/9": "0".repeat(40) } }));
  const prompt = runBuildCommand(["prompt", "atlas/5", "--order", "order.json"], f.root);
  assert.equal(prompt.code, 2, prompt.stdout);
  assert.match(prompt.stderr, /Unknown slice: nonexistent\/9/);
});

it("names only the pull request of the delivery that stands", (t) => {
  const f = fixture(t);
  f.file("part.txt", "part");
  f.commit("Start search (#40)\n\nSlice-part: atlas/1");
  f.file("search.txt", "search");
  const delivery = f.commit("Add search\n\nSlice: atlas/1");
  f.file("docs.txt", "docs");
  f.commit("Document search (#42)\n\nSlice-part: atlas/1");
  f.publish();
  const text = run(["plans", "status", "atlas/1", "--merged=atlas/1@" + delivery], f.root);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /atlas\/1 {2}merged(?! in)/);
});
