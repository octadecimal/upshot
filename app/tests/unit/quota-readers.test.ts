import assert from "node:assert/strict";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { type Outcome, READERS } from "../../server/quota/readers.ts";
import type { ReaderProvider } from "../../shared/quota.ts";
import { type FakeProviders, fakeProviders, isRunning, until } from "./provider-fixture.ts";

const NOW = Date.parse("2026-12-19T22:15:30Z");
const SOON = NOW / 1000 + 3600;
const LATER = NOW / 1000 + 5 * 86_400;

function read(provider: ReaderProvider, fakes: FakeProviders, more: Partial<Parameters<typeof READERS.codex>[0]> = {}): Promise<Outcome> {
  const folder = openPrivateFolder(fakes.home, { create: true }).emptyFolder();
  return READERS[provider]({
    home: fakes.home, folder, scope: "home", env: { ...process.env, PATH: fakes.env.PATH }, now: () => NOW, signal: new AbortController().signal, ...more,
  });
}
const windowsOf = (outcome: Outcome) => "reading" in outcome
  ? outcome.reading.pools.map(({ id, windows }) => [id, ...windows.map(({ window, remaining }) => `${window} ${String(remaining)}`)])
  : outcome;

const HOOKS_OFF = { UPSHOT_CLAUDE_ACTIVITY_HOOK: "0", UPSHOT_CODEX_ACTIVITY_HOOK: "0", UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: "0" };

// ---- Claude ----

const USAGE = { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0, output_tokens_details: { thinking_tokens: 0 }, server_tool_use: { web_search_requests: 0 } };
const TEXT = `You are currently using your subscription to power your Claude Code usage

Current session: 22% used · resets 6pm (America/Los_Angeles)
Current week (all models): 59% used · day 4 of 7 · resets Dec 22, 9am (America/Los_Angeles)
Current week (Fable): 88% used · resets Dec 22, 9am (America/Los_Angeles)

What's contributing to your usage?
Invented text`;
const ENVELOPE = { type: "result", subtype: "success", is_error: false, num_turns: 0, total_cost_usd: 0, usage: USAGE, modelUsage: {}, result: TEXT, local_command: "usage" };
const CLAUDE = { version: "2.1.353 (Claude Code)", reply: ENVELOPE };

test("Claude's limits are read, with one pool for a model that has its own", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", CLAUDE);
  const outcome = await read("claude", fakes);
  assert.deepEqual(windowsOf(outcome), [["claude-subscription:home", "five_hour 78", "seven_day 41"], ["claude-subscription:home:fable", "seven_day 12"]]);
  assert.ok("reading" in outcome);
  assert.deepEqual(outcome.reading.pools[1], {
    id: "claude-subscription:home:fable", name: "Claude · Fable", subscription: "Claude", canSpendCredits: null,
    windows: [{ window: "seven_day", remaining: 12, resetAt: Date.parse("2026-12-22T17:00:00Z") }],
  });
  assert.equal(outcome.reading.observedAt, NOW);
});

test("a reply that counts nothing, in every field that Claude Code has, gives a reading", async () => {
  const fakes = fakeProviders();
  const usage = { ...USAGE, cache_creation: { ephemeral_1h_input_tokens: 0 }, service_tier: "standard", inference_geo: "", speed: "standard", iterations: [], fallback_credit: null };
  for (const change of [{ usage }, { usage, modelUsage: undefined }]) {
    fakes.set("claude", { ...CLAUDE, reply: { ...ENVELOPE, ...change } });
    assert.ok("reading" in await read("claude", fakes));
  }
});

test("a subscription without a session limit has no session window", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", { ...CLAUDE, reply: { ...ENVELOPE, result: TEXT.replace(/Current session.*\n/, "") } });
  assert.deepEqual(windowsOf(await read("claude", fakes)), [["claude-subscription:home", "seven_day 41"], ["claude-subscription:home:fable", "seven_day 12"]]);
});

test("Claude gets exactly these arguments and this environment, and no hook runs and no session is saved", async () => {
  const fakes = fakeProviders();
  fakes.set("claude", CLAUDE);
  const env = { ...process.env, PATH: fakes.env.PATH, ANTHROPIC_API_KEY: "test", CLAUDECODE: "1", CLAUDE_CONFIG_DIR: join(fakes.home, "claude config"), UPSHOT_CLAUDE_ACTIVITY_HOOK: "1", HTTPS_PROXY: "http://127.0.0.1:9" };
  await read("claude", fakes, { env });
  const [start, ...others] = fakes.starts("claude");
  assert.ok(start !== undefined && others.length === 0);
  assert.deepEqual(start.args, ["-p", "/usage", "--output-format", "json", "--safe-mode", "--no-session-persistence", "--settings", '{"disableAllHooks":true}']);
  assert.equal(start.cwd, join(realpathSync.native(fakes.home), ".upshot-dashboard", "app", "empty"));
  const given = { ...HOOKS_OFF, PATH: fakes.env.PATH, HTTPS_PROXY: env.HTTPS_PROXY, CLAUDE_CONFIG_DIR: env.CLAUDE_CONFIG_DIR, [process.platform === "win32" ? "USERPROFILE" : "HOME"]: fakes.home };
  for (const [name, value] of Object.entries(given)) assert.equal(start.env[name], value, name);
  const allowed = new Set([...Object.keys(given), ...SYSTEM].map((name) => name.toUpperCase()));
  assert.deepEqual(Object.keys(start.env).filter((name) => !allowed.has(name.toUpperCase())), []);
  for (const trace of ["hook-ran", "session-saved"]) assert.equal(fakes.has(trace), false, trace);
});
/** What a program of any kind needs to run, some of which Windows adds by itself. */
const SYSTEM = [
  "SystemRoot", "SystemDrive", "windir", "ComSpec", "PATHEXT", "TEMP", "TMP", "TMPDIR", "APPDATA", "LOCALAPPDATA", "ProgramData", "ProgramFiles", "ProgramFiles(x86)",
  "HOMEDRIVE", "HOMEPATH", "LOGONSERVER", "USERDOMAIN", "USERNAME", "USER", "LOGNAME", "LANG", "LC_ALL", "TZ",
  "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
  "HTTP_PROXY", "ALL_PROXY", "NO_PROXY", "SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS", "CODEX_HOME",
];

for (const [what, change, problem] of [
  ["a cost", { total_cost_usd: 0.01 }, "spent"],
  ["a turn", { num_turns: 1 }, "spent"],
  ["a token", { usage: { ...USAGE, output_tokens: 3 } }, "spent"],
  ["a token in a detail", { usage: { ...USAGE, cache_creation: { ephemeral_1h_input_tokens: 1 } } }, "spent"],
  ["a model that was used", { modelUsage: { opus: { costUSD: 0 } } }, "spent"],
  ["a cost beside an error", { total_cost_usd: 0.01, is_error: true }, "spent"],
  ["no word about its cost", { total_cost_usd: null }, "unproven"],
  ["no word about its tokens", { usage: {} }, "unproven"],
  ["turns that are not a number", { num_turns: "0" }, "unproven"],
  ["a token in a list", { usage: { ...USAGE, iterations: [{ input_tokens: 500, output_tokens: 200 }] } }, "spent"],
  ["a token whose name is not known", { usage: { ...USAGE, server_tool_use: { web_search_requests: 1 } } }, "spent"],
  ["tokens that are a text", { usage: { ...USAGE, cache_read_input_tokens: "500" } }, "unproven"],
  ["a list that says nothing known", { usage: { ...USAGE, iterations: ["other"] } }, "unproven"],
  ["a list of models", { modelUsage: [{ inputTokens: 500 }] }, "spent"],
  ["models that are a text", { modelUsage: "opus" }, "unproven"],
] as const) {
  test(`Claude's reader turns itself off after a reply with ${what}`, async () => {
    const fakes = fakeProviders();
    fakes.set("claude", { ...CLAUDE, reply: { ...ENVELOPE, ...change } });
    assert.deepEqual(await read("claude", fakes), { problem, stop: true });
  });
}

for (const [what, behavior, outcome] of [
  ["another text", { reply: { ...ENVELOPE, result: "Hello" } }, { problem: "unknown-reply" }],
  ["a result that is not a text", { reply: { ...ENVELOPE, result: null } }, { problem: "unknown-reply" }],
  ["an error", { reply: { ...ENVELOPE, is_error: true, result: "Something else" }, code: 1 }, { problem: "failed" }],
  ["that nobody is signed in", { reply: { ...ENVELOPE, is_error: true, result: "Not logged in · Please run /login" }, code: 1 }, { problem: "signed-out" }],
  ["no JSON", { reply: "error: something" }, { problem: "failed", unproven: true }],
  ["JSON that is not an object", { reply: [] }, { problem: "failed", unproven: true }],
  ["nothing", { reply: "", code: 1 }, { problem: "failed", unproven: true }],
] as const) {
  test(`Claude gives no reading when it answers ${what}`, async () => {
    const fakes = fakeProviders();
    fakes.set("claude", { ...CLAUDE, ...behavior });
    assert.deepEqual(await read("claude", fakes), outcome);
  });
}

for (const [provider, needs, versions] of [
  ["claude", "2.1.169", ["2.1.168 (Claude Code)", "2.1.99", "1.9.999"]],
  ["antigravity", "1.5.22", ["1.5.21", "agy 1.5.9"]],
] as const) {
  test(`${provider} is not asked when its version lacks what the reader needs`, async () => {
    const fakes = fakeProviders();
    for (const version of versions) {
      fakes.set(provider, { version, reply: "" });
      assert.deepEqual(await read(provider, fakes), { problem: "old-version", needs, stop: true }, version);
    }
    fakes.set(provider, { version: "unknown", reply: "" });
    assert.deepEqual(await read(provider, fakes), { problem: "unknown-version" });
    assert.deepEqual(fakes.starts(provider), []);
  });
}

// ---- Codex ----

const bucket = (limitId: string, used: number, more = {}) => ({ limitId, limitName: null, primary: { usedPercent: used, windowDurationMins: 300, resetsAt: SOON }, secondary: { usedPercent: 36, windowDurationMins: 10_080, resetsAt: LATER }, ...more });
const CODEX = {
  initialize: { result: { userAgent: "fake" } },
  "account/read": { result: { account: { type: "chatgpt", email: "someone@example.com", planType: "pro" }, requiresOpenaiAuth: true } },
  "account/rateLimits/read": { result: { rateLimits: bucket("codex", 10), rateLimitsByLimitId: { codex: bucket("codex", 10, { credits: { hasCredits: true, unlimited: false, balance: "41.50" } }), codex_other: bucket("codex_other", 100, { secondary: null }) } } },
};
const codexWith = (method: keyof typeof CODEX, answer: object) => ({ reply: { ...CODEX, [method]: answer } });

test("Codex is asked for its account and its limits, in order, and nothing else", async () => {
  const fakes = fakeProviders();
  fakes.set("codex", { reply: CODEX });
  const outcome = await read("codex", fakes);
  assert.deepEqual(windowsOf(outcome), [["codex-chatgpt:home:codex", "300 min 90", "10080 min 64"], ["codex-chatgpt:home:codex_other", "300 min 0"]]);
  assert.deepEqual(fakes.received(), [
    { id: 1, method: "initialize", params: { clientInfo: { name: "upshot_dashboard", version: "1" } } },
    { method: "initialized", params: {} },
    { id: 2, method: "account/read", params: { refreshToken: false } },
    { id: 3, method: "account/rateLimits/read" },
  ]);
  const [start] = fakes.starts("codex");
  assert.deepEqual(start?.args, ["app-server"]);
  for (const [name, value] of Object.entries(HOOKS_OFF)) assert.equal(start.env[name], value);
});

test("of Codex's credits only whether they can be spent is kept", async () => {
  const fakes = fakeProviders();
  for (const [credits, expected] of [
    [{ hasCredits: true, unlimited: false, balance: "41.50" }, true], [{ hasCredits: false, unlimited: true, balance: null }, true],
    [{ hasCredits: false, unlimited: false, balance: "0" }, false], [null, null], [{ hasCredits: "no" }, null],
  ] as const) {
    fakes.set("codex", codexWith("account/rateLimits/read", { result: { rateLimits: bucket("codex", 10, { credits }) } }));
    const outcome = await read("codex", fakes);
    assert.ok("reading" in outcome);
    assert.deepEqual(outcome.reading.pools.map((pool) => pool.canSpendCredits), [expected]);
    assert.doesNotMatch(JSON.stringify(outcome), /41\.50|balance|someone/);
  }
});

const limitsWith = (change: object) => codexWith("account/rateLimits/read", { result: { rateLimits: bucket("codex", 10, change) } });
for (const [what, behavior, outcome] of [
  ["nobody is signed in", codexWith("account/read", { result: { account: null, requiresOpenaiAuth: true } }), { problem: "signed-out" }],
  ["the account is an API key", codexWith("account/read", { result: { account: { type: "apiKey" }, requiresOpenaiAuth: true } }), { problem: "no-subscription" }],
  ["a question is refused", codexWith("account/rateLimits/read", { error: { code: -1, message: "someone@example.com" } }), { problem: "failed" }],
  ["the account has another form", codexWith("account/read", { result: {} }), { problem: "unknown-reply" }],
  ["there are no limits", codexWith("account/rateLimits/read", { result: {} }), { problem: "unknown-reply" }],
  ["no limit has a window", limitsWith({ primary: null, secondary: null }), { problem: "unknown-reply" }],
  ["a percentage is a text", limitsWith({ primary: { usedPercent: "10", windowDurationMins: 300, resetsAt: SOON } }), { problem: "unknown-reply" }],
  ["a percentage is over 100", limitsWith({ primary: { usedPercent: 101, windowDurationMins: 300, resetsAt: SOON } }), { problem: "unknown-reply" }],
  ["a window has no length", limitsWith({ primary: { usedPercent: 10, resetsAt: SOON } }), { problem: "unknown-reply" }],
  ["a reset has passed", limitsWith({ primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: NOW / 1000 - 60 } }), { problem: "unknown-reply" }],
  ["a reset is further away than its window is long", limitsWith({ primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: NOW / 1000 + 5 * 3600 + 301 } }), { problem: "unknown-reply" }],
  ["a reset is in milliseconds", limitsWith({ secondary: { usedPercent: 10, windowDurationMins: 10_080, resetsAt: LATER * 1000 } }), { problem: "unknown-reply" }],
  ["a window is longer than any can be", limitsWith({ primary: { usedPercent: 10, windowDurationMins: 9_000_000_000_000, resetsAt: 9_000_000_000_000 } }), { problem: "unknown-reply" }],
  ["a limit has an unsafe name", limitsWith({ limitId: "<b>" }), { problem: "unknown-reply" }],
] as const) {
  test(`Codex gives no reading when ${what}`, async () => {
    const fakes = fakeProviders();
    fakes.set("codex", behavior);
    assert.deepEqual(await read("codex", fakes), outcome);
    if (what === "nobody is signed in") assert.equal(fakes.received().length, 3, "the limits are not asked for");
  });
}

test("Codex's answer counts also when it does not end by itself", async () => {
  const fakes = fakeProviders();
  fakes.set("codex", { reply: CODEX, stays: true });
  assert.ok("reading" in await read("codex", fakes));
});

// ---- Antigravity ----

const agyBucket = (window: string, remaining_fraction: unknown, reset_time: unknown = "2026-12-23T19:20:55Z") => ({
  id: `gemini-${window}`, name: "Limit Remaining", description: "Models share this limit.", window, remaining_fraction, reset_time,
});
const disabled = { id: "3p-5h", name: "Five Hour Limit Remaining", description: "The weekly limit is used up.", window: "5h", remaining_fraction: 1, disabled: true };
const group = (buckets: unknown[], name = "Gemini Models") => ({ name, description: "Models within this group", buckets });
const usageReply = (groups: unknown[], status = "SUCCESS", name = "usage") => ({
  conversation_id: "",
  status,
  response: "Gemini Models\tWeekly Limit Remaining\t22%\t2026-12-23T19:20:55Z",
  duration_seconds: 0,
  num_turns: 0,
  usage: { input_tokens: 0, output_tokens: 0, thinking_tokens: 0, cache_read_tokens: 0, total_tokens: 0 },
  command: { name, data: { description: "Within each group, models share limits.", groups } },
});
const weekly = agyBucket("weekly", 0.21607163548469543);
const gemini = group([weekly, agyBucket("5h", 0.9823728799819946, "2026-12-20T02:46:50Z")]);
const claudeWeekly = { ...agyBucket("weekly", 0, "2026-12-23T19:25:12Z"), id: "3p-weekly" };
const GROUPS = usageReply([
  gemini,
  group([claudeWeekly, disabled], "Claude and GPT models"),
]);
const withBuckets = (...buckets: unknown[]) => usageReply([group(buckets)]);
const settings = (fakes: FakeProviders, text: string) => {
  const file = join(fakes.home, ".gemini", "antigravity-cli", "settings.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

test("Antigravity reads the limits from agy usage and omits disabled buckets", async () => {
  const fakes = fakeProviders();
  fakes.set("antigravity", { version: "agy version 1.6.1", reply: GROUPS });
  const outcome = await read("antigravity", fakes);
  assert.ok("reading" in outcome, JSON.stringify(outcome));
  assert.deepEqual(outcome.reading.pools.map(({ id, windows }) => ({ id, windows })), [
    { id: "antigravity:home:gemini", windows: [
      { window: "weekly", remaining: 21.607163548469543, resetAt: Date.parse("2026-12-23T19:20:55Z") },
      { window: "five_hour", remaining: 98.23728799819946, resetAt: Date.parse("2026-12-20T02:46:50Z") },
    ] },
    { id: "antigravity:home:claude_gpt", windows: [
      { window: "weekly", remaining: 0, resetAt: Date.parse("2026-12-23T19:25:12Z") },
    ] },
  ]);
  assert.deepEqual(fakes.starts("antigravity").map(({ args }) => args), [["usage", "--json"]]);
});

test("Antigravity ignores a passed reset on a disabled bucket", async () => {
  const fakes = fakeProviders();
  const reply = usageReply([
    gemini,
    group([claudeWeekly, { ...disabled, reset_time: "2026-12-19T22:15:29Z" }], "Claude and GPT models"),
  ]);
  fakes.set("antigravity", { version: "1.6.1", reply });
  assert.deepEqual(windowsOf(await read("antigravity", fakes)), [
    ["antigravity:home:gemini", "weekly 21.607163548469543", "five_hour 98.23728799819946"],
    ["antigravity:home:claude_gpt", "weekly 0"],
  ]);
});

for (const [what, reply] of [
  ["rows", [{ group: "Gemini", remaining: "40%" }]],
  ["a text", "Gemini models: 40% left"],
  ["the old guessed format", { groups: { gemini: { weekly: { remainingPercent: 10, resetsAt: LATER } } } }],
  ["an unsuccessful status", usageReply([group([weekly])], "ERROR")],
  ["another command", usageReply([group([weekly])], "SUCCESS", "other")],
  ["no group", usageReply([])],
  ["a group that is not known", usageReply([group([weekly], "Other")])],
  ["the same group twice", usageReply([group([weekly]), group([weekly])])],
  ["a group without a limit", withBuckets()],
  ["a group with only disabled limits", withBuckets(disabled)],
  ["another limit", withBuckets(weekly, agyBucket("monthly", 0.1))],
  ["the same window twice", withBuckets(weekly, { ...weekly, disabled: true })],
  ["a count", withBuckets({ ...weekly, remaining_fraction: undefined, remaining: 12 })],
  ["a field that is not known", withBuckets({ ...weekly, isPaused: true })],
  ["a fraction that is text", withBuckets(agyBucket("weekly", "0.1"))],
  ["a negative fraction", withBuckets(agyBucket("weekly", -0.1))],
  ["a fraction above one", withBuckets(agyBucket("weekly", 1.1))],
  ["a missing reset", withBuckets({ ...weekly, reset_time: undefined })],
  ["a reset that has passed", withBuckets(agyBucket("weekly", 0.1, "2026-12-19T22:15:29Z"))],
  ["a reset in milliseconds", withBuckets(agyBucket("weekly", 0.1, LATER * 1000))],
  ["a reset that no date has", withBuckets(agyBucket("weekly", 0.1, "2026-12-32T19:20:55Z"))],
  ["a session that ends after days", withBuckets(agyBucket("5h", 0.1))],
  ["a week that ends after eight days", withBuckets(agyBucket("weekly", 0.1, "2026-12-27T22:15:30Z"))],
] as const) {
  test(`Antigravity gives no reading when it answers with ${what}`, async () => {
    const fakes = fakeProviders();
    fakes.set("antigravity", { version: "1.6.1", reply });
    assert.deepEqual(await read("antigravity", fakes), { problem: "unknown-reply", credits: null });
  });
}

test("Antigravity's settings say whether credits can be spent, and only that key is kept", async () => {
  const fakes = fakeProviders();
  fakes.set("antigravity", { version: "1.6.1", reply: GROUPS });
  const creditsOf = async () => (await read("antigravity", fakes)).credits;
  assert.equal(await creditsOf(), null, "without the file");
  for (const [text, expected] of [["{}", false], ['{"useG1Credits":false,"token":"secret"}', false], ['{"useG1Credits":true}', true], ['{"useG1Credits":"no"}', null], ["[]", null], ["{", null]] as const) {
    settings(fakes, text);
    assert.equal(await creditsOf(), expected, text);
  }
  assert.doesNotMatch(readFileSync(join(fakes.home, "fake-agy.log"), "utf8"), /secret/);
  fakes.set("antigravity", { version: "1.6.1", reply: "", code: 1 });
  settings(fakes, "{}");
  assert.deepEqual(await read("antigravity", fakes), { problem: "failed", credits: false }, "also when the limits cannot be read");
});

// ---- All of them ----

for (const provider of ["codex", "claude", "antigravity"] as const) {
  test(`${provider} gives no reading when it is not installed`, async () => {
    const outcome = await read(provider, fakeProviders());
    assert.ok("problem" in outcome);
    assert.equal(outcome.problem, "not-installed");
  });

  test(`${provider} and what it started end when the reader's time is over`, async () => {
    const fakes = fakeProviders();
    fakes.set(provider, { reply: "", hang: true });
    const cut = new AbortController();
    const outcome = read(provider, fakes, { signal: cut.signal });
    const pids = await fakes.hanging();
    cut.abort();
    const ended = await outcome;
    assert.ok("problem" in ended);
    assert.deepEqual([ended.problem, ended.unproven === true], ["too-slow", provider === "claude"]);
    await until(() => !pids.some(isRunning), "both processes are gone");
  });
}
