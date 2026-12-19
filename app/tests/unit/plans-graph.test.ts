import assert from "node:assert/strict";
import { test } from "node:test";

import { dependencyChain, dependencyGraph, nextInGraph } from "../../client/plans/graph.ts";
import { planNamed, richPlans, slice } from "./plans-fixture.ts";

/* The first three are ported from `tests/slice-view.test.mjs`, which tests the 3.x views. */

test("a plan's graph has its own links, and names what it waits for in other plans", () => {
  const graph = dependencyGraph(richPlans(), { plan: "saved-views.md", showsMerged: false });
  assert.deepEqual(graph.columns, [["saved-views/1"], ["saved-views/2"]]);
  assert.deepEqual(graph.edges, [{ from: "saved-views/1", to: "saved-views/2", merged: false }]);
  assert.deepEqual(graph.independent, ["saved-views/3", "saved-views/4"]);
  assert.deepEqual(graph.external.get("saved-views/1"), [{ ref: "release-24/1", merged: true }]);
  assert.equal(graph.hiddenPlans, 0);
});

test("over all plans, a finished plan shows only together with the merged slices", () => {
  const open = dependencyGraph(richPlans(), { plan: null, showsMerged: false });
  assert.equal(open.hiddenPlans, 1);
  const shown = new Set([...open.columns.flat(), ...open.independent]);
  assert.ok(!shown.has("legacy-done/1"));
  assert.ok(shown.has("release-24/1"), "a merged slice of an open plan stays, because others waited for it");
  const all = dependencyGraph(richPlans(), { plan: null, showsMerged: true });
  assert.equal(all.hiddenPlans, 0);
  assert.ok(all.independent.includes("legacy-done/1"));
});

test("slices that wait on each other share a column and are named, and what follows them comes after", () => {
  const plans = {
    plans: [planNamed("c.md", "Cyclic")],
    slices: [slice("c/1", "authorized", ["c/2"]), slice("c/2", "authorized", ["c/1"]), slice("c/3", "authorized", ["c/2"]), slice("c/4", "authorized", ["c/4"])],
  };
  const graph = dependencyGraph(plans, { plan: "c.md", showsMerged: false });
  assert.deepEqual(graph.cycles.map((cycle) => cycle.toSorted().join(" ")).sort(), ["c/1 c/2", "c/4"]);
  assert.deepEqual(graph.columns, [["c/1", "c/2", "c/4"], ["c/3"]]);
});

test("a long chain of slices in any order is laid out by how deep each one is", () => {
  const count = 5000;
  const slices = Array.from({ length: count }, (_, index) => slice(`long/${String(index)}`, "proposed", index + 1 < count ? [`long/${String(index + 1)}`] : []));
  const { columns } = dependencyGraph({ plans: [planNamed("long.md", "Long")], slices }, { plan: null, showsMerged: true });
  assert.equal(columns.length, count);
  assert.deepEqual([columns[0], columns.at(-1)], [[`long/${String(count - 1)}`], ["long/0"]]);
});

const edges = [
  { from: "p/1", to: "p/2", merged: true }, { from: "p/2", to: "p/3", merged: false }, { from: "p/3", to: "p/4", merged: false },
  { from: "p/1", to: "p/5", merged: true }, { from: "p/6", to: "p/7", merged: false },
];

test("a slice's chain is everything before it and after it, and nothing beside it", () => {
  const { before, after } = dependencyChain(edges, "p/2");
  assert.deepEqual([...before], ["p/1"]);
  assert.deepEqual([...after].sort(), ["p/3", "p/4"]);
  const circle = dependencyChain([{ from: "c/1", to: "c/2", merged: false }, { from: "c/2", to: "c/1", merged: false }], "c/1");
  assert.deepEqual([[...circle.before], [...circle.after]], [["c/2"], ["c/2"]]);
});

test("the arrow keys follow the links and the columns, and stop at an edge", () => {
  const graph = { columns: [["p/1", "p/6"], ["p/2", "p/5", "p/7"], ["p/3"], ["p/4"]], edges };
  const path = (from: string, ...keys: string[]) => keys.reduce<string>((ref, key) => nextInGraph(graph, ref, key) ?? ref, from);
  assert.equal(path("p/1", "ArrowRight"), "p/2", "the nearest of the slices that wait for it");
  assert.equal(path("p/5", "ArrowLeft"), "p/1");
  assert.equal(path("p/1", "ArrowDown", "ArrowRight"), "p/7");
  assert.equal(path("p/7", "ArrowUp", "ArrowUp"), "p/2");
  assert.equal(path("p/2", "End"), "p/4");
  assert.equal(path("p/4", "Home"), "p/1");
  assert.equal(nextInGraph(graph, "p/4", "ArrowRight"), null);
  assert.equal(nextInGraph(graph, "p/1", "ArrowUp"), null);
  assert.equal(nextInGraph(graph, "p/1", "Enter"), null);
  const circle = { columns: [["c/1", "c/2"]], edges: [{ from: "c/1", to: "c/2", merged: false }, { from: "c/2", to: "c/1", merged: false }] };
  assert.equal(nextInGraph(circle, "c/1", "ArrowRight"), "c/2", "a circle can be walked around");
  assert.equal(nextInGraph(circle, "c/2", "ArrowRight"), "c/1");
});
