import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { setImmediate as turn } from "node:timers/promises";

import { saveCapacity } from "../../../tools/dashboard/capacity-store.mjs";
import { type Database, openDatabase } from "../../server/database/index.ts";
import { noLog } from "../../server/log/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { Quota } from "../../server/quota/index.ts";
import type { Outcome, ReaderContext, Readers } from "../../server/quota/readers.ts";
import type { ReaderProvider } from "../../shared/quota.ts";
import { newHome } from "./fixtures.ts";

const START = Date.UTC(2026, 11, 19, 14, 32);
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;

interface Run {
  provider: ReaderProvider;
  context: ReaderContext;
  end: (outcome: Outcome) => Promise<void>;
}

function setUp(t: TestContext, home: string = newHome()) {
  t.mock.timers.enable({ apis: ["Date", "setInterval", "setTimeout"], now: START });
  const runs: Run[] = [];
  const reader = (provider: ReaderProvider) => (context: ReaderContext) => {
    const { promise, resolve } = Promise.withResolvers<Outcome>();
    runs.push({ provider, context, end: async (outcome) => { resolve(outcome); await turn(); } });
    context.signal.addEventListener("abort", () => { resolve({ problem: "too-slow", ...(provider === "claude" ? { unproven: true } : {}) }); });
    return promise;
  };
  const readers: Readers = { codex: reader("codex"), claude: reader("claude"), antigravity: reader("antigravity") };
  const databases: Database[] = [];
  const open = () => {
    const database = openDatabase(openPrivateFolder(home, { create: true }).path);
    databases.push(database);
    return new Quota({ database, home, env: {}, now: Date.now, log: noLog, readers });
  };
  t.after(() => { for (const database of databases) database.close(); });
  const quota = open();
  return {
    home, quota, runs, open,
    /** Lets time pass in steps that every timer of the area sees. */
    pass: async (time: number) => {
      for (let passed = 0; passed < time; passed += SECOND) {
        t.mock.timers.tick(SECOND);
        await turn();
      }
    },
    reader: (provider: ReaderProvider) => {
      const found = quota.settings().readers.find((one) => one.provider === provider);
      assert.ok(found !== undefined);
      return found;
    },
  };
}

function readingOf(provider: ReaderProvider, remaining = 40, more: Partial<Outcome> = {}): Outcome {
  const id = { codex: "codex-chatgpt:default:codex", claude: "claude-subscription:default", antigravity: "antigravity:default:gemini" }[provider];
  const windows = [{ window: provider === "codex" ? "10080 min" : provider === "claude" ? "seven_day" : "weekly", remaining, resetAt: Date.now() + DAY }];
  return { reading: { observedAt: Date.now(), pools: [{ id, name: "A pool", subscription: "A plan", canSpendCredits: null, windows }] }, ...more };
}

test("a provider that nobody turned on starts nothing", async (t) => {
  const { quota, runs, pass, reader } = setUp(t);
  const collector = quota.collect(() => true);
  await pass(10 * MINUTE);
  assert.equal(await quota.readNow("claude", 0), false);
  quota.disable("codex");
  await pass(MINUTE);
  assert.deepEqual(runs, []);
  assert.deepEqual(quota.settings().readers.map(({ provider, state }) => [provider, state]), [["codex", "off"], ["claude", "off"], ["antigravity", "off"]]);
  assert.equal(reader("claude").credits, null);
  await collector.close();
});

test("a provider is read when it is turned on, then every minute while somebody needs it and every five minutes otherwise", async (t) => {
  const { quota, runs, pass, reader } = setUp(t);
  let isBusy = false;
  const collector = quota.collect(() => isBusy);
  quota.enable({ provider: "codex" });
  await pass(SECOND);
  assert.deepEqual(runs.map(({ provider }) => provider), ["codex"], "at once, and no other provider");
  await runs[0]?.end(readingOf("codex"));
  assert.deepEqual([reader("codex").state, reader("codex").readAt, reader("codex").scope], ["on", new Date(Date.now()).toISOString(), "default"]);
  await pass(4 * MINUTE + 50 * SECOND);
  assert.equal(runs.length, 1);
  await pass(20 * SECOND);
  assert.equal(runs.length, 2);
  await runs[1]?.end(readingOf("codex"));
  isBusy = true;
  await pass(50 * SECOND);
  assert.equal(runs.length, 2);
  await pass(20 * SECOND);
  assert.equal(runs.length, 3);
  await runs[2]?.end(readingOf("codex"));
  quota.disable("codex");
  await pass(10 * MINUTE);
  assert.equal(runs.length, 3, "not after it was turned off");
  assert.equal(reader("codex").readAt, null);
  await collector.close();
});

test("a provider has one run at a time, across every process", async (t) => {
  const { quota, runs, open, pass } = setUp(t);
  const other = open();
  quota.enable({ provider: "claude" });
  const both = [quota.readNow("claude", 0), other.readNow("claude", 0)];
  await pass(SECOND);
  assert.equal(runs.length, 1);
  await runs[0]?.end(readingOf("claude"));
  await pass(SECOND);
  assert.deepEqual(await Promise.all(both), [true, true], "the second one waits for the first one's reading");
  assert.equal(runs.length, 1);
});

test("a run that takes 20 seconds is ended, and counts as a failure", async (t) => {
  const { quota, runs, pass, reader } = setUp(t);
  quota.enable({ provider: "codex" });
  const reading = quota.readNow("codex", 0);
  const wasCut = () => runs.map(({ context }) => context.signal.aborted);
  await pass(19 * SECOND);
  assert.deepEqual(wasCut(), [false]);
  await pass(SECOND);
  assert.deepEqual(wasCut(), [true]);
  assert.equal(await reading, false);
  assert.deepEqual([reader("codex").state, reader("codex").problem], ["on", "too-slow"]);
});

test("the pauses after failures grow to 15 minutes, and a success ends them", async (t) => {
  const { quota, runs, pass, reader } = setUp(t);
  const collector = quota.collect(() => true);
  quota.enable({ provider: "codex" });
  await pass(SECOND);
  for (const [index, minutes] of [1, 2, 4, 8, 15, 15].entries()) {
    await runs[index]?.end({ problem: "failed" });
    assert.equal(await quota.readNow("codex", 0), false, "a command waits out the pause as well");
    await pass(minutes * MINUTE - 5 * SECOND);
    assert.equal(runs.length, index + 1, `before ${String(minutes)} minutes`);
    await pass(15 * SECOND);
    assert.equal(runs.length, index + 2, `after ${String(minutes)} minutes`);
  }
  await runs[6]?.end(readingOf("codex"));
  assert.equal(reader("codex").problem, null);
  await pass(MINUTE + 10 * SECOND);
  assert.equal(runs.length, 8);
  await collector.close();
});

test("a reader that cost something turns itself off and says why, until the person turns it on again", async (t) => {
  const { quota, runs, pass, reader } = setUp(t);
  const collector = quota.collect(() => true);
  quota.enable({ provider: "claude" });
  await pass(SECOND);
  await runs[0]?.end({ problem: "spent", stop: true });
  await pass(30 * MINUTE);
  assert.equal(runs.length, 1);
  assert.deepEqual([reader("claude").state, reader("claude").problem], ["stopped", "spent"]);
  quota.enable({ provider: "claude" });
  await pass(SECOND);
  assert.equal(runs.length, 2);
  assert.deepEqual([reader("claude").state, reader("claude").problem], ["on", null]);
  await collector.close();
});

test("a reader that does not show three times in a row that it was free turns itself off", async (t) => {
  const { quota, runs, pass, reader } = setUp(t);
  const collector = quota.collect(() => true);
  quota.enable({ provider: "claude" });
  await pass(SECOND);
  const unproven: Outcome = { problem: "too-slow", unproven: true };
  for (const outcome of [unproven, unproven, readingOf("claude"), unproven, unproven]) {
    const { length } = runs;
    await runs.at(-1)?.end(outcome);
    while (runs.length === length) await pass(SECOND);
  }
  assert.equal(reader("claude").state, "on");
  await runs.at(-1)?.end(unproven);
  assert.deepEqual([reader("claude").state, reader("claude").problem], ["stopped", "unproven"]);
  await collector.close();
});

test("an old version keeps the reader off and names the one that it needs", async (t) => {
  const { quota, runs, pass, reader } = setUp(t);
  quota.enable({ provider: "antigravity" });
  const reading = quota.readNow("antigravity", 0);
  await pass(SECOND);
  await runs[0]?.end({ problem: "old-version", needs: "1.5.22", stop: true });
  assert.equal(await reading, false);
  assert.deepEqual([reader("antigravity").state, reader("antigravity").problem, reader("antigravity").needs], ["stopped", "old-version", "1.5.22"]);
});

test("a reading that is fresh enough is used, and an older one is read again", async (t) => {
  const { quota, runs, pass } = setUp(t);
  quota.enable({ provider: "codex" });
  const first = quota.readNow("codex", MINUTE);
  await turn();
  await runs[0]?.end(readingOf("codex"));
  assert.equal(await first, true);
  await pass(30 * SECOND);
  assert.equal(await quota.readNow("codex", MINUTE), true);
  assert.equal(runs.length, 1);
  await pass(MINUTE);
  const second = quota.readNow("codex", MINUTE);
  await turn();
  assert.equal(runs.length, 2);
  await runs[1]?.end({ problem: "failed" });
  assert.equal(await second, false);
});

test("what a run gives after the reader was turned off or got another scope is left out", async (t) => {
  const { quota, runs, pass, reader } = setUp(t);
  for (const change of [() => { quota.disable("codex"); }, () => { quota.enable({ provider: "codex", scope: "work" }); }]) {
    quota.enable({ provider: "codex", scope: "home" });
    void quota.readNow("codex", 0);
    await pass(SECOND);
    change();
    await runs.at(-1)?.end(readingOf("codex"));
    assert.equal(reader("codex").readAt, null);
  }
});

test("another scope drops the reading, and the same one keeps it", async (t) => {
  const { quota, runs, reader } = setUp(t);
  quota.enable({ provider: "codex", scope: "home" });
  const reading = quota.readNow("codex", 0);
  await turn();
  await runs[0]?.end(readingOf("codex"));
  await reading;
  quota.enable({ provider: "codex", scope: "home" });
  assert.notEqual(reader("codex").readAt, null);
  quota.enable({ provider: "codex", scope: "work" });
  assert.equal(reader("codex").readAt, null);
});

test("a stop ends a run, which then counts for nothing, and the next start reads at once", async (t) => {
  const { quota, runs, open, pass, reader } = setUp(t);
  const collector = quota.collect(() => true);
  quota.enable({ provider: "claude" });
  await pass(SECOND);
  await collector.close();
  assert.equal(runs[0]?.context.signal.aborted, true);
  assert.deepEqual([reader("claude").state, reader("claude").problem, reader("claude").triedAt], ["on", null, null]);
  const next = open().collect(() => true);
  await pass(SECOND);
  assert.equal(runs.length, 2);
  await next.close();
});

test("a run whose process is gone keeps the next one waiting for half a minute at most", async (t) => {
  const { home, quota, runs, pass } = setUp(t);
  quota.enable({ provider: "codex" });
  const database = openDatabase(openPrivateFolder(home, { create: true }).path);
  database.write("quota", (sql) => { sql.prepare("UPDATE quota_readers SET run = ?, run_until = ?").run(randomUUID(), Date.now() + 30 * SECOND); });
  database.close();
  const collector = quota.collect(() => true);
  await pass(25 * SECOND);
  assert.equal(runs.length, 0);
  await pass(10 * SECOND);
  assert.equal(runs.length, 1);
  await collector.close();
});

test("a clock that was set back does not keep the reader waiting", async (t) => {
  const { quota, runs, pass } = setUp(t);
  quota.enable({ provider: "codex" });
  const first = quota.readNow("codex", 0);
  await turn();
  await runs[0]?.end(readingOf("codex"));
  await first;
  t.mock.timers.setTime(START - DAY);
  const collector = quota.collect(() => true);
  await pass(10 * SECOND);
  assert.equal(runs.length, 2);
  await collector.close();
});

test("a reading from before the clock was set back is not fresh", async (t) => {
  const { quota, runs, reader } = setUp(t);
  quota.enable({ provider: "codex" });
  const first = quota.readNow("codex", 0);
  await turn();
  await runs[0]?.end(readingOf("codex"));
  await first;
  t.mock.timers.setTime(START - 120 * MINUTE);
  const second = quota.readNow("codex", 60 * MINUTE);
  await turn();
  assert.equal(runs.length, 2);
  await runs[1]?.end(readingOf("codex"));
  assert.equal(await second, true);
  assert.equal(reader("codex").readAt, new Date(START - 120 * MINUTE).toISOString());
});

const manual = (home: string, scope: string) => {
  saveCapacity(`${home}/.upshot-dashboard`, "manual", { version: 1, observedAt: Date.now(), scope, pools: [{ targetProvider: "claude", windows: [{ window: "seven_day", remaining: 70 }] }] }, Date.now());
};

test("a reader takes the scope that stored readings use, and the person chooses when there are several", (t) => {
  const { home, quota, reader } = setUp(t);
  manual(home, "home");
  assert.deepEqual(quota.enable({ provider: "claude" }), { scope: "home" });
  assert.deepEqual(quota.enable({ provider: "codex" }), { scope: "default" }, "Codex has none");
  quota.disable("claude");
  manual(home, "work");
  assert.deepEqual(quota.enable({ provider: "claude" }), { scope: "home" }, "the one it had");
  assert.deepEqual(quota.enable({ provider: "claude", scope: "work" }), { scope: "work" });
  assert.deepEqual(reader("claude").scopes, ["home", "work"]);

  const second = setUp2(t, home);
  assert.deepEqual(second.enable({ provider: "claude" }), { choices: ["home", "work"] });
  assert.equal(second.settings().readers.find(({ provider }) => provider === "claude")?.state, "off");
});

/** A reader that was never on, beside the same stored readings. */
function setUp2(t: TestContext, home: string): Quota {
  const database = openDatabase(openPrivateFolder(newHome(), { create: true }).path);
  t.after(() => { database.close(); });
  return new Quota({ database, home, env: {}, now: Date.now, log: noLog });
}

test("the answer about Claude's credits counts for 30 days from its date", async (t) => {
  const { quota, pass, reader } = setUp(t);
  quota.enable({ provider: "claude", canSpendCredits: false });
  const at = new Date(START).toISOString();
  assert.deepEqual(reader("claude").credits, { canSpend: false, at, until: new Date(START + 30 * DAY).toISOString() });
  await pass(5 * SECOND);
  quota.enable({ provider: "claude" });
  assert.equal(reader("claude").credits?.at, at, "turning it on again without an answer keeps the old one");
  quota.disable("claude");
  quota.enable({ provider: "claude" });
  assert.equal(reader("claude").credits?.at, at, "and so does turning it off and on");
  quota.enable({ provider: "claude", scope: "work" });
  assert.equal(reader("claude").credits, null, "the answer was about another subscription");
  quota.enable({ provider: "claude", scope: "home", canSpendCredits: true });
  assert.equal(reader("claude").credits?.canSpend, true);
  assert.throws(() => quota.enable({ provider: "codex", canSpendCredits: true }), /only.*Claude/i);
});
