import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { headingAnchor, parsePlans } from "../tools/plans/plan-status.mjs";
import { readySlices, runQuery, statusSlices } from "../tools/plans/plan-queries.mjs";

const plan = (body) => `# Plan\n\n**Status:** active\n\n${body}\n`;
const slice = (title, status, ...fields) => `## ${title}\n\n${[`Status: ${status}`, ...fields].map((field) => `- **${field.replace(": ", ":** ")}`).join("\n")}\n`;
const doc = (name, ...slices) => ({ name, text: plan(slices.join("\n")) });
/** The pilot's `Parity` field, declared the way a "Slice fields" section would. */
const parity = { fields: { Parity: { pattern: /^[A-Z]{1,2}\d+$/ } } };
const infos = (...docs) => parsePlans(docs);
const readyIds = (...docs) => readySlices(infos(...docs), false).map((row) => `${row.plan}:${row.slice.id}`);
const ids = (rows) => rows?.map((row) => `${row.plan}:${row.slice.id}`);

describe("heading anchors", () => {
  it("lowercases, drops punctuation, and turns spaces into hyphens", () => {
    assert.equal(headingAnchor("Slice 4 — A stale tab"), "slice-4--a-stale-tab");
    assert.equal(headingAnchor("Slice 2: Query commands"), "slice-2-query-commands");
    assert.equal(headingAnchor("Under_score (and) `code`"), "under_score-and-code");
  });

  it("numbers repeated headings the way GitHub does", () => {
    const [info] = infos(doc("a.md", slice("Slice 1: Same", "proposed"), slice("Slice 1: Same", "proposed")));
    assert.deepEqual(
      info.slices.map((s) => s.anchor),
      ["slice-1-same", "slice-1-same-1"],
    );
  });
});

describe("parsePlans", () => {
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
    assert.equal(info.name, "a.md");
    assert.equal(info.state, "active");
    const [one, two, three, four, five, six] = info.slices;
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
    assert.equal(two.state, "authorized");
    assert.equal(two.authorizedOn, "Dec 11, 2026");
    assert.deepEqual(two.dependsOn, ["Slice 1", "[Other](b.md#slice-1-x)"]);
    assert.equal(two.gates, "mockup review");
    assert.deepEqual(two.fields, { Parity: ["M12", "K3"] });
    assert.equal(two.merge, "on green");
    assert.equal(three.state, "in progress");
    assert.equal(four.state, "merged");
    assert.deepEqual(four.prs, [159, 164]);
    assert.equal(five.state, "not kept");
    assert.equal(six.state, "superseded");
  });

  it("reads configured fields as lists under fields, and leaves out those a slice does not give", () => {
    const options = { fields: { Area: { pattern: /^[A-Z]{1,2}\d+$/ }, Other: {} } };
    const [info] = parsePlans([doc("a.md", slice("Slice 1: One", "proposed", "Area: M12, K3 and AD1"), slice("Slice 2: Two", "proposed"))], options);
    assert.deepEqual(info.slices[0].fields, { Area: ["M12", "K3", "AD1"] });
    assert.deepEqual(info.slices[1].fields, {});
  });
});

describe("statusSlices", () => {
  const docs = [doc("a.md", slice("Slice 1: One", "merged in #1"), slice("Slice 2: Two", "proposed")), doc("b.md", slice("Slice 1: B", "proposed"))];

  it("lists every slice of every plan in file order", () => {
    assert.deepEqual(ids(statusSlices(infos(...docs), undefined)), ["a.md:1", "a.md:2", "b.md:1"]);
  });

  it("selects one slice by ref and returns undefined for an unknown ref", () => {
    assert.deepEqual(statusSlices(infos(...docs), "a/2").map((row) => row.slice.ref), ["a/2"]);
    assert.equal(statusSlices(infos(...docs), "a/9"), undefined);
    assert.equal(statusSlices(infos(...docs), "c/1"), undefined);
  });

  it("filters by plan name with or without .md and returns undefined for an unknown plan", () => {
    assert.deepEqual(statusSlices(infos(...docs), "b").map((row) => row.plan), ["b.md"]);
    assert.equal(statusSlices(infos(...docs), "a.md").length, 2);
    assert.equal(statusSlices(infos(...docs), "nope"), undefined);
  });
});

describe("ready", () => {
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
    assert.deepEqual(rows[0].dependsOn, [
      { text: "Slice 1", resolved: false },
      { text: "an external call", resolved: false },
    ]);
  });
});

describe("runQuery", () => {
  const index = "| Plan |\n| --- |\n| [A](plans/a.md) |\n| [B](plans/b.md) |\n";
  const docs = [
    doc("a.md", slice("Slice 1: One", "merged in #1"), slice("Slice 2: Two", "authorized on Dec 11, 2026", "Depends on: Slice 1, call the vendor", "Gates: review", "Parity: M12, K3")),
    doc("b.md", slice("Slice 1: B", "authorized on Dec 11, 2026")),
  ];
  const run = (args, plans = docs, indexText = index, options = parity) => runQuery(args, indexText, plans, options);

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
    const rows = JSON.parse(run(["status", "a/1", "--json"]).stdout);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].plan, "a.md");
    assert.equal(rows[0].id, "1");
    assert.equal(rows[0].ref, "a/1");
  });

  it("resolves a filtered plan's cross-plan dependencies against all plans", () => {
    const plans = [doc("a.md", slice("Slice 1: One", "proposed", "Depends on: [B](b.md#slice-1-b)")), doc("b.md", slice("Slice 1: B", "merged in #4"))];
    assert.equal(run(["status", "a"], plans, "| [A](plans/a.md) |\n| [B](plans/b.md) |\n").stdout, "a/1  proposed");
  });

  it("prints JSON with the documented fields", () => {
    const rows = JSON.parse(run(["ready", "--all", "--json"]).stdout);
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
    assert.equal(rows[1].plan, "b.md");
    assert.equal(rows[1].ready, true);
    assert.deepEqual(rows[1].reasons, []);
    const status = JSON.parse(run(["status", "--json"]).stdout);
    assert.equal(status.length, 3);
    assert.ok(!JSON.stringify(status).includes('"ready"'));
    assert.ok(!JSON.stringify(status).includes('"parity"'));
    assert.deepEqual(rows[1].fields, {});
  });

  it("reports configured fields under fields in JSON", () => {
    const plans = [doc("a.md", slice("Slice 1: One", "authorized on Dec 11, 2026", "Area: M12, K3"))];
    const result = run(["ready", "--json"], plans, "| [A](plans/a.md) |\n", { fields: { Area: { pattern: /^[A-Z]\d+$/ } } });
    assert.equal(result.code, 0);
    assert.deepEqual(JSON.parse(result.stdout)[0].fields, { Area: ["M12", "K3"] });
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
    assert.ok(result.stderr.includes("Run waypoint plans check first"));
    assert.equal(result.stdout, "");
  });
});
