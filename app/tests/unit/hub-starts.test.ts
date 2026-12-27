import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { chmodSync, existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { z } from "zod";

import { type AreaMigrations, AREAS, DatabaseRefused, openDatabase } from "../../server/database/index.ts";
import { readRecord } from "../../server/instance/index.ts";
import { openRegistry, t3SessionKey } from "../../server/library/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { NotLaunched, runProgram, type StartCommand, T3Unavailable } from "../../server/programs/index.ts";
import { desktopCli, type T3Cli } from "../../server/t3-sync/index.ts";
import { StartRecords } from "../../server/t3-threads/records.ts";
import { type HubStart, hubStartsSchema, hubThreadsSchema, lookAnswerSchema, LONGEST_TEXT, MOST_STARTS, pressAnswerSchema, startAnswerSchema, THREADS_PATH, titleOf } from "../../shared/hub-threads.ts";
import { isHubSection } from "../../shared/sections.ts";
import { startDemoServer } from "./demo-server.ts";
import { build, newHome, start, stopAtEnd } from "./fixtures.ts";
import { git, repository, write } from "./git-fixture.ts";
import { isRunning, until } from "./provider-fixture.ts";
import { signInTo, signInToken } from "./sign-in-fixture.ts";
import { openStream } from "./stream-fixture.ts";

type Said = Awaited<ReturnType<T3Cli>>;
const local = "this-pc";
const answer = (value: unknown): Said => ({ environmentId: local, output: JSON.stringify(value) });
const listed = (threadId: string, createdAt = "2026-12-20T12:00:00.000Z") => ({
  threadId, projectId: "project", title: `Title of ${threadId}`, status: "running", waitingForInput: false, createdAt, updatedAt: createdAt,
});
const wait = (ms: number) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** A T3 whose list and start do what a test says, and which remembers what it was asked. */
class FakeT3 {
  readonly asked: Parameters<T3Cli>[0][] = [];
  rows: unknown = [];
  onList: (signal: AbortSignal) => unknown = () => undefined;
  onStart: (signal: AbortSignal) => Said | Promise<Said> = () => answer({ threadId: `thread-${String(this.starts.length)}`, projectId: "project", runId: "run" });

  get starts(): StartCommand[] { return this.asked.filter((command) => "start" in command); }

  readonly cli: T3Cli = async (command, signal) => {
    this.asked.push(command);
    if ("list" in command) {
      await this.onList(signal);
      return answer(this.rows);
    }
    assert.ok("start" in command, "nothing here opens a thread");
    return await this.onStart(signal);
  };
}

/** Holds a step of T3 until the test lets it go on. */
function held() {
  const [reached, released] = [Promise.withResolvers<undefined>(), Promise.withResolvers<undefined>()];
  return {
    reached: reached.promise,
    release: () => { released.resolve(undefined); },
    wait: async () => {
      reached.resolve(undefined);
      await released.promise;
    },
  };
}

/** Makes the next starts wait, and then answer with a thread. */
function holdStarts(t3: FakeT3, threadId = "one") {
  const holding = held();
  t3.onStart = async () => {
    await holding.wait();
    return answer({ threadId, projectId: "project", runId: null });
  };
  return holding;
}

async function served(t3: FakeT3, home: string, id: string) {
  const running = await start({ home, t3: t3.cli });
  const ask = await signInTo(running, home);
  const run = readRecord(openPrivateFolder(home, { create: true }))?.run?.id ?? "";
  const list = async (project = id): Promise<HubStart[] | "off"> => {
    const read = hubStartsSchema.parse((await ask("GET", `${THREADS_PATH}/starts?project=${project}`)).json());
    return read.state === "off" ? "off" : read.starts;
  };
  const post = (body: object = {}) => ask("POST", `${THREADS_PATH}/starts`, { project: id, press: randomUUID(), run, kind: "idea", text: "An idea", ...body });
  const press = async (body: object = {}) => startAnswerSchema.parse((await post(body)).json());
  const settled = async (own: string): Promise<HubStart | undefined> => {
    for (;;) {
      const starts = await list();
      const one = starts === "off" ? undefined : starts.find((each) => each.press === own);
      if (one?.state !== "starting") return one;
      await wait(5);
    }
  };
  return {
    running, ask, list, post, press, settled,
    /** Presses and waits for the result. */
    begin: async (body: object = {}) => {
      const own = randomUUID();
      await press({ press: own, ...body });
      return settled(own);
    },
    find: async (own: string, by = run) => pressAnswerSchema.parse((await ask("GET", `${THREADS_PATH}/starts/press?project=${id}&press=${own}&run=${by}`)).json()),
    remove: (own: string) => ask("POST", `${THREADS_PATH}/starts/remove`, { project: id, press: own }),
    turn: (isOn: boolean) => ask("PUT", `${THREADS_PATH}/switch`, { isOn }),
    threads: async () => {
      const read = hubThreadsSchema.parse((await ask("GET", `${THREADS_PATH}?project=${id}`)).json());
      assert.ok(read.state === "read");
      return read;
    },
  };
}

async function opened(t3 = new FakeT3(), branch = "main") {
  const home = newHome();
  const root = repository(home, "atlas");
  if (branch !== "main") git(root, "branch", "-m", branch);
  const { id, path } = openRegistry(home).register(root, "Atlas");
  const server = await served(t3, home, id);
  assert.equal((await server.turn(true)).statusCode, 200);
  return { t3, home, id, path, ...server };
}

const databaseOf = (home: string) => openDatabase(openPrivateFolder(home, { create: true }).path);
const fileOf = (home: string) => join(home, ".upshot-dashboard", "app", "dashboard.sqlite");
const statesOf = (starts: HubStart[] | "off") => starts === "off" ? starts : starts.map(({ state }) => state);

test("a press is recorded first, then T3 is checked with a list, and then one thread starts", async () => {
  const checking = held();
  const { t3, list, press, settled, path, ask, id, threads } = await opened();
  t3.onList = checking.wait;
  const launching = holdStarts(t3, "new:thread");
  const text = "  Pin a plan\nto the top\n";
  const own = randomUUID();
  const from = performance.now();
  const accepted = await press({ press: own, text });
  assert.ok(performance.now() - from < 2000, "the page does not wait for T3");
  assert.ok(accepted.state === "accepted" && accepted.isNew);
  assert.deepEqual({ ...accepted.start, pressedAt: "" }, { press: own, title: "Pin a plan", kind: "idea", pressedAt: "", state: "starting", reason: null, thread: null });
  await checking.reached;
  assert.deepEqual([statesOf(await list()), t3.asked], [["starting"], [{ list: path }]]);
  checking.release();
  await launching.reached;
  assert.deepEqual(t3.asked.at(-1), { start: path, title: "Pin a plan", text }, "the message is exactly what the person typed");
  assert.deepEqual(statesOf(await list()), ["starting"]);
  launching.release();
  const started = await settled(own);
  assert.deepEqual([started?.state, started?.thread], ["started", t3SessionKey("new:thread")]);

  t3.rows = [listed("new:thread"), listed("another")];
  const read = await threads();
  assert.deepEqual(read.threads.map(({ start: by }) => by), [{ press: own, kind: "idea" }, undefined]);
  assert.equal(read.moreStarts, undefined);
  assert.doesNotMatch((await ask("GET", `${THREADS_PATH}/starts?project=${id}`)).body, /new:thread|this-pc/, "the page gets no ID of T3");
});

test("the same press starts one thread: twice at once, from two windows and long after", async () => {
  const { t3, press, settled } = await opened();
  const launching = holdStarts(t3);
  const own = randomUUID();
  const both = await Promise.all([press({ press: own }), press({ press: own }), press({ press: own, text: "Edited meanwhile" })]);
  assert.deepEqual(both.map((one) => one.state === "accepted" && [one.isNew, one.start.title]), [[true, "An idea"], [false, "An idea"], [false, "An idea"]]);
  await launching.reached;
  launching.release();
  await settled(own);
  const late = await press({ press: own });
  assert.ok(late.state === "accepted" && !late.isNew && late.start.state === "started");
  assert.equal(t3.starts.length, 1);
});

test("a project starts one thread at a time, and a refused press leaves nothing behind", async () => {
  const { t3, post, press, settled, list, find } = await opened();
  const launching = holdStarts(t3);
  const [first, second] = [randomUUID(), randomUUID()];
  const [one, other] = await Promise.all([post({ press: first }), post({ press: second })]);
  assert.deepEqual([one.statusCode, other.statusCode], [200, 409]);
  assert.match(other.body, /"busy"/);
  assert.deepEqual(await find(second), { state: "never" }, "its ID can be used again");
  await launching.reached;
  launching.release();
  await settled(first);
  // T3 makes a new thread for each start.
  t3.onStart = () => answer({ threadId: "two", projectId: "project", runId: null });
  assert.equal((await press({ press: second })).state, "accepted");
  await settled(second);
  assert.equal(t3.starts.length, 2);
  assert.deepEqual(statesOf(await list()), ["started", "started"]);
});

test("a check that fails starts nothing, and says why", async () => {
  const { t3, begin } = await opened();
  for (const [error, reason] of [[new T3Unavailable("closed"), "closed"], [new T3Unavailable("unsupported"), "unsupported"], [new Error("Read failed."), "unreadable"]] as const) {
    t3.onList = () => { throw error; };
    const ended = await begin();
    assert.deepEqual([ended?.state, ended?.reason], ["not-started", reason]);
  }
  t3.onList = () => undefined;
  t3.rows = [listed("one"), { ...listed("two"), projectId: "another" }];
  assert.equal((await begin())?.reason, "unreadable", "a list of two projects");
  assert.deepEqual(t3.starts, []);
});

test("after the launch only T3's answer with a thread counts as started", async () => {
  const { t3, begin } = await opened();
  const outcomes: (() => Said)[] = [
    () => { throw new Error("Read failed."); }, () => ({ environmentId: local, output: "" }), () => ({ environmentId: local, output: "Started." }),
    () => answer({}), () => answer({ threadId: null }), () => answer({ threadId: "--flag" }), () => answer([{ threadId: "one" }]), () => ({ environmentId: "", output: '{"threadId":"one"}' }),
  ];
  for (const outcome of outcomes) {
    t3.onStart = outcome;
    const ended = await begin();
    assert.deepEqual([ended?.state, ended?.reason, ended?.thread], ["unclear", null, null], outcome.toString());
  }
  assert.equal(t3.starts.length, outcomes.length, "none of them was tried again");
  for (const [error, reason] of [[new T3Unavailable("closed"), "closed"], [new NotLaunched(), "failed"]] as const) {
    t3.onStart = () => { throw error; };
    const ended = await begin();
    assert.deepEqual([ended?.state, ended?.reason], ["not-started", reason], "T3's program was certainly not run");
  }
});

test("the switch is read for each request and again just before the launch", async () => {
  const checking = held();
  const { t3, turn, press, list, find, remove, settled } = await opened();
  t3.onList = checking.wait;
  const own = randomUUID();
  await press({ press: own });
  await checking.reached;
  await turn(false);
  const refused = [await list(), await press(), await find(own), (await remove(own)).json()];
  assert.deepEqual(refused, ["off", { state: "off" }, { state: "off" }, { state: "off" }]);
  checking.release();
  await wait(50);
  await turn(true);
  assert.equal((await settled(own))?.reason, "off");
  assert.deepEqual(t3.starts, []);
  assert.equal((await list()).length, 1, "a press while it was off left nothing");

  // Turning it off ends for good what was not launched, also when it is on again before T3's list answers.
  const again = held();
  t3.onList = again.wait;
  const withdrawn = randomUUID();
  await press({ press: withdrawn });
  await again.reached;
  await turn(false);
  await turn(true);
  const [newest] = await list();
  assert.ok(typeof newest === "object");
  assert.deepEqual([newest.press, newest.state, newest.reason], [withdrawn, "not-started", "off"], "it says so at once");
  again.release();
  await wait(50);
  assert.deepEqual(t3.starts, []);
  t3.onList = () => undefined;

  // Once T3 has the start, the switch cannot take it back, so its result is kept.
  const launching = holdStarts(t3);
  const late = randomUUID();
  await press({ press: late });
  await launching.reached;
  await turn(false);
  launching.release();
  await wait(50);
  await turn(true);
  assert.equal((await settled(late))?.state, "started");
});

test("a fix starts from the default branch that the Hub verified, and the others name no worktree", async () => {
  const { t3, begin, running, home, id, path } = await opened();
  const stream = await openStream(running.address, await signInToken(running, home));
  try {
    await until(() => stream.events.some(message => message.event === "section"
      && message.section.name === `hub:${id}` && isHubSection(message.section)
      && message.section.data.status === "available" && message.section.data.branch === "main"), "the Hub verifies main");
  } finally {
    stream.leave();
  }
  assert.equal((await begin({ kind: "fix", text: "A bug" }))?.state, "started");
  assert.deepEqual(t3.starts, [{ start: path, title: "A bug", text: "A bug", worktree: "main" }]);
  for (const kind of ["idea", "question"]) {
    await begin({ kind });
    assert.deepEqual(t3.starts.at(-1), { start: path, title: "An idea", text: "An idea" });
  }
});

test("without a verified default branch only a fix cannot start", async () => {
  const { post, begin, list } = await opened(new FakeT3(), "trunk");
  const refused = await post({ kind: "fix" });
  assert.equal(refused.statusCode, 409);
  assert.match(refused.body, /"no-base"/);
  assert.deepEqual(await list(), []);
  assert.equal((await begin())?.state, "started");
});

test("the page cannot name a folder, a branch, a title or an option", async () => {
  const { t3, post, begin } = await opened();
  for (const body of [
    { path: "C:\\elsewhere" }, { start: "x" }, { worktree: "main" }, { base: "main" }, { title: "x" }, { threadId: "x" }, { kind: "merge" }, { press: "1" },
    { project: "../atlas" }, { text: "" }, { text: " \n\t " }, { text: "\u200b\u3164" }, { run: undefined }, { text: "x".repeat(LONGEST_TEXT + 1) },
  ]) assert.equal((await post(body)).statusCode, 400, JSON.stringify(body).slice(0, 80));
  assert.equal((await post({ project: "0".repeat(64) })).statusCode, 404);
  assert.deepEqual(t3.asked, []);
  assert.equal((await begin({ text: "\u0001".repeat(LONGEST_TEXT - 1) + "x" }))?.state, "started", "the longest text fits a request");
});

for (const step of ["check", "launch"] as const) {
  const [state, reason] = step === "check" ? ["not-started", "stopped"] : ["unclear", null];
  for (const listens of [true, false]) {
    test(`a stop during the ${step} is written before the database closes, and nothing starts after it (${listens ? "T3 ends" : "T3 answers late"})`, async () => {
      const { t3, running, press, home, id } = await opened();
      const reached = Promise.withResolvers<AbortSignal>();
      const hang = (signal: AbortSignal) => {
        reached.resolve(signal);
        return new Promise<Said>((resolve, reject) => {
          if (listens) signal.addEventListener("abort", () => { reject(new Error("Cut off.")); }, { once: true });
          else setTimeout(() => { resolve(answer({ threadId: "late" })); }, 1500);
        });
      };
      if (step === "check") t3.onList = hang;
      else t3.onStart = hang;
      const own = randomUUID();
      await press({ press: own });
      const signal = await reached.promise;
      const from = performance.now();
      await running.stop();
      assert.ok(performance.now() - from < 4500);
      assert.ok(signal.aborted, "what runs is ended");
      const sql = new DatabaseSync(fileOf(home));
      assert.deepEqual({ ...sql.prepare("SELECT state, reason FROM hub_starts").get() }, { state, reason }, "it was written during the stop");
      sql.close();
      if (!listens) await wait(1500);

      const asked = t3.asked.length;
      t3.onList = () => undefined;
      t3.onStart = () => answer({ threadId: "again" });
      const next = await served(t3, home, id);
      assert.deepEqual(statesOf(await next.list()), [state]);
      const repeated = await next.press({ press: own });
      assert.ok(repeated.state === "accepted" && !repeated.isNew && repeated.start.state === state);
      await wait(50);
      assert.equal(t3.asked.length, asked, "neither the restart nor the same press asks T3 for anything");
      assert.equal(t3.starts.length, step === "launch" ? 1 : 0);
    });
  }
}

test("a start that was running when the server crashed is unclear when it next opens, and blocks no other", async () => {
  const { running, home, id, t3 } = await opened();
  await running.stop();
  const database = databaseOf(home);
  new StartRecords(database).begin({ press: randomUUID(), project: id, title: "Lost", kind: "idea", pressedAt: new Date().toISOString(), base: null }, undefined);
  database.close();
  const { list, begin } = await served(t3, home, id);
  const sql = new DatabaseSync(fileOf(home));
  assert.equal(sql.prepare("SELECT state FROM hub_starts").get()?.["state"], "unclear", "before any page asks");
  sql.close();
  assert.deepEqual(statesOf(await list()), ["unclear"]);
  assert.deepEqual(t3.asked, []);
  assert.equal((await begin())?.state, "started");
});

test("a start whose result cannot be written counts as unclear, and does not hold up the project", async () => {
  const { t3, press, begin, settled, home } = await opened();
  const launching = holdStarts(t3);
  const own = randomUUID();
  await press({ press: own });
  await launching.reached;
  const sql = new DatabaseSync(fileOf(home));
  sql.exec("CREATE TRIGGER refuse BEFORE UPDATE ON hub_starts WHEN NEW.state = 'started' BEGIN SELECT RAISE(ABORT, 'no'); END");
  launching.release();
  assert.equal((await settled(own))?.state, "unclear");
  sql.exec("DROP TRIGGER refuse");
  sql.close();
  assert.equal((await begin())?.state, "started");
});

test("trying again takes the place of the start that failed, and of no other", async () => {
  const { t3, begin, list } = await opened();
  t3.onList = () => { throw new T3Unavailable("closed"); };
  const failed = await begin();
  t3.onList = () => undefined;
  t3.onStart = () => { throw new Error("No answer."); };
  const again = await begin({ replaces: failed?.press });
  assert.deepEqual(statesOf(await list()), ["unclear"]);
  await begin({ replaces: again?.press });
  assert.deepEqual(statesOf(await list()), ["unclear", "unclear"], "an unclear start stays, because its thread may run");
});

test("a removed record leaves the thread alone, and its press never starts again", async () => {
  const { t3, press, post, remove, settled, list, find } = await opened();
  const launching = holdStarts(t3);
  const own = randomUUID();
  await press({ press: own });
  await launching.reached;
  assert.equal((await remove(own)).statusCode, 409, "not while it starts");
  launching.release();
  await settled(own);
  assert.equal((await remove(own)).statusCode, 200);
  assert.deepEqual(await list(), []);
  assert.deepEqual(await find(own), { state: "forgotten" });
  assert.equal((await post({ press: own })).statusCode, 409);
  assert.equal((await remove(own)).statusCode, 200, "removing it twice is no error");
  assert.equal(t3.starts.length, 1);
  assert.ok(t3.asked.every((command) => "list" in command || "start" in command));
  assert.deepEqual(await find(randomUUID()), { state: "never" });
  assert.deepEqual(await find(randomUUID(), "another-run"), { state: "forgotten" }, "another run of the server may have had it");
});

test("the same request after its record was removed and the server restarted starts nothing", async () => {
  const { t3, press, remove, settled, running, home, id } = await opened();
  const own = randomUUID();
  await press({ press: own });
  await settled(own);
  const kept = randomUUID();
  await press({ press: kept });
  await settled(kept);
  await remove(own);
  const old = readRecord(openPrivateFolder(home, { create: true }))?.run?.id;
  await running.stop();
  const next = await served(t3, home, id);
  const refused = await next.post({ press: own, run: old });
  assert.equal(refused.statusCode, 409);
  assert.match(refused.body, /"server-restarted".*Nothing was started/);
  const known = await next.press({ press: kept, run: old });
  assert.ok(known.state === "accepted" && !known.isNew, "a press that the database still has gets its start");
  assert.equal(t3.starts.length, 2);
  assert.equal((await next.begin())?.state, "started", "a press that knows the new run works at once");
});

test("a press of another project is refused, and nothing is said about it", async () => {
  const { t3, home, press, post, remove, ask, settled, list } = await opened();
  const other = openRegistry(home).register(repository(home, "borea"), "Borea").id;
  const launching = holdStarts(t3);
  const own = randomUUID();
  await press({ press: own, text: "Zanzibar" });
  await launching.reached;
  const foreign = await post({ project: other, press: own });
  assert.equal(foreign.statusCode, 409);
  assert.match(foreign.body, /"press-used"/);
  assert.doesNotMatch(foreign.body, /Zanzibar|removed/);
  const removal = await ask("POST", `${THREADS_PATH}/starts/remove`, { project: other, press: own });
  assert.deepEqual([removal.statusCode, removal.json()], [200, { state: "read", starts: [] }], "as for a press that nobody knows");
  assert.equal((await remove(own)).statusCode, 409);
  launching.release();
  await settled(own);
  assert.deepEqual([statesOf(await list()), t3.starts.length], [["started"], 1]);
});

test("after a restart a press of another project is not one that never arrived", async () => {
  const first = await opened();
  const own = randomUUID();
  await first.begin({ press: own, text: "Zanzibar" });
  const other = openRegistry(first.home).register(repository(first.home, "borea"), "Borea").id;
  await first.running.stop();
  const next = await served(first.t3, first.home, other);
  assert.deepEqual(await next.find(own), { state: "forgotten" });
  assert.deepEqual(await next.find(randomUUID()), { state: "never" });
  assert.equal((await next.post({ press: own })).statusCode, 409, "the ID stays refused");
});

test("a start is accepted also when its record cannot be read back", async (t) => {
  const { t3, press, settled } = await opened();
  const launching = holdStarts(t3);
  const own = randomUUID();
  // The first look is for an earlier press with this ID.
  t.mock.method(StartRecords.prototype, "find").mock.mockImplementationOnce(() => { throw new Error("The disk failed."); }, 1);
  const accepted = await press({ press: own });
  assert.ok(accepted.state === "accepted" && accepted.isNew);
  t.mock.restoreAll();
  await launching.reached;
  launching.release();
  assert.equal((await settled(own))?.state, "started");
});

test("the records of a project go with it, also during a launch", async () => {
  const { t3, home, id, path, press, list, ask } = await opened();
  const launching = holdStarts(t3);
  await press();
  await launching.reached;
  openRegistry(home).remove(id);
  assert.equal((await ask("GET", `${THREADS_PATH}/starts?project=${id}`)).statusCode, 404);
  const other = openRegistry(home).register(repository(home, "borea"), "Borea").id;
  assert.deepEqual(await list(other), []);
  openRegistry(home).register(path, "Atlas");
  assert.deepEqual(await list(), []);
  launching.release();
  await wait(50);
  assert.deepEqual(await list(), [], "the end of the launch brings no record back");
  assert.equal(t3.starts.length, 1);
});

test("a project that is removed during the check starts nothing", async () => {
  const checking = held();
  const { t3, home, id, press } = await opened();
  t3.onList = checking.wait;
  await press();
  await checking.reached;
  openRegistry(home).remove(id);
  checking.release();
  await wait(100);
  assert.deepEqual(t3.starts, []);
});

test("a project keeps its newest records, and a start whose thread the list leaves out is named", async () => {
  const { t3, running, home, id } = await opened();
  await running.stop();
  const database = databaseOf(home);
  const records = new StartRecords(database);
  const presses = Array.from({ length: MOST_STARTS + 3 }, () => randomUUID());
  for (const [index, press] of presses.entries()) {
    records.begin({ press, project: id, title: String(index), kind: "a later kind", pressedAt: new Date(Date.UTC(2026, 0, 1) + index).toISOString(), base: null }, undefined);
    records.end(press, { state: "started", thread: `thread-${String(index)}`, environment: index === 10 ? "another-pc" : local });
  }
  assert.deepEqual([records.list(id).length, records.list(id).at(-1)?.title, records.list(id)[0]?.title], [MOST_STARTS, "3", String(MOST_STARTS + 2)]);
  // With the clock set back, the newest arrival still stays, and the oldest one goes.
  const late = randomUUID();
  records.begin({ press: late, project: id, title: "late", kind: "idea", pressedAt: "2020-01-01T00:00:00.000Z", base: null }, undefined);
  records.end(late, { state: "not-started", reason: "closed" });
  const last = randomUUID();
  records.begin({ press: last, project: id, title: "last", kind: "idea", pressedAt: "2020-01-02T00:00:00.000Z", base: null }, undefined);
  records.end(last, { state: "not-started", reason: "closed" });
  assert.deepEqual([records.list(id).length, records.find(late)?.title, records.find(last)?.title, records.find(presses[4] ?? "")], [MOST_STARTS, "late", "last", null]);
  records.remove(id, late);
  records.remove(id, last);
  database.close();
  const { list, threads } = await served(t3, home, id);
  const starts = await list();
  assert.ok(starts !== "off" && starts.every(({ kind }) => kind === "a later kind"));
  // 60 threads, of which the Hub shows 50. The Hub started two of the older ones, and one of those on another PC.
  t3.rows = Array.from({ length: 60 }, (_none, index) => index === 9 || index === 10
    ? listed(`thread-${String(index)}`, "2026-01-01T00:00:00.000Z")
    : listed(`other-${String(index)}`, new Date(Date.UTC(2026, 5, 1) + index).toISOString()))
    .map((row) => ({ ...row, status: "completed" }));
  const read = await threads();
  assert.deepEqual([read.threads.length, read.more, read.moreStarts], [50, 10, [presses[9]]]);
  assert.equal(read.unlisted?.length, MOST_STARTS - 3, "T3 lists none of the others here");
  assert.ok(read.unlisted.includes(presses[10] ?? ""), "the same ID on another PC is another thread");
});

test("only a list that was asked for after the start says that its thread is not there", async () => {
  const listing = held();
  const { t3, press, settled, threads } = await opened();
  t3.onList = listing.wait;
  const early = threads();
  await listing.reached;
  t3.onList = () => undefined;
  const own = randomUUID();
  await press({ press: own });
  assert.equal((await settled(own))?.state, "started");
  listing.release();
  assert.equal((await early).unlisted, undefined);
  assert.deepEqual((await threads()).unlisted, [own]);
});

test("a title is the first line that says something, in every script and at most 80 characters long", () => {
  for (const [text, title] of [
    ["Pin a plan\nto the top", "Pin a plan"], ["\n  \r\n\tSecond\r\nThird", "Second"], ["--worktree=evil", "--worktree=evil"], ["-", "-"],
    ["שלום עולם\nעוד", "שלום עולם"], ["计划\u2028二", "计划"], ["a\u0000b\u001b[31m", "a b [31m"], ["", ""], [" \n ", ""], ["x".repeat(200), "x".repeat(80)],
    ...["\u200b", "\u2060", "\u200d", "\u00ad", "\u3164", "\u202e", "\u2800", "\u0001", "\ufeff \u200b\n\u2060"].map((text) => [text, ""] as const),
    ["\u200b\n\u202eReal", "Real"], [`${"\u200b".repeat(100)}Late`, "Late"], ["👩\u200d🚀 lands", "👩\u200d🚀 lands"],
    [`${"y".repeat(79)} z`, "y".repeat(79)], ["\ud83d", "\ufffd"], ["🚀".repeat(100), "🚀".repeat(80)],
  ] as const) assert.equal(titleOf(text), title, JSON.stringify(text));
});

test("only the title of what was typed is stored, and nothing of it is logged", async () => {
  const { begin, home, running, t3 } = await opened();
  await begin({ text: "Zanzibar title\nQuetzal message" });
  t3.onStart = () => { throw new Error("Quetzal failure"); };
  await begin({ text: "Zanzibar title\nQuetzal message" });
  await running.stop();
  const files = readdirSync(home, { recursive: true, encoding: "utf8" }).map((name) => join(home, name)).filter((path) => statSync(path).isFile());
  const holding = files.filter((path) => readFileSync(path, "latin1").includes("Zanzibar"));
  assert.ok(holding.length > 0 && holding.every((path) => /\.sqlite(?:-wal)?$/.test(path)), holding.join());
  assert.ok(files.every((path) => !readFileSync(path, "latin1").includes("Quetzal")));
  const log = readFileSync(files.find((path) => path.endsWith("server.log")) ?? "", "utf8");
  assert.match(log, /"event":"hub-start-started"[^]*"event":"hub-start-unclear"/);
});

test("a database from before this area opens with what it held, and a program from before it refuses the newer one", () => {
  const folder = openPrivateFolder(newHome(), { create: true }).path;
  const before = AREAS.filter(({ area }) => area !== "hub-starts");
  const older = openDatabase(folder, before);
  older.write("quota", (sql) => sql.prepare("INSERT INTO quota_readers (provider, state, scope) VALUES ('codex', 'on', 'x')").run());
  older.close();
  const database = openDatabase(folder);
  assert.equal(database.read((sql) => sql.prepare("SELECT provider FROM quota_readers").get()?.["provider"]), "codex");
  assert.ok(new StartRecords(database).begin({ press: randomUUID(), project: "a", title: "A", kind: "idea", pressedAt: new Date().toISOString(), base: null }, undefined));
  database.close();
  const isNewer = (error: unknown) => error instanceof DatabaseRefused && error.reason === "newer";
  const file = join(folder, "dashboard.sqlite");
  const contents = readFileSync(file);
  assert.throws(() => openDatabase(folder, before), isNewer);
  assert.deepEqual(readFileSync(file), contents, "and changes nothing in it");
  const later: AreaMigrations[] = AREAS.map((one) => one.area === "hub-starts" ? { ...one, steps: [...one.steps, "SELECT 1"] } : one);
  openDatabase(folder, later).close();
  assert.throws(() => openDatabase(folder), isNewer);
});

test("a program gets its whole input and then runs on", async () => {
  const text = `--title=no\nשלום 👩‍🚀\r\n\ttab and trailing space \n${"x".repeat(200_000)}`;
  const script = `let text = ""; process.stdin.setEncoding("utf8").on("data", (part) => { text += part; }).on("end", () => {
    setTimeout(() => { console.log(JSON.stringify({ text, args: process.argv.slice(1) })); }, 2600); });`;
  const { ended, output } = await runProgram({
    command: [process.execPath, "-e", script, "--", "--title=-a \"b\" %PATH% c"], env: {}, folder: newHome(), signal: AbortSignal.timeout(20_000), input: text,
  });
  assert.equal(ended, "exited", "it is not ended two seconds after its input closed");
  assert.deepEqual(JSON.parse(output), { text, args: ["--title=-a \"b\" %PATH% c"] });
});

const STAND_IN = `import { renameSync, writeFileSync } from "node:fs";
const [record, ...args] = process.argv.slice(2);
let text = "";
for await (const part of process.stdin.setEncoding("utf8")) text += part;
writeFileSync(record + ".tmp", JSON.stringify({ text, args, pid: process.pid }));
renameSync(record + ".tmp", record);
if (text === "hang") setInterval(() => {}, 1000);
else if (text === "fail") process.exitCode = 1;
else console.log(JSON.stringify({ threadId: "started", projectId: "project", runId: "run" }));`;

test("the desktop program gets a start as fixed arguments, the title as one of them and the text as its input", { skip: process.platform !== "win32" }, async () => {
  // The temporary folder can have a short name, which the check of the path refuses.
  const profile = realpathSync.native(newHome());
  const install = join(profile, "Programs", "t3code");
  const runtime = { version: 1, pid: process.pid, startedAt: "today", origin: "http://127.0.0.1:1234", port: 1234 };
  write(join(profile, ".t3"), { "userdata/server-runtime.json": JSON.stringify(runtime), "userdata/environment-id": local });
  write(install, { "T3 Code (Beta).exe": "no program", "resources/server.asar": "", "stand-in.mjs": STAND_IN });
  const env = { LOCALAPPDATA: profile, SystemRoot: process.env["SystemRoot"] };
  let runs = 0;
  const record = () => join(install, `seen-${String(runs)}.json`);
  const cli = desktopCli(profile, (run) => {
    runs++;
    return runProgram({ ...run, command: [process.execPath, "stand-in.mjs", record(), ...run.command.slice(1)] });
  }, env);
  const seen = () => z.object({ text: z.string(), args: z.array(z.string()), pid: z.number() }).parse(JSON.parse(readFileSync(record(), "utf8")));
  const signal = AbortSignal.timeout(20_000);
  const isUnclear = (error: unknown) => !(error instanceof NotLaunched);
  const entry = [join(install, "resources", "server.asar", "apps", "server", "dist", "bin.mjs"), "thread"];

  const text = "--json \"quoted\" & del *\nשלום\r\n";
  const { output, environmentId } = await cli({ start: profile, title: titleOf(text), text }, signal);
  assert.deepEqual([environmentId, JSON.parse(output)], [local, { threadId: "started", projectId: "project", runId: "run" }]);
  assert.deepEqual([seen().args, seen().text], [[...entry, "start", profile, "-", "--json", '--title=--json "quoted" & del *'], text]);
  const first = record();
  chmodSync(first, 0o444);
  try {
    await cli({ start: profile, title: "-t", text: "x", worktree: "origin/main" }, signal);
  } finally {
    chmodSync(first, 0o666);
  }
  assert.deepEqual(seen().args, [...entry, "start", profile, "-", "--json", "--title=-t", "--worktree=origin/main"]);
  await assert.rejects(cli({ start: profile, title: "t", text: "fail" }, signal), isUnclear);
  await assert.rejects(cli({ start: "\\\\host\\share", title: "t", text: "x" }, signal), NotLaunched);
  await assert.rejects(desktopCli(profile, undefined, env)({ start: profile, title: "t", text: "x" }, signal), NotLaunched, "a file that is no program");

  const stop = new AbortController();
  const hanging = cli({ start: profile, title: "t", text: "hang" }, stop.signal);
  await until(() => existsSync(record()) && seen().text === "hang", "the program runs");
  const { pid } = seen();
  stop.abort();
  await assert.rejects(hanging, isUnclear);
  await until(() => !isRunning(pid), "the program ended");
});

test("the demo starts only invented threads, and runs no program", async (t) => {
  const programs: unknown[] = [];
  const note = (message: unknown) => { programs.push(message); };
  subscribe("child_process", note);
  t.after(() => { unsubscribe("child_process", note); });
  const demo = await startDemoServer({ home: newHome(), folder: build, scenario: "combined" });
  stopAtEnd(demo);
  const token = demo.sessions.trade(demo.sessions.createTicket());
  const headers = { host: new URL(demo.address).host, origin: demo.address, authorization: `Bearer ${String(token)}` };
  const ask = (method: "GET" | "POST" | "PUT", url: string, payload?: object) => demo.server.inject({ method, url: THREADS_PATH + url, headers, ...(payload ? { payload } : {}) });
  const project = demo.data.sections.list("pc").flatMap(({ name }) => name.startsWith("project:") ? [name.slice("project:".length)] : [])[0] ?? "";
  const server = demo.data.sections.get("server");
  const run = server?.name === "server" ? server.data.runId : "";
  await ask("PUT", "/switch", { isOn: true });
  const begin = async (text: string, kind = "idea") => {
    const press = randomUUID();
    assert.equal((await ask("POST", "/starts", { project, press, run, kind, text })).statusCode, 200);
    for (;;) {
      const starts = hubStartsSchema.parse((await ask("GET", `/starts?project=${project}`)).json());
      const one = starts.state === "read" ? starts.starts.find((each) => each.press === press) : undefined;
      if (one?.state !== "starting") return one;
      await wait(50);
    }
  };
  const started = await begin("A bug\nwith more", "fix");
  assert.equal(started?.state, "started");
  const threads = hubThreadsSchema.parse((await ask("GET", `?project=${project}`)).json());
  assert.ok(threads.state === "read");
  assert.deepEqual(threads.threads.flatMap(({ title, state, key, start: by }) => by === undefined ? [] : [[title, state, key, by.kind]]), [["A bug", "working", started.thread, "fix"]]);
  await ask("PUT", "/demo", { t3: "unsure" });
  assert.equal((await begin("An idea"))?.state, "unclear");
  await ask("PUT", "/demo", { t3: "closed" });
  assert.equal((await begin("Another"))?.reason, "closed");
  await demo.stop();
  assert.deepEqual(programs, []);
});

/** A row of T3's list with the title and start that a look asks about, which by default is a little after now. */
const made = (threadId: string, title = "An idea", createdAt = new Date(Date.now() + 1000).toISOString()) => ({ ...listed(threadId, createdAt), title });

/** A project whose next starts get no answer from T3, so that each may have started. */
async function unclear() {
  const all = await opened();
  all.t3.onStart = () => { throw new Error("No answer."); };
  const lost = async (text = "An idea") => {
    const own = randomUUID();
    await all.press({ press: own, text });
    assert.equal((await all.settled(own))?.state, "unclear");
    return own;
  };
  const look = async (press: string, thread?: string, project = all.id) =>
    lookAnswerSchema.parse((await all.ask("POST", `${THREADS_PATH}/starts/look`, { project, press, ...(thread === undefined ? {} : { thread }) })).json());
  return { ...all, lost, look };
}

test("a look links the one thread with the title that was created since the press, and starts nothing", async () => {
  const { t3, lost, look, list } = await unclear();
  const press = await lost();
  t3.rows = [made("older", "An idea", "2020-01-01T00:00:00.000Z"), made("other", "Another idea")];
  assert.deepEqual(await look(press), { state: "none" }, "an older thread with the same title is not it");
  assert.deepEqual(statesOf(await list()), ["unclear"], "none says nothing about what started");
  t3.rows = [made("older", "An idea", "2020-01-01T00:00:00.000Z"), made("new")];
  const found = await look(press);
  assert.ok(found.state === "record");
  assert.deepEqual([found.start.state, found.start.thread, found.start.reason], ["started", t3SessionKey("new"), null]);
  const asked = t3.asked.length;
  assert.deepEqual(await look(press), found, "a second press gives what was linked");
  assert.equal(t3.asked.length, asked, "and asks T3 for nothing");
  assert.equal(t3.starts.length, 1, "a look starts nothing");
});

test("a look lists several threads for the person, and links only the one that they choose", async () => {
  const { t3, lost, look, list } = await unclear();
  const press = await lost();
  t3.rows = [made("one"), made("two")];
  const several = await look(press);
  assert.ok(several.state === "several");
  assert.deepEqual(several.matches.map(({ key }) => key).sort(), [t3SessionKey("one"), t3SessionKey("two")].sort());
  assert.deepEqual(statesOf(await list()), ["unclear"]);
  assert.equal((await look(press, t3SessionKey("foreign"))).state, "several", "a thread that does not fit is not linked");
  const chosen = await look(press, t3SessionKey("two"));
  assert.ok(chosen.state === "record" && chosen.start.thread === t3SessionKey("two"));
});

test("a thread that two starts could have made is chosen by the person, and none is linked twice", async () => {
  const { t3, lost, look } = await unclear();
  const [first, second] = [await lost(), await lost()];
  t3.rows = [made("only")];
  const either = await look(first);
  assert.ok(either.state === "several" && either.matches.length === 1);
  assert.equal((await look(second, t3SessionKey("only"))).state, "record");
  assert.deepEqual(await look(first), { state: "none" }, "another record has it now");
  assert.deepEqual(await look(first, t3SessionKey("only")), { state: "none" });
});

test("a look knows only its own project, and follows the switch and T3", async () => {
  const { t3, home, lost, look, turn, list } = await unclear();
  const press = await lost();
  t3.rows = [made("new")];
  const other = openRegistry(home).register(repository(home, "borealis"), "Borealis").id;
  assert.deepEqual(await look(press, undefined, other), { state: "gone" }, "a press of another project");
  assert.deepEqual(await look(randomUUID()), { state: "gone" });
  t3.onList = () => { throw new T3Unavailable("closed"); };
  assert.deepEqual(await look(press), { state: "closed" });
  t3.onList = () => { throw new Error("Read failed."); };
  assert.deepEqual(await look(press), { state: "unreadable" });
  const reading = held();
  t3.onList = reading.wait;
  const asked = look(press);
  await reading.reached;
  await turn(false);
  assert.deepEqual(await asked, { state: "off" });
  reading.release();
  assert.deepEqual(await look(press), { state: "off" });
  await turn(true);
  assert.deepEqual(statesOf(await list()), ["unclear"], "what was given up wrote nothing");
});

test("two presses on Look for it share one read, and a removed record is not brought back", async () => {
  const { t3, lost, look, remove, list } = await unclear();
  const press = await lost();
  t3.rows = [made("new")];
  const reading = held();
  t3.onList = reading.wait;
  const before = t3.asked.length;
  const both = [look(press), look(press)];
  await reading.reached;
  await remove(press);
  reading.release();
  assert.deepEqual(await Promise.all(both), [{ state: "gone" }, { state: "gone" }]);
  assert.equal(t3.asked.length, before + 1);
  assert.deepEqual(await list(), []);
});

test("the demo can lose the answer to a start, and the look then finds its invented thread", async (t) => {
  const demo = await startDemoServer({ home: newHome(), folder: build, scenario: "combined" });
  t.after(() => demo.stop());
  const token = demo.sessions.trade(demo.sessions.createTicket());
  const headers = { host: new URL(demo.address).host, origin: demo.address, authorization: `Bearer ${String(token)}` };
  const ask = async (method: "GET" | "POST" | "PUT", path: string, payload?: object) =>
    (await demo.server.inject({ method, url: `${THREADS_PATH}${path}`, headers, ...(payload === undefined ? {} : { payload }) })).json<unknown>();
  const project = demo.data.sections.list("pc").flatMap(({ name }) => name.startsWith("hub:") ? [name.slice("hub:".length)] : [])[0] ?? "";
  const server = demo.data.sections.get("server");
  const run = server?.name === "server" ? server.data.runId : "";
  await ask("PUT", "/switch", { isOn: true });
  await ask("PUT", "/demo", { t3: "lost" });
  const press = randomUUID();
  await ask("POST", "/starts", { project, press, run, kind: "idea", text: "A lost answer" });
  for (;;) {
    const read = hubStartsSchema.parse(await ask("GET", `/starts?project=${project}`));
    if (read.state === "read" && read.starts[0]?.state === "unclear") break;
    await wait(20);
  }
  const found = lookAnswerSchema.parse(await ask("POST", "/starts/look", { project, press }));
  assert.ok(found.state === "record" && found.start.state === "started");
});

/** An unclear start, then a second one with the same title that is still on its way while the person looks for the first. */
async function rivals(threadId = "only") {
  const all = await unclear();
  const first = await all.lost();
  const holding = holdStarts(all.t3, threadId);
  const second = randomUUID();
  await all.press({ press: second, text: "An idea" });
  await holding.reached;
  all.t3.rows = [made(threadId)];
  const rows = async () => {
    const starts = await all.list();
    assert.ok(starts !== "off");
    return new Map(starts.map(({ press, state, thread }) => [press, [state, thread]]));
  };
  return { ...all, first, second, holding, rows };
}

test("a thread that was linked by hand goes back to unclear when T3 answers that another start made it", async () => {
  const { first, second, holding, rows, look, settled } = await rivals();
  assert.equal((await look(first, t3SessionKey("only"))).state, "record");
  holding.release();
  await settled(second);
  assert.deepEqual(await rows(), new Map([[first, ["unclear", null]], [second, ["started", t3SessionKey("only")]]]));
  assert.deepEqual(await look(first), { state: "none" });
});

test("a thread that T3 answered first cannot be linked by hand to another start", async () => {
  const { first, second, holding, rows, look, settled } = await rivals();
  holding.release();
  await settled(second);
  assert.deepEqual(await look(first, t3SessionKey("only")), { state: "none" });
  assert.deepEqual(await rows(), new Map([[first, ["unclear", null]], [second, ["started", t3SessionKey("only")]]]));
});

/** Changes the records between a look's choice and its write, as another writer would. */
function beforeLink(t: TestContext, change: (records: StartRecords) => void): void {
  const link: unknown = Reflect.get(StartRecords.prototype, "link");
  t.mock.method(StartRecords.prototype, "link", function (this: StartRecords, ...args: Parameters<StartRecords["link"]>): unknown {
    change(this);
    assert.ok(typeof link === "function");
    return Reflect.apply(link, this, args);
  });
}

test("a link that is refused is answered from what is true then, never from the old matches", async (t) => {
  for (const [change, state] of [
    [(records: StartRecords, press: string, id: string) => { records.remove(id, press); }, "gone"],
    [(records: StartRecords, _press: string, id: string) => {
      const taker = randomUUID();
      records.begin({ press: taker, project: id, title: "Another", kind: "idea", pressedAt: new Date().toISOString(), base: null }, undefined);
      records.end(taker, { state: "started", thread: "new", environment: local });
    }, "none"],
    [(records: StartRecords, _press: string, id: string) => {
      records.begin({ press: randomUUID(), project: id, title: "An idea", kind: "idea", pressedAt: new Date().toISOString(), base: null }, undefined);
    }, "several"],
  ] as const) {
    await t.test(state, async (inner) => {
      const { t3, id, lost, look } = await unclear();
      const press = await lost();
      t3.rows = [made("new")];
      beforeLink(inner, (records) => { change(records, press, id); });
      assert.equal((await look(press)).state, state);
    });
  }
});
