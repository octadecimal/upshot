import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { join } from "node:path";

/** Everything that 4.0 adds sits in one subfolder, which 3.x never reads. */
const PARTS = [".upshot-dashboard", "app"];
const ONLY_THE_OWNER = 0o077;
const isWindows = process.platform === "win32";
const ATTEMPT_PAUSE = 5;
const MOST_ATTEMPTS = 200;
const pauseCell = new Int32Array(new SharedArrayBuffer(4));

export interface PrivateFolder {
  readonly path: string;
  /** The path of a file directly in the folder. */
  file(name: string): string;
  /** The text of a file, or null when it does not exist. */
  read(name: string): string | null;
  /** Replaces a file in one step, so that a reader never sees half of it. With `flush`, a power cut leaves the old text or the new. */
  write(name: string, text: string, options?: { flush: boolean }): void;
  /** Makes an empty file when there is none, and leaves one that exists alone, also when two processes do this at once. */
  ensure(name: string): void;
  /** An empty folder to start programs in, so that none of them picks up a file from where a command ran. */
  emptyFolder(): string;
}

/** Opens the app's private folder. Without `create`, a folder that does not exist gives null. */
export function openPrivateFolder(home: string, options: { create: true }): PrivateFolder;
export function openPrivateFolder(home: string, options: { create: boolean }): PrivateFolder | null;
export function openPrivateFolder(home: string, { create }: { create: boolean }): PrivateFolder | null {
  return openFolder(home, PARTS, create);
}

export function openReviewFolder(home: string, create: boolean): PrivateFolder | null {
  return openFolder(home, [".upshot-reviews"], create);
}

function openFolder(home: string, parts: string[], create: boolean): PrivateFolder | null {
  let path = fs.realpathSync.native(home);
  for (const part of parts) {
    path = join(path, part);
    if (!privateDirectory(path, create)) return null;
  }
  const file = (name: string) => join(path, name);
  return {
    path,
    file,
    read(name) {
      return patiently(() => (isPrivateFile(file(name)) ? fs.readFileSync(file(name), "utf8") : null));
    },
    write(name, text, { flush } = { flush: false }) {
      isPrivateFile(file(name));
      const pending = file(`${name}.${randomUUID()}.tmp`);
      try {
        fs.writeFileSync(pending, text, { mode: 0o600, flag: "wx", flush });
        replace(pending, file(name));
      } finally {
        removeFile(pending);
      }
    },
    ensure(name) {
      try {
        fs.writeFileSync(file(name), "", { mode: 0o600, flag: "wx" });
      } catch (error) {
        if (!isPrivateFile(file(name))) throw error;
      }
    },
    emptyFolder() {
      const folder = file("empty");
      privateDirectory(folder, true);
      return folder;
    },
  };
}

/** Only the private 3.x server record. A link at any level is refused. */
export function readLegacyServer(home: string): string | null {
  let folder = fs.realpathSync.native(home);
  for (const name of [".upshot-dashboard", "preview", "state"]) {
    folder = join(folder, name);
    if (!privateDirectory(folder, false)) return null;
  }
  const path = join(folder, "server-info");
  if (!isPrivateFile(path)) return null;
  if (fs.lstatSync(path).size > 64 * 1024) throw new Error("Oversized server record.");
  return fs.readFileSync(path, "utf8");
}

function privateDirectory(path: string, create: boolean): boolean {
  if (create) fs.mkdirSync(path, { mode: 0o700, recursive: true });
  const status = fs.lstatSync(path, { throwIfNoEntry: false });
  if (status === undefined) return false;
  if (!status.isDirectory() || openToOthers(status)) throw new Error(`${path} must be a folder that only you can use.`);
  return true;
}

function isPrivateFile(path: string): boolean {
  const status = fs.lstatSync(path, { throwIfNoEntry: false });
  if (status === undefined) return false;
  if (!status.isFile() || status.nlink !== 1 || openToOthers(status)) throw new Error(`${path} must be a file that only you can use.`);
  return true;
}

/** Windows keeps other users out of a profile folder by itself, and its mode bits say nothing about that. */
function openToOthers(status: fs.Stats): boolean {
  return !isWindows && ((status.mode & ONLY_THE_OWNER) !== 0 || status.uid !== process.getuid?.());
}

/** Gives a file or folder another name in one step. */
export function replace(from: string, to: string): void {
  patiently(() => { fs.renameSync(from, to); });
}

/**
 * Deletes a file, when it is there. `rmSync` would end the whole process on Windows when it fails on a path
 * with letters that the system's code page lacks.
 */
export function removeFile(path: string): void {
  patiently(() => {
    try {
      fs.unlinkSync(path);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
    }
  });
}

/**
 * Does one thing with a file, and tries again for a second at most while Windows refuses it. That happens while
 * another process reads or replaces the same file, or a virus scanner holds a new one open.
 */
function patiently<Result>(action: () => Result): Result {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return action();
    } catch (error) {
      const passes = isWindows && error instanceof Error && "code" in error && (error.code === "EPERM" || error.code === "EBUSY" || error.code === "EACCES");
      if (!passes || attempt === MOST_ATTEMPTS) throw error;
      Atomics.wait(pauseCell, 0, 0, ATTEMPT_PAUSE);
    }
  }
}
