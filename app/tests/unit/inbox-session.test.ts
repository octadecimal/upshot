import assert from "node:assert/strict";
import fs from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { forgetOldSessions, startSession } from "../../cli/inbox/session.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { DAY, inboxFolder, openInboxIn } from "./inbox-fixture.ts";

/** A home folder in a path with letters that no Windows code page has all of. */
function openSessions() {
  const home = join(inboxFolder(), "Zoë 日本");
  fs.mkdirSync(home);
  const folder = openPrivateFolder(home, { create: true });
  return { ...openInboxIn(folder.path), folder };
}

test("the key of an old session goes, also in a path with letters outside the code page", () => {
  const { folder, inbox, clock } = openSessions();
  const { file } = startSession(inbox, folder, "claude");
  assert.ok(fs.existsSync(file));
  clock.now += 400 * DAY;
  forgetOldSessions(inbox, folder);
  assert.ok(!fs.existsSync(file));
});

test("a key that another program holds is an error that the process survives", { skip: process.platform !== "win32" && "Only Windows keeps a file that is in use." }, () => {
  const { folder, inbox, clock } = openSessions();
  const { file } = startSession(inbox, folder, "claude");
  clock.now += 400 * DAY;
  // libuv's UV_FS_O_EXLOCK: nobody else may open or delete the file.
  const held = fs.openSync(file, fs.constants.O_RDONLY | 0x10000000);
  try {
    assert.throws(() => { forgetOldSessions(inbox, folder); }, { code: "EBUSY" });
  } finally {
    fs.closeSync(held);
  }
});
