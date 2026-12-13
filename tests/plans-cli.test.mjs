import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../tools/plans/cli.mjs";
import { loadConfig } from "../tools/plans/config.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bin = join(root, "bin", "waypoint.mjs");
const temps = [];

/** A scratch repo root holding the given files, keyed by path under it. */
function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "waypoint-plans-"));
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

const INDEX = "# Plans\n\n| Document | Read when |\n| --- | --- |\n| [One](plans/one.md) | Always |\n";
const PLAN = (slices) => `# One\n\n**Status:** active\n\n${slices}`;
const good = PLAN("## Slice 1: First\n\n- **Status:** merged in #1\n\n## Slice 2: Second\n\n- **Status:** authorized on Dec 13, 2026\n- **Merge:** on green\n- **Depends on:** Slice 1\n");

after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

describe("waypoint plans check", () => {
  it("passes on this repository's plans", () => {
    const result = waypoint(root, "plans", "check");
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /^Plan check passed: \d+ plans?, \d+ slices?\.\n$/);
  });

  it("exits 0 and counts plans and slices", () => {
    const result = waypoint(repo({ "docs/plans.md": INDEX, "docs/plans/one.md": good }), "plans", "check");
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, "Plan check passed: 1 plan, 2 slices.\n");
  });

  it("fails a malformed status line with a message that names the plan, the slice, and the format", () => {
    const bad = PLAN("## Slice 1: First\n\n- **Status:** done\n");
    const result = waypoint(repo({ "docs/plans.md": INDEX, "docs/plans/one.md": bad }), "plans", "check");
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^docs\/plans\/one\.md:7: Slice "1" has a malformed field list: /m);
    assert.ok(result.stderr.includes("Expected a field list directly under the heading: - **Status:** <proposed | authorized on Mon D, YYYY | in progress | merged in #N | not kept | superseded by"));
    assert.match(result.stderr, /1 plan problem\(s\)\./);
  });

  it("rejects a Parity field when no waypoint.json configures it", () => {
    const plan = PLAN("## Slice 1: First\n\n- **Status:** proposed\n- **Parity:** M1\n");
    const result = waypoint(repo({ "docs/plans.md": INDEX, "docs/plans/one.md": plan }), "plans", "check");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /^docs\/plans\/one\.md:7: .*Parity is not a field/m);
  });

  it("reports an index row without a plan file", () => {
    const result = waypoint(repo({ "docs/plans.md": `${INDEX}| [Two](plans/two.md) | Never |\n`, "docs/plans/one.md": good }), "plans", "check");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /^docs\/plans\.md:6: .*two\.md.*does not exist/m);
  });

  it("exits 2 when the plans folder or index is missing", () => {
    const result = waypoint(repo({ "README.md": "x" }), "plans", "check");
    assert.equal(result.code, 2);
    assert.match(result.stderr, /docs\/plans/);
  });

  it("exits 2 for an extra argument or option", () => {
    const dir = repo({ "docs/plans.md": INDEX, "docs/plans/one.md": good });
    for (const extra of [["extra"], ["--json"]]) {
      const result = waypoint(dir, "plans", "check", ...extra);
      assert.equal(result.code, 2, extra.join(" "));
      assert.match(result.stderr, /Usage:/);
    }
  });
});

describe("waypoint plans status and ready", () => {
  const dir = () => repo({ "docs/plans.md": INDEX, "docs/plans/one.md": good });

  it("prints status lines", () => {
    const result = waypoint(dir(), "plans", "status");
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, "one/1  merged in #1\none/2  authorized on Dec 13, 2026  merge: on green\n");
  });

  it("prints ready slices, as JSON with fields, and with --all", () => {
    const cwd = dir();
    assert.equal(waypoint(cwd, "plans", "ready").stdout, "one/2  authorized on Dec 13, 2026  merge: on green\n");
    const json = JSON.parse(waypoint(cwd, "plans", "ready", "--json").stdout);
    assert.equal(json.length, 1);
    assert.equal(json[0].ref, "one/2");
    assert.deepEqual(json[0].fields, {});
    assert.equal(json[0].ready, true);
    assert.equal(JSON.parse(waypoint(cwd, "plans", "ready", "--all", "--json").stdout).length, 1);
  });

  it("refuses to answer when the plans fail the check", () => {
    const cwd = repo({ "docs/plans.md": INDEX, "docs/plans/one.md": PLAN("## Slice 1: First\n\n- **Status:** done\n") });
    const result = waypoint(cwd, "plans", "status");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Run waypoint plans check first/);
  });

  it("exits 2 for an unknown plan", () => {
    const result = waypoint(dir(), "plans", "status", "nope");
    assert.equal(result.code, 2);
    assert.match(result.stderr, /Unknown plan: nope\./);
  });

  it("works on this repository's plans", () => {
    assert.equal(waypoint(root, "plans", "status", "waypoint-2").code, 0);
    assert.equal(waypoint(root, "plans", "ready").code, 0);
  });
});

describe("waypoint.json", () => {
  const PARITY = '{ "sliceFields": { "Parity": { "pattern": "^[A-Z]{1,2}\\\\d+$" } } }';
  const withParity = (value) => PLAN(`## Slice 1: First\n\n- **Status:** authorized on Dec 13, 2026\n- **Parity:** ${value}\n`);
  const files = (config, plan = withParity("M12, H5 and AD1")) => ({ "docs/plans.md": INDEX, "docs/plans/one.md": plan, ...(config === undefined ? {} : { "waypoint.json": config }) });

  it("is present in this repository, valid, and sets only the branch prefix", () => {
    const loaded = loadConfig(root);
    assert.equal(loaded.error, undefined);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(root, "waypoint.json"), "utf8"))), ["branchPrefix"]);
    assert.equal(typeof loaded.config.branchPrefix, "string");
    assert.notEqual(loaded.config.branchPrefix, "");
    assert.deepEqual(loaded.options, { fields: {} });
  });

  it("makes a configured field pass the check and appear under fields in --json", () => {
    const cwd = repo(files(PARITY));
    const check = waypoint(cwd, "plans", "check");
    assert.equal(check.code, 0, check.stderr);
    const ready = JSON.parse(waypoint(cwd, "plans", "ready", "--json").stdout);
    assert.deepEqual(ready[0].fields, { Parity: ["M12", "H5", "AD1"] });
    const status = JSON.parse(waypoint(cwd, "plans", "status", "one/1", "--json").stdout);
    assert.deepEqual(status[0].fields, { Parity: ["M12", "H5", "AD1"] });
  });

  it("fails the check on a configured field's bad item, naming the pattern", () => {
    const result = waypoint(repo(files(PARITY, withParity("M12, twelve"))), "plans", "check");
    assert.equal(result.code, 1);
    assert.match(result.stderr, /^docs\/plans\/one\.md:7: .*Parity items must match .*twelve/m);
  });

  it("rejects the field when waypoint.json does not configure it, and when the file is absent", () => {
    for (const config of [undefined, "{}", '{ "branchPrefix": "work/" }']) {
      const result = waypoint(repo(files(config)), "plans", "check");
      assert.equal(result.code, 1, String(config));
      assert.match(result.stderr, /Parity is not a field/);
    }
  });

  it("exits 2, naming the key, for a bad file, in every plans command", () => {
    const bad = [
      ["{ nope", /waypoint\.json: malformed JSON/],
      ['{ "branchprefix": "x" }', /waypoint\.json: branchprefix is not a key/],
      ['{ "branchPrefix": 3 }', /waypoint\.json: branchPrefix must be a string/],
      ['{ "sliceFields": { "Parity": { "pattern": "[" } } }', /waypoint\.json: sliceFields\.Parity\.pattern is not a valid regular expression/],
    ];
    for (const [config, message] of bad) {
      const cwd = repo(files(config));
      for (const args of [["check"], ["status"], ["ready"], ["ready", "--json"]]) {
        const result = waypoint(cwd, "plans", ...args);
        assert.equal(result.code, 2, `${config} ${args.join(" ")}`);
        assert.equal(result.stdout, "");
        assert.match(result.stderr, message);
      }
    }
  });

  it("lets a caller pass options to run() in place of the file", () => {
    const cwd = repo(files("{ nope"));
    assert.equal(run(["plans", "check"], cwd).code, 2);
    assert.equal(run(["plans", "check"], cwd, { fields: { Parity: { pattern: /^[A-Z]{1,2}\d+$/ } } }).code, 0);
  });

  it("reports a bad file before missing plans, and a usage error before a bad file", () => {
    const cwd = repo({ "waypoint.json": "{ nope" });
    assert.match(waypoint(cwd, "plans", "check").stderr, /waypoint\.json: malformed JSON/);
    assert.match(waypoint(cwd, "plans", "check", "extra").stderr, /Usage:/);
  });
});

describe("waypoint", () => {
  it("prints usage and exits 2 without a known command", () => {
    for (const args of [[], ["bogus"], ["plans"], ["plans", "bogus"]]) {
      const result = waypoint(root, ...args);
      assert.equal(result.code, 2, args.join(" "));
      assert.match(result.stderr, /Usage:/);
      assert.match(result.stderr, /waypoint plans check/);
    }
  });
});
