import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { syncBuiltinESMExports } from "node:module";
import { test } from "node:test";

import { run } from "../../cli/index.ts";
import { parseWorktreePorcelainZ } from "../../server/library/index.ts";
import { inventory } from "../../server/worktrees/index.ts";
import { registrations } from "../../server/worktrees/git.ts";
import { build } from "./fixtures.ts";
import { git, repository, temporaryFolder, write } from "./git-fixture.ts";

function snapshot(home: string) {
  return readdirSync(home, { recursive: true, encoding: "utf8" }).sort().map((name) => {
    const path = join(home, name);
    const stat = lstatSync(path, { bigint: true });
    return [name, stat.ino, stat.mtimeNs, stat.isFile() ? readFileSync(path).toString("hex") : null];
  });
}

test("only capabilities and dry sweep are available", async () => {
  const home = temporaryFolder();
  const query = (...words: string[]) => run(["worktrees", ...words], { home, folder: build });
  const result = await query("capabilities");
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { operations: ["sweep"], dryRun: true });
  for (const words of [["record"], ["sweep", "--apply", "abc"], ["sweep", "--force"], ["capabilities", "--apply"]]) {
    assert.equal((await query(...words)).code, 2);
  }
  assert.deepEqual(readdirSync(home), []);
});

test("inventory includes every registration and only explicit plausible remnants without changing the fixture", async () => {
  const home = temporaryFolder();
  const repo = repository(home);
  const parent = join(home, "runs", "atlas");
  const linked = join(parent, "space here");
  git(repo, "worktree", "add", "-q", "-b", "task", linked);
  git(repo, "worktree", "lock", "--reason", "keep this", linked);
  const missing = join(parent, "lost");
  git(repo, "worktree", "add", "-q", "--detach", missing);
  rmSync(missing, { recursive: true });
  for (let i = 0; i < 31; i++) git(repo, "worktree", "add", "-q", "--detach", "--no-checkout", join(parent, String(i)));
  const orphan = join(parent, "old.removing-42");
  write(orphan, { "target/debug/program": "hello", "node_modules/pkg/index.js": "abc" });
  linkSync(join(orphan, "target/debug/program"), join(orphan, "target/copy"));
  write(parent, { "unrelated/target/file": "skip", "unrelated/more.removing-1/target/file": "skip" });
  repository(parent, "foreign.removing-99");
  write(linked, { ".gitattributes": "* filter=touch", "target/out": "world" });
  git(repo, "config", "filter.touch.clean", "echo BAD > marker");
  git(repo, "config", "core.fsmonitor", "echo BAD > marker");
  const before = snapshot(home);
  const args = ["worktrees", "sweep", "--repo", linked];
  const bare = await run(args, { home, folder: build });
  assert.equal(bare.code, 0, bare.stderr);
  assert.ok(!bare.stdout.includes("removing"));
  const result = await run([...args, "--parent", parent], { home, folder: build });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(snapshot(home), before);
  assert.equal(result.stdout.match(/"id":/g)?.length, 35);
  assert.ok(result.stdout.includes(JSON.stringify(linked)));
  assert.ok(result.stdout.includes(git(repo, "rev-parse", "HEAD").trim()));
  assert.match(result.stdout, /"locked":\s*true/);
  assert.match(result.stdout, /"prunable":\s*true/);
  assert.match(result.stdout, /"state":\s*"unverified"/);
  assert.ok(result.stdout.includes(JSON.stringify(orphan)));
  assert.match(result.stdout, /"logicalBytes":\s*8\b/);
  assert.doesNotMatch(result.stdout, /unrelated|foreign|more\.removing/);
});

test("links to external stores make an estimate incomplete", async () => {
  const home = temporaryFolder();
  const repo = repository(home);
  const store = join(home, "store");
  mkdirSync(store);
  write(store, { "untouched": "do not count" });
  symlinkSync(store, join(repo, "node_modules"), "junction");
  const result = await run(["worktrees", "sweep", "--repo", repo], { home, folder: build });
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /"complete":\s*false/);
  assert.doesNotMatch(result.stdout, /"logicalBytes":\s*12\b/);
});

test("strict inventory rejects partial or contradictory output without changing the dashboard parser", () => {
  const path = temporaryFolder();
  const head = "a".repeat(40);
  const row = ["worktree " + path, "HEAD " + head, "branch refs/heads/one", "", ""].join("\0");
  assert.equal(registrations(row)[0]?.branchRef, "refs/heads/one");
  for (const bad of [
    "", row.slice(0, -1), row + row, row + "\0", row.slice(0, -1) + row, row.replace(head, head.slice(2)),
    row.replace(head, head + "a"), row.replace(head, head + "\0HEAD " + head), row.replace(path, "relative"),
    row.replace("branch", "unknown"), row.replace("branch", "detached\0branch"), row.replace(path, "\ufffd"),
  ]) assert.throws(() => registrations(bad));
  assert.equal(parseWorktreePorcelainZ(row.slice(0, -2)).length, 1);
  assert.equal(parseWorktreePorcelainZ(row.repeat(33)).length, 33);
});

test("Git sees only offline metadata commands, with bounded calls and no optional writes", (t) => {
  const home = temporaryFolder();
  const repo = repository(home);
  const calls: string[] = [];
  const stub = t.mock.method(childProcess, "execFileSync", (file: string, args: string[], options: childProcess.ExecFileSyncOptions) => {
    assert.equal(file, "git");
    assert.ok(options.timeout && options.timeout <= 3000 && options.maxBuffer && options.maxBuffer <= 2 ** 20);
    assert.equal(options.env?.["GIT_OPTIONAL_LOCKS"], "0");
    assert.equal(options.env["GIT_NO_LAZY_FETCH"], "1");
    assert.equal(options.env["GIT_ALLOW_PROTOCOL"], "");
    assert.ok(args.includes("core.fsmonitor=false") && args.includes("core.hooksPath=/dev/null"));
    assert.ok(args.includes("--no-optional-locks"));
    calls.push(args.slice(args.indexOf(repo) + 1).join(" "));
    if (args.includes("rev-parse")) return [repo, join(repo, ".git"), ""].join("\n");
    return "worktree " + repo + "\0HEAD " + "a".repeat(40) + "\0detached\0\0";
  });
  syncBuiltinESMExports();
  try {
    assert.equal(inventory(repo, [], home).complete, true);
    assert.deepEqual(calls, ["rev-parse --path-format=absolute --show-toplevel --git-common-dir", "worktree list --porcelain -z"]);
    write(repo, { ".git/worktrees/bad/commondir": "../..\n", ".git/worktrees/bad/gitdir": "//invalid/share/tree/.git\n" });
    assert.throws(() => inventory(repo, [], home));
    assert.equal(calls.length, 2);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
});

test("old runs need no registration, but a broad, unrelated or linked parent cannot supply candidates", () => {
  const home = temporaryFolder();
  const repo = repository(home);
  const parent = join(home, "old", "atlas");
  write(parent, { "run.removing-23/target/a": "123", "run.removing-23/target/b": "456" });
  const result = inventory(repo, [parent], home);
  assert.equal(result.candidates[1]?.logicalBytes, 6);
  assert.equal(result.candidates[1].state, "unverified");
  assert.throws(() => inventory(repo, [home], home));
  assert.throws(() => inventory(repo, [join(home, "old")], home));
  const other = repository(home, "other");
  write(other, { "atlas/foreign.removing-12/target/skip": "skip" });
  const foreign = inventory(repo, [join(other, "atlas")], home);
  assert.equal(foreign.candidates.length, 1);
  assert.equal(foreign.complete, false);
  const link = join(home, "linked", "atlas");
  mkdirSync(join(home, "linked"));
  symlinkSync(parent, link, "junction");
  const partial = inventory(repo, [link], home);
  assert.equal(partial.complete, false);
  assert.equal(partial.candidates.length, 1);
  const bounded = inventory(repo, [parent], home, { entries: 2, milliseconds: 10_000 });
  assert.equal(bounded.candidates[1]?.complete, false);
  assert.equal(bounded.candidates[1].logicalBytes, 3);
  assert.throws(() => inventory(repo, [], home, { entries: 100, milliseconds: 0 }));
});

test("a replaced registration and nested repository never contribute their output bytes", () => {
  const home = temporaryFolder();
  const repo = repository(home);
  const path = join(home, "stale");
  git(repo, "worktree", "add", "-q", "--detach", path);
  rmSync(path, { recursive: true });
  repository(home, "stale");
  write(path, { "target/skip": "foreign" });
  repository(join(repo, "target"), "nested");
  const result = inventory(repo, [], home);
  assert.equal(result.candidates[0]?.logicalBytes, 0);
  assert.equal(result.candidates[0].complete, false);
  assert.equal(result.candidates[1]?.git?.verified, false);
  assert.equal(result.candidates[1].logicalBytes, null);
});
