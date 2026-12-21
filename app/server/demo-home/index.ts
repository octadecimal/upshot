import { mkdtempSync, realpathSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";

import { receiverDemoOf, type ReceiverDemo } from "../../demo/index.ts";
import { openPrivateFolder, removeFile } from "../private-folder/index.ts";

const PREFIX = "upshot-demo-";
const MARK = "demo";

/** Makes a home folder for the demo, which a server started in it recognizes. It is away from the person's own data. */
export function createDemoHome(receiver?: ReceiverDemo): string {
  const home = mkdtempSync(join(realpathSync.native(tmpdir()), PREFIX));
  openPrivateFolder(home, { create: true }).write(MARK, receiver ?? "");
  return home;
}

export function readReceiverDemo(home: string): ReceiverDemo | undefined {
  if (!isDemoHome(home)) return undefined;
  return receiverDemoOf(openPrivateFolder(home, { create: false })?.read(MARK) ?? "");
}

/** Whether a home folder was made for the demo. Its place, its name and a mark inside must all say so, because it is deleted later. */
export function isDemoHome(home: string): boolean {
  if (!basename(home).startsWith(PREFIX)) return false;
  try {
    const real = realpathSync.native(home);
    return dirname(real) === realpathSync.native(tmpdir()) && (openPrivateFolder(real, { create: false })?.read(MARK) ?? null) !== null;
  } catch {
    return false;
  }
}

/** Deletes the database that an earlier server left in the demo's home. Each server fills a new one with the invented data. */
export function clearDemoHome(home: string): void {
  if (!isDemoHome(home)) return;
  const folder = openPrivateFolder(home, { create: true });
  for (const suffix of ["", "-wal", "-shm"]) removeFile(folder.file(`dashboard.sqlite${suffix}`));
}

/** Deletes the demo's home folder, and no other. Not with `rmSync`, for the reason that `removeFile` gives. */
export async function removeDemoHome(home: string): Promise<void> {
  if (!isDemoHome(home)) return;
  // Windows keeps a folder that a process stands in.
  if (!relative(realpathSync.native(home), realpathSync.native(process.cwd())).startsWith("..")) process.chdir(dirname(home));
  await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
