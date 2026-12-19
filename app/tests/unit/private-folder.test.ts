import assert from "node:assert/strict";
import fs from "node:fs";
import { mock, test } from "node:test";

import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { temporaryFolder } from "./git-fixture.ts";

/** Lets a file function fail with a code this many times before it works. */
function refuse(name: "readFileSync" | "renameSync", code: string, times: number): void {
  const refusal = () => { throw Object.assign(new Error("Windows refused it."), { code }); };
  const mocked = mock.method(fs, name);
  for (let call = 0; call < times; call += 1) mocked.mock.mockImplementationOnce(refusal, call);
}

const onlyWindows = { skip: process.platform !== "win32" && "Only Windows refuses a file that another process uses." };

test("a file that another process uses for a moment is still read and replaced", onlyWindows, () => {
  const folder = openPrivateFolder(temporaryFolder(), { create: true });
  for (const code of ["EPERM", "EBUSY", "EACCES"]) {
    refuse("renameSync", code, 20);
    folder.write("state.json", code);
    refuse("readFileSync", code, 20);
    assert.equal(folder.read("state.json"), code);
    mock.restoreAll();
  }
  assert.deepEqual(fs.readdirSync(folder.path), ["state.json"]);
});

test("a file that stays refused is an error, and what was there stays", onlyWindows, () => {
  const folder = openPrivateFolder(temporaryFolder(), { create: true });
  folder.write("state.json", "before");
  refuse("renameSync", "EPERM", 1000);
  assert.throws(() => { folder.write("state.json", "after"); }, { code: "EPERM" });
  mock.restoreAll();
  assert.equal(folder.read("state.json"), "before");
  assert.deepEqual(fs.readdirSync(folder.path), ["state.json"]);
});
