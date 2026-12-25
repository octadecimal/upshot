import assert from "node:assert/strict";
import { test } from "node:test";

import { buildDemo, DEMO_SCENARIOS } from "../../demo/index.ts";
import { readPlanSet } from "../../server/builder/index.ts";
import { readPlan } from "../../server/plans/index.ts";
import { messageSchema, requestSchema } from "../../server/protocol/index.ts";
import { planDocumentSchema } from "../../shared/plan.ts";
import { maySee, type SectionContent, type SectionName, sectionSchema, streamEventSchema } from "../../shared/sections.ts";

const demos = DEMO_SCENARIOS.map((scenario) => buildDemo(scenario, { content: readPlan, set: readPlanSet }));
const ID = "a1".repeat(32);
const AT = "2026-12-19T14:32:00.000Z";
const RUN = "00000000-0000-4000-8000-000000000001";
const server: SectionContent = { name: "server", data: { runId: RUN, version: "4.0.0", build: "0123456789ab", ready: true, startedAt: AT } };
const contents = [...demos.flatMap(({ sections }) => sections), server];
const sent = (content: SectionContent, revision = 1) => ({ ...content, revision, changedAt: AT, stale: null });

/** The value with another field in each of its objects. */
function withExtra(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withExtra);
  if (typeof value !== "object" || value === null) return value;
  return { ...Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, withExtra(inner)])), path: "C:\\secret" };
}

/** A copy of the value with one place in it replaced. */
function changed(value: unknown, [step, ...rest]: readonly (string | number)[], replacement: unknown): unknown {
  if (step === undefined) return replacement;
  if (Array.isArray(value)) return value.map((item: unknown, index) => index === step ? changed(item, rest, replacement) : item);
  assert.ok(typeof value === "object" && value !== null && step in value, `There is no ${String(step)}.`);
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === step ? changed(inner, rest, replacement) : inner]));
}

test("every section and plan of the demo is accepted as it is", () => {
  for (const content of contents) assert.deepEqual(sectionSchema.parse(sent(content)), sent(content), content.name);
  for (const document of demos.flatMap(({ documents }) => documents)) assert.deepEqual(planDocumentSchema.parse(document), document);
});

test("an unknown field is dropped from every object of a section or a plan", () => {
  for (const content of contents) assert.deepEqual(sectionSchema.parse(withExtra(sent(content))), sent(content), content.name);
  for (const document of demos.flatMap(({ documents }) => documents)) assert.deepEqual(planDocumentSchema.parse(withExtra(document)), document);
});

function first(prefix: string): SectionContent {
  const found = contents.find(({ name }) => name.startsWith(prefix));
  assert.ok(found !== undefined);
  return found;
}

const long = (length: number) => "x".repeat(length);
const refused: readonly [string, string, (string | number)[], unknown][] = [
  ["an unknown section", "server", ["name"], "secrets"],
  ["a project section without its ID", "project:", ["name"], "project:atlas"],
  ["a revision that is not a count", "server", ["revision"], 0],
  ["a time that is not one", "server", ["changedAt"], "yesterday"],
  ["an unknown reason for old data", "server", ["stale"], { since: AT, reason: "bored" }],
  ["a run without an ID", "server", ["data", "runId"], "1"],
  ["a build that is not one", "server", ["data", "build"], "latest"],
  ["an overview without a count", "overview", ["data", "activeCount", "verified"], -1],
  ["an unknown state of a project", "overview", ["data", "projects", 0, "state"], "busy"],
  ["an unknown state of a task", "project:", ["data", "tasks", 0, "state"], "paused"],
  ["a task whose ID could be markup", "project:", ["data", "tasks", 0, "id"], "<b>"],
  ["an unknown state of a slice", "project:", ["data", "slices", 0, "state"], "nearly done"],
  ["a plan whose name is a path", "project:", ["data", "plans", 0, "name"], "../secret.md"],
  ["a version without a hash", "project:", ["data", "planVersions", 0, "hash"], "abc"],
  ["a version from an unknown place", "project:", ["data", "planVersions", 0, "source"], { kind: "elsewhere" }],
  ["a worktree that is a path", "project:", ["data", "worktrees", 0, "id"], "C:\\work"],
  ["a missing field", "project:", ["data", "progress"], undefined],
  ["an unknown provider", "quota", ["data", "pools", 0, "provider"], "someone"],
  ["a reading that is not a number", "quota", ["data", "pools", 0, "windows", 0, "remaining"], "78%"],
  ["a device of an unknown kind", "devices", ["data", "devices", 0, "kind"], "car"],
  ["a device whose name has two lines", "devices", ["data", "devices", 0, "name"], "Pocket\nphone"],
  ["a question that is too long", "inbox", ["data", "questions", 0, "text"], long(501)],
  ["details that are too long", "inbox", ["data", "questions", 0, "detail"], long(2_001)],
  ["more than six options", "inbox", ["data", "questions", 0, "options"], Array.from({ length: 7 }, (_, index) => ({ id: String(index), label: "Yes", effect: null, suggested: false }))],
  ["two options with one ID", "inbox", ["data", "questions", 0, "options"], [1, 2].map(() => ({ id: "a", label: "Yes", effect: null, suggested: false }))],
  ["an unknown state of a question", "inbox", ["data", "questions", 0, "state"], "lost"],
  ["a place to answer that does not exist", "inbox", ["data", "questions", 0, "answerIn"], "mail"],
  ["a note that is too long", "inbox", ["data", "replies", 0, "body"], { option: null, note: long(4_001) }],
  ["a reply that says nothing", "inbox", ["data", "replies", 0, "body"], { option: null, note: null }],
  ["a note with a control character", "inbox", ["data", "replies", 0, "body"], { option: null, note: "a\u001b[2J" }],
  ["a reply that runs something", "inbox", ["data", "replies", 0, "delivery"], "command"],
  ["an unknown state of a reply", "inbox", ["data", "replies", 0, "state"], "read"],
  ["a reply from nowhere", "inbox", ["data", "replies", 0, "from"], { kind: "agent" }],
];
for (const [what, section, path, value] of refused) {
  test(`a section is refused for ${what}`, () => {
    const good = sent(first(section));
    assert.ok(sectionSchema.safeParse(good).success);
    assert.equal(sectionSchema.safeParse(changed(good, path, value)).success, false);
  });
}

const [plan] = demos[0]?.documents ?? [];
const block = { paragraph: { headings: [], heading: 0, hash: ID, copy: 0 }, depth: 0, quote: 0, type: "paragraph" };
const link = (target: unknown) => ({ ...block, text: [{ type: "link", target, children: [] }] });
for (const [what, path, value] of [
  ["an unknown kind of block", ["blocks"], [{ ...block, type: "script", text: "alert(1)" }]],
  ["a link that is not https", ["blocks"], [link({ to: "web", url: "http://example.com/", host: "example.com" })]],
  ["a link that runs something", ["blocks"], [link({ to: "web", url: "javascript:alert(1)", host: "" })]],
  ["a link to a plan elsewhere", ["blocks"], [link({ to: "plan", plan: "../../secret.md", anchor: null })]],
  ["a paragraph without a hash", ["blocks"], [{ ...block, paragraph: { ...block.paragraph, hash: "" }, text: [] }]],
  ["a missing project", ["projectId"], "atlas"],
] satisfies [string, string[], unknown][]) {
  test(`a plan is refused for ${what}`, () => {
    assert.ok(planDocumentSchema.safeParse(changed(plan, ["blocks"], [{ ...block, text: [] }, link({ to: "web", url: "https://example.com/", host: "example.com" })])).success);
    assert.equal(planDocumentSchema.safeParse(changed(plan, path, value)).success, false);
  });
}

test("the event stream sends only its four events", () => {
  for (const event of [{ event: "hello", runId: RUN, build: "0123456789ab", now: AT, isDemo: false }, { event: "section", section: sent(server) }, { event: "ready" }, { event: "heartbeat" }]) assert.deepEqual(streamEventSchema.parse(event), event);
  for (const event of [{ event: "hello", runId: RUN }, { event: "section", section: { ...sent(server), name: "secrets" } }, { event: "command" }]) assert.equal(streamEventSchema.safeParse(event).success, false);
});

test("a phone sees every section but the devices and hub sections, and it alone sees its own part of the Hub", () => {
  const names: SectionName[] = ["overview", `project:${ID}`, `hub:${ID}`, `phone-hub:${ID}`, "quota", "inbox", "server", "devices"];
  assert.deepEqual(names.filter((name) => !maySee("phone", name)), [`hub:${ID}`, "devices"]);
  assert.deepEqual(names.filter((name) => !maySee("pc", name)), [`phone-hub:${ID}`]);
});

test("the worker answers only known questions, and says only known things", () => {
  const ask = { ask: "project", now: 1, id: ID, fresh: false, known: [] };
  for (const request of [{ ask: "scan", now: 1 }, ask]) assert.deepEqual(requestSchema.parse(request), request);
  for (const request of [{ ask: "run" }, { ...ask, id: "../other" }, { ...ask, now: -1 }]) assert.equal(requestSchema.safeParse(request).success, false);
  assert.ok(messageSchema.safeParse({ type: "failed", number: 1 }).success);
  for (const message of [{ type: "answer" }, { type: "ready" }, "ready"]) assert.equal(messageSchema.safeParse(message).success, false);
});
