import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { linkSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { z } from "zod";

// The reader of 3.5.0: the first test proves that this is still the same file.
import { readUiPrefs } from "../../../tools/dashboard/ui-prefs.mjs";
import { type General, generalAnswerSchema } from "../../shared/settings.ts";
import { openSettingsHome, refused, type SettingsHome } from "./settings-fixture.ts";

const PATH = "/api/settings/general";
const V350 = "096bb0294d1003941be4e00c7a88386130a1a86b5f77c896a91af9d1946ef686";
const prefsSchema = z.object({ prefs: z.object({ refreshIntervalSec: z.number(), timeZoneMode: z.string(), defaultOpenOnly: z.boolean(), defaultView: z.string() }) });

const get = (place: SettingsHome) => place.get(PATH, generalAnswerSchema);
const put = (place: SettingsHome, general: General, revision: string | null) => place.change("PUT", PATH, { general, revision }, generalAnswerSchema);
const prefsOf = (home: string) => prefsSchema.parse(readUiPrefs(join(home, ".upshot-dashboard"))).prefs;

test("v3.5.0 accepts ui-prefs.json after every setting changed, with Plan as the default view", async () => {
  const reader = readFileSync(new URL("../../../tools/dashboard/ui-prefs.mjs", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  // `git show v3.5.0:tools/dashboard/ui-prefs.mjs` has this hash. Who changes the reader keeps a copy of that one here.
  assert.equal(createHash("sha256").update(reader).digest("hex"), V350);

  const place = await openSettingsHome();
  let { revision } = await get(place);
  for (const timeZone of ["utc", "local"] as const) {
    for (const openOnly of [false, true]) {
      for (const view of ["list", "plan", "board", "graph", "plan", "timeline"] as const) {
        const saved = await put(place, { timeZone, openOnly, view }, revision);
        assert.deepEqual(saved.general, { timeZone, openOnly, view });
        revision = saved.revision;
        const prefs = prefsOf(place.home);
        assert.deepEqual([prefs.timeZoneMode, prefs.defaultOpenOnly], [timeZone, openOnly]);
        if (view !== "plan") assert.equal(prefs.defaultView, view);
      }
    }
  }
  const { general } = await put(place, { timeZone: "utc", openOnly: false, view: "plan" }, revision);
  // 3.5 goes on with the last view that it knows, and 4.0 with Plan.
  assert.equal(prefsOf(place.home).defaultView, "timeline");
  assert.equal(general.view, "plan");
  assert.deepEqual((await get(place)).general, general);
});

test("without any choice the screens start as they were designed, and a choice of 3.x counts", async () => {
  const fresh = await openSettingsHome();
  assert.deepEqual(await get(fresh), { general: { timeZone: "local", openOnly: true, view: "timeline" }, revision: null, problem: null });
  const old = await openSettingsHome();
  old.file(".upshot-dashboard", "ui-prefs.json").write({ version: 1, refreshIntervalSec: 300, timeZoneMode: "utc", defaultOpenOnly: false, defaultView: "board" });
  const { general, revision } = await get(old);
  assert.deepEqual(general, { timeZone: "utc", openOnly: false, view: "board" });
  await put(old, { ...general, timeZone: "local" }, revision);
  assert.deepEqual(prefsOf(old.home), { refreshIntervalSec: 300, timeZoneMode: "local", defaultOpenOnly: false, defaultView: "board" });
});

test("of two editors, the second one hears that it changed, and the first one's choice stays", async () => {
  const place = await openSettingsHome();
  const first = await get(place);
  const { general, revision } = await put(place, { ...first.general, timeZone: "utc" }, first.revision);
  const late = { general: { ...first.general, view: "graph" }, revision: first.revision };
  assert.deepEqual(refused(await place.ask("PUT", PATH, late)).slice(0, 2), [409, "changed-elsewhere"]);
  assert.deepEqual((await get(place)).general, general);
  // A view that only the database holds is a change too, and so is one that 3.x makes to its file.
  const plan = await put(place, { ...general, view: "plan" }, revision);
  assert.equal(refused(await place.ask("PUT", PATH, { general, revision }))[0], 409);
  const file = place.file(".upshot-dashboard", "ui-prefs.json");
  file.write(file.read().replace("\"utc\"", "\"local\""));
  assert.equal(refused(await place.ask("PUT", PATH, { general, revision: plan.revision }))[0], 409);
});

test("a file that this version cannot read is shown as a problem and never replaced", async () => {
  const place = await openSettingsHome();
  const file = place.file(".upshot-dashboard", "ui-prefs.json");
  file.write({ version: 1, defaultView: "calendar" });
  const before = file.read();
  const { general, problem } = await get(place);
  assert.equal(general.view, "timeline");
  assert.match(problem ?? "", /defaultView/);
  assert.deepEqual(refused(await place.ask("PUT", PATH, { general, revision: null })).slice(0, 2), [400, "not-accepted"]);
  assert.equal(file.read(), before);
});

test("a linked file is refused, and a page hears no path", async () => {
  const place = await openSettingsHome();
  const other = place.file("elsewhere.json");
  other.write("{ \"version\": 1 }");
  linkSync(other.path, join(place.home, ".upshot-dashboard", "ui-prefs.json"));
  const { general, problem } = await get(place);
  assert.match(problem ?? "", /link/i);
  const [status, error, message] = refused(await place.ask("PUT", PATH, { general, revision: null }));
  assert.deepEqual([status, error], [403, "unsafe-path"]);
  assert.doesNotMatch(`${problem ?? ""}${message}`, /[\\/]/);
  assert.equal(other.read(), "{ \"version\": 1 }");
});

test("an unknown field or view is refused", async () => {
  const place = await openSettingsHome();
  const { general } = await get(place);
  for (const wrong of [{ ...general, refresh: 30 }, { ...general, view: "calendar" }, { timeZone: "utc" }]) {
    assert.equal(refused(await place.ask("PUT", PATH, { general: wrong, revision: null }))[0], 400);
  }
  assert.equal(place.file(".upshot-dashboard", "ui-prefs.json").exists(), false);
});
