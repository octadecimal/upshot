import { basename, dirname, isAbsolute, join, resolve } from "node:path";

import { z } from "zod";

import { parseWorktreePorcelainZ, runGitText } from "../library/index.ts";
import { administrativeFile, local, metadata, protectedRoot, same, type Scan } from "./paths.ts";

const stanza = z.object({
  path: local,
  headOid: z.string().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/),
  branchRef: z.string().regex(/^refs\/heads\/[^\s~^:?*[\x00-\x1f\\]+$/).nullable(),
  detached: z.boolean(),
  bare: z.literal(false),
  locked: z.boolean(),
  prunable: z.boolean(),
}).refine((row) => row.detached === (row.branchRef === null));

export function registrations(raw: string) {
  const rows = z.array(stanza).min(1).max(4096).parse(parseWorktreePorcelainZ(raw, true));
  if (new Set(rows.map((row) => key(row.path))).size !== rows.length) throw new Error("Duplicate checkout.");
  return rows;
}

function key(path: string) {
  return process.platform === "win32" ? path.toLowerCase() : path;
}

function pointer(file: string, prefix = "") {
  const text = administrativeFile(file).replace(/\r?\n$/, "");
  if (!text.startsWith(prefix) || text.length === prefix.length) throw new Error("Invalid Git pointer.");
  const path = text.slice(prefix.length);
  return local.parse(isAbsolute(path) ? path : resolve(dirname(file), path));
}

function checkConfig(folder: string) {
  for (const name of ["config", "config.worktree"]) {
    const path = join(folder, name);
    if (metadata(path) && /\[\s*include|^\s*worktree\s*=/im.test(administrativeFile(path))) {
      throw new Error("External Git configuration.");
    }
  }
}

function checkGitFiles(folder: string) {
  checkConfig(folder);
  for (const file of ["HEAD", "locked"]) {
    const stat = metadata(join(folder, file));
    if (stat && (!stat.isFile() || stat.size > 65536n)) throw new Error("Invalid worktree metadata.");
  }
}

function checkout(repo: string, scan: Scan) {
  if (!scan.directory(repo)) throw new Error("Missing repository.");
  const marker = join(repo, ".git");
  if (metadata(marker)?.isDirectory() && scan.directory(marker)) return marker;
  const admin = pointer(marker, "gitdir: ");
  const common = dirname(dirname(admin));
  if (basename(dirname(admin)) !== "worktrees" || basename(common) !== ".git" || !scan.directory(admin)
    || !same(pointer(join(admin, "commondir")), common) || !same(pointer(join(admin, "gitdir")), marker)) {
    throw new Error("Invalid linked checkout.");
  }
  return common;
}

/** Git itself checks for missing worktrees during list. Validate its destinations before it runs. */
function checkRegistrations(common: string, scan: Scan) {
  const known = new Map<string, boolean>([[key(dirname(common)), true]]);
  const folder = join(common, "worktrees");
  if (!scan.directory(folder)) return known;
  for (const name of scan.children(folder)) {
    const admin = join(folder, name);
    if (known.size >= 4096 || !scan.directory(admin) || !same(pointer(join(admin, "commondir")), common)) {
      throw new Error("Invalid registration.");
    }
    const marker = pointer(join(admin, "gitdir"));
    const path = dirname(marker);
    if (basename(marker) !== ".git" || known.has(key(path))) throw new Error("Invalid worktree path.");
    const stat = scan.directory(path) ? metadata(marker) : undefined;
    if (stat?.isSymbolicLink()) throw new Error("Redirected worktree marker.");
    known.set(key(path), stat?.isFile() === true && same(pointer(marker, "gitdir: "), admin));
    checkGitFiles(admin);
  }
  return known;
}

export function list(repo: string, home: string, scan: Scan) {
  const common = checkout(repo, scan);
  const primary = dirname(common);
  if (protectedRoot(primary, home) || metadata(join(common, "commondir"))) throw new Error("Unsafe repository.");
  checkGitFiles(common);
  if (!scan.directory(join(common, "objects")) || !scan.directory(join(common, "refs"))) throw new Error("Unsafe Git storage.");
  const known = checkRegistrations(common, scan);
  if (!known.get(key(repo))) throw new Error("Unregistered checkout.");
  const git = (args: string[]) => runGitText(repo, args, ["-c", "core.hooksPath=/dev/null"], {
    repositoryOnly: true, timeout: scan.timeLeft(), maxBuffer: 2 ** 20,
  });
  const [top, actual] = z.tuple([local, local, z.literal("")]).parse(
    git(["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"]).split(/\r?\n/),
  );
  if (!same(top, repo) || !same(actual, common)) throw new Error("Unexpected repository.");
  const rows = registrations(git(["worktree", "list", "--porcelain", "-z"]));
  if (rows.length !== known.size || rows.some(({ path }) => !known.has(key(path)))) throw new Error("Incomplete registrations.");
  return { primary, rows: rows.map((row) => ({
    ...row, primary: same(row.path, primary), verified: known.get(key(row.path)) === true && !protectedRoot(row.path, home),
  })) };
}
