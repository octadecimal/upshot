import { createHash, randomUUID } from "node:crypto";
import {
  closeSync, fsyncSync, openSync, readlinkSync, readSync, renameSync, rmdirSync, unlinkSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { check, directory, type Journal } from "./journal.ts";
import { metadata, Scan } from "./paths.ts";

const entry = z.tuple([z.string(), z.string(), z.string(), z.string()]);
const bufferSize = 1024 * 1024;

/** Treat manifest names as lookup keys only. Never open a path supplied by a manifest. */
function load(db: DatabaseSync, file: string, expected: string) {
  const buffer = Buffer.alloc(bufferSize);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const hash = createHash("sha256");
  const insert = db.prepare("INSERT INTO approved VALUES (?, ?, ?, ?, 0)");
  const fd = openSync(file, "r");
  let tail = "";
  try {
    for (;;) {
      const count = readSync(fd, buffer);
      if (!count) break;
      const bytes = buffer.subarray(0, count);
      hash.update(bytes);
      const lines = (tail + decoder.decode(bytes, { stream: true })).split("\n");
      tail = lines.pop() ?? "";
      check(tail.length <= 65536, "Oversized manifest entry.");
      for (const line of lines) insert.run(...entry.parse(JSON.parse(line)));
    }
    check(!tail && !decoder.decode() && hash.digest("hex") === expected, "Incomplete or changed seal.");
  } finally {
    closeSync(fd);
  }
}

function describe(path: string, scan: Scan, device: bigint) {
  const stat = metadata(path);
  check(stat?.dev === device && stat.ino !== 0n && !scan.mounted(path), "Unreliable output identity: " + path);
  const kind = stat.isDirectory() ? "directory" : stat.isFile() ? "file" : stat.isSymbolicLink() ? "link" : null;
  check(kind, "Unexpected file type: " + path);
  const id = [stat.dev, stat.ino, stat.birthtimeNs].join("/");
  const identity = [kind, id, stat.mode, stat.uid, stat.gid].join(":");
  const details = [stat.size, stat.mtimeNs, kind === "link" ? readlinkSync(path) : ""].join(":");
  return { kind, id, identity, details };
}

/** A temporary SQLite file holds the join and hard-link cache, independent of tree size. */
export function inspect(data: Journal, tree: string, file: string, capture: boolean, partial: boolean) {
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
    db.exec("PRAGMA cache_size=-4096; BEGIN; CREATE TABLE approved(path TEXT PRIMARY KEY, identity, details, digest, seen); CREATE TABLE hashes(id TEXT PRIMARY KEY, digest)");
    if (capture) fd = openSync(pending, "wx", 0o600);
    else {
      check(data.seal, "Missing seal.");
      load(db, file, data.seal);
    }
    const lookup = db.prepare("SELECT digest FROM hashes WHERE id=?");
    const remember = db.prepare("INSERT INTO hashes VALUES (?, ?)");
    const match = db.prepare("UPDATE approved SET seen=seen+1 WHERE path=? AND identity=? AND (? OR details=?) AND seen=? AND (? OR digest=?)");
    function digest(path: string, id: string) {
      const prior = lookup.get(id);
      if (prior) return z.string().parse(prior["digest"]);
      const source = openSync(path, "r");
      const content = createHash("sha256");
      try {
        for (;;) {
          const size = readSync(source, buffer);
          if (!size) break;
          bytes += size;
          content.update(buffer.subarray(0, size));
          report();
        }
      } finally {
        closeSync(source);
      }
      files++;
      const result = content.digest("hex");
      remember.run(id, result);
      return result;
    }
    function walk(remove: boolean) {
      const scan = new Scan(Number.MAX_SAFE_INTEGER, 86_400_000);
      check(directory(tree, scan) === data.checkout, "Checkout changed.");
      const device = metadata(tree)?.dev;
      check(device !== undefined, "Missing checkout.");
      function visit(name: string, volume: bigint, depth: number) {
        const path = join(tree, name);
        check(depth < 192 && !name.includes("\ufffd"), "Unrepresentable output: " + path);
        const { kind, id, identity, details } = describe(path, scan, volume);
        const folder = kind === "directory";
        if (folder) {
          check(!metadata(join(path, ".git")) && !(metadata(join(path, "objects")) && metadata(join(path, "HEAD"))),
            "Nested repository: " + path);
        }
        const content = !remove && kind === "file" ? digest(path, id) : "";
        if (fd !== undefined) {
          const line = JSON.stringify([name, identity, details, content]) + "\n";
          check(line.length <= 65536, "Manifest entry too long.");
          hash.update(line);
          writeFileSync(fd, line);
        } else {
          check(match.run(name, identity, Number(folder && (partial || remove)), details, Number(remove), Number(remove), content).changes === 1,
            "Unexpected or changed output: " + path);
        }
        if (!remove) entries++;
        report();
        if (folder) for (const child of scan.children(path)) visit(join(name, child), volume, depth + 1);
        const current = describe(path, scan, volume);
        check(current.identity === identity && (remove && folder || current.details === details), "Output changed: " + path);
        if (remove) {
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
    walk(false);
    let seal = data.seal;
    if (fd !== undefined) {
      fsyncSync(fd);
      closeSync(fd);
      fd = undefined;
      renameSync(pending, file);
      seal = hash.digest("hex");
    } else if (!partial) check(!db.prepare("SELECT 1 FROM approved WHERE seen=0 LIMIT 1").get(), "Missing sealed entries.");
    function remove() {
      walk(true);
      check(!db.prepare("SELECT 1 FROM approved WHERE seen=1 LIMIT 1").get(), "Entries disappeared during removal.");
    }
    return { seal, bytes, files, entries, remove, close: () => { db.close(); } };
  } catch (error) {
    if (fd !== undefined) closeSync(fd);
    db.close();
    throw error;
  }
}
