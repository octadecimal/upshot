import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { saveCapacity } from "../../../tools/dashboard/capacity-store.mjs";
import { run } from "../../cli/index.ts";
import { readerSettingsSchema } from "../../shared/quota.ts";
import { build, newHome, start } from "./fixtures.ts";
import { type FakeProviders, fakeProviders } from "./provider-fixture.ts";
import { signInTo } from "./sign-in-fixture.ts";

const DAY = 24 * 3_600_000;
const inDays = (days: number) => {
  const at = new Date(Date.now() + days * DAY);
  return `${at.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} ${String(at.getUTCDate())}, ${String(at.getUTCFullYear())}, 12am (UTC)`;
};
const usage = (left: number, change: object = {}) => ({
  version: "2.1.353 (Claude Code)",
  reply: {
    type: "result", is_error: false, num_turns: 0, total_cost_usd: 0, usage: { input_tokens: 0, output_tokens: 0 }, modelUsage: {},
    result: `You are currently using your subscription to power your Claude Code usage\n\nCurrent week (all models): ${String(100 - left)}% used · resets ${inDays(3)}\nCurrent week (Fable): 100% used · resets ${inDays(3)}\n`, ...change,
  },
});

/** Runs the command with a search path that has only the fake programs. */
async function quota({ home, env }: FakeProviders, ...args: string[]) {
  const before = process.env["PATH"];
  process.env["PATH"] = env.PATH;
  try {
    return await run(["quota", ...args], { folder: build, home });
  } finally {
    process.env["PATH"] = before;
  }
}
const printedSchema = z.object({
  version: z.literal(1), now: z.number(), maxAgeMs: z.number(), pools: z.array(z.object({ id: z.string() })), observations: z.array(z.object({ remaining: z.number() })),
  costs: z.record(z.string(), z.object({ kind: z.string() }).nullable()), routes: z.array(z.object({ model: z.string(), poolIds: z.array(z.string()), cost: z.object({ kind: z.string() }).nullable() })),
  readers: z.array(z.object({ provider: z.string(), state: z.string(), problem: z.string().nullable() })),
});
const printed = (stdout: string) => printedSchema.parse(JSON.parse(stdout));

test("before anything is turned on, nothing is started or created, and the status says how to turn it on", async () => {
  const fakes = fakeProviders();
  for (const provider of ["codex", "claude", "antigravity"] as const) fakes.set(provider, { reply: "" });
  const { pools, readers } = printed((await quota(fakes, "read", "--max-age", "0")).stdout);
  assert.deepEqual([pools, readers.map(({ state }) => state)], [[], ["off", "off", "off"]]);
  const { stdout } = await quota(fakes, "status");
  assert.match(stdout, /Codex: off.*\nClaude: off.*\nAntigravity: off/);
  assert.match(stdout, /upshot dashboard next quota enable <provider>/);
  for (const provider of ["codex", "claude", "antigravity"] as const) assert.deepEqual(fakes.starts(provider), []);
  assert.ok(!existsSync(join(fakes.home, ".upshot-dashboard")));
});

test("turning Claude on reads it once, asks about credits, and the answer is shown with its date", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", usage(40));
  const first = await quota(fakes, "enable", "claude");
  assert.equal(first.code, 0, first.stderr);
  assert.match(first.stdout, /Claude: on, for the subscription `default`/);
  assert.match(first.stdout, /Claude subscription: week 40% left/);
  assert.match(first.stdout, /Claude · Fable: week 0% left/);
  assert.match(first.stdout, /Does your account spend usage credits once a limit is reached\?.*--credits off/s);
  assert.equal(fakes.starts("claude").length, 1);

  const second = await quota(fakes, "enable", "claude", "--credits", "off");
  assert.doesNotMatch(second.stdout, /Does your account/);
  assert.match((await quota(fakes, "status")).stdout, new RegExp(`Credits: off, as you said on ${new Date().toISOString().slice(0, 10)}`));
  assert.equal(fakes.starts("claude").length, 2, "the status starts nothing");
  const { routes, costs } = printed((await quota(fakes, "read", "--route", "claude:claude-fable-5-2", "--route", "claude:claude-opus-5-5")).stdout);
  assert.equal(fakes.starts("claude").length, 2, "a fresh reading is used");
  assert.deepEqual(costs, { "claude-subscription:default": { kind: "included" }, "claude-subscription:default:fable": { kind: "included" } });
  assert.deepEqual(routes.map(({ model, poolIds }) => [model, poolIds.length]), [["claude-fable-5-2", 2], ["claude-opus-5-5", 1]]);
});

test("an answer about credits is asked for again when another subscription is read", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", usage(0));
  const costs = async () => printed((await quota(fakes, "read", "--route", "claude:claude-opus-5-5")).stdout).routes.map(({ poolIds, cost }) => [poolIds, cost]);
  assert.doesNotMatch((await quota(fakes, "enable", "claude", "--scope", "personal", "--credits", "off")).stdout, /Does your account/);
  assert.deepEqual(await costs(), [[["claude-subscription:personal"], { kind: "included" }]]);
  assert.match((await quota(fakes, "enable", "claude", "--scope", "work")).stdout, /Does your account/);
  assert.deepEqual(await costs(), [[["claude-subscription:work"], null]]);
});

test("an answer from before the clock was set back does not count, and is asked for again", async (t) => {
  const fakes = fakeProviders();
  fakes.set("claude", usage(40));
  await quota(fakes, "enable", "claude", "--credits", "off");
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() - 3_600_000 });
  assert.match((await quota(fakes, "status")).stdout, /Credits: off, as you said on [\d-]+, which this PC's clock has not reached, so it does not count/);
  assert.match((await quota(fakes, "enable", "claude")).stdout, /Does your account/);
});

test("a reading that is too old is read again, and a failure keeps it and says why", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", usage(40));
  await quota(fakes, "enable", "claude");
  fakes.set("claude", usage(39));
  const again = printed((await quota(fakes, "read", "--max-age", "0")).stdout);
  assert.deepEqual(again.observations.map(({ remaining }) => remaining), [39, 0]);
  fakes.set("claude", usage(38, { is_error: true, result: "Not logged in · Please run /login" }));
  const failed = await quota(fakes, "read", "--max-age", "0");
  assert.equal(failed.code, 0);
  assert.deepEqual(printed(failed.stdout).observations.map(({ remaining }) => remaining), [39, 0]);
  assert.equal(printed(failed.stdout).readers[1]?.problem, "signed-out");
  assert.match((await quota(fakes, "status")).stdout, /Claude Code is not signed in\./);
});

test("a reader that cost something is off from then on, and says so", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", usage(40, { total_cost_usd: 0.02 }));
  const result = await quota(fakes, "enable", "claude");
  assert.equal(result.code, 1);
  assert.match(result.stderr, /used the model to answer.*turned itself off/s);
  await quota(fakes, "read", "--max-age", "0");
  assert.equal(fakes.starts("claude").length, 1);
});

test("turning a provider off drops its reading", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", usage(40));
  await quota(fakes, "enable", "claude");
  assert.match((await quota(fakes, "disable", "claude")).stdout, /Claude's quota is no longer read/);
  assert.deepEqual(printed((await quota(fakes, "read", "--max-age", "0")).stdout).pools, []);
  assert.equal(fakes.starts("claude").length, 1);
});

const save = (home: string, scope: string) => {
  saveCapacity(join(home, ".upshot-dashboard"), "manual", { version: 1, observedAt: Date.now(), scope, pools: [{ targetProvider: "claude", windows: [{ window: "seven_day", remaining: 70 }] }] }, Date.now());
};

test("with readings of several subscriptions the person chooses one", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", usage(40));
  for (const scope of ["home", "work"]) save(fakes.home, scope);
  const refused = await quota(fakes, "enable", "claude");
  assert.equal(refused.code, 1);
  assert.match(refused.stderr, /home, work.*--scope/s);
  assert.equal(fakes.starts("claude").length, 0);
  assert.match((await quota(fakes, "enable", "claude", "--scope", "work")).stdout, /for the subscription `work`/);
  const { pools } = printed((await quota(fakes, "read")).stdout);
  assert.deepEqual(pools.map(({ id }) => id), ["claude-subscription:home", "claude-subscription:work", "claude-subscription:work:fable"]);
});

for (const args of [
  ["enable"], ["enable", "other"], ["enable", "claude", "--credits", "maybe"], ["enable", "codex", "--credits", "off"], ["enable", "claude", "--scope", "a b"],
  ["disable"], ["read", "--max-age", "-1"], ["read", "--max-age", "1.5"], ["read", "--max-age", "3601"], ["read", "--route", "claude"], ["read", "more"], ["other"],
]) {
  test(`wrong arguments are explained: ${args.join(" ")}`, async () => {
    const result = await quota(fakeProviders(), ...args);
    assert.deepEqual([result.code, result.stdout], [2, ""]);
    assert.match(result.stderr, /^Usage: upshot quota/);
  });
}

test("a page on this PC sees the readers and turns them on and off, and the server starts nothing else", async () => {
  const fakes = fakeProviders(newHome());
  const before = process.env["PATH"];
  process.env["PATH"] = fakes.env.PATH;
  fakes.set("codex", { reply: "" });
  const running = await start({ home: fakes.home });
  const ask = await signInTo(running, fakes.home);
  const readers = async (method: "GET" | "POST", url: string, payload?: object) => {
    const response = await ask(method, url, payload);
    return { status: response.statusCode, readers: readerSettingsSchema.safeParse(response.json()).data?.readers, body: response.body };
  };
  assert.deepEqual((await readers("GET", "/api/quota/readers")).readers?.map(({ state }) => state), ["off", "off", "off"]);
  for (const scope of ["home", "work"]) save(fakes.home, scope);
  const refused = await readers("POST", "/api/quota/enable", { provider: "claude" });
  assert.equal(refused.status, 409);
  assert.match(refused.body, /scope-needed.*home, work/);
  const enabled = await readers("POST", "/api/quota/enable", { provider: "claude", scope: "work", canSpendCredits: true });
  assert.deepEqual([enabled.readers?.[1]?.state, enabled.readers?.[1]?.scope, enabled.readers?.[1]?.scopes, enabled.readers?.[1]?.credits?.canSpend], ["on", "work", ["home", "work"], true]);
  for (const wrong of [{ provider: "other" }, { provider: "codex", canSpendCredits: true }, { provider: "claude", scope: "a b" }, { provider: "claude", more: 1 }, {}]) {
    assert.equal((await readers("POST", "/api/quota/enable", wrong)).status, 400, JSON.stringify(wrong));
  }
  assert.equal((await readers("POST", "/api/quota/disable", { provider: "claude" })).readers?.[1]?.state, "off");
  await running.stop();
  process.env["PATH"] = before;
  assert.deepEqual(fakes.starts("codex"), []);
  assert.doesNotMatch(readFileSync(join(fakes.home, ".upshot-dashboard", "app", "server.log"), "utf8"), /work|home/);
});
