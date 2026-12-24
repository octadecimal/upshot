import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { z } from "zod";

import { matchesPathPattern, patternsOverlap } from "../../../shared/path-patterns.ts";

const entry = new URL("../../../cli/entry.ts", import.meta.url);
const plan = (body: string) => `# Example\n\n**Status:** active\n\n${body}\n`;
const slice = (id: number, fields = "", status = "proposed") =>
  `### Slice ${String(id)}: Example ${String(id)}\n\n- **Status:** ${status}\n${fields}\nWork.\n\n`;
const line = (field: string, value: string) => `- **${field}:** ${value}\n`;

function fixture(t: TestContext, docs: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "upshot-build-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "docs", "plans"), { recursive: true });
  writeFileSync(join(dir, "docs", "plans.md"), "# Plans\n\n" +
    Object.keys(docs).map((name) => `| [${name}](plans/${name}.md) | Example |\n`).join(""));
  for (const [name, body] of Object.entries(docs)) writeFileSync(join(dir, "docs", "plans", `${name}.md`), body);
  return {
    dir,
    run: (...args: string[]) => spawnSync(process.execPath, [fileURLToPath(entry), "build", ...args], {
      cwd: dir, encoding: "utf8",
    }),
  };
}

const orderRows = z.object({
  dependencyWaves: z.array(z.array(z.string())),
  waves: z.array(z.array(z.string())),
  slices: z.array(z.object({ ref: z.string(), state: z.string(), reasons: z.array(z.string()) })),
  overlaps: z.array(z.object({ first: z.string(), second: z.string(), status: z.string() })),
});

void test("plans a pick, reports exact blockers and keeps independent work", (t) => {
  const repo = fixture(t, {
    main: plan(slice(1) + slice(2, line("Depends on", "Slice 1")) +
      slice(3, line("Depends on", "Slice 4")) + slice(4, line("Depends on", "Slice 3")) +
      slice(5, line("Gates", "owner approval")) + slice(6, line("Depends on", "the migration")) +
      slice(7, line("Depends on", "other/1")) + slice(8, line("Depends on", "Slice 3"))),
    other: plan(slice(1, "", "in progress")),
  });
  const result = repo.run("plan", "main", "other/1", "--json");
  assert.equal(result.status, 0, result.stderr);
  const data = orderRows.parse(JSON.parse(result.stdout));
  assert.deepEqual(data.waves, [["main/1"], ["main/2"]]);
  assert.deepEqual(data.overlaps, [{ first: "main/1", second: "main/2", status: "unknown" }]);
  const reasons = Object.fromEntries(data.slices.map((row) => [row.ref, row.reasons.join(" ")]));
  assert.match(reasons["main/3"] ?? "", /cycle/);
  assert.match(reasons["main/4"] ?? "", /cycle/);
  assert.match(reasons["main/5"] ?? "", /owner approval/);
  assert.match(reasons["main/6"] ?? "", /the migration/);
  assert.match(reasons["main/7"] ?? "", /other\/1/);
  assert.match(reasons["main/8"] ?? "", /main\/3/);
  assert.match(reasons["other/1"] ?? "", /another build/);
  const unpicked = repo.run("plan", "main/2", "--json");
  assert.equal(unpicked.status, 0, unpicked.stderr);
  const incomplete = orderRows.parse(JSON.parse(unpicked.stdout));
  assert.deepEqual(incomplete.waves, []);
  assert.deepEqual(incomplete.slices.map(({ ref, reasons }) => [ref, reasons]), [
    ["main/1", ["prerequisite not picked"]],
    ["main/2", ["dependency not picked: main/1"]],
  ]);
});

void test("agrees with the documented dependency rounds on a copy with prospective states", (t) => {
  const source = readFileSync(new URL("../../../../docs/plans/upshot-5.md", import.meta.url), "utf8");
  const repo = fixture(t, { "upshot-5": source.replace(/^- \*\*Status:\*\* .*$/gm, "- **Status:** proposed") });
  const result = repo.run("plan", "upshot-5", "--json");
  assert.equal(result.status, 0, result.stderr);
  const { dependencyWaves, overlaps } = orderRows.parse(JSON.parse(result.stdout));
  assert.deepEqual(dependencyWaves.map((wave) => wave.map((ref) => Number(ref.split("/")[1]))), [
    [1, 2, 5, 12, 16, 17, 18, 19, 21, 24, 27, 29],
    [3, 4, 8, 10, 13, 15, 20, 22, 25],
    [14, 23, 26, 28],
  ]);
  assert.ok(overlaps.length > 0 && overlaps.every((pair) => pair.status === "unknown"));
});

void test("uses known path intersections for merge order and resumes only recorded work", (t) => {
  const repo = fixture(t, {
    main: plan(slice(1) + slice(2, "", "in progress") + slice(3) + slice(4, line("Depends on", "Slice 2"))),
  });
  writeFileSync(join(repo.dir, "record.json"), JSON.stringify({
    inProgress: ["main/2"],
    touches: { "main/1": ["lib/**/*.ts"], "main/2": ["lib/*.ts"], "main/3": ["lib/**/*.css"], "main/4": [] },
  }));
  const result = repo.run("plan", "main/1", "main/3", "main/4", "--record", "record.json", "--json");
  assert.equal(result.status, 0, result.stderr);
  const data = orderRows.parse(JSON.parse(result.stdout));
  assert.deepEqual(data.dependencyWaves, [["main/1", "main/2", "main/3"], ["main/4"]]);
  assert.deepEqual(data.waves, [["main/2", "main/3"], ["main/1", "main/4"]]);
  assert.deepEqual(data.overlaps.map(({ first, second, status }) => [first, second, status]), [
    ["main/2", "main/1", "shared"], ["main/2", "main/3", "none"], ["main/2", "main/4", "unknown"],
    ["main/1", "main/3", "none"], ["main/1", "main/4", "unknown"], ["main/3", "main/4", "unknown"],
  ]);
  const table = repo.run("plan", "main", "--record", "record.json").stdout;
  assert.match(table, /\| 2 \| main\/2 \| Slice 2: Example 2 \| after testing \| running \|/);
  assert.match(table, /main\/2 before main\/1 \(shared paths\)/);
  assert.match(table, /Overlap is unknown/);
  writeFileSync(join(repo.dir, "record.json"), '{"touches":{"main/1":["../x"]}}');
  assert.equal(repo.run("plan", "main", "--record", "record.json").status, 2);
});

void test("path patterns compare literals and glob intersections without consulting the worktree", () => {
  assert.ok(patternsOverlap("ui/**/test-*.ts", "ui/*/test-nav.*"));
  assert.ok(patternsOverlap("ui/**/test-*.ts", "ui/test-nav.ts"));
  assert.ok(!patternsOverlap("ui/*/test-*.ts", "ui/test-nav.ts"));
  assert.ok(!patternsOverlap("ui/**/test-*.ts", "ui/**/test-*.tsx"));
  assert.ok(!matchesPathPattern("ui/test-*nav.ts", "ui/test-*.ts"));
  assert.ok(!matchesPathPattern("ui/*.ts", "UI/example.ts"));
});

void test("renders prompts for a new slice, a resumed branch and a shared pull request", (t) => {
  const repo = fixture(t, { main: plan(slice(1, line("Merge", "on green")) + slice(2)) });
  const order = readFileSync(new URL("./fixtures/build-order.json", import.meta.url), "utf8");
  writeFileSync(join(repo.dir, "order.json"), order);

  const fresh = repo.run("prompt", "main/2", "--order", "order.json");
  assert.equal(fresh.status, 1, fresh.stderr);
  assert.match(fresh.stdout, /INCOMPLETE/);
  assert.match(fresh.stdout, /branch main-2 from the freshly fetched default branch/);
  assert.match(fresh.stdout, /main\/1 before main\/2/);
  assert.match(fresh.stdout, /app\/\*\*.*app\/example\.ts/);
  for (const gap of ["repository rules", "prior slice rules", "known limits"]) assert.ok(fresh.stdout.includes(gap));

  writeFileSync(join(repo.dir, "context.json"), JSON.stringify({
    pullRequest: "https://example.invalid/org/repo/pull/5",
    authority: "Casey picked both slices on Jan 1.",
    coordinator: "Build: Example, session 123",
    repositoryRules: "Run npm test.",
    priorSliceRules: "None recorded.",
    limits: "Keep the work local to the repository.",
  }));
  const resumed = repo.run("prompt", "main/2", "--order", "order.json", "--context", "context.json");
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.match(resumed.stdout, /Resume branch main-2 and pull request https:\/\/example\.invalid\/org\/repo\/pull\/5/);
  assert.doesNotMatch(resumed.stdout, /INCOMPLETE/);
  const shared = repo.run("prompt", "main/2", "main/1", "--order", "order.json", "--context", "context.json");
  assert.equal(shared.status, 0, shared.stderr);
  assert.match(shared.stdout, /Resume branch main-1/);
  assert.match(shared.stdout, /main\/1.*on green/);
  assert.match(shared.stdout, /main\/2.*after testing/);
  assert.doesNotMatch(shared.stdout, /before main\/2 \(shared paths\)/);
  assert.equal(repo.run("prompt", "main/99", "--order", "order.json").status, 2);
  writeFileSync(join(repo.dir, "docs", "plans", "main.md"), plan(slice(1) + slice(2)));
  assert.match(repo.run("prompt", "main/1", "--order", "order.json").stderr, /Regenerate the order/);
  writeFileSync(join(repo.dir, "order.json"), '{"version":2}');
  assert.equal(repo.run("prompt", "main/1", "--order", "order.json").status, 2);
});
