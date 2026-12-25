import { dirname, join, posix } from "node:path";

import { z } from "zod";

import { runGitText, runGitWorktreeRemoval } from "../library/index.ts";
import { adminPointer, list } from "./git.ts";
import { directory, type Apply, type Journal } from "./journal.ts";
import { administrativeFile, check, key, local, metadata, protectedRoot, same, Scan } from "./paths.ts";
import { blobHash, mark, type Tracked, type TrackedEntry } from "./tracked.ts";

const SETTINGS = ["--no-replace-objects", "-c", "core.hooksPath=/dev/null", "-c",
  "core.untrackedCache=false", "-c", "core.fsmonitor=false", "-c", "core.ignoreStat=false"];

function git(repo: string, ...args: string[]) {
  const result = runGitText(repo, args, SETTINGS, { repositoryOnly: true, isCommand: true });
  check(!result.includes("\ufffd"), "Unrepresentable Git output.");
  return result;
}

/** Git was never started, so it changed nothing. */
export class GitNotStarted extends Error {}

/** Git deletes the checkout's files first and its registration last. */
export function removeCheckout(repo: string, tree: string) {
  process.stderr.write("Worktrees: Git is removing the checkout. Let it finish.\n");
  try {
    runGitWorktreeRemoval(repo, tree, SETTINGS);
  } catch (error) {
    const said = z.object({ stderr: z.string().trim().min(1) }).safeParse(error).data?.stderr;
    const { code, signal } = z.object({ code: z.string().optional().catch(undefined), signal: z.string().nullish().catch(null) }).parse(error);
    const cause = code === "ETIMEDOUT" ? "it reached the limit of one hour" : said ?? signal ?? code ?? "it gave no reason";
    const isStarted = !z.object({ status: z.null(), signal: z.null() }).safeParse(error).success;
    if (!isStarted) throw new GitNotStarted("Git did not start (" + cause + "). Repeat with fresh observations.", { cause: error });
    throw new Error("Git did not finish removing the checkout (" + cause +
      "). When the cause is gone and no Git process works on it, repeat with fresh observations to finish.", { cause: error });
  }
}

export function registry(repo: string, home: string) {
  const scan = new Scan(100_000, 30_000);
  return { ...list(repo, home, scan, true), scan };
}
type Registry = ReturnType<typeof registry>;

export function isolated(path: string, state: Registry, home: string) {
  check(!protectedRoot(path, home) && !protectedRoot(path, process.cwd()), "Leave the affected checkout first.");
  for (const row of state.rows) {
    if (same(path, row.path)) continue;
    check(!protectedRoot(path, row.path) && !protectedRoot(row.path, path), "Nested registration.");
  }
  for (let parent = dirname(path); dirname(parent) !== parent; parent = dirname(parent)) {
    check(!metadata(join(parent, ".git")) && !(metadata(join(parent, "objects")) && metadata(join(parent, "HEAD"))),
      "Nested checkout: " + path);
  }
}

function unique(state: Registry, tree: string, branch: string, head: string, whole: boolean) {
  const row = state.rows.find(row => row.path === tree);
  check(row && (!whole || (row.verified && !row.prunable)) && !row.primary && !row.detached && !row.locked && row.headOid === head
    && row.branchRef === branch && !state.rows.some(other => other !== row && other.branchRef === branch),
  "Expected a unique unlocked linked checkout at the observed revision.");
}

export function live(state: Registry, tree: string, branch: string, head: string) {
  unique(state, tree, branch, head, true);
  const admin = local.parse(git(tree, "rev-parse", "--absolute-git-dir").trimEnd());
  const identity = settled(state, admin);
  check(git(tree, "rev-parse", "--verify", branch).trim() === head && git(tree, "rev-parse", "--verify", "HEAD").trim() === head,
    "Branch tip changed.");
  return identity;
}

/** The registration that a stopped Git removal left. The checkout's own Git file can be gone, so find it from the other side. */
export function remains(state: Registry, tree: string, branch: string, head: string) {
  unique(state, tree, branch, head, false);
  const folder = join(state.primary, ".git", "worktrees");
  const [admin, ...others] = [...state.scan.children(folder)].map(name => join(folder, name))
    .filter(path => same(adminPointer(state.scan, path, "gitdir"), join(tree, ".git")));
  check(admin && !others.length, "Unexpected administration directory.");
  const identity = settled(state, admin);
  check(!git(admin, "diff-index", "--cached", "--name-only", "-z", head), "Staged changes.");
  return identity;
}

function settled(state: Registry, admin: string) {
  check(same(dirname(admin), join(state.primary, ".git", "worktrees")), "Unexpected administration directory.");
  for (const name of ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "REBASE_HEAD", "BISECT_START", "rebase-apply",
    "rebase-merge", "sequencer", "index.lock", "HEAD.lock", "modules", "config.worktree", "locked"]) {
    check(!metadata(join(admin, name)), "Unresolved Git state: " + name);
  }
  check(state.scan.gitFile(join(admin, "index"))?.isFile(), "Invalid index.");
  return directory(admin, state.scan);
}

export function merged(repo: string, input: Apply) {
  check(input.pushedHead === input.head && input.mergedHead === input.head, "Unconfirmed pushed or merged revision.");
  const tip = git(repo, "for-each-ref", "--format=%(refname) %(objectname)", input.branch).trim();
  check(!tip || tip === input.branch + " " + input.head, "Unexpected local branch tip.");
  check(git(repo, "rev-parse", "--verify", input.base).trim() === input.fetched, "Fetched base changed.");
  git(repo, "merge-base", "--is-ancestor", input.merge, input.fetched);
}

/** Git status can omit ignored files, nested repositories and empty directories.
 * Independently account for every entry outside the verified disposable roots, and return them. */
export function clean(data: Journal, tree: string, registered: boolean, outputsGone: boolean): Tracked {
  const allowed = new Map<string, string>();
  const scan = new Scan(Number.MAX_SAFE_INTEGER, 3_600_000);
  const entries = new Map<string, TrackedEntry>();
  const device = metadata(tree)?.dev;
  check(device !== undefined, "Missing checkout.");
  const outputs = new Set(data.roots.map(root => key(root.name)));
  if (registered) {
    check(!git(tree, "config", "--name-only", "--list", "-z").split("\0").some(name =>
      /^(filter\.|diff\..*\.command$|core\.(?:sparsecheckout|worktree)$|submodule\.)/i.test(name)), "Unsupported Git configuration.");
    for (const entry of git(tree, "ls-files", "--stage", "-v", "-z").split("\0")) {
      if (!entry) continue;
      const link = /^\S 120000 [^\t]+\t(.+)$/s.exec(entry);
      check(!link, "Tracked symbolic link: " + String(link?.[1]) + ". This checkout needs manual inspection.");
      const match = /^H 100(?:644|755) ([a-f0-9]+) 0\t(.+)$/s.exec(entry);
      const [, blob, path] = match ?? [];
      check(blob && path && !outputs.has(key(path.split("/")[0] ?? "")), "Hidden, unmerged, linked or overlapping index entry: " + entry);
      allowed.set(path, blob);
      for (let name = posix.dirname(path); name !== "."; name = posix.dirname(name)) allowed.set(name, "");
    }
    check(!git(tree, "status", "--porcelain=v1", "-z", "--untracked-files=no", "--ignore-submodules=none"), "Tracked files changed.");
    const pointer = Buffer.from(administrativeFile(join(tree, ".git")));
    allowed.set(".git", blobHash(BigInt(pointer.length), data.head.length).update(pointer).digest("hex"));
  }
  const walk = (folder: string, prefix: string, identity: string) => {
    for (const child of scan.children(folder, identity)) {
      const name = prefix + child;
      if (!prefix && !outputsGone && data.roots.some(root => root.name === child)) continue;
      const path = join(folder, child);
      const blob = allowed.get(name);
      check(blob !== undefined, "Unaccounted entry: " + path);
      allowed.delete(name);
      const stat = scan.gitFile(path);
      const found = mark(path, scan, device);
      entries.set(name, { mark: found.mark, blob });
      if (stat?.isDirectory()) walk(path, name + "/", found.id);
      else check(stat?.isFile() && stat.nlink === 1n, "Unsafe tracked file: " + path);
    }
  };
  walk(tree, "", data.checkout);
  check(!allowed.size, "Missing tracked entry: " + String(allowed.keys().next().value));
  return entries;
}
