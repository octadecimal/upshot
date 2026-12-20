import { closeSync, lstatSync, openSync, opendirSync, readSync } from "node:fs";
import { dirname, join, parse, relative, resolve, sep } from "node:path";

import { z } from "zod";

import { isLocalPath } from "../library/index.ts";

export const local = z.string().refine((path) => isLocalPath(path) && !path.includes("\0")
  && !path.includes("\ufffd") && (process.platform !== "win32" || /^[a-z]:[\\/]/i.test(path))).transform((path) => resolve(path));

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

/** Device numbers alone do not identify Linux bind mounts. */
function mounts() {
  const paths = new Set<string>();
  if (process.platform === "linux") {
    for (const line of readText("/proc/self/mountinfo", 2 ** 20).split("\n")) {
      const path = line.split(" ", 5)[4];
      if (path) paths.add(path.replace(/\\([0-7]{3})/g, (_, code: string) => String.fromCharCode(parseInt(code, 8))));
    }
  }
  return paths;
}

export class Scan {
  private readonly mounts = mounts();
  private readonly end: number;
  private remaining: number;

  constructor(entries: number, milliseconds: number) {
    this.end = performance.now() + milliseconds;
    this.remaining = entries;
  }

  timeLeft() {
    const left = Math.floor(this.end - performance.now());
    if (left <= 0) throw new Error("Time limit reached.");
    return left;
  }

  *children(path: string) {
    this.timeLeft();
    if (this.remaining < 0) throw new Error("Entry limit reached.");
    const dir = opendirSync(path);
    try {
      for (;;) {
        this.timeLeft();
        const entry = dir.readSync();
        if (!entry) return;
        if (--this.remaining < 0) throw new Error("Entry limit reached.");
        yield entry.name;
      }
    } finally {
      dir.closeSync();
    }
  }

  mounted(path: string) {
    return this.mounts.has(path);
  }

  crossing(path: string, device: bigint) {
    if (this.mounts.has(path)) return true;
    const stat = metadata(path);
    return stat?.dev !== device || stat.isSymbolicLink();
  }

  /** Check every component before opening anything beneath it, including .git pointers. */
  directory(path: string) {
    const root = parse(path).root;
    let current = root;
    const device = metadata(root)?.dev;
    if (device === undefined || same(root, path)) throw new Error("Expected a local directory.");
    for (const part of relative(root, path).split(sep)) {
      this.timeLeft();
      current = join(current, part);
      if (this.mounts.has(current)) throw new Error("Mount boundary.");
      const stat = metadata(current);
      if (!stat) return false;
      if (!stat.isDirectory() || stat.dev !== device || stat.isSymbolicLink()) throw new Error("Unsafe directory.");
    }
    return true;
  }
}

export function protectedRoot(path: string, home: string) {
  for (let current = home; ; current = dirname(current)) {
    if (same(path, current)) return true;
    if (current === dirname(current)) return false;
  }
}
