import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { inSlashOrder, legalComments, licenseFile, PackageCollector, readPackage } from "../../build/licenses.ts";

const root = mkdtempSync(join(tmpdir(), "upshot-licenses-"));
after(() => { rmSync(root, { recursive: true }); });

function packageWith(name: string, manifest: Readonly<Record<string, string>>, license: string | null = "The terms.\r\n"): string {
  const folder = join(root, "node_modules", name);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), JSON.stringify({ name, version: "1.0.0", ...manifest }));
  if (license !== null) writeFileSync(join(folder, "LICENSE"), license);
  writeFileSync(join(folder, "index.js"), "/*! Copyright Someone */\nexport const a = 1;\n");
  return folder;
}

const reviewed = new Map([["listed", "MIT"], ["changed", "MIT"], ["silent", "MIT"], ["textless", "MIT"]]);

test("a reviewed package gives its license and the comments of its files", () => {
  const folder = packageWith("listed", { license: "MIT" });
  const found = readPackage(folder, [join(folder, "index.js")], reviewed);
  assert.equal(found.text, "The terms.");
  assert.deepEqual(found.comments, ["/*! Copyright Someone */"]);
  assert.match(licenseFile([found]), /listed 1\.0\.0 \(MIT\)\n\nThe terms\.\n\nComments moved[^]*Copyright Someone/);
});

const refused: readonly [string, Readonly<Record<string, string>>, string | null, RegExp][] = [
  ["unlisted", { license: "MIT" }, "The terms.", /unlisted \(MIT\) is not in build\/packages\.ts/],
  ["changed", { license: "GPL-3.0" }, "The terms.", /was reviewed under MIT, and is now GPL-3\.0/],
  ["silent", {}, "The terms.", /states no license/],
  ["textless", { license: "MIT" }, null, /has no license file/],
];
for (const [name, manifest, license, message] of refused) {
  test(`a package is refused: ${name}`, () => {
    const folder = packageWith(name, manifest, license);
    assert.throws(() => readPackage(folder, [], reviewed), message);
  });
}

test("the collector names every package that may not be bundled", () => {
  const collector = new PackageCollector();
  collector.add(join(packageWith("stranger", { license: "MIT" }), "index.js"));
  assert.throws(() => collector.packages(join(root, "node_modules")), /stranger \(MIT\) is not in build\/packages\.ts/);
});

test("files are in the same order on every system", () => {
  const slashes = ["p/lib2/b.js", "p/lib/a.js", "p/libZ/c.js", "p/lib.js"];
  const expected = ["p/lib.js", "p/lib/a.js", "p/lib2/b.js", "p/libZ/c.js"];
  assert.deepEqual(inSlashOrder(slashes), expected);
  const backslashes = slashes.map((name) => name.replaceAll("/", "\\"));
  assert.deepEqual(inSlashOrder(backslashes).map((name) => name.replaceAll("\\", "/")), expected);
});

test("an ordinary comment is not a license comment", () => {
  assert.deepEqual(legalComments("/* adds two numbers */ /** @license MIT */ a"), ["/** @license MIT */"]);
});
