import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { readRecord } from "../../server/instance/index.ts";
import { openRegistry, t3SessionKey } from "../../server/library/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { NotLaunched, runProgram, type SendCommand, T3Unavailable } from "../../server/programs/index.ts";
import { desktopCli, type T3Cli } from "../../server/t3-sync/index.ts";
import { type HubReply, REPLIES_PATH, replyAnswerSchema, replyPressSchema } from "../../shared/hub-replies.ts";
import { hubThreadsSchema, LONGEST_TEXT, threadMessagesSchema, THREADS_PATH } from "../../shared/hub-threads.ts";
import { startDemoServer } from "./demo-server.ts";
import { build, newHome, start, stopAtEnd } from "./fixtures.ts";
import { repository, write } from "./git-fixture.ts";
import { isRunning, until } from "./provider-fixture.ts";
import { signInTo } from "./sign-in-fixture.ts";

type Said = Awaited<ReturnType<T3Cli>>;
const local = "this-pc";
const said = (value: unknown, environmentId = local): Said => ({ environmentId, output: JSON.stringify(value) });
const wait = (ms: number) => new Promise((resolve) => { setTimeout(resolve, ms); });
const listed = (threadId: string, more: object = {}) => ({
  threadId, projectId: "project", title: `Title of ${threadId}`, status: "running", waitingForInput: false,
  createdAt: "2026-12-20T12:00:00.000Z", updatedAt: "2026-12-20T12:00:00.000Z", ...more,
});

/** A T3 with threads, whose list, look and send do what a test says, and which remembers what it was asked. */
class FakeT3 {
  readonly asked: Parameters<T3Cli>[0][] = [];
  rows: unknown = [listed("one"), listed("two")];
  /** What waits in each thread, in T3's own words. */
  waits: Record<string, unknown> = { pendingRequestCount: 0 };
  onList: (signal: AbortSignal) => unknown = () => undefined;
  onShow: (signal: AbortSignal) => unknown = () => undefined;
  onSend: (command: SendCommand, signal: AbortSignal) => Said | Promise<Said> = ({ send }) => said({ threadId: send, runId: "run", delivery: "queued" });

  get sent(): SendCommand[] { return this.asked.filter((command) => "send" in command); }

  ask(...questions: string[]): void { this.waits = { pendingRequestCount: questions.length, pendingQuestionRequestIds: questions }; }

  readonly cli: T3Cli = async (command, signal) => {
    this.asked.push(command);
    if ("list" in command) {
      await this.onList(signal);
      return said(this.rows);
    }
    if ("send" in command) return await this.onSend(command, signal);
    assert.ok("show" in command, "nothing here starts a thread");
    await this.onShow(signal);
    return said({ thread: { threadId: command.show, projectId: "project", ...this.waits }, messages: [] });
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

function holdSends(t3: FakeT3) {
  const holding = held();
  t3.onSend = async ({ send }) => {
    await holding.wait();
    return said({ threadId: send, delivery: "started" });
  };
  return holding;
}

async function served(t3: FakeT3, home: string, id: string) {
  const running = await start({ home, t3: t3.cli });
  const ask = await signInTo(running, home);
  const run = readRecord(openPrivateFolder(home, { create: true }))?.run?.id ?? "";
  const messages = async (threadId = "one") => threadMessagesSchema.parse((await ask("GET", `${THREADS_PATH}/messages?project=${id}&thread=${t3SessionKey(threadId)}`)).json());
  /** What a page gets that reads the thread now. */
  const shown = async (threadId = "one") => {
    const read = await messages(threadId);
    assert.ok(read.state === "read" && read.waiting !== null);
    return read.waiting.digest;
  };
  const post = (body: object) => ask("POST", REPLIES_PATH, { project: id, thread: t3SessionKey("one"), press: randomUUID(), run, attempt: 1, text: "Go on", ...body });
  const find = async (press: string, more: Record<string, string> = {}) =>
    replyPressSchema.parse((await ask("GET", `${REPLIES_PATH}/press?${new URLSearchParams({ project: id, thread: t3SessionKey("one"), press, run, ...more }).toString()}`)).json());
  const settled = async (press: string, more: Record<string, string> = {}): Promise<HubReply> => {
    for (;;) {
      const found = await find(press, more);
      assert.ok(found.state === "known");
      if (found.reply.state !== "sending") return found.reply;
      await wait(5);
    }
  };
  return {
    running, ask, run, messages, shown, post, find, settled,
    turn: (isOn: boolean) => ask("PUT", `${THREADS_PATH}/switch`, { isOn }),
    /** Reads the thread as a page does, unless `shown` says what it read, presses and waits for the result. */
    reply: async (body: { shown?: string; text?: string } = {}) => {
      const press = randomUUID();
      const accepted = replyAnswerSchema.parse((await post({ press, ...body, shown: body.shown ?? await shown() })).json());
      assert.ok(accepted.state === "accepted");
      return settled(press);
    },
  };
}

async function opened(t3 = new FakeT3()) {
  const home = newHome();
  const { id, path } = openRegistry(home).register(repository(home, "atlas"), "Atlas");
  const server = await served(t3, home, id);
  assert.equal((await server.turn(true)).statusCode, 200);
  return { t3, home, id, path, ...server };
}

const result = ({ state, reason, isOther }: HubReply) => [state, reason, isOther];

test("a reply is accepted at once, then the thread is looked up and looked at, and then it is sent once", async () => {
  const { t3, post, shown, settled, find, path } = await opened();
  const digest = await shown();
  t3.asked.length = 0;
  const [checking, sending] = [held(), holdSends(t3)];
  t3.onList = checking.wait;
  const press = randomUUID();
  const text = "  --json \"quoted\"\r\nשלום 👩‍🚀\n";
  const accepted = replyAnswerSchema.parse((await post({ press, shown: digest, text })).json());
  assert.deepEqual(accepted, { state: "accepted", reply: { attempt: 1, state: "sending", reason: null, isOther: false } });
  await checking.reached;
  assert.deepEqual(t3.asked, [{ list: path }]);
  checking.release();
  await sending.reached;
  assert.deepEqual(t3.asked, [{ list: path }, { show: "one" }, { send: "one", text }], "the message is exactly what the person typed");
  assert.equal((await find(press)).state, "known");
  sending.release();
  assert.deepEqual(result(await settled(press)), ["sent", null, false]);
});

test("the same press sends once: twice at once, after a change and long after", async () => {
  const { t3, post, shown, settled } = await opened();
  const digest = await shown();
  const sending = holdSends(t3);
  const press = randomUUID();
  const answers = await Promise.all([1, 2, 3].map(async (attempt) => replyAnswerSchema.parse((await post({ press, shown: digest, attempt, text: `Text ${String(attempt)}` })).json())));
  assert.deepEqual(answers.map((one) => one.state === "accepted" && one.reply.attempt), [1, 1, 1], "each answer names the attempt that counts");
  await sending.reached;
  sending.release();
  await settled(press);
  const late = replyAnswerSchema.parse((await post({ press, shown: digest, attempt: 4 })).json());
  assert.ok(late.state === "accepted" && late.reply.state === "sent" && late.reply.attempt === 1);
  assert.deepEqual(t3.sent, [{ send: "one", text: "Text 1" }]);
});

test("a thread takes one reply at a time, and another thread is not held up", async () => {
  const { t3, post, shown, settled, find } = await opened();
  const [one, two] = [await shown("one"), await shown("two")];
  const sending = holdSends(t3);
  const [first, second, third] = [randomUUID(), randomUUID(), randomUUID()];
  assert.equal((await post({ press: first, shown: one })).statusCode, 200);
  const refused = await post({ press: second, shown: one });
  assert.equal(refused.statusCode, 409);
  assert.match(refused.body, /"busy"/);
  assert.deepEqual(await find(second), { state: "never" }, "its ID can be used again");
  const other = { thread: t3SessionKey("two") };
  assert.equal((await post({ press: third, shown: two, ...other })).statusCode, 200);
  await until(() => t3.sent.length === 2, "both threads have a send");
  sending.release();
  await settled(first);
  await settled(third, other);
  assert.equal((await post({ press: second, shown: one })).statusCode, 200);
  await settled(second);
  assert.deepEqual(t3.sent.map(({ send }) => send).sort(), ["one", "one", "two"]);
});

test("one question gets the reply as its answer", async () => {
  const { t3, reply } = await opened();
  t3.ask("question-a");
  t3.onSend = ({ send }) => said({ threadId: send, requestId: "question-a", delivery: "answered" });
  assert.deepEqual(result(await reply()), ["answered", null, false]);
  assert.equal(t3.sent.length, 1);
});

test("nothing is sent when what waits is not what the page showed", async () => {
  const { t3, reply, shown } = await opened();
  const kinds: Record<string, () => void> = {
    nothing: () => { t3.ask(); },
    question: () => { t3.ask("question-a"); },
    another: () => { t3.ask("question-b"); },
    permission: () => { t3.waits = { pendingRequestCount: 1 }; },
    both: () => { t3.waits = { pendingRequestCount: 2, pendingQuestionRequestIds: ["question-a"] }; },
  };
  for (const [before, set] of Object.entries(kinds)) {
    set();
    const digest = await shown();
    for (const [after, change] of Object.entries(kinds)) {
      if (after === before) continue;
      change();
      assert.deepEqual(result(await reply({ shown: digest })), ["not-sent", "changed", false], `${before}, then ${after}`);
    }
  }
  assert.deepEqual(t3.sent, []);
});

test("a question that comes up during the check stops the send", async () => {
  const { t3, reply, shown } = await opened();
  const digest = await shown();
  t3.onList = () => { t3.ask("question-a"); };
  assert.deepEqual(result(await reply({ shown: digest })), ["not-sent", "changed", false]);
  assert.deepEqual(t3.sent, []);
});

test("a permission request is never answered: the reply is a message beside it", async () => {
  const { t3, reply } = await opened();
  t3.waits = { pendingRequestCount: 1 };
  assert.deepEqual(result(await reply()), ["sent", null, false]);
  assert.deepEqual(t3.asked.map((command) => Object.keys(command)[0]).slice(-3), ["list", "show", "send"], "T3 gets no other command");
});

test("several questions, and a thread where T3 is not clear about them, get nothing", async () => {
  const { t3, reply, shown, messages } = await opened();
  t3.ask("question-a", "question-b");
  assert.deepEqual(result(await reply()), ["not-sent", "several", false]);
  const digest = await shown();
  for (const unclear of [{}, { pendingRequestCount: 1, pendingQuestionRequestIds: ["a", "b"] }, { pendingRequestCount: 1, pendingQuestionRequestIds: null }]) {
    t3.waits = unclear;
    const read = await messages();
    assert.ok(read.state === "read" && read.waiting === null);
    assert.deepEqual(result(await reply({ shown: digest })), ["not-sent", "unreadable", false]);
  }
  assert.deepEqual(t3.sent, []);
});

test("the page hears when T3 took the reply for something else than it showed", async () => {
  const { t3, reply } = await opened();
  t3.onSend = ({ send }) => said({ threadId: send, requestId: "question-a", delivery: "answered" });
  assert.deepEqual(result(await reply()), ["answered", null, true], "a question came up after the check");
  t3.ask("question-a");
  t3.onSend = ({ send }) => said({ threadId: send, requestId: "question-b", delivery: "answered" });
  assert.deepEqual(result(await reply()), ["answered", null, true], "another question took it");
  t3.onSend = ({ send }) => said({ threadId: send, delivery: "started" });
  assert.deepEqual(result(await reply()), ["sent", null, true], "the question was gone");
});

test("a check that fails sends nothing, and says why", async () => {
  const { t3, shown, reply } = await opened();
  const digest = await shown();
  const cases = [[new T3Unavailable("closed"), "closed"], [new T3Unavailable("unsupported"), "unsupported"], [new Error("Read failed."), "unreadable"]] as const;
  for (const step of ["onList", "onShow"] as const) {
    for (const [error, reason] of cases) {
      t3[step] = () => { throw error; };
      assert.deepEqual(result(await reply({ shown: digest })), ["not-sent", reason, false], step);
    }
    t3[step] = () => undefined;
  }
  for (const [rows, reason] of [
    [[listed("two")], "gone"], [[], "gone"], [[listed("one", { environmentId: "another-pc" })], "unreadable"],
    [[listed("one"), listed("two", { projectId: "another" })], "unreadable"], [[listed("one"), listed("one")], "unreadable"],
  ] as const) {
    t3.rows = rows;
    assert.deepEqual(result(await reply({ shown: digest })), ["not-sent", reason, false], JSON.stringify(rows));
  }
  t3.rows = [listed("one")];
  for (const other of [{ threadId: "two" }, { projectId: "another" }, { environmentId: "another-pc" }]) {
    t3.waits = { pendingRequestCount: 0, ...other };
    assert.deepEqual(result(await reply({ shown: digest })), ["not-sent", "unreadable", false], "T3 showed another thread");
  }
  assert.deepEqual(t3.sent, []);
});

test("after the send only T3's own confirmation counts", async () => {
  const { t3, reply } = await opened();
  t3.ask("question-a");
  const outcomes: (() => Said)[] = [
    () => { throw new Error("Read failed."); }, () => ({ environmentId: local, output: "" }), () => ({ environmentId: local, output: "Answered." }),
    () => said({}), () => said({ threadId: "one" }), () => said({ threadId: "one", delivery: "maybe" }), () => said({ threadId: "one", delivery: "answered" }),
    () => said({ threadId: "two", delivery: "queued" }), () => said({ threadId: "one", delivery: "queued" }, "another-pc"),
  ];
  for (const outcome of outcomes) {
    t3.onSend = outcome;
    assert.deepEqual(result(await reply()), ["unclear", null, false], outcome.toString());
  }
  assert.equal(t3.sent.length, outcomes.length, "none of them was tried again");
  for (const [error, reason] of [[new T3Unavailable("closed"), "closed"], [new NotLaunched(), "failed"]] as const) {
    t3.onSend = () => { throw error; };
    assert.deepEqual(result(await reply()), ["not-sent", reason, false], "T3's program was certainly not run");
  }
});

test("a send that T3 never confirms ends as unclear after 30 seconds, and the thread is free again", async (t) => {
  const { t3, shown, reply } = await opened();
  const digest = await shown();
  const limits: number[] = [];
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    limits.push(ms);
    return timeout(ms === 30_000 ? 50 : ms);
  });
  t3.onSend = (_command, signal) => new Promise((_resolve, reject) => { signal.addEventListener("abort", () => { reject(new Error("Cut off.")); }, { once: true }); });
  assert.deepEqual(result(await reply({ shown: digest })), ["unclear", null, false]);
  assert.ok(limits.includes(30_000));
  t3.onSend = ({ send }) => said({ threadId: send, delivery: "queued" });
  assert.deepEqual(result(await reply()), ["sent", null, false]);
  assert.equal(t3.sent.length, 2);
});

test("a read that began before a reply ended does not say what waits after it", async () => {
  const { t3, id, ask, messages, shown, post, settled } = await opened();
  t3.ask("question-a");
  const digest = await shown();
  const sending = holdSends(t3);
  const press = randomUUID();
  await post({ press, shown: digest });
  await sending.reached;
  const [early, listing] = [held(), held()];
  t3.onShow = early.wait;
  const before = messages();
  await early.reached;
  t3.onList = listing.wait;
  const listBefore = ask("GET", `${THREADS_PATH}?project=${id}`);
  await listing.reached;
  sending.release();
  await settled(press);
  const asked = t3.asked.length;
  [t3.onShow, t3.onList] = [() => undefined, () => undefined];
  t3.ask();
  assert.notEqual(await shown(), digest);
  assert.equal((await ask("GET", `${THREADS_PATH}?project=${id}`)).statusCode, 200);
  assert.deepEqual(t3.asked.slice(asked).map((command) => Object.keys(command)[0]), ["list", "show", "list"], "both were asked for anew");
  early.release();
  listing.release();
  await Promise.all([before, listBefore]);
});

for (const step of ["onList", "onShow"] as const) {
  test(`the switch counts until the send, also when it is turned on again during the check (${step})`, async () => {
    const { t3, turn, post, shown, settled, find } = await opened();
    const digest = await shown();
    const checking = held();
    t3[step] = checking.wait;
    const press = randomUUID();
    await post({ press, shown: digest });
    await checking.reached;
    await turn(false);
    assert.deepEqual(await find(press), { state: "known", reply: { attempt: 1, state: "not-sent", reason: "off", isOther: false } }, "it says so at once");
    assert.deepEqual((await post({ shown: digest })).json(), { state: "off" });
    await turn(true);
    checking.release();
    await wait(50);
    assert.deepEqual(result(await settled(press)), ["not-sent", "off", false]);
    assert.deepEqual(t3.sent, []);
  });
}

test("the consent file is read again just before the send, whoever changed it", async () => {
  const { t3, home, shown, reply } = await opened();
  const digest = await shown();
  t3.onShow = () => { openPrivateFolder(home, { create: true }).write("t3-actions", "disabled"); };
  assert.deepEqual(result(await reply({ shown: digest })), ["not-sent", "off", false]);
  assert.deepEqual(t3.sent, []);
});

test("turning the switch off does not take back what T3 already has", async () => {
  const { t3, turn, post, shown, settled } = await opened();
  const digest = await shown();
  const sending = holdSends(t3);
  const press = randomUUID();
  await post({ press, shown: digest });
  await sending.reached;
  await turn(false);
  sending.release();
  assert.deepEqual(result(await settled(press)), ["sent", null, false], "and the page still hears of it");
});

test("a press counts only for its own thread and project", async () => {
  const { t3, home, post, shown, find, settled } = await opened();
  const digest = await shown();
  const press = randomUUID();
  await post({ press, shown: digest });
  await settled(press);
  const other = openRegistry(home).register(repository(home, "borea"), "Borea").id;
  for (const elsewhere of [{ project: other }, { thread: t3SessionKey("two") }]) {
    assert.deepEqual(await find(press, elsewhere), { state: "forgotten" });
    const refused = await post({ press, shown: digest, ...elsewhere });
    assert.equal(refused.statusCode, 409);
    assert.match(refused.body, /"press-used"/);
  }
  assert.equal(t3.sent.length, 1);
});

test("a thread of another project is never sent to", async () => {
  const { t3, home, path, post, shown, settled } = await opened();
  const digest = await shown();
  const other = openRegistry(home).register(repository(home, "borea"), "Borea");
  const mine = t3.rows;
  // Each project has threads of its own, as in T3.
  t3.onList = () => {
    const last = t3.asked.at(-1);
    t3.rows = last !== undefined && "list" in last && last.list === path ? mine : [listed("three", { projectId: "borea" })];
  };
  const press = randomUUID();
  await post({ press, project: other.id, shown: digest });
  assert.deepEqual(result(await settled(press, { project: other.id })), ["not-sent", "gone", false]);
  assert.deepEqual(t3.sent, []);
});

test("a project that is removed during the check sends nothing", async () => {
  const { t3, home, id, post, shown, reply } = await opened();
  const digest = await shown();
  t3.onShow = () => { openRegistry(home).remove(id); };
  assert.deepEqual(result(await reply({ shown: digest })), ["not-sent", "unreadable", false]);
  assert.deepEqual(t3.sent, []);
  assert.equal((await post({ shown: digest })).statusCode, 404);
});

test("the page cannot name a T3 ID, a folder or an option, and sends only text that shows something", async () => {
  const { t3, post, shown, reply } = await opened();
  const digest = await shown();
  const asked = t3.asked.length;
  for (const body of [
    { send: "one" }, { threadId: "one" }, { path: "C:\\elsewhere" }, { questions: ["question-a"] }, { wait: true }, { thread: "one" }, { press: "1" }, { project: "../atlas" },
    { shown: undefined }, { shown: null }, { run: undefined }, { attempt: 0 }, { text: "" }, { text: " \n\t " }, { text: "\u200b\u3164\u2800" }, { text: "x".repeat(LONGEST_TEXT + 1) },
  ]) assert.equal((await post({ shown: digest, ...body })).statusCode, 400, JSON.stringify(body).slice(0, 80));
  assert.equal(t3.asked.length, asked);
  assert.equal((await reply({ text: "\u0001".repeat(LONGEST_TEXT - 1) + "x" })).state, "sent", "the longest text fits a request");
});

for (const step of ["onList", "onShow", "onSend"] as const) {
  const expected = step === "onSend" ? "unclear" : "not-sent";
  test(`a stop during ${step} ends the reply as ${expected}, and a restart sends nothing`, async () => {
    const { t3, running, post, shown, home, id, run } = await opened();
    const digest = await shown();
    const reached = Promise.withResolvers<AbortSignal>();
    const hang = (signal: AbortSignal) => {
      reached.resolve(signal);
      return new Promise<Said>((_resolve, reject) => { signal.addEventListener("abort", () => { reject(new Error("Cut off.")); }, { once: true }); });
    };
    if (step === "onSend") t3.onSend = (_command, signal) => hang(signal);
    else t3[step] = hang;
    const press = randomUUID();
    await post({ press, shown: digest });
    const signal = await reached.promise;
    const from = performance.now();
    await running.stop();
    assert.ok(performance.now() - from < 4500);
    assert.ok(signal.aborted, "what runs is ended");
    const log = readdirSync(home, { recursive: true, encoding: "utf8" }).find((name) => name.endsWith("server.log")) ?? "";
    assert.match(readFileSync(join(home, log), "utf8"), new RegExp(`"event":"hub-reply-${expected}"`));

    const asked = t3.asked.length;
    t3.onList = () => undefined;
    t3.onShow = () => undefined;
    t3.onSend = ({ send }) => said({ threadId: send, delivery: "queued" });
    const next = await served(t3, home, id);
    assert.deepEqual(await next.find(press, { run }), { state: "forgotten" }, "nobody knows any more what became of it");
    const refused = await next.post({ press, shown: digest, run });
    assert.equal(refused.statusCode, 409);
    assert.match(refused.body, /"server-restarted".*Nothing was sent/);
    await wait(50);
    assert.equal(t3.asked.length, asked, "neither the restart nor the same press asks T3 for anything");
    assert.equal(await next.shown(), digest, "the page can tell that the same thing still waits");
    assert.equal((await next.reply()).state, "sent");
  });
}

test("nothing of a reply is stored or logged", async () => {
  const { t3, reply, home, running } = await opened();
  await reply({ text: "Zanzibar" });
  t3.onSend = () => { throw new Error("Quetzal failure"); };
  await reply({ text: "Zanzibar" });
  await running.stop();
  const files = readdirSync(home, { recursive: true, encoding: "utf8" }).map((name) => join(home, name)).filter((path) => statSync(path).isFile());
  for (const path of files) assert.doesNotMatch(readFileSync(path, "latin1"), /Zanzibar|Quetzal|Title of one/, path);
  assert.match(readFileSync(files.find((path) => path.endsWith("server.log")) ?? "", "utf8"), /"event":"hub-reply-sent"[^]*"event":"hub-reply-unclear"/);
});

const STAND_IN = `import { renameSync, writeFileSync } from "node:fs";
let text = "";
for await (const part of process.stdin.setEncoding("utf8")) text += part;
writeFileSync("seen", JSON.stringify({ text, args: process.argv.slice(2), pid: process.pid }));
renameSync("seen", "seen.json");
if (text === "hang") setInterval(() => {}, 1000);
else if (text === "fail") process.exitCode = 1;
else setTimeout(() => { console.log(JSON.stringify({ threadId: process.argv[5], delivery: "queued" })); }, 2300);`;

test("the desktop program gets a reply as fixed arguments and the text as its input", { skip: process.platform !== "win32" }, async () => {
  // The temporary folder can have a short name, which the check of the path refuses.
  const profile = realpathSync.native(newHome());
  const install = join(profile, "Programs", "t3code");
  const runtime = { version: 1, pid: process.pid, startedAt: "today", origin: "http://127.0.0.1:1234", port: 1234 };
  write(join(profile, ".t3"), { "userdata/server-runtime.json": JSON.stringify(runtime), "userdata/environment-id": local });
  write(install, { "T3 Code (Beta).exe": "no program", "resources/server.asar": "", "stand-in.mjs": STAND_IN });
  const env = { LOCALAPPDATA: profile, SystemRoot: process.env["SystemRoot"] };
  const cli = desktopCli(profile, (run) => runProgram({ ...run, command: [process.execPath, "stand-in.mjs", ...run.command.slice(1)] }), env);
  const seen = () => z.object({ text: z.string(), args: z.array(z.string()), pid: z.number() }).parse(JSON.parse(readFileSync(join(install, "seen.json"), "utf8")));
  const signal = AbortSignal.timeout(20_000);
  const isUnclear = (error: unknown) => !(error instanceof NotLaunched);

  const text = "--wait \"quoted\" & del *\nשלום 👩‍🚀\r\n\n";
  const { output, environmentId } = await cli({ send: "command:abc%3A1", text }, signal);
  assert.deepEqual([environmentId, JSON.parse(output)], [local, { threadId: "command:abc%3A1", delivery: "queued" }], "it runs on after its input closed");
  const entry = join(install, "resources", "server.asar", "apps", "server", "dist", "bin.mjs");
  assert.deepEqual([seen().args, seen().text], [[entry, "thread", "send", "command:abc%3A1", "-", "--json"], text]);
  await assert.rejects(cli({ send: "one", text: "fail" }, signal), isUnclear);
  await assert.rejects(cli({ send: "--wait", text: "x" }, signal), NotLaunched, "an option is no thread");
  await assert.rejects(desktopCli(profile, undefined, env)({ send: "one", text: "x" }, signal), NotLaunched, "a file that is no program");

  const stop = new AbortController();
  const hanging = cli({ send: "one", text: "hang" }, stop.signal);
  await until(() => seen().text === "hang", "the program runs");
  const { pid } = seen();
  stop.abort();
  await assert.rejects(hanging, isUnclear);
  await until(() => !isRunning(pid), "the program ended");
});

test("the demo sends only to invented threads, and runs no program", async (t) => {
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
  const row = async (title: string) => {
    const read = hubThreadsSchema.parse((await ask("GET", `?project=${project}`)).json());
    const found = read.state === "read" ? read.threads.find((one) => one.title === title) : undefined;
    assert.ok(found);
    return found;
  };
  const read = async (title: string) => {
    const { key } = await row(title);
    const answer = threadMessagesSchema.parse((await ask("GET", `/messages?project=${project}&thread=${key}`)).json());
    assert.ok(answer.state === "read" && answer.waiting !== null);
    return { key, messages: answer.messages.map(({ text }) => text), waiting: answer.waiting };
  };
  const reply = async (title: string, text: string, shown?: string) => {
    const { key, waiting } = await read(title);
    const press = randomUUID();
    assert.equal((await ask("POST", "/replies", { project, thread: key, press, run, attempt: 1, text, shown: shown ?? waiting.digest })).statusCode, 200);
    for (;;) {
      const found = replyPressSchema.parse((await ask("GET", `/replies/press?${new URLSearchParams({ project, thread: key, press, run }).toString()}`)).json());
      assert.ok(found.state === "known");
      if (found.reply.state !== "sending") return result(found.reply);
      await wait(50);
    }
  };
  const [digest, permission, answered] = ["A weekly digest of what merged", "Clear out old preview folders", "Why does the receiver keep two copies of a feed?"] as const;
  const asked = (await read(digest)).waiting.digest;
  await ask("PUT", "/demo", { t3: "unsure" });
  assert.deepEqual(await reply(digest, "On the Dashboard"), ["unclear", null, false]);
  assert.equal((await read(digest)).waiting.digest, asked, "the question still waits");
  await ask("PUT", "/demo", { t3: "answers" });
  assert.deepEqual(await reply(digest, "On the Dashboard"), ["answered", null, false]);
  const after = await read(digest);
  assert.deepEqual([after.messages.slice(-2), after.waiting.questions, (await row(digest)).state], [["On the Dashboard", "Got it. (Invented reply.)"], 0, "working"]);
  assert.deepEqual(await reply(digest, "Again", asked), ["not-sent", "changed", false], "a page that still shows the question");
  assert.deepEqual(await reply(permission, "Only two of them"), ["sent", null, false]);
  assert.equal((await read(permission)).waiting.permissions, 1, "the permission request is still there");
  assert.deepEqual(await reply(answered, "Thanks"), ["sent", null, false]);
  await demo.stop();
  assert.deepEqual(programs, []);
});
