import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { dirname, join } from "node:path";

// The small form of Zod, because this module is part of the launcher's one file.
import * as z from "zod/mini";

import { type PrivateFolder, replace } from "../private-folder/index.ts";

const VERSIONS = "versions";
const MANIFEST = "build.json";

/** A version and a build, which together name a copy. */
export interface Build {
  readonly version: string;
  readonly build: string;
}

const manifestSchema = z.object({
  version: z.string().check(z.regex(/^\d[0-9A-Za-z.+-]{0,60}$/)),
  build: z.string().check(z.regex(/^[0-9a-f]{12}$/)),
  files: z.record(z.string().check(z.regex(/^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/)), z.string()),
});

export function nameOf({ version, build }: Build): string {
  return `${version}-${build}`;
}

/** The version and the build in a copy's name. */
export function buildOf(name: string): Build {
  return { version: name.slice(0, -13), build: name.slice(-12) };
}

export function copyFolder(folder: PrivateFolder, name: string): string {
  return join(folder.path, VERSIONS, name);
}

function readManifest(folder: string): z.infer<typeof manifestSchema> {
  return manifestSchema.parse(JSON.parse(fs.readFileSync(join(folder, MANIFEST), "utf8")));
}

/** The version and build of a folder that holds built files. */
export function readBuild(folder: string): Build {
  const { version, build } = readManifest(folder);
  return { version, build };
}

/** Whether every file of a copy is there and is what its build record says. */
export function isIntact(folder: PrivateFolder, name: string): boolean {
  return isIntactIn(copyFolder(folder, name), name);
}

function isIntactIn(path: string, name: string): boolean {
  try {
    const manifest = readManifest(path);
    return nameOf(manifest) === name && Object.entries(manifest.files).every(([file, hash]) =>
      createHash("sha256").update(fs.readFileSync(join(path, file))).digest("hex") === hash);
  } catch {
    return false;
  }
}

/**
 * Copies built files into the private folder, and returns the copy's name. The copy gets its name only after
 * its hashes were checked, so one with that name is whole. A damaged one is replaced.
 */
export function installCopy(folder: PrivateFolder, source: string): string {
  const manifest = readManifest(source);
  const name = nameOf(manifest);
  const target = copyFolder(folder, name);
  if (isIntactIn(target, name)) return name;
  const pending = copyFolder(folder, `.${randomUUID()}`);
  try {
    for (const file of [...Object.keys(manifest.files), MANIFEST]) {
      fs.mkdirSync(dirname(join(pending, file)), { recursive: true, mode: 0o700 });
      fs.copyFileSync(join(source, file), join(pending, file), fs.constants.COPYFILE_EXCL);
    }
    if (!isIntactIn(pending, name)) throw new Error("This plugin's built files are damaged. Install Upshot again.");
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 5 });
    replace(pending, target);
  } finally {
    fs.rmSync(pending, { recursive: true, force: true, maxRetries: 5 });
  }
  return name;
}

/** Deletes every copy but these, with what an interrupted copy left behind. A file in use stays until next time. */
export function keepCopies(folder: PrivateFolder, names: readonly (string | null)[]): void {
  const versions = folder.file(VERSIONS);
  if (!fs.existsSync(versions)) return;
  for (const name of fs.readdirSync(versions)) {
    if (names.includes(name)) continue;
    try {
      fs.rmSync(join(versions, name), { recursive: true, force: true, maxRetries: 2 });
    } catch {
      // It takes space and does no harm.
    }
  }
  if (fs.readdirSync(versions).length === 0) fs.rmdirSync(versions);
}
