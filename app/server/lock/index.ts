import { DatabaseSync } from "node:sqlite";
import { setTimeout as pause } from "node:timers/promises";

import type { PrivateFolder } from "../private-folder/index.ts";

const SQLITE_BUSY = 5;
const LOOK_AGAIN = 50;

/** One for the server, one for its launcher, and one for changes to what is installed. */
export type LockName = "server.lock" | "launcher.lock" | "startup.lock" | "registrations.lock" | "machines.lock" | "reviews.lock" | "slots.lock";

/**
 * Takes a lock that only one process of this person can hold, and returns what releases it. `null` means
 * that another process has it. The system itself holds the lock, through a transaction that SQLite keeps open,
 * and drops it when the process ends in any way. A crash therefore leaves no stale lock behind, and no
 * process number has to be trusted.
 */
export function takeLock(folder: PrivateFolder, name: LockName = "server.lock"): (() => void) | null {
  // Never replaced: a second file of this name would be a second lock.
  folder.ensure(name);
  const database = new DatabaseSync(folder.file(name));
  try {
    // SQLite opens a file that it cannot write for reading only, and then lets every process begin. The change proves
    // that this one can write. It stays in memory and is never committed. Opening the file a second time to find out
    // would drop a lock of this process on it, on systems other than Windows.
    database.exec("PRAGMA journal_mode = MEMORY; BEGIN EXCLUSIVE; PRAGMA user_version = 1");
  } catch (error) {
    database.close();
    if (error instanceof Error && "errcode" in error && error.errcode === SQLITE_BUSY) return null;
    throw error;
  }
  return () => { database.close(); };
}

/** Takes a lock, and waits while another process holds it. `null` means that the time was over first. */
export async function waitForLock(folder: PrivateFolder, name: LockName, limit: number): Promise<(() => void) | null> {
  const end = performance.now() + limit;
  for (;;) {
    const release = takeLock(folder, name);
    if (release !== null || performance.now() >= end) return release;
    await pause(LOOK_AGAIN);
  }
}
