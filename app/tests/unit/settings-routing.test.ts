import assert from "node:assert/strict";
import { chmodSync, linkSync, mkdirSync, statSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { readRoutingPreferences } from "../../server/routing/index.ts";
import { merged } from "../../server/settings/routing.ts";
import { routingAnswerSchema, type RoutingValues } from "../../shared/settings.ts";
import { openSettingsHome, refused, type SettingsHome } from "./settings-fixture.ts";

const PATH = "/api/settings/routing";
const EMPTY: RoutingValues = { strategy: null, pin: null, allow: null, prefer: null, allowMetered: null, maxCost: null, override: null };
const NO_RULES = { strategy: null, pin: null, allow: null, prefer: null };
const fileOf = (place: SettingsHome) => place.file(".upshot-routing", "preferences.json");
const get = (place: SettingsHome) => place.get(PATH, routingAnswerSchema);
const put = (place: SettingsHome, values: RoutingValues, revision: string | null) => place.change("PUT", PATH, { values, revision }, routingAnswerSchema);

test("what the person chooses is in the file that routing reads, and nothing else is", async () => {
  const place = await openSettingsHome();
  assert.deepEqual(await get(place), { values: EMPTY, exists: false, revision: null, problem: null });
  const values: RoutingValues = {
    strategy: "quality", pin: { modelProvider: "anthropic" }, allow: [{ host: "codex" }, { host: "claude-code" }], prefer: [{ modelProvider: "openai" }],
    allowMetered: false, maxCost: { amount: 5, currency: "USD" },
    override: { ...NO_RULES, strategy: "conserve", expiresAt: "2099-01-02T03:04:00Z" },
  };
  const saved = await put(place, values, null);
  assert.deepEqual(saved.values, values);
  assert.deepEqual(readRoutingPreferences({ home: place.home }).personal, {
    strategy: "quality", pin: { modelProvider: "anthropic" }, allow: [{ host: "codex" }, { host: "claude-code" }], prefer: [{ modelProvider: "openai" }],
    limits: { allowMetered: false, maxCost: { amount: 5, currency: "USD" } }, override: { strategy: "conserve", expiresAt: Date.parse("2099-01-02T03:04:00Z") },
  });
  // Nothing about costs leaves no empty `limits`.
  await put(place, { ...EMPTY, strategy: "balanced" }, saved.revision);
  assert.deepEqual(JSON.parse(fileOf(place).read()), { version: 1, strategy: "balanced" });
});

test("keys that the page does not know stay in the file, also inside the limits and the override", () => {
  const expiresAt = "2099-01-01T00:00:00Z";
  const raw = { version: 1, fallback: "keep", strategy: "quality", limits: { allowMetered: true, perDay: 3 }, override: { strategy: "utilize", note: "mine", expiresAt } };
  assert.deepEqual(merged(raw, { ...EMPTY, strategy: "manual", override: { ...NO_RULES, strategy: "conserve", expiresAt } }), {
    version: 1, fallback: "keep", strategy: "manual", limits: { perDay: 3 }, override: { strategy: "conserve", note: "mine", expiresAt },
  });
});

test("saving an ordinary setting preserves stored routing policy fields", async () => {
  const place = await openSettingsHome();
  const file = fileOf(place);
  const policy = {
    rules: [{ role: "worker.routine", prefer: [{ modelProvider: "openai" }], reason: "Default build order" }],
    quotaFloors: [{ poolId: "weekly", minRemainingPercent: 10, roles: ["reviewer"] }],
    quotaPace: true,
    creditDeadlines: [{ poolId: "weekly", expiresAt: "2099-01-01T00:00:00Z" }],
  };
  file.write({ version: 1, ...policy });
  const { revision, problem } = await get(place);
  assert.equal(problem, null);
  assert.equal((await put(place, { ...EMPTY, strategy: "balanced" }, revision)).problem, null);
  assert.deepEqual(JSON.parse(file.read()), { version: 1, ...policy, strategy: "balanced" });
});

test("a file with an unknown key is never saved over, and the page hears which key it is", async () => {
  const place = await openSettingsHome();
  const file = fileOf(place);
  file.write({ version: 1, strategy: "quality", fallback: "keep" });
  const before = file.read();
  const { values, revision, problem } = await get(place);
  assert.equal(values.strategy, "quality");
  assert.match(problem ?? "", /unknown field "fallback"/);
  for (const [method, url, body] of [["PUT", PATH, { values: { ...values, strategy: "conserve" }, revision }], ["POST", `${PATH}/check`, { values }]] as const) {
    const [status, error, message] = refused(await place.ask(method, url, body));
    assert.deepEqual([status, error], [400, "not-accepted"]);
    assert.match(message, /unknown field "fallback"/);
  }
  assert.equal(file.read(), before);
});

test("a check says what is wrong and writes nothing", async () => {
  const place = await openSettingsHome();
  const check = (values: unknown) => place.ask("POST", `${PATH}/check`, { values });
  assert.equal((await check({ ...EMPTY, pin: { modelProvider: "openai" } })).statusCode, 200);
  for (const [values, expected] of [
    [{ ...EMPTY, strategy: "fastest" }, /strategy must be one of/],
    [{ ...EMPTY, pin: { planet: "mars" } }, /unknown field "pin.planet"/],
    [{ ...EMPTY, allow: [] }, /allow must be a nonempty array/],
    [{ ...EMPTY, maxCost: { amount: "cheap", currency: "USD" } }, /nonnegative number/],
    [{ ...EMPTY, override: { ...NO_RULES, strategy: "quality", expiresAt: "tomorrow" } }, /expiresAt must be an ISO 8601/],
  ] as const) {
    const [status, error, message] = refused(await check(values));
    assert.deepEqual([status, error], [400, "not-accepted"]);
    assert.match(message, expected);
  }
  assert.equal(refused(await check({ ...EMPTY, planet: "mars" }))[1], "invalid-request");
  assert.equal(fileOf(place).exists(), false);
});

test("of two editors, the second one is refused until it read the newer state", async () => {
  const place = await openSettingsHome();
  const { revision } = await put(place, { ...EMPTY, strategy: "quality" }, null);
  fileOf(place).write({ version: 1, strategy: "conserve" });
  const mine = { ...EMPTY, strategy: "manual" };
  assert.deepEqual(refused(await place.ask("PUT", PATH, { values: mine, revision })).slice(0, 2), [409, "changed-elsewhere"]);
  assert.deepEqual(refused(await place.ask("POST", `${PATH}/clear`, { revision })).slice(0, 2), [409, "changed-elsewhere"]);
  const fresh = await get(place);
  assert.equal(fresh.values.strategy, "conserve");
  const saved = await put(place, mine, fresh.revision);
  const cleared = await place.change("POST", `${PATH}/clear`, { revision: saved.revision }, routingAnswerSchema);
  assert.deepEqual([cleared.exists, fileOf(place).exists()], [false, false]);
});

test("a file that is not JSON is shown as a problem, and a save replaces it", async () => {
  const place = await openSettingsHome();
  fileOf(place).write("{ not json");
  const { problem, revision } = await get(place);
  assert.match(problem ?? "", /not valid JSON/);
  assert.equal((await put(place, { ...EMPTY, strategy: "quality" }, revision)).problem, null);
});

test("a link in place of the file or its folder is refused", async () => {
  const place = await openSettingsHome();
  const other = place.file("elsewhere.json");
  other.write({ version: 1, strategy: "quality" });
  mkdirSync(join(place.home, ".upshot-routing"), { mode: 0o700 });
  linkSync(other.path, fileOf(place).path);
  const linked = await openSettingsHome({
    prepare: (home) => {
      mkdirSync(join(home, "elsewhere"));
      symlinkSync(join(home, "elsewhere"), join(home, ".upshot-routing"), "junction");
    },
  });
  for (const one of [place, linked]) {
    assert.match((await get(one)).problem ?? "", /link/);
    for (const [method, url, body] of [["PUT", PATH, { values: EMPTY, revision: null }], ["POST", `${PATH}/clear`, { revision: null }]] as const) {
      const [status, error, message] = refused(await one.ask(method, url, body));
      assert.deepEqual([status, error], [403, "unsafe-path"]);
      assert.doesNotMatch(message, /[\\/]/);
    }
  }
  assert.equal(linked.file("elsewhere", "preferences.json").exists(), false);
  assert.match(other.read(), /quality/);
});

// The administrator of a Unix system may write anywhere.
test("a file that the person may not write is refused as read-only, and stays", { skip: process.getuid?.() === 0 }, async () => {
  const place = await openSettingsHome();
  const { revision } = await put(place, { ...EMPTY, strategy: "quality" }, null);
  const file = fileOf(place);
  const before = file.read();
  // Windows refuses to replace a read-only file, and other systems a file in a read-only folder.
  const [locked, mode] = process.platform === "win32" ? [file.path, 0o600] : [join(place.home, ".upshot-routing"), 0o700];
  chmodSync(locked, mode & 0o500);
  try {
    const response = await place.ask("PUT", PATH, { values: { ...EMPTY, strategy: "conserve" }, revision });
    assert.deepEqual(refused(response).slice(0, 2), [409, "read-only"]);
  } finally {
    chmodSync(locked, mode);
  }
  assert.equal(file.read(), before);
});

test("only the person can read the file", { skip: process.platform === "win32" }, async () => {
  const place = await openSettingsHome({ prepare: (home) => { mkdirSync(join(home, ".upshot-routing"), { mode: 0o755 }); } });
  await put(place, { ...EMPTY, strategy: "quality" }, null);
  assert.deepEqual([join(place.home, ".upshot-routing"), fileOf(place).path].map((path) => statSync(path).mode & 0o777), [0o700, 0o600]);
});
