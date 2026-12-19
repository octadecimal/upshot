import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";

import { openPrivateFolder } from "../private-folder/index.ts";

const PREFIX = "upshot-demo-";
const MARK = "demo";

/** Makes a home folder for the demo, which a server started in it recognizes. It is away from the person's own data. */
export function createDemoHome(): string {
  const home = mkdtempSync(join(realpathSync.native(tmpdir()), PREFIX));
  openPrivateFolder(home, { create: true }).write(MARK, "");
  return home;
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

/** Deletes the demo's home folder, and no other. */
export function removeDemoHome(home: string): void {
  if (!isDemoHome(home)) return;
  // Windows keeps a folder that a process stands in.
  if (!relative(realpathSync.native(home), realpathSync.native(process.cwd())).startsWith("..")) process.chdir(dirname(home));
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
