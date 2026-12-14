// Runs the plan tools on tests/fixtures/sample-repo, a repository that is nothing like the one that
// first used them, and compares the output with the files in tests/fixtures/sample-repo-expected/.
//
// To regenerate the expectations after a deliberate change to the tools or the fixture:
//   WAYPOINT_UPDATE_EXPECTED=1 node --test tests/sample-repo.test.mjs
// then review the diff in tests/fixtures/sample-repo-expected/.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bin = join(root, "bin", "waypoint.mjs");
const fixture = join(root, "tests", "fixtures", "sample-repo");
const expectedDir = join(root, "tests", "fixtures", "sample-repo-expected");
const update = process.env.WAYPOINT_UPDATE_EXPECTED === "1";
const temps = [];

after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const waypoint = (cwd, ...args) => {
  const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
};

/** A copy of the fixture in a scratch directory, with each edit applied to a file, keyed by its path under the fixture. */
function copyFixture(edits = {}) {
  const dir = mkdtempSync(join(tmpdir(), "waypoint-sample-"));
  temps.push(dir);
  cpSync(fixture, dir, { recursive: true });
  for (const [name, change] of Object.entries(edits)) {
    const file = join(dir, name);
    const before = readFileSync(file, "utf8");
    const after = change(before);
    assert.notEqual(after, before, `the edit to ${name} changed nothing`);
    writeFileSync(file, after);
  }
  return dir;
}

/** Each expectation: the file under sample-repo-expected/ and the arguments that produce it. */
const CASES = [
  ["check.txt", ["plans", "check"]],
  ["status.txt", ["plans", "status"]],
  ["status-plan.txt", ["plans", "status", "tidy-cli"]],
  ["status-slice.txt", ["plans", "status", "text-tidy/5"]],
  ["ready.txt", ["plans", "ready"]],
  ["ready-all.txt", ["plans", "ready", "--all"]],
  ["status.json", ["plans", "status", "--json"]],
  ["ready.json", ["plans", "ready", "--json"]],
  ["ready-all.json", ["plans", "ready", "--all", "--json"]],
];

describe("the sample repository", () => {
  it("is plain files, with no Git metadata and an empty configuration", () => {
    assert.equal(existsSync(join(fixture, ".git")), false);
    assert.deepEqual(JSON.parse(readFileSync(join(fixture, "waypoint.json"), "utf8")), {});
    assert.match(readFileSync(join(fixture, "AGENTS.md"), "utf8"), /The default branch is `main`\./);
    assert.match(readFileSync(join(fixture, "AGENTS.md"), "utf8"), /`node --test`/);
  });

  it("holds every state, both merge policies, and each kind of dependency", () => {
    const rows = JSON.parse(waypoint(fixture, "plans", "status", "--json").stdout);
    assert.deepEqual([...new Set(rows.map((row) => row.state))].sort(), ["authorized", "in progress", "merged", "not kept", "proposed", "superseded"]);
    assert.deepEqual([...new Set(rows.map((row) => row.merge).filter((merge) => merge !== null))].sort(), ["after testing", "on green"]);
    assert.ok(rows.some((row) => row.gates !== null), "a gated slice");
    assert.ok(rows.some((row) => row.prs.length > 1), "a slice merged by more than one pull request");
    const items = rows.flatMap((row) => row.dependsOn);
    assert.ok(items.some((item) => /^text-tidy\/\d+$/.test(item.text) && item.resolved), "a resolved cross-plan reference");
    assert.ok(items.some((item) => /^text-tidy\/\d+$/.test(item.text) && !item.resolved), "an unresolved cross-plan reference");
    assert.ok(items.some((item) => /^\[.*\]\(text-tidy\.md#/.test(item.text) && item.resolved), "a resolved link");
    assert.ok(items.some((item) => !item.resolved && !/^(Slice \d+|\S+\/\d+|\[.*\]\(.*\))$/.test(item.text)), "a free-text dependency");
    assert.ok(rows.every((row) => Object.keys(row.fields).length === 0), "no extra fields");
  });

  it("keeps a members paragraph and a mockup at the path the format gives", () => {
    assert.match(readFileSync(join(fixture, "docs", "plans", "text-tidy.md"), "utf8"), /^\*\*Changes for members\*\* /m);
    assert.ok(existsSync(join(fixture, "docs", "plans", "mockups", "text-tidy", "5.html")));
  });

  it("lists exactly the expected output files", () => {
    if (update) return;
    assert.deepEqual(readdirSync(expectedDir).sort(), CASES.map(([name]) => name).sort());
  });

  for (const [name, args] of CASES) {
    it(`matches ${name}`, () => {
      const result = waypoint(fixture, ...args);
      assert.equal(result.code, 0, result.stderr);
      assert.equal(result.stderr, "");
      const file = join(expectedDir, name);
      if (update) writeFileSync(file, result.stdout);
      assert.equal(result.stdout, readFileSync(file, "utf8"));
    });
  }
});

describe("a copy of the sample repository", () => {
  it("passes unchanged", () => {
    const result = waypoint(copyFixture(), "plans", "check");
    assert.equal(result.code, 0, result.stderr);
  });

  const PARITY_SLICE = (text) => text.replace("- **Status:** proposed\n- **Depends on:** Slice 3\n", "- **Status:** proposed\n- **Parity:** M1\n- **Depends on:** Slice 3\n");
  const DECLARED = (text) => `${text}\n## Slice fields\n\n- **Parity:** \`^[A-Z]{1,2}\\d+$\`\n`;

  it("passes check when a slice gains a Parity field that the index declares, and reports it under fields", () => {
    const dir = copyFixture({ "docs/plans/text-tidy.md": PARITY_SLICE, "docs/plans.md": DECLARED });
    const result = waypoint(dir, "plans", "check");
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, readFileSync(join(expectedDir, "check.txt"), "utf8"));
    const [slice] = JSON.parse(waypoint(dir, "plans", "status", "text-tidy/7", "--json").stdout);
    assert.deepEqual(slice.fields, { Parity: ["M1"] });
  });

  it("fails check on the same copy without the declaration, even when a leftover settings file names the field", () => {
    const dir = copyFixture({
      "docs/plans/text-tidy.md": PARITY_SLICE,
      "waypoint.json": () => '{ "sliceFields": { "Parity": { "pattern": "^[A-Z]{1,2}\\\\d+$" } } }',
    });
    const result = waypoint(dir, "plans", "check");
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^docs\/plans\/text-tidy\.md:\d+: Slice "7" has a malformed field list: Parity is not a field/m);
  });

  it("fails check on a mistake in the declaration, reported in the index", () => {
    const dir = copyFixture({ "docs/plans/text-tidy.md": PARITY_SLICE, "docs/plans.md": (text) => DECLARED(text).replace("d+$`", "d+$") });
    const result = waypoint(dir, "plans", "check");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /^docs\/plans\.md:\d+: The pattern of Parity must be one code span/m);
    assert.match(result.stderr, /^1 plan problem\(s\)\.$/m);
  });
});
