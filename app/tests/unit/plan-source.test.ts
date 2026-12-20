import assert from "node:assert/strict";
import { mkdirSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadProjectPlans } from "../../server/library/index.ts";
import { commit, git, INDEX, plan, temporaryFolder, write } from "./git-fixture.ts";

const upstreamPlan = plan("Upstream sync", "active");

const upstreamPlans = {
  "docs/plans.md": INDEX,
  "docs/plans/sync.md": upstreamPlan,
};

function divergedCheckout(
  upstreamFiles: Readonly<Record<string, string>> = upstreamPlans,
  baseFiles: Readonly<Record<string, string>> = {},
) {
  const root = temporaryFolder();
  git(root, "init", "-q", "-b", "master");
  commit(root, { "docs/notes.md": "Base", ...baseFiles });
  git(root, "switch", "-q", "-c", "upstream");
  commit(root, { "upstream.txt": "Upstream", ...upstreamFiles });
  const upstream = git(root, "rev-parse", "HEAD").trim();
  git(root, "update-ref", "refs/remotes/origin/master", upstream);
  git(root, "switch", "-q", "master");
  git(root, "remote", "add", "origin", "../unused-origin");
  git(root, "branch", "--set-upstream-to=origin/master");
  commit(root, { "local.txt": "Local" });
  return { root, upstream };
}

test("a diverged checkout with only nested mockups reads plans from its verified offline upstream", () => {
  const { root, upstream } = divergedCheckout();
  assert.equal(git(root, "rev-list", "--left-right", "--count", "HEAD...origin/master").trim(), "1\t1");
  commit(root, { "docs/plans/mockups/workspace/README.md": "Mockup notes" });
  assert.equal(git(root, "status", "--porcelain"), "");
  assert.deepEqual(loadProjectPlans(root), {
    loaded: { indexText: INDEX, plans: [{ name: "sync.md", text: upstreamPlan }] },
    sources: { plansRef: "origin/master", plansCheckoutBehind: 1 },
    historyAnchor: { commitOid: upstream, source: "origin/master" },
  });
});

test("a diverged checkout keeps complete local plans and refuses a partial or deleted local source", () => {
  const { root } = divergedCheckout();
  const localPlan = plan("Local sync", "active");
  write(root, { "docs/plans/sync.md": localPlan });
  assert.equal(loadProjectPlans(root).loaded, null);

  commit(root, { "docs/plans.md": INDEX, "docs/plans/sync.md": localPlan });
  const local = loadProjectPlans(root);
  assert.deepEqual(local.loaded?.plans, [{ name: "sync.md", text: localPlan }]);
  assert.deepEqual(local.sources, { plansBehindRef: "origin/master", plansCheckoutBehind: 1 });

  rmSync(join(root, "docs", "plans.md"));
  assert.equal(loadProjectPlans(root).loaded, null);
  rmSync(join(root, "docs", "plans", "sync.md"));
  rmSync(join(root, "docs", "plans"), { recursive: true });
  assert.equal(loadProjectPlans(root).loaded, null);
});

test("a diverged default checkout does not restore plans it deleted in a local commit", () => {
  const { root } = divergedCheckout({}, upstreamPlans);
  git(root, "rm", "-q", "docs/plans.md", "docs/plans/sync.md");
  git(root, "commit", "-q", "-m", "Remove local plans");
  assert.equal(git(root, "status", "--porcelain"), "");
  const loaded = loadProjectPlans(root);
  assert.equal(loaded.loaded, null);
  assert.deepEqual(loaded.sources, { plansBehindRef: "origin/master", plansCheckoutBehind: 1 });
});

test("a diverged default checkout does not restore plans discarded by an ours merge", () => {
  const { root, upstream } = divergedCheckout();
  git(root, "merge", "-q", "-s", "ours", "--no-edit", "origin/master");
  git(root, "switch", "-q", "upstream");
  commit(root, { "upstream.txt": "Upstream advanced" });
  git(root, "update-ref", "refs/remotes/origin/master", "HEAD");
  git(root, "switch", "-q", "master");

  assert.equal(git(root, "merge-base", "HEAD", "origin/master").trim(), upstream);
  assert.equal(git(root, "rev-list", "--left-right", "--count", "HEAD...origin/master").trim(), "2\t1");
  assert.equal(git(root, "status", "--porcelain"), "");
  const loaded = loadProjectPlans(root);
  assert.equal(loaded.loaded, null);
  assert.deepEqual(loaded.sources, { plansBehindRef: "origin/master", plansCheckoutBehind: 1 });
});

test("a non-default branch with no local plan paths keeps its working-tree result", () => {
  const { root, upstream } = divergedCheckout();
  git(root, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/master");
  git(root, "switch", "-q", "-c", "task");
  assert.deepEqual(loadProjectPlans(root), {
    loaded: null,
    sources: { plansBehindRef: "origin/master", plansCheckoutBehind: 1 },
    historyAnchor: { commitOid: upstream, source: "origin/master" },
  });
});

test("a linked docs directory with missing plan paths is not an absent local source", () => {
  const { root } = divergedCheckout();
  const target = join(temporaryFolder(), "empty-docs");
  mkdirSync(target);
  git(root, "rm", "-q", "docs/notes.md");
  git(root, "commit", "-q", "-m", "Remove local docs");
  symlinkSync(target, join(root, "docs"), "junction");
  assert.equal(loadProjectPlans(root).loaded, null);
});

test("a diverged checkout keeps its existing result when upstream plans are missing", () => {
  const { root, upstream } = divergedCheckout({});
  assert.deepEqual(loadProjectPlans(root), {
    loaded: null,
    sources: { plansBehindRef: "origin/master", plansCheckoutBehind: 1 },
    historyAnchor: { commitOid: upstream, source: "origin/master" },
  });
});

test("an upstream outside the remote-tracking namespace cannot supply fallback plans", () => {
  const { root } = divergedCheckout();
  git(root, "update-ref", "-d", "refs/remotes/origin/master");
  git(root, "config", "branch.master.remote", ".");
  git(root, "config", "branch.master.merge", "refs/heads/upstream");
  assert.equal(git(root, "rev-parse", "--symbolic-full-name", "@{u}").trim(), "refs/heads/upstream");
  assert.equal(loadProjectPlans(root).loaded, null);
});
