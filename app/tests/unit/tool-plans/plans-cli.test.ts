import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../tools/plans/cli.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bin = join(root, "tools", "upshot.mjs");
const temps = [];

/** A scratch repo root holding the given files, keyed by path under it. */
function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "upshot-plans-"));
  temps.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

const upshot = (cwd, ...args) => {
  const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
};

const INDEX = "# Plans\n\n| Document | Read when |\n| --- | --- |\n| [One](plans/one.md) | Always |\n";
const PLAN = (slices) => `# One\n\n**Status:** active\n\n${slices}`;
const good = PLAN("## Slice 1: First\n\n- **Status:** merged in #1\n\n## Slice 2: Second\n\n- **Status:** authorized on Dec 13, 2026\n- **Merge:** on green\n- **Depends on:** Slice 1\n");

after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

// Frozen inputs and expected CLI behavior verified against the v2.0.0 tag.
describe("Upshot v2.0.0 plan compatibility", () => {
  const dependency = "[Catalog](catalog.md#slice-1-catalog)";
  const files = {
    "docs/plans.md": INDEX + "| [Catalog](plans/catalog.md) | Always |\n" +
      "\n## Slice fields\n\n- **Tier:** `^T\\d+$`\n",
    "docs/plans/catalog.md": "# Catalog\n\n**Status:** active\n\n## Slice 1: Catalog\n\n- **Status:** merged in #17\n",
    "docs/plans/one.md": PLAN(
      "## Slice 1: Browse\n\n- **Status:** authorized on Dec 13, 2026\n" +
      `- **Depends on:** ${dependency}\n- **Tier:** T1, T2\n- **Merge:** on green\n` +
      "\nMockup: [Browse](mockups/one/1.html)\n\n" +
      "## Slice 2: Filter\n\n- **Status:** authorized on Dec 13, 2026\n- **Gates:** mockup review\n",
    ),
    "docs/plans/mockups/one/1.html": "<!doctype html><title>Browse</title>\n",
  };

  function query(dir, ...args) {
    const result = upshot(dir, "plans", ...args, "--json");
    assert.equal(result.code, 0, result.stderr);
    return JSON.parse(result.stdout);
  }

  it("checks and queries frozen plans without rewriting their Markdown or mockup", () => {
    const dir = repo(files);
    assert.deepEqual(upshot(dir, "plans", "check"), {
      code: 0, stdout: "Plan check passed: 2 plans, 3 slices.\n", stderr: "",
    });
    const status = query(dir, "status");
    assert.deepEqual(status.map(({ ref, state }) => [ref, state]), [
      ["catalog/1", "merged"], ["one/1", "authorized"], ["one/2", "authorized"],
    ]);
    assert.deepEqual(status[0].prs, [17]);
    assert.deepEqual(status[1].dependsOn, [{ text: dependency, resolved: true }]);
    assert.deepEqual(status[1].fields, { Tier: ["T1", "T2"] });
    assert.equal(status[1].merge, "on green");
    assert.deepEqual(query(dir, "ready", "--all"), [
      { ...status[1], ready: true, reasons: [] },
      { ...status[2], ready: false, reasons: ["gates: mockup review"] },
    ]);
    for (const [path, original] of Object.entries(files)) {
      assert.equal(readFileSync(join(dir, path), "utf8"), original, path);
    }
  });

  it("blocks readiness when the linked slice is reopened", () => {
    const path = "docs/plans/catalog.md";
    const dir = repo({ ...files, [path]: files[path].replace("merged in #17", "in progress") });
    const [browse] = query(dir, "ready", "--all");
    assert.equal(browse.ref, "one/1");
    assert.equal(browse.ready, false);
    assert.deepEqual(browse.dependsOn, [{ text: dependency, resolved: false }]);
    assert.deepEqual(browse.reasons, [`waits on: ${dependency}`]);
  });
});

describe("upshot plans check", () => {
  it("passes on this repository's plans", () => {
    const result = upshot(root, "plans", "check");
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /^Plan check passed: \d+ plans?, \d+ slices?\.\n$/);
  });

  it("exits 0 and counts plans and slices", () => {
    const result = upshot(repo({ "docs/plans.md": INDEX, "docs/plans/one.md": good }), "plans", "check");
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, "Plan check passed: 1 plan, 2 slices.\n");
  });

  it("fails a malformed status line with a message that names the plan, the slice, and the format", () => {
    const bad = PLAN("## Slice 1: First\n\n- **Status:** done\n");
    const result = upshot(repo({ "docs/plans.md": INDEX, "docs/plans/one.md": bad }), "plans", "check");
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^docs\/plans\/one\.md:7: Slice "1" has a malformed field list: /m);
    assert.ok(result.stderr.includes("Expected a field list directly under the heading: - **Status:** <proposed | authorized on Mon D, YYYY | in progress | merged in #N | not kept | superseded by"));
    assert.match(result.stderr, /1 plan problem\(s\)\./);
  });

  it("rejects a Parity field that the index does not declare", () => {
    const plan = PLAN("## Slice 1: First\n\n- **Status:** proposed\n- **Parity:** M1\n");
    const result = upshot(repo({ "docs/plans.md": INDEX, "docs/plans/one.md": plan }), "plans", "check");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /^docs\/plans\/one\.md:7: .*Parity is not a field/m);
  });

  it("reports an index row without a plan file", () => {
    const result = upshot(repo({ "docs/plans.md": `${INDEX}| [Two](plans/two.md) | Never |\n`, "docs/plans/one.md": good }), "plans", "check");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /^docs\/plans\.md:6: .*two\.md.*does not exist/m);
  });

  it("exits 2 when the plans folder or index is missing", () => {
    const result = upshot(repo({ "README.md": "x" }), "plans", "check");
    assert.equal(result.code, 2);
    assert.match(result.stderr, /docs\/plans/);
  });

  it("exits 2 for an extra argument or option", () => {
    const dir = repo({ "docs/plans.md": INDEX, "docs/plans/one.md": good });
    for (const extra of [["extra"], ["--json"]]) {
      const result = upshot(dir, "plans", "check", ...extra);
      assert.equal(result.code, 2, extra.join(" "));
      assert.match(result.stderr, /Usage:/);
    }
  });
});

describe("upshot plans status and ready", () => {
  const dir = () => repo({ "docs/plans.md": INDEX, "docs/plans/one.md": good });

  it("prints status lines", () => {
    const result = upshot(dir(), "plans", "status");
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, "one/1  merged in #1\none/2  authorized on Dec 13, 2026  merge: on green\n");
  });

  it("prints ready slices, as JSON with fields, and with --all", () => {
    const cwd = dir();
    assert.equal(upshot(cwd, "plans", "ready").stdout, "one/2  authorized on Dec 13, 2026  merge: on green\n");
    const json = JSON.parse(upshot(cwd, "plans", "ready", "--json").stdout);
    assert.equal(json.length, 1);
    assert.equal(json[0].ref, "one/2");
    assert.deepEqual(json[0].fields, {});
    assert.equal(json[0].ready, true);
    assert.equal(JSON.parse(upshot(cwd, "plans", "ready", "--all", "--json").stdout).length, 1);
  });

  it("refuses to answer when the plans fail the check", () => {
    const cwd = repo({ "docs/plans.md": INDEX, "docs/plans/one.md": PLAN("## Slice 1: First\n\n- **Status:** done\n") });
    const result = upshot(cwd, "plans", "status");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Run upshot plans check first/);
  });

  it("exits 2 for an unknown plan", () => {
    const result = upshot(dir(), "plans", "status", "nope");
    assert.equal(result.code, 2);
    assert.match(result.stderr, /Unknown plan: nope\./);
  });

  it("works on this repository's plans", () => {
    const plan = readdirSync(join(root, "docs", "plans")).find((name) => name.endsWith(".md")).slice(0, -3);
    assert.equal(upshot(root, "plans", "status", plan).code, 0);
    assert.equal(upshot(root, "plans", "ready").code, 0);
  });
});

describe("the Slice fields section of docs/plans.md", () => {
  const SECTION = "\n## Slice fields\n\n- **Parity:** `^[A-Z]{1,2}\\d+$`\n- **Tier**\n";
  const withParity = (value) => PLAN(`## Slice 1: First\n\n- **Status:** authorized on Dec 13, 2026\n- **Parity:** ${value}\n`);
  const files = (section = SECTION, plan = withParity("M12, H5 and AD1"), extra = {}) => ({ "docs/plans.md": INDEX + section, "docs/plans/one.md": plan, ...extra });

  it("makes a declared field pass the check and appear under fields in --json", () => {
    const cwd = repo(files());
    const check = upshot(cwd, "plans", "check");
    assert.equal(check.code, 0, check.stderr);
    assert.equal(check.stdout, "Plan check passed: 1 plan, 1 slice.\n");
    const ready = JSON.parse(upshot(cwd, "plans", "ready", "--json").stdout);
    assert.deepEqual(ready[0].fields, { Parity: ["M12", "H5", "AD1"] });
    const status = JSON.parse(upshot(cwd, "plans", "status", "one/1", "--json").stdout);
    assert.deepEqual(status[0].fields, { Parity: ["M12", "H5", "AD1"] });
  });

  it("accepts a declared field without a pattern, whatever its items are", () => {
    const plan = PLAN("## Slice 1: First\n\n- **Status:** proposed\n- **Tier:** one, two and three\n");
    const cwd = repo(files(SECTION, plan));
    assert.equal(upshot(cwd, "plans", "check").code, 0);
    assert.deepEqual(JSON.parse(upshot(cwd, "plans", "status", "--json").stdout)[0].fields, { Tier: ["one", "two", "three"] });
  });

  it("fails the check on a declared field's bad item, naming the pattern", () => {
    const result = upshot(repo(files(SECTION, withParity("M12, twelve"))), "plans", "check");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /^docs\/plans\/one\.md:7: .*Parity items must match .*twelve/m);
  });

  it("rejects the field when the index does not declare it", () => {
    for (const section of ["", "\n## Slice fields\n", "\n## Slice fields\n\n- **Tier**\n"]) {
      const result = upshot(repo(files(section)), "plans", "check");
      assert.equal(result.code, 1, section);
      assert.match(result.stderr, /^docs\/plans\/one\.md:7: .*Parity is not a field/m);
      assert.match(result.stderr, /1 plan problem\(s\)\./);
    }
  });

  it("reports a mistake in the section as a check problem in docs/plans.md, with exit code 1", () => {
    const bad = [
      ["\n## Slice fields\n\n- **Parity:** `[`\n", /^docs\/plans\.md:9: The pattern of Parity is not a valid regular expression: \[ /m],
      ["\n## Slice fields\n\n- **Parity:**\n", /^docs\/plans\.md:9: Parity has a colon but no pattern/m],
      ["\n## Slice fields\n\n- **Parity**\n- **Status**\n", /^docs\/plans\.md:10: Status is already a built-in field/m],
      ["\n### Slice fields\n\n- **Parity**\n", /^docs\/plans\.md:7: The heading "### Slice fields" must be written exactly as ## Slice fields\./m],
    ];
    for (const [section, message] of bad) {
      const cwd = repo(files(section));
      const check = upshot(cwd, "plans", "check");
      assert.equal(check.code, 1, section);
      assert.equal(check.stdout, "");
      assert.match(check.stderr, message);
      assert.match(check.stderr, /^1 plan problem\(s\)\.$/m, "only the section is reported, not the slices that use the field");
      for (const args of [["status"], ["ready"], ["ready", "--json"]]) {
        const result = upshot(cwd, "plans", ...args);
        assert.equal(result.code, 1, `${section} ${args.join(" ")}`);
        assert.equal(result.stdout, "");
        assert.match(result.stderr, /Run upshot plans check first/);
      }
    }
  });

  it("still requires one row per plan when the index has the section", () => {
    const result = upshot(repo({ ...files(), "docs/plans/two.md": "# Two\n\n**Status:** proposed\n" }), "plans", "check");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /^docs\/plans\.md:1: plans\/two\.md has no row in the planning index/m);
  });

  it("lets a caller pass options to run() in place of the section", () => {
    const cwd = repo(files(""));
    assert.equal(run(["plans", "check"], cwd).code, 1);
    assert.equal(run(["plans", "check"], cwd, { fields: { Parity: { pattern: /^[A-Z]{1,2}\d+$/ } } }).code, 0);
    assert.equal(run(["plans", "check"], repo(files()), { fields: {} }).code, 1);
  });

  it("reports a usage error before missing plans, and missing plans with exit code 2", () => {
    const cwd = repo({ "README.md": "No plans here.\n" });
    const missing = upshot(cwd, "plans", "check");
    assert.equal(missing.code, 2);
    assert.match(missing.stderr, /^No plans found: /);
    assert.match(upshot(cwd, "plans", "check", "extra").stderr, /Usage:/);
  });

  it("finds no fields declared in this repository's own index", () => {
    const rows = JSON.parse(upshot(root, "plans", "status", "--json").stdout);
    assert.ok(rows.length > 0);
    assert.ok(rows.every((row) => Object.keys(row.fields).length === 0));
  });
});

describe("upshot", () => {
  it("prints usage and exits 2 without a known command", () => {
    for (const args of [[], ["bogus"], ["plans"], ["plans", "bogus"]]) {
      const result = upshot(root, ...args);
      assert.equal(result.code, 2, args.join(" "));
      assert.match(result.stderr, /Usage:/);
      assert.match(result.stderr, /upshot plans check/);
    }
  });
});
