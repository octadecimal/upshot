import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { CONFIG_FILE, loadConfig, parseConfig } from "../tools/plans/config.mjs";

const temps = [];
/** A scratch repo root, with waypoint.json holding `text` when given. */
function repo(text) {
  const dir = mkdtempSync(join(tmpdir(), "waypoint-config-"));
  temps.push(dir);
  if (text !== undefined) writeFileSync(join(dir, CONFIG_FILE), text);
  return dir;
}
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** The error from parsing `value` as the file's contents, or undefined when it is accepted. */
const errorOf = (value) => parseConfig(typeof value === "string" ? value : JSON.stringify(value)).error;

describe("defaults", () => {
  it("applies to a repo with no waypoint.json", () => {
    assert.deepEqual(loadConfig(repo()), { config: { branchPrefix: "", sliceFields: {} }, options: { fields: {} } });
  });

  it("applies to an empty object", () => {
    assert.deepEqual(parseConfig("{}"), { config: { branchPrefix: "", sliceFields: {} }, options: { fields: {} } });
  });

  it("ignores a leading byte order mark", () => {
    assert.equal(parseConfig('\uFEFF{ "branchPrefix": "x/" }').config.branchPrefix, "x/");
  });
});

describe("branchPrefix", () => {
  it("is read as given, including the empty string", () => {
    assert.equal(parseConfig('{ "branchPrefix": "work/" }').config.branchPrefix, "work/");
    assert.equal(parseConfig('{ "branchPrefix": "" }').config.branchPrefix, "");
  });

  it("does not reach the checker options", () => {
    assert.deepEqual(parseConfig('{ "branchPrefix": "work/" }').options, { fields: {} });
  });

  it("rejects a value that is not a string and names the key", () => {
    for (const value of [1, true, null, ["a/"], { a: 1 }]) {
      assert.match(errorOf({ branchPrefix: value }), /^waypoint\.json: branchPrefix must be a string/, JSON.stringify(value));
    }
  });
});

describe("sliceFields", () => {
  it("turns each field into a checker option with a compiled pattern", () => {
    const { options, config } = parseConfig('{ "sliceFields": { "Parity": { "pattern": "^[A-Z]{1,2}\\\\d+$" }, "Area": {} } }');
    assert.deepEqual(Object.keys(options.fields), ["Parity", "Area"]);
    assert.ok(options.fields.Parity.pattern instanceof RegExp);
    assert.ok(options.fields.Parity.pattern.test("M12"));
    assert.ok(!options.fields.Parity.pattern.test("twelve"));
    assert.equal(options.fields.Area.pattern, undefined);
    assert.deepEqual(config.sliceFields, { Parity: { pattern: "^[A-Z]{1,2}\\d+$" }, Area: {} });
  });

  it("rejects a value that is not an object and names the key", () => {
    for (const value of ["Parity", 1, null, ["Parity"]]) {
      assert.match(errorOf({ sliceFields: value }), /^waypoint\.json: sliceFields must be an object/, JSON.stringify(value));
    }
  });

  it("rejects a field that is not an object and names the field", () => {
    for (const value of ["^x$", null, ["^x$"], 1]) {
      assert.match(errorOf({ sliceFields: { Parity: value } }), /^waypoint\.json: sliceFields\.Parity must be an object/, JSON.stringify(value));
    }
  });

  it("rejects an unknown key inside a field and names it", () => {
    assert.match(errorOf({ sliceFields: { Parity: { pattern: "^x$", regex: "x" } } }), /^waypoint\.json: sliceFields\.Parity\.regex is not a key/);
  });

  it("rejects a pattern that is not a string and names the key", () => {
    assert.match(errorOf({ sliceFields: { Parity: { pattern: 5 } } }), /^waypoint\.json: sliceFields\.Parity\.pattern must be a string/);
    assert.match(errorOf({ sliceFields: { Parity: { pattern: null } } }), /^waypoint\.json: sliceFields\.Parity\.pattern must be a string/);
  });

  it("rejects a pattern that is not a valid regular expression and names the key", () => {
    const message = errorOf({ sliceFields: { Parity: { pattern: "^[A-Z" } } });
    assert.match(message, /^waypoint\.json: sliceFields\.Parity\.pattern is not a valid regular expression: /);
    assert.ok(message.includes("^[A-Z"));
  });

  it("rejects the built-in field names", () => {
    for (const name of ["Status", "Merge", "Depends on", "Gates"]) {
      assert.match(errorOf({ sliceFields: { [name]: {} } }), new RegExp(`^waypoint\\.json: sliceFields\\.${name} is already a built-in field`), name);
    }
  });

  it("rejects a field name a field list cannot write", () => {
    for (const name of ["", " Parity", "Parity ", "A:B", "A*B"]) {
      assert.match(errorOf({ sliceFields: { [name]: {} } }), /is not a usable field name/, JSON.stringify(name));
    }
  });
});

describe("file errors", () => {
  it("rejects malformed JSON", () => {
    assert.match(errorOf("{ nope"), /^waypoint\.json: malformed JSON: /);
    assert.match(errorOf(""), /^waypoint\.json: malformed JSON: /);
  });

  it("rejects a file that is not an object", () => {
    for (const value of ["[]", "null", "1", '"x"']) assert.match(errorOf(value), /^waypoint\.json: the file must hold one JSON object/, value);
  });

  it("rejects an unknown key, names it, and lists the known keys", () => {
    const message = errorOf({ branchPrefix: "a/", prefix: "x", sliceFields: {} });
    assert.match(message, /^waypoint\.json: prefix is not a key\. /);
    assert.ok(message.includes("branchPrefix") && message.includes("sliceFields"));
  });

  it("reports an unreadable file", () => {
    const dir = repo();
    mkdirSync(join(dir, CONFIG_FILE));
    assert.match(loadConfig(dir).error, /^waypoint\.json: cannot read the file: /);
  });

  it("loads a file from disk", () => {
    const loaded = loadConfig(repo('{ "branchPrefix": "work/", "sliceFields": { "Parity": { "pattern": "^[A-Z]{1,2}\\\\d+$" } } }'));
    assert.equal(loaded.error, undefined);
    assert.equal(loaded.config.branchPrefix, "work/");
    assert.ok(loaded.options.fields.Parity.pattern.test("AD1"));
  });
});
