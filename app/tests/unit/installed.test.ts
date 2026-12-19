import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import {
  buildOf, changeState, compareVersions, copyFolder, type Force, installBuild, isIntact, judge, nameOf, readState, removeInstalled, type StartupState,
} from "../../server/installed/index.ts";
import { takeLock } from "../../server/lock/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { temporaryFolder } from "./git-fixture.ts";

const root = temporaryFolder();
const NO_FORCE: Force = { replace: false, retry: false };
const programs = { node: process.execPath, python: process.execPath };
let count = 0;

/** A plugin's built files, as small as they can be. */
function plugin(version: string, build: string): string {
  const folder = join(root, `plugin ${String(count += 1)}`);
  const files = { "serve.mjs": `// ${build}\n`, "launcher.mjs": `// launcher of ${build}\n`, "login.pyw": "# login\n", "client/index.html": "<!doctype html>" };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
  const hashes = Object.fromEntries(Object.entries(files).map(([name, text]) => [name, createHash("sha256").update(text).digest("hex")]));
  writeFileSync(join(folder, "build.json"), JSON.stringify({ version, build, ready: false, files: hashes }));
  return folder;
}
function newFolder() {
  const home = join(root, `home ${String(count += 1)}`);
  mkdirSync(home);
  return openPrivateFolder(home, { create: true });
}
const letter = (one: string) => one.repeat(12);
const fail = (build: string) => (state: StartupState): StartupState => ({ ...state, failed: [...state.failed, { at: 1, build, reason: "exit-1" }] });

test("versions are ordered as Semantic Versioning orders them", () => {
  const ordered = ["3.9.9", "4.0.0-preview.2", "4.0.0-preview.10", "4.0.0-preview.10.1", "4.0.0-rc.1", "4.0.0", "4.0.1", "4.10.0"];
  for (const [index, lower] of ordered.entries()) {
    assert.equal(compareVersions(lower, lower), 0);
    for (const higher of ordered.slice(index + 1)) {
      assert.ok(compareVersions(lower, higher) < 0, `${lower} < ${higher}`);
      assert.ok(compareVersions(higher, lower) > 0, `${higher} > ${lower}`);
    }
  }
});

test("only a higher version takes the place of another build, unless the person asks", () => {
  const state = readState(newFolder());
  const current = { version: "4.1.0", build: letter("a") };
  const cases = [
    [{ version: "4.1.0", build: letter("a") }, "same"], [{ version: "4.2.0", build: letter("b") }, "newer"],
    [{ version: "4.0.9", build: letter("b") }, "older"], [{ version: "4.1.0", build: letter("b") }, "different"],
  ] as const;
  for (const [build, verdict] of cases) assert.equal(judge(build, current, state, NO_FORCE), verdict);
  assert.equal(judge(cases[2][0], current, state, { replace: true, retry: false }), "newer");
  assert.equal(judge(cases[3][0], current, state, { replace: true, retry: false }), "newer");
});

test("a copy is whole before the pointer names it, and the two newest stay", async () => {
  const folder = newFolder();
  for (const [version, build] of [["4.0.0", "a"], ["4.1.0", "b"], ["4.2.0", "c"]] as const) {
    assert.equal(await installBuild(folder, plugin(version, letter(build)), NO_FORCE, programs), version === "4.0.0" ? "same" : "newer");
  }
  const { current, previous } = readState(folder);
  assert.deepEqual([current, previous], [`4.2.0-${letter("c")}`, `4.1.0-${letter("b")}`]);
  assert.deepEqual(readdirSync(join(folder.path, "versions")).sort(), [previous, current]);
  assert.equal(readFileSync(folder.file("launcher.mjs"), "utf8"), `// launcher of ${letter("c")}\n`);
});

test("a plugin whose files do not match their hashes changes nothing", async () => {
  const folder = newFolder();
  await installBuild(folder, plugin("4.0.0", letter("a")), NO_FORCE, programs);
  const before = readState(folder);
  const broken = plugin("4.1.0", letter("b"));
  writeFileSync(join(broken, "serve.mjs"), "// half of it");
  await assert.rejects(installBuild(folder, broken, NO_FORCE, programs), /damaged/);
  assert.deepEqual(readState(folder), before);
  assert.deepEqual(readdirSync(join(folder.path, "versions")), [before.current]);
});

test("a build record that names a file outside its folder is refused", async () => {
  const folder = newFolder();
  for (const name of ["../outside.mjs", "/outside.mjs", "client/../../outside.mjs", "C:\\outside.mjs"]) {
    const source = plugin("4.0.0", letter("a"));
    writeFileSync(join(source, "build.json"), JSON.stringify({ version: "4.0.0", build: letter("a"), files: { [name]: "0".repeat(64) } }));
    await assert.rejects(installBuild(folder, source, NO_FORCE, programs), name);
  }
  assert.equal(readState(folder).current, null);
});

test("a damaged copy is replaced by the same build", async () => {
  const folder = newFolder();
  const source = plugin("4.0.0", letter("a"));
  await installBuild(folder, source, NO_FORCE, programs);
  const name = readState(folder).current ?? "none";
  for (const damage of [
    () => { writeFileSync(join(copyFolder(folder, name), "serve.mjs"), ""); },
    () => { rmSync(join(copyFolder(folder, name), "client"), { recursive: true }); },
    () => { rmSync(copyFolder(folder, name), { recursive: true }); },
  ]) {
    damage();
    assert.equal(isIntact(folder, name), false);
    assert.equal(await installBuild(folder, source, NO_FORCE, programs), "same");
    assert.equal(isIntact(folder, name), true);
  }
});

test("two updates at once end with the higher version, whichever comes first", async () => {
  for (const order of [["4.1.0", "4.2.0"], ["4.2.0", "4.1.0"]] as const) {
    const folder = newFolder();
    await installBuild(folder, plugin("4.0.0", letter("a")), NO_FORCE, programs);
    await Promise.all(order.map((version) => installBuild(folder, plugin(version, letter(version === "4.1.0" ? "b" : "c")), NO_FORCE, programs)));
    const state = readState(folder);
    assert.equal(state.current, `4.2.0-${letter("c")}`);
    assert.ok(state.previous !== null && isIntact(folder, state.previous));
  }
});

test("a change waits for the one before it, and decides from what that one left", async () => {
  const folder = newFolder();
  await installBuild(folder, plugin("4.0.0", letter("a")), NO_FORCE, programs);
  const release = takeLock(folder, "startup.lock");
  if (release === null) throw new Error("The lock is taken.");
  const update = installBuild(folder, plugin("4.1.0", letter("b")), NO_FORCE, programs);
  folder.write("startup.json", JSON.stringify({ ...readState(folder), current: `4.2.0-${letter("c")}` }));
  release();
  assert.equal(await update, "older");
  assert.equal(readState(folder).current, `4.2.0-${letter("c")}`);
});

test("a build that kept crashing is not offered again, and a retry or another build is", async () => {
  const folder = newFolder();
  const [old, broken, next] = [plugin("4.0.0", letter("a")), plugin("4.1.0", letter("b")), plugin("4.1.0", letter("c"))];
  await installBuild(folder, old, NO_FORCE, programs);
  await changeState(folder, fail(letter("b")));
  assert.equal(await installBuild(folder, broken, NO_FORCE, programs), "failed");
  assert.equal(await installBuild(folder, broken, { replace: true, retry: false }, programs), "failed");
  assert.equal(readState(folder).current, `4.0.0-${letter("a")}`);
  assert.equal(await installBuild(folder, broken, { replace: false, retry: true }, programs), "newer");
  assert.deepEqual([readState(folder).current, readState(folder).failed], [`4.1.0-${letter("b")}`, []]);

  // Nothing is left to go back to, so any other build may start, also an older one.
  await changeState(folder, fail(letter("b")));
  await changeState(folder, (state) => ({ ...state, previous: null }));
  await installBuild(folder, next, NO_FORCE, programs);
  assert.deepEqual([readState(folder).current, readState(folder).previous], [`4.1.0-${letter("c")}`, null]);
});

test("removing leaves nothing, apart from the names of builds that kept crashing", async () => {
  const folder = newFolder();
  await installBuild(folder, plugin("4.0.0", letter("a")), NO_FORCE, programs);
  await removeInstalled(folder);
  assert.deepEqual(readdirSync(folder.path), ["startup.lock"]);
  await installBuild(folder, plugin("4.0.0", letter("a")), NO_FORCE, programs);
  await changeState(folder, fail(letter("a")));
  await removeInstalled(folder);
  assert.deepEqual(readState(folder).failed.map(({ build }) => build), [letter("a")]);
  assert.equal(existsSync(join(folder.path, "versions")), false);
});

test("a damaged state file says that nothing is installed, and a field of a later version is kept", async () => {
  const folder = newFolder();
  for (const text of ["", "{", "[]", JSON.stringify({ current: "../../elsewhere-aaaaaaaaaaaa" })]) {
    folder.write("startup.json", text);
    assert.equal(readState(folder).current, null);
  }
  await installBuild(folder, plugin("4.0.0", letter("a")), NO_FORCE, programs);
  folder.write("startup.json", JSON.stringify({ ...readState(folder), later: 1 }));
  await changeState(folder, (state) => ({ ...state, wanted: false }));
  assert.match(folder.read("startup.json") ?? "", /"later": 1/);
});

test("a copy's name gives its version and build back", () => {
  const build = { version: "4.0.0-preview.15", build: letter("a") };
  assert.deepEqual(buildOf(nameOf(build)), build);
});
