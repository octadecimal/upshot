import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { z } from "zod";

import { run } from "../../../server/plan-tools/index.ts";
import { commit, git } from "../git-fixture.ts";

const DAY = 86_400_000;
const report = z.strictObject({
  version: z.literal(1),
  slices: z.array(z.looseObject({ ref: z.string(), reason: z.enum(["unchanged", "no summary"]) })),
  unchecked: z.array(z.strictObject({ plan: z.string(), reason: z.string() })),
});

const slice = (id: number, status: string, body = "Work.") =>
  `### Slice ${String(id)}: Example ${String(id)}\n\n- **Status:** ${status}\n\n${body}\n\n`;
const plan = (body: string, state = "active") => `# Example\n\n**Status:** ${state}\n\n${body}`;
const table = (...names: string[]) => "| Plan | Read when |\n| --- | --- |\n" +
  names.map((name) => `| [${name}](plans/${name}.md) | Example |\n`).join("");

/** A repository whose plans were last changed `age` milliseconds ago. */
function fixture(t: TestContext, plans: Record<string, string>, age: number | null) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "upshot-stale-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files: Record<string, string> = { "docs/plans.md": `# Plans\n\n${table(...Object.keys(plans))}` };
  for (const [name, body] of Object.entries(plans)) files[`docs/plans/${name}.md`] = body;
  if (age === null) {
    mkdirSync(join(root, "docs", "plans"), { recursive: true });
    for (const [path, body] of Object.entries(files)) writeFileSync(join(root, path), body);
  } else {
    git(root, "init", "-q", "-b", "main");
    const date = new Date(Date.now() - age).toISOString();
    const before = process.env["GIT_COMMITTER_DATE"];
    process.env["GIT_COMMITTER_DATE"] = date;
    try {
      commit(root, files, "Add plans");
    } finally {
      if (before === undefined) delete process.env["GIT_COMMITTER_DATE"];
      else process.env["GIT_COMMITTER_DATE"] = before;
    }
  }
  return root;
}

function stale(root: string) {
  const result = run(["plans", "stale", "--json"], root);
  assert.equal(result.code, 0, result.stderr);
  return report.parse(JSON.parse(result.stdout));
}

const summary = "Shipped.\n\nRules:\n\n- Keep it.";

void test("lists proposed slices only once their plan is unchanged for 14 days", (t) => {
  const body = plan(slice(1, "proposed") + slice(2, "authorized on Dec 1, 2026") + slice(3, "not kept"));
  assert.deepEqual(stale(fixture(t, { atlas: body }, 14 * DAY + 3_600_000)).slices.map(({ ref, reason }) => [ref, reason]), [["atlas/1", "unchanged"]]);
  assert.deepEqual(stale(fixture(t, { atlas: body }, 14 * DAY - 3_600_000)), { version: 1, slices: [], unchecked: [] });
});

void test("lists merged slices without a summary, including a delivery only Git records", (t) => {
  const root = fixture(t, {
    atlas: plan(slice(1, "merged in #1") + slice(2, "merged in #2", summary) + slice(3, "in progress")),
  }, 0);
  commit(root, { "search.txt": "search" }, "Deliver (#3)\n\nSlice: atlas/3");
  assert.deepEqual(stale(root).slices.map(({ ref, reason }) => [ref, reason]), [["atlas/1", "no summary"], ["atlas/3", "no summary"]]);
  const text = run(["plans", "stale"], root);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /atlas\/1 {2}merged, but its summary was never written/);
});

void test("leaves a superseded plan alone", (t) => {
  const root = fixture(t, { atlas: plan(slice(1, "proposed") + slice(2, "merged in #1"), "superseded") }, 30 * DAY);
  assert.deepEqual(stale(root).slices, []);
});

void test("lists nothing, and says so, when history is unknown or unconfirmed", (t) => {
  const body = plan(slice(1, "proposed") + slice(2, "merged in #1"));
  const unknown = stale(fixture(t, { atlas: body }, null));
  assert.deepEqual(unknown.slices, []);
  assert.deepEqual(unknown.unchecked.map(({ plan: name }) => name), ["atlas.md"]);

  const root = fixture(t, { atlas: body }, 30 * DAY);
  git(root, "switch", "-q", "-c", "side");
  git(root, "switch", "-q", "main");
  commit(root, { "docs/plans/atlas.md": body + "\nMore.\n" });
  git(root, "switch", "-q", "side");
  const behind = stale(root);
  assert.deepEqual(behind.slices, []);
  assert.match(behind.unchecked[0]?.reason ?? "", /latest default-branch change/);
  const text = run(["plans", "stale"], root);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /Not checked, .*: atlas\.md/);
  assert.doesNotMatch(text.stdout, /No stale slices\./);
});

void test("stale reports broken plans and wrong arguments through its exit code", (t) => {
  const broken = fixture(t, { atlas: plan(slice(1, "maybe")) }, 0);
  assert.equal(run(["plans", "stale"], broken).code, 1);
  assert.equal(run(["plans", "stale", "atlas"], broken).code, 2);
  assert.equal(run(["plans", "stale", "--all"], broken).code, 2);
});

void test("check warns about crowded areas and unfinished plan states, and still passes", (t) => {
  const registered = (area: string, status: string, state = "active") =>
    `# Example\n\n**Status:** ${state}\n**Area:** ${area}\n\n${slice(1, status, summary)}`;
  const root = fixture(t, {}, 0);
  const names = ["one", "two", "three", "four", "done", "closed"];
  const files: Record<string, string> = {
    "docs/plans.md": `# Plans\n\n## Areas\n\n- Search\n- Export\n\n## Search\n\n${table(...names.slice(0, 3), "done", "closed")}\n## Export\n\n${table("four")}`,
    "docs/plans/one.md": registered("Search", "proposed"),
    "docs/plans/two.md": registered("Search", "in progress"),
    "docs/plans/four.md": registered("Export", "proposed"),
    "docs/plans/three.md": registered("Search", "authorized on Dec 1, 2026"),
    "docs/plans/done.md": registered("Search", "merged in #1"),
    "docs/plans/closed.md": registered("Search", "not kept", "complete"),
  };
  commit(root, files);
  const result = run(["plans", "check"], root);
  assert.equal(result.code, 0, result.stderr);
  const warnings = result.stdout.split("\n").filter((line) => line.startsWith("warning: "));
  assert.equal(warnings.length, 2, result.stdout);
  assert.match(warnings.join("\n"), /area "Search" has 3 plans with open slices: one\.md, three\.md, two\.md/i);
  assert.match(warnings.join("\n"), /docs\/plans\/done\.md: .*complete/);
});
