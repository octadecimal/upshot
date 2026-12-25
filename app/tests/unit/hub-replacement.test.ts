import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { describeReplacement } from "../../client/hub/replacement-model.ts";
import { checkPlanDocs, parsePlans, planReplacements, type PlanDocument } from "../../server/plan-tools/index.ts";
import { buildSliceSnapshot } from "../../server/library/index.ts";
import type { HubPlan } from "../../shared/hub.ts";
import { planStateSchema } from "../../shared/plan.ts";
import { sliceSchema } from "../../shared/project.ts";

function doc(name: string, states: readonly string[], state = "active"): PlanDocument {
  const slices = states.map((status, index) => `### Slice ${String(index + 1)}: Step ${String(index + 1)}\n\n- **Status:** ${status}\n\nText.`);
  return { name: `${name}.md`, text: [`# ${name}`, `**Status:** ${state}`, "## Slices", ...slices].join("\n\n") + "\n" };
}

/** A slice whose field list does not parse. */
const MALFORMED = "somehow";

function read(plans: readonly PlanDocument[]) {
  const { headers, slices: replacements } = planReplacements(parsePlans(plans));
  const snapshot = buildSliceSnapshot({ indexText: "# Plans\n", plans: [...plans] });
  const slices = snapshot.slices.map((slice) => sliceSchema.parse({ ...slice, url: null }));
  const outcome = (name: string) => {
    const plan = snapshot.plans.find((one) => one.name === `${name}.md`);
    assert.ok(plan);
    return describeReplacement({ ...plan, state: planStateSchema.nullable().parse(plan.state) }, slices, replacements);
  };
  const targets = (ref: string) => replacements.find((one) => one.slice === ref)?.targets.map((target) => target.slice ?? target.plan);
  const index = plans.map((plan) => `| [Plan](plans/${plan.name}) | Work |\n`).join("");
  const problems = checkPlanDocs(index, plans).problems.join("\n");
  return { headers, problems, replacements, outcome, targets };
}

const to = (value: string) => `superseded by ${value}`;

test("a slice, a whole plan, a reference and a same-plan slice resolve", () => {
  const project = read([
    doc("old", [to("[new/1](new.md#slice-1-step-1)"), to("[New](new.md)"), to("new/2"), to("Slice 1"), to("[2](#slice-2-step-2)"), to("[New](./new.md) and new/1")]),
    doc("new", ["proposed", "proposed"]),
  ]);
  assert.deepEqual(project.targets("old/1"), ["new/1"]);
  assert.deepEqual(project.targets("old/2"), ["new.md"]);
  assert.deepEqual(project.targets("old/3"), ["new/2"]);
  // Slice 1 is itself replaced, which is a chain and not a loop.
  assert.deepEqual(project.targets("old/4"), ["old/1"]);
  assert.deepEqual(project.targets("old/5"), ["old/2"]);
  assert.deepEqual(project.targets("old/6"), ["new.md", "new/1"]);
});

test("a wrong anchor, a missing file, another site or plain text is unclear and keeps the text", () => {
  const written = [
    "[x](new.md#slice-9-none)", "[x](new.md#slices)", "[x](new.md#)", "[x](gone.md)", "gone/1", "new/9",
    "[x](https://example.com/new.md)", "[x](../new.md)", "[x](docs/plans/new.md)", "the next design", "[New](new.md), later", "Slice 99",
  ];
  const project = read([doc("old", written.map(to)), doc("new", ["proposed"])]);
  assert.deepEqual(project.replacements.map(({ text, targets }) => ({ text, targets })), written.map((text) => ({ text, targets: [] })));
  const outcome = project.outcome("old");
  assert.equal(outcome.replacedSlices, 0);
  assert.equal(outcome.unclear.length, written.length);
  assert.equal(outcome.noneRecorded, false);
});

test("a loop through slices and plans is unclear, and so is a target inside one", () => {
  const project = read([
    doc("a", [to("[b](b.md)")], "superseded"),
    doc("b", [to("a/1")]),
    doc("c", [to("[d](d.md)")], "superseded"),
    doc("d", [to("[c](c.md)")], "superseded"),
    doc("e", [to("e/2"), to("e/1"), to("e/1")]),
    doc("f", [to("[f](f.md)")]),
    doc("g", [to("[c](c.md)")]),
  ]);
  for (const ref of ["a/1", "b/1", "c/1", "d/1", "e/1", "e/2", "e/3", "f/1", "g/1"]) assert.deepEqual(project.targets(ref), [], ref);
});

test("a slice that names its own active plan is unclear alone, and other links into that plan still resolve", () => {
  const project = read([
    doc("a", [to("[a](a.md)"), "proposed", to("[b](b.md) and [a](a.md)")]),
    doc("b", [to("[a](a.md)"), to("a/2")], "superseded"),
    doc("c", [to("a/1")]),
  ]);
  assert.deepEqual(project.targets("a/1"), []);
  assert.deepEqual(project.targets("a/3"), []);
  assert.deepEqual(project.targets("b/1"), ["a.md"]);
  assert.deepEqual(project.targets("b/2"), ["a/2"]);
  // A link to the broken slice itself is still no answer.
  assert.deepEqual(project.targets("c/1"), []);
});

test("a link that leads into a loop is unclear, however many steps away, and one to the standing plan resolves", () => {
  const project = read([
    doc("a", [to("Slice 2"), to("[a](a.md)"), "proposed", to("Slice 1")]),
    doc("c", [to("a/1"), to("a/4"), to("[a](a.md)"), to("a/3")]),
  ]);
  for (const ref of ["a/1", "a/2", "a/4", "c/1", "c/2"]) assert.deepEqual(project.targets(ref), [], ref);
  assert.deepEqual(project.targets("c/3"), ["a.md"]);
  assert.deepEqual(project.targets("c/4"), ["a/3"]);
});

test("a header that names a slice or plan in, or leading into, a loop is unclear without failing the check", () => {
  const loop = doc("b", [to("Slice 2"), to("[b](b.md)"), "proposed"]);
  for (const value of ["[x](b.md#slice-1-step-1)", "[x](b.md#slice-2-step-2)", "[x](d.md)"]) {
    const project = read([replaced("a", value), loop, doc("d", [to("b/1")], "superseded")]);
    assert.deepEqual(project.headers.map((one) => [one.problem, one.targets]), [[undefined, []]], value);
    assert.doesNotMatch(project.problems, /Replaced by/);
  }
  const standing = read([replaced("a", "[x](b.md#slice-3-step-3)"), loop]);
  assert.deepEqual(standing.headers[0]?.targets, [{ plan: "b.md", slice: "b/3" }]);
});

test("links into a plan that moved on and has a slice naming that plan are unclear", () => {
  for (const state of ["superseded", "active"]) {
    const project = read([
      doc("p", [to("[p](p.md)"), to("Slice 1"), "not kept"], state),
      doc("q", [to("[p](p.md)"), to("p/2"), to("p/3")]),
    ]);
    for (const ref of ["p/1", "p/2", "q/1", "q/2", "q/3"]) assert.deepEqual(project.targets(ref), [], `${state} ${ref}`);
  }
});

test("plans that hand their work to each other through slices are unclear", () => {
  const whole = read([
    doc("a", [to("[b](b.md)"), "not kept"], "superseded"),
    doc("b", [to("a/2")], "superseded"),
  ]);
  const slices = read([
    doc("a", [to("b/2"), "not kept"]),
    doc("b", [to("a/2"), "not kept"]),
  ]);
  for (const project of [whole, slices]) {
    for (const ref of ["a/1", "b/1"]) assert.deepEqual(project.targets(ref), [], ref);
    for (const name of ["a", "b"]) assert.deepEqual(project.outcome(name).successors, [], name);
  }
  // Two active plans may swap parts of their work.
  const swap = read([doc("a", [to("b/2"), "proposed"]), doc("b", [to("a/2"), "proposed"])]);
  assert.deepEqual(swap.targets("a/1"), ["b/2"]);
  assert.deepEqual(swap.targets("b/1"), ["a/2"]);
});

test("a plan that another follows is not replaced by it", () => {
  const next = doc("new", ["proposed"]);
  const project = read([doc("old", ["merged in #1"], "complete"), { ...next, text: next.text.replace("**Status:** active", "**Status:** active\n**Follows:** [old](old.md)") }]);
  const outcome = project.outcome("old");
  assert.equal(outcome.replaced, false);
  assert.equal(outcome.noneRecorded, true);
  assert.deepEqual(outcome.successors, []);
});

test("a chain that ends is not a loop, and replacing part of each other's plan is not one either", () => {
  const project = read([
    doc("a", [to("[b](b.md)"), "proposed"]),
    doc("b", [to("[a](a.md)"), "proposed"]),
    doc("one", [to("two/1")], "superseded"),
    doc("two", [to("[three](three.md)")], "superseded"),
    doc("three", ["proposed"]),
  ]);
  assert.deepEqual(project.targets("a/1"), ["b.md"]);
  assert.deepEqual(project.targets("b/1"), ["a.md"]);
  assert.deepEqual(project.targets("one/1"), ["two/1"]);
  assert.deepEqual(project.targets("two/1"), ["three.md"]);
});

test("the plan's marks follow its state and slices", () => {
  const project = read([
    doc("new", ["proposed"]),
    doc("mixed", ["merged in #1", to("new/1"), to("new/1"), "merged in #2", "merged in #3", "merged in #4", "proposed"]),
    doc("dropped", ["not kept", to("new/1")]),
    doc("replaced", [to("new/1")], "superseded"),
    doc("silent", ["merged in #1"], "superseded"),
    doc("empty", []),
    doc("broken-among", ["not kept", MALFORMED]),
    doc("broken-only", [MALFORMED]),
    doc("old", ["proposed"]),
    doc("finished", ["merged in #5"], "complete"),
  ]);
  const marks = (name: string) => {
    const outcome = project.outcome(name);
    return {
      replaced: outcome.replaced,
      nothingBuilt: outcome.nothingBuilt,
      part: outcome.part,
      successors: outcome.successors.map((one) => one.plan),
      none: outcome.noneRecorded,
    };
  };
  const clean = { replaced: false, nothingBuilt: false, part: null, successors: [], none: false };
  assert.deepEqual(marks("mixed"), { ...clean, part: "2 of 7 slices replaced", successors: ["new.md"] });
  assert.deepEqual(marks("dropped"), { ...clean, nothingBuilt: true, part: "1 of 2 slices replaced", successors: ["new.md"] });
  assert.deepEqual(marks("replaced"), { ...clean, replaced: true, nothingBuilt: true, successors: ["new.md"] });
  assert.deepEqual(marks("silent"), { ...clean, replaced: true });
  assert.deepEqual(marks("empty"), { ...clean, none: true });
  assert.equal(project.outcome("empty").noSlices, true);
  assert.deepEqual(marks("broken-among"), { ...clean, none: true });
  assert.equal(project.outcome("broken-among").unreadable, 1);
  assert.deepEqual(marks("broken-only"), { ...clean, none: true });
  assert.equal(project.outcome("broken-only").noSlices, false);
  assert.deepEqual(marks("old"), { ...clean, none: true });
  assert.deepEqual(marks("finished"), { ...clean, none: true });
});

test("this repository's timeline-redesign names dashboard-4 as its replacement", () => {
  const folder = fileURLToPath(new URL("../../../docs/plans/", import.meta.url));
  const plans = readdirSync(folder).filter((name) => name.endsWith(".md")).map((name) => ({ name, text: readFileSync(folder + name, "utf8") }));
  const outcome = read(plans).outcome("timeline-redesign");
  assert.equal(outcome.replaced, true);
  assert.deepEqual(outcome.successors.map((one) => one.plan), ["dashboard-4.md"]);
  assert.deepEqual(outcome.unclear, []);
});

test("a header statement wins over the slices, and a disagreement shows both", () => {
  const project = read([doc("old", [to("new/1"), to("other/1")], "superseded"), doc("new", ["proposed"]), doc("other", ["proposed"])]);
  const slices = buildSliceSnapshot({ indexText: "# Plans\n", plans: [doc("old", [to("new/1"), to("other/1")])] }).slices
    .map((slice) => sliceSchema.parse({ ...slice, url: null }));
  const plan = { name: "old.md", state: "superseded" as const, unreadableSlices: 0 };
  const describe = (extra: Partial<HubPlan>) => describeReplacement({ ...plan, ...extra }, slices, project.replacements);
  const named = (file: string) => ({ replacedBy: { text: `[x](${file})`, targets: [{ plan: file, slice: null }] } });

  const differs = describe(named("new.md"));
  assert.deepEqual(differs.header.map((target) => target.plan), ["new.md"]);
  assert.deepEqual(differs.successors.map((one) => one.plan), ["new.md", "other.md"]);
  assert.deepEqual(differs.unnamed, ["other.md"]);
  assert.deepEqual(describe({}).unnamed, []);

  const unclear = describe({ replacedBy: { text: "[x](gone.md)", targets: [] } });
  assert.equal(unclear.headerUnclear, "[x](gone.md)");
  assert.deepEqual(unclear.header, []);

  const retired = describeReplacement({ name: "gone.md", state: "complete", unreadableSlices: 0, retired: "Removed." }, [], []);
  assert.equal(retired.retired, "Removed.");
  assert.equal(retired.noneRecorded, false);
});

/** A superseded plan whose header names `value`, with slices in the given states. */
function replaced(name: string, value: string, states: readonly string[] = []): PlanDocument {
  const plan = doc(name, states, "superseded");
  return { ...plan, text: plan.text.replace("**Status:** superseded", `**Status:** superseded\n**Replaced by:** ${value}`) };
}

test("a loop through a header line and a slice line fails the check and is unclear in the Hub", () => {
  const cases = [
    [replaced("a", "[B](b.md)"), doc("b", [to("[A](a.md)")], "superseded")],
    // Nothing was built from the second plan, so it leads on like a superseded one.
    [replaced("a", "[B](b.md)"), doc("b", [to("[A](a.md)")])],
    [replaced("a", "[B](b.md)", ["not kept"]), doc("b", [to("a/1")], "superseded")],
    [replaced("a", "[B](b.md#slice-1-step-1)"), doc("b", [to("[A](a.md)"), "proposed"])],
  ];
  for (const plans of cases) {
    const project = read(plans);
    assert.match(project.problems, /a\.md:\d+: Replaced by leads back to this plan/);
    assert.deepEqual(project.headers.map((one) => [one.problem, one.targets]), [["loop", []]]);
  }
  // Where the loop runs through both plans, neither side keeps a target.
  const both = read(cases[0] ?? []);
  assert.deepEqual(both.targets("b/1"), []);
});

test("a header line and a slice line that only swap parts of two plans are not a loop", () => {
  const cases = [
    // The second plan stays active, and its slice that went back is not the work the header names.
    [replaced("a", "[B](b.md)"), doc("b", [to("[A](a.md)"), "proposed"])],
    [replaced("a", "[B](b.md#slice-2-step-2)"), doc("b", [to("[A](a.md)"), "proposed"])],
    // A replaced plan may move work between its own slices.
    [replaced("a", "[B](b.md)", [to("Slice 2"), "not kept"]), doc("b", ["proposed"])],
  ];
  for (const plans of cases) {
    const project = read(plans);
    assert.doesNotMatch(project.problems, /leads back/);
    assert.equal(project.headers[0]?.problem, undefined);
    for (const { slice, targets } of project.replacements) assert.notEqual(targets.length, 0, slice);
  }
});

test("a header naming a slice that sends its work back to another slice is a loop on both sides", () => {
  const project = read([
    replaced("a", "[B/1](b.md#slice-1-step-1)", ["not kept"]),
    doc("b", [to("a/1"), "proposed"]),
  ]);
  assert.match(project.problems, /a\.md:\d+: Replaced by leads back to this plan/);
  assert.deepEqual(project.headers.map((one) => [one.problem, one.targets]), [["loop", []]]);
  assert.deepEqual(project.targets("b/1"), []);
});
