import assert from "node:assert/strict";
import { realpathSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { z } from "zod";

import { listCapacity } from "../../server/library/index.ts";
import { type DataCore, openDataCore, openDemoCore } from "../../server/data/index.ts";
import { Identity } from "../../server/identity/index.ts";
import { createServer, routesOf } from "../../server/listener/index.ts";
import { noLog } from "../../server/log/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { demoPlaces } from "../../server/settings/demo.ts";
import { fileScope } from "../../server/settings/readings.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { insightsSchema } from "../../shared/insights.ts";
import { deletedSchema, type ReadingChange, readingsSchema, routingAnswerSchema } from "../../shared/settings.ts";
import { snapshotOwnerSettings, sourceConsentPath } from "../../shared/snapshot-consent.ts";
import { build, newHome } from "./fixtures.ts";
import { openSettingsHome, recordTasks, refused, type SettingsHome, textFile } from "./settings-fixture.ts";
import { openStore } from "./store-fixture.ts";

const ABOUT = { build: "0123456789ab", version: "4.0.0" };
const insights = (place: SettingsHome) => place.get("/api/insights", insightsSchema);

/** A server over a data core that the test can look into, and a page that asks it. */
async function serve(t: TestContext, data: DataCore) {
  const [sessions, stop] = [new PcSessions(), new CleanStop()];
  stop.add("database", data.close);
  const server = createServer({ data, sessions, stop, folder: build });
  t.after(() => stop.run(server));
  const origin = await server.listen({ host: "127.0.0.1", port: 0 });
  const headers = { host: new URL(origin).host, origin, authorization: `Bearer ${sessions.trade(sessions.createTicket()) ?? ""}` };
  return async (method: "GET" | "PUT", url: string, payload?: object): Promise<unknown> => {
    const response = await server.inject({ method, url, headers, ...(payload === undefined ? {} : { payload }) });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  };
}

test("the results, the rules and the models are those of 3.x", async () => {
  const projects: string[] = [];
  const place = await openSettingsHome({
    prepare: (home) => {
      const store = openStore(home);
      for (const name of ["Atlas", "Lantern"]) projects.push(store.register(name).root);
      const [atlas = "", lantern = ""] = projects;
      recordTasks(home, "atlas-project", { "google:gemini-4-neon": [10, 10], "anthropic:claude-sonnet-4-6": [2, 10] });
      textFile(atlas, ".upshot-routing.json").write({ version: 1, strategy: "quality", limits: { allowMetered: false, maxCost: { amount: 5, currency: "EUR" } } });
      textFile(lantern, ".upshot-routing.json").write({ version: 1, planet: "mars" });
      textFile(home, ".upshot-routing", "preferences.json").write({
        version: 1, strategy: "conserve", limits: { maxCost: { amount: 9, currency: "USD" } }, override: { strategy: "utilize", expiresAt: "2026-01-02T03:04:05Z" },
      });
    },
  });
  const { learning, policy, profiles } = await insights(place);
  assert.deepEqual([learning.enabled, learning.total, learning.minSamples, learning.projects], [true, 20, 10, [{ id: "atlas-project", count: 20 }]]);
  const [group] = learning.groups;
  assert.deepEqual([group?.role, group?.reason, group?.preferred], ["worker", "higher-first-pass-acceptance", "google:gemini-4-neon"]);
  assert.deepEqual(group?.candidates.map(({ model, samples, accepted }) => `${model} ${String(accepted)}/${String(samples)}`).sort(), ["anthropic:claude-sonnet-4-6 2/10", "google:gemini-4-neon 10/10"]);
  assert.deepEqual([policy.personal.layer?.strategy, policy.personal.layer?.override?.expiresAt], ["conserve", "2026-01-02T03:04:05.000Z"]);
  const atlas = policy.projects.find(({ name }) => name === "Atlas");
  assert.deepEqual([atlas?.layer?.strategy, atlas?.limits.allowMetered, atlas?.hasTwoCurrencies], ["quality", false, true]);
  const lantern = policy.projects.find(({ name }) => name === "Lantern");
  assert.equal(lantern?.layer, null);
  assert.match(lantern.problem ?? "", /unknown field "planet"/);
  assert.ok(profiles.length > 5 && profiles.some(({ isDefault }) => isDefault));
  // The page needs no path.
  const text = JSON.stringify({ policy, learning });
  for (const path of [place.home, ...projects]) assert.ok(!text.includes(JSON.stringify(path).slice(1, -1)));
});

test("without any results the answer says that nobody turned them on", async () => {
  const { learning, policy } = await insights(await openSettingsHome());
  assert.deepEqual([learning.enabled, learning.chosen, learning.total, learning.groups, learning.problem], [false, false, 0, [], null]);
  assert.deepEqual(policy, { personal: { layer: null, problem: null }, projects: [] });
});

test("results are recorded, forgotten by project, and all deleted only after a confirmation", async () => {
  const place = await openSettingsHome();
  await place.change("PUT", "/api/settings/learning", { enabled: true }, insightsSchema.shape.learning);
  recordTasks(place.home, "atlas-project", { "openai:one": [2, 3] });
  recordTasks(place.home, "lantern-project", { "openai:one": [1, 2] });
  assert.deepEqual(await place.change("POST", "/api/settings/learning/forget", { project: "atlas-project" }, deletedSchema), { deleted: 3 });
  for (const body of [{}, { confirm: false }, { confirm: true, project: "x" }]) assert.equal(refused(await place.ask("POST", "/api/settings/learning/reset", body))[0], 400);
  assert.equal((await insights(place)).learning.total, 2);
  assert.deepEqual(await place.change("POST", "/api/settings/learning/reset", { confirm: true }, deletedSchema), { deleted: 2 });
  const paused = await place.change("PUT", "/api/settings/learning", { enabled: false }, insightsSchema.shape.learning);
  assert.deepEqual([paused.enabled, paused.chosen, paused.total], [false, true, 0]);
});

const gemini = { provider: "antigravity", scope: "acct-a", group: "gemini" } as const;
function reading(allowance: ReadingChange["allowance"], window: string, remaining: number, resetAt: string | null = null): ReadingChange {
  return { allowance, windows: [{ window, remaining, resetAt }] };
}

test("each allowance keeps its own reading, and removing one leaves the others", async () => {
  const place = await openSettingsHome();
  const soon = new Date(Date.now() + 3 * 3600_000).toISOString();
  const save = (change: ReadingChange) => place.change("POST", "/api/settings/readings", change, readingsSchema);
  await save(reading(gemini, "five_hour", 75, soon));
  await save(reading({ ...gemini, group: "claude_gpt" }, "five_hour", 40));
  const { readings } = await save(reading({ provider: "codex", scope: "demo", limit: "codex" }, "300 min", 72));
  const pools = readings.flatMap(({ source, pools: held }) => held.map(({ id, windows }) => `${source} ${id} ${String(windows[0]?.remaining)}`));
  assert.deepEqual(pools.sort(), ["manual antigravity:acct-a:claude_gpt 40", "manual antigravity:acct-a:gemini 75", "manual codex-chatgpt:demo:codex 72"]);
  const one = readings.find((record) => record.pools[0]?.id === "antigravity:acct-a:gemini");
  assert.deepEqual([one?.isStale, one?.pools[0]?.provider, one?.pools[0]?.windows[0]?.resetAt], [false, "antigravity", soon]);

  assert.equal(refused(await place.ask("POST", "/api/settings/readings/remove", { source: "manual", scope: "" }))[0], 400);
  const left = await place.change("POST", "/api/settings/readings/remove", { source: "manual", scope: one?.scope ?? "" }, readingsSchema);
  assert.deepEqual(left.readings.flatMap(({ pools: [pool] }) => pool?.id ?? []).sort(), ["antigravity:acct-a:claude_gpt", "codex-chatgpt:demo:codex"]);
  assert.deepEqual((await place.change("POST", "/api/settings/readings/remove", { all: true }, readingsSchema)).readings, []);
});

test("a reading has the file name that 3.x gives it, so that the two replace each other's", async () => {
  // `poolStorageScope` in 3.5.0 gives these two.
  assert.equal(fileScope("codex-chatgpt:demo:codex"), "p-e07606dd4488a742");
  assert.equal(fileScope("claude-subscription:acct-a"), "p-d21077786c45294a");
  const place = await openSettingsHome();
  await place.change("POST", "/api/settings/readings", reading({ provider: "codex", scope: "demo", limit: "codex" }, "300 min", 10), readingsSchema);
  const [record] = z.array(z.object({ scope: z.string() })).parse(listCapacity(join(place.home, ".upshot-dashboard"), Date.now()));
  assert.equal(record?.scope, "p-e07606dd4488a742");
});

test("an impossible reading is refused, and stores nothing", async () => {
  const place = await openSettingsHome();
  const past = new Date(Date.now() - 3600_000).toISOString();
  for (const change of [
    reading(gemini, "fortnight", 10), reading(gemini, "five_hour", 101), reading({ ...gemini, scope: "" }, "five_hour", 10), reading(gemini, "five_hour", 10, past),
    { allowance: gemini, windows: [] },
  ]) assert.equal(refused(await place.ask("POST", "/api/settings/readings", change))[0], 400);
  assert.deepEqual((await place.get("/api/settings/readings", readingsSchema)).readings, []);
});

test("a change in a file reaches an open page, and nothing looks for one without a page", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const home = newHome();
  const data = openDataCore({ home, ...ABOUT, workerFile: new URL("fake-worker.ts", import.meta.url).pathname.replace(/^\/(?=[A-Z]:)/, "") });
  const ask = await serve(t, data);
  const changes = () => {
    const section = data.sections.get("server");
    return section?.name === "server" ? section.data.settings?.changes : undefined;
  };
  const before = changes() ?? Number.NaN;
  textFile(home, ".upshot-routing", "preferences.json").write({ version: 1, strategy: "conserve" });
  t.mock.timers.tick(10_000);
  assert.equal(changes(), before);
  const leave = data.sections.subscribe(() => undefined);
  t.mock.timers.tick(10_000);
  assert.equal(changes(), before + 1);
  t.mock.timers.tick(10_000);
  assert.equal(changes(), before + 1);
  leave();
  // A change through this server is known at once, and the choices themselves come with it.
  await ask("PUT", "/api/settings/general", { general: { timeZone: "utc", openOnly: true, view: "plan" }, revision: null });
  assert.equal(changes(), before + 2);
  const section = data.sections.get("server");
  assert.deepEqual(section?.name === "server" ? section.data.settings?.general : null, { timeZone: "utc", openOnly: true, view: "plan" });
});

test("no route of the settings or the insights is marked for phones", (t) => {
  const data = openDemoCore({ home: newHome(), ...ABOUT });
  const stop = new CleanStop();
  stop.add("database", data.close);
  t.after(() => data.close());
  const routes = routesOf({
    data, stop, log: noLog, now: Date.now, identity: new Identity(), sessions: new PcSessions(), run: "run",
    process: { home: data.home, built: build, launched: false, stop: () => undefined },
  }, () => null, { ...ABOUT, ready: false });
  const forPhones = routes.filter(({ audience }) => audience === "pc-and-phone").map(({ path }) => path);
  assert.deepEqual(forPhones.filter((path) => /settings|insights|quota|startup/.test(path)), []);
  assert.ok(forPhones.includes("/api/events"), "the list holds the routes that a phone does have");
  const own = routes.filter(({ path }) => /^\/api\/(settings\/|insights$)/.test(path));
  assert.deepEqual(own.map(({ method, path, access }) => `${method} ${path} ${access}`).sort(), [
    "GET /api/insights session", "GET /api/settings/general session", "GET /api/settings/machines session",
    "GET /api/settings/machines/history session", "GET /api/settings/machines/plan-detail session", "GET /api/settings/machines/snapshots session",
    "GET /api/settings/readings session", "GET /api/settings/routing session",
    "POST /api/settings/learning/forget session", "POST /api/settings/learning/reset session", "POST /api/settings/machines session",
    "POST /api/settings/machines/history session", "POST /api/settings/machines/plan-detail session", "POST /api/settings/machines/snapshots session", "POST /api/settings/readings session",
    "POST /api/settings/readings/remove session", "POST /api/settings/routing/check session", "POST /api/settings/routing/clear session",
    "PUT /api/settings/general session", "PUT /api/settings/learning session", "PUT /api/settings/routing session",
  ]);
});

test("source settings refuse an offer when the feed has no compatible destination", async () => {
  const place = await openSettingsHome();
  const initial = await place.get(sourceConsentPath, snapshotOwnerSettings);
  assert.equal(initial.side, "send");
  assert.equal(initial.compatibility, "unavailable");
  const offer = { action: "offer-quota", disclosureVersion: 1, revision: initial.revision, pool: "a".repeat(64), window: "weekly" };
  assert.equal(refused(await place.ask("POST", sourceConsentPath, offer))[0], 409);
  assert.deepEqual(await place.get(sourceConsentPath, snapshotOwnerSettings), initial);
});

test("the demo's projects have their full path, also when its home was given in another form", (t) => {
  const [home, link] = [newHome(), join(newHome(), "link")];
  symlinkSync(home, link, "junction");
  const data = openDemoCore({ home, ...ABOUT });
  t.after(() => data.close());
  const places = demoPlaces(link, data.sections);
  assert.ok(places.length > 1);
  for (const { path } of places) assert.ok(path.startsWith(join(realpathSync.native(home), "projects")), path);
});

test("the demo has settings to look at, and keeps a change in its own folder", async (t) => {
  const home = newHome();
  const ask = await serve(t, openDemoCore({ home, ...ABOUT }));
  const { learning, policy } = insightsSchema.parse(await ask("GET", "/api/insights"));
  assert.ok(learning.enabled && learning.groups.length >= 3);
  assert.ok(policy.personal.layer !== null && policy.projects.some(({ layer }) => layer !== null) && policy.projects.some(({ layer }) => layer === null));
  const { values, revision } = routingAnswerSchema.parse(await ask("GET", "/api/settings/routing"));
  await ask("PUT", "/api/settings/routing", { values: { ...values, strategy: "manual" }, revision });
  assert.match(textFile(home, ".upshot-routing", "preferences.json").read(), /manual/);
});
