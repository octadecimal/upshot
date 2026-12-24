import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { z } from "zod";

import { matchesPathPattern, pathPatternSchema, patternsOverlap } from "../../../shared/path-patterns.ts";
import { commit, git } from "../git-fixture.ts";

const entry = new URL("../../../cli/entry.ts", import.meta.url);
const plan = (body: string) => `# Example\n\n**Status:** active\n\n${body}\n`;
const slice = (id: number, fields = "", status = "proposed") =>
  `### Slice ${String(id)}: Example ${String(id)}\n\n- **Status:** ${status}\n${fields}\nWork.\n\n`;
const line = (field: string, value: string) => `- **${field}:** ${value}\n`;

function fixture(t: TestContext, docs: Record<string, string>, withHistory = true) {
  const dir = mkdtempSync(join(tmpdir(), "upshot-build-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "docs", "plans"), { recursive: true });
  writeFileSync(join(dir, "docs", "plans.md"), "# Plans\n\n" +
    Object.keys(docs).map((name) => `| [${name}](plans/${name}.md) | Example |\n`).join(""));
  for (const [name, body] of Object.entries(docs)) writeFileSync(join(dir, "docs", "plans", `${name}.md`), body);
  if (withHistory) {
    git(dir, "init", "-q", "-b", "main");
    commit(dir, {}, "Add plans");
  }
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
  mergeOrder: z.array(z.object({ before: z.string(), after: z.string(), reason: z.string() })),
});

void test("build order and prompts hold a reverted delivery and its dependent", (t) => {
  const auth = "authorized on Dec 12, 2026";
  const repo = fixture(t, { main: plan(slice(1, "", auth) + slice(2, line("Depends on", "Slice 1"), auth) + slice(3)) });
  commit(repo.dir, { "search.txt": "search" }, "Deliver (#1)\n\nSlice: main/1");
  const delivery = git(repo.dir, "rev-parse", "HEAD").trim();
  const unconfirmed = orderRows.parse(JSON.parse(repo.run("plan", "main", "--json").stdout));
  assert.equal(unconfirmed.slices.find(({ ref }) => ref === "main/1")?.state, "merged, unconfirmed");
  assert.deepEqual(unconfirmed.waves, [["main/3"]]);
  commit(repo.dir, { "docs/plans/main.md": plan(slice(1, "", "merged in #1") + slice(2, line("Depends on", "Slice 1"), auth) + slice(3)) });
  const saved = repo.run("plan", "main/2", "--json");
  assert.deepEqual(orderRows.parse(JSON.parse(saved.stdout)).waves, [["main/2"]]);
  writeFileSync(join(repo.dir, "order.json"), saved.stdout);
  git(repo.dir, "revert", "--no-edit", delivery);
  const revised = repo.run("plan", "main", "--json");
  assert.equal(revised.status, 0, revised.stderr);
  const order = orderRows.parse(JSON.parse(revised.stdout));
  assert.equal(order.slices.find(({ ref }) => ref === "main/1")?.state, "reverted");
  assert.deepEqual(order.waves, [["main/3"]]);
  const prompt = repo.run("prompt", "main/2", "--order", "order.json");
  assert.equal(prompt.status, 2);
  assert.match(prompt.stderr, /stale.*main\/1.*reverted/is);
});

void test("rejects a saved prompt after its pending prerequisite becomes an unconfirmed merge", (t) => {
  const auth = "authorized on Dec 12, 2026";
  const repo = fixture(t, { main: plan(slice(1, "", auth) + slice(2, line("Depends on", "Slice 1"), auth)) });
  const saved = repo.run("plan", "main", "--json");
  assert.deepEqual(orderRows.parse(JSON.parse(saved.stdout)).waves, [["main/1"], ["main/2"]]);
  writeFileSync(join(repo.dir, "order.json"), saved.stdout);
  commit(repo.dir, { "search.txt": "search" }, "Deliver (#2)\n\nSlice: main/1");
  const prompt = repo.run("prompt", "main/2", "--order", "order.json");
  assert.equal(prompt.status, 2);
  assert.match(prompt.stderr, /stale.*main\/1.*merged, unconfirmed/is);
});

void test("holds a stale plan and keeps a current independent plan schedulable", (t) => {
  const repo = fixture(t, { main: plan(slice(1, "", "merged in #3")), other: plan(slice(1, line("Depends on", "main/1")) + slice(2)) });
  const saved = repo.run("plan", "main", "other", "--json");
  assert.deepEqual(orderRows.parse(JSON.parse(saved.stdout)).waves, [["other/1", "other/2"]]);
  git(repo.dir, "branch", "stale");
  commit(repo.dir, { "docs/plans/main.md": plan(slice(1)) + "\nUpdated on default.\n" });
  git(repo.dir, "switch", "stale");
  writeFileSync(join(repo.dir, "order.json"), saved.stdout);
  const revised = repo.run("plan", "main", "other", "--json");
  const order = orderRows.parse(JSON.parse(revised.stdout));
  assert.deepEqual(order.waves, [["other/2"]]);
  assert.match(order.slices.find(({ ref }) => ref === "main/1")?.reasons.join(" ") ?? "", /latest default.branch change/);
  const prompt = repo.run("prompt", "other/1", "--order", "order.json");
  assert.equal(prompt.status, 2);
  assert.match(prompt.stderr, /stale.*main\/1.*latest default.branch change/is);
});

void test("holds build planning and previously saved prompts without usable Git history", (t) => {
  const repo = fixture(t, { main: plan(slice(1, line("Merge", "on green")) + slice(2)) }, false);
  writeFileSync(join(repo.dir, "order.json"), readFileSync(new URL("./fixtures/build-order.json", import.meta.url)));
  const revised = repo.run("plan", "main", "--json");
  const order = orderRows.parse(JSON.parse(revised.stdout));
  assert.deepEqual(order.waves, []);
  assert.ok(order.slices.every(({ reasons }) => reasons.includes("default branch history unavailable")));
  const prompt = repo.run("prompt", "main/2", "--order", "order.json");
  assert.equal(prompt.status, 2);
  assert.match(prompt.stderr, /stale.*default branch history unavailable/is);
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

void test("agrees with the original dependency rounds on a frozen graph", (t) => {
  const prerequisites = new Map([
    [3, [2]], [4, [2]], [7, [6]], [8, [5, 12]], [9, [7, 8, 15, 16]], [10, [5, 12]],
    [11, [9, 10]], [13, [12]], [14, [12, 13]], [15, [12]], [20, [16, 17, 19]], [22, [16]],
    [23, [18, 22]], [25, [24]], [26, [19, 25]], [28, [15, 22]], [31, [11]], [32, [2]], [33, [1]],
  ]);
  const gated = new Set([6, 7, 9, 11, 30, 31, 32, 33]);
  const body = Array.from({ length: 33 }, (_, index) => {
    const id = index + 1;
    const deps = prerequisites.get(id)?.map((dependency) => `Slice ${String(dependency)}`).join(", ");
    return slice(id, (deps === undefined ? "" : line("Depends on", deps)) + (gated.has(id) ? line("Gates", "approval") : ""));
  }).join("");
  const repo = fixture(t, { main: plan(body) });
  const result = repo.run("plan", "main", "--json");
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
  assert.ok(patternsOverlap("ui/*/test-*.ts", "ui/test-nav.ts"));
  assert.ok(!patternsOverlap("ui/lib/test-*.ts", "ui/test-nav.ts"));
  assert.ok(!patternsOverlap("ui/**/test-*.ts", "ui/**/test-*.tsx"));
  assert.ok(!matchesPathPattern("ui/test-*nav.ts", "ui/test-*.ts"));
  assert.ok(matchesPathPattern("ui/*.ts", "UI/example.ts"));
  assert.ok(patternsOverlap("app/client", "app/client/navigation.ts"));
  assert.ok(patternsOverlap("app/Client/Navigation.ts", "APP/client/"));
  assert.ok(pathPatternSchema.safeParse("APP/client/").success);
  assert.ok(matchesPathPattern("APP/client/", "app/client/navigation.ts"));
  assert.ok(!patternsOverlap("app/client", "app/client-extra/nav.ts"));
});

const review = {
  source: { thread: "build-123", message: "reply-456" }, primaryCheckout: "/work/sample",
  pushDestination: "https://forge.example/team/sample.git", project: "forge.example/team/sample/123",
  visibility: "private", providers: ["north", "east"], material: ["plan", "diff"], limits: "included only",
};
const one = { level: "one", reason: "members see it" };
const levels = { "main/1": one, "main/2": one };

void test("prompt names missing review details and omits review steps when consent is absent", (t) => {
  const repo = fixture(t, { main: plan(slice(1, line("Merge", "on green")) + slice(2)) });
  writeFileSync(join(repo.dir, "order.json"), readFileSync(new URL("./fixtures/build-order.json", import.meta.url)));
  function render(decision: unknown) {
    writeFileSync(join(repo.dir, "context.json"), JSON.stringify({
      authority: "Yes", coordinator: "Build 1", repositoryRules: "None", priorSliceRules: "None",
      limits: "None", review: decision, drafts: false,
      ...(decision === "none" ? {} : { levels: { "main/1": one } }),
    }));
    return repo.run("prompt", "main/1", "--order", "order.json", "--context", "context.json");
  }
  const missing = render(undefined);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /review decision/);
  const partial = render({ source: { thread: "build" }, providers: [], material: [] });
  assert.equal(partial.status, 1, partial.stderr);
  for (const field of ["source message", "primary checkout", "push destination", "host project and ID", "visibility", "providers", "material", "limits"]) {
    assert.ok(partial.stdout.includes(field), field);
  }
  const skipped = render("none");
  assert.equal(skipped.status, 0, skipped.stderr);
  assert.match(skipped.stdout, /No review/);
  for (const output of [missing, partial, skipped]) {
    assert.doesNotMatch(output.stdout, /review-during|review the|review evidence|recheck|review delivery/i);
  }
  const remembered = { ...review, source: "remembered" };
  const unallocated = render(remembered);
  assert.equal(unallocated.status, 0, unallocated.stderr);
  assert.doesNotMatch(unallocated.stdout, /Review capacity/);
  const allocated = render({ ...remembered, capacity: "one recheck" });
  assert.equal(allocated.status, 0, allocated.stderr);
  assert.match(allocated.stdout, /^Review limits — included only$/m);
  assert.match(allocated.stdout, /^Review capacity — one recheck$/m);
  const unsafe = render({ ...review, pushDestination: "https://fake:secret@forge.example/team/sample" });
  assert.equal(unsafe.status, 2);
  assert.doesNotMatch(unsafe.stdout + unsafe.stderr, /secret/);
});

void test("renders prompts for a new slice, a resumed branch and a shared pull request", (t) => {
  const repo = fixture(t, { main: plan(slice(1, line("Merge", "on green")) + slice(2)) });
  const order = readFileSync(new URL("./fixtures/build-order.json", import.meta.url), "utf8");
  writeFileSync(join(repo.dir, "order.json"), order);

  const fresh = repo.run("prompt", "main/2", "--order", "order.json");
  assert.equal(fresh.status, 1, fresh.stderr);
  assert.match(fresh.stdout, /INCOMPLETE/);
  assert.match(fresh.stdout, /on branch main-2\..*Otherwise create it from the freshly fetched default branch/);
  assert.match(fresh.stdout, /main\/1 before main\/2/);
  assert.match(fresh.stdout, /app\/\*\*.*app\/example\.ts/);
  assert.match(fresh.stdout, /The coordinator checks the diff and merges under this slice's policy/);
  assert.match(fresh.stdout, /review decision/);
  assert.match(fresh.stdout, /own any CI fixes/);
  assert.match(fresh.stdout, /A worktree subagent never asks the user directly/);
  for (const gap of ["repository rules", "prior slice rules", "known limits"]) assert.ok(fresh.stdout.includes(gap));

  writeFileSync(join(repo.dir, "context.json"), JSON.stringify({
    pullRequest: "https://example.invalid/org/repo/pull/5",
    authority: "Casey picked both slices on Jan 1.",
    coordinator: "Build: Example, session 123",
    repositoryRules: "Run npm test.",
    priorSliceRules: "None recorded.",
    limits: "Keep the work local to the repository.",
    review,
    levels: { "main/2": one },
  }));
  const resumed = repo.run("prompt", "main/2", "--order", "order.json", "--context", "context.json");
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.match(resumed.stdout, /Resume branch main-2 and pull request https:\/\/example\.invalid\/org\/repo\/pull\/5/);
  assert.doesNotMatch(resumed.stdout, /open a draft/i);
  assert.doesNotMatch(resumed.stdout, /INCOMPLETE/);
  for (const detail of [review.primaryCheckout, review.pushDestination, review.project, review.visibility,
    review.source.thread, review.source.message, ...review.providers, ...review.material, review.limits,
    "Before each send", "grants no consent", "coordinator fallback"]) assert.ok(resumed.stdout.includes(detail), detail);
  writeFileSync(join(repo.dir, "context.json"), JSON.stringify({
    pullRequest: "https://example.invalid/org/repo/pull/5", authority: "Yes", coordinator: "Build 1",
    repositoryRules: "None", priorSliceRules: "None", limits: "None", review, levels,
  }));
  const shared = repo.run("prompt", "main/2", "main/1", "--order", "order.json", "--context", "context.json");
  assert.equal(shared.status, 0, shared.stderr);
  assert.match(shared.stdout, /Resume branch main-1/);
  assert.match(shared.stdout, /main\/1.*on green/);
  assert.match(shared.stdout, /main\/2.*after testing/);
  assert.doesNotMatch(shared.stdout, /before main\/2 \(shared paths\)/);
  assert.doesNotMatch(shared.stdout, /main\/1 and main\/2/);
  assert.match(shared.stdout, /one PR and one head with evidence for each slice/);
  assert.equal(repo.run("prompt", "main/99", "--order", "order.json").status, 2);
  writeFileSync(join(repo.dir, "docs", "plans", "main.md"), plan(slice(1) + slice(2)));
  assert.match(repo.run("prompt", "main/1", "--order", "order.json").stderr, /Regenerate the order/);
  writeFileSync(join(repo.dir, "order.json"), '{"version":2}');
  assert.equal(repo.run("prompt", "main/1", "--order", "order.json").status, 2);
});

void test("leaves out draft creation when the repository opts out", (t) => {
  const repo = fixture(t, { main: plan(slice(1, line("Merge", "on green")) + slice(2)) });
  writeFileSync(join(repo.dir, "order.json"), readFileSync(new URL("./fixtures/build-order.json", import.meta.url)));
  writeFileSync(join(repo.dir, "context.json"), JSON.stringify({ drafts: false, review, levels: { "main/1": one } }));
  const result = repo.run("prompt", "main/1", "--order", "order.json", "--context", "context.json");
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /review.*before opening the PR/i);
  assert.doesNotMatch(result.stdout, /open a draft/i);
});

void test("refuses a stale prompt after current plan validation and dependency resolution", (t) => {
  const original = plan(slice(1, line("Depends on", "Slice 2")) + slice(2, "", "merged in #1"));
  const repo = fixture(t, { main: original });
  const saved = repo.run("plan", "main/1", "--json");
  assert.equal(saved.status, 0, saved.stderr);
  writeFileSync(join(repo.dir, "order.json"), saved.stdout);
  for (const changed of [
    original.replace("proposed", "merged in #2"),
    original.replace("proposed", "not kept"),
    original.replace("proposed", "in progress"),
    original.replace("proposed", "superseded by [Later](#slice-2-example-2)"),
    original.replace("merged in #1", "proposed"),
    original.replace("Slice 2\n\nWork.", "Slice 2, the migration\n\nWork."),
    original.replace("Depends on", "Gates"),
    original.replace("Depends on", "Misspelled"),
  ]) {
    assert.notEqual(changed, original);
    writeFileSync(join(repo.dir, "docs", "plans", "main.md"), changed);
    const result = repo.run("prompt", "main/1", "--order", "order.json");
    assert.equal(result.status, 2, changed);
    assert.match(result.stderr, /stale.*regenerate/i);
  }
});

void test("rejects malformed order relations and a mixed known and unknown selection", (t) => {
  const repo = fixture(t, { main: plan(slice(1, line("Merge", "on green")) + slice(2)) });
  const order = readFileSync(new URL("./fixtures/build-order.json", import.meta.url), "utf8");
  const input = z.looseObject({ slices: z.array(z.unknown()) }).parse(JSON.parse(order));
  for (const bad of [
    JSON.stringify({ ...input, slices: [...input.slices, input.slices[1]] }),
    order.replace('[["app/**", "app/example.ts"]]', "[]"),
    order.replace('"second": "main/2"', '"second": "main/9"'),
    order.replace('"after": "main/2"', '"after": "main/9"'),
  ]) {
    assert.notEqual(bad, order);
    writeFileSync(join(repo.dir, "order.json"), bad);
    assert.equal(repo.run("prompt", "main/1", "--order", "order.json").status, 2, bad);
  }
  writeFileSync(join(repo.dir, "order.json"), order);
  assert.equal(repo.run("prompt", "main/1", "main/9", "--order", "order.json").status, 2);
});

for (const [name, prefix] of [["Example.r2", ""], ["main", "```md\n# Example in a fence\n```\n\n"]] as const) {
  void test(`round-trips the order and reads the real title for ${name}`, (t) => {
    const repo = fixture(t, { [name]: prefix + plan(slice(1)) });
    const ref = `${name}/1`;
    const saved = repo.run("plan", ref, "--json");
    assert.equal(saved.status, 0, saved.stderr);
    writeFileSync(join(repo.dir, "order.json"), saved.stdout);
    const result = repo.run("prompt", ref, "--order", "order.json");
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout, /^# Slice in Example$/m);
    assert.doesNotMatch(result.stdout, /in a fence/);
  });
}

void test("earlier running prerequisites only affect waves reached from viable picks", (t) => {
  const repo = fixture(t, { main: plan(
    slice(1, line("Gates", "approval") + line("Depends on", "Slice 2")) +
    slice(2, "", "in progress") + slice(3, line("Depends on", "Slice 4 and Slice 4")) + slice(4),
  ) });
  writeFileSync(join(repo.dir, "record.json"), '{"inProgress":["main/2"],"touches":{"main/2":["app"],"main/4":["app"]}}');
  const result = repo.run("plan", "main/1", "main/3", "main/4", "--record", "record.json", "--json");
  assert.equal(result.status, 0, result.stderr);
  const { waves } = orderRows.parse(JSON.parse(result.stdout));
  assert.deepEqual(waves, [["main/4"], ["main/3"]]);
});

void test("reports one dependency edge per pair", (t) => {
  const repo = fixture(t, { main: plan(slice(1) + slice(2, line("Depends on", "Slice 1 and Slice 1"))) });
  const result = repo.run("plan", "main", "--json");
  assert.equal(result.status, 0, result.stderr);
  const { mergeOrder } = orderRows.parse(JSON.parse(result.stdout));
  assert.deepEqual(mergeOrder, [{ before: "main/1", after: "main/2", reason: "dependency" }]);
});

void test("counts an earlier pick of this run that has not started as picked, in the wave before", (t) => {
  const repo = fixture(t, { main: plan(slice(1, "", "authorized on Jan 1, 2026") + slice(2, line("Depends on", "Slice 1"))) });
  writeFileSync(join(repo.dir, "record.json"), '{"inProgress":["main/1"]}');
  const result = repo.run("plan", "main/2", "--record", "record.json", "--json");
  assert.equal(result.status, 0, result.stderr);
  const { dependencyWaves, slices } = orderRows.parse(JSON.parse(result.stdout));
  assert.deepEqual(dependencyWaves, [["main/1"], ["main/2"]]);
  assert.deepEqual(slices.map(({ reasons }) => reasons), [[], []]);
});

void test("sends the owner of a resumed slice with no branch to the claim or a new branch", (t) => {
  const repo = fixture(t, { main: plan(slice(1, "", "in progress")) });
  writeFileSync(join(repo.dir, "record.json"), '{"inProgress":["main/1"]}');
  writeFileSync(join(repo.dir, "order.json"), repo.run("plan", "main/1", "--record", "record.json", "--json").stdout);
  const { stdout } = repo.run("prompt", "main/1", "--order", "order.json");
  assert.match(stdout, /When origin already has it.*Otherwise create it from the freshly fetched default branch/);
  assert.doesNotMatch(stdout, /Resume branch|branch-only resume/);
});

void test("prints one sentence for who merges and one for who talks to the user", (t) => {
  const repo = fixture(t, { main: plan(slice(1, line("Merge", "on green")) + slice(2)) });
  writeFileSync(join(repo.dir, "order.json"), readFileSync(new URL("./fixtures/build-order.json", import.meta.url)));
  const prompt = (context: object, ...refs: string[]) => {
    writeFileSync(join(repo.dir, "context.json"), JSON.stringify(context));
    return repo.run("prompt", ...refs, "--order", "order.json", "--context", "context.json");
  };
  const byDefault = prompt({}, "main/1").stdout;
  assert.match(byDefault, /The coordinator checks the diff and merges/);
  assert.match(byDefault, /A worktree subagent never asks the user directly/);
  assert.doesNotMatch(byDefault, /hands you the merge|slice thread titled/);

  const thread = { title: "Example: main/1" };
  const handedMerge = { date: "Jan 1", words: "merge it yourself" };
  const handed = prompt({ thread, handedMerge }, "main/1").stdout;
  assert.match(handed, /hands you the merge.*on Jan 1: "merge it yourself".*Its policy is `on green`/);
  assert.match(handed, /slice thread titled "Example: main\/1".*ask them nothing about merging/);
  assert.doesNotMatch(handed, /The coordinator checks the diff and merges|A worktree subagent|The coordinator talks to the user/);
  assert.match(prompt({ thread, handedMerge }, "main/1", "main/2").stdout, /Its policy is `after testing`/);

  const refused = prompt({ handedMerge }, "main/1");
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /needs a slice thread/);
});

void test("refuses to hand over a merge while an unmerged slice is ahead in the merge order", (t) => {
  const repo = fixture(t, { main: plan(
    slice(1, line("Touches", "`src/a.ts`")) + slice(2, line("Depends on", "Slice 1")) + slice(3, line("Touches", "`src/a.ts`")),
  ) });
  writeFileSync(join(repo.dir, "order.json"), repo.run("plan", "main", "--json").stdout);
  writeFileSync(join(repo.dir, "context.json"),
    JSON.stringify({ thread: { title: "Example" }, handedMerge: { date: "Jan 1", words: "merge it yourself" } }));
  const prompt = (ref: string) => repo.run("prompt", ref, "--order", "order.json", "--context", "context.json");
  assert.match(prompt("main/1").stdout, /hands you the merge/);
  for (const [ref, reason] of [["main/2", "dependency"], ["main/3", "shared paths"]] as const) {
    const refused = prompt(ref);
    assert.equal(refused.status, 2, refused.stdout);
    assert.match(refused.stderr, new RegExp(`main/1 is ahead of ${ref} in the merge order \\(${reason}\\)`));
  }
});

void test("checks a thread title and the handed-over words like other context text", (t) => {
  const repo = fixture(t, { main: plan(slice(1)) });
  writeFileSync(join(repo.dir, "order.json"), repo.run("plan", "main", "--json").stdout);
  const thread = { title: "Example" };
  const handedMerge = { date: "Jan 1", words: "merge it" };
  for (const context of [
    { thread: { title: "a\nb" } }, { thread: { title: "x".repeat(1025) } },
    { thread, handedMerge: { ...handedMerge, date: "Jan\t1" } },
    { thread, handedMerge: { ...handedMerge, words: "x".repeat(1025) } },
  ]) {
    writeFileSync(join(repo.dir, "context.json"), JSON.stringify(context));
    const refused = repo.run("prompt", "main/1", "--order", "order.json", "--context", "context.json");
    assert.equal(refused.status, 2, JSON.stringify(context));
  }
});

void test("leaves a predecessor that has merged out of the prompt's merge order", (t) => {
  const repo = fixture(t, { main: plan(slice(1, line("Touches", "`src/a.ts`")) + slice(2, line("Touches", "`src/a.ts`"))) });
  writeFileSync(join(repo.dir, "order.json"), repo.run("plan", "main", "--json").stdout);
  assert.match(repo.run("prompt", "main/2", "--order", "order.json").stdout, /- main\/1 before main\/2 \(shared paths\)/);
  writeFileSync(join(repo.dir, "docs/plans/main.md"),
    plan(slice(1, line("Touches", "`src/a.ts`"), "merged in #3") + slice(2, line("Touches", "`src/a.ts`"))));
  git(repo.dir, "add", "-A");
  git(repo.dir, "commit", "-qm", "feat: deliver (#3)\n\nSlice: main/1");
  const { stdout } = repo.run("prompt", "main/2", "--order", "order.json");
  assert.match(stdout, /No incoming predecessors/);
  assert.doesNotMatch(stdout, /main\/1 before main\/2/);
});
