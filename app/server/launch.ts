import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

import { changeState, copyFolder, isIntact, readState } from "./installed/index.ts";
import { keepRunning } from "./launcher/index.ts";
import { takeLock } from "./lock/index.ts";
import { codeOf, openLog } from "./log/index.ts";
import { openPrivateFolder } from "./private-folder/index.ts";
import { runServer } from "./programs/index.ts";

// The file that the login entry starts. It is built as one file, and stays in place while the copies change.
const home = homedir();
const folder = openPrivateFolder(home, { create: true });
const log = openLog(folder);
try {
  // It does not wait for a launcher that is at work. Otherwise it would start over what that one gave up.
  const release = takeLock(folder, "launcher.lock");
  if (release !== null) {
    await changeState(folder, (state) => (state.current === null ? state : { ...state, wanted: true, ended: null }));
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
