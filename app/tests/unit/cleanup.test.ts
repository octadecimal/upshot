import assert from "node:assert/strict";
import childProcess, { type ExecFileSyncOptions, spawn, spawnSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { once } from "node:events";
import fs, {
  chmodSync, copyFileSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, unlinkSync,
  utimesSync, writeFileSync,
} from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { test, type TestContext } from "node:test";

import { z } from "zod";

import { run } from "../../cli/index.ts";
import { openOwnershipLedger } from "../../server/routing/index.ts";
import { inventory } from "../../server/worktrees/index.ts";
import { Scan } from "../../server/worktrees/paths.ts";
import { commit, git, onlyWindows, repository, temporaryFolder, volumeJunction, write } from "./git-fixture.ts";

function fixture(files: Readonly<Record<string, string>> = {}) {
  assert.ok(!Object.keys(process.env).some(name => /^GIT_(DIR|INDEX_FILE|WORK_TREE|COMMON_DIR|OBJECT_DIRECTORY)$/i.test(name)));
  const home = temporaryFolder();
  assert.equal(dirname(home), realpathSync.native(tmpdir()));
  const repo = repository(home);
  const tree = join(home, "runs", "atlas", "task");
  git(repo, "worktree", "add", "-q", "-b", "task", tree);
  commit(tree, { ".gitignore": "target/\nnode_modules/\n.env\n", "change": "new", ...files });
  const head = git(tree, "rev-parse", "HEAD").trim();
  const candidate = inventory(repo, [], home).candidates.find(row => row.path === tree);
  assert.ok(candidate);
  const id = candidate.id;
  const identity = { owner: "worker", attempt: "first", route: null };
  const common = { task: "build", id, tree, branch: "refs/heads/task", head, authority: "original assignment", exclusive: true, ...identity };
  const request = (action: string, extra: object, target = id) => {
    const words = action === "apply" || action === "outputs"
      ? ["sweep", "--apply", target, ...(action === "outputs" ? ["--outputs-only"] : [])]
      : ["record", action];
    const input = { ...common, action, observedAt: Date.now(), ...extra };
    return { args: ["worktrees", ...words, "--repo", repo], options: { home, input: JSON.stringify(input) } };
  };
  const call = async (action: string, extra: object, expected = 0, target = id) => {
    const { args, options } = request(action, extra, target);
    const result = await run(args, options);
    assert.equal(result.code, expected, result.stderr || result.stdout);
    return result;
  };
  async function begin(at = head) {
    const result = await call("begin", { head: at, disposable: ["target", "node_modules"] });
    return z.object({ run: z.uuid() }).parse(JSON.parse(result.stdout));
  }
  function merge() {
    git(repo, "update-ref", "refs/remotes/origin/task", head);
    git(repo, "merge", "--squash", "task");
    git(repo, "commit", "-qm", "feat: integrate");
    const merge = git(repo, "rev-parse", "HEAD").trim();
    git(repo, "update-ref", "refs/remotes/origin/main", merge);
    git(repo, "update-ref", "-d", "refs/remotes/origin/task");
    return { pr: "fixture/1", mergedHead: head, pushedHead: head, merge, base: "refs/remotes/origin/main", fetched: merge,
      idle: true, processesExited: true, hostReleased: true, checked: [tree], treeReleased: true };
  }
  async function ready() {
    const run = await begin();
    write(tree, { "target/out": "hello" });
    await call("seal", { ...run, writersExited: true });
    const release = { ...run, pushedHead: head, pr: "fixture/1", writersExited: true };
    await call("release", release);
    return { ...run, ...merge() };
  }
  function detach() {
    renameSync(join(repo, ".git/worktrees/task"), join(home, "registration"));
    for (const name of [".git", ".gitignore", "change"]) unlinkSync(join(tree, name));
    rmSync(join(tree, "docs"), { recursive: true });
  }
  return { home, repo, tree, head, call, begin, merge, ready, identity, request, detach };
}

test("squash after upstream deletion removes one sealed tree and retains branch and shared store", async () => {
  const { home, tree, repo, head, call, begin, merge } = fixture();
  const run = await begin();
  write(home, { "store/package": "shared" });
  linkSync(join(home, "store/package"), join(tree, "node_modules/package"));
  symlinkSync(join(home, "store"), join(tree, "node_modules/link"), "junction");
  await call("seal", { ...run, writersExited: true });
  await call("release", { ...run, pushedHead: head, pr: "fixture/1", writersExited: true });
  const evidence = { ...run, ...merge() };
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
  assert.equal(git(repo, "rev-parse", "task").trim(), head);
  assert.equal(readFileSync(join(home, "store/package"), "utf8"), "shared");
  await call("apply", evidence);
});

test("pre-existing roots, unsealed runs, drift and substitution never authorize cleanup", async () => {
  const { home, tree, repo, call, begin, head, merge } = fixture();
  write(tree, { "target/private": "operator" });
  await call("begin", { disposable: ["target"] }, 1);
  renameSync(join(tree, "target"), join(home, "private"));
  const run = await begin();
  const seal = { ...run, writersExited: true };
  write(tree, { "target/file": "first" });
  await call("seal", seal);
  await call("reopen", seal);
  write(tree, { "target/file": "second" });
  await call("release", { ...seal, pushedHead: head, pr: "fixture/1" }, 1);
  await call("seal", seal);
  await call("release", { ...seal, pushedHead: head, pr: "fixture/1" });
  const evidence = { ...run, ...merge() };
  await call("apply", { ...evidence, observedAt: 1 }, 1);
  await call("apply", { ...evidence, mergedHead: "a".repeat(40) }, 1);
  await call("apply", { ...evidence, fetched: head }, 1);
  await call("apply", { ...evidence, hostReleased: false }, 1);
  git(repo, "worktree", "lock", tree);
  await call("apply", evidence, 1);
  git(repo, "worktree", "unlock", tree);
  write(tree, { "untracked": "keep" });
  await call("apply", evidence, 1);
  git(tree, "add", "untracked");
  await call("apply", evidence, 1);
  git(tree, "restore", "--staged", "untracked");
  unlinkSync(join(tree, "untracked"));
  write(tree, { ".env": "keep" });
  await call("apply", evidence, 1);
  assert.equal(readFileSync(join(tree, ".env"), "utf8"), "keep");
  unlinkSync(join(tree, ".env"));
  git(tree, "update-index", "--assume-unchanged", "change");
  await call("apply", evidence, 1);
  git(tree, "update-index", "--no-assume-unchanged", "change");
  const file = join(repo, ".git/upshot/cleanup", run.run + ".json");
  const original = readFileSync(file, "utf8");
  writeFileSync(file, original.replace('"released"', '"removing"'));
  await call("apply", evidence, 1);
  writeFileSync(file, original);
  renameSync(join(tree, "target"), join(tree, "saved"));
  symlinkSync(join(home, "private"), join(tree, "target"), "junction");
  renameSync(join(tree, "saved"), join(home, "saved"));
  await call("apply", evidence, 1);
  unlinkSync(join(tree, "target"));
  mkdirSync(join(tree, "target"));
  await call("apply", evidence, 1);
  renameSync(join(tree, "target"), join(home, "empty"));
  renameSync(join(home, "saved"), join(tree, "target"));
  write(tree, { "target/file": "edited" });
  await call("apply", evidence, 1);
  assert.equal(readFileSync(join(tree, "target/file"), "utf8"), "edited");
  assert.equal(readFileSync(join(home, "private/private"), "utf8"), "operator");
  commit(tree, { "change": "unpushed" });
  await call("apply", evidence, 1);
  assert.ok(existsSync(join(tree, "change")));
});

/** A ledger assignment on the fixture's commit, and a way to record other revisions of it. */
function assign(repo: string, head: string, pr: { id: string; head: string } | null) {
  const ledger = openOwnershipLedger(join(repo, ".git"));
  const revision = { commit: head, branch: "refs/heads/task", dirty: null, pr, design: null };
  const assignment = { id: "build", attemptId: "assigned", kind: "work", state: "started" } as const;
  const grant = { source: "original assignment", task: "build", kind: "work", scope: null, revision, constraints: [] } as const;
  const live = { revision, processesReconciled: true };
  const initial = ledger.change({ operation: "begin", owner: "worker", expected: null, assignment,
    authority: { ...grant, owner: "worker", operation: "begin" },
    live: { ...live, initialOwner: { owner: "worker", attempt: "assigned", source: "dispatch" } } });
  let route = { token: initial.token, attempt: "assigned" };
  const checkpoint = (next: typeof pr) => {
    const changed = { ...revision, pr: next };
    const { token } = ledger.change({ operation: "checkpoint", owner: "worker", expected: route.token, assignment,
      authority: { ...grant, revision: changed, owner: "worker", operation: "checkpoint" }, live: { ...live, revision: changed } });
    route = { ...route, token };
    return { route };
  };
  return { ledger, assignment, grant, live, route, checkpoint };
}

test("routed cleanup requires the reconciled ledger owner, grant and token", async () => {
  const { tree, repo, head, call, merge, identity } = fixture();
  const { ledger, assignment, grant, live, route } = assign(repo, head, { id: "fixture/1", head });
  await call("begin", { disposable: [] }, 1);
  const started = await call("begin", { route, disposable: [] });
  const { run } = z.object({ run: z.uuid() }).parse(JSON.parse(started.stdout));
  await call("seal", { run, route, writersExited: true });
  await call("release", { run, route, pushedHead: head, pr: "fixture/1", writersExited: true });
  const evidence = { run, ...merge() };
  const resumed = ledger.change({ operation: "resume", owner: "next", expected: route.token,
    assignment: { ...assignment, state: "completed" }, authority: { ...grant, owner: "next", operation: "resume" },
    live: { ...live, outgoing: { owner: "worker", attempt: "assigned", state: "stopped", source: "harness" } } });
  await call("apply", { ...evidence, route }, 1);
  const previous = { ...identity, route, source: "harness", childrenExited: true, state: "reconciled" };
  await call("apply", { ...evidence, owner: "next", attempt: "second", route: { ...route, token: resumed.token }, previous });
  assert.ok(!existsSync(tree));
});

test("a recorded pull request or head that differs stops release and cleanup, and an absent one does not", async () => {
  const { tree, repo, head, call, merge } = fixture();
  const { route, checkpoint } = assign(repo, head, null);
  const started = await call("begin", { route, disposable: ["target"] });
  const { run } = z.object({ run: z.uuid() }).parse(JSON.parse(started.stdout));
  write(tree, { "target/out": "keep" });
  await call("seal", { run, route, writersExited: true });
  const release = { run, pushedHead: head, pr: "fixture/1", writersExited: true };
  const evidence = { run, ...merge() };
  const { treeReleased, ...outputs } = { ...evidence, shellOnly: true, directSinceCreation: true };
  assert.ok(treeReleased);
  const conflicts = [{ id: "fixture/2", head }, { id: "fixture/1", head: "a".repeat(40) }];
  const refused = async (action: string, extra: object) => {
    for (const pr of conflicts) {
      const result = await call(action, { ...extra, ...checkpoint(pr) }, 1);
      assert.match(result.stderr, /records pull request/);
      assert.ok(result.stderr.includes(pr.id) && result.stderr.includes(pr.head));
    }
  };
  await refused("release", release);
  await call("release", { ...release, ...checkpoint(null) });
  await refused("outputs", outputs);
  await refused("apply", evidence);
  assert.equal(readFileSync(join(tree, "target/out"), "utf8"), "keep");
  await call("outputs", { ...outputs, ...checkpoint({ id: "fixture/1", head }) });
  await call("apply", { ...evidence, ...checkpoint(null) });
  assert.ok(!existsSync(tree));
});

test("an ownership identity file of another size is refused without being read", async t => {
  const { tree, repo, head, call } = fixture();
  const { route } = assign(repo, head, null);
  const file = join(repo, ".git/upshot/ownership/identity");
  const original = readFileSync(file, "utf8");
  const open = fs.openSync;
  const reads: string[] = [];
  const stub = t.mock.method(fs, "openSync", (path: string, flags: string, mode?: number) => { reads.push(path); return open(path, flags, mode); });
  syncBuiltinESMExports();
  try {
    for (const text of [original + " ".repeat(2 ** 21), ""]) {
      writeFileSync(file, text);
      const result = await call("begin", { route, disposable: ["target"] }, 1);
      assert.match(result.stderr, /Unexpected size of the ownership identity file/);
    }
    assert.ok(!reads.includes(file));
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(!existsSync(join(tree, "target")));
  writeFileSync(file, original);
  await call("begin", { route, disposable: ["target"] });
});

test("an identity file replaced after its check is neither read whole nor created again", async t => {
  const { tree, repo, head, call } = fixture();
  const { route } = assign(repo, head, null);
  const file = join(repo, ".git/upshot/ownership/identity");
  const original = readFileSync(file, "utf8");
  const { lstatSync: stat, readFileSync: read, readSync } = fs;
  let replace = (): void => undefined;
  let bytes = 0;
  const whole: string[] = [];
  const stubs = [
    t.mock.method(fs, "lstatSync", (path: string) => {
      const found = stat(path, { bigint: true, throwIfNoEntry: false });
      if (path === file) {
        const change = replace;
        replace = () => undefined;
        change();
      }
      return found;
    }),
    t.mock.method(fs, "readFileSync", (path: string, options: "utf8") => {
      if (path === file) whole.push(path);
      return read(path, options);
    }),
    t.mock.method(fs, "readSync", (fd: number, buffer: Buffer, offset?: number, length?: number, position?: number | null) => {
      const count = offset === undefined ? readSync(fd, buffer) : readSync(fd, buffer, offset, length ?? buffer.length, position ?? null);
      if (buffer.toString("latin1", 0, count).startsWith(original)) bytes += count;
      return count;
    }),
  ];
  syncBuiltinESMExports();
  try {
    replace = () => { unlinkSync(file); };
    await call("begin", { route, disposable: ["target"] }, 1);
    assert.ok(!existsSync(file));
    writeFileSync(file, original);
    replace = () => { writeFileSync(file, original + " ".repeat(2 ** 21)); };
    const result = await call("begin", { route, disposable: ["target"] }, 1);
    assert.match(result.stderr, /Invalid ownership ledger identity/);
    assert.ok(!whole.length && bytes <= 37);
  } finally {
    for (const stub of stubs) stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(!existsSync(join(tree, "target")));
});

/** Clocks that slow reads and removals move. Ten seconds on, a file written just before is no longer recently changed. */
function slow(t: TestContext, start = 10_000) {
  const { now } = Date;
  const monotonic = performance.now.bind(performance);
  const { openSync: open, unlinkSync: unlink } = fs;
  const never = (path: string) => !path;
  const state = { wall: start, elapsed: 0, cost: 301_000, events: Array<string>(), slowRead: never, slowUnlink: never,
    /** The output files a call read before its first unlink, and those it read later. */
    reads(tree: string) {
      const events = state.events.splice(0).filter(event => event.includes(join(tree, "target")));
      const first = events.findIndex(event => event.startsWith("unlink"));
      const files = (part: string[]) => part.filter(event => event.startsWith("read")).map(event => basename(event)).sort();
      return first < 0 ? [files(events), []] : [files(events.slice(0, first)), files(events.slice(first))];
    } };
  const stubs = [
    t.mock.method(Date, "now", () => now() + state.wall),
    t.mock.method(performance, "now", () => monotonic() + state.elapsed),
    t.mock.method(fs, "openSync", (path: string, flags: string, mode?: number) => {
      state.events.push("read " + path);
      if (state.slowRead(path)) state.wall += state.cost;
      return open(path, flags, mode);
    }),
    t.mock.method(fs, "unlinkSync", (path: string) => {
      unlink(path);
      state.events.push("unlink " + path);
      if (state.slowUnlink(path)) state.wall += state.cost;
    }),
  ];
  syncBuiltinESMExports();
  t.after(() => {
    for (const stub of stubs) stub.mock.restore();
    syncBuiltinESMExports();
  });
  return state;
}

/** One sealed and released run whose output holds a few files. */
async function sealed({ tree, head, begin, call, merge }: ReturnType<typeof fixture>, files = ["one", "two"]) {
  const { run } = await begin();
  for (const name of files) {
    write(tree, { ["target/" + name]: name });
    utimesSync(join(tree, "target", name), 1_700_000_000, 1_700_000_000);
  }
  utimesSync(join(tree, "target"), 1_700_000_000, 1_700_000_000);
  await call("seal", { run, writersExited: true });
  await call("release", { run, pushedHead: head, pr: "fixture/1", writersExited: true });
  return { run, ...merge() };
}

test("file checks that outlast the window finish with fresh observations and are repeated before each unlink", async t => {
  const setup = fixture();
  const { tree, repo, call } = setup;
  const evidence = await sealed(setup);
  const one = join(tree, "target", "one");
  const state = slow(t);
  state.slowRead = path => path === one;
  const first = await call("apply", evidence, 1);
  assert.match(first.stderr, /Refresh local, host and process observations\. The file checks are saved for the next call\./);
  assert.deepEqual(state.reads(tree), [["one", "two"], []]);
  assert.ok(existsSync(one) && git(repo, "worktree", "list").includes("[task]"));
  await call("apply", { ...evidence, observedAt: Date.now() - 300_001 }, 1);
  assert.ok(existsSync(one));
  state.slowRead = () => false;
  state.events.length = 0;
  await call("apply", evidence);
  const [before, after] = state.reads(tree);
  assert.equal(before?.length, 1, "Only the file that goes first is read before the first unlink.");
  assert.equal(after?.length, 1);
  assert.ok(!existsSync(tree));
  assert.deepEqual(readdirSync(join(repo, ".git/upshot/cleanup")).filter(name => name.startsWith(evidence.run)), [evidence.run + ".json"]);
});

test("a tree that takes several windows to read loses some files on every call until it is gone", async t => {
  const setup = fixture();
  const { tree, call } = setup;
  const evidence = await sealed(setup, ["1", "2", "3", "4", "5"]);
  const state = slow(t);
  state.cost = 120_000;
  state.slowRead = path => dirname(path) === join(tree, "target");
  for (const left of [5, 3, 1]) {
    const result = await call("apply", evidence, 1);
    assert.match(result.stderr, /Refresh local, host and process observations/);
    assert.equal(readdirSync(join(tree, "target")).length, left);
  }
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

for (const begun of [false, true]) test("a write that no file time shows is found before its unlink" + (begun ? ", also after removal began" : ""), async t => {
  const setup = fixture();
  const { tree, repo, call } = setup;
  const evidence = await sealed(setup, ["1", "2", "3"]);
  const state = slow(t);
  state.cost = 160_000;
  state.slowRead = path => dirname(path) === join(tree, "target");
  await call("apply", evidence, 1);
  if (begun) await call("apply", evidence, 1);
  state.slowRead = () => false;
  const left = readdirSync(join(tree, "target"));
  assert.equal(left.length, begun ? 2 : 3);
  const changed = join(tree, "target", left.at(-1) ?? "");
  // A write through a memory map can leave every time as it was.
  const { ctimeNs, mtimeNs } = lstatSync(changed, { bigint: true });
  writeFileSync(changed, "!");
  const stat = fs.lstatSync;
  const stub = t.mock.method(fs, "lstatSync", (path: string) => {
    const found = stat(path, { bigint: true, throwIfNoEntry: false });
    return found && path === changed ? Object.assign(found, { ctimeNs, mtimeNs }) : found;
  });
  syncBuiltinESMExports();
  try {
    for (let repeat = 0; repeat < 2; repeat++) {
      const result = await call("apply", evidence, 1);
      assert.match(result.stderr, /changed output/);
      assert.equal(readFileSync(changed, "utf8"), "!");
    }
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
});

test("a write during the last read of a file keeps it, also when its modification time is put back", async t => {
  const setup = fixture();
  const { tree, call } = setup;
  const evidence = await sealed(setup);
  const state = slow(t);
  state.slowRead = path => path === join(tree, "target", "one");
  await call("apply", evidence, 1);
  let opened = "";
  let changed = "";
  state.slowRead = path => {
    opened = path;
    return false;
  };
  const read = fs.readSync;
  const stub = t.mock.method(fs, "readSync", (fd: number, buffer: NodeJS.ArrayBufferView, offset?: number, length?: number, position?: number | null) => {
    const count = offset === undefined || length === undefined ? read(fd, buffer) : read(fd, buffer, offset, length, position ?? null);
    if (!count && !changed && dirname(opened) === join(tree, "target")) {
      changed = opened;
      writeFileSync(changed, "NEW");
      utimesSync(changed, 1_700_000_000, 1_700_000_000);
    }
    return count;
  });
  syncBuiltinESMExports();
  try {
    const result = await call("apply", evidence, 1);
    assert.ok(changed);
    assert.ok(result.stderr.includes("Output changed: " + changed), result.stderr);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(readFileSync(changed, "utf8"), "NEW");
});

test("saved file checks never cover a changed file, and damaged ones are not used", async t => {
  const setup = fixture();
  const { tree, repo, call } = setup;
  const evidence = await sealed(setup);
  const [one, two] = [join(tree, "target", "one"), join(tree, "target", "two")];
  const state = slow(t);
  state.slowRead = path => path === one;
  await call("apply", evidence, 1);
  state.slowRead = () => false;
  const before = lstatSync(two, { bigint: true });
  const rewrite = (text: string) => {
    writeFileSync(two, text);
    utimesSync(two, 1_700_000_000, 1_700_000_000);
    const after = lstatSync(two, { bigint: true });
    assert.deepEqual([after.ino, after.size, after.mtimeNs], [before.ino, before.size, before.mtimeNs]);
  };
  rewrite("TWO");
  state.events.length = 0;
  const changed = await call("apply", evidence, 1);
  assert.match(changed.stderr, /changed output/);
  assert.deepEqual(state.reads(tree), [["two"], []]);
  assert.equal(readFileSync(two, "utf8"), "TWO");
  rewrite("two");
  const saved = join(repo, ".git/upshot/cleanup", evidence.run + ".checked");
  writeFileSync(saved, readFileSync(saved, "utf8").replace(/[0-9a-f]{64}/, "0".repeat(64)));
  await call("apply", evidence);
  assert.deepEqual(state.reads(tree), [["one", "two"], []]);
});

test("the message says how many file checks were saved", async t => {
  const setup = fixture();
  const { tree, repo, call } = setup;
  const evidence = await sealed(setup);
  // By this clock both files changed after the call began.
  const state = slow(t, -60_000);
  let reads = 0;
  const slowAt = (turn: number) => {
    reads = 0;
    state.slowRead = path => dirname(path) === join(tree, "target") && ++reads === turn;
  };
  slowAt(2);
  const none = await call("apply", evidence, 1);
  assert.match(none.stderr, /No file checks are saved/);
  assert.ok(!existsSync(join(repo, ".git/upshot/cleanup", evidence.run + ".checked")));
  state.wall = -60_000;
  slowAt(1);
  const some = await call("apply", evidence, 1);
  assert.match(some.stderr, /Some file checks are saved/);
  state.slowRead = () => false;
  state.events.length = 0;
  await call("apply", evidence);
  assert.equal(state.reads(tree).flat().length, 2);
});

test("a clock set back while the files are read does not extend the window", async t => {
  const setup = fixture();
  const { tree, call } = setup;
  const evidence = await sealed(setup);
  const state = slow(t);
  state.slowRead = path => {
    if (path === join(tree, "target", "one")) state.elapsed += 301_000;
    return false;
  };
  const result = await call("apply", evidence, 1);
  assert.match(result.stderr, /Refresh local, host and process observations/);
  assert.ok(existsSync(join(tree, "target", "one")));
});

for (const kind of ["checkout", "remnant"]) test("observations that expire after the outputs are gone keep the " + kind, async t => {
  const setup = fixture();
  const { tree, call, detach } = setup;
  const evidence = await sealed(setup);
  if (kind === "remnant") detach();
  const state = slow(t);
  const open = fs.opendirSync;
  let expired = false;
  const stub = t.mock.method(fs, "opendirSync", (path: string) => {
    // The last look at the emptied checkout comes just before its removal.
    if (path === tree && !expired && !existsSync(join(tree, "target"))) {
      expired = true;
      state.wall += 301_000;
    }
    return open(path);
  });
  syncBuiltinESMExports();
  try {
    const result = await call("apply", evidence, 1);
    assert.ok(expired);
    assert.match(result.stderr, /Refresh local, host and process observations/);
    assert.ok(existsSync(tree) && existsSync(join(tree, ".git")) === (kind === "checkout"));
    await call("apply", evidence);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(!existsSync(tree));
});

/** Lets the observations expire at one chosen folder listing or metadata read. A test has one slow clock: a second would outlive it. */
function expiring(t: TestContext, state = slow(t)) {
  const { opendirSync: open, lstatSync: stat } = fs;
  const at = { list: (path: string) => !path, stat: (path: string) => !path, expired: 0 };
  const expire = (when: boolean) => {
    if (!when) return;
    at.expired++;
    state.wall += 301_000;
  };
  const stubs = [
    t.mock.method(fs, "opendirSync", (path: string) => {
      expire(at.list(path));
      return open(path);
    }),
    t.mock.method(fs, "lstatSync", (path: string) => {
      expire(at.stat(path));
      return stat(path, { bigint: true, throwIfNoEntry: false });
    }),
  ];
  syncBuiltinESMExports();
  t.after(() => {
    for (const stub of stubs) stub.mock.restore();
    syncBuiltinESMExports();
  });
  return at;
}

const successor = {
  owner: "next", attempt: "second",
  previous: { owner: "worker", attempt: "first", route: null, source: "session", childrenExited: true, state: "session-exited" },
};

for (const action of ["apply", "outputs"]) test("observations that expire in the last look before " + action + " record no intent or owner", async t => {
  const setup = fixture();
  const { tree, repo, call } = setup;
  const { treeReleased, ...evidence } = await sealed(setup);
  const input = action === "apply" ? { ...evidence, treeReleased, ...successor } : { ...evidence, shellOnly: true, directSinceCreation: true };
  const journal = join(repo, ".git/upshot/cleanup", evidence.run + ".json");
  const before = readFileSync(journal, "utf8");
  const at = expiring(t);
  let looks = 0;
  at.list = path => path === tree && ++looks === 2;
  const result = await call(action, input, 1);
  assert.equal(at.expired, 1);
  assert.match(result.stderr, /Refresh local, host and process observations/);
  assert.equal(readFileSync(journal, "utf8"), before);
  assert.equal(readdirSync(join(tree, "target")).length, 2);
  // The recorded owner is still the first one.
  await call("apply", { ...evidence, treeReleased });
  assert.ok(!existsSync(tree));
});

test("observations that expire in the last look after an output-only cleanup do not complete it", async t => {
  const setup = fixture();
  const { tree, repo, call } = setup;
  const { treeReleased, ...evidence } = await sealed(setup);
  assert.ok(treeReleased);
  const outputs = { ...evidence, shellOnly: true, directSinceCreation: true };
  const journal = join(repo, ".git/upshot/cleanup", evidence.run + ".json");
  const at = expiring(t);
  let looks = 0;
  at.list = path => path === tree && ++looks === 2;
  assert.match((await call("outputs", outputs, 1)).stderr, /file checks are saved/);
  at.list = path => path === tree && at.expired === 1 && !existsSync(join(tree, "target"));
  // Neither the call that removes the last output nor a repeat has file checks left to save.
  for (const expired of [2, 3]) {
    const result = await call("outputs", outputs, 1);
    assert.equal(at.expired, expired);
    assert.doesNotMatch(result.stderr, /saved/);
    assert.match(readFileSync(journal, "utf8"), /"phase":"outputs"/);
    looks = 0;
    at.list = path => path === tree && ++looks === 2;
  }
  at.list = () => false;
  await call("outputs", outputs);
  assert.match(readFileSync(journal, "utf8"), /"phase":"empty"/);
});

for (const action of ["apply", "outputs"]) test("records that " + action + " could not delete at the end are gone after a repeat, with no new file checks", async t => {
  const setup = fixture();
  const { tree, repo, call } = setup;
  const { treeReleased, ...evidence } = await sealed(setup);
  const input = action === "apply" ? { ...evidence, treeReleased } : { ...evidence, shellOnly: true, directSinceCreation: true };
  const state = slow(t);
  const unlink = fs.unlinkSync;
  const stub = t.mock.method(fs, "unlinkSync", (path: string) => {
    if (!path.endsWith(".manifest")) { unlink(path); return; }
    state.wall += 301_000;
    throw Object.assign(new Error("busy"), { code: "EBUSY" });
  });
  syncBuiltinESMExports();
  try {
    const result = await call(action, input, 1);
    assert.match(result.stderr, /busy/);
    assert.doesNotMatch(result.stderr, /saved/);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(!existsSync(join(tree, "target")));
  const records = () => readdirSync(join(repo, ".git/upshot/cleanup")).filter(name => name.startsWith(evidence.run)).sort();
  assert.deepEqual(records(), ["json", "manifest", ...(action === "apply" ? ["tracked"] : [])].map(kind => evidence.run + "." + kind));
  await call(action, input);
  assert.deepEqual(records(), [evidence.run + ".json"]);
});

test("observations that expire while a missing checkout is searched for record no completion or owner", async t => {
  const { tree, repo, call, evidence, state } = await stopped(t);
  rmSync(tree, { recursive: true });
  const journal = join(repo, ".git/upshot/cleanup", evidence.run + ".json");
  const before = readFileSync(journal, "utf8");
  const at = expiring(t, state);
  at.list = path => path === dirname(tree) && !at.expired;
  const result = await call("apply", { ...evidence, ...successor }, 1);
  assert.equal(at.expired, 1);
  assert.match(result.stderr, /Refresh local, host and process observations/);
  assert.equal(readFileSync(journal, "utf8"), before);
  await call("apply", evidence);
  assert.match(readFileSync(journal, "utf8"), /"phase":"done"/);
});

test("observations that expire while the checkout is verified record nothing", async t => {
  const { tree, repo, head, call } = fixture();
  const at = expiring(t);
  const folder = join(repo, ".git/upshot/cleanup");
  const records = () => readdirSync(folder).filter(name => /\.(?:json|manifest)$/.test(name)).map(name => readFileSync(join(folder, name), "utf8"));
  const late = async (action: string, extra: object) => {
    const before = existsSync(folder) ? records() : [];
    at.expired = 0;
    at.stat = path => path === join(repo, ".git/worktrees/task/BISECT_START") && !at.expired;
    const result = await call(action, extra, 1);
    assert.equal(at.expired, 1, action);
    assert.match(result.stderr, /Refresh local, host and process observations/, action);
    assert.deepEqual(records(), before, action);
    at.stat = () => false;
    return call(action, extra);
  };
  const begin = { disposable: ["target"] };
  const pending = late("begin", begin);
  const { run } = z.object({ run: z.uuid() }).parse(JSON.parse((await pending).stdout));
  write(tree, { "target/out": "hello" });
  await late("seal", { run, writersExited: true });
  await late("reopen", { run, writersExited: true });
  await call("seal", { run, writersExited: true });
  await late("release", { run, pushedHead: head, pr: "fixture/1", writersExited: true });
});

/** A removal that stopped after its first unlink, with the registration gone as well. */
async function stopped(t: TestContext, files?: string[]) {
  const setup = fixture();
  const { tree, repo, call, detach } = setup;
  const evidence = await sealed(setup, files);
  const state = slow(t);
  let removed = 0;
  state.slowUnlink = path => dirname(path) === join(tree, "target") && ++removed === 1;
  await call("apply", evidence, 1);
  detach();
  const journal = join(repo, ".git/upshot/cleanup", evidence.run + ".json");
  return { ...setup, evidence, state, phase: () => /"phase":"(\w+)"/.exec(readFileSync(journal, "utf8"))?.[1] };
}

test("a checkout moved aside after a stopped removal is named, not reported as done", async t => {
  const { home, tree, repo, call, evidence, phase } = await stopped(t);
  const moved = tree + ".removing-1";
  renameSync(tree, moved);
  const result = await call("apply", evidence, 1);
  const id = /The checkout moved to (.+)\. Give the original path and that one in checked, and use ID ([0-9a-f]{64})\./.exec(result.stderr);
  assert.equal(id?.[1], moved);
  assert.equal(phase(), "removing");
  assert.equal(readdirSync(join(moved, "target")).length, 1);
  const candidate = inventory(repo, [], home).candidates.find(row => row.path === moved);
  assert.ok(candidate);
  assert.equal(candidate.id, id[2]);
  // With its Git file back it is no plain remnant. A sweep names it, too.
  write(moved, { ".git": "gitdir: " + join(repo, ".git/worktrees/task") });
  const swept = inventory(repo, [], home);
  assert.ok(!swept.candidates.some(row => row.path === moved));
  assert.ok(swept.issues.some(issue => issue.includes(moved)));
  unlinkSync(join(moved, ".git"));
  const recovery = { ...evidence, checked: [tree, moved] };
  await call("apply", recovery, 0, candidate.id);
  assert.ok(!existsSync(moved));
  await call("apply", recovery, 0, candidate.id);
});

/** A removal that stopped again inside the renamed remnant, so the journal holds that path. */
async function stoppedTwice(t: TestContext) {
  const setup = await stopped(t, ["one", "two", "three"]);
  const { home, tree, repo, call, evidence, state } = setup;
  const first = tree + ".removing-1";
  const id = (path: string) => {
    const found = inventory(repo, [], home).candidates.find(row => row.path === path);
    assert.ok(found);
    return found.id;
  };
  renameSync(tree, first);
  const known = id(first);
  let removed = 0;
  state.slowUnlink = path => dirname(path) === join(first, "target") && ++removed === 1;
  await call("apply", { ...evidence, checked: [tree, first] }, 1, known);
  state.slowUnlink = () => false;
  assert.equal(readdirSync(join(first, "target")).length, 1);
  return { ...setup, first, id, known };
}

test("a remnant renamed back to its original path is removed there, with only that path", async t => {
  const { tree, call, evidence, first, known, phase } = await stoppedTwice(t);
  renameSync(first, tree);
  const named = await call("apply", { ...evidence, checked: [tree, first] }, 1, known);
  const expected = /The checkout is back at its original path\. Give only (.+) in checked, and use ID ([0-9a-f]{64})\./.exec(named.stderr);
  assert.equal(expected?.[1], tree, named.stderr);
  assert.equal(readdirSync(join(tree, "target")).length, 1);
  await call("apply", { ...evidence, checked: [tree] }, 0, expected[2]);
  assert.ok(!existsSync(tree));
  assert.equal(phase(), "done");
});

for (const kind of ["link", "folder"]) test("a " + kind + " in place of the recorded parent is refused before anything in it is looked at", async t => {
  const { home, tree, call, evidence, first, known, phase } = await stoppedTwice(t);
  const parent = dirname(tree);
  const elsewhere = join(home, "elsewhere");
  renameSync(first, tree);
  renameSync(parent, elsewhere);
  if (kind === "link") symlinkSync(elsewhere, parent, "junction");
  else {
    mkdirSync(parent);
    renameSync(join(elsewhere, basename(tree)), tree);
  }
  const touched: string[] = [];
  const open = fs.opendirSync;
  const stat = fs.lstatSync;
  const stubs = [
    t.mock.method(fs, "opendirSync", (path: string) => {
      touched.push(path);
      return open(path);
    }),
    t.mock.method(fs, "lstatSync", (path: string) => {
      if (path !== parent) touched.push(path);
      return stat(path, { bigint: true, throwIfNoEntry: false });
    }),
  ];
  syncBuiltinESMExports();
  try {
    const result = await call("apply", { ...evidence, checked: [tree, first] }, 1, known);
    const reason = kind === "link" ? "Linked directory or another file system: " + parent : "Parent or repository changed.";
    assert.ok(result.stderr.includes(reason), result.stderr);
    assert.deepEqual(touched.filter(path => path === parent || path.startsWith(join(parent, "/"))), []);
  } finally {
    for (const stub of stubs) stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(phase(), "removing");
  assert.equal(readdirSync(join(tree, "target")).length, 1);
});

test("a remnant renamed again after a second stop is removed only at its newest path", async t => {
  const { home, tree, call, evidence, phase, first, id, known } = await stoppedTwice(t);
  const second = tree + ".removing-2";
  renameSync(first, second);
  const named = await call("apply", { ...evidence, checked: [tree, first] }, 1, known);
  assert.ok(named.stderr.includes("The checkout moved to " + second + ". Give the original path and that one in checked, and use ID " + id(second) + "."));
  const recovery = { ...evidence, checked: [tree, second] };
  // Anything at the recorded path, or another folder at the new one, is no second rename.
  mkdirSync(first);
  const occupied = await call("apply", recovery, 1, id(second));
  assert.ok(occupied.stderr.includes("Recovery location changed. The last recorded path is " + first + "."));
  rmSync(first, { recursive: true });
  const target = id(second);
  renameSync(second, join(home, "remnant"));
  mkdirSync(second);
  assert.match((await call("apply", recovery, 1, target)).stderr, /Checkout identity changed/);
  rmSync(second, { recursive: true });
  assert.match((await call("apply", recovery, 1, target)).stderr, /Recovery location changed/);
  renameSync(join(home, "remnant"), second);
  assert.equal(phase(), "removing");
  assert.equal(readdirSync(join(second, "target")).length, 1);
  await call("apply", recovery, 0, target);
  assert.ok(!existsSync(second));
  assert.equal(phase(), "done");
});

test("a moved checkout is named only when one readable, unmounted folder can be it", async t => {
  const { home, tree, repo, call, evidence, phase } = await stopped(t);
  const moved = tree + ".removing-1";
  renameSync(tree, moved);
  const sibling = join(dirname(tree), "task.sibling");
  mkdirSync(sibling);
  const stat = fs.lstatSync;
  let mounted = "";
  let answer: (() => fs.BigIntStats | undefined) | undefined;
  const mount = t.mock.method(Scan.prototype, "mounted", (path: string) => path === mounted);
  const stub = t.mock.method(fs, "lstatSync", (path: string) => {
    return path === sibling && answer ? answer() : stat(path, { bigint: true, throwIfNoEntry: false });
  });
  syncBuiltinESMExports();
  const refused = async (reason: RegExp) => {
    const result = await call("apply", evidence, 1);
    assert.match(result.stderr, /Cannot rule out that the checkout moved within its folder/);
    assert.match(result.stderr, reason);
    assert.equal(phase(), "removing");
  };
  try {
    answer = () => stat(moved, { bigint: true });
    await refused(/More than one folder has its identity/);
    answer = () => { throw Object.assign(new Error("denied"), { code: "EACCES" }); };
    await refused(/denied/);
    answer = () => {
      const found = stat(sibling, { bigint: true });
      return Object.assign(found, { dev: found.dev + 1n });
    };
    await refused(/Unreadable or mounted/);
    answer = undefined;
    assert.ok(inventory(repo, [], home).candidates.some(row => row.path === moved));
    for (mounted of [moved, sibling]) {
      await refused(/Unreadable or mounted/);
      const swept = inventory(repo, [], home);
      assert.ok(!swept.complete && swept.issues.some(issue => issue.includes(mounted)), mounted);
    }
    mounted = "";
    assert.match((await call("apply", evidence, 1)).stderr, /The checkout moved to /);
  } finally {
    stub.mock.restore();
    mount.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(readdirSync(join(moved, "target")).length, 1);
});

test("a missing checkout is done only when everything beside it can be told apart from it", async t => {
  const { tree, call, evidence, phase } = await stopped(t);
  const { ino } = lstatSync(tree, { bigint: true });
  rmSync(tree, { recursive: true });
  const sibling = join(dirname(tree), "sibling");
  mkdirSync(sibling);
  const stat = fs.lstatSync;
  const known = stat(sibling, { bigint: true });
  const answers = [
    () => { throw Object.assign(new Error("denied"), { code: "EACCES" }); },
    () => undefined,
    () => Object.assign(stat(sibling, { bigint: true }), { ino, birthtimeNs: 0n }),
  ];
  let answer: () => fs.BigIntStats | undefined = () => known;
  const stub = t.mock.method(fs, "lstatSync", (path: string) => path === sibling ? answer() : stat(path, { bigint: true, throwIfNoEntry: false }));
  syncBuiltinESMExports();
  try {
    for (answer of answers) {
      const result = await call("apply", evidence, 1);
      assert.match(result.stderr, /Cannot rule out that the checkout moved within its folder/);
      assert.equal(phase(), "removing");
    }
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  await call("apply", evidence);
  assert.equal(phase(), "done");
});

test("removal stops when observations expire, then continues only with fresh ones", async t => {
  const setup = fixture();
  const { tree, call } = setup;
  const { treeReleased, ...evidence } = await sealed(setup);
  assert.ok(treeReleased);
  const outputs = { ...evidence, shellOnly: true, directSinceCreation: true };
  const state = slow(t);
  let gone = "";
  state.slowUnlink = path => {
    if (gone || dirname(path) !== join(tree, "target")) return false;
    gone = path;
    return true;
  };
  const first = await call("outputs", outputs, 1);
  assert.match(first.stderr, /Refresh local, host and process observations/);
  assert.equal(readdirSync(join(tree, "target")).length, 1);
  writeFileSync(gone, "operator");
  await call("outputs", outputs, 1);
  assert.equal(readFileSync(gone, "utf8"), "operator");
  unlinkSync(gone);
  await call("outputs", outputs);
  assert.ok(!existsSync(join(tree, "target")));
  await call("apply", { ...evidence, treeReleased });
  assert.ok(!existsSync(tree));
});

test("saved file checks do not outlive a change of owner", async t => {
  const { tree, repo, head, call, merge, identity } = fixture();
  const { ledger, assignment, grant, live, route } = assign(repo, head, null);
  const started = await call("begin", { route, disposable: ["target"] });
  const { run } = z.object({ run: z.uuid() }).parse(JSON.parse(started.stdout));
  const one = join(tree, "target", "one");
  write(tree, { "target/one": "first" });
  await call("seal", { run, route, writersExited: true });
  await call("release", { run, route, pushedHead: head, pr: "fixture/1", writersExited: true });
  const evidence = { run, route, ...merge() };
  const state = slow(t);
  state.slowRead = path => path === one;
  await call("apply", evidence, 1);
  state.slowRead = () => false;
  const resumed = ledger.change({ operation: "resume", owner: "next", expected: route.token,
    assignment: { ...assignment, state: "completed" }, authority: { ...grant, owner: "next", operation: "resume" },
    live: { ...live, outgoing: { owner: "worker", attempt: "assigned", state: "stopped", source: "harness" } } });
  const refused = await call("apply", evidence, 1);
  assert.match(refused.stderr, /Reconcile the active assignment/);
  assert.ok(existsSync(one));
  const previous = { ...identity, route, source: "harness", childrenExited: true, state: "reconciled" };
  await call("apply", { ...evidence, owner: "next", attempt: "second", route: { ...route, token: resumed.token }, previous });
  assert.ok(!existsSync(tree));
});

test("output-only retains Git, then full retry requires complete tracked content and registration", async () => {
  const { tree, repo, ready, call } = fixture();
  const evidence = await ready();
  const { treeReleased, ...rest } = evidence;
  assert.ok(treeReleased);
  await call("outputs", { ...rest, shellOnly: true, directSinceCreation: true });
  assert.ok(!existsSync(join(tree, "target")));
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
  unlinkSync(join(tree, "change"));
  await call("apply", evidence, 1);
  git(tree, "restore", "change");
  const marker = readFileSync(join(tree, ".git"));
  unlinkSync(join(tree, ".git"));
  await call("apply", evidence, 1);
  writeFileSync(join(tree, ".git"), marker);
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("recorded parent finds a renamed remnant, refuses reuse and recovers only after release", async () => {
  const { home, tree, repo, ready, call, detach } = fixture();
  const evidence = await ready();
  detach();
  const moved = tree + ".renamed";
  renameSync(tree, moved);
  const candidate = inventory(repo, [], home).candidates.find(row => row.path === moved);
  assert.ok(candidate);
  const recovery = { ...evidence, checked: [tree, moved] };
  write(tree, { "operator": "keep" });
  await call("apply", recovery, 1, candidate.id);
  assert.ok(existsSync(join(tree, "operator")));
  renameSync(tree, join(home, "operator"));
  await call("apply", recovery, 0, candidate.id);
  assert.ok(!existsSync(moved));
  await call("apply", recovery, 0, candidate.id);
});

test("a missing parent, an unreadable sibling and a damaged record leave other remnant searches working", async t => {
  const { home, tree, repo, head, begin, call, detach } = fixture();
  await begin();
  const gone = join(home, "gone", "atlas");
  const lost = join(gone, "lost");
  git(repo, "worktree", "add", "-q", "-b", "lost", lost, head);
  const other = inventory(repo, [], home).candidates.find(row => row.path === lost);
  assert.ok(other);
  await call("begin", { id: other.id, tree: lost, branch: "refs/heads/lost", task: "other", disposable: [] });
  rmSync(gone, { recursive: true });
  git(repo, "worktree", "prune");
  detach();
  const moved = tree + ".renamed";
  renameSync(tree, moved);
  const sibling = join(dirname(tree), "a sibling");
  mkdirSync(sibling);
  const damaged = join(repo, ".git/upshot/cleanup", "damaged.json");
  writeFileSync(damaged, "{}");
  const original = fs.lstatSync;
  const stub = t.mock.method(fs, "lstatSync", (path: string) => {
    if (path === sibling) throw Object.assign(new Error("denied"), { code: "EACCES" });
    return original(path, { bigint: true, throwIfNoEntry: false });
  });
  syncBuiltinESMExports();
  try {
    const result = inventory(repo, [], home);
    assert.ok(result.candidates.some(row => row.path === moved && row.state === "unverified"));
    assert.equal(result.complete, false);
    assert.equal(result.issues.length, 3);
    for (const path of [gone, sibling, damaged]) assert.ok(result.issues.some(issue => issue.includes(path)), path);
    const bounded = inventory(repo, [], home, { entries: 5, milliseconds: 10_000 });
    assert.match(bounded.issues.join("\n"), /limit/);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
});

/** A file system that reports no creation time and gives a new directory the inode of a removed one. */
function reuse(t: TestContext, affected: (path: string) => boolean, inodes: ReadonlyMap<string, bigint> = new Map()) {
  const { lstatSync: original, fstatSync: opened } = fs;
  // An open file reports the same as its path.
  const known = new Map<bigint, bigint>();
  const stubs = [
    t.mock.method(fs, "lstatSync", (path: string) => {
      const stat = original(path, { bigint: true, throwIfNoEntry: false });
      if (stat && affected(path)) {
        const ino = inodes.get(path) ?? stat.ino;
        known.set(stat.ino, ino);
        stat.birthtimeNs = 0n;
        stat.ino = ino;
      }
      return stat;
    }),
    t.mock.method(fs, "fstatSync", (file: number) => {
      const stat = opened(file, { bigint: true });
      const ino = known.get(stat.ino);
      return ino === undefined ? stat : Object.assign(stat, { ino, birthtimeNs: 0n });
    }),
  ];
  syncBuiltinESMExports();
  const restore = () => {
    for (const stub of stubs) stub.mock.restore();
    syncBuiltinESMExports();
  };
  t.after(restore);
  return restore;
}

test("a replacement that reuses an inode survives when the file system reports no creation time", async t => {
  const { home, tree, repo, head, call, merge } = fixture();
  const started = await call("begin", { disposable: [] });
  const { run } = z.object({ run: z.uuid() }).parse(JSON.parse(started.stdout));
  await call("seal", { run, writersExited: true });
  await call("release", { run, pushedHead: head, pr: "fixture/1", writersExited: true });
  const evidence = { run, ...merge() };
  const admin = join(repo, ".git/worktrees/task");
  const inodes = new Map([tree, admin].map(path => [path, lstatSync(path, { bigint: true }).ino]));
  // An older version recorded these identities without a creation time.
  const folder = join(repo, ".git/upshot/cleanup");
  const file = join(folder, run + ".json");
  const { data } = z.object({ data: z.looseObject({}) }).parse(JSON.parse(readFileSync(file, "utf8")));
  for (const name of ["common", "parent", "checkout", "admin"]) data[name] = z.string().parse(data[name]).replace(/\/\d+$/, "/0");
  const mac = createHmac("sha256", readFileSync(join(folder, "key"), "utf8")).update(JSON.stringify(data)).digest("hex");
  const current = readFileSync(file, "utf8");
  writeFileSync(file, JSON.stringify({ data, mac }));
  git(repo, "worktree", "remove", tree);
  git(repo, "worktree", "add", "-q", tree, "task");
  const restore = reuse(t, path => path.startsWith(home), inodes);
  const result = await call("apply", evidence, 1);
  assert.match(result.stderr, /no reliable identity/);
  assert.ok(existsSync(join(tree, "change")));
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
  await call("begin", { disposable: ["target"] }, 1);
  assert.ok(!existsSync(join(tree, "target")));
  const inspected = inventory(repo, [], home);
  assert.ok(inspected.complete && inspected.candidates.some(row => row.path === tree && row.git?.verified));
  restore();
  // The replacement has another creation time, and the older record has none.
  await call("apply", evidence, 1);
  writeFileSync(file, current);
  await call("apply", evidence, 1);
  assert.ok(existsSync(join(tree, "change")));
});

test("recording refuses folders without a creation time before it creates anything, and a sweep still works", async t => {
  const { home, tree, repo, head, call } = fixture();
  const admin = join(repo, ".git");
  const without = async (path: string, action: string, extra: object) => {
    const restore = reuse(t, each => each === path);
    const result = await call(action, extra, 1);
    assert.match(result.stderr, /no reliable identity/, path);
    assert.ok(result.stderr.includes(path), path);
    assert.ok(inventory(repo, [], home).complete, path);
    restore();
  };
  for (const path of [admin, dirname(tree), tree]) {
    await without(path, "begin", { disposable: ["target"] });
    assert.ok(!existsSync(join(admin, "upshot")) && !existsSync(join(tree, "target")), path);
  }
  mkdirSync(join(admin, "upshot"));
  await without(join(admin, "upshot"), "begin", { disposable: ["target"] });
  assert.deepEqual(readdirSync(join(admin, "upshot")), []);
  const { run } = z.object({ run: z.uuid() }).parse(JSON.parse((await call("begin", { disposable: ["target"] })).stdout));
  const release = { run, pushedHead: head, pr: "fixture/1", writersExited: true };
  const folder = join(admin, "upshot", "cleanup");
  await without(folder, "seal", { run, writersExited: true });
  await call("seal", { run, writersExited: true });
  await without(folder, "reopen", { run, writersExited: true });
  await without(folder, "release", release);
  await call("release", release);
});

test("an output without a creation time is refused and named", async t => {
  const setup = fixture();
  const { tree, call } = setup;
  const evidence = await sealed(setup);
  const two = join(tree, "target", "two");
  const restore = reuse(t, path => path === two);
  const result = await call("apply", evidence, 1);
  assert.match(result.stderr, /no reliable identity[^"]*two/);
  assert.equal(readFileSync(two, "utf8"), "two");
  restore();
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("original path recovers and a newer run at that path survives replay", async () => {
  const { tree, repo, ready, call, detach, begin } = fixture();
  const evidence = await ready();
  detach();
  await call("apply", evidence);
  git(repo, "worktree", "add", "-q", tree, "task");
  await begin();
  await call("apply", evidence, 1);
  assert.ok(existsSync(join(tree, ".git")));
});

test("host rename without release protects the remaining files", async () => {
  const { home, tree, repo, begin, merge, call, detach } = fixture();
  const run = await begin();
  const evidence = { ...run, ...merge() };
  detach();
  const moved = tree + ".removing-1";
  renameSync(tree, moved);
  const candidate = inventory(repo, [], home).candidates.find(row => row.path === moved);
  assert.ok(candidate);
  await call("apply", { ...evidence, checked: [tree, moved] }, 1, candidate.id);
  assert.ok(existsSync(join(moved, "target")));
});

const command = pathToFileURL(join(import.meta.dirname, "../../cli/index.ts")).href;
type Request = ReturnType<ReturnType<typeof fixture>["request"]>;
function child(request: Request, interrupt = "") {
  return ["--input-type=module", "-e", String.raw`
    import fs from "node:fs";
    import cp from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    ${interrupt}
    syncBuiltinESMExports();
    const { run } = await import(${JSON.stringify(command)});
    const { args, options } = ${JSON.stringify(request)};
    const result = await run(args, options);
    if (result.code) console.error(result.stderr);
    process.exitCode = result.code;
  `];
}
function crash(request: Request, interruption: string) {
  const result = spawnSync(process.execPath, child(request, interruption), { encoding: "utf8", windowsHide: true, timeout: 60_000 });
  assert.equal(result.status, 73, result.stderr);
}

test("death during capture never publishes a seal", async () => {
  const { tree, begin, request, head, call } = fixture();
  const run = await begin();
  write(tree, { "target/output": "keep" });
  crash(request("seal", { ...run, writersExited: true }), 'const write = fs.writeFileSync; fs.writeFileSync = (fd,...args) => { if(typeof fd === "number") process.exit(73); return write(fd,...args); };');
  await call("release", { ...run, writersExited: true, pushedHead: head, pr: "fixture/1" }, 1);
  assert.ok(existsSync(join(tree, "target/output")));
});

for (const next of ["outputs", "apply"]) test("output-only cleanup stopped after its first unlink finishes with " + next, async () => {
  const setup = fixture();
  const { tree, repo, request, call } = setup;
  const { treeReleased, ...evidence } = await sealed(setup);
  assert.ok(treeReleased);
  const outputs = { ...evidence, shellOnly: true, directSinceCreation: true };
  crash(request("outputs", outputs), 'const unlink = fs.unlinkSync; fs.unlinkSync = path => { unlink(path); if(path.includes("target")) process.exit(73); };');
  const [left, ...others] = readdirSync(join(tree, "target"));
  assert.ok(left && !others.length && existsSync(join(tree, "change")));
  const kept = join(tree, "target", left);
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
  writeFileSync(kept, "edited");
  await call("outputs", outputs, 1);
  await call("apply", { ...evidence, treeReleased }, 1);
  assert.equal(readFileSync(kept, "utf8"), "edited");
  unlinkSync(kept);
  if (next === "outputs") {
    await call("outputs", outputs);
    assert.ok(!existsSync(join(tree, "target")) && existsSync(join(tree, "change")));
    await call("outputs", outputs);
  }
  await call("apply", { ...evidence, treeReleased });
  assert.ok(!existsSync(tree));
});

test("a terminated process is matched by ID and start time, so a reused ID proves nothing", async () => {
  const { tree, head, call, merge, request, identity } = fixture();
  const process = { pid: 4242, started: "2026-12-24T10:00:00.000Z" };
  const reused = { ...process, started: "2026-12-24T11:00:00.000Z" };
  const started = await call("begin", { process, disposable: ["target"] });
  const { run } = z.object({ run: z.uuid() }).parse(JSON.parse(started.stdout));
  write(tree, { "target/one": "first", "target/two": "second" });
  await call("seal", { run, process: reused, writersExited: true }, 1);
  await call("seal", { run, process, writersExited: true });
  await call("release", { run, process, pushedHead: head, pr: "fixture/1", writersExited: true });
  const evidence = { run, ...merge() };
  const previous = { ...identity, process, source: "process list", childrenExited: true, state: "process-terminated" };
  const second = { owner: "second", attempt: "two", process: reused };
  const others = [reused, { ...process, pid: 4243 }, undefined];
  for (const wrong of others.map(other => ({ ...previous, process: other }))) {
    await call("apply", { ...evidence, ...second, previous: wrong }, 1);
  }
  assert.ok(existsSync(join(tree, "target/one")));
  crash(request("apply", { ...evidence, ...second, previous }), 'const unlink = fs.unlinkSync; fs.unlinkSync = path => { unlink(path); if(path.includes("target")) process.exit(73); };');
  assert.equal(readdirSync(join(tree, "target")).length, 1);
  const third = { owner: "third", attempt: "three" };
  const outgoing = { ...previous, owner: "second", attempt: "two" };
  await call("apply", { ...evidence, ...third, previous: outgoing }, 1);
  assert.equal(readdirSync(join(tree, "target")).length, 1);
  await call("apply", { ...evidence, ...third, previous: { ...outgoing, process: reused } });
  assert.ok(!existsSync(tree));
});

test("a tracked symbolic link is named in the refusal, and it and its target survive", async () => {
  const { home, tree, repo, begin, call, merge } = fixture();
  write(home, { "outside": "keep" });
  const link = join(tree, "link");
  if (process.platform === "win32") {
    // Without link support Git checks a tracked link out as a file that holds the target.
    git(tree, "config", "core.symlinks", "false");
    writeFileSync(link, "../../../outside");
    const blob = git(tree, "hash-object", "-w", "link").trim();
    git(tree, "update-index", "--add", "--cacheinfo", "120000," + blob + ",link");
  } else {
    symlinkSync("../../../outside", link);
    git(tree, "add", "link");
  }
  git(tree, "commit", "-qm", "docs: link");
  const head = git(tree, "rev-parse", "HEAD").trim();
  assert.match(git(tree, "ls-files", "--stage", "link"), /^120000/);
  assert.equal(git(tree, "status", "--porcelain"), "");
  const run = { ...await begin(head), head };
  await call("seal", { ...run, writersExited: true });
  await call("release", { ...run, pushedHead: head, pr: "fixture/1", writersExited: true });
  const result = await call("apply", { ...run, ...merge(), mergedHead: head, pushedHead: head }, 1);
  assert.match(result.stderr, /Tracked symbolic link: link\. This checkout needs manual inspection/);
  assert.equal(readFileSync(link, "utf8"), process.platform === "win32" ? "../../../outside" : "keep");
  assert.equal(readFileSync(join(home, "outside"), "utf8"), "keep");
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
});

test("crashed claimant releases the OS lock but only one proven successor can finish", async () => {
  const { tree, ready, identity, request, call } = fixture();
  const evidence = await ready();
  const previous = { ...identity, state: "session-exited", source: "terminal", childrenExited: true };
  const claimant = { owner: "second", attempt: "two", route: null };
  crash(request("apply", { ...evidence, ...claimant, previous }), 'const unlink = fs.unlinkSync; fs.unlinkSync = path => { unlink(path); if(path.endsWith("out")) process.exit(73); };');
  assert.ok(!existsSync(join(tree, "target/out")));
  await call("apply", evidence, 1);
  const next = { ...previous, ...claimant };
  await call("apply", { ...evidence, previous: { ...next, childrenExited: false } }, 1);
  write(tree, { "target/new": "operator" });
  await call("apply", { ...evidence, previous: next }, 1);
  assert.ok(existsSync(join(tree, "target/new")));
  unlinkSync(join(tree, "target/new"));
  const results = await Promise.all(["three", "four"].map(async owner => {
    const contender = spawn(process.execPath, child(request("apply", { ...evidence, owner, attempt: owner, previous: next })), { windowsHide: true });
    return z.number().parse((await once(contender, "exit"))[0]);
  }));
  assert.deepEqual(results.sort(), [0, 1]);
  assert.ok(!existsSync(tree));
});

for (const point of ["before", "after"]) test("resume " + point + " ordinary Git removal", async () => {
  const { tree, ready, request, call } = fixture();
  const evidence = await ready();
  crash(request("apply", evidence), 'const git = cp.execFileSync; cp.execFileSync = (cmd, args, opts) => { const removing = args.includes("remove"); if(removing && ' + JSON.stringify(point === "before") + ') process.exit(73); const result = git(cmd,args,opts); if(removing) process.exit(73); return result; };');
  assert.equal(existsSync(tree), point === "before");
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

type Launch = (program: string, args: string[], options: ExecFileSyncOptions) => string | Buffer;
/** Run something in place of `git worktree remove`, and every other program as it is. */
async function removing(t: TestContext, replacement: (start: Launch, ...call: Parameters<Launch>) => ReturnType<Launch>, run: () => Promise<unknown>) {
  const start: Launch = childProcess.execFileSync;
  const stub = t.mock.method(childProcess, "execFileSync", (...call: Parameters<Launch>) =>
    call[1].includes("remove") ? replacement(start, ...call) : start(...call));
  syncBuiltinESMExports();
  try {
    await run();
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
}

test("Git may take longer to remove a checkout than a dashboard read may take", async t => {
  const { tree, repo, ready, call } = fixture();
  const evidence = await ready();
  const late = "setTimeout(() => { process.exitCode = require('node:child_process').spawnSync(process.argv[1], process.argv.slice(2)).status; }, 3500)";
  await removing(t, (start, program, args, options) => start(process.execPath, ["-e", late, program, ...args], options), () => call("apply", evidence));
  assert.ok(!existsSync(tree));
  assert.ok(!git(repo, "worktree", "list").includes("[task]"));
});

/** The entries that Git removed before something killed it. It removes the registration last. */
const interruptions: Record<string, string[]> = {
  "after the Git file": [".git"],
  "after a tracked file": ["change"],
  "inside a folder": ["docs/plans/sync.md"],
  "with one file left": [".git", ".gitignore", "docs"],
  "after the last file": [".git", ".gitignore", "change", "docs"],
  "before the registration was removed": [""],
};
async function interrupted(t: TestContext, gone: string[], files?: Record<string, string>, prepare?: (tree: string) => void) {
  const setup = fixture(files);
  const { tree, repo, ready, call } = setup;
  prepare?.(tree);
  const evidence = await ready();
  let message = "";
  await removing(t, () => {
    for (const name of gone) rmSync(join(tree, name), { recursive: true });
    throw Object.assign(new Error("Killed"), { signal: "SIGKILL", stderr: "" });
  }, async () => { message = (await call("apply", evidence, 1)).stderr; });
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
  const report: unknown = JSON.parse(message.slice(message.indexOf(" Inspect ") + 9));
  const { details: [checkout], git: rows } = z.object({
    details: z.array(z.object({ path: z.string(), absent: z.boolean().optional(), entries: z.array(z.string()).optional() })).length(1),
    git: z.array(z.object({ branchRef: z.string() })).length(1),
  }).parse(report);
  assert.ok(checkout && rows[0]?.branchRef === "refs/heads/task");
  return { ...setup, evidence, message, checkout };
}

for (const [point, gone] of Object.entries(interruptions)) test("a Git removal stopped " + point + " is reported, and a repeat finishes it", async t => {
  const { home, tree, repo, head, call, evidence, message, checkout } = await interrupted(t, gone);
  assert.match(message, /Git did not finish removing the checkout \(SIGKILL\)\./);
  assert.deepEqual(checkout.entries?.sort(), existsSync(tree) ? readdirSync(tree).sort() : undefined);
  assert.equal(checkout.absent, existsSync(tree) ? undefined : true);
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
  assert.ok(!git(repo, "worktree", "list").includes("[task]"));
  assert.equal(git(repo, "rev-parse", "task").trim(), head);
  assert.deepEqual(readdirSync(join(repo, ".git/upshot/cleanup")).filter(name => name.startsWith(evidence.run)), [evidence.run + ".json"]);
  assert.deepEqual(readdirSync(dirname(tree)), []);
  assert.ok(existsSync(join(home, "atlas/docs/plans.md")));
  await call("apply", evidence);
});

test("after a stopped Git removal anything that Git did not have to remove stops the repeat", async t => {
  const { home, tree, repo, call, evidence } = await interrupted(t, [".git", "docs/plans.md"]);
  const file = join(tree, "change");
  const { atime, mtime } = lstatSync(file);
  const kept = async (reason: RegExp, extra = {}) => {
    const before = readdirSync(tree, { recursive: true });
    const result = await call("apply", { ...evidence, ...extra }, 1);
    assert.match(result.stderr, reason);
    assert.deepEqual(readdirSync(tree, { recursive: true }), before);
  };
  write(tree, { "mine": "keep" });
  await kept(/Unexpected or changed entry: .+mine/);
  unlinkSync(join(tree, "mine"));
  write(tree, { "target/out": "hello" });
  await kept(/Unexpected or changed entry: .+target/);
  rmSync(join(tree, "target"), { recursive: true });
  // A restored file can be somebody's new work, whatever it holds.
  write(tree, { "docs/plans.md": "mine" });
  await kept(/Unexpected or changed entry: .+plans\.md/);
  unlinkSync(join(tree, "docs/plans.md"));
  git(repo, "worktree", "lock", tree);
  await kept(/unlocked/);
  git(repo, "worktree", "unlock", tree);
  write(repo, { ".git/worktrees/task/MERGE_HEAD": evidence.merge });
  await kept(/Unresolved Git state/);
  unlinkSync(join(repo, ".git/worktrees/task/MERGE_HEAD"));
  await kept(/Refresh/, { observedAt: 1 });
  const index = join(repo, ".git/worktrees/task/index");
  copyFileSync(index, join(home, "index"));
  write(home, { "new": "only staged" });
  const blob = git(repo, "hash-object", "-w", join(home, "new")).trim();
  git(join(repo, ".git/worktrees/task"), "update-index", "--cacheinfo", "100644," + blob + ",change");
  await kept(/Staged changes/);
  copyFileSync(join(home, "index"), index);
  const record = join(repo, ".git/upshot/cleanup", evidence.run + ".tracked");
  const saved = readFileSync(record, "utf8");
  writeFileSync(record, saved.replace("change", "chance"));
  await kept(/Expected a unique/);
  writeFileSync(record, saved);
  copyFileSync(file, join(home, "copy"));
  writeFileSync(file, "NEW");
  utimesSync(file, atime, mtime);
  await kept(/Unexpected or changed entry: .+change/);
  unlinkSync(file);
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

/** Hide every time that a change of this file moved, as after a write through a memory map or within one tick of a coarse clock. */
function freeze(t: TestContext, file: string) {
  const { ctimeNs, mtimeNs } = lstatSync(file, { bigint: true });
  const stat = fs.lstatSync;
  const stub = t.mock.method(fs, "lstatSync", (path: string) => {
    const found = stat(path, { bigint: true, throwIfNoEntry: false });
    return found && path === file ? Object.assign(found, { ctimeNs, mtimeNs }) : found;
  });
  syncBuiltinESMExports();
  t.after(() => { stub.mock.restore(); syncBuiltinESMExports(); });
}

/**
 * Swap a file or its folder just before each open of the file, and back once it is open. The folder that holds the
 * replaced one keeps the time that `sealed` gave it, so nothing but the open file shows the swap.
 */
async function swapped(t: TestContext, file: string, replaced: string, substitute: () => void, run: () => Promise<unknown>) {
  const open = fs.openSync;
  const aside = join(dirname(dirname(replaced)), basename(replaced) + "-aside");
  let count = 0;
  const stub = t.mock.method(fs, "openSync", (path: string, flags: string | number, mode?: number) => {
    if (path !== file) return open(path, flags, mode);
    count++;
    renameSync(replaced, aside);
    substitute();
    try {
      return open(path, flags, mode);
    } finally {
      unlinkSync(replaced);
      renameSync(aside, replaced);
      utimesSync(dirname(replaced), 1_700_000_000, 1_700_000_000);
    }
  });
  syncBuiltinESMExports();
  try {
    await run();
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(count, "The file was never opened.");
}

const replacedReason = /Replaced or changed before it could be read: .+one/;

test("a file read through a link that took the place of its folder is not sealed", async t => {
  const { home, tree, repo, begin, call } = fixture();
  const { run } = await begin();
  write(tree, { "target/sub/one": "mine" });
  write(home, { "outside/one": "none" });
  const folder = join(tree, "target/sub");
  const one = join(folder, "one");
  utimesSync(join(tree, "target"), 1_700_000_000, 1_700_000_000);
  await swapped(t, one, folder, () => { symlinkSync(join(home, "outside"), folder, "junction"); },
    async () => { assert.match((await call("seal", { run, writersExited: true }, 1)).stderr, replacedReason); });
  assert.match(readFileSync(join(repo, ".git/upshot/cleanup", run + ".json"), "utf8"), /"phase":"capturing"/);
  assert.deepEqual(readdirSync(join(repo, ".git/upshot/cleanup")).filter(name => name.endsWith(".tmp")), []);
  assert.equal(readFileSync(one, "utf8"), "mine");
  assert.equal(readFileSync(join(home, "outside/one"), "utf8"), "none");
});

test("a file that is replaced while it is opened stops the check before a removal and the last read", async t => {
  const setup = fixture();
  const { home, tree, repo, call } = setup;
  const evidence = await sealed(setup, ["sub/one"]);
  const folder = join(tree, "target/sub");
  const one = join(folder, "one");
  // The sealed content, so that only the identity of the open file differs.
  write(home, { "outside/one": "sub/one" });
  const refused = async () => {
    let message = "";
    await swapped(t, one, folder, () => { symlinkSync(join(home, "outside"), folder, "junction"); },
      async () => { message = (await call("apply", evidence, 1)).stderr; });
    assert.match(message, replacedReason);
    assert.equal(readFileSync(one, "utf8"), "sub/one");
    assert.equal(readFileSync(join(home, "outside/one"), "utf8"), "sub/one");
    assert.ok(git(repo, "worktree", "list").includes("[task]"));
  };
  await refused();
  const state = slow(t);
  state.slowRead = path => path === one;
  assert.match((await call("apply", evidence, 1)).stderr, /The file checks are saved/);
  state.slowRead = () => false;
  // With saved checks the only read of this call is the one just before the unlink.
  await refused();
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
  assert.equal(readFileSync(join(home, "outside/one"), "utf8"), "sub/one");
});

test("a symbolic link that takes the place of an output is not followed", async t => {
  const { home, tree, begin, call } = fixture();
  const { run } = await begin();
  const one = join(tree, "target/one");
  write(tree, { "target/one": "mine" });
  write(home, { "outside": "none" });
  utimesSync(join(tree, "target"), 1_700_000_000, 1_700_000_000);
  try {
    symlinkSync(join(home, "outside"), join(home, "probe"), "file");
  } catch (error) {
    if (process.platform !== "win32") throw error;
    t.skip("This Windows account may not create symbolic links.");
    return;
  }
  // Elsewhere the link leads to the very file that it replaced, so only the refusal to follow it can tell.
  const lead = process.platform === "win32" ? join(home, "outside") : join(tree, "one-aside");
  await swapped(t, one, one, () => { symlinkSync(lead, one, "file"); },
    async () => { assert.match((await call("seal", { run, writersExited: true }, 1)).stderr, replacedReason); });
  assert.equal(readFileSync(one, "utf8"), "mine");
  assert.equal(readFileSync(join(home, "outside"), "utf8"), "none");
});

/** Code for a child that finds a pipe where it opens this file. Windows has none in a folder, but a link can lead to one. */
function pipe(file: string) {
  const isWindows = process.platform === "win32";
  const name = isWindows ? String.raw`\\.\pipe\upshot-` + randomUUID() : file;
  return `const [file, name] = ${JSON.stringify([file, name])};
    const { createServer } = await import("node:net");
    const server = createServer().unref();
    if (${String(isWindows)}) await new Promise(done => { server.listen(name, done); });
    const open = fs.openSync;
    fs.openSync = (path, ...rest) => {
      if (path !== file) return open(path, ...rest);
      if (!server.listening && !fs.existsSync(file + "-aside")) {
        fs.renameSync(file, file + "-aside");
        cp.execFileSync("mkfifo", [file]);
      }
      return open(name, ...rest);
    };`;
}

test("a pipe that takes the place of an output is refused without waiting for it", async () => {
  const setup = fixture();
  const { tree, repo, request } = setup;
  const evidence = await sealed(setup, ["sub/one"]);
  const one = join(tree, "target/sub/one");
  const result = spawnSync(process.execPath, child(request("apply", evidence), pipe(one)), { encoding: "utf8", windowsHide: true, timeout: 30_000 });
  assert.equal(result.error, undefined, "The command waited for the pipe.");
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, replacedReason);
  assert.equal(readFileSync(process.platform === "win32" ? one : one + "-aside", "utf8"), "sub/one");
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
});

test("a pipe or another file in place of the checkout's Git file is neither waited for nor read", async t => {
  const setup = fixture();
  const { home, tree, repo, call, request } = setup;
  const evidence = await sealed(setup);
  const file = join(tree, ".git");
  const pointer = readFileSync(file, "utf8");
  copyFileSync(file, join(home, "outside"));
  await swapped(t, file, file, () => { linkSync(join(home, "outside"), file); }, () => call("apply", evidence, 1));
  assert.equal(readFileSync(file, "utf8"), pointer);
  const result = spawnSync(process.execPath, child(request("apply", evidence), pipe(file)), { encoding: "utf8", windowsHide: true, timeout: 30_000 });
  assert.equal(result.error, undefined, "The command waited for the pipe.");
  assert.equal(result.status, 1, result.stderr);
  assert.equal(readFileSync(process.platform === "win32" ? file : file + "-aside", "utf8"), pointer);
  assert.ok(existsSync(join(tree, "target/one")) && git(repo, "worktree", "list").includes("[task]"));
});

for (const change of ["grows", "shrinks"]) test("a file that " + change + " while it is read is refused without reading on", async t => {
  const { tree, begin, call } = fixture();
  const { run } = await begin();
  write(tree, { "target/one": "mine" });
  const one = join(tree, "target/one");
  const { openSync: open, readSync: read } = fs;
  let opened = -1;
  let reads = 0;
  const stubs = [
    t.mock.method(fs, "openSync", (path: string, flags: string | number, mode?: number) => {
      const file = open(path, flags, mode);
      if (path === one) opened = file;
      return file;
    }),
    t.mock.method(fs, "readSync", (file: number, buffer: Buffer, offset?: number, length?: number, position?: number | null) => {
      if (offset !== undefined) return read(file, buffer, offset, length ?? buffer.length, position ?? null);
      // Without a bound the growing file would never end.
      if (file === opened && ++reads < 50) fs.writeFileSync(one, change === "grows" ? "x" : "m", { flag: change === "grows" ? "a" : "w" });
      return read(file, buffer);
    }),
  ];
  syncBuiltinESMExports();
  try {
    assert.match((await call("seal", { run, writersExited: true }, 1)).stderr, replacedReason);
  } finally {
    for (const stub of stubs) stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(reads > 0 && reads < 3, String(reads));
});

/** Put a link in place of a folder at one moment and leave it there. The folder itself stays beside its parent. */
async function relinked(t: TestContext, folder: string, outside: string, method: "lstatSync" | "opendirSync", at: string, call: number, run: () => Promise<unknown>) {
  const aside = join(dirname(dirname(folder)), basename(folder) + "-aside");
  const { lstatSync: stat, opendirSync: list } = fs;
  let calls = 0;
  const swap = () => {
    renameSync(folder, aside);
    symlinkSync(outside, folder, "junction");
  };
  const stub = method === "opendirSync"
    ? t.mock.method(fs, method, (path: string) => {
      if (path === at && ++calls === call) swap();
      return list(path);
    })
    : t.mock.method(fs, method, (path: string) => {
      const found = stat(path, { bigint: true, throwIfNoEntry: false });
      if (path === at && ++calls === call) swap();
      return found;
    });
  syncBuiltinESMExports();
  try {
    await run();
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(calls >= call, "The folder was never swapped.");
  return aside;
}

test("a folder that a link replaces before its listing is sealed without reading anything through the link", async t => {
  const { home, tree, begin, call } = fixture();
  const { run } = await begin();
  write(tree, { "target/sub/one": "mine" });
  write(home, { "outside/one": "none" });
  const folder = join(tree, "target/sub");
  const open = fs.openSync;
  const opened: string[] = [];
  const stub = t.mock.method(fs, "openSync", (path: string, flags: string | number, mode?: number) => {
    opened.push(path);
    return open(path, flags, mode);
  });
  try {
    await relinked(t, folder, join(home, "outside"), "opendirSync", folder, 1,
      async () => { assert.match((await call("seal", { run, writersExited: true }, 1)).stderr, /Folder replaced: .+sub/); });
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(opened.filter(path => path.startsWith(folder)), []);
  assert.equal(readFileSync(join(home, "outside/one"), "utf8"), "none");
});

test("a file is not read when a link leads to the moved folder above its own", {
  skip: process.platform === "win32" && "Windows does not rename a folder while one below it is open.",
}, async t => {
  const { home, tree, begin, call } = fixture();
  const { run } = await begin();
  write(tree, { "target/sub/one": "mine" });
  const target = join(tree, "target");
  const one = join(target, "sub/one");
  const { lstatSync: stat, openSync: open, readSync: read } = fs;
  let opened = -1;
  let reads = 0;
  const stubs = [
    // The folder of the file is open by now. Its identity stays the same through the link.
    t.mock.method(fs, "lstatSync", (path: string) => {
      if (path === one && !existsSync(join(home, "saved"))) {
        renameSync(target, join(home, "saved"));
        symlinkSync(join(home, "saved"), target);
      }
      return stat(path, { bigint: true, throwIfNoEntry: false });
    }),
    t.mock.method(fs, "openSync", (path: string, flags: string | number, mode?: number) => {
      const file = open(path, flags, mode);
      if (path === one) opened = file;
      return file;
    }),
    t.mock.method(fs, "readSync", (file: number, buffer: Buffer, offset?: number, length?: number, position?: number | null) => {
      if (offset !== undefined) return read(file, buffer, offset, length ?? buffer.length, position ?? null);
      if (file === opened) reads++;
      return read(file, buffer);
    }),
  ];
  syncBuiltinESMExports();
  let message = "";
  try {
    message = (await call("seal", { run, writersExited: true }, 1)).stderr;
  } finally {
    for (const stub of stubs) stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(opened >= 0, "The file was never opened.");
  assert.equal(reads, 0);
  assert.match(message, /Folder replaced: .+sub/);
  assert.equal(readFileSync(join(home, "saved/sub/one"), "utf8"), "mine");
});

test("a folder that a link replaces just before an unlink loses nothing, in it or behind the link", async t => {
  const setup = fixture();
  const { home, tree, repo, call } = setup;
  const evidence = await sealed(setup, ["sub/one"]);
  write(home, { "outside/one": "none" });
  const folder = join(tree, "target/sub");
  // The first pass and the removal each look at the file before and after they read it.
  let message = "";
  const aside = await relinked(t, folder, join(home, "outside"), "lstatSync", join(folder, "one"), 4,
    async () => { message = (await call("apply", evidence, 1)).stderr; });
  assert.ok(existsSync(join(home, "outside/one")), "The file behind the link is gone.");
  assert.equal(readFileSync(join(aside, "one"), "utf8"), "sub/one");
  assert.match(message, /Folder replaced: .+sub/);
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
});

test("a tracked folder that a link replaces just before an unlink loses nothing after a stopped Git removal", async t => {
  const { home, tree, call, evidence } = await interrupted(t, [".git"], { "sub/one": "one" });
  write(home, { "outside/one": "none" });
  const folder = join(tree, "sub");
  // Two counts of what is left check the file once each, the removal checks it before and after its read, and each check looks twice.
  let message = "";
  const aside = await relinked(t, folder, join(home, "outside"), "lstatSync", join(folder, "one"), 8,
    async () => { message = (await call("apply", evidence, 1)).stderr; });
  assert.ok(existsSync(join(home, "outside/one")), "The file behind the link is gone.");
  assert.equal(readFileSync(join(aside, "one"), "utf8"), "one");
  assert.match(message, /Folder replaced: .+sub/);
});

test("a junction to a volume name is no folder of the outputs, when sealing or removing", onlyWindows, async () => {
  const setup = fixture();
  const { home, tree, repo, begin, call } = setup;
  const { run } = await begin();
  write(home, { "outside/one": "none" });
  const link = join(tree, "target/link");
  volumeJunction(join(home, "outside"), link);
  assert.ok(lstatSync(link).isDirectory(), "Windows shows it as a folder.");
  assert.match((await call("seal", { run, writersExited: true }, 1)).stderr, /Linked directory: .+link/);
  assert.equal(readFileSync(join(home, "outside/one"), "utf8"), "none");

  const other = fixture();
  const evidence = await sealed(other, ["sub/one"]);
  // Somebody moved the sealed folder out. Through the junction it still has its identity.
  const folder = join(other.tree, "target/sub");
  renameSync(folder, join(other.home, "saved"));
  volumeJunction(join(other.home, "saved"), folder);
  utimesSync(join(other.tree, "target"), 1_700_000_000, 1_700_000_000);
  assert.match((await other.call("apply", evidence, 1)).stderr, /Linked directory: .+sub/);
  assert.equal(readFileSync(join(other.home, "saved/one"), "utf8"), "sub/one");
  assert.ok(git(repo, "worktree", "list").includes("[task]") && existsSync(other.tree));
});

test("a junction to a volume name is no tracked folder, before or after a stopped Git removal", onlyWindows, async t => {
  const move = (home: string, tree: string) => {
    renameSync(join(tree, "sub"), join(home, "saved"));
    volumeJunction(join(home, "saved"), join(tree, "sub"));
  };
  const whole = fixture({ "sub/one": "one" });
  const released = await whole.ready();
  move(whole.home, whole.tree);
  await whole.call("apply", released, 1);
  assert.equal(readFileSync(join(whole.home, "saved/one"), "utf8"), "one");

  const { home, tree, call, evidence } = await interrupted(t, [".git"], { "sub/one": "one" });
  move(home, tree);
  assert.match((await call("apply", evidence, 1)).stderr, /Linked directory: .+sub/);
  assert.equal(readFileSync(join(home, "saved/one"), "utf8"), "one");
});

test("link targets that are not UTF-8 are told apart", { skip: process.platform === "win32" && "Node.js cannot create such a link on Windows." }, async t => {
  const setup = fixture();
  const { tree, head, begin, call, merge } = setup;
  const { run } = await begin();
  const link = join(tree, "target/link");
  const target = (byte: number) => Buffer.from([0x2e, 0x2f, byte]);
  const point = (byte: number) => {
    symlinkSync(target(byte), link);
    utimesSync(join(tree, "target"), 1_700_000_000, 1_700_000_000);
  };
  point(0xfe);
  await call("seal", { run, writersExited: true });
  await call("release", { run, pushedHead: head, pr: "fixture/1", writersExited: true });
  const evidence = { run, ...merge() };
  const before = lstatSync(link, { bigint: true });
  unlinkSync(link);
  point(0xff);
  // Hide every other sign of the new link.
  const stat = fs.lstatSync;
  const stub = t.mock.method(fs, "lstatSync", (path: string) => path === link ? before : stat(path, { bigint: true, throwIfNoEntry: false }));
  syncBuiltinESMExports();
  try {
    assert.match((await call("apply", evidence, 1)).stderr, /Unexpected or changed output: .+link/);
    assert.deepEqual(fs.readlinkSync(link, "buffer"), target(0xff));
    unlinkSync(link);
    point(0xfe);
    await call("apply", evidence);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(!existsSync(tree));
});

test("a tracked file read through a link does not stand in for changed work after a stopped Git removal", async t => {
  const { home, tree, call, evidence } = await interrupted(t, [".git"], { "sub/one": "one" });
  const folder = join(tree, "sub");
  const one = join(folder, "one");
  freeze(t, one);
  writeFileSync(one, "NEW");
  write(home, { "outside/one": "one" });
  await swapped(t, one, folder, () => { symlinkSync(join(home, "outside"), folder, "junction"); },
    async () => { assert.match((await call("apply", evidence, 1)).stderr, replacedReason); });
  assert.equal(readFileSync(one, "utf8"), "NEW");
  assert.equal(readFileSync(join(home, "outside/one"), "utf8"), "one");
  writeFileSync(one, "one");
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("a write that no file time shows is found before a repeat deletes the tracked file", async t => {
  const { home, tree, call, evidence } = await interrupted(t, [".git"]);
  const file = join(tree, "change");
  freeze(t, file);
  writeFileSync(file, "NEW");
  for (let repeat = 0; repeat < 2; repeat++) {
    const result = await call("apply", evidence, 1);
    assert.match(result.stderr, /Not the committed content.+change/);
    assert.equal(readFileSync(file, "utf8"), "NEW");
  }
  writeFileSync(file, "new");
  linkSync(file, join(home, "second"));
  assert.match((await call("apply", evidence, 1)).stderr, /Unexpected or changed entry: .+change/);
  unlinkSync(join(home, "second"));
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("a repeat knows committed content with other line endings, and names a file that Git converted otherwise", async t => {
  const { tree, repo, call, evidence } = await interrupted(t, [".git"], {
    ".gitattributes": "crlf text eol=crlf\nraw -text\nident ident\n",
    // The first pair lies across two reads, and the last character is no line ending.
    "crlf": "a".repeat(2 ** 20 - 1) + "\r\nb\r\nc\r", "raw": "a\r\nb\n", "ident": "$Id$\n",
  }, checkout => {
    unlinkSync(join(checkout, "ident"));
    git(checkout, "checkout", "-q", "--", "ident");
    assert.match(readFileSync(join(checkout, "ident"), "utf8"), /\$Id: /);
  });
  assert.equal(git(repo, "cat-file", "-s", "task:crlf").trim(), String(2 ** 20 + 4));
  assert.match((await call("apply", evidence, 1)).stderr, /Not the committed content.+ident/);
  assert.ok(existsSync(join(tree, "ident")));
  unlinkSync(join(tree, "ident"));
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("a repeat knows committed content in a repository with SHA-256", async t => {
  process.env["GIT_DEFAULT_HASH"] = "sha256";
  t.after(() => { delete process.env["GIT_DEFAULT_HASH"]; });
  const { tree, head, call, evidence } = await interrupted(t, ["docs"]);
  assert.equal(head.length, 64);
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("a Git that hangs is ended after one hour, which the message says, and a repeat finishes", async t => {
  const { tree, ready, call } = fixture();
  const evidence = await ready();
  await removing(t, (start, _program, _args, options) => {
    assert.equal(options.timeout, 3_600_000);
    return start(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { ...options, timeout: 200 });
  }, async () => { assert.match((await call("apply", evidence, 1)).stderr, /Git did not finish removing the checkout \(it reached the limit of one hour\)/); });
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

const lists = (repo: string) => readdirSync(join(repo, ".git/upshot/cleanup")).filter(name => name.includes(".tracked"));

test("when Git never began, no list stays behind to explain a missing file", async t => {
  const { tree, repo, ready, call } = fixture();
  const evidence = await ready();
  const state = slow(t);
  state.slowRead = path => path.includes(".tracked");
  let began = false;
  await removing(t, start => { began = true; return start("no-such-program", [], {}); }, async () => {
    assert.match((await call("apply", evidence, 1)).stderr, /Refresh local, host and process observations/);
    assert.ok(!began);
    assert.deepEqual(lists(repo), []);
    state.slowRead = () => false;
    assert.match((await call("apply", evidence, 1)).stderr, /ENOENT/);
    assert.ok(began);
    assert.deepEqual(lists(repo), []);
  });
  unlinkSync(join(tree, "change"));
  assert.match((await call("apply", evidence, 1)).stderr, /Tracked files changed/);
  assert.ok(existsSync(join(tree, "docs/plans.md")));
});

for (const point of ["before", "after"]) test("a crash just " + point + " the list is in place, before Git begins, is recovered", async () => {
  const { tree, repo, ready, request, call } = fixture();
  const evidence = await ready();
  crash(request("apply", evidence), "const rename = fs.renameSync; fs.renameSync = (from, to) => { const last = to.endsWith('.tracked'); if (last && "
    + JSON.stringify(point === "before") + ") process.exit(73); rename(from, to); if (last) process.exit(73); };");
  assert.equal(lists(repo).includes(evidence.run + ".tracked"), point === "after");
  if (point === "before") {
    unlinkSync(join(tree, "change"));
    assert.match((await call("apply", evidence, 1)).stderr, /Tracked files changed/);
    git(tree, "checkout", "-q", "--", "change");
  }
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("a second command says that another one works in this repository", async t => {
  const { tree, ready, request, call } = fixture();
  const evidence = await ready();
  await removing(t, (start, ...launch) => {
    const second = spawnSync(process.execPath, child(request("apply", evidence)), { encoding: "utf8", windowsHide: true, timeout: 60_000 });
    assert.equal(second.status, 1);
    assert.match(second.stderr, /Another cleanup command is working in this repository\. Wait until it ends, then repeat\./);
    return start(...launch);
  }, () => call("apply", evidence));
  assert.ok(!existsSync(tree));
});

for (const point of ["the read", "the removal"]) test("observations that expire during " + point + " of a leftover file keep the rest, and a fresh repeat finishes", async t => {
  const { tree, call, evidence } = await interrupted(t, [".git"]);
  const state = slow(t);
  const files = () => readdirSync(tree, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).length;
  const before = files();
  let expired = 0;
  const once = (path: string) => path.startsWith(tree) && ++expired === 1;
  if (point === "the read") state.slowRead = once;
  else state.slowUnlink = once;
  const result = await call("apply", evidence, 1);
  assert.equal(expired, 1, "Nothing more is read or removed.");
  assert.match(result.stderr, /Refresh local, host and process observations\./);
  assert.equal(files(), point === "the read" ? before : before - 1);
  const touched = state.events.filter(event => event.includes(tree));
  assert.deepEqual(touched.map(event => event.split(" ")[0]), point === "the read" ? ["read"] : ["read", "unlink"]);
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("observations that expire just before the registration of a missing checkout is removed keep it", async t => {
  const { tree, repo, call, evidence } = await interrupted(t, [""]);
  const at = expiring(t);
  at.list = path => path === dirname(tree) && !at.expired;
  let removals = 0;
  await removing(t, (start, ...launch) => { removals++; return start(...launch); }, async () => {
    const result = await call("apply", evidence, 1);
    assert.equal(at.expired, 1);
    assert.match(result.stderr, /Refresh local, host and process observations\./);
    assert.equal(removals, 0);
    assert.ok(git(repo, "worktree", "list").includes("[task]"));
    await call("apply", evidence);
    assert.equal(removals, 1);
  });
  assert.ok(!git(repo, "worktree", "list").includes("[task]"));
});

for (const [what, gone] of [["leftover files", ".git"], ["a missing checkout", ""]] as const) test("a registration made again after a stopped Git removal is refused, with " + what, async t => {
  const { home, tree, repo, call, evidence } = await interrupted(t, [gone]);
  const admin = join(repo, ".git/worktrees/task");
  // The same path, branch, head and index, but another folder.
  cpSync(admin, join(home, "again"), { recursive: true });
  renameSync(admin, join(home, "original"));
  renameSync(join(home, "again"), admin);
  assert.ok(git(repo, "worktree", "list").includes("[task]"));
  const before = gone ? readdirSync(tree, { recursive: true }) : [];
  const result = await call("apply", evidence, 1);
  assert.match(result.stderr, /Registration changed\./);
  assert.ok(existsSync(join(admin, "HEAD")));
  assert.deepEqual(gone ? readdirSync(tree, { recursive: true }) : [], before);
  renameSync(admin, join(home, "again"));
  renameSync(join(home, "original"), admin);
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("a damaged, foreign or older list of tracked files explains nothing", async t => {
  const { tree, repo, call, evidence } = await interrupted(t, [".git", "docs/plans.md"]);
  const folder = join(repo, ".git/upshot/cleanup");
  const file = join(folder, evidence.run + ".tracked");
  const original = readFileSync(file, "utf8");
  const rows = original.split("\n").slice(0, -2).map(line => line + "\n").join("");
  const { data: { seal } } = z.object({ data: z.object({ seal: z.string() }) }).parse(JSON.parse(readFileSync(join(folder, evidence.run + ".json"), "utf8")));
  const list = (run: string, sealed: string) => rows + JSON.stringify(createHmac("sha256", readFileSync(join(folder, "key"), "utf8"))
    .update(["tracked", run, sealed, ""].join("\0")).update(rows).digest("hex")) + "\n";
  assert.equal(list(evidence.run, seal), original);
  const before = readdirSync(tree, { recursive: true });
  const wrong = {
    empty: "", cut: original.slice(0, -20), "without its signature": rows, "without a row": original.slice(original.indexOf("\n") + 1),
    edited: original.replace("change", "chance"), "of another run": list("00000000-0000-4000-8000-000000000000", seal), "of an older seal": list(evidence.run, "0".repeat(64)),
  };
  for (const [name, text] of Object.entries(wrong)) {
    writeFileSync(file, text);
    assert.match((await call("apply", evidence, 1)).stderr, /Expected a unique/, name);
    assert.deepEqual(readdirSync(tree, { recursive: true }), before, name);
  }
  writeFileSync(file, original);
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("a repeat stops when Git still works on what is left, and the next one finishes", async t => {
  const { tree, repo, call, evidence } = await interrupted(t, [".git"]);
  const unlink = fs.unlinkSync;
  let others = 0;
  const stub = t.mock.method(fs, "unlinkSync", (path: string) => {
    unlink(path);
    if (!path.startsWith(tree) || others++) return;
    for (const folder of [tree, join(repo, ".git/worktrees/task")]) rmSync(folder, { recursive: true });
  });
  syncBuiltinESMExports();
  try {
    assert.match((await call("apply", evidence, 1)).stderr, /disappeared during the check.+no Git process/);
    assert.ok(others);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
  assert.match((await call("apply", evidence)).stdout, /"phase":"done"/);
});

test("a repeat that starts Git again while the first one finishes reports it, and the next one is done", async t => {
  const { tree, repo, call, evidence } = await interrupted(t, []);
  await removing(t, (start, ...launch) => {
    for (const folder of [tree, join(repo, ".git/worktrees/task")]) rmSync(folder, { recursive: true });
    return start(...launch);
  }, async () => { assert.match((await call("apply", evidence, 1)).stderr, /Git did not finish removing the checkout \(.*is not a working tree/s); });
  assert.match((await call("apply", evidence)).stdout, /"phase":"done"/);
  assert.ok(existsSync(join(repo, "docs/plans.md")));
});

test("a checkout renamed after a stopped Git removal keeps its files and registration until it is back", async t => {
  const { tree, repo, call, evidence } = await interrupted(t, [".git"]);
  const moved = tree + ".removing-1";
  renameSync(tree, moved);
  const result = await call("apply", evidence, 1);
  assert.match(result.stderr, /The checkout moved to .+\.removing-1, but Git still has it at .+ Rename it back and repeat\./);
  assert.ok(existsSync(join(moved, "change")) && git(repo, "worktree", "list").includes("[task]"));
  renameSync(moved, tree);
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
});

test("a stopped Git removal after an output-only cleanup is finished, too", async t => {
  const { tree, ready, call } = fixture();
  const { treeReleased, ...evidence } = await ready();
  await call("outputs", { ...evidence, shellOnly: true, directSinceCreation: true });
  await removing(t, () => {
    unlinkSync(join(tree, ".git"));
    throw new Error("Killed");
  }, () => call("apply", { ...evidence, treeReleased }, 1));
  await call("apply", { ...evidence, treeReleased });
  assert.ok(!existsSync(tree));
});

test("a stopped Git removal that lost no file is verified in full again", async t => {
  const { tree, call, evidence } = await interrupted(t, []);
  let removals = 0;
  await removing(t, (start, ...launch) => { removals++; return start(...launch); }, () => call("apply", evidence));
  assert.equal(removals, 1);
  assert.ok(!existsSync(tree));
});

test("a file that Git cannot remove is named, and a repeat finishes once it can be", async () => {
  const { tree, repo, ready, call, head } = fixture();
  const evidence = await ready();
  const folder = join(tree, "docs");
  // Windows keeps a file that a program holds open. Elsewhere, only the folder's own rights keep one.
  const held = process.platform === "win32"
    ? spawn("powershell.exe", ["-NoProfile", "-Command", "$f = [IO.File]::Open($env:HELD, 'Open', 'Read', 'Read'); 'ready'; [Console]::In.ReadLine()"],
      { env: { ...process.env, HELD: join(folder, "plans.md") }, windowsHide: true })
    : null;
  if (held) await once(held.stdout, "data");
  else chmodSync(folder, 0o555);
  try {
    const result = await call("apply", evidence, 1);
    assert.match(result.stderr, /Git did not finish removing the checkout \(.*failed to delete/s);
    assert.ok(existsSync(join(folder, "plans.md")));
    assert.ok(!git(repo, "worktree", "list").includes("[task]"));
    await call("apply", evidence, 1);
    assert.ok(existsSync(join(folder, "plans.md")));
  } finally {
    if (held) {
      const ended = once(held, "exit");
      held.stdin.end("\n");
      await ended;
    } else chmodSync(folder, 0o755);
  }
  await call("apply", evidence);
  assert.ok(!existsSync(tree));
  assert.equal(git(repo, "rev-parse", "task").trim(), head);
});

test("Windows executable handle blocks unlink and preserves retry evidence", { skip: process.platform !== "win32" }, async () => {
  const { tree, begin, head, merge, call } = fixture();
  const run = await begin();
  const executable = join(tree, "target", "held.exe");
  copyFileSync(process.execPath, executable);
  await call("seal", { ...run, writersExited: true });
  await call("release", { ...run, pushedHead: head, pr: "fixture/1", writersExited: true });
  const evidence = { ...run, ...merge() };
  const held = spawn(executable, ["-e", "process.stdin.resume(); console.log('ready')"], { windowsHide: true });
  try {
    await once(held.stdout, "data");
    const result = await call("apply", evidence, 1);
    assert.match(result.stderr, /held\.exe/);
    assert.ok(existsSync(executable));
  } finally {
    const ended = once(held, "exit");
    held.stdin.end();
    await ended;
  }
  await call("apply", evidence);
});
