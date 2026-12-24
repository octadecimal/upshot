import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { describeReplacement } from "../../client/hub/replacement-model.ts";
import { resolveReplacements } from "../../server/builder/hub-replacements.ts";
import { parsePlans, type PlanDocument } from "../../server/plan-tools/index.ts";
import { buildSliceSnapshot } from "../../server/library/index.ts";
import { planStateSchema } from "../../shared/plan.ts";
import { sliceSchema } from "../../shared/project.ts";

function doc(name: string, states: readonly string[], state = "active"): PlanDocument {
  const slices = states.map((status, index) => `### Slice ${String(index + 1)}: Step ${String(index + 1)}\n\n- **Status:** ${status}\n\nText.`);
  return { name: `${name}.md`, text: [`# ${name}`, `**Status:** ${state}`, "## Slices", ...slices].join("\n\n") + "\n" };
}

/** A slice whose field list does not parse. */
const MALFORMED = "somehow";

function read(plans: readonly PlanDocument[]) {
  const replacements = resolveReplacements(parsePlans(plans));
  const snapshot = buildSliceSnapshot({ indexText: "# Plans\n", plans: [...plans] });
  const slices = snapshot.slices.map((slice) => sliceSchema.parse({ ...slice, url: null }));
  const outcome = (name: string) => {
    const plan = snapshot.plans.find((one) => one.name === `${name}.md`);
    assert.ok(plan);
    return describeReplacement({ ...plan, state: planStateSchema.nullable().parse(plan.state) }, slices, replacements);
  };
  const targets = (ref: string) => replacements.find((one) => one.slice === ref)?.targets.map((target) => target.slice ?? target.plan);
  return { replacements, outcome, targets };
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
