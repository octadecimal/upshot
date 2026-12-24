import { present } from "../present.ts";
import { describe, after, before, it } from "node:test";
import { z } from "zod";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync, cpSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { default as assert } from "node:assert/strict";
import { run } from "../../../server/plan-tools/index.ts";

const rowsSchema = z.array(z.looseObject({
  dependsOn: z.array(z.object({ text: z.string(), resolved: z.boolean() })),
  fields: z.record(z.string(), z.array(z.string())),
  gates: z.string().nullable(), merge: z.string().nullable(), prs: z.array(z.number()),
  ref: z.string(), state: z.string(), ready: z.boolean().optional(), reasons: z.array(z.string()).optional(),
}));

function rowsFrom(text: string) {
  const data: unknown = JSON.parse(text);
  return rowsSchema.parse(data);
}

function commitPlans(dir: string) {
  const date = "2026-12-14T00:00:00Z";
  for (const args of [["init", "-b", "main"], ["add", "docs"], ["commit", "-m", "Add plans"]]) {
    const result = spawnSync("git", [
      "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
      "-c", "commit.gpgSign=false", "-c", "core.hooksPath=.git/no-hooks", ...args,
    ], { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
    assert.equal(result.status, 0, result.stderr);
  }
  return dir;
}

void describe("plan format", () => {
  const root = resolve(import.meta.dirname, '../../../..');
  const bin = join(root, "app", "cli", "entry.ts");
  const reference = readFileSync(join(root, "references", "plan-format.md"), "utf8").replace(/\r\n/g, "\n");
  const temps: string[] = [];

  after(() => {
    for (const dir of temps) rmSync(dir, { recursive: true, force: true });
  });

  /** The fenced blocks in the section under `heading` (a full heading line), up to the next heading of the same or a higher level. */
  function blocks(heading: string) {
    const lines = reference.split("\n");
    const start = lines.indexOf(heading);
    assert.notEqual(start, -1, `references/plan-format.md has no "${heading}" heading`);
    const level = present(/^#+/.exec(heading))[0].length;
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
  function fill(text: string, pick: string) {
    return text.replace(/<([^<>\n]+)>/g, (_, inner: string) => {
      if (inner === "plan") return "example-plan";
      const choices = inner.split(" | ");
      if (choices.length > 1) return present(choices[pick === "last" ? choices.length - 1 : 0]);
      return "Example text";
    });
  }

  /** A scratch repo root holding the given files, keyed by path under it. */
  function repo(files: Record<string, string>) {
    const dir = mkdtempSync(join(tmpdir(), "upshot-format-"));
    temps.push(dir);
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  }

  const upshot = (cwd: string, ...args: string[]) => {
    const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr };
  };

  const INDEX_HEAD = "# Planning index\n\n| Document | Read when |\n| --- | --- |\n";

  function templateRepo(pick: string, extra = {}) {
    const [plan, row] = blocks("## Template");
    assert.ok(plan !== undefined && row !== undefined, "the Template section needs a plan block and an index row block");
    const filled = fill(plan, pick);
    assert.doesNotMatch(filled, /<[^<>\n]+>/, "a placeholder is left after filling");
    return { "docs/plans.md": INDEX_HEAD + fill(row, pick), "docs/plans/example-plan.md": filled, ...extra };
  }

  void describe("references/plan-format.md", () => {
    for (const pick of ["first", "last"]) {
      it(`has a template that passes check when filled in with the ${pick} choice`, () => {
        const result = upshot(repo(templateRepo(pick)), "plans", "check");
        assert.equal(result.code, 0, result.stderr);
        assert.equal(result.stdout, "Plan check passed: 1 plan, 1 slice.\n");
      });
    }

    it("has a template with only the built-in slice fields", () => {
      const [plan] = blocks("## Template");
      const names = Array.from(present(plan).matchAll(/^- \*\*([^*:]+):\*\*/gm), (match) => match[1]);
      assert.deepEqual(names, ["Status", "Merge", "Depends on", "Gates", "Risk", "Touches"]);
    });

    it("has a Slice fields example whose declared field passes check", () => {
      const [section] = blocks("## Slice fields");
      const [field] = blocks("### Declared fields");
      assert.match(present(section), /^## Slice fields\n/);
      const files = templateRepo("first");
      files["docs/plans.md"] += `\n${String(section)}`;
      files["docs/plans/example-plan.md"] = files["docs/plans/example-plan.md"].replace(/^(- \*\*Gates:\*\*.*)$/m, `$1\n${present(field).trim()}`);
      const dir = repo(files);
      const result = upshot(dir, "plans", "check");
      assert.equal(result.code, 0, result.stderr);
      const [slice] = rowsFrom(upshot(dir, "plans", "status", "--json").stdout);
      assert.deepEqual(present(slice).fields, { Tier: ["T1", "T2"] });
    });

    it("has a declared-field example that fails check until the index declares the field, and on an item outside its pattern", () => {
      const [section] = blocks("## Slice fields");
      const [field] = blocks("### Declared fields");
      const withField = (line: string) => (text: string) => text.replace(/^(- \*\*Gates:\*\*.*)$/m, `$1\n${line}`);
      const undeclared = templateRepo("first");
      undeclared["docs/plans/example-plan.md"] = withField(present(field).trim())(undeclared["docs/plans/example-plan.md"]);
      const missing = upshot(repo(undeclared), "plans", "check");
      assert.equal(missing.code, 1);
      assert.match(missing.stderr, /Tier is not a field/);
      const outside = templateRepo("first");
      outside["docs/plans.md"] += `\n${String(section)}`;
      outside["docs/plans/example-plan.md"] = withField("- **Tier:** T1, high")(outside["docs/plans/example-plan.md"]);
      const bad = upshot(repo(outside), "plans", "check");
      assert.equal(bad.code, 1);
      assert.match(bad.stderr, /Tier items must match .*high/);
    });

    it("has an example plan that passes check with its index, in the states it describes", () => {
      const [index] = blocks("## The planning index");
      const [plan] = blocks("## Example");
      const dir = commitPlans(repo({ "docs/plans.md": present(index), "docs/plans/search.md": present(plan) }));
      const result = upshot(dir, "plans", "check");
      assert.equal(result.code, 0, result.stderr);
      const slices = rowsFrom(upshot(dir, "plans", "status", "--json").stdout);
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
      const [waiting] = rowsFrom(upshot(dir, "plans", "ready", "--all", "--json").stdout);
      assert.equal(present(waiting).ref, "search/2a");
      assert.deepEqual(present(waiting).reasons, ["gates: the shortcut key is chosen", "waits on: Slice 2", "waits on: accounts/4"]);
    });
  });
});

void describe("plans cli", () => {
  const root = resolve(import.meta.dirname, '../../../..');
  const bin = join(root, "app", "cli", "entry.ts");
  const temps: string[] = [];

  /** A scratch repo root holding the given files, keyed by path under it. */
  function repo(files: Record<string, string>) {
    const dir = mkdtempSync(join(tmpdir(), "upshot-plans-"));
    temps.push(dir);
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  }

  const upshot = (cwd: string, ...args: string[]) => {
    const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr };
  };

  const INDEX = "# Plans\n\n| Document | Read when |\n| --- | --- |\n| [One](plans/one.md) | Always |\n";
  const PLAN = (slices: string) => `# One\n\n**Status:** active\n\n${slices}`;
  const good = PLAN("## Slice 1: First\n\n- **Status:** merged in #1\n\n## Slice 2: Second\n\n- **Status:** authorized on Dec 13, 2026\n- **Merge:** on green\n- **Depends on:** Slice 1\n");

  after(() => {
    for (const dir of temps) rmSync(dir, { recursive: true, force: true });
  });

  // Frozen inputs and expected CLI behavior verified against the v2.0.0 tag.
  void describe("Upshot v2.0.0 plan compatibility", () => {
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

    function query(dir: string, ...args: string[]) {
      const result = upshot(dir, "plans", ...args, "--json");
      assert.equal(result.code, 0, result.stderr);
      return rowsFrom(result.stdout);
    }

    it("checks and queries frozen plans without rewriting their Markdown or mockup", () => {
      const dir = commitPlans(repo(files));
      assert.deepEqual(upshot(dir, "plans", "check"), {
        code: 0, stdout: "Plan check passed: 2 plans, 3 slices.\n", stderr: "",
      });
      const status = query(dir, "status");
      assert.deepEqual(status.map(({ ref, state }) => [ref, state]), [
        ["catalog/1", "merged"], ["one/1", "authorized"], ["one/2", "authorized"],
      ]);
      assert.deepEqual(present(status[0]).prs, [17]);
      assert.deepEqual(present(status[1]).dependsOn, [{ text: dependency, resolved: true }]);
      assert.deepEqual(present(status[1]).fields, { Tier: ["T1", "T2"] });
      assert.equal(present(status[1]).merge, "on green");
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
      const dir = commitPlans(repo({ ...files, [path]: files[path].replace("merged in #17", "in progress") }));
      const [browse] = query(dir, "ready", "--all");
      assert.equal(present(browse).ref, "one/1");
      assert.equal(present(browse).ready, false);
      assert.deepEqual(present(browse).dependsOn, [{ text: dependency, resolved: false }]);
      assert.deepEqual(present(browse).reasons, [`waits on: ${dependency}`]);
    });
  });

  void describe("upshot plans check", () => {
    it("passes on this repository's plans", () => {
      const result = upshot(root, "plans", "check");
      assert.equal(result.code, 0, result.stderr);
      assert.match(result.stdout, /^Plan check passed: \d+ plans?, \d+ slices?\.\n(?:warning: .*\n)*$/);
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

  void describe("upshot plans status and ready", () => {
    const dir = () => commitPlans(repo({ "docs/plans.md": INDEX, "docs/plans/one.md": good }));

    it("prints status lines", () => {
      const result = upshot(dir(), "plans", "status");
      assert.equal(result.code, 0, result.stderr);
      assert.equal(result.stdout, "one/1  merged in #1\none/2  authorized on Dec 13, 2026  merge: on green\n");
    });

    it("prints ready slices, as JSON with fields, and with --all", () => {
      const cwd = dir();
      assert.equal(upshot(cwd, "plans", "ready").stdout, "one/2  authorized on Dec 13, 2026  merge: on green\n");
      const json = rowsFrom(upshot(cwd, "plans", "ready", "--json").stdout);
      assert.equal(json.length, 1);
      assert.equal(present(json[0]).ref, "one/2");
      assert.deepEqual(present(json[0]).fields, {});
      assert.equal(present(json[0]).ready, true);
      assert.equal(rowsFrom(upshot(cwd, "plans", "ready", "--all", "--json").stdout).length, 1);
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
      const plan = present(readdirSync(join(root, "docs", "plans")).find((name) => name.endsWith(".md"))).slice(0, -3);
      assert.equal(upshot(root, "plans", "status", plan).code, 0);
      assert.equal(upshot(root, "plans", "ready").code, 0);
    });
  });

  void describe("the Slice fields section of docs/plans.md", () => {
    const SECTION = "\n## Slice fields\n\n- **Parity:** `^[A-Z]{1,2}\\d+$`\n- **Tier**\n";
    const withParity = (value: string) => PLAN(`## Slice 1: First\n\n- **Status:** authorized on Dec 13, 2026\n- **Parity:** ${value}\n`);
    const files = (section = SECTION, plan = withParity("M12, H5 and AD1"), extra = {}) => ({ "docs/plans.md": INDEX + section, "docs/plans/one.md": plan, ...extra });

    it("makes a declared field pass the check and appear under fields in --json", () => {
      const cwd = commitPlans(repo(files()));
      const check = upshot(cwd, "plans", "check");
      assert.equal(check.code, 0, check.stderr);
      assert.equal(check.stdout, "Plan check passed: 1 plan, 1 slice.\n");
      const ready = rowsFrom(upshot(cwd, "plans", "ready", "--json").stdout);
      assert.deepEqual(present(ready[0]).fields, { Parity: ["M12", "H5", "AD1"] });
      const status = rowsFrom(upshot(cwd, "plans", "status", "one/1", "--json").stdout);
      assert.deepEqual(present(status[0]).fields, { Parity: ["M12", "H5", "AD1"] });
    });

    it("accepts a declared field without a pattern, whatever its items are", () => {
      const plan = PLAN("## Slice 1: First\n\n- **Status:** proposed\n- **Tier:** one, two and three\n");
      const cwd = repo(files(SECTION, plan));
      assert.equal(upshot(cwd, "plans", "check").code, 0);
      assert.deepEqual(rowsFrom(upshot(cwd, "plans", "status", "--json").stdout)[0]?.fields, { Tier: ["one", "two", "three"] });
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
      const bad: [string, RegExp][] = [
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
        assert.match(check.stderr, present(message));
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
      const rows = rowsFrom(upshot(root, "plans", "status", "--json").stdout);
      assert.ok(rows.length > 0);
      assert.ok(rows.every((row) => Object.keys(row.fields).length === 0));
    });
  });

  void describe("upshot", () => {
    it("prints usage and exits 2 without a known command", () => {
      for (const args of [[], ["bogus"], ["plans"], ["plans", "bogus"]]) {
        const result = upshot(root, ...args);
        assert.equal(result.code, 2, args.join(" "));
        assert.match(result.stderr, /Usage:/);
        assert.match(result.stderr, /upshot plans check/);
      }
    });
  });
});

void describe("sample repo", () => {
  const root = resolve(import.meta.dirname, '../../../..');
  const bin = join(root, "app", "cli", "entry.ts");
  const fixture = join(root, "tests", "fixtures", "sample-repo");
  const expectedDir = join(root, "tests", "fixtures", "sample-repo-expected");
  const update = process.env["UPSHOT_UPDATE_EXPECTED"] === "1";
  const temps: string[] = [];

  after(() => {
    for (const dir of temps) rmSync(dir, { recursive: true, force: true });
  });

  const upshot = (cwd: string, ...args: string[]) => {
    const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr };
  };

  /** A copy of the fixture in a scratch directory, with each edit applied to a file, keyed by its path under the fixture. */
  function copyFixture(edits: Record<string, (text: string) => string> = {}) {
    const dir = mkdtempSync(join(tmpdir(), "upshot-sample-"));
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
  const CASES: [string, string[]][] = [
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

  void describe("the sample repository", () => {
    let checkout: string;
    before(() => { checkout = commitPlans(copyFixture()); });

    it("is plain files, with no Git metadata and no settings file", () => {
      assert.equal(existsSync(join(fixture, ".git")), false);
      assert.deepEqual(readdirSync(fixture).sort(), ["AGENTS.md", "docs", "package.json", "src", "test"]);
      assert.match(readFileSync(join(fixture, "AGENTS.md"), "utf8"), /The default branch is `main`\./);
      assert.match(readFileSync(join(fixture, "AGENTS.md"), "utf8"), /`node --test`/);
    });

    it("holds every state, both merge policies, and each kind of dependency", () => {
      const rows = rowsFrom(upshot(checkout, "plans", "status", "--json").stdout);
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
        const result = upshot(checkout, ...args);
        assert.equal(result.code, 0, result.stderr);
        assert.equal(result.stderr, "");
        const file = join(expectedDir, present(name));
        if (update) writeFileSync(file, result.stdout);
        assert.equal(result.stdout, readFileSync(file, "utf8"));
      });
    }
  });

  void describe("a copy of the sample repository", () => {
    it("passes unchanged", () => {
      const result = upshot(copyFixture(), "plans", "check");
      assert.equal(result.code, 0, result.stderr);
    });

    const PARITY_SLICE = (text: string) => text.replace("- **Status:** proposed\n- **Depends on:** Slice 3\n", "- **Status:** proposed\n- **Parity:** M1\n- **Depends on:** Slice 3\n");
    const DECLARED = (text: string) => `${text}\n## Slice fields\n\n- **Parity:** \`^[A-Z]{1,2}\\d+$\`\n`;

    it("passes check when a slice gains a Parity field that the index declares, and reports it under fields", () => {
      const dir = copyFixture({ "docs/plans/text-tidy.md": PARITY_SLICE, "docs/plans.md": DECLARED });
      const result = upshot(dir, "plans", "check");
      assert.equal(result.code, 0, result.stderr);
      assert.equal(result.stdout, readFileSync(join(expectedDir, "check.txt"), "utf8"));
      const [slice] = rowsFrom(upshot(dir, "plans", "status", "text-tidy/7", "--json").stdout);
      assert.deepEqual(present(slice).fields, { Parity: ["M1"] });
    });

    it("fails check on the same copy without the declaration", () => {
      const dir = copyFixture({ "docs/plans/text-tidy.md": PARITY_SLICE });
      const result = upshot(dir, "plans", "check");
      assert.equal(result.code, 1);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /^docs\/plans\/text-tidy\.md:\d+: Slice "7" has a malformed field list: Parity is not a field/m);
    });

    it("fails check on a mistake in the declaration, reported in the index", () => {
      const dir = copyFixture({ "docs/plans/text-tidy.md": PARITY_SLICE, "docs/plans.md": (text) => DECLARED(text).replace("d+$`", "d+$") });
      const result = upshot(dir, "plans", "check");
      assert.equal(result.code, 1);
      assert.match(result.stderr, /^docs\/plans\.md:\d+: The pattern of Parity must be one code span/m);
      assert.match(result.stderr, /^1 plan problem\(s\)\.$/m);
    });
  });
});
