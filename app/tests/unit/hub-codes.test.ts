import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { run as command } from "../../cli/index.ts";
import { type AreaMigrations, AREAS, openDatabase } from "../../server/database/index.ts";
import { readRecord } from "../../server/instance/index.ts";
import { openRegistry, t3SessionKey } from "../../server/library/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { NotLaunched, type SendCommand, type StartCommand, T3Unavailable } from "../../server/programs/index.ts";
import type { T3Cli } from "../../server/t3-sync/index.ts";
import { withoutCredentials } from "../../server/library/git-address.ts";
import { approvalWords, type HubReply, REPLIES_PATH, replyAnswerSchema, replyPressSchema } from "../../shared/hub-replies.ts";
import { buildSentence, type HubStart, hubStartsSchema, hubThreadsSchema, requestedSlice, startAnswerSchema, threadMessagesSchema, THREADS_PATH } from "../../shared/hub-threads.ts";
import { newHome, start } from "./fixtures.ts";
import { commit, git, plan, repository } from "./git-fixture.ts";
import { signInTo } from "./sign-in-fixture.ts";

type Said = Awaited<ReturnType<T3Cli>>;
const local = "this-pc";
const said = (value: unknown): Said => ({ environmentId: local, output: JSON.stringify(value) });
const wait = (ms: number) => new Promise((resolve) => { setTimeout(resolve, ms); });
const pull = (number: number, state = "open", repository = "acme/atlas") => ({ host: "github.com", repository, number, url: `https://github.com/${repository}/pull/${String(number)}`, state });
const listed = (threadId: string, pullRequests: unknown = []) => ({
  threadId, projectId: "project", title: `Title of ${threadId}`, status: "completed", waitingForInput: false, pullRequests,
  createdAt: "2026-12-20T12:00:00.000Z", updatedAt: "2026-12-20T12:00:00.000Z",
});

/** A T3 whose every step does what a test says, and which remembers what it was asked. */
class FakeT3 {
  readonly asked: Parameters<T3Cli>[0][] = [];
  rows: unknown = [listed("one", [pull(7)]), listed("two")];
  waits: Record<string, unknown> = { pendingRequestCount: 0 };
  messages: unknown[] = [];
  onList: (signal: AbortSignal) => unknown = () => undefined;
  onShow: () => unknown = () => undefined;
  onStart: (command: StartCommand) => Said | Promise<Said> = () => said({ threadId: "new:thread" });
  onSend: (command: SendCommand) => Said | Promise<Said> = ({ send }) => said({ threadId: send, delivery: "started" });

  get starts(): StartCommand[] { return this.asked.filter((one) => "start" in one); }
  get sent(): SendCommand[] { return this.asked.filter((one) => "send" in one); }

  readonly cli: T3Cli = async (asked, signal) => {
    this.asked.push(asked);
    if ("list" in asked) {
      await this.onList(signal);
      return said(this.rows);
    }
    if ("start" in asked) return await this.onStart(asked);
    if ("send" in asked) return await this.onSend(asked);
    await this.onShow();
    return said({ thread: { threadId: asked.show, projectId: "project", ...this.waits }, messages: this.messages });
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

const slice = (id: number, status: string) => `### Slice ${String(id)}: Part ${String(id)}\n\n- **Status:** ${status}\n\n**Outcome** Ship it.\n`;
const SYNC = plan("Offline sync", "active", `## Slices\n\n${slice(1, "proposed")}\n${slice(2, "authorized on Dec 13, 2026")}\n${slice(3, "in progress")}\n${slice(4, "merged in #1")}\n${slice(5, "superseded")}`);
const OLD = plan("An older way", "superseded", `## Slices\n\n${slice(1, "proposed")}`);
const INDEX = "# Plans\n\n| Plan |\n| --- |\n| [Sync](plans/sync.md) |\n| [Old](plans/old.md) |\n";
/** An address with everything that must not be recorded. */
const ORIGIN = "https://someone:hunter2@example.com/acme/atlas.git?token=opensesame";

const fileOf = (home: string) => join(home, ".upshot-dashboard", "app", "dashboard.sqlite");
const hashOf = (code: string) => createHash("sha256").update(code).digest("hex");
/** The code in a message that T3 got. */
function codeIn(text: string): string {
  const code = /\n\nHub code: ([0-9a-f]{64})\n[^\n]*references\/hub-code\.md[^\n]*$/.exec(text)?.[1];
  assert.ok(code !== undefined, "the message ends with a code and names the page with its rules");
  return code;
}

async function opened(t3 = new FakeT3()) {
  const home = newHome();
  const root = repository(home, "atlas");
  commit(root, { "docs/plans.md": INDEX, "docs/plans/sync.md": SYNC, "docs/plans/old.md": OLD });
  git(root, "remote", "add", "origin", ORIGIN);
  git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
  const { id, path } = openRegistry(home).register(root, "Atlas");
  const running = await start({ home, t3: t3.cli });
  const ask = await signInTo(running, home);
  const run = readRecord(openPrivateFolder(home, { create: true }))?.run?.id ?? "";
  assert.equal((await ask("PUT", `${THREADS_PATH}/switch`, { isOn: true })).statusCode, 200);
  const rows = () => {
    const sql = new DatabaseSync(fileOf(home), { readOnly: true });
    try {
      return sql.prepare("SELECT * FROM hub_codes ORDER BY rowid").all().map((row) => ({ ...row }));
    } finally {
      sql.close();
    }
  };
  const starts = async (): Promise<HubStart[]> => {
    const read = hubStartsSchema.parse((await ask("GET", `${THREADS_PATH}/starts?project=${id}`)).json());
    return read.state === "off" ? [] : read.starts;
  };
  const post = (body: object = {}) => ask("POST", `${THREADS_PATH}/starts`, { project: id, press: randomUUID(), run, kind: "build", text: buildSentence("sync/1"), ...body });
  // The server reads the plans a moment after it started. Reading asks nothing of the limit on writes.
  await until(async () => (await ask("GET", `/api/plan-text?project=${id}&plan=sync.md`)).statusCode === 200, "the server reads the plans");
  /** Presses, again if the Hub does not have the plans yet. */
  const press = async (body: { press?: string; kind?: string; text?: string } = {}) => {
    const own = body.press ?? randomUUID();
    for (let tries = 0; ; tries += 1) {
      const answer = await post({ press: own, ...body });
      if (answer.statusCode === 200) {
        assert.equal(startAnswerSchema.parse(answer.json()).state, "accepted");
        return own;
      }
      assert.match(answer.body, /"no-base"|"not-a-build"/);
      assert.ok(tries < 40, "the Hub reads the plans");
      await wait(500);
    }
  };
  /** The state of a press in the database, which also shows while the switch is off. */
  const recorded = (own: string) => {
    const sql = new DatabaseSync(fileOf(home), { readOnly: true });
    try {
      return sql.prepare("SELECT state FROM hub_starts WHERE press = ?").get(own)?.["state"];
    } finally {
      sql.close();
    }
  };
  const ended = async (own: string): Promise<HubStart | undefined> => {
    for (;;) {
      const one = (await starts()).find((each) => each.press === own);
      if (one?.state !== "starting") return one;
      await wait(5);
    }
  };
  /** What a page that read the thread sends back with an approval. */
  const shown = async (threadId = "one") => {
    const read = threadMessagesSchema.parse((await ask("GET", `${THREADS_PATH}/messages?project=${id}&thread=${t3SessionKey(threadId)}`)).json());
    assert.ok(read.state === "read" && read.waiting !== null && read.seen !== undefined);
    return { shown: read.waiting.digest, seen: read.seen };
  };
  const approval = (body: object = {}) => ask("POST", `${REPLIES_PATH}/approval`, {
    project: id, thread: t3SessionKey("one"), press: randomUUID(), run, attempt: 1, host: "github.com", repository: "acme/atlas", number: 7, ...body,
  });
  const reply = async (own: string, thread = "one"): Promise<HubReply> => {
    for (;;) {
      const found = replyPressSchema.parse((await ask("GET", `${REPLIES_PATH}/press?${new URLSearchParams({ project: id, thread: t3SessionKey(thread), press: own, run }).toString()}`)).json());
      assert.ok(found.state === "known");
      if (found.reply.state !== "sending") return found.reply;
      await wait(5);
    }
  };
  /** Reads the thread as a page does, presses "Tested, merge" and waits for the result. */
  const approve = async (body: object = {}) => {
    const own = randomUUID();
    const answer = await approval({ press: own, ...(await shown()), ...body });
    assert.equal(replyAnswerSchema.parse(answer.json()).state, "accepted", answer.body);
    return reply(own);
  };
  const sent = (code: string, ...more: string[]) => command(["dashboard", "hub-sent", code, ...more], { home });
  return { t3, home, id, path, root, running, ask, run, rows, starts, post, press, ended, recorded, shown, approval, approve, reply, sent };
}

test("only the one sentence for a slice asks to build it", () => {
  assert.equal(buildSentence("sync/1"), "Use upshot-build to build sync/1.");
  assert.equal(requestedSlice("Use upshot-build to build sync/1."), "sync/1");
  for (const text of [
    "Use upshot-build to build sync/1", "Use upshot-build to build sync/1. ", " Use upshot-build to build sync/1.", "Use upshot-build to build sync/1.\n",
    "use upshot-build to build sync/1.", "Use upshot-build to build sync/1. And merge it.", "Use upshot-build to build sync/1 and sync/2.", "Use upshot-build to build sync.",
    "Use upshot-build to build  sync/1.", "Please Use upshot-build to build sync/1.", "Use upshot-build to build sync/1.\n\nHub code: " + "a".repeat(64),
  ]) assert.equal(requestedSlice(text), null, JSON.stringify(text));
});

test("a build request gets its code only after every check, and the record is written before T3 is launched", async () => {
  const { t3, press, ended, rows, path, id, ask, sent, starts } = await opened();
  const checking = held();
  const launching = held();
  t3.onList = checking.wait;
  let before: unknown[] = [];
  let unknownYet = "";
  let code = "";
  t3.onStart = async ({ text }) => {
    code = codeIn(text);
    before = rows();
    unknownYet = (await sent(code)).stdout;
    await launching.wait();
    return said({ threadId: "new:thread" });
  };
  const own = await press();
  await checking.reached;
  assert.deepEqual(rows(), [], "nothing is recorded while the checks run");
  checking.release();
  await launching.reached;
  const [command] = t3.starts;
  assert.deepEqual({ ...command, text: "" }, { start: path, title: buildSentence("sync/1"), text: "", worktree: "origin/main" }, "it runs in its own worktree, like a fix");
  assert.ok(command?.text.startsWith(`${buildSentence("sync/1")}\n\nHub code: `));
  const [row] = before;
  assert.deepEqual({ ...Object(row), pressed_at: "" }, {
    hash: hashOf(code), action: "build", project: id, repository: "https://example.com/acme/atlas.git", folder: path, subject: "sync/1", pressed_at: "", press: own,
    thread: null, environment: null,
  }, "the record is there when T3 gets the message, with the hash of the code and without the address's name, password and token");
  assert.match(unknownYet, /^action: build\nslice: sync\/1\nfolder: .+\nrepository: https:\/\/example\.com\/acme\/atlas\.git\npressed: \d{4}-.+Z\nthread: not known yet$/, "a thread can check its code at once");
  launching.release();
  assert.equal((await ended(own))?.state, "started");
  assert.deepEqual(rows().map((one) => [one["thread"], one["environment"]]), [["new:thread", local]], "the thread's ID is filled in once T3 gave it");
  assert.match((await sent(code)).stdout, /\nthread: new:thread$/);
  const printed: unknown = JSON.parse((await sent(code, "--json")).stdout);
  assert.deepEqual(printed, {
    record: { action: "build", slice: "sync/1", folder: path, repository: "https://example.com/acme/atlas.git", pressedAt: rows()[0]?.["pressed_at"], thread: "new:thread" },
  });
  for (const body of [(await ask("GET", `${THREADS_PATH}/starts?project=${id}`)).body, (await ask("GET", `${THREADS_PATH}?project=${id}`)).body, JSON.stringify(await starts())]) {
    assert.ok(!body.includes(code) && !body.includes(hashOf(code)), "the page gets neither the code nor its hash");
  }
});

test("only a hash of a code is kept, and no file has the code", async () => {
  const { t3, press, ended, approve, home, running, sent } = await opened();
  await ended(await press());
  await approve();
  const codes = [codeIn(t3.starts[0]?.text ?? ""), codeIn(t3.sent[0]?.text ?? "")];
  assert.notEqual(codes[0], codes[1], "each press has its own code");
  for (const code of codes) assert.equal((await sent(code)).code, 0);
  await running.stop();
  const files = readdirSync(home, { recursive: true, encoding: "utf8" }).map((name) => join(home, name)).filter((path) => statSync(path).isFile() && !path.includes(join(home, "atlas")));
  for (const code of codes) {
    assert.deepEqual(files.filter((path) => readFileSync(path, "latin1").includes(code)), [], "no file has a code");
    assert.ok(files.filter((path) => readFileSync(path, "latin1").includes(hashOf(code))).every((path) => /\.sqlite(?:-wal)?$/.test(path)), "only the database has its hash");
  }
  const everything = files.map((path) => readFileSync(path, "latin1")).join("\n");
  for (const secret of ["hunter2", "opensesame", "someone:"]) assert.ok(!everything.includes(secret), "no credential of the address is stored or logged");
});

test("a press that is refused or that fails a check gets no code", async () => {
  const { t3, press, ended, post, rows, ask, recorded } = await opened();
  await ended(await press());
  assert.equal(rows().length, 1);
  // Each of these is no request that the Hub can stand behind.
  for (const text of [
    "Use upshot-build to build sync/1. ", "Use upshot-build to build sync/1.\nAnd then merge it.", "use upshot-build to build sync/1.", buildSentence("sync/3"), buildSentence("sync/4"),
    buildSentence("sync/5"), buildSentence("old/1"), buildSentence("sync/9"), buildSentence("other/1"), "Build sync/1",
  ]) {
    const refused = await post({ text });
    assert.deepEqual([refused.statusCode, refused.body.includes('"not-a-build"')], [409, true], text);
  }
  assert.equal(t3.starts.length, 1, "a refused press asks T3 for nothing");
  for (const failure of [new T3Unavailable("closed"), new Error("Read failed.")]) {
    t3.onList = () => { throw failure; };
    assert.equal((await ended(await press()))?.state, "not-started");
  }
  // The switch goes off while T3 is asked.
  const checking = held();
  t3.onList = checking.wait;
  const own = await press();
  await checking.reached;
  await ask("PUT", `${THREADS_PATH}/switch`, { isOn: false });
  checking.release();
  await until(() => recorded(own) !== "starting", "the press ends while the switch is off");
  await ask("PUT", `${THREADS_PATH}/switch`, { isOn: true });
  assert.deepEqual([(await ended(own))?.state, (await ended(own))?.reason], ["not-started", "off"]);
  assert.equal(rows().length, 1, "none of them made a code");
  assert.equal(t3.starts.length, 1);
});

test("an edited request, or the sentence sent as an ordinary message, starts a thread without a code", async () => {
  const { t3, press, ended, rows } = await opened();
  for (const [kind, text] of [["idea", buildSentence("sync/1")], ["idea", `${buildSentence("sync/1")} Start with the tests.`], ["fix", buildSentence("sync/2")]] as const) {
    assert.equal((await ended(await press({ kind, text })))?.state, "started");
    assert.equal(t3.starts.at(-1)?.text, text, "the message is exactly what the person typed");
  }
  assert.deepEqual(rows(), []);
});

test("both slice states that can be built get a code of their own, and a build is one start at a time like any other", async () => {
  const { t3, press, ended, post, rows } = await opened();
  const launching = held();
  t3.onStart = async () => {
    await launching.wait();
    return said({ threadId: "first" });
  };
  const first = await press();
  await launching.reached;
  const second = randomUUID();
  const [again, other] = await Promise.all([post({ press: first }), post({ press: second, text: buildSentence("sync/2") })]);
  assert.deepEqual([again.statusCode, other.statusCode, other.body.includes('"busy"')], [200, 409, true], "a double press is the same start, and another waits");
  launching.release();
  await ended(first);
  t3.onStart = () => said({ threadId: "second" });
  await ended(await press({ press: second, text: buildSentence("sync/2") }));
  assert.deepEqual(rows().map((row) => [row["subject"], row["thread"]]), [["sync/1", "first"], ["sync/2", "second"]]);
  assert.equal(t3.starts.length, 2);
});

test("a code counts when the launch is unclear, and its record goes when T3's program could not be run", async () => {
  const { t3, press, ended, rows, sent, ask, id } = await opened();
  t3.onStart = () => { throw new NotLaunched("No program."); };
  assert.deepEqual([(await ended(await press()))?.state, rows()], ["not-started", []], "nothing got the code, so its record is deleted");
  t3.onStart = () => { throw new T3Unavailable("closed"); };
  assert.deepEqual([(await ended(await press()))?.reason, rows()], ["closed", []]);

  let text = "";
  t3.onStart = (command) => {
    ({ text } = command);
    throw new Error("No answer.");
  };
  const own = await press();
  assert.equal((await ended(own))?.state, "unclear");
  const code = codeIn(text);
  assert.match((await sent(code)).stdout, /\nthread: not known yet$/, "only a thread that got the message knows the code");
  // "Look for it" finds the thread, and the code's record gets it.
  const title = buildSentence("sync/1");
  t3.rows = [{ ...listed("found"), title, createdAt: new Date(Date.now() + 1000).toISOString() }];
  const look = await ask("POST", `${THREADS_PATH}/starts/look`, { project: id, press: own });
  assert.match(look.body, /"started"/);
  assert.match((await sent(code)).stdout, /\nthread: found$/);
});

test("a slice that stops being buildable during the check gets no code and no thread", async (t) => {
  // The check stays held while the Hub reads Git again, which can outlast the server's deadlines for T3 on a slow machine.
  t.mock.method(AbortSignal, "timeout", () => new AbortController().signal);
  const { t3, press, ended, post, rows, root } = await opened();
  const checking = held();
  t3.onList = checking.wait;
  const own = await press();
  await checking.reached;
  commit(root, { "docs/plans/sync.md": SYNC.replace("- **Status:** proposed", "- **Status:** merged in #9") });
  git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
    // While that press runs, the same request is refused as busy until the Hub has read the change.
  await until(async () => (await post()).body.includes('"not-a-build"'), "the Hub reads the plans again", 500);
  checking.release();
  assert.deepEqual([(await ended(own))?.state, (await ended(own))?.reason, rows(), t3.starts], ["not-started", "no-code", [], []]);
});

test("the list gives each thread's pull requests as T3 names them, and nothing that is not clearly one", async () => {
  const { t3, ask, id } = await opened();
  t3.rows = [
    listed("one", [pull(7), pull(7), pull(8, "merged"), pull(9, "draft"), { ...pull(10), host: "GitHub.com/evil" }, { ...pull(11), repository: "acme/atlas/../x" }, { ...pull(12), number: "12" }, "x", null,
      { ...pull(13), host: "git.example.org" }]),
    { ...listed("two"), pullRequests: "none" }, { ...listed("three"), pullRequests: undefined },
  ];
  const read = hubThreadsSchema.parse((await ask("GET", `${THREADS_PATH}?project=${id}`)).json());
  assert.ok(read.state === "read");
  assert.deepEqual(read.threads.map(({ pulls }) => pulls), [[
    { host: "github.com", repository: "acme/atlas", number: 7, state: "open" }, { host: "github.com", repository: "acme/atlas", number: 8, state: "merged" },
    { host: "github.com", repository: "acme/atlas", number: 9, state: "unknown" }, { host: "git.example.org", repository: "acme/atlas", number: 13, state: "open" },
  ], undefined, undefined]);
});

test("an approval is checked after the press, gets its code then, and is sent once as the server's own text", async () => {
  const { t3, approval, shown, reply, rows, id, sent, ask } = await opened();
  const looking = held();
  const sending = held();
  const page = await shown();
  t3.onShow = looking.wait;
  let before: unknown[] = [];
  t3.onSend = async ({ send }) => {
    before = rows();
    await sending.wait();
    return said({ threadId: send, delivery: "started" });
  };
  const own = randomUUID();
  const [first, second] = await Promise.all([approval({ press: own, ...page }), approval({ press: own, ...page })]);
  assert.deepEqual([first.statusCode, second.statusCode], [200, 200]);
  const answered = Date.now();
  await looking.reached;
  assert.deepEqual(rows(), [], "nothing is recorded while the checks run");
  await wait(300);
  looking.release();
  await sending.reached;
  const [command] = t3.sent;
  const code = codeIn(command?.text ?? "");
  assert.equal(command?.text.split("\n\nHub code: ")[0], approvalWords("acme/atlas", 7));
  assert.equal(command.text.split("\n\nHub code: ")[0], "Tested, merge #7 in acme/atlas. This approves the revision I was last given for testing, and no later one. If another thread owns the merge, pass this on to it with the code.");
  assert.deepEqual({ ...Object(before[0]), pressed_at: "" }, {
    hash: hashOf(code), action: "merge", project: id, repository: "github.com/acme/atlas", folder: null, subject: "7", pressed_at: "", press: own, thread: "one", environment: local,
  }, "the record is there when T3 gets the message");
  assert.ok(Date.parse(String(rows()[0]?.["pressed_at"])) <= answered, "the time is that of the press, and not of the end of its checks");
  sending.release();
  assert.deepEqual(await reply(own), { attempt: 1, state: "sent", reason: null, isOther: false });
  assert.equal(t3.sent.length, 1, "a double press sends once");
  assert.equal((await approval({ press: own, ...page })).statusCode, 200);
  assert.equal(t3.sent.length, 1);
  assert.match((await sent(code)).stdout, /^action: merge\npull request: 7\nrepository: github\.com\/acme\/atlas\npressed: .+\nthread: one$/);
  assert.ok(!(await ask("GET", `${THREADS_PATH}?project=${id}`)).body.includes(code));
});

test("no page gets a code: the messages of a thread show that one was there, and nothing else names it", async () => {
  const { t3, press, ended, approve, ask, id } = await opened();
  await ended(await press());
  await approve();
  const codes = [codeIn(t3.starts[0]?.text ?? ""), codeIn(t3.sent[0]?.text ?? "")];
  // T3 gives the messages back as it got them.
  t3.messages = [{ role: "user", text: t3.starts[0]?.text }, { role: "assistant", text: `I ran hub-sent for Hub code: ${codes[0] ?? ""} and it matched.` }, { role: "user", text: t3.sent[0]?.text }];
  const read = await ask("GET", `${THREADS_PATH}/messages?project=${id}&thread=${t3SessionKey("one")}`);
  const shown = threadMessagesSchema.parse(read.json());
  assert.ok(shown.state === "read");
  assert.deepEqual(shown.messages.map(({ text }) => text.includes("Hub code: (not shown here)")), [true, true, true]);
  const pages = [read, await ask("GET", `${THREADS_PATH}?project=${id}`), await ask("GET", `${THREADS_PATH}/starts?project=${id}`)];
  for (const { body } of pages) for (const code of codes) assert.ok(!body.includes(code));
});

test("a code is hidden in whatever form a thread quotes it, and any other value of its form stays", async () => {
  const { t3, press, ended, approve, ask, id } = await opened();
  await ended(await press());
  await approve();
  const [build, merge] = [codeIn(t3.starts[0]?.text ?? ""), codeIn(t3.sent[0]?.text ?? "")];
  const [digest, other, upper] = [hashOf(build), "5".repeat(64), merge.toUpperCase()];
  t3.messages = [
    { role: "assistant", text: `I ran \`node tools/upshot.mjs dashboard hub-sent ${build}\` for it.` },
    { role: "assistant", text: `The code \`${merge}\` and **${build}** match. Hub code:\n${merge}\nand hub-sent ${build}${merge}.` },
    { role: "assistant", text: `The commit's digest is ${digest}, another is ${other}, and in capitals ${upper}.` },
    { role: "user", text: `Hub code: ${other}` },
    // More places than the server looks up in one message, and then a code.
    { role: "assistant", text: `${"0123456789abcdef".repeat(1600)} then ${merge} and ${digest}` },
  ];
  const body = (await ask("GET", `${THREADS_PATH}/messages?project=${id}&thread=${t3SessionKey("one")}`)).body;
  const read = threadMessagesSchema.parse(JSON.parse(body));
  assert.ok(read.state === "read");
  for (const code of [build, merge]) assert.ok(!body.toLowerCase().includes(code), "no form of a code reaches the page");
  assert.deepEqual(read.messages.map(({ text }) => text), [
    "I ran `node tools/upshot.mjs dashboard hub-sent (not shown here)` for it.",
    "The code `(not shown here)` and **(not shown here)** match. Hub code:\n(not shown here)\nand hub-sent (not shown here)(not shown here).",
    `The commit's digest is ${digest}, another is ${other}, and in capitals (not shown here).`,
    "Hub code: (not shown here)",
    `(not shown here) then (not shown here) and ${digest}`,
  ], "a hash that is no code stays, a run too long to look up is hidden whole, and what follows the Hub's own words is hidden as before");
});

test("an approval counts only for the messages that the page showed", async () => {
  const { t3, approve, approval, shown, reply, rows } = await opened();
  t3.messages = [{ role: "assistant", text: "Ready for testing at revision one." }];
  const before = await shown();
  for (const messages of [
    [{ role: "assistant", text: "Ready for testing at revision one." }, { role: "assistant", text: "Ready for testing at revision two." }],
    [{ role: "assistant", text: "Ready for testing at revision two." }], [{ role: "user", text: "Ready for testing at revision one." }], [],
  ]) {
    t3.messages = messages;
    const own = randomUUID();
    await approval({ press: own, ...before });
    assert.deepEqual(await reply(own), { attempt: 1, state: "not-sent", reason: "new-messages", isOther: false }, JSON.stringify(messages));
  }
  assert.deepEqual([t3.sent, rows()], [[], []], "nothing was sent, and no code was made");
  assert.deepEqual(t3.asked.filter((one) => "show" in one).at(-1), { show: "one", messages: 6 }, "the server reads the messages again after the press");
  // The page reads them, and the next press counts for what it shows now.
  assert.equal((await approve()).state, "sent");
  assert.notEqual((await shown()).seen, before.seen);
  assert.notEqual((await shown("two")).seen, (await shown()).seen, "the same messages in another thread are another thread's");
});

test("an approval that T3 took as the answer to a question leaves no record", async () => {
  const { t3, approve, rows, sent } = await opened();
  let code = "";
  let recorded = 0;
  t3.onSend = ({ send, text }) => {
    code = codeIn(text);
    recorded = rows().length;
    return said({ threadId: send, delivery: "answered", requestId: "late" });
  };
  assert.deepEqual(await approve(), { attempt: 1, state: "answered", reason: null, isOther: true });
  assert.deepEqual([recorded, rows()], [1, []], "the code that went out as an answer is deleted");
  assert.deepEqual(await sent(code), { stdout: "no record", stderr: "", code: 1 });
});

test("an approval is refused while a question or a permission request waits in the thread", async () => {
  const { t3, approve, approval, reply, rows, shown } = await opened();
  for (const waits of [{ pendingRequestCount: 1, pendingQuestionRequestIds: ["q"] }, { pendingRequestCount: 1 }, { pendingRequestCount: 2, pendingQuestionRequestIds: ["q"] }]) {
    t3.waits = waits;
    assert.deepEqual(await approve(), { attempt: 1, state: "not-sent", reason: "waiting", isOther: false }, JSON.stringify(waits));
  }
  // A question that comes up after the page read the thread stops it too, whatever the page showed.
  t3.waits = { pendingRequestCount: 0 };
  const own = randomUUID();
  const before = await shown();
  t3.waits = { pendingRequestCount: 1, pendingQuestionRequestIds: ["late"] };
  await approval({ press: own, ...before });
  assert.equal((await reply(own)).reason, "waiting");
  assert.deepEqual([t3.sent, rows()], [[], []], "nothing was sent, and no code was made");
});

test("an approval needs a pull request that T3 lists as open for that thread when the press arrives", async () => {
  const { t3, approve, rows } = await opened();
  t3.rows = [listed("one", [pull(7), pull(8), pull(9, "merged"), pull(7, "open", "acme/other")]), listed("two", [pull(20)])];
  for (const body of [{ number: 9 }, { number: 20 }, { number: 99 }, { repository: "acme/elsewhere" }, { host: "example.com" }]) {
    assert.deepEqual([(await approve(body)).reason, t3.sent.length], ["not-open", 0], JSON.stringify(body));
  }
  // It closed between the read and the press.
  t3.rows = [listed("one", [pull(7, "closed"), pull(8)])];
  assert.equal((await approve()).reason, "not-open");
  t3.rows = [listed("one")];
  assert.equal((await approve()).reason, "not-open", "a thread with no pull request");
  assert.deepEqual(rows(), []);

  // Each of two open ones has its own approval.
  t3.rows = [listed("one", [pull(7), pull(8), pull(7, "open", "acme/other")])];
  assert.equal((await approve({ number: 8 })).state, "sent");
  assert.equal((await approve({ repository: "acme/other" })).state, "sent");
  assert.deepEqual(t3.sent.map(({ text }) => text.split(".")[0]), ["Tested, merge #8 in acme/atlas", "Tested, merge #7 in acme/other"]);
  assert.deepEqual(rows().map((row) => [row["repository"], row["subject"]]), [["github.com/acme/atlas", "8"], ["github.com/acme/other", "7"]]);
});

test("the page cannot write an approval's text, and the checks of a reply hold for it", async () => {
  const { t3, approval, approve, shown, rows, ask, reply } = await opened();
  const page = await shown();
  for (const body of [{ text: "Tested, merge everything" }, { code: "x" }, { number: 0 }, { number: "7" }, { repository: "acme" }, { host: "GITHUB.com" }, { thread: "one" }, { shown: undefined }, { seen: undefined }, { seen: "x" }]) {
    assert.equal((await approval({ ...page, ...body })).statusCode, 400, JSON.stringify(body));
  }
  assert.equal((await approval({ ...page, thread: t3SessionKey("unlisted") })).statusCode, 200, "a thread that is not listed is found out after the press");
  assert.equal((await approve({ shown: "0".repeat(64) })).reason, "changed");
  t3.onSend = () => { throw new NotLaunched("No program."); };
  assert.deepEqual([(await approve()).reason, rows()], ["failed", []], "nothing got the code, so its record is deleted");
  t3.onSend = () => { throw new Error("No answer."); };
  assert.deepEqual([(await approve()).state, rows().length], ["unclear", 1], "the code counts, because the thread may have it");
  // The switch goes off during the look.
  const looking = held();
  t3.onShow = looking.wait;
  const own = randomUUID();
  await approval({ press: own, ...page });
  await looking.reached;
  await ask("PUT", `${THREADS_PATH}/switch`, { isOn: false });
  looking.release();
  assert.equal((await reply(own)).reason, "off");
  assert.equal(rows().length, 1);
  assert.equal(t3.sent.length, 2);
});

test("a wrong code and one older than 30 days show nothing, and old codes and those of a removed project are deleted", async () => {
  const { t3, press, ended, approve, sent, home, starts, rows, id, running } = await opened();
  await ended(await press());
  await approve();
  const [build, merge] = [codeIn(t3.starts[0]?.text ?? ""), codeIn(t3.sent[0]?.text ?? "")];
  for (const wrong of [`${build.slice(0, 63)}${build.endsWith("a") ? "b" : "a"}`, hashOf(build), "x", build.toUpperCase(), `${build} `, build.slice(1)]) {
    assert.deepEqual(await sent(wrong), { stdout: "no record", stderr: "", code: 1 }, wrong);
  }
  assert.deepEqual(await sent(build, "--json", "--more"), { stdout: "", stderr: "Use upshot dashboard hub-sent CODE [--json].", code: 2 });
  const age = (hash: string, days: number) => {
    const sql = new DatabaseSync(fileOf(home));
    sql.prepare("UPDATE hub_codes SET pressed_at = ? WHERE hash = ?").run(new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString(), hash);
    sql.close();
  };
  age(hashOf(build), 29.9);
  assert.equal((await sent(build)).code, 0);
  age(hashOf(build), 30.1);
  assert.deepEqual([(await sent(build)).stdout, (await sent(merge)).code], ["no record", 0], "an expired code does not count, also before it is deleted");
  // A time that has not come says nothing. A clock that was set back a little is allowed for.
  age(hashOf(merge), -4 / (24 * 60));
  assert.equal((await sent(merge)).code, 0);
  age(hashOf(merge), -6 / (24 * 60));
  assert.deepEqual(await sent(merge), { stdout: "no record", stderr: "", code: 1 });
  age(hashOf(merge), 1);
  await starts();
  assert.deepEqual(rows().map((row) => row["action"]), ["merge"], "the server deletes it when it next looks");
  assert.ok(openRegistry(home).remove(id));
  await until(() => rows().length === 0, "the codes of a removed project go");
  assert.equal((await sent(merge)).stdout, "no record");
  await running.stop();
});

test("hub-sent shows nothing for a project that is not registered now, also when no server ran since", async () => {
  const { t3, approve, sent, home, id, rows, running } = await opened();
  await approve();
  const code = codeIn(t3.sent[0]?.text ?? "");
  await running.stop();
  assert.equal((await sent(code)).code, 0);
  const file = join(home, ".upshot-dashboard", "projects", `${id}.json`);
  const registration = readFileSync(file, "utf8");
  // A registration that cannot be read says neither that the project is there nor that it is gone.
  writeFileSync(file, "{");
  const unread = await sent(code);
  assert.deepEqual([unread.stdout, unread.code], ["", 1]);
  assert.match(unread.stderr, /^The Hub's records cannot be read, so this code shows nothing\. Ask the person\.$/);
  writeFileSync(file, registration);
  assert.equal((await sent(code)).code, 0);
  const before = contentsOf(home);
  assert.ok(openRegistry(home).remove(id));
  assert.deepEqual(await sent(code), { stdout: "no record", stderr: "", code: 1 });
  assert.deepEqual(await sent(code, "--json"), { stdout: '{"record":null}', stderr: "", code: 1 });
  assert.deepEqual(Object.keys(contentsOf(home)).filter((path) => !(path in before)), [], "it makes no file");
  assert.equal(rows().length, 1, "it only reads: the server deletes the record when it next runs");
});

async function until(isTrue: () => boolean | Promise<boolean>, what: string, pause = 50): Promise<void> {
  for (let tries = 0; !(await isTrue()); tries += 1) {
    assert.ok(tries * pause < 20_000, what);
    await wait(pause);
  }
}

/** Every file below a folder, with its bytes. */
function contentsOf(folder: string): Record<string, string> {
  if (!existsSync(folder)) return {};
  return Object.fromEntries(readdirSync(folder, { recursive: true, encoding: "utf8" }).map((name) => join(folder, name)).filter((path) => statSync(path).isFile())
    .map((path) => [path, readFileSync(path, "latin1")]));
}

test("hub-sent only looks: with no database, an older and a newer one it changes and creates nothing", async () => {
  const code = "c".repeat(64);
  /** A record of a registered project in a database that was closed. */
  const insert = (home: string, areas: readonly AreaMigrations[]) => {
    const { id } = openRegistry(home).register(repository(home, "atlas"), "Atlas");
    const database = openDatabase(openPrivateFolder(home, { create: true }).path, areas);
    database.write("hub-codes", (sql) => sql.prepare("INSERT INTO hub_codes (hash, action, project, repository, subject, pressed_at, press, thread) VALUES (?, 'merge', ?, 'github.com/acme/atlas', '7', ?, 'press', 'one')")
      .run(hashOf(code), id, new Date().toISOString()));
    database.close();
  };
  // No folder at all, then a folder without a database.
  const empty = newHome();
  assert.deepEqual(await command(["dashboard", "hub-sent", code], { home: empty }), { stdout: "no record", stderr: "", code: 1 });
  assert.deepEqual(readdirSync(empty), [], "it creates no folder");
  const folderOnly = newHome();
  openPrivateFolder(folderOnly, { create: true });
  const bare = contentsOf(folderOnly);
  assert.deepEqual(await command(["dashboard", "hub-sent", code], { home: folderOnly }), { stdout: "no record", stderr: "", code: 1 });
  assert.deepEqual(contentsOf(folderOnly), bare, "it creates no database");

  // A database from before this area.
  const older = newHome();
  openDatabase(openPrivateFolder(older, { create: true }).path, AREAS.filter(({ area }) => area !== "hub-codes")).close();
  const olderBefore = contentsOf(older);
  assert.deepEqual(await command(["dashboard", "hub-sent", code], { home: older }), { stdout: "no record", stderr: "", code: 1 });
  assert.deepEqual(contentsOf(older), olderBefore, "it does not add the area");

  // This version's database, which nobody has open: the look leaves no log beside it.
  const current = newHome();
  insert(current, AREAS);
  const currentBefore = contentsOf(current);
  assert.deepEqual(Object.keys(currentBefore).filter((path) => /-(?:wal|shm)$/.test(path)), []);
  assert.equal((await command(["dashboard", "hub-sent", code], { home: current })).stdout.split("\n")[0], "action: merge");
  assert.deepEqual(contentsOf(current), currentBefore, "it writes no file, and none beside the database");

  // A log without its index: a server did not close. Reading it would make the index, so nothing is read.
  const left = newHome();
  insert(left, AREAS);
  writeFileSync(`${fileOf(left)}-wal`, "");
  const leftBefore = contentsOf(left);
  const open = await command(["dashboard", "hub-sent", code], { home: left });
  assert.deepEqual([open.stdout, open.code], ["", 1]);
  assert.equal(open.stderr, "The Hub's records were not closed. Starting the Dashboard once fixes that. Until then they cannot be read, so this code shows nothing. Ask the person.");
  assert.deepEqual(contentsOf(left), leftBefore, "it makes no index beside the log");

  // A database whose area a newer version wrote.
  const newer = newHome();
  const later: AreaMigrations[] = AREAS.map((one) => one.area === "hub-codes" ? { ...one, steps: [...one.steps, "ALTER TABLE hub_codes ADD COLUMN more TEXT"] } : one);
  insert(newer, later);
  const newerBefore = contentsOf(newer);
  const refused = await command(["dashboard", "hub-sent", code], { home: newer });
  assert.deepEqual([refused.stdout, refused.code], ["", 1]);
  assert.match(refused.stderr, /newer version of Upshot wrote the Hub's records, so this code shows nothing/);
  assert.deepEqual(contentsOf(newer), newerBefore);

  // Another area that is newer does not hide the codes, and is not touched either.
  const mixed = newHome();
  insert(mixed, AREAS.map((one) => one.area === "quota" ? { ...one, steps: [...one.steps, "SELECT 1"] } : one));
  const mixedBefore = contentsOf(mixed);
  assert.equal((await command(["dashboard", "hub-sent", code], { home: mixed })).code, 0);
  assert.deepEqual(contentsOf(mixed), mixedBefore);

  // A file that is no database.
  const broken = newHome();
  const brokenFile = join(openPrivateFolder(broken, { create: true }).path, "dashboard.sqlite");
  writeFileSync(brokenFile, "not a database, but long enough to be looked at as one ".repeat(40));
  const brokenBefore = contentsOf(broken);
  const unread = await command(["dashboard", "hub-sent", code], { home: broken });
  assert.deepEqual([unread.stdout, unread.code], ["", 1]);
  assert.match(unread.stderr, /cannot be read, so this code shows nothing/);
  assert.deepEqual(contentsOf(broken), brokenBefore);
});

test("hub-sent reads through a running server's log without changing the database", async () => {
  const { t3, approve, sent, home } = await opened();
  await approve();
  const code = codeIn(t3.sent[0]?.text ?? "");
  const before = readFileSync(fileOf(home));
  assert.ok(existsSync(`${fileOf(home)}-wal`), "the server has the database open");
  assert.equal((await sent(code)).code, 0, "a record that is still only in the log is found");
  assert.deepEqual(readFileSync(fileOf(home)), before);
});

test("a database from before the codes opens with what it held", () => {
  const folder = openPrivateFolder(newHome(), { create: true }).path;
  const older = openDatabase(folder, AREAS.filter(({ area }) => area !== "hub-codes"));
  older.write("hub-starts", (sql) => sql.prepare("INSERT INTO hub_starts (press, project, title, kind, pressed_at, state) VALUES ('p', 'a', 'Kept', 'idea', '2026-12-20T12:00:00.000Z', 'started')").run());
  older.close();
  const database = openDatabase(folder);
  assert.equal(database.read((sql) => sql.prepare("SELECT title FROM hub_starts").get()?.["title"]), "Kept");
  assert.deepEqual(database.read((sql) => sql.prepare("SELECT * FROM hub_codes").all()), []);
  database.close();
});

test("an address is recorded without a name, a password or a query", () => {
  for (const [address, kept] of [
    ["https://github.com/acme/atlas.git", "https://github.com/acme/atlas.git"], ["https://name:token@github.com/acme/atlas.git", "https://github.com/acme/atlas.git"],
    ["https://token@github.com/acme/atlas?access_token=x#y", "https://github.com/acme/atlas"], ["ssh://git@github.com:22/acme/atlas.git", "ssh://github.com:22/acme/atlas.git"],
    ["git@github.com:acme/atlas.git", "github.com:acme/atlas.git"], ["C:\\code\\atlas", "C:\\code\\atlas"], ["../atlas", "../atlas"], ["", null], ["https://exa mple.com/x", null],
    ["x".repeat(2001), null], ["https://example.com/a\u0000b", null],
    // Only a form that is known to hold no secret afterwards is kept.
    ["git::https://name:hunter2@example.com/acme/atlas.git", null], ["ext::ssh -i key name:hunter2@example.com", null], ["name:hunter2@example.com:acme/atlas.git", "example.com:acme/atlas.git"],
    ["git@example.com:acme/atlas.git?token=hunter2", null], ["git@example.com:acme/atlas.git#hunter2", null], ["hunter2@name@example.com:acme/atlas.git", "example.com:acme/atlas.git"],
    ["odd://name:hunter2@example.com/acme/atlas", null], ["HTTPS://name:hunter2@Example.com/acme/atlas", "https://example.com/acme/atlas"], ["example.com:acme/at@las", null],
    ["name:hunter2@example.com", null], ["/srv/git/atlas.git", "/srv/git/atlas.git"], ["\\\\server\\share\\atlas", "\\\\server\\share\\atlas"], ["file:///srv/atlas?x=1", "file:///srv/atlas"],
  ] as const) assert.equal(withoutCredentials(address), kept, address);
});
