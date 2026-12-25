import assert from "node:assert/strict";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { hubEntryWords, hubTimeline, shownType } from "../../client/hub/activity-model.ts";
import { hiddenWords } from "../../client/hub/still-open-model.ts";
import { contradicts, moreWords, unreadMessagesWords, waitingWords } from "../../client/hub/threads-words.ts";
import { openDemoCore } from "../../server/data/index.ts";
import { Pairing } from "../../server/devices/index.ts";
import { Identity } from "../../server/identity/index.ts";
import { openRegistry, t3SessionKey } from "../../server/library/index.ts";
import { createServer, routesOf } from "../../server/listener/index.ts";
import { noLog } from "../../server/log/index.ts";
import { runProgram, T3Unavailable } from "../../server/programs/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import type { T3Cli } from "../../server/t3-sync/index.ts";
import { lastMessages, listProject } from "../../server/t3-threads/reader.ts";
import { hubThreadsSchema, threadMessagesSchema, THREADS_PATH } from "../../shared/hub-threads.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { startDemoServer } from "./demo-server.ts";
import { build, BUILD_INFO, newHome, start, stopAtEnd } from "./fixtures.ts";
import { repository } from "./git-fixture.ts";
import { signInTo } from "./sign-in-fixture.ts";

const HOUR = 3_600_000;
const START = Date.UTC(2026, 11, 20, 12);
const at = (hours: number) => new Date(START + hours * HOUR).toISOString();
const local = "this-pc";
const digest = "0".repeat(64);

type Row = Record<string, unknown> & { threadId: string };
const row = (threadId: string, more: Record<string, unknown> = {}): Row => ({
  threadId, projectId: "project", title: `Title of ${threadId}`, status: "completed", waitingForInput: false,
  createdAt: at(0), updatedAt: at(1), link: `https://app.t3.codes/a/${local}/${threadId}`, ...more,
});

interface FakeT3 {
  asked: Parameters<T3Cli>[0][];
  /** The environment that answers for a thread. The list always comes from `local`. */
  environment: string;
  /** What differs in the thread that T3 shows. */
  detail: Record<string, unknown>;
  cli: T3Cli;
}

/** A T3 that lists `rows` and gives `messages`, and remembers what it was asked. */
function fakeT3(rows: () => unknown, messages: unknown = [{ role: "user", text: "Hello" }]): FakeT3 {
  const t3: FakeT3 = {
    asked: [], environment: local, detail: {},
    cli: (command) => {
      t3.asked.push(command);
      if ("list" in command) return Promise.resolve({ environmentId: local, output: JSON.stringify(rows()) });
      if (!("show" in command)) return Promise.reject(new Error("Nothing starts or is sent here."));
      return Promise.resolve({
        environmentId: t3.environment,
        output: JSON.stringify({ thread: { threadId: command.show, projectId: "project", ...t3.detail }, messages }),
      });
    },
  };
  return t3;
}

async function opened(cli: T3Cli, isOn = true) {
  const home = newHome();
  const { id, path } = openRegistry(home).register(repository(home, "atlas"), "Atlas");
  const running = await start({ home, t3: cli });
  const ask = await signInTo(running, home);
  if (isOn) assert.equal((await ask("PUT", `${THREADS_PATH}/switch`, { isOn: true })).statusCode, 200);
  return {
    home, id, path, running, ask,
    list: async () => hubThreadsSchema.parse((await ask("GET", `${THREADS_PATH}?project=${id}`)).json()),
    read: async (threadId: string) => threadMessagesSchema.parse((await ask("GET", `${THREADS_PATH}/messages?project=${id}&thread=${t3SessionKey(threadId)}`)).json()),
  };
}

test("nothing is asked of T3 until the switch is on, and again once it is off", async () => {
  const t3 = fakeT3(() => [row("one")]);
  const { ask, list, read, home, id } = await opened(t3.cli, false);
  assert.deepEqual(await list(), { state: "off" });
  assert.deepEqual(await read("one"), { state: "off" });
  assert.deepEqual(t3.asked, []);

  await ask("PUT", `${THREADS_PATH}/switch`, { isOn: true });
  assert.equal((await list()).state, "read");
  assert.equal(readFileSync(join(home, ".upshot-dashboard", "app", "t3-actions"), "utf8"), "enabled");
  await ask("PUT", `${THREADS_PATH}/switch`, { isOn: false });
  const before = t3.asked.length;
  assert.deepEqual([await list(), await read("one")], [{ state: "off" }, { state: "off" }]);
  assert.equal(t3.asked.length, before);
  assert.equal((await ask("PUT", `${THREADS_PATH}/switch`, { isOn: true, project: id })).statusCode, 400);
});

test("a switch that is turned off during a read withholds what the read found", async () => {
  const held = Promise.withResolvers<undefined>();
  const asked = Promise.withResolvers<undefined>();
  const { ask, list } = await opened(async () => {
    asked.resolve(undefined);
    await held.promise;
    return { environmentId: local, output: JSON.stringify([row("one")]) };
  });
  const [first, second] = [list(), list()];
  await asked.promise;
  await ask("PUT", `${THREADS_PATH}/switch`, { isOn: false });
  held.resolve(undefined);
  assert.deepEqual([await first, await second], [{ state: "off" }, { state: "off" }]);
});

test("a switch that is turned off while T3 lists asks for no messages after it", async () => {
  const held = Promise.withResolvers<undefined>();
  const listing = Promise.withResolvers<undefined>();
  const t3 = fakeT3(() => [row("one")]);
  const { ask, read } = await opened(async (command, signal) => {
    listing.resolve(undefined);
    await held.promise;
    return t3.cli(command, signal);
  });
  const answer = read("one");
  await listing.promise;
  await ask("PUT", `${THREADS_PATH}/switch`, { isOn: false });
  held.resolve(undefined);
  assert.deepEqual(await answer, { state: "off" });
  assert.deepEqual(t3.asked.map((command) => Object.keys(command)), [["list"]]);
});

for (const asks of ["list", "messages"] as const) {
  test(`turning the switch off ends a running read of the ${asks}, and a later one starts afresh`, async () => {
    const held: { signal: AbortSignal; settle: PromiseWithResolvers<undefined> }[] = [];
    const t3 = fakeT3(() => [row("one")]);
    let isHolding = true;
    const { ask, list, read } = await opened(async (command, signal) => {
      // This T3 does not listen to the signal, so that a read that was given up settles late.
      if (isHolding && ("list" in command) === (asks === "list")) {
        const settle = Promise.withResolvers<undefined>();
        held.push({ signal, settle });
        await settle.promise;
      }
      return t3.cli(command, signal);
    });
    const request = () => asks === "list" ? list() : read("one");
    const started = async (count: number) => { while (held.length < count) await new Promise((resolve) => { setTimeout(resolve, 5); }); };

    const withheld = request();
    await started(1);
    const [first] = held;
    assert.ok(first);
    assert.equal(first.signal.aborted, false);
    await ask("PUT", `${THREADS_PATH}/switch`, { isOn: false });
    assert.equal(first.signal.aborted, true, "the read ends at once, not at its deadline");
    assert.deepEqual(await withheld, { state: "off" }, "the request does not wait for a program that is slow to end");
    first.settle.resolve(undefined);

    await ask("PUT", `${THREADS_PATH}/switch`, { isOn: true });
    const older = request();
    await started(2);
    await ask("PUT", `${THREADS_PATH}/switch`, { isOn: false });
    await ask("PUT", `${THREADS_PATH}/switch`, { isOn: true });
    // It asks nothing again, so it neither outlives its own deadline nor starts a read that is short of time for others.
    assert.deepEqual(await older, { state: "off" });
    assert.equal(held.length, 2);
    const newer = request();
    await started(3);
    assert.deepEqual(held.slice(1).map(({ signal }) => signal.aborted), [true, false]);
    // The one that was given up settles now. It leaves the newer one in its place, for others to share.
    held[1]?.settle.resolve(undefined);
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    const sharing = request();
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    assert.equal(held.length, 3);
    isHolding = false;
    held[2]?.settle.resolve(undefined);
    const answers = await Promise.all([newer, sharing]);
    assert.deepEqual(answers.map(({ state }) => state), ["read", "read"]);
  });
}

test("the list has each thread's title, state, start and link, and no ID of T3", async () => {
  const states = [
    ["completed", false, "answered"], ["running", false, "working"], ["queued", false, "working"], ["waiting", false, "working"],
    ["waiting", true, "waiting"], ["completed", true, "waiting"], ["waiting", undefined, "unknown"],
    ["failed", false, "stopped"], ["interrupted", false, "stopped"], ["idle", false, "stopped"], ["dreaming", false, "unknown"],
  ] as const;
  const t3 = fakeT3(() => states.map(([status, waitingForInput], index) => row(`thread:${String(index)}`, { status, waitingForInput, createdAt: at(-index) })));
  const { list, ask, id, path } = await opened(t3.cli);
  const answer = await list();
  assert.ok(answer.state === "read");
  assert.deepEqual(answer.threads.map(({ state }) => state), states.map(([, , state]) => state));
  assert.deepEqual(answer.threads[0], {
    key: t3SessionKey("thread:0"), title: "Title of thread:0", state: "answered", startedAt: at(0), changedAt: at(1),
    link: `https://app.t3.codes/a/${local}/thread:0`,
  });
  assert.deepEqual(t3.asked[0], { list: path });
  assert.doesNotMatch((await ask("GET", `${THREADS_PATH}?project=${id}`)).body, /projectId|threadId|"project"/);
});

test("the 50 newest are shown with any older one that works or waits, and the others are counted", async () => {
  const rows = Array.from({ length: 60 }, (_none, index) => row(`n${String(index)}`, { createdAt: at(-index) }));
  const { list } = await opened(fakeT3(() => [
    ...rows, row("old-working", { status: "running", createdAt: at(-900) }), row("old-waiting", { status: "waiting", waitingForInput: true, createdAt: at(-901) }),
  ].reverse()).cli);
  const answer = await list();
  assert.ok(answer.state === "read");
  assert.equal(answer.threads.length, 52);
  assert.equal(answer.more, 10);
  assert.deepEqual([answer.threads[0]?.title, answer.threads[49]?.title, answer.threads[50]?.title, answer.threads[51]?.title],
    ["Title of n0", "Title of n49", "Title of old-working", "Title of old-waiting"]);
  assert.equal(moreWords(0), null);
  assert.match(moreWords(answer.more) ?? "", /10 more/);
});

test("only an address on the T3 app is a link", async () => {
  const links = [
    "http://app.t3.codes/a", "https://app.t3.codes.evil.example/a", "https://app.t3.codes@evil.example/a", "https://evil.example/https://app.t3.codes/",
    "javascript:alert(1)", "https://app.t3.codes:444/a", "https://user:word@app.t3.codes/a", "not an address", undefined,
  ];
  const { list } = await opened(fakeT3(() => [row("good"), ...links.map((link, index) => row(`bad${String(index)}`, { link }))]).cli);
  const answer = await list();
  assert.ok(answer.state === "read");
  assert.deepEqual(answer.threads.filter(({ link }) => link !== null).map(({ title }) => title), ["Title of good"]);
});

test("an opened thread gives its last messages as they are, with who wrote each", async () => {
  const text = "<img src=x onerror=alert(1)> **bold** C:\\Users\\someone\\notes.txt\n\nשלום";
  const t3 = fakeT3(() => [row("one")], [{ role: "user", text }, { role: "assistant", text: "Done" }, { role: "system", text: "Ended" }]);
  const { read } = await opened(t3.cli);
  const first = await read("one");
  assert.ok(first.state === "read");
  // `seen` stands for these messages. An approval sends it back.
  assert.match(first.seen ?? "", /^[0-9a-f]{64}$/);
  assert.deepEqual(first, { state: "read", messages: [{ from: "sent", text }, { from: "agent", text: "Done" }, { from: "t3", text: "Ended" }], waiting: null, seen: first.seen });
  assert.deepEqual(t3.asked.at(-1), { show: "one", messages: 6 });
});

test("an opened thread says how many questions and permission requests wait, and claims nothing that T3 does not say", async () => {
  const t3 = fakeT3(() => [row("one", { waitingForInput: true })]);
  const { read, ask, id } = await opened(t3.cli);
  const cases = [
    [{ pendingRequestCount: 1, pendingQuestionRequestIds: ["request-a"] }, { questions: 1, permissions: 0 }],
    [{ pendingRequestCount: 1 }, { questions: 0, permissions: 1 }],
    [{ pendingRequestCount: 3, pendingQuestionRequestIds: ["request-a", "request-b"] }, { questions: 2, permissions: 1 }],
    [{ pendingRequestCount: 0 }, { questions: 0, permissions: 0 }],
    [{ pendingQuestionRequestIds: ["request-a"] }, null],
    [{ pendingRequestCount: "1" }, null],
    [{ pendingRequestCount: -1 }, null],
    [{ pendingRequestCount: 1, pendingQuestionRequestIds: "request-a" }, null],
    [{ pendingRequestCount: 1, pendingQuestionRequestIds: null }, null],
    [{ pendingRequestCount: 1, pendingQuestionRequestIds: ["request-a", "request-b"] }, null],
    [{ pendingRequestCount: 2, pendingQuestionRequestIds: ["request-a", "request-a"] }, null],
  ] as const;
  for (const [detail, waiting] of cases) {
    t3.detail = detail;
    const answer = await read("one");
    assert.ok(answer.state === "read", "the messages are readable all the same");
    assert.deepEqual(answer.waiting && { questions: answer.waiting.questions, permissions: answer.waiting.permissions }, waiting, JSON.stringify(detail));
  }
  t3.detail = cases[2][0];
  assert.doesNotMatch((await ask("GET", `${THREADS_PATH}/messages?project=${id}&thread=${t3SessionKey("one")}`)).body, /request-a/, "the page gets no ID");
  const [listed] = await listProject(t3.cli, "C:\\atlas", AbortSignal.timeout(5000));
  assert.ok(listed);
  assert.deepEqual((await lastMessages(t3.cli, listed, AbortSignal.timeout(5000))).waiting, { questions: ["request-a", "request-b"], permissions: 1 });
});

test("the opened thread's own answer decides what it says about waiting", () => {
  const read = (waiting: { questions: number; permissions: number } | null) => ({ state: "read" as const, messages: [], waiting: waiting && { ...waiting, digest } });
  assert.match(waitingWords("waiting", read({ questions: 1, permissions: 0 })) ?? "", /^This thread is waiting on your answer\./);
  assert.match(waitingWords("waiting", read({ questions: 0, permissions: 1 })) ?? "", /^A permission request waits in T3 Code\./);
  assert.match(waitingWords("waiting", read({ questions: 2, permissions: 1 })) ?? "", /waiting on your answer to 2 questions\. A permission request also waits/);
  assert.match(waitingWords("working", read({ questions: 1, permissions: 0 })) ?? "", /waiting on your answer/, "an older row does not hide a question");
  assert.equal(waitingWords("waiting", read({ questions: 0, permissions: 0 })), null, "an older row does not keep one");
  // The list was readable and nothing newer is known, so the row still counts.
  for (const unclear of [read(null), { state: "unreadable" as const }, null]) {
    assert.match(waitingWords("waiting", unclear) ?? "", /^This thread is waiting on you\./);
    assert.equal(waitingWords("working", unclear), null);
  }
  // Each of these is newer than the row and takes away what it rests on.
  for (const state of ["gone", "off", "closed", "unsupported"] as const) assert.equal(waitingWords("waiting", { state }), null, state);
});

test("an opened thread is read again when a newer list contradicts it", () => {
  const read = (waiting: { questions: number; permissions: number } | null) => ({ state: "read" as const, messages: [], waiting: waiting && { ...waiting, digest } });
  assert.equal(contradicts("waiting", read({ questions: 0, permissions: 0 })), true);
  assert.equal(contradicts("working", read({ questions: 0, permissions: 1 })), true);
  assert.equal(contradicts("waiting", read({ questions: 1, permissions: 0 })), false);
  assert.equal(contradicts("answered", read({ questions: 0, permissions: 0 })), false);
  for (const state of ["gone", "off", "closed", "unsupported"] as const) assert.equal(contradicts("answered", { state }), true, "the list just gave this thread");
  // Reading one of these again each time would only be slow again.
  for (const unclear of [read(null), { state: "unreadable" as const }, null]) assert.equal(contradicts("waiting", unclear), false);
});

test("a thread filter from the address hides nothing while threads are off or the first list failed", () => {
  const list = { state: "read" as const, threads: [], more: 0 };
  assert.equal(shownType("thread", { state: "off" }, false), null);
  assert.equal(shownType("thread", null, true), null);
  assert.equal(shownType("thread", null, false), "thread", "the first list is on its way");
  assert.equal(shownType("thread", list, true), "thread");
  for (const state of ["closed", "unsupported", "unreadable"] as const) assert.equal(shownType("thread", { state }, false), "thread");
  assert.equal(shownType("plan", null, true), "plan");
});

test("a thread that is not in the project's list is never asked for", async () => {
  let rows = [row("one"), row("two")];
  const t3 = fakeT3(() => rows);
  const { read, ask, id } = await opened(t3.cli);
  assert.deepEqual(await read("foreign"), { state: "gone" });
  rows = [row("two")];
  assert.deepEqual(await read("one"), { state: "gone" }, "a thread that was removed");
  assert.ok(t3.asked.every((command) => "list" in command));
  assert.equal((await ask("GET", `${THREADS_PATH}/messages?project=${id}&thread=one`)).statusCode, 400);
  assert.equal((await ask("GET", `${THREADS_PATH}?project=${"0".repeat(64)}`)).statusCode, 404);
});

test("an answer of another T3 server, environment, project or thread is refused", async () => {
  const t3 = fakeT3(() => [row("one")]);
  const { read } = await opened(t3.cli);
  assert.equal((await read("one")).state, "read");
  t3.environment = "another-pc";
  assert.deepEqual(await read("one"), { state: "unreadable" }, "the server changed between the list and the thread");
  t3.environment = local;
  for (const detail of [{ threadId: "two" }, { projectId: "another" }, { environmentId: "another-pc" }]) {
    t3.detail = detail;
    assert.deepEqual(await read("one"), { state: "unreadable" });
  }
  for (const rows of [
    [row("one", { environmentId: "another-pc" })], [row("one"), row("two", { projectId: "another" })], [row("one"), row("one")],
    [row("--help")], [{ threadId: "one" }], "text",
  ]) assert.deepEqual(await (await opened(fakeT3(() => rows).cli)).list(), { state: "unreadable" });
});

test("a very long title is cut, and messages past the output limit are not readable", async () => {
  const { list, read } = await opened(fakeT3(() => [row("one", { title: "x".repeat(5000) })], [{ role: "assistant", text: "y".repeat(1024 * 1024) }]).cli);
  const answer = await list();
  assert.ok(answer.state === "read");
  assert.equal(answer.threads[0]?.title.length, 301);
  assert.deepEqual(await read("one"), { state: "unreadable" });
  assert.match(unreadMessagesWords("unreadable"), /not readable here/);
});

test("T3 that is closed, not installed or failing is told apart where the server knows", async () => {
  for (const [error, state] of [[new T3Unavailable("closed"), "closed"], [new T3Unavailable("unsupported"), "unsupported"], [new Error("Read failed."), "unreadable"]] as const) {
    const { list, read } = await opened(() => Promise.reject(error));
    assert.deepEqual([await list(), await read("one")], [{ state }, { state }]);
  }
});

test("a program that never answers is ended, and the page hears of it within eight seconds", async () => {
  const { list } = await opened(async (_command, signal) => {
    const result = await runProgram({ command: [process.execPath, "-e", "setInterval(() => {}, 1000)"], env: {}, folder: newHome(), signal });
    assert.equal(result.ended, "cut-off");
    throw new Error("Read failed.");
  });
  const began = performance.now();
  assert.deepEqual(await list(), { state: "unreadable" });
  assert.ok(performance.now() - began < 8000);
});

test("a stop ends a running read before the database closes, and two windows share one read", async () => {
  const signals: AbortSignal[] = [];
  const began = Promise.withResolvers<undefined>();
  const { running, list } = await opened((_command, signal) => {
    signals.push(signal);
    began.resolve(undefined);
    return new Promise((_resolve, reject) => { signal.addEventListener("abort", () => { reject(new Error("Cut off.")); }, { once: true }); });
  });
  const answers = [list(), list()];
  await began.promise;
  const from = performance.now();
  await running.stop();
  assert.ok(performance.now() - from < 3000);
  assert.deepEqual(await Promise.all(answers), [{ state: "unreadable" }, { state: "unreadable" }]);
  assert.deepEqual(signals.map(({ aborted }) => aborted), [true]);
});

test("no title or message is stored or logged", async () => {
  const [title, message] = ["Zanzibar title", "Quetzal message"];
  const { list, read, home, running } = await opened(fakeT3(() => [row("one", { title })], [{ role: "user", text: message }]).cli);
  assert.match(JSON.stringify([await list(), await read("one")]), /Zanzibar title.*Quetzal message/);
  await running.stop();
  const files = readdirSync(home, { recursive: true, encoding: "utf8" }).map((name) => join(home, name)).filter((path) => statSync(path).isFile());
  assert.ok(files.some((path) => path.endsWith("server.log")) && files.some((path) => path.endsWith(".sqlite")));
  for (const path of files) {
    const text = readFileSync(path, "latin1");
    assert.ok(!text.includes("Zanzibar") && !text.includes("Quetzal"), path);
    if (path.endsWith("server.log")) assert.match(text, /"event":"t3-actions-on"/);
  }
});

test("another origin, a proxy, and a page without a session get nothing", async () => {
  const t3 = fakeT3(() => [row("one")]);
  const { running, id, home } = await opened(t3.cli);
  const url = `${THREADS_PATH}?project=${id}`;
  const host = new URL(running.address).host;
  const own = { host, origin: running.address };
  const before = t3.asked.length;
  for (const [headers, status] of [
    [own, 401], [{ host, origin: "http://evil.example" }, 403], [{ ...own, "x-forwarded-for": "100.64.0.1" }, 403], [{ ...own, host: "evil.example" }, 421],
  ] as const) assert.equal((await running.server.inject({ url, headers })).statusCode, status);
  const ask = await signInTo(running, home);
  assert.equal((await ask("GET", url)).statusCode, 200);
  assert.equal(t3.asked.length, before + 1);
});

/** The device listener, as the server opens it for a paired phone. */
async function phone(t: TestContext) {
  const home = newHome();
  const data = openDemoCore({ home, ...BUILD_INFO });
  const stop = new CleanStop();
  const parts = { data, stop, now: data.now, log: noLog, identity: new Identity(), sessions: new PcSessions(), run: "run",
    process: { home, built: build, launched: false, stop: () => undefined } };
  const routes = routesOf(parts, () => null, BUILD_INFO);
  const [origin, owner] = ["https://pc.example.ts.net:8443", "person@example.test"];
  const paired = new Pairing(data.database, data.now, () => undefined);
  const server = createServer({ ...parts, folder: build, listener: "phone", phone: { owner, origin, paired, routes, ready: () => true, observe: () => undefined } });
  stop.add("database", data.close);
  t.after(() => stop.run(server));
  const headers = { host: new URL(origin).host, origin, "tailscale-user-login": owner };
  const answer = await server.inject({ method: "POST", url: "/api/pair", headers, payload: { code: paired.issue(), name: "Phone" } });
  return { routes, server, headers: { ...headers, authorization: `Bearer ${signInSchema.parse(answer.json()).token}` } };
}

test("a paired phone has no route for threads", async (t) => {
  const { routes, server, headers } = await phone(t);
  const own = routes.filter(({ path }) => path.startsWith(THREADS_PATH));
  assert.deepEqual(own.map(({ method, path, audience, access }) => [method, path.slice(THREADS_PATH.length), audience, access]), [
    ["GET", "", "pc", "session"], ["GET", "/messages", "pc", "session"], ["POST", "/starts/look", "pc", "session"], ["PUT", "/switch", "pc", "session"], ["GET", "/starts", "pc", "session"], ["POST", "/starts", "pc", "session"], ["GET", "/starts/press", "pc", "session"], ["POST", "/starts/remove", "pc", "session"],
    ["POST", "/replies", "pc", "session"], ["POST", "/replies/approval", "pc", "session"], ["GET", "/replies/press", "pc", "session"],
    ["GET", "/demo", "pc", "session"], ["PUT", "/demo", "pc", "session"],
  ]);
  for (const { method, path } of own) {
    const answer = await server.inject({ method, url: path, headers, ...(method === "GET" ? {} : { payload: {} }) });
    assert.equal(answer.statusCode, 404, path);
  }
});

test("the receiver's demo has no route for threads", async (t) => {
  const demo = await startDemoServer({ home: newHome(), folder: build, receiverDemo: "live" });
  t.after(() => demo.stop());
  const token = demo.sessions.trade(demo.sessions.createTicket());
  const answer = await demo.server.inject({ url: THREADS_PATH, headers: { host: new URL(demo.address).host, origin: demo.address, authorization: `Bearer ${String(token)}` } });
  assert.equal(answer.statusCode, 404);
});

test("the demo shows every state of its invented T3 and starts no program", async (t) => {
  const started: unknown[] = [];
  const note = (message: unknown) => { started.push(message); };
  subscribe("child_process", note);
  t.after(() => { unsubscribe("child_process", note); });
  const demo = await startDemoServer({ home: newHome(), folder: build, scenario: "combined" });
  stopAtEnd(demo);
  const token = demo.sessions.trade(demo.sessions.createTicket());
  const headers = { host: new URL(demo.address).host, origin: demo.address, authorization: `Bearer ${String(token)}` };
  const ask = (url: string, payload?: object) => demo.server.inject({ method: payload ? "PUT" : "GET", url: THREADS_PATH + url, headers, ...(payload ? { payload } : {}) });
  const projects = demo.data.sections.list("pc").flatMap(({ name }) => name.startsWith("project:") ? [name.slice("project:".length)] : []);
  const list = async (project = projects[0] ?? "") => hubThreadsSchema.parse((await ask(`?project=${project}`)).json());

  assert.deepEqual(await list(), { state: "off" });
  await ask("/switch", { isOn: true });
  const first = await list();
  assert.ok(first.state === "read");
  assert.deepEqual([...new Set(first.threads.map(({ state }) => state))].sort(), ["answered", "stopped", "waiting", "working"]);
  const answers = await Promise.all(first.threads.map(async ({ key }) =>
    threadMessagesSchema.parse((await ask(`/messages?project=${projects[0] ?? ""}&thread=${key}`)).json()).state));
  assert.deepEqual([...new Set(answers)].sort(), ["read", "unreadable"]);
  const lists = await Promise.all(projects.map(list));
  assert.ok(lists.some((one) => one.state === "read" && one.more > 0));

  await ask("/demo", { t3: "closed" });
  assert.deepEqual(await list(), { state: "closed" });
  await ask("/demo", { t3: "quiet" });
  assert.deepEqual(await list(), { state: "unreadable" });
  const key = first.threads[0]?.key ?? "";
  const hanging = [list(), ask(`/messages?project=${projects[0] ?? ""}&thread=${key}`)] as const;
  await new Promise((resolve) => { setTimeout(resolve, 100); });
  const from = performance.now();
  await ask("/demo", { t3: "answers" });
  assert.equal((await list()).state, "read", "a new request does not join the hanging one");
  assert.equal((await hanging[0]).state, "read");
  assert.equal(threadMessagesSchema.parse((await hanging[1]).json()).state, "read");
  assert.ok(performance.now() - from < 3000);
  await ask("/demo", { t3: "quiet" });
  assert.deepEqual((await ask("/demo")).json(), { t3: "quiet" });
  await demo.stop();
  assert.deepEqual(started, []);
  await runProgram({ command: [process.execPath, "--version"], env: {}, folder: newHome(), signal: AbortSignal.timeout(10_000) });
  assert.equal(started.length, 1, "the channel does report a program");
});

test("threads share the timeline by their start, and Still open says that it hides them", () => {
  const thread = (key: string, hours: number) => ({ key, title: key, state: "answered" as const, startedAt: at(hours), changedAt: at(hours), link: null });
  const activity = { id: "a", title: "A", role: "Session" as const, startedAt: at(1), notFound: null };
  const threads = [thread("late", 2), thread("early", -30)];
  const { days } = hubTimeline([], [activity], null, "UTC", START, threads);
  assert.deepEqual(days.map(({ items }) => items.map(({ name }) => name)), [["late", "A"], ["early"]]);
  assert.equal(hubEntryWords(days[0]?.items ?? []), "1 thread · 1 recent");
  assert.deepEqual(hubTimeline([], [activity], "thread", "UTC", START, threads).days.flatMap(({ items }) => items.map(({ kind }) => kind)), ["thread", "thread"]);
  for (const type of ["plan", "activity"] as const) {
    assert.ok(hubTimeline([], [activity], type, "UTC", START, threads).days.flatMap(({ items }) => items).every(({ kind }) => kind === type));
  }
  assert.equal(hiddenWords(0, 1, 2), "No plans are hidden. 1 recent activity item and 2 threads are hidden too.");
  assert.equal(hiddenWords(0, 0, 1), "No plans are hidden. 1 thread is hidden too.");
});

test("an unsafe consent file counts as off", async () => {
  const t3 = fakeT3(() => [row("one")]);
  const { list, home } = await opened(t3.cli, false);
  mkdirSync(join(home, ".upshot-dashboard", "app", "t3-actions"));
  assert.deepEqual(await list(), { state: "off" });
  assert.deepEqual(t3.asked, []);
});
