// Keeps references/plan-format.md in step with the plan tools: its template, filled in, and its
// examples must pass `waypoint plans check` in a scratch repository.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bin = join(root, "bin", "waypoint.mjs");
const reference = readFileSync(join(root, "references", "plan-format.md"), "utf8").replace(/\r\n/g, "\n");
const temps = [];

after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** The fenced blocks in the section under `heading` (a full heading line), up to the next heading of the same or a higher level. */
function blocks(heading) {
  const lines = reference.split("\n");
  const start = lines.indexOf(heading);
  assert.notEqual(start, -1, `references/plan-format.md has no "${heading}" heading`);
  const level = /^#+/.exec(heading)[0].length;
  const rest = lines.slice(start + 1);
  let fenced = false;
  const end = rest.findIndex((line) => {
    if (line.startsWith("```")) fenced = !fenced;
    const marks = fenced ? undefined : /^(#+)\s/.exec(line)?.[1];
    return marks !== undefined && marks.length <= level;
  });
  const section = (end === -1 ? rest : rest.slice(0, end)).join("\n");
  return Array.from(section.matchAll(/^```\w*\n([\s\S]*?)^```$/gm), (match) => match[1]);
}

/** Fills each `<...>` placeholder: `<plan>` is the plan's file name, `<a | b>` keeps choice `pick`, anything else becomes text. */
function fill(text, pick) {
  return text.replace(/<([^<>\n]+)>/g, (_, inner) => {
    if (inner === "plan") return "example-plan";
    const choices = inner.split(" | ");
    if (choices.length > 1) return choices[pick === "last" ? choices.length - 1 : 0];
    return "Example text";
  });
}

/** A scratch repo root holding the given files, keyed by path under it. */
function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "waypoint-format-"));
  temps.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

const waypoint = (cwd, ...args) => {
  const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
};

const INDEX_HEAD = "# Planning index\n\n| Document | Read when |\n| --- | --- |\n";

function templateRepo(pick, extra = {}) {
  const [plan, row] = blocks("## Template");
  assert.ok(plan !== undefined && row !== undefined, "the Template section needs a plan block and an index row block");
  const filled = fill(plan, pick);
  assert.doesNotMatch(filled, /<[^<>\n]+>/, "a placeholder is left after filling");
  return { "docs/plans.md": INDEX_HEAD + fill(row, pick), "docs/plans/example-plan.md": filled, ...extra };
}

describe("references/plan-format.md", () => {
  for (const pick of ["first", "last"]) {
    it(`has a template that passes check when filled in with the ${pick} choice`, () => {
      const result = waypoint(repo(templateRepo(pick)), "plans", "check");
      assert.equal(result.code, 0, result.stderr);
      assert.equal(result.stdout, "Plan check passed: 1 plan, 1 slice.\n");
    });
  }

  it("has a template with only the built-in slice fields", () => {
    const [plan] = blocks("## Template");
    const names = Array.from(plan.matchAll(/^- \*\*([^*:]+):\*\*/gm), (match) => match[1]);
    assert.deepEqual(names, ["Status", "Merge", "Depends on", "Gates"]);
  });

  it("has a Slice fields example whose declared field passes check", () => {
    const [section] = blocks("## Slice fields");
    const [field] = blocks("### Declared fields");
    assert.match(section, /^## Slice fields\n/);
    const files = templateRepo("first");
    files["docs/plans.md"] += `\n${section}`;
    files["docs/plans/example-plan.md"] = files["docs/plans/example-plan.md"].replace(/^(- \*\*Gates:\*\*.*)$/m, `$1\n${field.trim()}`);
    const dir = repo(files);
    const result = waypoint(dir, "plans", "check");
    assert.equal(result.code, 0, result.stderr);
    const [slice] = JSON.parse(waypoint(dir, "plans", "status", "--json").stdout);
    assert.deepEqual(slice.fields, { Tier: ["T1", "T2"] });
  });

  it("has a declared-field example that fails check until the index declares the field, and on an item outside its pattern", () => {
    const [section] = blocks("## Slice fields");
    const [field] = blocks("### Declared fields");
    const withField = (line) => (text) => text.replace(/^(- \*\*Gates:\*\*.*)$/m, `$1\n${line}`);
    const undeclared = templateRepo("first");
    undeclared["docs/plans/example-plan.md"] = withField(field.trim())(undeclared["docs/plans/example-plan.md"]);
    const missing = waypoint(repo(undeclared), "plans", "check");
    assert.equal(missing.code, 1);
    assert.match(missing.stderr, /Tier is not a field/);
    const outside = templateRepo("first");
    outside["docs/plans.md"] += `\n${section}`;
    outside["docs/plans/example-plan.md"] = withField("- **Tier:** T1, high")(outside["docs/plans/example-plan.md"]);
    const bad = waypoint(repo(outside), "plans", "check");
    assert.equal(bad.code, 1);
    assert.match(bad.stderr, /Tier items must match .*high/);
  });

  it("has an example plan that passes check with its index, in the states it describes", () => {
    const [index] = blocks("## The planning index");
    const [plan] = blocks("## Example");
    const dir = repo({ "docs/plans.md": index, "docs/plans/search.md": plan });
    const result = waypoint(dir, "plans", "check");
    assert.equal(result.code, 0, result.stderr);
    const slices = JSON.parse(waypoint(dir, "plans", "status", "--json").stdout);
    assert.deepEqual(
      slices.map((slice) => [slice.ref, slice.state]),
      [
        ["search/1", "merged"],
        ["search/2", "in progress"],
        ["search/2a", "authorized"],
        ["search/3", "proposed"],
        ["search/4", "not kept"],
        ["search/5", "superseded"],
      ],
    );
    const [waiting] = JSON.parse(waypoint(dir, "plans", "ready", "--all", "--json").stdout);
    assert.equal(waiting.ref, "search/2a");
    assert.deepEqual(waiting.reasons, ["gates: the shortcut key is chosen", "waits on: Slice 2", "waits on: accounts/4"]);
  });
});
