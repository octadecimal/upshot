import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { z } from "zod";

import { saveCapacity } from "../../../tools/dashboard/capacity-store.mjs";
import { selectAssignment } from "../../../tools/routing/selector.mjs";
import { type DataCore, openDataCore } from "../../server/data/index.ts";
import { noLog } from "../../server/log/index.ts";
import { addReadings, type Evidence, Quota, ReaderStore, type Route } from "../../server/quota/index.ts";
import type { Outcome, Reading } from "../../server/quota/readers.ts";
import { poolState, type QuotaPool, type ReaderProvider } from "../../shared/quota.ts";
import { newHome } from "./fixtures.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 19, 14, 32);
const WORKER = new URL("fake-worker.ts", import.meta.url).pathname.replace(/^\/([A-Z]:)/i, "$1");
const isoAt = (at: number) => new Date(at).toISOString();

/** A home folder with a data core and readings from a run that never took place. */
function setUp(t: TestContext) {
  const home = newHome();
  let time = NOW;
  const now = () => time;
  const core = openDataCore({ home, build: "0123456789ab", version: "4.0.0", workerFile: WORKER, now, watchFolders: () => ({ follow: () => undefined, close: () => undefined }) });
  t.after(() => core.close());
  const store = new ReaderStore(core.database);
  const quota = new Quota({ database: core.database, home, env: {}, now, log: noLog });
  return {
    home, core, quota,
    setTime: (at: number) => { time = at; },
    collect: (provider: ReaderProvider, outcome: Outcome, canSpendCredits?: boolean) => {
      quota.enable({ provider, scope: "default", ...(canSpendCredits === undefined ? {} : { canSpendCredits }) });
      const run = store.claim(provider, time);
      assert.ok(run !== null);
      store.finish(provider, run, outcome, time);
    },
    saveManual: (pools: unknown[], at = time, scope = "default") => { saveCapacity(`${home}/.upshot-dashboard`, "manual", { version: 1, observedAt: at, scope, pools }, at); },
  };
}

type Left = Readonly<Record<string, number>>;
const pool = (id: string, left: Left, canSpendCredits: boolean | null = null): Reading["pools"][number] => ({
  id, name: id, subscription: "A plan", canSpendCredits, windows: Object.entries(left).map(([window, remaining]) => ({ window, remaining, resetAt: NOW + DAY })),
});
const readingOf = (...pools: Reading["pools"]): Outcome => ({ reading: { observedAt: NOW, pools } });
const claude = (main: Left, family?: Left) => readingOf(pool("claude-subscription:default", main), ...(family === undefined ? [] : [pool("claude-subscription:default:fable", family)]));

const decisionSchema = z.object({ status: z.string(), decisive: z.object({ code: z.string() }), alternatives: z.array(z.object({ routeId: z.string(), decision: z.object({ code: z.string() }).nullable() })) });

/** What the 3.x selector decides for each route, from the evidence as it is printed. */
function select(quota: Quota, ...routes: Route[]): Record<string, string | undefined> {
  const evidence = z.custom<Evidence>().parse(JSON.parse(JSON.stringify(quota.evidence())));
  return Object.fromEntries(routes.map((route) => {
    const { poolIds, cost } = quota.route(route, evidence);
    const estimates = poolIds.flatMap((poolId) => (evidence.pools.find(({ id }) => id === poolId)?.windows ?? []).map((window) => ({ poolId, window, min: 1, max: 2, unit: "%" })));
    const candidate = {
      routeId: route.model, modelId: route.model, modelProvider: route.provider, poolIds, cost, estimates, capabilities: {}, profile: { quality: 1 },
      discovery: { listed: true, enabled: true, dispatchSupported: true },
    };
    const { status, decisive, alternatives } = decisionSchema.parse(selectAssignment({
      task: { authorized: true, requiredCapabilities: [] }, candidates: [candidate], capacity: evidence, limits: { requireCapacity: true }, optimization: undefined, learningHome: undefined,
    }));
    return [route.model, status === "assigned" ? "included" : alternatives[0]?.decision?.code ?? decisive.code];
  }));
}

const FABLE: Route = { provider: "claude", model: "claude-fable-5-2" };
const OPUS: Route = { provider: "claude", model: "claude-opus-5-5" };
const CODEX: Route = { provider: "codex", model: "gpt-5.6-codex" };
const GEMINI: Route = { provider: "antigravity", model: "gemini-3.5-pro" };
const SONNET_THERE: Route = { provider: "antigravity", model: "claude-sonnet-5-5" };

test("the selector takes a route whose provider has quota left", (t) => {
  const { quota, collect } = setUp(t);
  collect("claude", claude({ five_hour: 80, seven_day: 40 }, { seven_day: 12 }));
  collect("codex", readingOf(pool("codex-chatgpt:default:codex", { "300 min": 90, "10080 min": 64 })));
  collect("antigravity", { ...readingOf(pool("antigravity:default:gemini", { weekly: 55 })), credits: false });
  assert.deepEqual(select(quota, FABLE, OPUS, CODEX, GEMINI), { [FABLE.model]: "included", [OPUS.model]: "included", [CODEX.model]: "included", [GEMINI.model]: "included" });
});

for (const [credits, code] of [[false, "capacity-shortfall"], [undefined, "cost-unverified"], [true, "credits-need-approval"]] as const) {
  test(`an empty week holds a route as ${code} when credits are ${credits === undefined ? "unknown" : credits ? "on" : "off"}`, (t) => {
    const { quota, collect } = setUp(t);
    const known = credits ?? null;
    collect("claude", claude({ five_hour: 100, seven_day: 0 }), credits);
    collect("codex", readingOf(pool("codex-chatgpt:default:codex", { "300 min": 100, "10080 min": 0 }, known)));
    collect("antigravity", { ...readingOf(pool("antigravity:default:gemini", { five_hour: 100, weekly: 0 })), credits: known });
    // The 3.x rule for Antigravity has no proof of an included route while credits are on.
    assert.deepEqual(select(quota, OPUS, CODEX, GEMINI), { [OPUS.model]: code, [CODEX.model]: code, [GEMINI.model]: credits === true ? "cost-unverified" : code });
    });
}

test("a model that used up its own limit is held, and the other models are not", (t) => {
  const { quota, collect } = setUp(t);
  collect("claude", claude({ five_hour: 80, seven_day: 40 }, { seven_day: 0 }), false);
  assert.deepEqual(select(quota, FABLE, OPUS), { [FABLE.model]: "capacity-shortfall", [OPUS.model]: "included" });
});

test("an answer about credits that is 30 days old no longer counts", (t) => {
  const { quota, collect, setTime } = setUp(t);
  quota.enable({ provider: "claude", canSpendCredits: false });
  setTime(NOW + 30 * DAY - HOUR / 2);
  const late = (at: number): Outcome => ({ reading: { observedAt: at, pools: [{ ...pool("claude-subscription:default", { seven_day: 0 }), windows: [{ window: "seven_day", remaining: 0, resetAt: at + DAY }] }] } });
  collect("claude", late(NOW + 30 * DAY - HOUR / 2));
  assert.deepEqual(select(quota, OPUS), { [OPUS.model]: "capacity-shortfall" });
  setTime(NOW + 30 * DAY);
  assert.deepEqual(select(quota, OPUS), { [OPUS.model]: "cost-unverified" });
});

const costOf = (quota: Quota, id: string) => quota.evidence().costs[id];

test("what is known about credits counts only while the reader is on", (t) => {
  const { quota, collect, saveManual } = setUp(t);
  const [agy, main] = ["antigravity:default:gemini", "claude-subscription:default"];
  collect("antigravity", { ...readingOf(pool(agy, { weekly: 55 })), credits: false });
  collect("claude", claude({ seven_day: 0 }), false);
  saveManual([{ poolId: agy, windows: [{ window: "weekly", remaining: 0 }] }, { poolId: main, windows: [{ window: "seven_day", remaining: 0 }] }]);
  const costs = () => [costOf(quota, agy), costOf(quota, main)];
  assert.deepEqual(costs(), [{ kind: "included" }, { kind: "included" }]);
  quota.disable("antigravity");
  quota.disable("claude");
  assert.deepEqual(costs(), [null, null]);
  const creditsThere = () => quota.settings().readers.map(({ credits }) => credits?.canSpend ?? null);
  assert.deepEqual(creditsThere(), [null, false, null], "only the person's answer stays");
  quota.enable({ provider: "antigravity" });
  quota.enable({ provider: "claude" });
  assert.deepEqual(costs(), [null, { kind: "included" }], "Antigravity's settings are read again first");
});

test("a reader that turned itself off proves nothing about credits either", (t) => {
  const { quota, collect } = setUp(t);
  collect("claude", claude({ seven_day: 0 }), false);
  collect("codex", readingOf(pool("codex-chatgpt:default:codex", { "300 min": 0 }, false)));
  for (const provider of ["claude", "codex"] as const) collect(provider, { problem: "unproven", stop: true });
  assert.deepEqual(quota.settings().readers.map(({ state }) => state), ["stopped", "stopped", "off"]);
  assert.deepEqual(quota.evidence().costs, { "claude-subscription:default": null, "codex-chatgpt:default:codex": null });
});

test("a clock that was set back leaves a reading without a proof, and a newer manual one counts", async (t) => {
  const { core, quota, collect, setTime, saveManual } = setUp(t);
  collect("claude", claude({ seven_day: 0 }), false);
  collect("codex", readingOf(pool("codex-chatgpt:default:codex", { "300 min": 50 })));
  collect("antigravity", { ...readingOf(pool("antigravity:default:gemini", { weekly: 55 })), credits: false });
  const earlier = NOW - 2 * HOUR;
  setTime(earlier);
  assert.deepEqual(quota.evidence().observations, []);
  assert.deepEqual(select(quota, OPUS, CODEX, GEMINI), { [OPUS.model]: "cost-unverified", [CODEX.model]: "cost-unverified", [GEMINI.model]: "cost-unverified" });
  saveManual(manualClaude(["seven_day", 35]), earlier);
  await core.refresh();
  assert.deepEqual(select(quota, OPUS), { [OPUS.model]: "included" });
  assert.deepEqual(shown(core).find(([id]) => id === "claude-subscription:default"), ["claude-subscription:default", "seven_day 35"]);
});

/** What a reset becomes when a provider gives milliseconds and they are taken for seconds. */
const YEAR_58939 = (NOW + DAY) * 1000;
test("a stored reading that nobody can use does not stop the others", async (t) => {
  const { core, quota, collect, saveManual } = setUp(t);
  saveManual([{ poolId: "antigravity:default:gemini", windows: [{ window: "weekly", remaining: 70, resetsAt: YEAR_58939 }] }]);
  await core.refresh();
  const left = () => quotaOf(core).pools.find(({ id }) => id === "claude-subscription:default")?.windows[0]?.remaining;
  const reading = (resetAt: number) => JSON.stringify({ observedAt: NOW, pools: [{ ...pool("codex-chatgpt:default:codex", {}), windows: [{ window: "300 min", remaining: 50, resetAt }] }] });
  collect("codex", readingOf(pool("codex-chatgpt:default:codex", { "300 min": 50 })));
  for (const [index, [column, value]] of ([
    ["reading", reading(YEAR_58939)], ["reading", reading(9_000_000_000_000_000)], ["reading", "{"], ["tried_at", 9_000_000_000_000_000], ["state", "other"], ["problem", "other"],
  ] as const).entries()) {
    core.database.write("quota", (sql) => { sql.prepare(`UPDATE quota_readers SET ${column} = ? WHERE provider = 'codex'`).run(value); });
    collect("claude", claude({ seven_day: 80 - index }));
    assert.equal(left(), 80 - index, `${column} ${String(value)}`);
    assert.equal(quota.settings().readers.length, 3);
  }
});

test("a route is for the subscription that the reader has, or that has readings", (t) => {
  const { quota, collect, saveManual } = setUp(t);
  const routed = () => quota.route(OPUS, quota.evidence());
  saveManual([{ poolId: "claude-subscription:home", windows: [{ window: "seven_day", remaining: 70 }] }]);
  quota.enable({ provider: "claude", scope: "work" });
  assert.deepEqual([routed().poolIds, routed().cost], [["claude-subscription:work"], null]);
  quota.disable("claude");
  assert.deepEqual([routed().poolIds, routed().cost], [["claude-subscription:home"], { kind: "included" }]);
  saveManual([{ poolId: "claude-subscription:work", windows: [{ window: "seven_day", remaining: 70 }] }], NOW, "work");
  assert.deepEqual(routed().poolIds, ["claude-subscription:work"], "it has readings, also when the reader is off");
  collect("claude", readingOf(pool("claude-subscription:default", { seven_day: 40 })));
  collect("claude", { problem: "spent", stop: true });
  assert.deepEqual(routed().poolIds, ["claude-subscription:default"], "its last reading is still there");
});

test("a reading that is an hour old proves nothing", (t) => {
  const { quota, collect, setTime } = setUp(t);
  collect("claude", claude({ seven_day: 40 }), false);
  setTime(NOW + HOUR);
  assert.deepEqual(select(quota, OPUS), { [OPUS.model]: "cost-unverified" });
});

test("a route gets every pool that applies to it", (t) => {
  const { quota, collect } = setUp(t);
  const poolsOf = (route: Route) => quota.route(route, quota.evidence()).poolIds;
  assert.deepEqual(poolsOf(FABLE), [], "before anything is known about a subscription");
  collect("claude", claude({ seven_day: 40 }, { seven_day: 12 }));
  collect("codex", readingOf(pool("codex-chatgpt:default:codex", { "300 min": 90 }), pool("codex-chatgpt:default:other", { "300 min": 0 })));
  collect("antigravity", readingOf(pool("antigravity:default:gemini", { weekly: 55 }), pool("antigravity:default:claude_gpt", { weekly: 0 })));
  assert.deepEqual(poolsOf(FABLE), ["claude-subscription:default", "claude-subscription:default:fable"]);
  assert.deepEqual(poolsOf(OPUS), ["claude-subscription:default"]);
  assert.deepEqual(poolsOf({ provider: "claude", model: "claude-fabled-1" }), ["claude-subscription:default"], "only a whole word names the model");
  assert.deepEqual(poolsOf(CODEX), ["codex-chatgpt:default:codex"]);
  assert.deepEqual(poolsOf(GEMINI), ["antigravity:default:gemini"]);
  assert.deepEqual(poolsOf(SONNET_THERE), ["antigravity:default:claude_gpt"]);
  assert.deepEqual(poolsOf({ provider: "antigravity", model: "other" }), []);
});

const manualClaude = (...windows: [string, number][]) => [{ targetProvider: "claude", windows: windows.map(([window, remaining]) => ({ window, remaining, resetsAt: NOW + DAY })) }];
const quotaOf = (core: DataCore) => {
  const section = core.sections.get("quota");
  assert.ok(section?.name === "quota");
  return section.data;
};
const shown = (core: DataCore) => quotaOf(core).pools.map(({ id, windows }) => [id, ...windows.map(({ window, remaining }) => `${String(window)} ${String(remaining)}`)]);
const printed = (quota: Quota) => {
  const { pools, observations } = quota.evidence();
  return pools.map(({ id, windows }) => [id, ...windows.map((window) => `${window} ${observations.filter((one) => one.poolId === id && one.window === window).map(({ remaining }) => remaining).join("+")}`)]);
};

test("a manual reading beside a collected one gives one pool, and the newer one wins in each window", async (t) => {
  const { core, quota, collect, saveManual, setTime } = setUp(t);
  saveManual(manualClaude(["five_hour", 99], ["seven_day", 98]), NOW - HOUR / 2);
  await core.refresh();
  assert.deepEqual(shown(core), [["claude-subscription:default", "five_hour 99", "seven_day 98"]]);
  // The subscription has no session limit any more, so the older reading of one is gone as well.
  collect("claude", claude({ seven_day: 40 }));
  const collected = [["claude-subscription:default", "seven_day 40"]];
  assert.deepEqual(printed(quota), collected);
  assert.deepEqual(shown(core), collected, "at once, without another scan");
  setTime(NOW + 60_000);
  saveManual(manualClaude(["seven_day", 35]));
  await core.refresh();
  const corrected = [["claude-subscription:default", "seven_day 35"]];
  assert.deepEqual(printed(quota), corrected);
  assert.deepEqual(shown(core), corrected);
  quota.disable("claude");
  assert.deepEqual(shown(core), corrected, "the manual reading stays when the reader is off");
});

test("a route uses the manual readings of a provider that nobody turned on", (t) => {
  const { quota, saveManual } = setUp(t);
  saveManual(manualClaude(["five_hour", 60], ["seven_day", 40]));
  assert.deepEqual(select(quota, OPUS), { [OPUS.model]: "included" });
});

test("a pool that no reader collects keeps its manual reading", async (t) => {
  const { core, quota, collect, saveManual } = setUp(t);
  saveManual([{ poolId: "claude-subscription:work", windows: [{ window: "seven_day", remaining: 70 }] }]);
  collect("claude", claude({ seven_day: 40 }));
  await core.refresh();
  const both = [["claude-subscription:default", "seven_day 40"], ["claude-subscription:work", "seven_day 70"]];
  assert.deepEqual(shown(core), both);
  assert.deepEqual(printed(quota), both);
});

test("the section names each reader's state, and old, ended and missing readings are not zero", async (t) => {
  const { core, collect, setTime } = setUp(t);
  await core.refresh();
  assert.deepEqual([quotaOf(core).coverage, quotaOf(core).pools], ["unavailable", []]);
  collect("codex", readingOf(pool("codex-chatgpt:default:codex", { "300 min": 0, "10080 min": 64 })));
  const [codex, claudeReader] = quotaOf(core).readers ?? [];
  assert.deepEqual(codex, { provider: "codex", state: "on", problem: null, needs: null, triedAt: isoAt(NOW), readAt: isoAt(NOW) });
  assert.equal(claudeReader?.state, "off");
  assert.equal(quotaOf(core).coverage, "available");
  const row = () => quotaOf(core).pools[0]?.windows.map(({ remaining, stale }) => [remaining, stale]);
  assert.deepEqual(row(), [[0, false], [64, false]]);
  setTime(NOW + HOUR);
  await core.refresh();
  assert.deepEqual(row(), [[0, true], [64, true]]);
  setTime(NOW + DAY);
  await core.refresh();
  assert.deepEqual(row(), [[null, true], [null, true]]);
  assert.equal(quotaOf(core).coverage, "unavailable");
});

const windowRow = (window: string, remaining: number | null, more: Partial<QuotaPool["windows"][number]> = {}) => ({
  window, remaining, reserved: null, available: remaining, unit: "%", observedAt: isoAt(NOW), resetAt: isoAt(NOW + HOUR), stale: false, ...more,
});
test("a pool's state names the window that binds", () => {
  const stateOf = (...windows: QuotaPool["windows"]) => {
    const { state, window } = poolState({ windows });
    return [state, window?.window ?? null];
  };
  assert.deepEqual(stateOf(windowRow("session", 80), windowRow("week", 0)), ["empty", "week"], "a session with quota cannot run in an empty week");
  assert.deepEqual(stateOf(windowRow("session", 30), windowRow("week", 60)), ["available", "session"]);
  assert.deepEqual(stateOf(windowRow("session", 80), windowRow("week", 60, { stale: true })), ["stale", "week"]);
  assert.deepEqual(stateOf(windowRow("session", 80), windowRow("week", null)), ["missing", "week"]);
  assert.deepEqual(stateOf(windowRow("session", null, { stale: true }), windowRow("week", 0)), ["empty", "week"]);
  assert.deepEqual(stateOf(windowRow("session", 0), windowRow("week", 0, { resetAt: isoAt(NOW + DAY) })), ["empty", "week"], "the one that lasts longer");
  assert.deepEqual(stateOf(windowRow("session", 20, { available: 0 })), ["empty", "session"], "everything left is held back");
  assert.deepEqual(stateOf(), ["missing", null]);
});

test("what running tasks hold back is taken from a collected reading too", (t) => {
  const { core, collect } = setUp(t);
  collect("claude", claude({ seven_day: 40 }));
  const stored = { id: "claude-subscription:default", provider: "claude" as const, name: null, subscription: null, windows: [windowRow("seven_day", null, { reserved: 15, observedAt: null })] };
  const { pools } = addReadings({ coverage: "unavailable", pools: [stored] }, new ReaderStore(core.database).list(), NOW);
  assert.deepEqual(pools[0]?.windows.map(({ remaining, reserved, available }) => [remaining, reserved, available]), [[40, 15, 25]]);
});
