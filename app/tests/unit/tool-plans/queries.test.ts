import { z } from "zod";
import { graphSchema } from "../../../shared/project.ts";
import { present } from "../present.ts";
import { describe, it } from "node:test";
import { readySlices, runQuery, statusSlices, headingAnchor, parsePlans, loadPlans, type PlanDocument, type PlanOptions } from "../../../server/plan-tools/index.ts";
import { buildSliceSnapshot, renderSliceBrowser, runSliceBrowser } from "../../../../tools/dashboard/slice-browser.mjs";
import { fileURLToPath } from "node:url";
import { default as assert } from "node:assert/strict";

const plan = (body: string) => `# Plan\n\n**Status:** active\n\n${body}\n`;
const slice = (title: string, status: string, ...fields: string[]) => `## ${title}\n\n${[`Status: ${status}`, ...fields].map((field) => `- **${field.replace(": ", ":** ")}`).join("\n")}\n`;
const doc = (name: string, ...slices: string[]) => ({ name, text: plan(slices.join("\n")) });
/** The pilot's `Parity` field, declared the way a "Slice fields" section would. */
const parity: PlanOptions = { fields: { Parity: { pattern: /^[A-Z]{1,2}\d+$/ } } };
const infos = (...docs: PlanDocument[]) => parsePlans(docs);
const readyIds = (...docs: PlanDocument[]) => readySlices(infos(...docs), false).map((row) => `${row.plan}:${row.slice.id}`);
const rowSchema = z.array(z.looseObject({
  plan: z.string(), id: z.string(), ref: z.string(),
  fields: z.record(z.string(), z.array(z.string())),
  reasons: z.array(z.string()).optional(), ready: z.boolean().optional(),
}));

function rowsFrom(stdout: string) {
  const data: unknown = JSON.parse(stdout);
  return rowSchema.parse(data);
}

const ids = (rows: ReturnType<typeof statusSlices>) => rows?.map((row) => `${row.plan}:${row.slice.id}`);

void describe("heading anchors", () => {
  it("lowercases, drops punctuation, and turns spaces into hyphens", () => {
    assert.equal(headingAnchor("Slice 4 — A stale tab"), "slice-4--a-stale-tab");
    assert.equal(headingAnchor("Slice 2: Query commands"), "slice-2-query-commands");
    assert.equal(headingAnchor("Under_score (and) `code`"), "under_score-and-code");
  });

  it("numbers repeated headings the way GitHub does", () => {
    const [info] = infos(doc("a.md", slice("Slice 1: Same", "proposed"), slice("Slice 1: Same", "proposed")));
    assert.deepEqual(
      present(info).slices.map((s) => s.anchor),
      ["slice-1-same", "slice-1-same-1"],
    );
  });
});

void describe("parsePlans", () => {
  it("reads the plan state and each slice state with its fields", () => {
    const [info] = parsePlans(
      [
        doc(
          "a.md",
          slice("Slice 1: One", "proposed"),
          slice("Slice 2: Two", "authorized on Dec 11, 2026", "Depends on: Slice 1, [Other](b.md#slice-1-x)", "Gates: mockup review", "Parity: M12, K3", "Merge: on green"),
          slice("Slice 3: Three", "in progress"),
          slice("Slice 4: Four", "merged in #159 and #164"),
          slice("Slice 5: Five", "not kept"),
          slice("Slice 6: Six", "superseded by [Other](b.md#slice-1-x)"),
        ),
      ],
      parity,
    );
    assert.equal(present(info).name, "a.md");
    assert.equal(present(info).state, "active");
    const [one, two, three, four, five, six] = present(info).slices;
    assert.deepEqual(one, {
      id: "1",
      ref: "a/1",
      heading: "Slice 1: One",
      anchor: "slice-1-one",
      line: 7,
      state: "proposed",
      authorizedOn: null,
      prs: [],
      dependsOn: [],
      gates: null,
      fields: {},
      merge: null,
    });
    assert.equal(present(two).state, "authorized");
    assert.equal(present(two).authorizedOn, "Dec 11, 2026");
    assert.deepEqual(present(two).dependsOn, ["Slice 1", "[Other](b.md#slice-1-x)"]);
    assert.equal(present(two).gates, "mockup review");
    assert.deepEqual(present(two).fields, { Parity: ["M12", "K3"] });
    assert.equal(present(two).merge, "on green");
    assert.equal(present(three).state, "in progress");
    assert.equal(present(four).state, "merged");
    assert.deepEqual(present(four).prs, [159, 164]);
    assert.equal(present(five).state, "not kept");
    assert.equal(present(six).state, "superseded");
  });

  it("reads configured fields as lists under fields, and leaves out those a slice does not give", () => {
    const options = { fields: { Area: { pattern: /^[A-Z]{1,2}\d+$/ }, Other: {} } };
    const [info] = parsePlans([doc("a.md", slice("Slice 1: One", "proposed", "Area: M12, K3 and AD1"), slice("Slice 2: Two", "proposed"))], options);
    assert.deepEqual(present(present(info).slices[0]).fields, { Area: ["M12", "K3", "AD1"] });
    assert.deepEqual(present(present(info).slices[1]).fields, {});
  });
});

void describe("statusSlices", () => {
  const docs = [doc("a.md", slice("Slice 1: One", "merged in #1"), slice("Slice 2: Two", "proposed")), doc("b.md", slice("Slice 1: B", "proposed"))];

  it("lists every slice of every plan in file order", () => {
    assert.deepEqual(ids(statusSlices(infos(...docs), undefined)), ["a.md:1", "a.md:2", "b.md:1"]);
  });

  it("selects one slice by ref and returns undefined for an unknown ref", () => {
    assert.deepEqual(present(statusSlices(infos(...docs), "a/2")).map((row) => row.slice.ref), ["a/2"]);
    assert.equal(statusSlices(infos(...docs), "a/9"), undefined);
    assert.equal(statusSlices(infos(...docs), "c/1"), undefined);
  });

  it("filters by plan name with or without .md and returns undefined for an unknown plan", () => {
    assert.deepEqual(present(statusSlices(infos(...docs), "b")).map((row) => row.plan), ["b.md"]);
    assert.equal(present(statusSlices(infos(...docs), "a.md")).length, 2);
    assert.equal(statusSlices(infos(...docs), "nope"), undefined);
  });
});

void describe("ready", () => {
  const auth = "authorized on Dec 11, 2026";

  it("includes an authorized slice with no dependencies", () => {
    assert.deepEqual(readyIds(doc("a.md", slice("Slice 1: One", auth))), ["a.md:1"]);
  });

  it("requires a same-plan dependency to be merged", () => {
    const merged = doc("a.md", slice("Slice 1: One", "merged in #1"), slice("Slice 2: Two", auth, "Depends on: Slice 1"));
    const open = doc("a.md", slice("Slice 1: One", "in progress"), slice("Slice 2: Two", auth, "Depends on: Slice 1"));
    assert.deepEqual(readyIds(merged), ["a.md:2"]);
    assert.deepEqual(readyIds(open), []);
  });

  it("resolves a cross-plan link by anchor", () => {
    const user = doc("a.md", slice("Slice 1: One", auth, "Depends on: [B one](b.md#slice-1-b)"));
    assert.deepEqual(readyIds(user, doc("b.md", slice("Slice 1: B", "merged in #4"))), ["a.md:1"]);
    assert.deepEqual(readyIds(user, doc("b.md", slice("Slice 1: B", "proposed"))), []);
  });

  it("resolves a bare ref to a merged slice, in this or another plan", () => {
    const user = doc("a.md", slice("Slice 1: One", auth, "Depends on: b/1"), slice("Slice 2: Two", auth, "Depends on: a/3"), slice("Slice 3: Three", "merged in #2"));
    assert.deepEqual(readyIds(user, doc("b.md", slice("Slice 1: B", "merged in #4"))), ["a.md:1", "a.md:2"]);
    assert.deepEqual(readyIds(user, doc("b.md", slice("Slice 1: B", "proposed"))), ["a.md:2"]);
  });

  it("leaves a link without an anchor, an unknown anchor, and free text unresolved", () => {
    const b = doc("b.md", slice("Slice 1: B", "merged in #4"));
    for (const item of ["[B](b.md)", "[B](b.md#nope)", "the vendor confirms"]) {
      const user = doc("a.md", slice("Slice 1: One", auth, `Depends on: ${item}`));
      assert.deepEqual(readyIds(user, b), [], item);
    }
  });

  it("excludes a slice with gates", () => {
    assert.deepEqual(readyIds(doc("a.md", slice("Slice 1: One", auth, "Gates: mockup review"))), []);
  });

  it("excludes states other than authorized", () => {
    for (const state of ["proposed", "in progress", "merged in #1", "not kept", "superseded by Slice 3"]) {
      assert.deepEqual(readyIds(doc("a.md", slice("Slice 1: One", state))), [], state);
    }
  });

  it("with all, lists authorized slices with their reasons and resolution", () => {
    const rows = readySlices(
      infos(doc("a.md", slice("Slice 1: One", "proposed"), slice("Slice 2: Two", auth, "Depends on: Slice 1, an external call", "Gates: review"), slice("Slice 3: Three", auth))),
      true,
    );
    assert.deepEqual(
      rows.map((row) => [row.slice.id, row.ready, row.reasons]),
      [
        ["2", false, ["gates: review", "waits on: Slice 1", "waits on: an external call"]],
        ["3", true, []],
      ],
    );
    assert.deepEqual(present(rows[0]).dependsOn, [
      { text: "Slice 1", resolved: false },
      { text: "an external call", resolved: false },
    ]);
  });
});

void describe("runQuery", () => {
  const index = "| Plan |\n| --- |\n| [A](plans/a.md) |\n| [B](plans/b.md) |\n";
  const docs = [
    doc("a.md", slice("Slice 1: One", "merged in #1"), slice("Slice 2: Two", "authorized on Dec 11, 2026", "Depends on: Slice 1, call the vendor", "Gates: review", "Parity: M12, K3")),
    doc("b.md", slice("Slice 1: B", "authorized on Dec 11, 2026")),
  ];
  const run = (args: readonly string[], plans = docs, indexText = index, options = parity) => runQuery(args, indexText, plans, options);

  it("prints status lines, with gates and waits on", () => {
    const result = run(["status"]);
    assert.equal(result.code, 0);
    assert.deepEqual(result.stdout.split("\n"), [
      "a/1  merged in #1",
      "a/2  authorized on Dec 11, 2026  gates: review  waits on: call the vendor",
      "b/1  authorized on Dec 11, 2026",
    ]);
  });

  it("filters status by plan", () => {
    assert.equal(run(["status", "b"]).stdout, "b/1  authorized on Dec 11, 2026");
  });

  it("prints one slice for a ref, as text or JSON", () => {
    assert.equal(run(["status", "a/2"]).stdout, "a/2  authorized on Dec 11, 2026  gates: review  waits on: call the vendor");
    const rows = rowsFrom(run(["status", "a/1", "--json"]).stdout);
    assert.equal(rows.length, 1);
    assert.equal(present(rows[0]).plan, "a.md");
    assert.equal(present(rows[0]).id, "1");
    assert.equal(present(rows[0]).ref, "a/1");
  });

  it("resolves a filtered plan's cross-plan dependencies against all plans", () => {
    const plans = [doc("a.md", slice("Slice 1: One", "proposed", "Depends on: [B](b.md#slice-1-b)")), doc("b.md", slice("Slice 1: B", "merged in #4"))];
    assert.equal(run(["status", "a"], plans, "| [A](plans/a.md) |\n| [B](plans/b.md) |\n").stdout, "a/1  proposed");
  });

  it("prints JSON with the documented fields", () => {
    const rows = rowsFrom(run(["ready", "--all", "--json"]).stdout);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], {
      plan: "a.md",
      id: "2",
      ref: "a/2",
      heading: "Slice 2: Two",
      anchor: "slice-2-two",
      path: "docs/plans/a.md",
      line: 11,
      state: "authorized",
      authorizedOn: "Dec 11, 2026",
      prs: [],
      dependsOn: [
        { text: "Slice 1", resolved: true },
        { text: "call the vendor", resolved: false },
      ],
      gates: "review",
      fields: { Parity: ["M12", "K3"] },
      merge: null,
      ready: false,
      reasons: ["gates: review", "waits on: call the vendor"],
    });
    assert.equal(present(rows[1]).plan, "b.md");
    assert.equal(present(rows[1]).ready, true);
    assert.deepEqual(present(rows[1]).reasons, []);
    const status = rowsFrom(run(["status", "--json"]).stdout);
    assert.equal(status.length, 3);
    assert.ok(!JSON.stringify(status).includes('"ready"'));
    assert.ok(!JSON.stringify(status).includes('"parity"'));
    assert.deepEqual(present(rows[1]).fields, {});
  });

  it("reports configured fields under fields in JSON", () => {
    const plans = [doc("a.md", slice("Slice 1: One", "authorized on Dec 11, 2026", "Area: M12, K3"))];
    const result = run(["ready", "--json"], plans, "| [A](plans/a.md) |\n", { fields: { Area: { pattern: /^[A-Z]\d+$/ } } });
    assert.equal(result.code, 0);
    assert.deepEqual(present(rowsFrom(result.stdout)[0]).fields, { Area: ["M12", "K3"] });
  });

  it("lists only ready slices, or says none are", () => {
    assert.equal(run(["ready"]).stdout, "b/1  authorized on Dec 11, 2026");
    const none = run(["ready"], [doc("a.md", slice("Slice 1: One", "proposed"))], "| [A](plans/a.md) |\n");
    assert.equal(none.code, 0);
    assert.equal(none.stdout, "No slices are ready.");
    assert.equal(run(["ready", "--json"], [doc("a.md", slice("Slice 1: One", "proposed"))], "| [A](plans/a.md) |\n").stdout, "[]");
  });

  it("names the unknown plan or slice", () => {
    assert.ok(run(["status", "a/9"]).stderr.includes("Unknown slice: a/9."));
    assert.ok(run(["status", "nope"]).stderr.includes("Unknown plan: nope."));
  });

  it("prints usage and exits 2 for an unknown command, plan, or flag", () => {
    for (const args of [[], ["bogus"], ["status", "nope"], ["status", "a/9"], ["status", "--all"], ["ready", "a"], ["ready", "--bogus"]]) {
      const result = run(args);
      assert.equal(result.code, 2, args.join(" "));
      assert.ok(result.stderr.includes("Usage:"), args.join(" "));
    }
  });

  it("refuses to answer when the plans fail the check", () => {
    const result = run(["status"], [doc("a.md", "## Slice 1: One\n\n- **Status:** Merged.\n")], "| [A](plans/a.md) |\n");
    assert.equal(result.code, 1);
    assert.ok(result.stderr.includes("Run upshot plans check first"));
    assert.equal(result.stdout, "");
  });
});

it("the dashboard can identify dependency targets without changing status JSON", () => {
  const plans = infos(
    doc("a.md", slice("Slice 1: A", "merged in #38")),
    doc("b.md",
      slice("Slice 1: B", "authorized on Dec 15, 2026", "Depends on: [A](./a.md#slice-1-a)"),
      slice("Slice 2: C", "authorized on Dec 15, 2026", "Depends on: Slice 1 and missing/1"),
    ),
  );
  const rows = statusSlices(plans, undefined, { dependencyTargets: true });
  assert.deepEqual(present(present(rows)[1]).dependsOn.map(({ target, resolved }) => [target, resolved]), [["a/1", true]]);
  assert.deepEqual(present(present(rows)[2]).dependsOn.map(({ target, resolved }) => [target, resolved]), [["b/1", false], [null, false]]);
});

const snapshotSchema = z.looseObject({
  graph: graphSchema, problems: z.array(z.string()),
  slices: z.array(z.looseObject({
    ref: z.string(), state: z.string(), ready: z.boolean(), title: z.string(),
    dependsOn: z.array(z.object({ target: z.string().nullable(), resolved: z.boolean() })),
    prs: z.array(z.object({ url: z.string().nullable() })),
    planUrl: z.string().nullable(), gates: z.string().nullable(),
  })),
});

function snapshotOf(loaded: { indexText: string; plans: PlanDocument[] }, options?: { githubRepo: string }) {
  const snapshot: unknown = buildSliceSnapshot(loaded, options);
  return snapshotSchema.parse(snapshot);
}

void describe("slice browser snapshot", () => {
  const fixture = fileURLToPath(new URL("../../../../tests/fixtures/slice-browser", import.meta.url));
  const config = { githubRepo: "sample-project/atlas" };
  const auth = "authorized on Dec 15, 2026";
  const build = (...plans: PlanDocument[]) => snapshotOf({
    indexText: "# Plans\n\n| Plan | Details |\n| --- | --- |\n" +
      plans.map(({ name }) => "| [Plan](plans/" + name + ") | Test |").join("\n"),
    plans,
  });

  it("keeps all nine slices, preserves plan identity, and follows B2 to B1 to A1", () => {
    const loaded = loadPlans(fixture);
    assert.equal(loaded.error, undefined);
    const snapshot = snapshotOf({ indexText: present(loaded.indexText), plans: present(loaded.plans) }, config);
    const ids = snapshot.slices.map(({ ref }) => ref).sort();
    const { columns, independent } = snapshot.graph;
    assert.equal(ids.length, 9);
    assert.deepEqual([...columns.flat(), ...independent].sort(), ids);
    assert.deepEqual(snapshot.problems, []);
    const lookup = new Map(snapshot.slices.map((slice) => [slice.ref, slice]));
    const b2 = present(lookup.get("saved-workspaces/2"));
    const b1 = present(lookup.get(present(present(b2.dependsOn[0]).target)));
    const a1 = present(lookup.get(present(present(b1.dependsOn[0]).target)));
    assert.equal(b2.state, "authorized");
    assert.equal(b2.ready, false);
    assert.equal(b1.ref, "saved-workspaces/1");
    assert.equal(b1.ready, true);
    assert.equal(a1.ref, "release-24/1");
    assert.equal(a1.planUrl, "https://github.com/sample-project/atlas/blob/HEAD/docs/plans/release-24.md#slice-1-search-index");
    assert.equal(present(a1.prs[0]).url, "https://github.com/sample-project/atlas/pull/38");

    const merged = present(loaded.plans).map(({ name, text }) => ({
      name, text: name === "saved-workspaces.md" ? text.replace("authorized on Dec 15, 2026", "merged in #40") : text,
    }));
    const updated = snapshotOf({ indexText: present(loaded.indexText), plans: merged });
    const b3 = present(updated.slices.find(({ ref }) => ref === "saved-workspaces/3"));
    assert.equal(b3.state, "proposed");
    assert.equal(present(b3.dependsOn[0]).resolved, true);
    assert.equal(b3.ready, false);
    assert.equal(present(updated.slices.find(({ ref }) => ref === b2.ref)).ready, true);
  });

  it("surfaces missing plans, gates, cycles and historical states", () => {
    const snapshot = build(doc("a.md",
      slice("Slice 1: Circular", auth, "Depends on: Slice 2"),
      slice("Slice 2: Circular", "in progress", "Depends on: Slice 1"),
      slice("Slice 3: Missing", auth, "Depends on: [Missing](missing.md#slice-1)"),
      slice("Slice 4: Gated", auth, "Gates: design review"),
      slice("Slice 5: Kept in history", "not kept"),
      slice("Slice 6: Replaced", "superseded by Slice 5"),
      slice("Slice 7: Self edge", auth, "Depends on: Slice 7"),
    ));
    assert.deepEqual(snapshot.graph.cycles.map((cycle) => cycle.toSorted()).toSorted(), [["a/1", "a/2"], ["a/7"]]);
    assert.equal(present(present(snapshot.slices[2]).dependsOn[0]).target, null);
    assert.match(snapshot.problems.join("\n"), /missing\.md/);
    assert.equal(present(snapshot.slices[3]).gates, "design review");
    assert.equal(snapshot.slices.some(({ ready }) => ready), false);
    assert.deepEqual(snapshot.slices.slice(4, 6).map(({ state }) => state), ["not kept", "superseded"]);
  });

  it("lays out a large graph iteratively and handles an empty project", () => {
    const size = 1500;
    const chain = Array.from({ length: size }, (_, i) => slice("Slice " + String(i + 1) + ": Chain", "proposed", ...(i ? ["Depends on: Slice " + String(i)] : [])));
    const snapshot = build(doc("large.md", ...chain));
    assert.equal(snapshot.graph.columns.length, size);
    assert.deepEqual(snapshot.graph.columns.at(-1), ["large/" + String(size)]);
    assert.equal(snapshot.graph.edges.length, size - 1);
    assert.deepEqual(build().slices, []);
  });

  it("renders a self-contained screen and keeps plan text inert", () => {
    const scriptText = '</script><script>throw Error("script ran")</script>';
    const snapshot = build(doc("a.md", slice("Slice 1: " + scriptText, "proposed")));
    const html = renderSliceBrowser(snapshot);
    const payload = present(/<script type="application\/json" id="slice-snapshot">([^<]*)<\/script>/.exec(html))[1];
    assert.equal(present(snapshotSchema.parse(JSON.parse(present(payload))).slices[0]).title, scriptText);
    assert.equal(html.includes(scriptText), false);
    assert.equal(runSliceBrowser(["--github-repo", "javascript:alert(1)"], fixture).code, 2);
    assert.equal(runSliceBrowser(["--project", "Atlas"], fixture).code, 0);
  });
});
