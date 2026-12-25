import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs, { linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { basename, join } from "node:path";
import { syncBuiltinESMExports } from "node:module";
import { test } from "node:test";

import { run } from "../../cli/index.ts";
import { parseWorktreePorcelainZ } from "../../server/library/index.ts";
import { inventory } from "../../server/worktrees/index.ts";
import { registrations } from "../../server/worktrees/git.ts";
import { Scan } from "../../server/worktrees/paths.ts";
import { build } from "./fixtures.ts";
import { git, onlyWindows, repository, shortNames, temporaryFolder, volumeJunction, write } from "./git-fixture.ts";

function snapshot(home: string) {
  return readdirSync(home, { recursive: true, encoding: "utf8" }).sort().map((name) => {
    const path = join(home, name);
    const stat = lstatSync(path, { bigint: true });
    return [name, stat.ino, stat.mtimeNs, stat.isFile() ? readFileSync(path).toString("hex") : null];
  });
}

test("capabilities advertise explicit mutations and reject ambiguous commands", async () => {
  const home = temporaryFolder();
  const query = (...words: string[]) => run(["worktrees", ...words], { home, folder: build });
  const result = await query("capabilities");
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { operations: ["sweep", "record"], dryRun: true, apply: true, outputsOnly: true, version: 1 });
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
  assert.doesNotMatch(result.stdout, /node_modules/);
  assert.doesNotMatch(result.stdout, /"logicalBytes":\s*12\b/);
});

test("skipped root outputs are absent even when a nested repository or a different device looks like a store", (t) => {
  const home = temporaryFolder();
  const repo = repository(home);
  repository(repo, "target");
  const store = join(repo, "node_modules");
  write(store, { data: "external" });
  const original = fs.lstatSync;
  const stub = t.mock.method(fs, "lstatSync", (path: string) => {
    const stat = original(path, { bigint: true, throwIfNoEntry: false });
    if (path === store && stat) stat.dev += 1n;
    return stat;
  });
  syncBuiltinESMExports();
  try {
    const row = inventory(repo, [], home).candidates[0];
    assert.ok(row && !row.complete && row.issues.length > 0);
    assert.deepEqual(row.outputs, []);
    assert.equal(row.logicalBytes, 0);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
});

test("a known local volume may hold the checkout, but mounts inside it and unknown volumes are refused", (t) => {
  const home = temporaryFolder();
  const repo = repository(home);
  const admin = join(repo, ".git");
  const original = fs.lstatSync;
  const probed = new Set<string>();
  const stub = t.mock.method(fs, "lstatSync", (path: string) => {
    probed.add(path);
    const stat = original(path, { bigint: true, throwIfNoEntry: false });
    if (stat) stat.dev = path.startsWith(home) ? 2n : 1n;
    return stat;
  });
  syncBuiltinESMExports();
  try {
    const scan = new Scan(100, 5000, new Map([[home, "tmpfs"], [admin, "ext4"]]));
    assert.ok(scan.directory(repo));
    assert.throws(() => scan.directory(admin, repo));
    for (const kind of ["nfs", "cifs", "unknown"]) {
      probed.clear();
      assert.throws(() => new Scan(100, 5000, new Map([[home, kind]])).directory(repo));
      assert.ok(!probed.has(home));
    }
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
});

test("a linked sibling cannot authorize a shared workspace or the primary checkout's parent", () => {
  const home = temporaryFolder();
  const workspace = join(home, "workspace");
  const repo = repository(workspace);
  repository(workspace, "other");
  for (const parent of [workspace, join(home, "temp")]) {
    git(repo, "worktree", "add", "-q", "--detach", join(parent, "linked"));
    write(parent, { "foreign.removing-1/target/file": "skip" });
    assert.throws(() => inventory(repo, [parent], home));
  }
});

test("an unreadable sibling or parent is named, and later folders share one result limit", (t) => {
  const home = temporaryFolder();
  const repo = repository(home);
  const [missing, first, second] = ["missing", "first", "second"].map((name) => join(home, name, "atlas"));
  assert.ok(missing && first && second);
  const sibling = join(first, "a.removing-0");
  for (const path of [sibling, join(first, "b.removing-1"), join(second, "c.removing-2")]) mkdirSync(path, { recursive: true });
  const original = fs.lstatSync;
  const stub = t.mock.method(fs, "lstatSync", (path: string) => {
    if (path === sibling) throw Object.assign(new Error("denied"), { code: "EACCES" });
    return original(path, { bigint: true, throwIfNoEntry: false });
  });
  syncBuiltinESMExports();
  try {
    const result = inventory(repo, [missing, first, second], home);
    assert.deepEqual(result.candidates.slice(1).map((row) => row.path), [join(first, "b.removing-1"), join(second, "c.removing-2")]);
    assert.equal(result.issues.length, 2);
    for (const path of [missing, sibling]) assert.ok(result.issues.some((issue) => issue.includes(path)), path);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  for (let i = 0; i < 4096; i++) mkdirSync(join(first, "many.removing-" + String(i)));
  const full = inventory(repo, [first, second], home);
  assert.equal(full.candidates.length, 1 + 4096);
  assert.ok(full.issues.some((issue) => issue.includes("limit")));
});

test("a duplicate parent costs one traversal and returns the same candidate identities", () => {
  const home = temporaryFolder();
  const repo = repository(home);
  const parent = join(home, "runs", "atlas");
  write(parent, { "old.removing-1/target/item": "one" });
  const alias = process.platform === "win32" ? parent.toUpperCase() : join(parent, ".");
  const first = inventory(repo, [parent], home);
  const second = inventory(repo, [parent, alias], home, { entries: 2, milliseconds: 10_000 });
  assert.equal(second.complete, true);
  assert.deepEqual(second.candidates.map((row) => row.id), first.candidates.map((row) => row.id));
});

test("a sweep looks at nothing through a junction to a volume name, and letter case is no such junction", onlyWindows, () => {
  const home = temporaryFolder();
  const repo = repository(home);
  const parent = join(home, "runs", "atlas");
  write(parent, { "old.removing-1/target/item": "one" });
  write(home, { "outside/large": "large", "elsewhere/new.removing-1/target/item": "one" });
  volumeJunction(join(home, "outside"), join(parent, "old.removing-1/target/link"));
  const [, remnant] = inventory(repo, [parent.toUpperCase()], home).candidates;
  assert.equal(remnant?.logicalBytes, 3);
  assert.match(remnant.issues.join(), /Skipped link/);
  mkdirSync(join(home, "other"));
  volumeJunction(join(home, "elsewhere"), join(home, "other/atlas"));
  const result = inventory(repo, [join(home, "other/atlas")], home);
  assert.equal(result.candidates.length, 1);
  assert.match(result.issues.join(), /Not inspected: .+other/);
  volumeJunction(repo, join(home, "alias"));
  assert.throws(() => inventory(join(home, "alias"), [], home), /Linked directory/);
  assert.equal(inventory(repo.toUpperCase(), [], home).candidates.length, 1);
});

test("a sweep takes a path with short names, but no junction to a volume name in it", onlyWindows, t => {
  const home = temporaryFolder();
  const folder = join(home, "a long folder name");
  const repo = repository(folder);
  const parent = join(folder, "runs", "atlas");
  write(parent, { "old.removing-1/target/item": "one" });
  const short = shortNames(folder);
  if (!/~\d/.test(basename(short))) {
    t.skip("This volume gives no short names.");
    return;
  }
  const result = inventory(repo, [join(short, "runs", "atlas")], home);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.candidates.map(row => [row.state, row.logicalBytes]), [["primary", 0], ["unverified", 3]]);
  const refused = (path: string) => {
    const { issues, candidates } = inventory(repo, [path], home);
    assert.deepEqual(issues.map(issue => issue.startsWith("Not inspected: " + path)), [true]);
    assert.equal(candidates.length, 1, path);
  };
  mkdirSync(join(folder, "links"));
  volumeJunction(parent, join(folder, "links", "atlas"));
  refused(join(short, "links", "atlas"));
  // The short name of a junction resolves to a folder elsewhere.
  volumeJunction(join(folder, "runs"), join(folder, "links", "a long junction name"));
  const link = shortNames(join(folder, "links", "a long junction name"));
  assert.match(link, /~\d$/);
  refused(join(link, "atlas"));
});

test("a case variant of a prunable registration never becomes a second candidate", { skip: process.platform !== "win32" }, () => {
  const home = temporaryFolder();
  const repo = repository(home);
  const parent = join(home, "runs", "atlas");
  const linked = join(parent, "old.removing-1");
  git(repo, "worktree", "add", "-q", "--detach", linked);
  rmSync(linked, { recursive: true });
  write(parent, { "OLD.removing-1/target/file": "skip" });
  const result = inventory(repo, [parent], home);
  assert.equal(result.candidates.length, 2);
  assert.equal(result.candidates[1]?.git?.prunable, true);
  assert.equal(result.candidates[1].logicalBytes, null);
});

test("bad checkout markers and file replacements preserve healthy rows and have no estimate", () => {
  const home = temporaryFolder();
  const repo = repository(home);
  write(repo, { "target/main": "healthy" });
  const broken = ["", "broken", "x".repeat(65537), "gitdir: invalid\n", null];
  for (const i of broken.keys()) git(repo, "worktree", "add", "-q", "--detach", join(home, "tree-" + String(i)));
  for (const [i, marker] of broken.entries()) {
    const path = join(home, "tree-" + String(i));
    rmSync(join(path, ".git"));
    if (marker === null) {
      rmSync(path, { recursive: true });
      write(home, { ["tree-" + String(i)]: "file" });
    } else write(path, { ".git": marker, "target/skip": "skip" });
  }
  const result = inventory(repo, [], home);
  assert.equal(result.candidates.length, 6);
  assert.equal(result.candidates[0]?.logicalBytes, 7);
  for (const row of result.candidates.slice(1)) {
    assert.equal(row.git?.verified, false);
    assert.equal(row.logicalBytes, null);
  }
});

test("a disconnected local registration stays visible without probing beneath its missing device", (t) => {
  const home = temporaryFolder();
  const repo = repository(home);
  const volume = join(home, "offline");
  git(repo, "worktree", "add", "-q", "--detach", join(volume, "tree"));
  rmSync(volume, { recursive: true });
  const original = fs.lstatSync;
  const probes: string[] = [];
  const stub = t.mock.method(fs, "lstatSync", (path: string) => {
    if (path.startsWith(volume)) {
      probes.push(path);
      throw Object.assign(new Error("disconnected"), { code: "ENODEV" });
    }
    return original(path, { bigint: true, throwIfNoEntry: false });
  });
  syncBuiltinESMExports();
  try {
    const result = inventory(repo, [], home);
    assert.equal(result.candidates[0]?.git?.verified, true);
    assert.equal(result.candidates[1]?.git?.prunable, true);
    assert.equal(result.candidates[1].logicalBytes, null);
    assert.deepEqual(probes, [volume]);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
});

test("invalid public arguments fail before any filesystem inspection", (t) => {
  const home = temporaryFolder();
  const repo = repository(home);
  const stub = t.mock.method(fs, "lstatSync", () => { throw new Error("unexpected scan"); });
  const open = t.mock.method(fs, "openSync", () => { throw new Error("unexpected read"); });
  syncBuiltinESMExports();
  try {
    for (const bad of ["", "relative"]) assert.throws(() => inventory(repo, [], bad));
    assert.throws(() => inventory(repo, Array.from({ length: 17 }, () => home), home));
    assert.throws(() => inventory(repo, ["relative"], home));
    for (const value of [NaN, Infinity, -1, 0, 0.5, Number.MAX_SAFE_INTEGER]) {
      assert.throws(() => inventory(repo, [], home, { milliseconds: value, entries: 10 }));
      assert.throws(() => inventory(repo, [], home, { milliseconds: 1000, entries: value }));
    }
    assert.equal(stub.mock.callCount() + open.mock.callCount(), 0);
  } finally {
    stub.mock.restore();
    open.mock.restore();
    syncBuiltinESMExports();
  }
});

test("inline worktree configuration in either config file is rejected before Git starts", (t) => {
  const home = temporaryFolder();
  const repo = repository(home);
  const stub = t.mock.method(childProcess, "execFileSync", () => { throw new Error("unexpected Git"); });
  syncBuiltinESMExports();
  try {
    for (const name of ["config.worktree", "config"]) {
      write(repo, { [".git/" + name]: "[core] WoRkTrEe = ../elsewhere\n" });
      assert.throws(() => inventory(repo, [], home));
      rmSync(join(repo, ".git", name));
    }
    assert.equal(stub.mock.callCount(), 0);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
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
