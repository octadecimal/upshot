import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkPlanDocs, indexProblems, planProblems } from "../tools/plans/plan-status.mjs";

const path = "docs/plans/x.md";
const names = new Set(["x.md", "other.md"]);
const plan = (body, status = "**Status:** active") => `# Plan\n\n${status}\n\n${body}\n`;
const problems = (body, options) => planProblems(path, plan(body), names, options);
/** A slice section whose field list holds the given items, written as "Name: value". */
const section = (title, ...items) => `## ${title}\n\n${items.map((item) => `- **${item.replace(": ", ":** ")}`).join("\n")}\n`;
const FORMAT = "Expected a field list directly under the heading: - **Status:**";
/** The pilot's `Parity` field, declared the way a "Slice fields" section would. */
const parity = { Parity: { pattern: /^[A-Z]{1,2}\d+$/ } };
const matches = (value, pattern) => assert.match(value, pattern);

describe("plan status line", () => {
  for (const state of ["proposed", "active", "complete", "superseded"]) {
    it(`accepts ${state} alone on the line`, () => {
      assert.deepEqual(planProblems(path, plan("", `**Status:** ${state}`), names), []);
    });
  }

  it("accepts an explanation in its own paragraph", () => {
    assert.deepEqual(planProblems(path, plan("", "**Status:** active\n\nProposed on Dec 12, 2026."), names), []);
  });

  it("rejects other words, capitals, trailing text, and a period", () => {
    for (const status of ["**Status:** Proposed", "**Status:** proposed on Dec 12, 2026", "**Status:** done", "**Status:** active.", "**Status:** active; see below"]) {
      const found = planProblems(path, plan("", status), names);
      assert.equal(found.length, 1, status);
      matches(found[0], /^docs\/plans\/x\.md:3: .*proposed \| active \| complete \| superseded/);
    }
  });

  it("rejects the old Status line and shows the new form", () => {
    const found = planProblems(path, plan("", "Status: active. Some explanation."), names);
    assert.equal(found.length, 1);
    matches(found[0], /^docs\/plans\/x\.md:3: .*old Status line.*\*\*Status:\*\* <proposed/);
  });

  it("requires the line within ten lines after the heading", () => {
    const missing = planProblems(path, "# Plan\n\nNo status here.\n", names);
    assert.equal(missing.length, 1);
    matches(missing[0], /^docs\/plans\/x\.md:1: .*Status:/);
    const late = `# Plan\n${"\n".repeat(10)}**Status:** active\n`;
    assert.equal(planProblems(path, late, names).length, 1);
  });
});

describe("slice field lists", () => {
  for (const status of [
    "proposed",
    "authorized on Dec 11, 2026",
    "in progress",
    "merged in #141",
    "merged in #159 and #164",
    "merged in #1, #2, and #3",
    "not kept",
    "superseded by [Other](other.md#a)",
    "superseded by Slice 4 of the other plan",
  ]) {
    it(`accepts ${status}`, () => {
      assert.deepEqual(problems(section("Slice 1: One", `Status: ${status}`)), []);
    });
  }

  it("accepts prose in its own paragraph after the list", () => {
    assert.deepEqual(problems(`${section("Slice 1: One", "Status: merged in #2")}\nFollowed up in Slice 2. Gates: not a field here.\n`), []);
  });

  it("rejects an unknown or misspelled state and names the slice and expected format", () => {
    for (const status of ["Merged in #2", "implemented in #2", "proposed.", "authorized on December 11, 2026", "authorized on Dec 11 2026", "authorized on Dec 11, 2026."]) {
      const found = problems(section("Slice 7: Seven", `Status: ${status}`));
      assert.equal(found.length, 1, status);
      matches(found[0], /^docs\/plans\/x\.md:7: /);
      assert.ok(found[0].includes('"7"'));
      assert.ok(found[0].includes(FORMAT));
    }
  });

  it("names the plan, the slice, and the format for a malformed status line", () => {
    const found = problems(section("Slice 7: Seven", "Status: done"));
    assert.equal(found.length, 1);
    matches(found[0], /^docs\/plans\/x\.md:7: Slice "7" has a malformed field list: /);
    assert.ok(found[0].includes("<proposed | authorized on Mon D, YYYY | in progress | merged in #N | not kept | superseded by"));
    assert.ok(found[0].includes("- **Merge:** <on green | after testing>"));
  });

  it("rejects a merged slice with no PR", () => {
    const found = problems(section("Slice 1: One", "Status: merged"));
    assert.equal(found.length, 1);
    matches(found[0], /merged.*PR/);
  });

  it("rejects superseded with nothing named", () => {
    assert.equal(problems("## Slice 1: One\n\n- **Status:** superseded by \n").length, 1);
  });

  it("rejects the old Status line and shows the new form", () => {
    for (const status of ["Status: proposed.", "Status: proposed. Gates: a decision."]) {
      const found = problems(`## Slice 3: Three\n\n${status}\n`);
      assert.equal(found.length, 1, status);
      matches(found[0], /^docs\/plans\/x\.md:7: .*"3".*old Status line/);
      assert.ok(found[0].includes(FORMAT));
    }
  });

  it("reads fields in any order, with commas, links, and periods in values", () => {
    assert.deepEqual(
      problems(
        `${section("Slice 1: One", "Status: proposed")}\n${section("Slice 2: Two", "Status: proposed", "Gates: a decision, then a [mockup](other.md#m). v1.2 ships first", "Depends on: Slice 1")}`,
      ),
      [],
    );
  });

  it("reads a configured Parity field alongside the others, in any order", () => {
    assert.deepEqual(
      problems(
        `${section("Slice 1: One", "Status: proposed")}\n${section("Slice 2: Two", "Status: proposed", "Parity: M12, H5 and AD1", "Gates: a decision, then a [mockup](other.md#m). v1.2 ships first", "Depends on: Slice 1")}`,
        { fields: parity },
      ),
      [],
    );
  });

  it("joins indented continuation lines onto their item", () => {
    const wrapped = "## Slice 1: One\n\n- **Status:** proposed\n- **Depends on:** [Other plan](other.md#a),\n  [Another](other.md#b)\n- **Gates:** mockup\n  review\n";
    assert.deepEqual(problems(wrapped), []);
    const found = problems(wrapped.replace("other.md#b", "gone.md#b"));
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("gone.md"));
  });

  it("accepts a Merge policy of on green or after testing, and nothing else", () => {
    assert.deepEqual(problems(section("Slice 1: One", "Status: authorized on Dec 13, 2026", "Merge: on green")), []);
    assert.deepEqual(problems(section("Slice 1: One", "Status: proposed", "Merge: after testing", "Depends on: Slice 1")), []);
    const found = problems(section("Slice 1: One", "Status: proposed", "Merge: when ready"));
    assert.equal(found.length, 1);
    assert.ok(found[0].includes('Merge must be "on green" or "after testing"'));
  });

  it("rejects a field given twice", () => {
    const found = problems(section("Slice 1: One", "Status: proposed", "Gates: a", "Gates: b"));
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("Gates"));
  });

  it("rejects an unknown field and an item that is not a field", () => {
    const unknown = problems(section("Slice 1: One", "Status: proposed", "Owner: me"));
    assert.equal(unknown.length, 1);
    assert.ok(unknown[0].includes("Owner"));
    const other = problems("## Slice 1: One\n\n- **Status:** proposed\n- something else\n");
    assert.equal(other.length, 1);
    assert.ok(other[0].includes("something else"));
  });

  it("rejects an empty field and a Status that is not first", () => {
    assert.equal(problems("## Slice 1: One\n\n- **Status:** proposed\n- **Gates:**\n").length, 1);
    assert.equal(problems("## Slice 1: One\n\n- **Status:** proposed\n- **Status:** proposed\n").length, 1);
  });

  it("rejects prose directly after the list, with no blank line", () => {
    const found = problems("## Slice 1: One\n\n- **Status:** proposed\nSome prose.\n");
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("blank line"));
  });

  for (const item of ["- scope item", "* scope item", "+ scope item", "1. scope item"]) {
    it(`rejects a list right after the field list: ${item}`, () => {
      const found = problems(`## Slice 1: One\n\n- **Status:** proposed\n\n${item}\n`);
      assert.equal(found.length, 1);
      assert.ok(found[0].includes("lead-in"));
    });
  }

  it("accepts a lead-in sentence before a list", () => {
    assert.deepEqual(problems("## Slice 1: One\n\n- **Status:** proposed\n\nThe slice covers:\n\n- scope item\n"), []);
  });
});

describe("extra slice fields", () => {
  const area = { Area: { pattern: /^[A-Z]{1,2}\d+$/ } };

  it("rejects Parity, which no project configured, and shows the fields it does accept", () => {
    const found = problems(section("Slice 1: One", "Status: proposed", "Parity: M12, H5"));
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("Parity is not a field"));
    assert.ok(found[0].includes("fields are Status, Merge, Depends on, and Gates"));
    assert.ok(found[0].includes(FORMAT));
    assert.ok(!found[0].includes("Parity:**"));
  });

  it("accepts a configured field as a list whose items match its pattern", () => {
    assert.deepEqual(problems(section("Slice 1: One", "Status: proposed", "Area: M12, H5 and AD1"), { fields: area }), []);
  });

  it("rejects configured field items that do not match, and names the field and pattern", () => {
    const found = problems(section("Slice 1: One", "Status: proposed", "Area: M12, twelve"), { fields: area });
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("Area items must match"));
    assert.ok(found[0].includes("twelve"));
    assert.ok(!found[0].includes("M12,"));
  });

  it("rejects Parity items that are not row ids when Parity is configured", () => {
    const found = problems(section("Slice 1: One", "Status: proposed", "Parity: M12, twelve"), { fields: parity });
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("Parity items must match"));
    assert.ok(found[0].includes("twelve"));
    assert.ok(!found[0].includes("M12,"));
  });

  it("lists configured fields in the expected format and the field error", () => {
    const found = problems(section("Slice 1: One", "Status: proposed", "Owner: me"), { fields: area });
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("fields are Status, Merge, Depends on, Gates, and Area"));
    assert.ok(found[0].includes("and - **Area:** … items"));
  });
});

describe("slice headings", () => {
  for (const heading of ["## Slice 3: Decline reason", "## 9. Welcome buddies", "### Slice P — Usual times", "## 4a. Photos"]) {
    it(`requires a status after ${heading}`, () => {
      const found = problems(`${heading}\n\nSome text.\n`);
      assert.equal(found.length, 1);
      matches(found[0], /^docs\/plans\/x\.md:5: /);
      assert.ok(found[0].includes(FORMAT));
    });
  }

  it("treats any H2 or H3 with a status item as a slice, and ignores other headings", () => {
    assert.deepEqual(problems("## Background\n\nText.\n\n#### Slice 9: not a slice section\n\nText.\n"), []);
    const found = problems("## Pilot\n\n- **Status:** nonsense\n");
    assert.equal(found.length, 1);
    assert.ok(found[0].includes('"Pilot"'));
  });
});

describe("slice ids", () => {
  for (const title of ["Pilot", "Slice Alpha: Two", "Slice P2a — Three", "Slice 1.2: Odd", "Message bubbles"]) {
    it(`rejects a status list under ${title} with no valid id`, () => {
      const found = problems(section(title, "Status: proposed"));
      assert.equal(found.length, 1);
      matches(found[0], /^docs\/plans\/x\.md:7: /);
      assert.ok(found[0].includes(`Slice "${title}" needs an id`));
      assert.ok(found[0].includes("Slices are never renumbered."));
    });
  }

  for (const title of ["Slice 3: Three", "Slice 3a: Three", "4. Four", "4b. Four", "Slice A: Letter", "Slice Pa — Letters"]) {
    it(`accepts ${title}`, () => {
      assert.deepEqual(problems(section(title, "Status: proposed")), []);
    });
  }

  it("rejects a repeated id and names both lines", () => {
    const found = problems(`${section("Slice 1: One", "Status: proposed")}\n${section("1. Again", "Status: proposed")}`);
    assert.equal(found.length, 1);
    matches(found[0], /^docs\/plans\/x\.md:11: Slice id "1" is already used by the slice at line 7\./);
  });
});

describe("dependencies", () => {
  const slices = `${section("Slice 1: One", "Status: proposed")}\n${section("2. Two", "Status: proposed")}\n`;

  it("accepts slices of the same plan, plan links, and free text", () => {
    assert.deepEqual(
      problems(`${slices}${section("Slice P — Three", "Status: proposed", "Depends on: Slice 1, Slice 2, and Slice P, [Other plan](other.md#anchor), the CI run finishing").replace("## ", "### ")}`),
      [],
    );
  });

  it("does not split inside a link", () => {
    assert.deepEqual(problems(`${slices}${section("Slice 3: Three", "Status: proposed", "Depends on: [Chat, and more](other.md)")}`), []);
  });

  it("rejects an unknown slice", () => {
    const found = problems(`${slices}${section("Slice 3: Three", "Status: proposed", "Depends on: Slice 8")}`);
    assert.equal(found.length, 1);
    matches(found[0], /^docs\/plans\/x\.md:\d+: .*"3".*Slice 8/);
  });

  it("rejects a link to a missing plan file", () => {
    const found = problems(`${slices}${section("Slice 3: Three", "Status: proposed", "Depends on: [Gone](gone.md#a)")}`);
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("gone.md"));
  });
});

describe("ref dependencies", () => {
  const docs = (item) => [
    { name: "x.md", text: plan(section("Slice 1: One", "Status: proposed", `Depends on: ${item}`)) },
    { name: "other.md", text: plan(section("Slice 2: Two", "Status: proposed")) },
  ];
  const index = "| [x](plans/x.md) |\n| [other](plans/other.md) |\n";

  it("accepts a bare ref to an existing slice and free text with a slash", () => {
    assert.deepEqual(checkPlanDocs(index, docs("other/2")).problems, []);
    assert.deepEqual(checkPlanDocs(index, docs("either/or")).problems, []);
  });

  it("rejects a bare ref to a missing slice of a known plan", () => {
    const found = checkPlanDocs(index, docs("other/9")).problems;
    assert.equal(found.length, 1);
    assert.ok(found[0].includes("other/9"));
  });
});

describe("status tables", () => {
  it("rejects a table with a Status column", () => {
    const found = problems("| Slice | Status |\n| --- | --- |\n| 1 | Proposed |\n");
    assert.equal(found.length, 1);
    matches(found[0], /^docs\/plans\/x\.md:5: .*no longer carry slice tables.*Status item/);
  });

  it("accepts tables without a Status column", () => {
    assert.deepEqual(problems("| Slice | Status quo |\n| --- | --- |\n| 1 | a |\n"), []);
  });
});

describe("fenced code", () => {
  it("closes a block only at a fence of the same character, at least as long, with nothing after it", () => {
    const slice = "## Slice 1: Example\n\n- **Status:** bogus\n";
    const inside = [
      ["~~~", "~~~markdown", "~~~"],
      ["```", "```js", "```"],
      ["````", "```", "````"],
      ["~~~", "```", "~~~"],
      ["~~~", "~~~ not a close", "~~~~  "],
    ];
    for (const [open, nested, close] of inside) {
      assert.deepEqual(problems(`${open}\n${nested}\n${slice}${close}\n`), [], [open, nested, close].join(" / "));
    }
    const after = problems(`~~~\n~~~~  \n${slice}`);
    assert.equal(after.length, 1, "a longer fence with trailing spaces closes the block");
    matches(after[0], /^docs\/plans\/x\.md:9: Slice "1" has a malformed field list/);
  });

  it("ignores headings, status lines, and tables inside fences", () => {
    const body = "```\n## Slice 1: Example\n\n- **Status:** bogus\n\n| A | Status |\n| - | - |\n```\n\n~~~md\n## 9. Example\n~~~\n";
    assert.deepEqual(problems(body), []);
  });
});

describe("line endings", () => {
  it("reads a plan with CRLF line endings the same way", () => {
    const text = plan(`${section("Slice 1: One", "Status: merged in #2", "Depends on: Slice 2")}\n${section("Slice 2: Two", "Status: proposed")}`);
    assert.deepEqual(planProblems(path, text.replace(/\n/g, "\r\n"), names), []);
    assert.equal(planProblems(path, text.replace("Slice 2\n", "Slice 9\n").replace(/\n/g, "\r\n"), names).length, 1);
  });
});

describe("planning index", () => {
  const row = (name) => `| [${name}](plans/${name}.md#top) | Read when |`;
  const index = (...rows) => `# Index\n\n| Document | Read when |\n| --- | --- |\n${rows.join("\n")}\n`;
  const files = new Set(["a.md", "b.md"]);

  it("accepts one row per plan file", () => {
    assert.deepEqual(indexProblems("docs/plans.md", index(row("a"), row("b")), files), []);
  });

  it("reports a plan without a row, a duplicate row, and a row without a file", () => {
    const found = indexProblems("docs/plans.md", index(row("a"), row("a"), row("c")), files);
    assert.equal(found.length, 3);
    const text = found.join("\n");
    matches(text, /docs\/plans\.md:6: .*a\.md.*more than one row/);
    matches(text, /docs\/plans\.md:7: .*c\.md.*does not exist/);
    matches(text, /docs\/plans\.md:1: .*b\.md.*no row/);
  });

  it("ignores links outside table rows and inside fences", () => {
    const text = `${index(row("a"), row("b"))}\nSee [a](plans/a.md).\n\n\`\`\`\n| [z](plans/z.md) |\n\`\`\`\n`;
    assert.deepEqual(indexProblems("docs/plans.md", text, files), []);
  });
});

describe("checkPlanDocs", () => {
  it("combines index and plan problems and counts what it read", () => {
    const result = checkPlanDocs("# Index\n\n| Document | Read when |\n| --- | --- |\n| [x](plans/x.md) | r |\n", [
      { name: "x.md", text: plan("## Slice 1: One\n\n- **Status:** proposed\n") },
    ]);
    assert.deepEqual(result, { problems: [], plans: 1, slices: 1 });
    assert.equal(checkPlanDocs("# Index\n", [{ name: "x.md", text: "# P\n" }]).problems.length, 2);
  });
});
