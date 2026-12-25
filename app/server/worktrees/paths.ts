import { closeSync, lstatSync, openSync, opendirSync, readSync } from "node:fs";
import { dirname, join, parse, relative, resolve, sep } from "node:path";

import { z } from "zod";

import { isLocalPath } from "../library/index.ts";

export const local = z.string().refine((path) => isLocalPath(path) && !path.includes("\0")
  && !path.includes("\ufffd") && (process.platform !== "win32" || /^[a-z]:[\\/]/i.test(path))).transform((path) => resolve(path));

export function key(path: string) {
  return process.platform === "win32" ? path.toLowerCase() : path;
}

export function same(a: string, b: string) {
  return relative(a, b) === "";
}

export function metadata(path: string) {
  return lstatSync(path, { bigint: true, throwIfNoEntry: false });
}

/** Only administrative metadata is read. Refuse oversized, redirected or partial records. */
function readText(path: string, limit: number) {
  const fd = openSync(path, "r");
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
  const text = readText(path, 65536);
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
    for (const line of readText("/proc/self/mountinfo", 2 ** 20).trimEnd().split("\n")) {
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

  *children(path: string) {
    this.timeLeft();
    if (this.remaining < 0) throw new LimitReached("Entry limit reached.");
    const dir = opendirSync(path);
    try {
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
    return stat;
  }

  crossing(path: string, device: bigint) {
    if (this.mounts.has(path)) return true;
    const stat = metadata(path);
    return stat?.dev !== device || stat.isSymbolicLink();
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
    return true;
  }
}

export function protectedRoot(path: string, home: string) {
  for (let current = home; ; current = dirname(current)) {
    if (same(path, current)) return true;
    if (current === dirname(current)) return false;
  }
}
