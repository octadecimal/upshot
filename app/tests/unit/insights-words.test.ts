import assert from "node:assert/strict";
import { test } from "node:test";

import { describeCandidate, groupName } from "../../client/insights/candidates.ts";
import { hostName, modelProvider, roleName } from "../../client/insights/names.ts";
import { policyFor } from "../../client/insights/policy.ts";
import type { Candidate, Layer, LearningGroup, Policy } from "../../shared/insights.ts";
import { modelName } from "../../shared/timeline/index.ts";

const model = (name: string, accepted: number, samples: number, changes: Partial<Candidate> = {}): Candidate => ({
  model: name, samples, accepted, cancelled: 0, broken: 0, interval: samples === 0 ? null : { lower: 0.2, upper: 0.6 }, ...changes,
});
const groupOf = (reason: LearningGroup["reason"], candidates: Candidate[], preferred: string | null = null): LearningGroup => ({
  role: "worker", taskClass: "implementation", difficulty: "routine", host: "codex", reason, preferred, candidates,
});
const ON = { enabled: true, minSamples: 10 };

test("a model's result says how it compares, and what is missing until it does", () => {
  const good = model("openai:one", 10, 10);
  const weak = model("openai:two", 2, 10);
  const few = model("openai:three", 3, 4);
  const broken = model("openai:four", 0, 0, { broken: 2 });
  const words = (candidate: Candidate, group: LearningGroup, learning = ON) => {
    const { label, note } = describeCandidate(candidate, group, learning);
    return [label, note];
  };
  const decided = groupOf("higher-first-pass-acceptance", [good, weak], "openai:one");
  assert.deepEqual(words(good, decided), ["Preferred", "Better than every other model here by more than chance explains."]);
  assert.deepEqual(words(weak, decided), ["Outranked", "The preferred model did better by more than chance explains."]);
  assert.deepEqual(words(good, groupOf("overlapping-intervals", [good, weak])), ["Overlapping", "The ranges overlap, so none of them is clearly better."]);
  const waiting = groupOf("insufficient-samples", [good, few]);
  assert.deepEqual(words(few, waiting), ["Needs 10 tasks", "6 more finished tasks until it is compared."]);
  assert.deepEqual(words(good, waiting), ["Waiting", "It has enough finished tasks. Another model here needs more."]);
  assert.deepEqual(words(good, groupOf("fewer-than-two-candidates", [good])), ["Single model", "Another model has to do this kind of work before they can be compared."]);
  assert.deepEqual(words(few, groupOf("fewer-than-two-candidates", [few])), ["Single model", "Another model has to do this kind of work, and this one needs 6 more finished tasks."]);
  assert.deepEqual(words(broken, waiting), ["No finished task", "Its tasks were cancelled, or a broken tool ended them."]);
  // Whatever the results are, nothing is compared while they are paused.
  assert.deepEqual(words(good, groupOf("disabled", [good, weak]), { ...ON, enabled: false }), ["Paused", "Nothing is compared while recording is off."]);
});

test("a result's numbers are whole percentages, and none are made up without a finished task", () => {
  const { share, range } = describeCandidate(model("openai:one", 7, 16, { interval: { lower: 0.2309, upper: 0.6682 } }), groupOf("overlapping-intervals", []), ON);
  assert.deepEqual([share, range], ["7 of 16 accepted at the first try (44%)", "23% to 67%"]);
  const none = describeCandidate(model("openai:one", 0, 0), groupOf("insufficient-samples", []), ON);
  assert.deepEqual([none.share, none.range], ["No finished task", null]);
});

test("models, programs, roles and kinds of work have the names that 3.x gives them", () => {
  for (const [name, expected, provider] of [
    ["google:gemini-4-neon", "Gemini 4 Neon", "antigravity"], ["anthropic:claude-sonnet-4-6", "Claude Sonnet 4.6", "claude"],
    ["openai:gpt-6-sol", "GPT-6 Sol", "codex"], ["anthropic:claude-opus-5-5-20261101", "Claude Opus 5.5", "claude"], ["house:mixtral", "House:mixtral", "other"], ["opus", "Opus", "claude"], ["gpt-6", "GPT-6", "codex"],
  ] as const) assert.deepEqual([modelName(name), modelProvider(name)], [expected, provider]);
  assert.deepEqual(["claude-code", "codex", "antigravity", "gizmo", "constructor"].map(hostName), ["Claude Code", "Codex", "Antigravity", "gizmo", "constructor"]);
  assert.deepEqual(["planner", "planner.deep", "worker.narrow", "critic", "toString"].map(roleName), ["Planner", "Deep planner", "Narrow worker", "critic", "toString"]);
  assert.equal(groupName(groupOf("disabled", [])), "Routine worker, implementation");
});

const NOW = Date.parse("2026-12-19T12:00:00Z");
const layer = (changes: Partial<Layer>): Layer => ({ strategy: null, pin: null, allow: [], prefer: [], limits: { allowMetered: null, maxCost: null }, override: null, ...changes });
const rules = { strategy: null, pin: null, allow: [], prefer: [] };
const policyOf = (personal: Layer | null, projects: Partial<Policy["projects"][number]>[]): Policy => ({
  personal: { layer: personal, problem: null },
  projects: projects.map((project, number) => ({
    id: `p${String(number)}`, name: `Project ${String(number)}`, layer: null, problem: null, limits: { allowMetered: null, maxCost: null }, hasTwoCurrencies: false, ...project,
  })),
});

test("the strategy comes from the project first, and a timed rule goes before the lasting ones until it ends", () => {
  const until = (time: string, strategy: string) => ({ ...rules, strategy, expiresAt: time });
  const personal = layer({ strategy: "conserve", override: until("2026-12-19T15:20:00.000Z", "utilize") });
  const strategyOf = (policy: Policy, now = NOW) => {
    const { strategy } = policyFor(policy, "p0", now);
    return [strategy.name, strategy.from];
  };
  assert.deepEqual(strategyOf(policyOf(null, [{}])), ["balanced", "nobody chose one"]);
  assert.deepEqual(strategyOf(policyOf(personal, [{}])), ["utilize", "your timed rules"]);
  assert.deepEqual(strategyOf(policyOf(personal, [{}]), NOW + 4 * 3600_000), ["conserve", "your rules"]);
  assert.deepEqual(strategyOf(policyOf(personal, [{ layer: layer({ strategy: "quality" }) }])), ["quality", "the project's rules"]);
  assert.deepEqual(strategyOf(policyOf(personal, [{ layer: layer({ strategy: "quality", override: until("2026-12-19T12:00:30.000Z", "manual") }) }])), ["manual", "the project's timed rules"]);
  const { timed } = policyFor(policyOf(personal, [{}]), "p0", NOW);
  assert.deepEqual(timed, [{ from: "your timed rules", left: 200 * 60_000 }]);
  assert.deepEqual(policyFor(policyOf(personal, [{}]), "p0", NOW + 4 * 3600_000).timed, [{ from: "your timed rules", left: null }]);
});

test("every rule that counts is listed with its file, the project's first", () => {
  const personal = layer({ pin: { host: "codex" }, prefer: [{ modelProvider: "openai" }, { host: "codex", modelId: "x" }] });
  const { pins, allowed, preferred } = policyFor(policyOf(personal, [{ layer: layer({ allow: [{ host: "codex" }], pin: { host: "claude-code" } }) }]), "p0", NOW);
  assert.deepEqual(pins, [{ from: "the project's rules", rules: ["host=claude-code"] }, { from: "your rules", rules: ["host=codex"] }]);
  assert.deepEqual(allowed, [{ from: "the project's rules", rules: ["host=codex"] }]);
  assert.deepEqual(preferred, [{ from: "your rules", rules: ["modelProvider=openai", "host=codex, modelId=x"] }]);
});

test("what costs money is blocked unless the rules allow it, and two currencies block it", () => {
  const costs = (changes: Partial<Policy["projects"][number]>) => {
    const { paid, maxCost } = policyFor(policyOf(null, [changes]), "p0", NOW);
    return [paid, maxCost];
  };
  assert.deepEqual(costs({}), ["Blocked. Only what a subscription includes is used.", "No limit set"]);
  assert.deepEqual(costs({ limits: { allowMetered: true, maxCost: { amount: 5, currency: "USD" } } }), ["Allowed", "5 USD for each task"]);
  assert.deepEqual(costs({ limits: { allowMetered: true, maxCost: null }, hasTwoCurrencies: true }), ["Blocked, because the two files name their highest cost in different currencies.", "Two currencies"]);
});

test("without a chosen project the policy is the person's own, unless there is only one project", () => {
  const personal = layer({ strategy: "quality", limits: { allowMetered: true, maxCost: null } });
  const both = policyOf(personal, [{ layer: layer({ strategy: "manual" }) }, {}]);
  assert.deepEqual([policyFor(both, null, NOW).project, policyFor(both, null, NOW).strategy.name, policyFor(both, null, NOW).paid], [null, "quality", "Allowed"]);
  assert.equal(policyFor(policyOf(personal, [{ layer: layer({ strategy: "manual" }) }]), null, NOW).project?.id, "p0");
  assert.equal(policyFor(both, "gone", NOW).project, null);
});
