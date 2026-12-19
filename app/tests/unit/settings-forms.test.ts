import assert from "node:assert/strict";
import { test } from "node:test";

import { formOf, type RoutingForm, valuesOf } from "../../client/settings/routing-form.ts";
import { allowancesOf, momentOf, readingOf } from "../../client/settings/reading-form.ts";
import { clockTime, timeLeft } from "../../client/ui/time.ts";
import { showTimesIn } from "../../client/zone/index.ts";
import type { Readings, RoutingValues } from "../../shared/settings.ts";

const EMPTY: RoutingValues = { strategy: null, pin: null, allow: null, prefer: null, allowMetered: null, maxCost: null, override: null };
const blank = formOf(EMPTY);
const read = (changes: Partial<RoutingForm>) => valuesOf({ ...blank, ...changes });

test("a form that nobody touched sends what the file says", () => {
  const values: RoutingValues = {
    strategy: "quality", pin: { host: "codex", modelId: "x" }, allow: [{ host: "codex" }, { modelProvider: "openai" }], prefer: [{ modelProvider: "google" }],
    allowMetered: false, maxCost: { amount: 2.5, currency: "USD" },
    override: { strategy: "conserve", pin: null, allow: null, prefer: [{ host: "codex" }], expiresAt: "2099-01-02T03:04:00Z" },
  };
  assert.deepEqual(valuesOf(formOf(values)), { values });
  assert.deepEqual(valuesOf(blank), { values: EMPTY });
  // What a form of fields cannot say stays as JSON.
  const odd = { ...EMPTY, pin: ["codex"], allow: "codex", prefer: [1] };
  assert.deepEqual(valuesOf(formOf(odd)), { values: odd });
  // A value with a comma or an equals sign would be read as two.
  const comma = { ...EMPTY, pin: { modelId: "a,b" }, allow: [{ modelId: "a=b" }, { host: " x" }] };
  assert.deepEqual(valuesOf(formOf(comma)), { values: comma });
});

test("rules are typed as pairs, one rule on a line, or as JSON", () => {
  assert.deepEqual(read({ pin: " host = codex , modelId=gpt-6=x" }), { values: { ...EMPTY, pin: { host: "codex", modelId: "gpt-6=x" } } });
  assert.deepEqual(read({ allow: "host=codex\r\n\n modelProvider=openai, host=x " }), { values: { ...EMPTY, allow: [{ host: "codex" }, { modelProvider: "openai", host: "x" }] } });
  assert.deepEqual(read({ prefer: "[{\"host\": \"codex\"}]" }), { values: { ...EMPTY, prefer: [{ host: "codex" }] } });
  assert.deepEqual(read({ pin: "{oops" }), { field: "pin", problem: "This starts like JSON, and is not valid JSON." });
  assert.deepEqual(read({ timedAllow: "[oops" }), { field: "timedAllow", problem: "This starts like JSON, and is not valid JSON." });
  // The server knows which fields there are, so a word without a value goes to it.
  assert.deepEqual(read({ pin: "codex" }), { values: { ...EMPTY, pin: { codex: "" } } });
});

test("a cost keeps what was typed, so that the server can say what is wrong with it", () => {
  assert.deepEqual(read({ maxCost: "2.5", currency: " usd " }), { values: { ...EMPTY, maxCost: { amount: 2.5, currency: "USD" } } });
  assert.deepEqual(read({ maxCost: "cheap" }), { values: { ...EMPTY, maxCost: { amount: "cheap", currency: "USD" } } });
  assert.deepEqual(read({ maxCost: " ", currency: "EUR" }), { values: EMPTY });
});

test("the timed rules are there as soon as one of their fields is", () => {
  const none = { strategy: null, pin: null, allow: null, prefer: null };
  assert.deepEqual(read({ timedStrategy: "quality" }), { values: { ...EMPTY, override: { ...none, strategy: "quality", expiresAt: null } } });
  assert.deepEqual(read({ expiresAt: " 2099-01-01T00:00:00Z " }), { values: { ...EMPTY, override: { ...none, expiresAt: "2099-01-01T00:00:00Z" } } });
});

const NOW = Date.parse("2026-12-19T12:00:00.500Z");
test("a moment is typed as a time with a zone, or as how long from now", () => {
  assert.deepEqual(["+30m", "+4h", " +2d ", "2026-12-20T08:00:00+02:00", "2026-12-20T08:00Z"].map((text) => momentOf(text, NOW)), [
    "2026-12-19T12:30:00.000Z", "2026-12-19T16:00:00.000Z", "2026-12-21T12:00:00.000Z", "2026-12-20T06:00:00.000Z", "2026-12-20T08:00:00.000Z",
  ]);
  for (const wrong of ["tomorrow", "4h", "+4w", "2026-12-20 08:00", "2026-12-20T08:00", "2026-13-40T08:00Z", "+99999999999d"]) assert.equal(momentOf(wrong, NOW), null);
});

const codex = { provider: "codex", scope: "demo", limit: "codex" } as const;
test("a reading has the limits that were typed, and says which field is wrong", () => {
  const [five, week] = ["300 min", "10080 min"];
  assert.deepEqual(readingOf(codex, { [five]: { left: "72", reset: "+4h" }, [week]: { left: " ", reset: "" } }, NOW), {
    reading: { allowance: codex, windows: [{ window: five, remaining: 72, resetAt: "2026-12-19T16:00:00.000Z" }] },
  });
  assert.deepEqual(readingOf(codex, { [five]: { left: "", reset: "" } }, NOW), { field: null, problem: "Type what is left of at least one limit." });
  assert.deepEqual(readingOf(codex, { [five]: { left: "101", reset: "" } }, NOW), { field: `left ${five}`, problem: "Type a number from 0 to 100." });
  assert.deepEqual(readingOf(codex, { [five]: { left: "", reset: "+1h" } }, NOW), { field: `left ${five}`, problem: "Type a number from 0 to 100." });
  assert.deepEqual(readingOf(codex, { [five]: { left: "5", reset: "soon" } }, NOW), { field: `reset ${five}`, problem: "Type a time with its zone, such as 2026-12-19T18:00Z, or how long from now, such as +4h." });
  assert.deepEqual(readingOf(codex, { [five]: { left: "5", reset: "2026-12-19T11:00Z" } }, NOW), { field: `reset ${five}`, problem: "This moment has passed." });
  assert.deepEqual(readingOf({ ...codex, scope: " " }, { [five]: { left: "5", reset: "" } }, NOW), { field: "scope", problem: "Use letters, digits, dots, dashes and underscores, and begin with a letter or digit." });
});

test("known allowances can be chosen, one time each, and others are left alone", () => {
  const record = (...ids: string[]): Readings["readings"][number] => ({
    source: "manual", scope: "x", observedAt: "2026-12-19T12:00:00.000Z", isStale: false, pools: ids.map((id) => ({ id, provider: "codex", name: null, windows: [] })),
  });
  const ids = ["codex-chatgpt:demo:codex", "claude-subscription:acct-a", "antigravity:acct-a:claude_gpt"];
  assert.deepEqual(allowancesOf([record(...ids), record(ids[0] ?? "", "manual:else", "antigravity:a:other", "codex-chatgpt::x")]), [
    { id: ids[0], allowance: codex }, { id: ids[1], allowance: { provider: "claude", scope: "acct-a" } }, { id: ids[2], allowance: { provider: "antigravity", scope: "acct-a", group: "claude_gpt" } },
  ]);
});

test("how long is left has its two largest units", () => {
  const minute = 60_000;
  assert.deepEqual([4 * 1440 + 11 * 60 + 5, 1440, 200, 60, 59, 0.5, 0, -5].map((minutes) => timeLeft(minutes * minute)), [
    "4d 11h", "1d", "3h 20m", "1h", "59m", "less than a minute", null, null,
  ]);
});

test("every time is in the zone that the person chose, also the day it belongs to", (t) => {
  t.after(() => { showTimesIn("local"); });
  const [late, next] = [Date.parse("2026-12-19T23:30:00Z"), Date.parse("2026-12-20T00:30:00Z")];
  showTimesIn("utc");
  assert.equal(clockTime(late, late), "23:30");
  assert.equal(clockTime(late, next), "Sat 19 Dec, 23:30");
  showTimesIn("local");
  assert.equal(clockTime(late, late), new Date(late).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
});
