import assert from "node:assert/strict";
import { test } from "node:test";

import { amount, fullPoolName, limitOf, poolName, quotaByProvider, summaryOf } from "../../client/quota/pools.ts";
import { longDuration } from "../../client/ui/time.ts";
import { type QuotaPool, type QuotaReader, type QuotaWindow, windowName } from "../../shared/quota.ts";
import { readDemo } from "./demo-server.ts";
import { newHome } from "./fixtures.ts";

const quota = (await readDemo(newHome())).find((section) => section.name === "quota")?.data;
assert.ok(quota);
const pools = new Map(quota.pools.map((pool) => [pool.id, pool]));

function poolWith(...windows: Partial<QuotaWindow>[]): QuotaPool {
  const base = { window: "weekly", remaining: 50, reserved: null, available: null, unit: "%", observedAt: null, resetAt: null, stale: false };
  return { id: "one", provider: "codex", name: "Codex ChatGPT", subscription: null, windows: windows.map((window) => ({ ...base, ...window })) };
}

function limit(id: string) {
  const pool = pools.get(id);
  assert.ok(pool, id);
  const { state, window, left } = limitOf(pool);
  return [state, window?.window, left];
}

test("a pool shows the limit that binds, and one empty limit stops it however full the other is", () => {
  assert.deepEqual(limit("claude"), ["available", "weekly", 41]);
  assert.deepEqual(limit("antigravity-a"), ["empty", "weekly", 0]);
  assert.deepEqual(limit("antigravity-b"), ["stale", "session", 55]);
});

test("nothing read is not zero, and what running tasks hold is not left", () => {
  assert.deepEqual(limitOf(poolWith()), { state: "missing", window: null, left: null });
  assert.equal(limitOf(poolWith({ remaining: null })).left, null);
  assert.deepEqual([limitOf(poolWith({ remaining: 12, reserved: 12, available: 0 })).state, limitOf(poolWith({ remaining: 12, reserved: 12, available: 0 })).left], ["empty", 0]);
});

test("the summary names what cannot run and the lowest that surely can", () => {
  const { empty, isCertain, lowest } = summaryOf(quota.pools);
  assert.deepEqual([empty.map(({ id }) => id), isCertain, lowest?.pool.id, lowest?.left], [["antigravity-a"], false, "claude-opus", 12]);
  assert.deepEqual(summaryOf([poolWith({ remaining: null })]), { empty: [], isCertain: false, lowest: null });
  assert.equal(summaryOf([poolWith({})]).isCertain, true);
});

test("providers keep their order, and one with only a reader is there", () => {
  const reader: QuotaReader = { provider: "codex", state: "off", problem: null, needs: null, triedAt: null, readAt: null };
  const claude = quota.pools.filter(({ provider }) => provider === "claude");
  assert.deepEqual(quotaByProvider({ ...quota, pools: claude, readers: [reader] }).map(({ provider, pools: own, reader: one }) => [provider, own.length, one?.state]), [["claude", 2, undefined], ["codex", 0, "off"]]);
  assert.deepEqual(quotaByProvider(quota).map(({ provider }) => provider), ["claude", "codex", "antigravity"]);
});

test("names and amounts read well", () => {
  const named = (name: string | null): QuotaPool => ({ ...poolWith({}), name });
  assert.deepEqual([poolName(named("Codex · spark"), "Codex"), poolName(named("Codex ChatGPT"), "Codex"), poolName(named(null), "Codex")], ["spark", "Codex ChatGPT", "Limits"]);
  assert.deepEqual([fullPoolName(named("Codex · spark"), "Codex"), fullPoolName(named("Codex ChatGPT"), "Codex")], ["Codex spark", "Codex ChatGPT"]);
  assert.deepEqual([amount(0, null), amount(0.4, null), amount(41.6, { unit: "%" }), amount(120, { unit: "requests" })], ["0%", "<1%", "42%", "120 requests"]);
  assert.deepEqual(["five_hour", "300 min", "session", "seven_day", "10080 min", "weekly", "model", null].map(windowName), ["session", "session", "session", "week", "week", "week", "model", "limit"]);
  const minute = 60_000;
  assert.deepEqual([0, 48, 125, 24 * 60 + 60 * 6 + 8].map((minutes) => longDuration(minutes * minute)), ["less than a minute", "48m", "2h 05m", "1d 6h"]);
});

test("a limit has its provider's own name, also one that every object has", () => {
  assert.deepEqual(["five_hour", "seven_day", "Opus", "constructor", "toString", "__proto__", null].map(windowName), ["session", "week", "Opus", "constructor", "toString", "__proto__", "limit"]);
});
