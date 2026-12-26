import assert from "node:assert/strict";
import { type ChildProcess, fork } from "node:child_process";
import { once } from "node:events";
import { chmodSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";

import { runSlotCommand } from "../../cli/hub/slots.ts";
import { runHubCommand } from "../../cli/hub/index.ts";
import { openRegistry } from "../../server/library/index.ts";
import { takeLock } from "../../server/lock/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { readSlots, setLimit } from "../../server/slots/index.ts";
import { git, repository, temporaryFolder } from "./git-fixture.ts";

const HOUR = 60 * 60_000;
const MINUTE = 60_000;
const START = Date.UTC(2026, 11, 25, 10);
const ONE = "11111111-1111-4111-8111-111111111111";
const TWO = "22222222-2222-4222-8222-222222222222";
const THREE = "33333333-3333-4333-8333-333333333333";

/** A computer of its own, with a clock that the test moves. */
function computer() {
  const home = temporaryFolder();
  const machine = {
    home,
    now: START,
    root: home,
    run: async (...args: string[]) => await runSlotCommand(args, home, machine.root, () => machine.now),
    /** Expects success, or a refusal, and gives what it said. */
    take: async (slice: string, run: string, ...more: string[]) => await said(0, "slot", "take", slice, "--run", run, ...more),
    refused: async (slice: string, run: string, ...more: string[]) => await said(1, "slot", "take", slice, "--run", run, ...more),
    release: async (slice: string, run: string) => await said(0, "slot", "release", slice, "--run", run),
    limit: async (...n: string[]) => await said(0, "limit", ...n),
    slots: () => readSlots(home, machine.now),
    held: () => readSlots(home, machine.now).held.map((slot) => slot.slice),
    file: () => join(openPrivateFolder(home, { create: true }).path, "slots.json"),
  };
  async function said(code: number, ...args: string[]) {
    const result = await machine.run(...args);
    assert.equal(result.code, code, result.stdout + result.stderr);
    assert.equal(result.stderr, "");
    return result.stdout;
  }
  return machine;
}

const children: ChildProcess[] = [];
after(() => { for (const child of children) child.kill(); });

async function racer(home: string, run: string): Promise<ChildProcess> {
  const child = fork(join(import.meta.dirname, "slots-racer.ts"), [home, run], { env: { ...process.env, HOME: home, USERPROFILE: home } });
  children.push(child);
  await once(child, "message");
  return child;
}
async function ask(child: ChildProcess, step: string): Promise<string> {
  const answer = once(child, "message");
  child.send(step);
  return String((await answer)[0]);
}

void test("of many claims for the last slot, from several processes, one wins", async () => {
  const { home, held } = computer();
  await setLimit(home, 1, Date.now);
  const runs = Array.from({ length: 4 }, (_, number) => `${String(number)}4444444-4444-4444-8444-444444444444`);
  const racers = await Promise.all(runs.map((run) => racer(home, run)));
  for (let round = 0; round < 15; round += 1) {
    const slice = `sync/${String(round)}`;
    const answers = await Promise.all(racers.map((child) => ask(child, `take ${slice}`)));
    assert.deepEqual(answers.toSorted(), ["refused", "refused", "refused", "taken"], `round ${String(round)}`);
    assert.equal(readSlots(home, Date.now()).held.length, 1);
    assert.equal(readSlots(home, Date.now()).waits.length, 3);
    // All give back at once, and nothing that another wrote is lost.
    await Promise.all(racers.map((child) => ask(child, `release ${slice}`)));
    assert.deepEqual(readSlots(home, Date.now()).waits, []);
    assert.deepEqual(readSlots(home, Date.now()).held, []);
  }
  assert.deepEqual(held(), []);
});

void test("a lock file that nobody can write is held by nobody, so no slot is given", async () => {
  const pc = computer();
  await pc.limit("1");
  const folder = openPrivateFolder(pc.home, { create: true });
  const lock = folder.file("slots.lock");
  chmodSync(lock, 0o400);
  try {
    assert.throws(() => takeLock(folder, "slots.lock"));
    const racers = await Promise.all([racer(pc.home, ONE), racer(pc.home, TWO)]);
    for (const answer of await Promise.all(racers.map((child) => ask(child, "take sync/1")))) {
      assert.match(answer, /^error .*no slot is given.*\nDelete .*slots\.lock/s);
    }
    assert.deepEqual(readSlots(pc.home, Date.now()).held, []);
  } finally {
    chmodSync(lock, 0o600);
  }
  await pc.take("sync/1", ONE);
});

void test("a slot that cannot be written down is not given, and the file is named", async () => {
  const pc = computer();
  await pc.take("sync/1", ONE);
  const before = readFileSync(pc.file(), "utf8");
  // Windows refuses to replace a read-only file, and other systems refuse a new file in a read-only folder.
  const [locked, open] = process.platform === "win32" ? [pc.file(), 0o600] : [join(pc.file(), ".."), 0o700];
  chmodSync(locked, 0o500);
  try {
    for (const args of [["slot", "take", "sync/2", "--run", ONE], ["slot", "release", "sync/1", "--run", ONE], ["limit", "5"]]) {
      const result = await pc.run(...args);
      assert.equal(result.code, 2);
      assert.match(result.stderr, /no slot is given: the file cannot be written \(E[A-Z]+\).*\nDelete .*slots\.json/);
      assert.doesNotMatch(result.stderr, /\.tmp/);
    }
  } finally {
    chmodSync(locked, open);
  }
  assert.equal(readFileSync(pc.file(), "utf8"), before);

  const slot = pc.slots().held[0];
  const wait = { slice: "sync/3", run: ONE, project: null, thread: null, asked: pc.now };
  writeFileSync(pc.file(), JSON.stringify({ version: 1, limit: 1, slots: [slot], waits: Array.from({ length: 1000 }, (_, number) => ({ ...wait, slice: `find/${String(number)}` })) }));
  const full = await pc.run("slot", "take", "sync/2", "--run", TWO);
  assert.equal(full.code, 2);
  assert.match(full.stderr, /no slot is given: the file is full\nDelete .*slots\.json/);
});

void test("a process that dies while it writes leaves the old file and no lock", async () => {
  const { home } = computer();
  const steady = await racer(home, ONE);
  assert.equal(await ask(steady, "take sync/1"), "taken");
  const dying = await racer(home, TWO);
  const exit = once(dying, "exit");
  dying.send("die sync/2");
  await exit;
  assert.deepEqual(readSlots(home, Date.now()).held.map((slot) => slot.slice), ["sync/1"]);
  assert.ok(readdirSync(join(home, ".upshot-dashboard", "app")).some((name) => name.endsWith(".tmp")), "it died in the middle of the write");
  assert.equal(await ask(steady, "take sync/3"), "taken");
  assert.deepEqual(readSlots(home, Date.now()).held.map((slot) => slot.slice), ["sync/1", "sync/3"]);
});

void test("the default limit is 3, and a refusal says who holds the slots and since when", async () => {
  const pc = computer();
  assert.match(await pc.limit(), /At most 3 slices run at once on this computer.*\n0 of 3 taken/);
  assert.match(await pc.take("sync/1", ONE), /The slot of sync\/1 is taken\. 1 of 3 taken on this computer\.\nNow claim and start the slice.*release sync\/1 --run 1111/);
  pc.now += HOUR;
  await pc.take("sync/2", ONE);
  await pc.take("find/1", TWO);
  const refusal = await pc.refused("find/2", TWO);
  assert.match(refusal, /No slot is free for find\/2\. 3 of 3 taken on this computer:/);
  assert.match(refusal, /sync\/1 of an unregistered project, since 2026-12-25 10:00 UTC, last refreshed 2026-12-25 10:00 UTC, run 1111/);
  assert.match(refusal, /This build now waits\. Do not claim or start find\/2/);
  assert.match(refusal, /until 2026-12-25 15:00 UTC\. It gave no --thread/);
  assert.deepEqual(pc.held(), ["sync/1", "sync/2", "find/1"]);
});

void test("a slot that is taken again refreshes only itself, and keeps when it began", async () => {
  const pc = computer();
  await pc.take("sync/1", ONE);
  await pc.take("sync/2", ONE);
  await pc.take("sync/1", TWO);
  pc.now += 3 * HOUR;
  assert.match(await pc.take("sync/1", ONE), /The slot of sync\/1 is refreshed\. 3 of 3 taken/);
  assert.deepEqual(pc.slots().held.map(({ slice, run, since, seen }) => [slice, run, since - START, seen - START]).toSorted(), [
    ["sync/1", ONE, 0, 3 * HOUR], ["sync/1", TWO, 0, 0], ["sync/2", ONE, 0, 0],
  ]);
  pc.now += 1 * HOUR;
  assert.deepEqual(pc.slots().held.map(({ slice, run }) => [slice, run]), [["sync/1", ONE]]);
});

void test("a slot that nobody refreshed for four hours is free, and every command says so while its slice may still work", async () => {
  const pc = computer();
  await pc.limit("1");
  await pc.take("sync/1", ONE);
  pc.now += 4 * HOUR - 1;
  await pc.refused("find/1", TWO);
  pc.now += 1;
  const notice = /The slot of sync\/1 \(an unregistered project, run 1111.*\) ended at 2026-12-25 14:00 UTC.*If that slice still works, one more slice runs/;
  assert.match(await pc.limit(), notice);
  assert.match(await pc.take("find/1", TWO), notice);
  assert.match(await pc.refused("find/2", TWO), notice);
  assert.match(await pc.release("find/2", TWO), notice);
  // Its own coordinator hears that it lost the slot, and that nothing which runs is stopped.
  const own = await pc.refused("sync/1", ONE);
  assert.match(own, /The slot of sync\/1 ended at 2026-12-25 14:00 UTC.*If sync\/1 still works, let it go on: one more slice then runs than the limit/);
  assert.doesNotMatch(own, /Do not claim or start/);
  assert.equal(pc.slots().ended.length, 1);
  await pc.release("find/1", TWO);
  const again = await pc.take("sync/1", ONE);
  assert.match(again, /is taken\. 1 of 1 .*\nIts earlier slot ended at/);
  assert.deepEqual(pc.slots().ended, []);
  assert.equal(pc.slots().held[0]?.since, pc.now);
});

void test("an ended slot is told about for a day, or until it is given back", async () => {
  const pc = computer();
  await pc.take("sync/1", ONE);
  await pc.take("sync/2", ONE);
  pc.now += 5 * HOUR;
  assert.match(await pc.release("sync/1", ONE), /had ended already.*0 of 3 taken/);
  assert.deepEqual(pc.slots().ended.map((slot) => slot.slice), ["sync/2"]);
  pc.now += 19 * HOUR;
  assert.deepEqual(pc.slots().ended, []);
});

void test("a time more than five minutes in the future ends a slot and a wait", async () => {
  const pc = computer();
  await pc.limit("1");
  pc.now += 5 * MINUTE;
  await pc.take("sync/1", ONE);
  await pc.refused("notes/1", THREE);
  pc.now = START;
  await pc.refused("find/1", TWO);
  pc.now -= 1;
  assert.deepEqual(pc.slots().waits.map((wait) => wait.slice), ["find/1"]);
  const said = await pc.take("find/2", THREE);
  assert.match(said, /The slot of sync\/1 .*ended, because its last refresh, 2026-12-25 10:05 UTC, is in the future\. If that slice still works/);
  assert.deepEqual(pc.held(), ["find/2"]);
  assert.match(await pc.refused("sync/1", ONE), /The slot of sync\/1 ended, because its last refresh, .* is in the future\. If sync\/1 still works, let it go on/);
  await pc.release("find/2", THREE);
  await pc.take("sync/1", ONE);
  assert.deepEqual(pc.slots().ended, []);
});

void test("a slot that is listed twice is refreshed and given back as one", async () => {
  const pc = computer();
  await pc.take("sync/1", ONE);
  const twice = () => {
    const [slot] = pc.slots().held;
    writeFileSync(pc.file(), JSON.stringify({ version: 1, limit: null, slots: [slot, slot], waits: [] }));
  };
  twice();
  assert.match(await pc.take("sync/1", ONE), /refreshed\. 1 of 3/);
  twice();
  assert.match(await pc.release("sync/1", ONE), /given back\. 0 of 3/);
});

void test("the person can release a slot by hand, and a wrong run releases none", async () => {
  const pc = computer();
  await pc.take("sync/1", ONE);
  assert.match(await pc.release("sync/1", TWO), /holds no slot for sync\/1, so none is given back\. 1 of 3 taken on this computer\.\n {2}sync\/1 of .* run 1111/);
  assert.deepEqual(pc.held(), ["sync/1"]);
  assert.match(await pc.release("sync/1", ONE), /is given back\. 0 of 3 taken.*\nNo build waits for a slot\./);
  assert.deepEqual(pc.held(), []);
});

void test("every release names all builds that wait, until each takes its slot", async () => {
  const pc = computer();
  for (const slice of ["sync/1", "sync/2", "sync/3"]) await pc.take(slice, ONE);
  assert.doesNotMatch(await pc.refused("find/1", TWO, "--thread", "example:two"), /gave no --thread/);
  await pc.refused("notes/1", THREE);
  const first = await pc.release("sync/1", ONE);
  assert.match(first, /These builds wait\. Tell each one now/);
  assert.match(first, /for find\/1, asked .*Thread example:two: "A slot is free\. Run upshot hub slot take find\/1 --run 2222\S+ --thread example:two"/);
  assert.match(first, /for notes\/1, asked .*gave no thread, and asks again on its next turn/);
  const second = await pc.release("sync/2", ONE);
  assert.match(second, /find\/1/);
  assert.match(second, /notes\/1/);
  await pc.take("find/1", TWO);
  const third = await pc.release("sync/3", ONE);
  assert.doesNotMatch(third, /find\/1/);
  assert.match(third, /notes\/1/);
  await pc.take("notes/1", THREE);
  assert.match(await pc.release("notes/1", THREE), /No build waits/);
});

void test("a thread is kept only while its build waits", async () => {
  const pc = computer();
  await pc.limit("1");
  await pc.take("sync/1", ONE, "--thread", "example:one");
  assert.doesNotMatch(readFileSync(pc.file(), "utf8"), /example:one/);
  await pc.refused("find/1", TWO, "--thread", "example:two");
  assert.match(readFileSync(pc.file(), "utf8"), /example:two/);
  // Asked again without the thread, the build is still reachable.
  await pc.refused("find/1", TWO);
  assert.equal(pc.slots().waits[0]?.thread, "example:two");
  await pc.release("sync/1", ONE);
  await pc.take("find/1", TWO);
  assert.doesNotMatch(readFileSync(pc.file(), "utf8"), /example:two/);
  await pc.refused("sync/2", ONE, "--thread", "example:one");
  pc.now += 4 * HOUR;
  await pc.take("notes/1", THREE);
  assert.doesNotMatch(readFileSync(pc.file(), "utf8"), /example:one/);
});

void test("more slices come back than there are free slots: the rest wait and are still named", async () => {
  const pc = computer();
  await pc.limit("2");
  await pc.take("sync/9", ONE);
  await pc.take("find/1", TWO);
  await pc.refused("find/2", TWO, "--thread", "example:two");
  await pc.refused("find/3", TWO);
  const told = await pc.release("sync/9", ONE);
  assert.match(told, /for find\/2, find\/3, asked .*Thread example:two: "A slot is free\. You wait for find\/2, find\/3: one that was already started goes first\. Run upshot hub slot take <plan>\/<id> --run 2222\S+ --thread example:two"/);
  assert.equal(told.match(/Thread example:two:/g)?.length, 1, "a build is named once");
  await pc.take("find/2", TWO);
  assert.deepEqual(pc.held(), ["find/1", "find/2"]);
  // The build took one slot and still waits for another. Its own release says so to itself.
  assert.match(await pc.release("find/1", TWO), /this build, for find\/3, asked .* Take the slot yourself/);
  // A slice that will not come back is no longer waited for.
  await pc.release("find/3", TWO);
  assert.match(await pc.release("find/2", TWO), /No build waits/);
});

void test("a build that does not ask again is named for four hours", async () => {
  const pc = computer();
  await pc.limit("1");
  await pc.take("sync/1", ONE);
  await pc.refused("find/1", TWO);
  pc.now += 3 * HOUR;
  await pc.take("sync/1", ONE);
  await pc.refused("find/1", TWO);
  pc.now += 4 * HOUR - 1;
  assert.match(await pc.release("sync/1", ONE), /for find\/1/);
  pc.now += 1;
  assert.match(await pc.release("sync/1", ONE), /No build waits/);
});

void test("a lowered limit stops only new slots, and a raised one names the builds that wait", async () => {
  const pc = computer();
  for (const slice of ["sync/1", "sync/2", "sync/3"]) await pc.take(slice, ONE);
  assert.match(await pc.limit("1"), /3 of 1 taken on this computer\. Nothing that runs is stopped/);
  assert.match(await pc.take("sync/1", ONE), /refreshed\. 3 of 1 taken .*more than the limit/);
  await pc.refused("find/1", TWO, "--thread", "example:two");
  assert.match(await pc.release("sync/1", ONE), /2 of 1 taken .*\nThese builds wait\. No slot is free yet, so send them nothing:\n {2}an unregistered project, for find\/1, asked \S+ \S+ UTC$/);
  await pc.release("sync/2", ONE);
  assert.doesNotMatch(await pc.limit("1"), /example:two|A slot is free/);
  assert.match(await pc.limit(), /^At most 1 slice runs at once/);
  assert.match(await pc.limit("5"), /1 of 5 taken.*\nThese builds wait\. Tell each one now.*\n.*find\/1.*example:two/);
  for (const bad of ["0", "51", "-1", "1.5", "many"]) assert.equal((await pc.run("limit", bad)).code, 2, bad);
  assert.equal(pc.slots().limit, 5);
});

void test("a file that cannot be used gives no slot, stays as it is, and is named", async () => {
  const pc = computer();
  await pc.take("sync/1", ONE);
  for (const text of ["", "{", '{"version":2}', readFileSync(pc.file(), "utf8").replace('"since"', '"later"')]) {
    writeFileSync(pc.file(), text);
    for (const args of [["slot", "take", "sync/1", "--run", ONE], ["slot", "release", "sync/1", "--run", ONE], ["limit"], ["limit", "2"]]) {
      const result = await pc.run(...args);
      assert.equal(result.code, 2);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /no slot is given: the file is damaged\nDelete .*slots\.json/);
    }
    assert.equal(readFileSync(pc.file(), "utf8"), text);
  }
  rmSync(pc.file());
  await pc.take("sync/1", ONE);
  const lock = pc.file().replace("slots.json", "slots.lock");
  writeFileSync(lock, "not a lock, and long enough that nobody takes it for an empty file".repeat(20));
  const result = await pc.run("slot", "take", "sync/2", "--run", ONE);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /no slot is given.*\nDelete .*slots\.lock/s);
  assert.deepEqual(pc.held(), ["sync/1"]);
});

void test("two projects share the limit, and one that is not registered has no name", async () => {
  const pc = computer();
  await pc.limit("2");
  const registered = repository(join(pc.home, "work"), "atlas");
  openRegistry(pc.home).register(registered, "Atlas\u001b[31m notes");
  const other = repository(join(pc.home, "work"), "secret-name");
  pc.root = registered;
  await pc.take("sync/1", ONE);
  pc.root = other;
  await pc.take("sync/1", TWO);
  const refusal = await pc.refused("sync/2", TWO);
  assert.match(refusal, /sync\/1 of Atlas notes, since/);
  assert.match(refusal, /sync\/1 of an unregistered project, since/);
  assert.doesNotMatch(readFileSync(pc.file(), "utf8"), /secret-name/);
  // A linked worktree of a registered project belongs to it.
  const linked = join(pc.home, "work", "linked");
  git(registered, "worktree", "add", "-q", "-b", "side", linked);
  pc.root = linked;
  await pc.release("sync/1", TWO);
  await pc.take("sync/3", THREE);
  assert.equal(pc.slots().held.at(-1)?.project, "Atlas notes");
});

void test("hub status shows who holds a slot, on any project, and writes nothing", async () => {
  const pc = computer();
  const root = repository(join(pc.home, "work"));
  const status = (...args: string[]) => {
    const result = runHubCommand(["status", ...args], pc.home, root, pc.now);
    assert.equal(result.code, 0, result.stderr);
    return result.stdout;
  };
  assert.match(status(), /Slots: 0 of 3 taken on this computer\./);
  assert.equal(openPrivateFolder(pc.home, { create: false }), null);
  await pc.limit("1");
  await pc.take("sync/1", ONE);
  await pc.refused("find/1", TWO, "--thread", "example:two");
  const text = status();
  const json = status("--json");
  assert.match(text, /Slots: 1 of 1 taken on this computer\.\n {2}sync\/1 of an unregistered project, since 2026-12-25 10:00 UTC.*run 1111.*\n {2}waiting: an unregistered project, for find\/1, asked 2026/);
  assert.doesNotMatch(text + json, /example:two/);
  assert.match(json, /"limit": 1,\n {4}"held": \[\n {6}\{\n {8}"slice": "sync\/1"/);
  pc.now += 4 * HOUR;
  assert.match(status(), /Slots: 0 of 1 taken.*\n {2}The slot of sync\/1 .*ended at/);
  writeFileSync(pc.file(), "{");
  assert.match(status(), /Slots: unknown\.\n {2}The slots of this computer cannot be used.*\n {2}Delete .*slots\.json/);
  assert.match(status("--json"), /"unknown": "The slots of this computer/);
});

void test("a command that is not complete says what is missing", async () => {
  const pc = computer();
  for (const [args, why] of [
    [["slot"], /take or release/],
    [["slot", "take", "sync/1"], /--run is the build's run UUID/],
    [["slot", "take", "sync/1", "--run", "mine"], /run UUID/],
    [["slot", "take", "--run", ONE], /<plan>\/<id>/],
    [["slot", "take", "Sync 1", "--run", ONE], /<plan>\/<id>/],
    [["slot", "take", "sync/1", "sync/2", "--run", ONE], /one slice/],
    [["slot", "take", "sync/1", "--run", ONE, "--thread", 'a" & calc'], /thread's id/],
    [["slot", "release", "sync/1", "--run", ONE, "--thread", "example"], /no --thread/],
    [["slot", "take", "sync/1", "--run", ONE, "--title", "x"], /--title/],
  ] as const) {
    const result = await pc.run(...args);
    assert.equal(result.code, 2, args.join(" "));
    assert.match(result.stderr, why);
    assert.match(result.stderr, /upshot hub slot take <plan>\/<id>/);
  }
  assert.deepEqual(pc.slots().held, []);
});
