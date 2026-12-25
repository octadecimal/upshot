import { rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { check, directory, type Journal, type Receipt } from "./journal.ts";
import { describe, signedRows, writeSigned } from "./manifest.ts";
import { metadata, Scan } from "./paths.ts";

/** Each entry of a clean checkout without its outputs, with what identifies it and shows a later change. */
export type Tracked = ReadonlyMap<string, string>;

const row = z.tuple([z.string(), z.string()]);

/** Deleting entries changes the times of the folder that held them, so a folder counts by its identity alone. */
export function mark(path: string, scan: Scan, device: bigint) {
  const { kind, id, stamp } = describe(path, scan, device);
  return { kind, mark: kind === "directory" ? id : stamp };
}

export function saveTracked(receipt: Receipt, entries: Tracked) {
  writeSigned(receipt, entries);
}

/** Null means that no intact record says that Git began to remove this checkout. */
export function readTracked(receipt: Receipt): Tracked | null {
  if (!metadata(receipt.path)) return null;
  try {
    return new Map(Array.from(signedRows(receipt), item => row.parse(item)));
  } catch {
    return null;
  }
}

/**
 * Count what a stopped Git removal left. Anything that Git did not have to remove, or that changed since, is refused.
 * With `guard`, which runs before each removal and stops it by throwing, remove what is left as well.
 */
export function leftovers(data: Journal, tree: string, recorded: Tracked, guard?: () => void) {
  const scan = new Scan(Number.MAX_SAFE_INTEGER, 86_400_000);
  check(directory(tree, scan) === data.checkout, "Checkout changed.");
  const device = metadata(tree)?.dev;
  check(device !== undefined, "Missing checkout.");
  let count = 0;
  const verify = (path: string, name: string) => {
    const found = mark(path, scan, device);
    check(recorded.get(name) === found.mark, "Unexpected or changed entry: " + path);
    return found.kind === "directory";
  };
  const visit = (folder: string, prefix: string) => {
    for (const child of scan.children(folder)) {
      const path = join(folder, child);
      const name = prefix + child;
      const isFolder = verify(path, name);
      count++;
      if (isFolder) visit(path, name + "/");
      if (!guard) continue;
      guard();
      verify(path, name);
      if (isFolder) rmdirSync(path);
      else unlinkSync(path);
    }
  };
  visit(tree, "");
  return count;
}
