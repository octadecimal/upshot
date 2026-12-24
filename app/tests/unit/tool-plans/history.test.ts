import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { it, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { buildDashboardSnapshot, buildSliceSnapshot, loadVerifiedHubPlans, readSummaryPlanTexts } from "../../../server/library/index.ts";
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
  })),
  firstChangedAt: z.string().nullable(), lastChangedAt: z.string().nullable(),
}));

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "upshot-deliveries-"));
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
    { commit: merge, pr: 32, revertedBy: null },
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

it("honors the plan's new decision after a revert and retains the delivery record", (t) => {
  const f = fixture(t);
  f.file("search.txt", "search");
  const delivery = f.commit("Add search (#42)\n\nSlice: atlas/1");
  f.git("revert", "--no-edit", delivery);
  f.plan("authorized on Dec 12, 2026");
  f.commit("Authorize a fresh attempt");
  f.publish();
  assert.equal(f.status("1").state, "authorized");
  assert.equal(f.status("1").deliveries[0]?.commit, delivery);
  assert.deepEqual(f.query("ready").map(({ ref }) => ref), ["atlas/1", "atlas/5"]);
});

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
