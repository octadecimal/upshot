import assert from "node:assert/strict";
import { test } from "node:test";

import { readUsage, type UsageLimit } from "../../server/quota/claude-usage.ts";

const NOW = Date.parse("2026-12-19T22:15:30Z");
const HEAD = "You are currently using your subscription to power your Claude Code usage";
const reply = (...limits: string[]) => `${HEAD}\n\n${limits.join("\n")}\n\nWhat's contributing to your usage?\nAnything may stand here: 99% used`;
const SESSION = "Current session: 35% used · resets 6pm (America/Los_Angeles)";
const WEEK = "Current week (all models): 16% used · day 1 of 7 · resets Dec 26, 12am (America/Los_Angeles)";
const at = (time: string) => Date.parse(time);
const limits = (...lines: string[]): readonly UsageLimit[] | null => readUsage(reply(...lines), NOW);
const resetOf = (line: string) => limits(line)?.[0]?.resetAt;

test("the limits are read, also without a session limit", () => {
  const week: UsageLimit = { window: "seven_day", model: null, used: 16, resetAt: at("2026-12-26T08:00:00Z") };
  assert.deepEqual(limits(WEEK), [week]);
  assert.deepEqual(limits(SESSION, WEEK, "Current week (Fable): 100% used · resets Dec 26, 12am (America/Los_Angeles)"), [
    { window: "five_hour", model: null, used: 35, resetAt: at("2026-12-20T02:00:00Z") },
    week,
    { window: "seven_day", model: "fable", used: 100, resetAt: at("2026-12-26T08:00:00Z") },
  ]);
  assert.equal(limits(WEEK, "Current week (Sonnet only): 0% used")?.[1]?.model, "sonnet");
  assert.deepEqual(readUsage(`${HEAD}\r\n\r\n${WEEK}\r\n`, NOW), [week], "with Windows line ends and nothing after the limits");
});

test("a limit that nothing was used of has no reset", () => {
  assert.deepEqual(limits("Current session: 0% used"), [{ window: "five_hour", model: null, used: 0, resetAt: null }]);
  assert.equal(limits("Current session: 5% used"), null);
});

test("a reset is a moment in the zone that it names", () => {
  const cases: [string, string][] = [
    ["Current week (all models): 1% used · resets Dec 20, 9:30am (Asia/Kolkata)", "2026-12-20T04:00:00Z"],
    ["Current week (all models): 1% used · resets Dec 26, 12pm (UTC)", "2026-12-26T12:00:00Z"],
    ["Current week (all models): 1% used · resets 12am (Europe/Berlin)", "2026-12-19T23:00:00Z"],
    ["Current week (all models): 1% used · resets 3pm (America/Los_Angeles)", "2026-12-19T23:00:00Z"],
  ];
  for (const [line, time] of cases) assert.equal(resetOf(line), at(time), line);
});

test("a reset may be in the next year, named or not", () => {
  const before = at("2026-12-30T10:00:00Z");
  for (const date of ["Jan 2, 2027, 6am", "Jan 2, 6am"]) {
    assert.equal(readUsage(reply(`Current week (all models): 1% used · resets ${date} (UTC)`), before)?.[0]?.resetAt, at("2027-01-02T06:00:00Z"));
  }
});

test("a reset on a day when the clocks change is right on both sides", () => {
  const before = at("2026-10-31T12:00:00Z");
  const reset = (time: string) => readUsage(reply(`Current week (all models): 1% used · resets Nov 1, ${time} (America/New_York)`), before)?.[0]?.resetAt;
  assert.equal(reset("12am"), at("2026-11-01T04:00:00Z"));
  assert.equal(reset("3am"), at("2026-11-01T08:00:00Z"));
});

const REFUSED: readonly [string, string][] = [
  ["nothing", ""],
  ["another first line", `You are currently using an API key\n\n${WEEK}`],
  ["no limits", HEAD],
  ["only the limit of one model", reply("Current week (Fable): 1% used · resets Dec 26, 12am (UTC)")],
  ["a line between the limits that is not one", reply(WEEK, "Usage credits: on")],
  ["a limit of an unknown kind", reply("Current month: 1% used · resets Dec 26, 12am (UTC)")],
  ["what is left instead of what is used", reply(WEEK.replace("used", "left"))],
  ["more than everything", reply(WEEK.replace("16%", "101%"))],
  ["a number that is not one", reply(WEEK.replace("16%", "1.6.1%"))],
  ["an unknown detail", reply(WEEK.replace("day 1 of 7", "paused"))],
  ["the same limit twice", reply(WEEK, WEEK)],
  ["a zone that does not exist", reply(WEEK.replace("America/Los_Angeles", "Mars/Base"))],
  ["a day that does not exist", reply(WEEK.replace("Dec 26", "Dec 32"))],
  ["an hour that does not exist", reply(WEEK.replace("12am", "13am"))],
  ["a weekly reset that is more than a week away", reply(WEEK.replace("Dec 26", "Dec 28"))],
  ["a weekly reset in the past", reply(WEEK.replace("Dec 26", "Dec 18"))],
  ["a session that ends after more than five hours", reply(SESSION.replace("6pm", "9pm"))],
  ["a reset that was a moment ago, which could be taken for tomorrow's", reply(WEEK.replace("Dec 26, 12am (America/Los_Angeles)", "10:15pm (UTC)"))],
  ["numbers that were saved earlier", `${HEAD}\n\n${WEEK}\n\nShowing last-known usage as of 3:00pm`],
];
for (const [what, text] of REFUSED) test(`a reply is not read when it has ${what}`, () => { assert.equal(readUsage(text, NOW), null); });
