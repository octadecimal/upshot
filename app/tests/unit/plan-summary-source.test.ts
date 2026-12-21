import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { openRegistry, runGitText } from "../../server/library/index.ts";
import { readSummary } from "../../server/machines/summary-source.ts";
import { summaryPlans } from "../../shared/plan-summary.ts";
import { newHome } from "./fixtures.ts";

test("summary rereads the committed default set and exports only keys and states", () => {
  const home = newHome();
  const repo = newHome();
  const index = join(repo, "docs", "plans.md");
  const directory = join(repo, "docs", "plans");
  const file = join(directory, "atlas.md");
  mkdirSync(directory, { recursive: true });
  const git = (...args: string[]) => runGitText(repo, args);
  git("init", "-b", "main");
  git("config", "remote.origin.url", "https://private.example.test/Team/Atlas");
  git("config", "user.name", "Fixture author");
  git("config", "user.email", "fixture@example.test");
  const commit = (message: string, defaultRef = true) => {
    git("add", "-A");
    git("commit", "-m", message);
    if (defaultRef) git("update-ref", "refs/remotes/origin/main", "HEAD");
  };
  const text = "# Private plan title\n\n**Status:** active\n\n" +
    "[Planning index](../plans.md)\n\n**Goal** Private plan body.\n\n## Slices\n\n" +
    "### Slice 1: Private slice title\n\n- **Status:** merged in #514\n\n" +
    "**Outcome** Private description and [link](https://private.example.test/issue/23).\n\n" +
    "### Slice A: Private letter slice\n\n- **Status:** proposed\n\n" +
    "### Slice Aa: Private follow-up slice\n\n- **Status:** proposed\n";
  writeFileSync(index, "# Planning index\n\n| Document | Read when |\n| --- | --- |\n| [Private name](plans/atlas.md) | Private scope |\n");
  writeFileSync(file, text);
  commit("Private commit message");
  git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  const { id } = openRegistry(home).register(repo);
  const time = 123_456;
  const snapshot = () => readSummary(home, id, () => time);
  const first = snapshot();
  assert.equal(first.coverage, "available");
  assert.deepEqual(first.plans, [{ key: "atlas", state: "active", slices: [
    { id: "1", state: "merged" }, { id: "A", state: "proposed" }, { id: "Aa", state: "proposed" },
  ] }]);
  assert.deepEqual(Object.keys(first).sort(), ["coverage", "plans", "readAt", "revision"]);
  assert.doesNotMatch(JSON.stringify(first), /private|514|\/issue|main/i);

  git("switch", "-c", "private-worktree-branch");
  writeFileSync(file, text.replace("merged in #514", "proposed"));
  commit("Private branch changes", false);
  assert.deepEqual(snapshot(), first);
  git("switch", "main");
  writeFileSync(file, text.replace("Private plan title", "Other private title"));
  commit("Title-only change");
  assert.deepEqual(snapshot(), first);
  writeFileSync(file, text.replace("merged in #514", "invalid private status"));
  commit("Malformed default plan");
  assert.deepEqual(snapshot(), { coverage: "unavailable", readAt: time });
  git("rm", "docs/plans/atlas.md");
  writeFileSync(index, "# Planning index\n");
  commit("Clear the default plan set");
  const empty = snapshot();
  assert.equal(empty.coverage, "available");
  assert.deepEqual(empty.plans, []);
  git("rm", "docs/plans.md");
  commit("Remove the planning index");
  assert.deepEqual(snapshot(), { coverage: "unavailable", readAt: time });
});

test("summary plans preserve legacy IDs and reject IDs outside the supported syntax", () => {
  const plansWith = (...ids: string[]) => [{ key: "atlas", state: null, slices: ids.map(id => ({ id, state: "proposed" })) }];
  const compatible = plansWith("A", "a", "legacy-1.a", "2b", "a".repeat(64));
  assert.deepEqual(summaryPlans.parse(compatible), compatible);
  for (const id of ["AA", "Abc", "1A", "A/1", "A ", "Á", ".1", "a".repeat(65)]) {
    assert.equal(summaryPlans.safeParse(plansWith(id)).success, false, JSON.stringify(id));
  }
  assert.equal(summaryPlans.safeParse(plansWith("A", "A")).success, false);
});
