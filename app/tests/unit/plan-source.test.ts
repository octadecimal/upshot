import assert from "node:assert/strict";
import { mkdirSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadProjectPlans } from "../../server/library/index.ts";
import { commit, git, INDEX, plan, temporaryFolder } from "./git-fixture.ts";

const upstreamPlan = plan("Upstream sync", "active");

function divergedCheckout(upstreamFiles: Readonly<Record<string, string>> = {
  "docs/plans.md": INDEX,
  "docs/plans/sync.md": upstreamPlan,
}) {
  const root = temporaryFolder();
  git(root, "init", "-q", "-b", "master");
  commit(root, { "docs/notes.md": "Base" });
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

test("a diverged checkout with no local plan paths reads plans from its verified offline upstream", () => {
  const { root, upstream } = divergedCheckout();
  assert.equal(git(root, "rev-list", "--left-right", "--count", "HEAD...origin/master").trim(), "1\t1");
  assert.equal(git(root, "status", "--porcelain"), "");
  assert.deepEqual(loadProjectPlans(root), {
    loaded: { indexText: INDEX, plans: [{ name: "sync.md", text: upstreamPlan }] },
    sources: { plansRef: "origin/master", plansCheckoutBehind: 1 },
    historyAnchor: { commitOid: upstream, source: "origin/master" },
  });
});

test("a diverged checkout keeps complete local plans and refuses a partial or deleted local source", () => {
  const { root } = divergedCheckout();
  mkdirSync(join(root, "docs", "plans"));
  assert.equal(git(root, "status", "--porcelain"), "");
  assert.equal(loadProjectPlans(root).loaded, null);

  const localPlan = plan("Local sync", "active");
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
