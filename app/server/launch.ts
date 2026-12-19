import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

import { changeState, copyFolder, isIntact, readState } from "./installed/index.ts";
import { keepRunning } from "./launcher/index.ts";
import { waitForLock } from "./lock/index.ts";
import { codeOf, openLog } from "./log/index.ts";
import { openPrivateFolder } from "./private-folder/index.ts";
import { runServer } from "./programs/index.ts";

/** A launcher that is ending gives way within this time. One that works on keeps its place. */
const GIVE_WAY = 10_000;

// The file that the login entry starts. It is built as one file, and stays in place while the copies change.
const home = homedir();
const folder = openPrivateFolder(home, { create: true });
const log = openLog(folder);
try {
  await changeState(folder, (state) => (state.current === null ? state : { ...state, wanted: true, ended: null }));
  const release = await waitForLock(folder, "launcher.lock", GIVE_WAY);
  if (release !== null) {
    await keepRunning({
      read: () => readState(folder),
      change: (change) => changeState(folder, change),
      isIntact: (copy) => isIntact(folder, copy),
      run: (copy) => runServer(join(copyFolder(folder, copy), "serve.mjs"), { folder: folder.emptyFolder(), home }),
      pause: (length) => pause(length),
      now: Date.now,
      log,
    });
    release();
  }
  process.exit(0);
} catch (error) {
  log("launcher-failed", { code: codeOf(error) });
  process.exit(1);
}
