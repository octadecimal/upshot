import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { run } from "../../cli/index.ts";

const folder = mkdtempSync(join(tmpdir(), "upshot-command-"));
after(() => { rmSync(folder, { recursive: true }); });

function record(changes: Readonly<Record<string, unknown>> = {}): void {
  const info = { build: "0123456789ab", version: "4.0.0-preview.1", ready: false, source: "0".repeat(64), files: {} };
  writeFileSync(join(folder, "build.json"), JSON.stringify({ ...info, ...changes }));
}

test("dashboard next --version names the version, the build and that it is a preview", () => {
  record();
  assert.deepEqual(run(["dashboard", "next", "--version"], folder), {
    stdout: "Upshot dashboard 4.0.0-preview.1 (build 0123456789ab, a preview)",
    stderr: "",
    code: 0,
  });
});

test("a ready build is not called a preview", () => {
  record({ version: "4.0.0", ready: true });
  assert.equal(run(["dashboard", "next", "--version"], folder).stdout, "Upshot dashboard 4.0.0 (build 0123456789ab)");
});

for (const args of [["dashboard", "next"], ["dashboard", "next", "--version", "more"], ["inbox", "take"], ["quota"]]) {
  test(`a command that the build lacks says so: ${args.join(" ")}`, () => {
    record();
    const result = run(args, folder);
    assert.equal(result.code, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, new RegExp(`does not have \`upshot ${args.join(" ")}\``));
  });
}

test("a damaged build record is refused", () => {
  record({ build: "not a build" });
  assert.throws(() => run(["dashboard", "next", "--version"], folder));
});
