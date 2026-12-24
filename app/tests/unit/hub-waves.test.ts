import assert from "node:assert/strict";
import { test } from "node:test";

import { dependencyWords, planWaves, waitsElsewhere } from "../../client/hub/waves.ts";
import { dependencyGraph } from "../../client/plans/graph.ts";
import { buildSliceSnapshot } from "../../server/library/index.ts";
import { sliceSchema } from "../../shared/project.ts";

function planText(slices: readonly (readonly [dependsOn: string, state?: string])[]): string {
  return ["# Plan", "**Status:** active", "## Slices", ...slices.flatMap(([dependsOn, state = "proposed"], index) => [
    `### Slice ${String(index + 1)}: Step ${String(index + 1)}`,
    [`- **Status:** ${state}`, ...(dependsOn === "" ? [] : [`- **Depends on:** ${dependsOn}`])].join("\n"),
    "Text.",
  ])].join("\n\n") + "\n";
}

/** The plans as the server reads them, so that unmet and unreadable mean what they mean in the Hub. */
function read(plans: Record<string, string>) {
  const snapshot = buildSliceSnapshot({ indexText: "# Plans\n", plans: Object.entries(plans).map(([name, text]) => ({ name, text })) });
  return {
    plans: snapshot.plans.map((plan) => ({ ...plan, state: null, startedAt: null, completedAt: null })),
    slices: snapshot.slices.map((slice) => sliceSchema.parse({ ...slice, url: null })),
    unreadable: new Map(snapshot.plans.map((plan) => [plan.name, plan.unreadableSlices])),
  };
}

function wavesOf(project: ReturnType<typeof read>, plan: string) {
  const own = project.slices.filter((slice) => slice.plan === plan);
  const graph = dependencyGraph(project, { plan, showsMerged: true });
  return { graph, own, waves: planWaves(graph, own).map((wave) => wave.map((slice) => slice.id)) };
}

test("a chain, a diamond and independent slices are put in waves by dependency depth", () => {
  const project = read({
    "chain.md": planText([[""], ["Slice 1"], ["Slice 2"]]),
    "diamond.md": planText([["Slice 3"], ["Slice 3"], [""], ["Slice 1, Slice 2"], [""]]),
  });
  assert.deepEqual(wavesOf(project, "chain.md").waves, [["1"], ["2"], ["3"]]);
  assert.deepEqual(wavesOf(project, "diamond.md").waves, [["3", "5"], ["1", "2"], ["4"]]);
  assert.deepEqual(wavesOf(read({ "apart.md": planText([[""], [""]]) }), "apart.md").waves, [["1", "2"]]);
  assert.deepEqual(wavesOf(read({ "empty.md": planText([]) }), "empty.md").waves, []);
});

test("waves are Graph's columns, with its slices without a link in the first", () => {
  const project = read({ "mixed.md": planText([[""], [""], ["Slice 2"], ["Slice 3"], ["Slice 2"], [""]]) });
  const { graph, waves } = wavesOf(project, "mixed.md");
  const ids = (refs: readonly string[]) => refs.map((ref) => ref.slice(ref.indexOf("/") + 1)).sort();
  assert.deepEqual([...waves[0] ?? []].sort(), ids([...graph.columns[0] ?? [], ...graph.independent]));
  assert.deepEqual(waves.slice(1).map((wave) => [...wave].sort()), graph.columns.slice(1).map(ids));
  assert.deepEqual(waves, [["1", "2", "6"], ["3", "5"], ["4"]]);
});

test("slices that wait on each other, or on themselves, share a wave and are named as a cycle", () => {
  const project = read({ "loop.md": planText([["Slice 2"], ["Slice 1"], ["Slice 1"]]), "self.md": planText([["Slice 1"]]) });
  const loop = wavesOf(project, "loop.md");
  assert.deepEqual(loop.waves, [["1", "2"], ["3"]]);
  assert.deepEqual(loop.graph.cycles.map((cycle) => [...cycle].sort()), [["loop/1", "loop/2"]]);
  const self = wavesOf(project, "self.md");
  assert.deepEqual(self.waves, [["1"]]);
  assert.deepEqual(self.graph.cycles, [["self/1"]]);
});

test("an unmet prerequisite outside the plan is listed, and never changes a wave", () => {
  const project = read({
    "other.md": planText([["", "merged in #1"], ["", "superseded by Slice 1"], ["", "not kept"], [""]]),
    "here.md": planText([
      [""],
      ["Slice 1, other/1, other/2, other/3, other/4, other/9, the owner's decision, Slice 8"],
      ["[the other plan](other.md#slice-4-step-4)"],
    ]),
  });
  const { own, waves, graph } = wavesOf(project, "here.md");
  assert.deepEqual(waves, [["1", "3"], ["2"]]);
  assert.deepEqual(graph.cycles, []);
  const refs = new Set(own.map((slice) => slice.ref));
  const second = own[1];
  assert.ok(second);
  assert.deepEqual(
    waitsElsewhere(second, refs).map((dependency) => [dependencyWords(dependency.text), dependency.target]),
    [["other/2", "other/2"], ["other/3", "other/3"], ["other/4", "other/4"], ["other/9", null], ["the owner's decision", null], ["Slice 8", null]],
  );
  const third = own[2];
  assert.ok(third);
  assert.deepEqual(waitsElsewhere(third, refs).map((dependency) => [dependencyWords(dependency.text), dependency.target]), [["the other plan", "other/4"]]);
});

test("a finished or dropped slice waits for nothing", () => {
  const project = read({ "done.md": planText([["free text", "merged in #2"], ["free text", "not kept"], ["free text", "superseded by Slice 1"], ["free text", "in progress"], ["free text", "authorized on Dec 23, 2026"]]) });
  const { own } = wavesOf(project, "done.md");
  assert.deepEqual(own.map((slice) => waitsElsewhere(slice, new Set()).length), [0, 0, 0, 1, 1]);
});

test("a malformed slice is left out of the grid and counted, and a dependency on it is listed", () => {
  const text = planText([[""], ["Slice 1"]]).replace("- **Status:** proposed", "- **Status:** someday");
  const project = read({ "broken.md": text });
  const { own, waves } = wavesOf(project, "broken.md");
  assert.equal(project.unreadable.get("broken.md"), 1);
  assert.deepEqual(waves, [["2"]]);
  const only = own[0];
  assert.ok(only);
  assert.deepEqual(waitsElsewhere(only, new Set([only.ref])).map((dependency) => dependency.text), ["Slice 1"]);
});

test("33 slices keep their order within a wave", () => {
  const slices = Array.from({ length: 33 }, (_, index) => [index < 11 ? "" : `Slice ${String(index - 10)}`] as const);
  const { waves } = wavesOf(read({ "big.md": planText(slices) }), "big.md");
  assert.deepEqual(waves.map((wave) => wave.length), [11, 11, 11]);
  assert.deepEqual(waves[1]?.slice(0, 3), ["12", "13", "14"]);
});
