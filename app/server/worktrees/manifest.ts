import { createHash, randomUUID } from "node:crypto";
import {
  closeSync, constants, fstatSync, fsyncSync, openSync, readlinkSync, readSync, renameSync, rmdirSync, unlinkSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { check, digest as sha256, directory, identify, reliable, type Journal, type Receipt } from "./journal.ts";
import { metadata, Scan } from "./paths.ts";

const entry = z.tuple([z.string(), z.string(), z.string(), z.string()]);
const known = z.tuple([z.string(), sha256]);
const bufferSize = 1024 * 1024;
/** Do not follow a link or wait for the other end of a pipe. Windows has neither flag, so there only the open file tells. */
const openFlags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
/** What opening a link or a socket gives. */
const special = z.object({ code: z.enum(["ELOOP", "ENXIO"]) });

/** The complete lines of a private record file. */
function *lines(file: string) {
  const buffer = Buffer.alloc(bufferSize);
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const fd = openSync(file, "r");
  let tail = "";
  try {
    for (;;) {
      const count = readSync(fd, buffer);
      if (!count) break;
      const complete = (tail + decoder.decode(buffer.subarray(0, count), { stream: true })).split("\n");
      tail = complete.pop() ?? "";
      check(tail.length <= 65536, "Oversized record entry.");
      yield* complete;
    }
    check(!tail && !decoder.decode(), "Incomplete record.");
  } finally {
    closeSync(fd);
  }
}

/** The rows of a signed record. The last step fails unless its signature covers all of them, so trust none before. */
export function *signedRows({ path, sign }: Receipt) {
  const mac = sign();
  let last: string | undefined;
  for (const line of lines(path)) {
    if (last !== undefined) {
      mac.update(last + "\n");
      const row: unknown = JSON.parse(last);
      yield row;
    }
    last = line;
  }
  check(last === JSON.stringify(mac.digest("hex")), "Changed record.");
}

/** `confirm` runs when the record is complete, just before it counts. When it throws, no record is left. */
export function writeSigned({ path, sign }: Receipt, rows: Iterable<readonly unknown[]>, confirm?: () => void) {
  const mac = sign();
  const temporary = path + "." + randomUUID() + ".tmp";
  const out = openSync(temporary, "wx", 0o600);
  try {
    try {
      for (const row of rows) {
        const line = JSON.stringify(row) + "\n";
        mac.update(line);
        writeFileSync(out, line);
      }
      writeFileSync(out, JSON.stringify(mac.digest("hex")) + "\n");
      fsyncSync(out);
    } finally {
      closeSync(out);
    }
    confirm?.();
    renameSync(temporary, path);
  } catch (error) {
    unlinkSync(temporary);
    throw error;
  }
}

/** Treat manifest names as lookup keys only. Never open a path supplied by a manifest. */
function load(db: DatabaseSync, file: string, expected: string) {
  const hash = createHash("sha256");
  const insert = db.prepare("INSERT INTO approved VALUES (?, ?, ?, ?, 0)");
  for (const line of lines(file)) {
    hash.update(line + "\n");
    insert.run(...entry.parse(JSON.parse(line)));
  }
  check(hash.digest("hex") === expected, "Incomplete or changed seal.");
}

/**
 * Contents an earlier call of this run read. They spare the first pass a read and never decide a removal.
 * Without a valid signature none is used.
 */
function recall(db: DatabaseSync, receipt: Receipt) {
  if (!metadata(receipt.path)) return;
  try {
    const insert = db.prepare("INSERT INTO hashes VALUES (?, ?, 1, 1)");
    for (const row of signedRows(receipt)) insert.run(...known.parse(row));
  } catch {
    db.exec("DELETE FROM hashes");
  }
}

/** Different targets that are not UTF-8 can decode to the same text, so those count by their bytes. No target holds a null. */
function linkTarget(path: string) {
  const target = readlinkSync(path, "buffer");
  const text = target.toString();
  return text.includes("\ufffd") ? "\0" + target.toString("hex") : text;
}

/**
 * The bytes of a file that `describe` inspected. The path can lead elsewhere by now, so nothing is read before the open
 * file proves to be that one. Each part is valid until the next one.
 */
export function *contents(path: string, inspected: { id: string; size: bigint }, buffer = Buffer.alloc(bufferSize)) {
  const reason = "Replaced or changed before it could be read: " + path;
  let file: number;
  try {
    file = openSync(path, openFlags);
  } catch (error) {
    throw special.safeParse(error).success ? new Error(reason, { cause: error }) : error;
  }
  try {
    const opened = fstatSync(file, { bigint: true });
    check(opened.isFile() && identify(opened) === inspected.id && opened.size === inspected.size, reason);
    for (let count = readSync(file, buffer); count; count = readSync(file, buffer)) yield buffer.subarray(0, count);
  } finally {
    closeSync(file);
  }
}

export function describe(path: string, scan: Scan, device: bigint) {
  const stat = metadata(path);
  check(stat?.dev === device && !scan.mounted(path), "Entry on another file system: " + path);
  reliable(path, stat);
  const kind = stat.isDirectory() ? "directory" : stat.isFile() ? "file" : stat.isSymbolicLink() ? "link" : null;
  check(kind, "Unexpected file type: " + path);
  const id = identify(stat);
  const identity = [kind, id, stat.mode, stat.uid, stat.gid].join(":");
  const details = [stat.size, stat.mtimeNs, kind === "link" ? linkTarget(path) : ""].join(":");
  // An ordinary write moves the change time even when the modification time is put back. A mapped one may not.
  const stamp = [id, stat.ctimeNs, stat.size, stat.mtimeNs].join(":");
  return { kind, id, identity, details, stamp, changed: stat.ctimeNs, size: stat.size, mode: stat.mode, links: stat.nlink };
}

/** A temporary SQLite file holds the join and hard-link cache, independent of tree size. */
export function inspect(data: Journal, tree: string, file: string, capture: boolean, partial: boolean, receipt?: Receipt) {
  const db = new DatabaseSync("");
  const pending = file + "." + randomUUID() + ".tmp";
  const hash = createHash("sha256");
  const buffer = Buffer.alloc(bufferSize);
  let bytes = 0;
  let files = 0;
  let entries = 0;
  let progress = performance.now();
  const report = () => {
    if (performance.now() - progress < 2000) return;
    process.stderr.write("Worktrees: " + JSON.stringify({ entries, files, bytes }) + "\n");
    progress = performance.now();
  };
  let fd: number | undefined;
  try {
    db.exec("PRAGMA cache_size=-4096; BEGIN; CREATE TABLE approved(path TEXT PRIMARY KEY, identity, details, digest, seen); CREATE TABLE hashes(stamp TEXT PRIMARY KEY, digest, settled, recalled)");
    if (capture) fd = openSync(pending, "wx", 0o600);
    else {
      check(data.seal, "Missing seal.");
      load(db, file, data.seal);
      if (receipt) recall(db, receipt);
    }
    const lookup = db.prepare("SELECT digest FROM hashes WHERE stamp=?");
    const remember = db.prepare("INSERT INTO hashes VALUES (?, ?, ?, 0)");
    const match = db.prepare("UPDATE approved SET seen=seen+1 WHERE path=? AND identity=? AND (? OR details=?) AND seen=? AND (? OR digest=?)");
    const readNow = db.prepare("SELECT 1 FROM hashes WHERE stamp=? AND recalled=0");
    const approved = db.prepare("SELECT digest FROM approved WHERE path=?");
    type Entry = ReturnType<typeof describe>;
    function read(path: string, file: Entry) {
      const content = createHash("sha256");
      for (const part of contents(path, file, buffer)) {
        bytes += part.length;
        content.update(part);
        report();
      }
      return content.digest("hex");
    }
    function digest(path: string, file: Entry) {
      const { stamp, changed } = file;
      const prior = lookup.get(stamp);
      if (prior) return z.string().parse(prior["digest"]);
      // A second write within one tick of a coarse file clock would leave the change time as it was.
      const settled = changed > 0n && changed < BigInt(Date.now() - 2000) * 1_000_000n;
      const result = read(path, file);
      files++;
      remember.run(stamp, result, Number(settled));
      return result;
    }
    function walk(guard?: () => void) {
      const remove = guard !== undefined;
      const scan = new Scan(Number.MAX_SAFE_INTEGER, 86_400_000);
      check(directory(tree, scan) === data.checkout, "Checkout changed.");
      const device = metadata(tree)?.dev;
      check(device !== undefined, "Missing checkout.");
      function visit(name: string, volume: bigint, depth: number) {
        const path = join(tree, name);
        check(depth < 192 && !name.includes("\ufffd"), "Unrepresentable output: " + path);
        const found = describe(path, scan, volume);
        const { kind, identity, details, stamp } = found;
        const folder = kind === "directory";
        if (folder) {
          check(!metadata(join(path, ".git")) && !(metadata(join(path, "objects")) && metadata(join(path, "HEAD"))),
            "Nested repository: " + path);
        }
        const content = !remove && kind === "file" ? digest(path, found) : "";
        if (fd !== undefined) {
          const line = JSON.stringify([name, identity, details, content]) + "\n";
          check(line.length <= 65536, "Manifest entry too long.");
          hash.update(line);
          writeFileSync(fd, line);
        } else {
          check(match.run(name, identity, Number(folder && (partial || remove)), details, Number(remove), Number(remove), content).changes === 1,
            "Unexpected or changed output: " + path);
        }
        if (guard && kind === "file" && !readNow.get(stamp)) {
          guard();
          check(approved.get(name)?.["digest"] === read(path, found), "Unexpected or changed output: " + path);
        }
        if (!remove) entries++;
        report();
        if (folder) for (const child of scan.children(path)) visit(join(name, child), volume, depth + 1);
        const current = describe(path, scan, volume);
        // Before an unlink the change time counts too: it shows a write during the read whose modification time was put back.
        check(current.identity === identity && (remove && folder || current.details === details)
          && (!remove || folder || current.stamp === stamp), "Output changed: " + path);
        if (guard) {
          guard();
          if (folder) rmdirSync(path);
          else unlinkSync(path);
        }
      }
      for (const { name, identity } of data.roots) {
        const path = join(tree, name);
        if (partial && !metadata(path)) continue;
        check(directory(path, scan) === identity, "Output root changed: " + path);
        visit(name, device, 0);
      }
    }
    walk();
    let seal = data.seal;
    if (fd !== undefined) {
      fsyncSync(fd);
      closeSync(fd);
      fd = undefined;
      renameSync(pending, file);
      seal = hash.digest("hex");
    } else if (!partial) check(!db.prepare("SELECT 1 FROM approved WHERE seen=0 LIMIT 1").get(), "Missing sealed entries.");
    /** `guard` runs before each unlink and stops the removal by throwing. */
    function remove(guard: () => void) {
      walk(guard);
      check(!db.prepare("SELECT 1 FROM approved WHERE seen=1 LIMIT 1").get(), "Entries disappeared during removal.");
    }
    /** Sign what was read, for the first pass of a later call. It records no authority. */
    function keep(receipt: Receipt) {
      const { total, saved } = z.object({ total: z.number(), saved: z.number() })
        .parse(db.prepare("SELECT count(*) AS total, coalesce(sum(settled), 0) AS saved FROM hashes").get());
      if (!saved) return total ? " No file checks are saved, because the files changed just before they were read." : "";
      writeSigned(receipt, function *() {
        for (const row of db.prepare("SELECT stamp, digest FROM hashes WHERE settled=1").iterate()) yield [row["stamp"], row["digest"]];
      }());
      return saved === total ? " The file checks are saved for the next call."
        : " Some file checks are saved for the next call. The other files changed just before they were read.";
    }
    return { seal, bytes, files, entries, remove, keep, close: () => { db.close(); } };
  } catch (error) {
    if (fd !== undefined) closeSync(fd);
    db.close();
    throw error;
  }
}
