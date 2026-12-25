import { closeSync, constants, fstatSync, lstatSync, openSync, opendirSync, readSync, realpathSync } from "node:fs";
import { dirname, join, parse, relative, resolve, sep } from "node:path";

import { z } from "zod";

import { isLocalPath } from "../library/index.ts";

export const local = z.string().refine((path) => isLocalPath(path) && !path.includes("\0")
  && !path.includes("\ufffd") && (process.platform !== "win32" || /^[a-z]:[\\/]/i.test(path))).transform((path) => resolve(path));

export function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(reason);
}

export function key(path: string) {
  return process.platform === "win32" ? path.toLowerCase() : path;
}

export function same(a: string, b: string) {
  return relative(a, b) === "";
}

export function metadata(path: string) {
  return lstatSync(path, { bigint: true, throwIfNoEntry: false });
}

export function identify(stat: { dev: bigint; ino: bigint; birthtimeNs: bigint }) {
  return [stat.dev, stat.ino, stat.birthtimeNs].join("/");
}

/**
 * Whether nothing leads elsewhere on the way to a path that was built from a canonical one. Windows shows a junction to
 * a volume or device name as the folder behind it, and only this tells.
 */
export function canonical(path: string) {
  return realpathSync.native(path) === path;
}

/** The form of the short name that Windows can give a long one, such as LONGUS~1. */
const shortName = /^(?=[^.]{1,8}(?:\.|$))[^.]*~\d+(?:\.[^.]{1,3})?$/;

/**
 * The same for a path that a person or Git gave, to read there. Letter case does not count, and a substituted drive is
 * no junction. A part with a short name may resolve to another name in the same folder.
 */
function redirected(path: string) {
  if (process.platform !== "win32") return false;
  const { root } = parse(path);
  const parts = relative(root, path);
  let place = realpathSync.native(root);
  if (same(realpathSync.native(path), join(place, parts))) return false;
  let current = root;
  for (const part of parts.split(sep)) {
    current = join(current, part);
    const found = realpathSync.native(current);
    if (!same(found, join(place, part)) && !(shortName.test(part) && same(dirname(found), place))) return true;
    place = found;
  }
  return false;
}

/** A path can lead to another folder than before. Without `openat`, look just before each step that relies on it. */
function sameFolder(path: string, identity: string) {
  const stat = metadata(path);
  check(stat?.isDirectory() && identify(stat) === identity, "Folder replaced: " + path);
}

/** A folder that was moved away and linked keeps its identity, so its place counts as well. */
export function inPlace(path: string, identity: string) {
  check(canonical(path), "Folder replaced: " + path);
  sameFolder(path, identity);
}

/**
 * The check of a folder before a file in it is read. Resolving its path takes long on Windows. There the open handle of
 * the walk keeps every folder above it from being renamed. The folder itself can still be moved and linked, which the
 * check after its listing finds.
 */
export const readable = process.platform === "win32" ? sameFolder : inPlace;

/** Do not follow a link or wait for the other end of a pipe. Windows has neither flag, so there only the open file tells. */
const openFlags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
/** What opening a link or a socket gives. */
const special = z.object({ code: z.enum(["ELOOP", "ENXIO", "EOPNOTSUPP"]) });

export function replaced(path: string) {
  return "Replaced or changed before it could be read: " + path;
}

/** Open a file for reading only as the one that was inspected. The path can lead elsewhere by now. */
export function openInspected(path: string, inspected: { id: string; size: bigint }) {
  let file: number;
  try {
    file = openSync(path, openFlags);
  } catch (error) {
    throw special.safeParse(error).success ? new Error(replaced(path), { cause: error }) : error;
  }
  try {
    const opened = fstatSync(file, { bigint: true });
    check(opened.isFile() && identify(opened) === inspected.id && opened.size === inspected.size, replaced(path));
    return file;
  } catch (error) {
    closeSync(file);
    throw error;
  }
}

/** Only administrative metadata is read. Refuse oversized or partial records. Closes the file. */
function readText(fd: number, limit: number) {
  try {
    const buffer = Buffer.alloc(limit + 1);
    let size = 0;
    while (size <= limit) {
      const count = readSync(fd, buffer, size, buffer.length - size, null);
      if (count === 0) return new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, size));
      size += count;
    }
    throw new Error("Oversized metadata.");
  } finally {
    closeSync(fd);
  }
}

export function administrativeFile(path: string) {
  const stat = metadata(path);
  if (!stat?.isFile() || stat.size > 65536n) throw new Error("Unsafe Git metadata.");
  const text = readText(openInspected(path, { id: identify(stat), size: stat.size }), 65536);
  if (BigInt(Buffer.byteLength(text)) !== stat.size) throw new Error("Incomplete Git metadata.");
  return text;
}

// Only recognized local filesystems may be crossed on the way to a scan root.
// After that root even a same-device bind mount is out of scope.
const LOCAL_FILESYSTEMS = new Set(["ext2", "ext3", "ext4", "xfs", "btrfs", "zfs", "tmpfs", "ramfs", "overlay", "f2fs", "vfat", "exfat", "ntfs3"]);

function mounts() {
  const paths = new Map<string, string>();
  if (process.platform === "linux") {
    const mountPath = z.string().startsWith("/");
    const filesystem = z.string().min(1);
    for (const line of readText(openSync("/proc/self/mountinfo", "r"), 2 ** 20).trimEnd().split("\n")) {
      const path = mountPath.parse(line.split(" ", 5)[4]);
      const kind = filesystem.parse(line.split(" - ")[1]?.split(" ")[0]);
      paths.set(path.replace(/\\([0-7]{3})/g, (_, code: string) => String.fromCharCode(parseInt(code, 8))), kind);
    }
  }
  return paths;
}

/** macOS exposes the local Data volume through firmlinks at these system paths. */
function dataVolume(path: string, device: bigint) {
  return process.platform === "darwin"
    && ["/Users", "/private", "/Applications", "/Library", "/opt", "/usr/local", "/System/Volumes/Data"].includes(path)
    && metadata("/System/Volumes/Data")?.dev === device;
}

/** One limit covers every search that shares a scan, so none can go on after it. */
export class LimitReached extends Error {}

export class Scan {
  private readonly mounts: ReadonlyMap<string, string>;
  private readonly end: number;
  private remaining: number;

  constructor(entries: number, milliseconds: number, volumes: ReadonlyMap<string, string> = mounts()) {
    this.mounts = volumes;
    this.end = performance.now() + milliseconds;
    this.remaining = entries;
  }

  timeLeft() {
    const left = Math.floor(this.end - performance.now());
    if (left <= 0) throw new LimitReached("Time limit reached.");
    return left;
  }

  /** With the identity of the folder, nothing is listed unless that folder is what was opened. */
  *children(path: string, identity?: string) {
    this.timeLeft();
    if (this.remaining < 0) throw new LimitReached("Entry limit reached.");
    const dir = opendirSync(path);
    try {
      if (identity !== undefined) inPlace(path, identity);
      for (;;) {
        this.timeLeft();
        const entry = dir.readSync();
        if (!entry) return;
        if (--this.remaining < 0) throw new LimitReached("Entry limit reached.");
        yield entry.name;
      }
    } finally {
      dir.closeSync();
    }
  }

  mounted(path: string) {
    return this.mounts.has(path);
  }

  gitFile(path: string) {
    if (this.mounted(path)) throw new Error("Mounted Git metadata.");
    const stat = metadata(path);
    if (stat && (stat.isSymbolicLink() || stat.dev !== metadata(dirname(path))?.dev)) throw new Error("Redirected Git metadata.");
    if (stat?.isDirectory() && redirected(path)) throw new Error("Redirected Git metadata.");
    return stat;
  }

  crossing(path: string, device: bigint) {
    if (this.mounts.has(path)) return true;
    const stat = metadata(path);
    return stat?.dev !== device || stat.isSymbolicLink() || (stat.isDirectory() && redirected(path));
  }

  /** Check every component before opening anything beneath it, including .git pointers. */
  directory(path: string, boundary = path) {
    const root = parse(path).root;
    let current = root;
    if (same(root, path)) throw new Error("Expected a local directory.");
    const rootKind = this.mounts.get(root);
    if (rootKind !== undefined && !LOCAL_FILESYSTEMS.has(rootKind)) throw new Error("Unsafe root filesystem.");
    let device = metadata(root)?.dev;
    if (device === undefined) return false;
    let inside = false;
    for (const part of relative(root, path).split(sep)) {
      this.timeLeft();
      current = join(current, part);
      const kind = this.mounts.get(current);
      if (kind !== undefined && (inside || !LOCAL_FILESYSTEMS.has(kind))) throw new Error("Mount boundary.");
      const stat = metadata(current);
      if (!stat) return false;
      if (stat.isSymbolicLink() || (stat.dev !== device && (inside || (kind === undefined && !dataVolume(current, stat.dev))))) {
        throw new Error("Linked directory or another file system: " + current);
      }
      if (!stat.isDirectory()) return false;
      device = stat.dev;
      if (same(current, boundary)) inside = true;
    }
    if (!inside) throw new Error("Directory outside the expected root.");
    if (redirected(path)) throw new Error("Linked directory: " + path);
    return true;
  }
}

export function protectedRoot(path: string, home: string) {
  for (let current = home; ; current = dirname(current)) {
    if (same(path, current)) return true;
    if (current === dirname(current)) return false;
  }
}
