import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { administrativeFile, key, local, metadata, Scan } from "./paths.ts";

export function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(reason);
}

export function candidateId(primary: string, path: string) {
  return createHash("sha256").update(key(primary) + "\0" + key(path)).digest("hex");
}

/** Without a creation time, a new file or directory that reuses an inode looks like the removed one. */
export function reliable(path: string, stat: { ino: bigint; birthtimeNs: bigint }) {
  check(stat.ino !== 0n && stat.birthtimeNs > 0n, "The file system reports no reliable identity for " + path + ". Inspect it yourself.");
}

export function identify(stat: { dev: bigint; ino: bigint; birthtimeNs: bigint }) {
  return [stat.dev, stat.ino, stat.birthtimeNs].join("/");
}

/** Reading what is there needs no creation time. Every step that leads to a removal does. */
export function directory(path: string, scan: Scan, readOnly = false) {
  check(scan.directory(path) && realpathSync.native(path) === path, "Expected a canonical local directory: " + path);
  const stat = metadata(path);
  check(stat && stat.isDirectory() && stat.ino !== 0n && !scan.mounted(path), "Unreliable directory: " + path);
  if (!readOnly) reliable(path, stat);
  return identify(stat);
}

const text = z.string().trim().min(1).max(512);
const oid = z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
export const digest = z.string().regex(/^[a-f0-9]{64}$/);
const branch = z.string().regex(/^refs\/heads\/[^\s~^:?*[\x00-\x1f\\]+$/);
const output = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/).refine(name => !/^(?:con|nul|aux|prn|com\d|lpt\d)$/i.test(name));
const distinct = (names: string[]) => new Set(names.map(key)).size === names.length;
const owner = {
  owner: text, attempt: text, route: z.strictObject({ attempt: text, token: text }).nullable(),
  process: z.strictObject({ pid: z.int().positive(), started: text }).optional(),
};
const binding = { id: digest, tree: local, branch, head: oid, task: text, authority: text, ...owner };
const observation = { ...binding, observedAt: z.int().positive(), exclusive: z.literal(true) };
const running = { ...observation, run: z.uuid() };
const push = { pushedHead: oid, pr: text };
const removal = {
  ...running, ...push, mergedHead: oid, merge: oid, fetched: oid,
  base: z.string().regex(/^refs\/remotes\/[\w.-]+\/[\w./-]+$/).refine(ref => !ref.includes("..")),
  idle: z.literal(true), processesExited: z.literal(true), hostReleased: z.literal(true),
  checked: z.array(local).min(1).max(2),
  previous: z.strictObject({
    ...owner, childrenExited: z.literal(true), source: text,
    state: z.enum(["session-exited", "process-terminated", "reconciled"]),
  }).optional(),
};
export const observations = z.discriminatedUnion("action", [
  z.strictObject({ ...observation, action: z.literal("begin"), disposable: z.array(output).max(16).refine(distinct) }),
  z.strictObject({ ...running, action: z.enum(["seal", "reopen"]), writersExited: z.literal(true) }),
  z.strictObject({ ...running, ...push, action: z.literal("release"), writersExited: z.literal(true) }),
  z.strictObject({ ...removal, action: z.literal("apply"), treeReleased: z.literal(true) }),
  z.strictObject({ ...removal, action: z.literal("outputs"), shellOnly: z.literal(true), directSinceCreation: z.literal(true) }),
]);
export type Evidence = z.infer<typeof observations>;
export type Apply = Extract<Evidence, { action: "apply" | "outputs" }>;
const journal = z.strictObject({
  version: z.literal(1), ...binding, run: z.uuid(),
  common: text, parent: text, checkout: text, admin: text,
  roots: z.array(z.strictObject({ name: output, identity: text })).max(16)
    .refine(roots => distinct(roots.map(root => root.name))),
  phase: z.enum(["open", "capturing", "sealed", "released", "removing", "outputs", "empty", "finishing", "done"]),
  seal: digest.nullable(), release: z.strictObject(push).nullable(), location: local,
});
export type Journal = z.infer<typeof journal>;
export interface Receipt { path: string; sign: () => ReturnType<typeof createHmac> }

function plain(path: string, scan: Scan) {
  const stat = scan.gitFile(path);
  check(!stat || (stat.isFile() && stat.nlink === 1n), "Unsafe journal file.");
  return stat;
}

export function store(primary: string, scan: Scan, create: boolean, readOnly = false) {
  const common = join(primary, ".git");
  const identity = directory(common, scan, readOnly);
  const root = join(common, "upshot", "cleanup");
  for (const folder of [dirname(root), root]) {
    if (!metadata(folder)) {
      if (!create) return null;
      try { mkdirSync(folder, { mode: 0o700 }); } catch (error) { if (!metadata(folder)) throw error; }
    }
    directory(folder, scan, readOnly);
  }
  const secret = join(root, "key");
  const signingKey = () => {
    check(plain(secret, scan), "Missing journal key.");
    return digest.parse(administrativeFile(secret));
  };
  const sign = (data: Journal) => createHmac("sha256", signingKey()).update(JSON.stringify(data)).digest("hex");
  const file = (run: string) => join(root, z.uuid().parse(run) + ".json");
  function read(run: string) {
    const path = file(run);
    check(plain(path, scan), "No record for this run.");
    const { data, mac } = z.strictObject({ data: journal, mac: digest }).parse(JSON.parse(administrativeFile(path)));
    check(data.run === run && data.common === identity && data.id === candidateId(primary, data.tree)
      && dirname(data.location) === dirname(data.tree) && sign(data) === mac, "Journal identity or signature changed.");
    return data;
  }
  /** Names only. The caller decides what an unreadable record means. */
  function *runs() {
    for (const name of scan.children(root)) {
      if (name.endsWith(".json")) yield { run: name.slice(0, -5), path: join(root, name) };
    }
  }
  function save(value: Journal) {
    const data = journal.parse(value);
    const pending = join(root, randomUUID() + ".tmp");
    const target = file(data.run);
    plain(target, scan);
    writeFileSync(pending, JSON.stringify({ data, mac: sign(data) }), { flag: "wx", mode: 0o600, flush: true });
    renameSync(pending, target);
  }
  function lock() {
    const path = join(root, "writer.lock");
    for (const suffix of ["-journal", "-wal", "-shm"]) check(!metadata(path + suffix), "Unexpected lock sidecar.");
    check((plain(path, scan)?.size ?? 0n) === 0n, "Unexpected lock contents.");
    const db = new DatabaseSync(path);
    try {
      // This database holds no data. A rollback file would outlive a crashed owner.
      db.exec("PRAGMA journal_mode=MEMORY; BEGIN EXCLUSIVE");
      if (!plain(secret, scan)) {
        check(create, "Missing journal key.");
        writeFileSync(secret, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600, flush: true });
      }
      return () => { db.close(); };
    } catch (error) {
      db.close();
      const isBusy = z.object({ errcode: z.int().refine(code => (code & 0xff) === 5) }).safeParse(error).success;
      check(!isBusy, "Another cleanup command is working in this repository. Wait until it ends, then repeat.");
      throw error;
    }
  }
  function manifest(run: string) {
    const path = join(root, z.uuid().parse(run) + ".manifest");
    plain(path, scan);
    return path;
  }
  /**
   * What an apply leaves beside the manifest for the next one. Bound to this run and seal.
   * `checked` holds the contents that it read, and `tracked` what Git was about to remove.
   */
  function receipt(data: Journal, kind: "checked" | "tracked"): Receipt {
    const path = join(root, z.uuid().parse(data.run) + "." + kind);
    plain(path, scan);
    return { path, sign: () => createHmac("sha256", signingKey()).update([kind, data.run, data.seal, ""].join("\0")) };
  }
  return { identity, common, read, save, runs, lock, manifest, receipt };
}
