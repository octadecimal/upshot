import { createHash } from "node:crypto";
import { closeSync, openSync, readSync, rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { check, directory, type Journal, type Receipt } from "./journal.ts";
import { describe, signedRows, writeSigned } from "./manifest.ts";
import { metadata, Scan } from "./paths.ts";

/** What identifies an entry and shows most later changes, and Git's ID of a file's committed content. A folder has none. */
export interface TrackedEntry { mark: string; blob: string }
/** Each entry of a clean checkout without its outputs. */
export type Tracked = ReadonlyMap<string, TrackedEntry>;

const row = z.tuple([z.string(), z.string(), z.string()]);

/** Deleting entries changes the times of the folder that held them, so a folder counts by its identity alone. */
export function mark(path: string, scan: Scan, device: bigint) {
  const { kind, id, stamp, size, mode, links } = describe(path, scan, device);
  return { kind, size, links, mark: kind === "directory" ? id : stamp + ":" + String(mode) };
}

/** The list explains missing files only because Git began. `confirm` is the last check before it does. */
export function saveTracked(receipt: Receipt, entries: Tracked, confirm: () => void) {
  function *rows() {
    for (const [name, entry] of entries) yield [name, entry.mark, entry.blob];
  }
  writeSigned(receipt, rows(), confirm);
}

/** Null means that no intact record says that Git began to remove this checkout. */
export function readTracked(receipt: Receipt): Tracked | null {
  if (!metadata(receipt.path)) return null;
  try {
    return new Map(Array.from(signedRows(receipt), item => {
      const [name, mark, blob] = row.parse(item);
      return [name, { mark, blob }];
    }));
  } catch {
    return null;
  }
}

/** Starts Git's ID for a file of this size, in the object format of an ID of this length. */
export function blobHash(size: bigint, length: number) {
  return createHash(length === 64 ? "sha256" : "sha1").update("blob " + String(size) + "\0");
}

/** The bytes of a file. Each part is valid until the next one. */
function *parts(path: string) {
  const buffer = Buffer.alloc(1024 * 1024);
  const file = openSync(path, "r");
  try {
    for (let count = readSync(file, buffer); count; count = readSync(file, buffer)) yield buffer.subarray(0, count);
  } finally {
    closeSync(file);
  }
}

/** Whether a file holds the committed content, as it is or with each CRLF as LF. Other conversions do not count. */
function holds(path: string, size: bigint, blob: string) {
  const raw = blobHash(size, blob.length);
  let pairs = 0n;
  let last: number | undefined;
  for (const part of parts(path)) {
    raw.update(part);
    for (let at = part.indexOf("\n"); at >= 0; at = part.indexOf("\n", at + 1)) if ((at ? part[at - 1] : last) === 13) pairs++;
    last = part.at(-1);
  }
  if (raw.digest("hex") === blob) return true;
  if (!pairs) return false;
  const converted = blobHash(size - pairs, blob.length);
  let isHeld = false;
  for (const part of parts(path)) {
    // A return at the end of a part waits for the character after it.
    if (isHeld && part[0] !== 10) converted.update("\r");
    isHeld = part.at(-1) === 13;
    const text = part.subarray(0, isHeld ? -1 : undefined);
    let start = 0;
    for (let at = text.indexOf("\r\n"); at >= 0; at = text.indexOf("\r\n", start)) {
      converted.update(text.subarray(start, at));
      start = at + 1;
    }
    converted.update(text.subarray(start));
  }
  if (isHeld) converted.update("\r");
  return converted.digest("hex") === blob;
}

/**
 * Count what a stopped Git removal left. Anything that Git did not have to remove, or that changed since, is refused.
 * With `guard`, which runs before each removal and stops it by throwing, remove what is left as well. A write can
 * leave every time as it was, so each file is read just before that.
 */
export function leftovers(data: Journal, tree: string, recorded: Tracked, guard?: () => void) {
  const scan = new Scan(Number.MAX_SAFE_INTEGER, 86_400_000);
  check(directory(tree, scan) === data.checkout, "Checkout changed.");
  const device = metadata(tree)?.dev;
  check(device !== undefined, "Missing checkout.");
  let count = 0;
  const verify = (path: string, name: string) => {
    check(metadata(path), "An entry disappeared during the check: " + path + ". Repeat when no Git process works on this checkout.");
    const found = mark(path, scan, device);
    const entry = recorded.get(name);
    check(entry?.mark === found.mark && (found.kind === "directory" || found.links === 1n), "Unexpected or changed entry: " + path);
    return { isFolder: found.kind === "directory", size: found.size, blob: entry.blob };
  };
  const visit = (folder: string, prefix: string) => {
    for (const child of scan.children(folder)) {
      const path = join(folder, child);
      const name = prefix + child;
      const { isFolder, size, blob } = verify(path, name);
      count++;
      if (isFolder) visit(path, name + "/");
      if (!guard) continue;
      guard();
      check(isFolder || holds(path, size, blob), "Not the committed content, or converted by Git in a way that this command cannot check: " + path);
      verify(path, name);
      guard();
      if (isFolder) rmdirSync(path);
      else unlinkSync(path);
    }
  };
  visit(tree, "");
  return count;
}
