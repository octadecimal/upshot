import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs, { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { z } from "zod";

import { ActivityLog } from "../../server/activity/index.ts";
import { buildHubSection, readProject, readRegistrations, scan } from "../../server/builder/index.ts";
import { openDatabase } from "../../server/database/index.ts";
import { findCheckout, Inbox } from "../../server/inbox/index.ts";
import { openRegistry, publishObservation, readObservations, runDashboard } from "../../server/library/index.ts";
import { takeLock } from "../../server/lock/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { Codes, sentWith } from "../../server/t3-threads/codes.ts";
import { StartRecords } from "../../server/t3-threads/records.ts";
import { git, repository, temporaryFolder } from "./git-fixture.ts";
import { QUESTION } from "./inbox-fixture.ts";

const REGISTRY = pathToFileURL(join(import.meta.dirname, "../../server/library/registry.ts")).href;
const BUILDER = pathToFileURL(join(import.meta.dirname, "../../server/builder/index.ts")).href;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const now = Date.now();
const isWindows = process.platform === "win32";

function setUp(name = "atlas") {
  const home = temporaryFolder();
  const registry = openRegistry(home);
  const old = repository(home, name);
  git(old, "remote", "add", "origin", "https://github.com/acme/atlas.git");
  const project = registry.register(old, "Atlas");
  const fileOf = (id: string) => join(registry.store, "projects", `${id}.json`);
  const text = (id = project.id) => readFileSync(fileOf(id), "utf8");
  /** Moves the folder itself, as the person does. */
  const rename = (to: string, from = old) => {
    const folder = join(home, to);
    renameSync(from, folder);
    return folder;
  };
  return { home, registry, old, project, id: project.id, fileOf, text, rename };
}

const registration = z.object({ version: z.literal(1), id: z.string(), path: z.string(), name: z.string(), generation: z.uuid().optional() });

/** Runs `dashboard` as the command line does, in a home folder of its own. */
async function dashboard(home: string, ...args: string[]) {
  const before = [process.env["HOME"], process.env["USERPROFILE"]] as const;
  process.env["HOME"] = home;
  process.env["USERPROFILE"] = home;
  try {
    return await runDashboard(args);
  } finally {
    for (const [name, value] of [["HOME", before[0]], ["USERPROFILE", before[1]]] as const) {
      if (value === undefined) Reflect.deleteProperty(process.env, name);
      else process.env[name] = value;
    }
  }
}

test("a moved project keeps its ID, its generation and a record of each kind", () => {
  const { home, registry, old, project, id, text, rename } = setUp();
  const registered = registration.parse(JSON.parse(text()));
  const run = randomUUID();
  publishObservation(registry, { version: 1, projectId: id, runId: run, observedAt: now, assignments: [{ id: "backfill", attemptId: "a1", state: "started" }] }, now);
  registry.publishPull(id, { repository: "acme/atlas", number: 7, run, refs: ["sync/1"], published: now }, false);
  const sharing = registry.sharingProject(id);

  const folder = openPrivateFolder(home, { create: true });
  const database = openDatabase(folder.path);
  try {
    const inbox = new Inbox(database, () => now);
    const session = { id: randomUUID(), provider: "claude" as const };
    inbox.addSession(session, "key");
    inbox.ask(session, { ...QUESTION, projectId: id });
    const activity = new ActivityLog(database);
    const minute = 60_000;
    for (const at of [50, 49, 48, 47, 46]) activity.record(id, [{ taskId: "backfill", attemptId: "a1", at: now - at * minute }]);
    const press = randomUUID();
    const starts = new StartRecords(database);
    starts.begin({ press, project: id, title: "Build it", kind: "build", pressedAt: new Date(now).toISOString(), base: null }, undefined);
    starts.end(press, { state: "started", thread: "thread", environment: "this-pc" });
    const { lines } = new Codes(database).make({ action: "build", project: id, press, pressedAt: new Date(now).toISOString(), slice: "sync/1", repository: null, folder: old });
    const code = /Hub code: ([0-9a-f]{64})/.exec(lines)?.[1] ?? "";

    const to = rename("renamed");
    const moved = registry.move(id, to, true);
    assert.equal(moved.moved, true);
    assert.deepEqual(registry.list(), [{ ...project, path: to }], "only the path changes");
    assert.deepEqual(registration.parse(JSON.parse(text())), { ...registered, path: to });
    assert.deepEqual(readRegistrations(home), [{ id, name: "Atlas", path: to }], "the live page reads the same");

    // What a server does with a project that is not registered: it deletes the records.
    const isRegistered = (one: string) => registry.list().some((entry) => entry.id === one);
    inbox.forgetProjects(isRegistered);
    activity.keepOnly(registry.list().map((entry) => entry.id));
    starts.prune(isRegistered);
    new Codes(database).tidy(now, isRegistered);

    assert.equal(readObservations(registry.store, registry.list(), now).projects[0]?.assignments[0]?.id, "backfill");
    assert.deepEqual(registry.currentPulls(id, now).map(({ number }) => number), [7]);
    assert.deepEqual(registry.sharingProject(id), sharing);
    assert.equal(registry.inspectSharing(id, sharing.generation ?? ""), sharing.url);
    assert.equal(inbox.section().questions[0]?.projectId, id);
    assert.deepEqual([...activity.quietTasks(id, now).keys()], ["backfill"]);
    assert.equal(starts.list(id)[0]?.thread, "thread");
    const sent = sentWith(folder.path, code, now, isRegistered);
    assert.ok(sent?.action === "build");
    assert.equal(sent.folder, old, "a build code from before the move names the old folder");
    assert.equal(registry.resolve(to).project?.id, id);
    assert.equal(findCheckout(home, to).projectId, id);
    const { section } = readProject({ home, registration: { id, name: "Atlas", path: to }, now, fresh: true, known: [] });
    assert.ok(section.state === "available");
    assert.equal(section.tasks[0]?.id, "backfill");
    assert.equal(section.plans.length, 1);
  } finally {
    database.close();
  }
});

test("a move takes the old folder too, and moving back gives the ID that the folder's path has", () => {
  const { registry, old, id, rename } = setUp();
  const to = rename("renamed");
  assert.equal(registry.move(old, to, true).moved, true);
  assert.throws(() => registry.move(old, to, true), /not registered/);
  renameSync(to, old);
  registry.move(id, old, true);
  assert.deepEqual(registry.list().map(({ id, path }) => [id, path]), [[hash(old), old]]);
});

test("without --confirm the command says what older versions do, prints both folders and the origin, and changes nothing", async () => {
  const { home, old, id, text, rename } = setUp();
  const to = rename("renamed");
  git(to, "remote", "set-url", "origin", "https://someone:hunter2@github.com/acme/atlas.git?token=opensesame");
  const before = text();
  const looked = await dashboard(home, "move", id, to);
  assert.equal(looked.code, 2, "a script cannot take it for a move");
  assert.equal(text(), before);
  const words = looked.stdout + looked.stderr;
  assert.match(words, /older.*stop/is);
  assert.match(words, /--confirm/);
  assert.doesNotMatch(words, /hunter2|opensesame|someone/);
  const shown = { project: id, name: "Atlas", from: old, to, origin: "https://github.com/acme/atlas.git" };
  const { notice, ...printed } = z.looseObject({ notice: z.string() }).parse(JSON.parse(looked.stdout));
  assert.match(notice, /older/);
  assert.deepEqual(printed, { moved: false, ...shown });
  const done = await dashboard(home, "move", old, to, "--confirm");
  assert.equal(done.code, 0, done.stderr);
  assert.deepEqual(JSON.parse(done.stdout), { moved: true, ...shown });
  const again = await dashboard(home, "move", id, to, "--confirm");
  assert.equal(again.code, 2);
  assert.match(again.stderr, /already registered/);
  assert.equal((await dashboard(home, "move", id)).code, 2);
});

test("a copy is not a move, whatever the old folder's Git entry is", () => {
  const { home, registry, old, id, text } = setUp();
  const copy = join(home, "copy");
  cpSync(old, copy, { recursive: true });
  const before = text();
  assert.throws(() => registry.move(id, copy, true), /still holds a Git repository/);
  // A linked worktree has a file there. The folder is still a checkout, so nothing moved away from it for certain.
  rmSync(old, { recursive: true });
  git(copy, "worktree", "add", "-q", "-b", "topic", old);
  assert.throws(() => registry.move(id, copy, true), /still holds a Git repository/);
  assert.equal(text(), before);
  git(copy, "worktree", "remove", old);
  mkdirSync(old);
  writeFileSync(join(old, "left.txt"), "left over");
  assert.equal(registry.move(id, copy, true).moved, true, "an old folder without a repository is no copy");
});

test("a file where the old folder or its parent was is no copy, and an old folder that cannot be read is no proof of a move", (t) => {
  for (const place of ["the folder", "its parent"]) {
    const { home, registry, old, id } = setUp("work/atlas");
    const to = join(home, "renamed");
    renameSync(old, to);
    if (place === "its parent") rmSync(dirname(old), { recursive: true });
    writeFileSync(place === "its parent" ? dirname(old) : old, "a plain file");
    assert.equal(registry.move(id, to, true).moved, true, place);
  }
  const { registry, old, id, rename } = setUp();
  const to = rename("renamed");
  const { lstatSync } = fs;
  let code = "";
  t.mock.method(fs, "lstatSync", (...args: Parameters<typeof lstatSync>) => {
    if (args[0] === join(old, ".git")) throw Object.assign(new Error(code), { code });
    return lstatSync(...args);
  });
  syncBuiltinESMExports();
  try {
    for (code of ["ENOENT", "ENOTDIR"]) assert.equal(registry.move(id, to).project, id, code);
    for (code of ["EACCES", "EPERM", "EIO"]) assert.throws(() => registry.move(id, to, true), { code });
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.equal(registry.list()[0]?.path, old);
});

test("a new case of the same folder's name is a move", { skip: !isWindows && "Only Windows has one folder under both names" }, () => {
  const { home, registry, id, rename } = setUp("Atlas");
  const to = rename("atlas");
  assert.equal(registry.move(join(home, "Atlas"), to, true).moved, true);
  assert.deepEqual(registry.list().map(({ id, path }) => [id, path]), [[id, to]]);
  assert.equal(readRegistrations(home)[0]?.path, to);
});

test("the new folder has to be the root of a repository, and no linked worktree", () => {
  const { home, registry, id, text, rename } = setUp();
  const to = rename("renamed");
  const linked = join(home, "linked");
  git(to, "worktree", "add", "-q", "-b", "topic", linked);
  const plain = join(home, "plain");
  mkdirSync(plain);
  const before = text();
  for (const [folder, why] of [
    [plain, /local Git repository root/], [join(to, "docs"), /local Git repository root/], [join(home, "gone"), /local Git repository root/],
    [linked, /linked worktree/],
  ] as const) assert.throws(() => registry.move(id, folder, true), why, folder);
  assert.equal(text(), before);
});

test("a folder that is registered, or shares its Git folder with another registration, is refused until that one is removed", () => {
  const { home, registry, id, text, rename } = setUp();
  const other = registry.register(repository(home, "grove"), "Grove");
  const linked = join(home, "linked");
  git(join(home, "atlas"), "worktree", "add", "-q", "-b", "topic", linked);
  const own = registry.register(linked, "Topic");
  const to = rename("renamed");
  const before = text();
  assert.throws(() => registry.move(id, other.path, true), /Grove.*dashboard remove/s);
  // Git cannot follow the worktree until it is repaired, so only the moved repository still names it.
  assert.equal(registry.resolve(linked).registered, false);
  assert.throws(() => registry.move(id, to, true), /Topic.*dashboard remove/s);
  git(to, "worktree", "repair");
  assert.throws(() => registry.move(id, to, true), /Topic.*dashboard remove/s);
  assert.equal(text(), before);
  registry.remove(own.id);
  assert.equal(registry.move(id, to, true).moved, true);
});

test("a new clone in the folder that a project left is a project of its own", () => {
  const { home, registry, old, id, rename } = setUp();
  const to = rename("renamed");
  registry.move(id, to, true);
  assert.equal(repository(home, "atlas"), old);
  const second = registry.register(old, "Second");
  assert.match(second.id, /^[0-9a-f]{64}$/);
  assert.notEqual(second.id, id);
  assert.deepEqual(registry.register(old), second, "registering again changes nothing");
  assert.deepEqual(new Map(registry.list().map(({ id, path }) => [path, id])), new Map([[to, id], [old, second.id]]));
  assert.equal(readRegistrations(home).filter(({ path }) => path !== null).length, 2);
  assert.equal(registry.resolve(old).project?.id, second.id);
  publishObservation(registry, { version: 1, projectId: id, runId: randomUUID(), observedAt: now, assignments: [{ id: "backfill", attemptId: "a1", state: "started" }] }, now);
  assert.deepEqual(readObservations(registry.store, registry.list(), now).projects.map(({ id }) => id), [id], "neither has the other's records");
  // Its own folder can move too, and a third one can come after it.
  const third = join(home, "third");
  renameSync(old, third);
  registry.move(second.id, third, true);
  assert.equal(registry.register(repository(home, "other")).id, hash(join(home, "other")), "any other folder has the ID of its path");
  assert.equal(new Set(registry.list().map(({ id }) => id)).size, 3);
});

test("two commands at once: one waits for no lock and writes nothing", () => {
  const { home, registry, id, text, rename } = setUp();
  const to = rename("renamed");
  const before = text();
  const release = takeLock(openPrivateFolder(home, { create: true }), "registrations.lock");
  assert.ok(release);
  try {
    assert.throws(() => registry.move(id, to, true), /Try again/);
    assert.equal(text(), before);
  } finally {
    release();
  }
  assert.equal(registry.move(id, to, true).moved, true);
});

for (const [moment, path] of [["before", "old"], ["after", "new"]] as const) {
  test(`a crash ${moment} the registration is replaced leaves the ${path} one whole`, () => {
    const { home, registry, old, id, rename } = setUp();
    const to = rename("renamed");
    // Ends the process with half of the new text written beside the registration, or right after it took its place.
    const crash = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import fs from "node:fs";
      import { syncBuiltinESMExports } from "node:module";
      const { renameSync } = fs;
      fs.renameSync = (from, to) => {
        if (${String(moment === "before")}) fs.truncateSync(from, 20);
        else renameSync(from, to);
        process.exit(9);
      };
      syncBuiltinESMExports();
      const { openRegistry } = await import(${JSON.stringify(REGISTRY)});
      openRegistry(process.argv[1]).move(process.argv[2], process.argv[3], true);
    `, home, id, to], { encoding: "utf8" });
    assert.equal(crash.status, 9, crash.stderr);
    assert.equal(readdirSync(join(registry.store, "projects")).length, moment === "before" ? 2 : 1);
    assert.deepEqual(registry.list().map((entry) => entry.path), [moment === "before" ? old : to]);
    assert.deepEqual(readRegistrations(home).map((entry) => entry.path), [moment === "before" ? old : to]);
    if (moment === "before") assert.equal(registry.move(id, to, true).moved, true, "no lock is left behind");
    else assert.throws(() => registry.move(id, to, true), /already registered/);
  });
}

test("a registration from 5.2.0 or earlier moves as it is, and a damaged one is still refused", () => {
  const { home, registry, old, id, fileOf, rename } = setUp();
  writeFileSync(fileOf(id), JSON.stringify({ version: 1, id, path: old, name: "Atlas" }));
  const to = rename("renamed");
  registry.move(id, to, true);
  assert.deepEqual(JSON.parse(readFileSync(fileOf(id), "utf8")), { version: 1, id, path: to, name: "Atlas" });
  const other = "ab".repeat(32);
  for (const record of [{ version: 1, id, path: old, name: "Another's ID" }, { version: 1, id: other, path: "atlas", name: "No full path" }]) {
    writeFileSync(fileOf(other), JSON.stringify(record), { mode: 0o600 });
    assert.throws(() => registry.list(), /Invalid dashboard registration/);
    assert.equal(readRegistrations(home).find((entry) => entry.id === other)?.path, null);
  }
});

test("a registration that names another machine is refused before anything looks there", () => {
  const { home, registry, id, fileOf, rename } = setUp();
  const to = rename("renamed");
  const other = "ab".repeat(32);
  const path = "\\\\host.invalid\\share\\repo";
  writeFileSync(fileOf(other), JSON.stringify({ version: 1, id: other, path, name: "Elsewhere" }), { mode: 0o600 });
  // Every call that would reach the host is noted and answered here, so that this contacts no machine whatever the code does.
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import childProcess from "node:child_process";
    import fs from "node:fs";
    import { syncBuiltinESMExports } from "node:module";
    const touched = [];
    const guard = (name, call) => Object.assign((...args) => {
      if (JSON.stringify(args).includes("host.invalid")) {
        touched.push(name);
        throw Object.assign(new Error("Not contacted."), { code: "ENOENT" });
      }
      return call(...args);
    }, call);
    const { native } = fs.realpathSync;
    for (const name of ["lstatSync", "statSync", "realpathSync", "readdirSync", "readFileSync", "existsSync", "openSync"]) fs[name] = guard(name, fs[name]);
    fs.realpathSync.native = guard("realpathSync.native", native);
    for (const name of ["execFileSync", "spawnSync", "execFile", "spawn"]) childProcess[name] = guard(name, childProcess[name]);
    syncBuiltinESMExports();
    const { openRegistry } = await import(${JSON.stringify(REGISTRY)});
    const { readProject, readRegistrations, scan } = await import(${JSON.stringify(BUILDER)});
    const [home, id, other, to] = process.argv.slice(1);
    const registry = openRegistry(home);
    const errors = [() => registry.move(id, to), () => registry.move(id, to, true), () => registry.move(other, to, true), () => registry.list()].map((act) => {
      try { act(); return null; } catch (error) { return error.message; }
    });
    scan(home, Date.now());
    const registration = readRegistrations(home).find((one) => one.id === other);
    const { hub } = readProject({ home, registration, now: Date.now(), fresh: true, known: [] });
    console.log(JSON.stringify({ touched, errors, path: registration.path, hub: hub.reason }));
  `, home, id, other, to], { encoding: "utf8" });
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), { touched: [], errors: Array(4).fill("Invalid dashboard registration."), path: null, hub: "invalid-data" });
  rmSync(fileOf(other));
  assert.equal(registry.move(id, to, true).moved, true);
});

test("a folder whose name only looks like another machine is still read", { skip: isWindows && "Windows has no such name" }, () => {
  const { home, registry, id, fileOf } = setUp();
  const path = "/\\\\odd/repo";
  writeFileSync(fileOf(id), JSON.stringify({ version: 1, id, path, name: "Odd" }), { mode: 0o600 });
  assert.equal(registry.list()[0]?.path, path);
  assert.equal(readRegistrations(home)[0]?.path, path);
});

test("a scan and a build see the new folder at once, though the files and their times are the same", () => {
  const { home, registry, old, id, rename } = setUp();
  const linked = join(home, "topic");
  git(old, "worktree", "add", "-q", "-b", "topic", linked);
  const read = () => {
    const [registration] = readRegistrations(home);
    assert.ok(registration);
    return readProject({ home, registration, now, fresh: false, known: [] });
  };
  const before = scan(home, now).projects[0];
  const first = read();
  assert.equal(before?.root, old);
  const to = rename("renamed");
  registry.move(id, to, true);
  const after = scan(home, now).projects[0];
  assert.equal(after?.root, to);
  assert.notEqual(after.fingerprint, before.fingerprint);
  const second = read();
  assert.notEqual(second.target?.common, first.target?.common, "the remembered Git facts are not those of the old folder");
  assert.equal(second.target?.common, hash(join(to, ".git")));
});

test("the Hub says that a registered folder is missing, and no longer once it was moved", () => {
  const { home, registry, old, id, rename } = setUp();
  git(old, "remote", "remove", "origin");
  const hub = () => {
    const [registration] = readRegistrations(home);
    assert.ok(registration);
    return readProject({ home, registration, now, fresh: false, known: [] }).hub;
  };
  assert.equal(hub().status, "available");
  const to = rename("renamed");
  assert.deepEqual(hub(), { id, name: "Atlas", status: "unavailable", reason: "missing-folder" });
  registry.move(id, to, true);
  assert.equal(hub().status, "available");
  assert.ok(existsSync(to));
});

test("the Hub also calls a folder missing when its path leads elsewhere, and says nothing new about one that it may not read", () => {
  const reason = (root: string) => {
    const section = buildHubSection({ id: "ab".repeat(32), name: "Atlas", root });
    return section.status === "unavailable" ? section.reason : section.status;
  };
  const { home, old, rename } = setUp("work/Atlas");
  git(old, "remote", "remove", "origin");
  assert.equal(reason(old), "available");
  const to = rename("renamed");
  symlinkSync(to, old, "junction");
  assert.equal(reason(old), "missing-folder", "a link at the old path");
  rmSync(old);
  if (isWindows) {
    renameSync(to, join(home, "work", "atlas"));
    assert.equal(reason(old), "missing-folder", "another case of the name");
    renameSync(join(home, "work", "atlas"), to);
  }
  rmSync(dirname(old), { recursive: true });
  writeFileSync(dirname(old), "a plain file");
  assert.equal(reason(old), "missing-folder", "a file where the parent was");
  if (isWindows || process.getuid?.() === 0) return;
  const closed = join(home, "closed");
  mkdirSync(closed);
  const inside = join(closed, "atlas");
  renameSync(to, inside);
  chmodSync(closed, 0);
  try {
    assert.equal(reason(inside), "no-default-branch", "what this said before");
  } finally {
    chmodSync(closed, 0o700);
  }
});
