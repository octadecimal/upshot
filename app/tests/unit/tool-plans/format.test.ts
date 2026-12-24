import { present } from "../present.ts";
import { describe, it } from "node:test";
import { checkPlanDocs, indexProblems, planProblems, parsePlans, sliceFields, type PlanOptions } from "../../../server/plan-tools/index.ts";
import { default as assert } from "node:assert/strict";

void describe("plan registry", () => {
  const row = (name: string) => `| [Plan](plans/${name}.md) | Work |\n`;
  const plan = (name: string, header = "") => ({
    name: `${name}.md`,
    text: `# Plan\n\n**Status:** active\n${header}\n`,
  });
  const registry = `# Index\n\n## Areas\n\n- Search\n- Accounts\n\n## Search\n${row("a")}\n## Accounts\n${row("b")}`;
  const a = plan("a", "**Area:** Search");
  const b = plan("b", "**Area:** Accounts\n**Follows:** [Search](a.md)");

  it("accepts a legacy index and leaves registry fields optional", () => {
    assert.deepEqual(checkPlanDocs(row("a") + row("b"), [plan("a"), plan("b", "**Follows:** other text")]).problems, []);
  });

  it("accepts predecessors across areas and exposes metadata to plan readers", () => {
    assert.deepEqual(checkPlanDocs(registry, [a, b]).problems, []);
    const info = present(parsePlans([b])[0]);
    assert.equal(info.area, "Accounts");
    assert.equal(info.follows, "a.md");
  });

  it("reports a row under the wrong or missing area heading", () => {
    const wrong = checkPlanDocs(registry, [plan("a", "**Area:** Accounts"), b]).problems;
    matches(wrong, /docs\/plans\.md:\d+:.*a\.md.*Search.*Accounts/);
    const missing = checkPlanDocs(registry.replace("## Search", "## Unlisted"), [a, b]).problems;
    matches(missing, /docs\/plans\.md:\d+:.*a\.md.*declared area/);
  });

  it("reports missing, duplicate and misplaced area metadata", () => {
    matches(checkPlanDocs(registry, [plan("a"), b]).problems, /a\.md:.*Area/);
    matches(checkPlanDocs(registry, [plan("a", "**Area:** Search\n**Area:** Search"), b]).problems, /a\.md:.*Area.*more than once/);
    matches(checkPlanDocs(registry, [plan("a", "\n**Area:** Search"), b]).problems, /a\.md:.*Area/);
  });

  it("reports bad predecessor links and cycles across areas", () => {
    const cycle = plan("a", "**Area:** Search\n**Follows:** [Accounts](b.md)");
    matches(checkPlanDocs(registry, [cycle, b]).problems, /a\.md.*b\.md.*a\.md/);
    for (const value of ["[Missing](missing.md)", "[Outside](../b.md)", "[Self](a.md)"]) {
      matches(checkPlanDocs(registry, [plan("a", `**Area:** Search\n**Follows:** ${value}`), b]).problems, /a\.md:\d+:.*Follows/);
    }
  });

  it("reports registry fields above Status or under a later heading", () => {
    for (const [name, value] of [["Area", "Search"], ["Follows", "[Accounts](b.md)"]] as const) {
      const field = `**${name}:** ${value}`;
      for (const [line, text] of [
        [3, a.text.replace("**Status:**", `${field}\n**Status:**`)],
        [7, a.text + `## Why\n\n${field}\n`],
      ] as const) {
        const problems = checkPlanDocs(registry, [{ ...a, text }, b]).problems;
        matches(problems, new RegExp(`a\\.md:${String(line)}: Put ${name} directly below Status`));
      }
    }
  });

  it("ignores registry examples in fenced code", () => {
    const text = a.text + "## Why\n\n~~~markdown\n**Area:** Accounts\n**Follows:** [Accounts](b.md)\n~~~\n";
    assert.deepEqual(checkPlanDocs(registry, [{ ...a, text }, b]).problems, []);
  });

  function matches(problems: string[], pattern: RegExp) {
    assert.match(problems.join("\n"), pattern);
  }
});

void describe("plan statements", () => {
  const plain = (...names: string[]) => names.map((name) => `| [Plan](plans/${name}.md) | Work |\n`).join("");
  const registry = `# Index\n\n## Areas\n\n- Search\n- Build and review\n\n## Search\n${plain("a", "b")}`;
  const plan = (name: string, state: string, header = "", body = "") => ({
    name: `${name}.md`,
    text: `# Plan\n\n**Status:** ${state}\n${header}\n${body}`,
  });
  const slice = (status: string) => `\n## Slices\n\n### Slice 1: One\n\n- **Status:** ${status}\n`;
  const b = plan("b", "active", "", slice("proposed"));
  const found = (a: { name: string; text: string }, other = b, index = plain("a", "b")) => checkPlanDocs(index, [a, other]).problems.join("\n");

  it("accepts a successor plan or slice on a superseded plan, and older plans without the line", () => {
    assert.equal(found(plan("a", "superseded", "**Replaced by:** [B](b.md) and [its slice](./b.md#slice-1-one)")), "");
    assert.equal(found(plan("a", "superseded")), "");
    assert.equal(found(plan("a", "complete")), "");
  });

  it("accepts Replaced by only on a superseded plan and Retired only on a complete one", () => {
    for (const state of ["proposed", "active", "complete", "superseded"]) {
      const replaced = found(plan("a", state, "**Replaced by:** [B](b.md)"));
      const retired = found(plan("a", state, "**Retired:** The result was removed."));
      if (state === "superseded") assert.equal(replaced, "");
      else assert.match(replaced, /a\.md:4: Replaced by belongs only on a superseded plan/);
      if (state === "complete") assert.equal(retired, "");
      else assert.match(retired, /a\.md:4: Retired belongs only on a complete plan/);
    }
  });

  it("fails a successor that is not another plan or its slice", () => {
    for (const value of ["[Gone](gone.md)", "[No slice](b.md#slice-9-none)", "[Self](a.md)", "[Own](#slice-1-one)", "the next plan", "[B](b.md), later"]) {
      assert.match(found(plan("a", "superseded", `**Replaced by:** ${value}`, slice("superseded by [B](b.md)"))), /a\.md:4: Replaced by .*another plan or one of its slices/, value);
    }
  });

  it("fails a loop through plans and through a replaced slice", () => {
    const a = plan("a", "superseded", "**Replaced by:** [B](b.md)");
    const back = plan("b", "superseded", "**Replaced by:** [A](a.md)");
    assert.match(found(a, back), /a\.md:4: Replaced by leads back to this plan/);
    assert.match(found(a, back), /b\.md:4: Replaced by leads back to this plan/);
    const through = plan("a", "superseded", "**Replaced by:** [B](b.md#slice-1-one)");
    for (const to of ["[A](a.md)", "a/1"]) {
      const other = plan("b", "active", "", slice(`superseded by ${to}`));
      assert.match(found({ ...through, text: through.text + slice("not kept") }, other), /a\.md:4: Replaced by leads back/, to);
    }
  });

  it("accepts declared areas, and fails an unknown one or an index without areas", () => {
    const affects = (value: string) => plan("a", "active", `**Area:** Search\n**Affects:** ${value}`);
    const other = plan("b", "active", "**Area:** Search");
    assert.equal(found(affects("Build and review, Search"), other, registry), "");
    assert.match(found(affects("Serach"), other, registry), /a\.md:5: Affects names "Serach".*## Areas/);
    assert.match(found(plan("a", "active", "**Affects:** Search")), /a\.md:4: Affects names "Search".*## Areas/);
  });

  it("fails an empty area name, a link without a label, and Area or Follows after a new line", () => {
    for (const value of [",", "Search,", ",Search", "Search,,Build and review"]) {
      const problems = found(plan("a", "active", `**Area:** Search\n**Affects:** ${value}`), plan("b", "active", "**Area:** Search"), registry);
      assert.match(problems, /a\.md:5: Affects holds an empty name/, value);
    }
    assert.equal(parsePlans([plan("a", "active", "**Affects:** ,")])[0]?.affects, undefined);
    assert.match(found(plan("a", "superseded", "**Replaced by:** [](b.md)")), /a\.md:4: Replaced by must hold only links/);
    assert.match(found(plan("a", "complete", "**Retired:** Gone.\n**Area:** Search")), /a\.md:5: Put Area before Replaced by, Retired and Affects/);
    assert.match(found(plan("a", "active", "**Affects:** Search\n**Follows:** [B](b.md)")), /a\.md:5: Put Follows before/);
  });

  it("reports an empty, repeated or misplaced statement, and leaves prose in a section alone", () => {
    assert.match(found(plan("a", "complete", "**Retired:**")), /a\.md:4: Give Retired a value/);
    assert.match(found(plan("a", "complete", "**Retired:** One.\n**Retired:** Two.")), /a\.md:5: Retired is given more than once/);
    assert.match(found(plan("a", "complete", "\n**Retired:** Removed.")), /a\.md:5: Put Retired directly below/);
    assert.equal(found(plan("a", "active", "", "## Why\n\n**Affects:** every reader of this prose.\n")), "");
  });

  it("exposes only the statements that fit the plan's state", () => {
    const [retired, active] = parsePlans([
      plan("a", "complete", "**Retired:** Removed.\n**Affects:** Search, Routing\n**Replaced by:** [B](b.md)"),
      plan("b", "active", "**Retired:** Removed."),
    ]);
    assert.deepEqual([retired?.retired, retired?.affects, retired?.replacedBy, active?.retired], ["Removed.", ["Search", "Routing"], undefined, undefined]);
  });
});

void describe("plan status", () => {
  const path = "docs/plans/x.md";
  const names = new Set(["x.md", "other.md"]);
  const plan = (body: string, status = "**Status:** active") => `# Plan\n\n${status}\n\n${body}\n`;
  const problems = (body: string, options?: PlanOptions) => planProblems(path, plan(body), names, options);
  /** A slice section whose field list holds the given items, written as "Name: value". */
  const section = (title: string, ...items: string[]) => `## ${title}\n\n${items.map((item) => `- **${item.replace(": ", ":** ")}`).join("\n")}\n`;
  const FORMAT = "Expected a field list directly under the heading: - **Status:**";
  /** The pilot's `Parity` field, declared the way a "Slice fields" section would. */
  const parity = { Parity: { pattern: /^[A-Z]{1,2}\d+$/ } };
  const matches = (value: string | undefined, pattern: RegExp) => assert.match(present(value), pattern);

  void describe("plan status line", () => {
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

  void describe("slice field lists", () => {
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
        assert.ok(present(found[0]).includes('"7"'));
        assert.ok(present(found[0]).includes(FORMAT));
      }
    });

    it("names the plan, the slice, and the format for a malformed status line", () => {
      const found = problems(section("Slice 7: Seven", "Status: done"));
      assert.equal(found.length, 1);
      matches(found[0], /^docs\/plans\/x\.md:7: Slice "7" has a malformed field list: /);
      assert.ok(present(found[0]).includes("<proposed | authorized on Mon D, YYYY | in progress | merged in #N | not kept | superseded by"));
      assert.ok(present(found[0]).includes("- **Merge:** <on green | after testing>"));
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
        assert.ok(present(found[0]).includes(FORMAT));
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
      assert.ok(present(found[0]).includes("gone.md"));
    });

    it("accepts a Merge policy of on green or after testing, and nothing else", () => {
      assert.deepEqual(problems(section("Slice 1: One", "Status: authorized on Dec 13, 2026", "Merge: on green")), []);
      assert.deepEqual(problems(section("Slice 1: One", "Status: proposed", "Merge: after testing", "Depends on: Slice 1")), []);
      const found = problems(section("Slice 1: One", "Status: proposed", "Merge: when ready"));
      assert.equal(found.length, 1);
      assert.ok(present(found[0]).includes('Merge must be "on green" or "after testing"'));
    });

    it("rejects a field given twice", () => {
      const found = problems(section("Slice 1: One", "Status: proposed", "Gates: a", "Gates: b"));
      assert.equal(found.length, 1);
      assert.ok(present(found[0]).includes("Gates"));
    });

    it("rejects an unknown field and an item that is not a field", () => {
      const unknown = problems(section("Slice 1: One", "Status: proposed", "Owner: me"));
      assert.equal(unknown.length, 1);
      assert.ok(present(unknown[0]).includes("Owner"));
      const other = problems("## Slice 1: One\n\n- **Status:** proposed\n- something else\n");
      assert.equal(other.length, 1);
      assert.ok(present(other[0]).includes("something else"));
    });

    it("rejects an empty field and a Status that is not first", () => {
      assert.equal(problems("## Slice 1: One\n\n- **Status:** proposed\n- **Gates:**\n").length, 1);
      assert.equal(problems("## Slice 1: One\n\n- **Status:** proposed\n- **Status:** proposed\n").length, 1);
    });

    it("rejects prose directly after the list, with no blank line", () => {
      const found = problems("## Slice 1: One\n\n- **Status:** proposed\nSome prose.\n");
      assert.equal(found.length, 1);
      assert.ok(present(found[0]).includes("blank line"));
    });

    for (const item of ["- scope item", "* scope item", "+ scope item", "1. scope item"]) {
      it(`rejects a list right after the field list: ${item}`, () => {
        const found = problems(`## Slice 1: One\n\n- **Status:** proposed\n\n${item}\n`);
        assert.equal(found.length, 1);
        assert.ok(present(found[0]).includes("lead-in"));
      });
    }

    it("accepts a lead-in sentence before a list", () => {
      assert.deepEqual(problems("## Slice 1: One\n\n- **Status:** proposed\n\nThe slice covers:\n\n- scope item\n"), []);
    });
  });

  void describe("extra slice fields", () => {
    const area = { Area: { pattern: /^[A-Z]{1,2}\d+$/ } };

    it("rejects Parity, which no project configured, and shows the fields it does accept", () => {
      const found = problems(section("Slice 1: One", "Status: proposed", "Parity: M12, H5"));
      assert.equal(found.length, 1);
      assert.ok(present(found[0]).includes("Parity is not a field"));
      assert.ok(present(found[0]).includes("fields are Status, Merge, Depends on, Gates, Risk, and Touches"));
      assert.ok(present(found[0]).includes(FORMAT));
      assert.ok(!present(found[0]).includes("Parity:**"));
    });

    it("accepts a configured field as a list whose items match its pattern", () => {
      assert.deepEqual(problems(section("Slice 1: One", "Status: proposed", "Area: M12, H5 and AD1"), { fields: area }), []);
    });

    it("rejects configured field items that do not match, and names the field and pattern", () => {
      const found = problems(section("Slice 1: One", "Status: proposed", "Area: M12, twelve"), { fields: area });
      assert.equal(found.length, 1);
      assert.ok(present(found[0]).includes("Area items must match"));
      assert.ok(present(found[0]).includes("twelve"));
      assert.ok(!present(found[0]).includes("M12,"));
    });

    it("rejects Parity items that are not row ids when Parity is configured", () => {
      const found = problems(section("Slice 1: One", "Status: proposed", "Parity: M12, twelve"), { fields: parity });
      assert.equal(found.length, 1);
      assert.ok(present(found[0]).includes("Parity items must match"));
      assert.ok(present(found[0]).includes("twelve"));
      assert.ok(!present(found[0]).includes("M12,"));
    });

    it("lists configured fields in the expected format and the field error", () => {
      const found = problems(section("Slice 1: One", "Status: proposed", "Owner: me"), { fields: area });
      assert.equal(found.length, 1);
      assert.ok(present(found[0]).includes("fields are Status, Merge, Depends on, Gates, Risk, Touches, and Area"));
      assert.ok(present(found[0]).includes("and - **Area:** … items"));
    });
  });

  void describe("slice headings", () => {
    for (const heading of ["## Slice 3: Decline reason", "## 9. Welcome buddies", "### Slice P — Usual times", "## 4a. Photos"]) {
      it(`requires a status after ${heading}`, () => {
        const found = problems(`${heading}\n\nSome text.\n`);
        assert.equal(found.length, 1);
        matches(found[0], /^docs\/plans\/x\.md:5: /);
        assert.ok(present(found[0]).includes(FORMAT));
      });
    }

    it("treats any H2 or H3 with a status item as a slice, and ignores other headings", () => {
      assert.deepEqual(problems("## Background\n\nText.\n\n#### Slice 9: not a slice section\n\nText.\n"), []);
      const found = problems("## Pilot\n\n- **Status:** nonsense\n");
      assert.equal(found.length, 1);
      assert.ok(present(found[0]).includes('"Pilot"'));
    });
  });

  void describe("slice ids", () => {
    for (const title of ["Pilot", "Slice Alpha: Two", "Slice P2a — Three", "Slice 1.2: Odd", "Message bubbles"]) {
      it(`rejects a status list under ${title} with no valid id`, () => {
        const found = problems(section(title, "Status: proposed"));
        assert.equal(found.length, 1);
        matches(found[0], /^docs\/plans\/x\.md:7: /);
        assert.ok(present(found[0]).includes(`Slice "${title}" needs an id`));
        assert.ok(present(found[0]).includes("Slices are never renumbered."));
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

  void describe("dependencies", () => {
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
      assert.ok(present(found[0]).includes("gone.md"));
    });
  });

  void describe("ref dependencies", () => {
    const docs = (item: string) => [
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
      assert.ok(present(found[0]).includes("other/9"));
    });
  });

  void describe("status tables", () => {
    it("rejects a table with a Status column", () => {
      const found = problems("| Slice | Status |\n| --- | --- |\n| 1 | Proposed |\n");
      assert.equal(found.length, 1);
      matches(found[0], /^docs\/plans\/x\.md:5: .*no longer carry slice tables.*Status item/);
    });

    it("accepts tables without a Status column", () => {
      assert.deepEqual(problems("| Slice | Status quo |\n| --- | --- |\n| 1 | a |\n"), []);
    });
  });

  void describe("fenced code", () => {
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
        assert.deepEqual(problems(`${String(open)}\n${String(nested)}\n${slice}${String(close)}\n`), [], [open, nested, close].join(" / "));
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

  void describe("line endings", () => {
    it("reads a plan with CRLF line endings the same way", () => {
      const text = plan(`${section("Slice 1: One", "Status: merged in #2", "Depends on: Slice 2")}\n${section("Slice 2: Two", "Status: proposed")}`);
      assert.deepEqual(planProblems(path, text.replace(/\n/g, "\r\n"), names), []);
      assert.equal(planProblems(path, text.replace("Slice 2\n", "Slice 9\n").replace(/\n/g, "\r\n"), names).length, 1);
    });
  });

  void describe("planning index", () => {
    const row = (name: string) => `| [${name}](plans/${name}.md#top) | Read when |`;
    const index = (...rows: string[]) => `# Index\n\n| Document | Read when |\n| --- | --- |\n${rows.join("\n")}\n`;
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

  void describe("checkPlanDocs", () => {
    it("combines index and plan problems and counts what it read", () => {
      const result = checkPlanDocs("# Index\n\n| Document | Read when |\n| --- | --- |\n| [x](plans/x.md) | r |\n", [
        { name: "x.md", text: plan("## Slice 1: One\n\n- **Status:** proposed\n") },
      ]);
      assert.deepEqual(result, { problems: [], warnings: [], plans: 1, slices: 1 });
      assert.equal(checkPlanDocs("# Index\n", [{ name: "x.md", text: "# P\n" }]).problems.length, 2);
    });
  });
});

void describe("plan config", () => {
  const HEAD = "# Planning index\n\n| Document | Read when |\n| --- | --- |\n| [One](plans/one.md) | Always |\n";
  /** An index whose "Slice fields" section holds the given lines. The heading is line 7, and the first line under it is line 9. */
  const index = (...lines: string[]) => `${HEAD}\n## Slice fields\n\n${lines.join("\n")}\n`;
  const FIRST = 9;
  const EXPECTED = "Expected a level-two heading ## Slice fields, then one list item per field: - **Name**, or - **Name:** `pattern` when every item of the field must match a regular expression.";

  /** The one problem in the section's lines, after checking where it is reported and that it shows the format. */
  function problemOf(lines: string[], at = FIRST) {
    const { problems } = sliceFields(index(...lines));
    assert.equal(problems.length, 1, problems.join("\n"));
    assert.ok(present(problems[0]).startsWith(`docs/plans.md:${String(at)}: `), problems[0]);
    assert.ok(present(problems[0]).endsWith(EXPECTED), problems[0]);
    return present(problems[0]);
  }

  void describe("an index without the section", () => {
    it("declares no fields and has no problems", () => {
      assert.deepEqual(sliceFields(HEAD), { fields: {}, problems: [] });
      assert.deepEqual(sliceFields(""), { fields: {}, problems: [] });
    });

    it("declares no fields when the section is empty", () => {
      assert.deepEqual(sliceFields(`${HEAD}\n## Slice fields\n`), { fields: {}, problems: [] });
    });
  });

  void describe("the Slice fields section", () => {
    it("turns each item into a checker option, with a compiled pattern when one is given", () => {
      const { fields, problems } = sliceFields(index("- **Parity:** `^[A-Z]{1,2}\\d+$`", "- **Tier**"));
      assert.deepEqual(problems, []);
      assert.deepEqual(Object.keys(fields), ["Parity", "Tier"]);
      assert.ok(present(fields["Parity"]).pattern instanceof RegExp);
      assert.equal(present(fields["Parity"]?.pattern).source, "^[A-Z]{1,2}\\d+$");
      assert.equal(present(fields["Parity"]?.pattern).flags, "");
      assert.ok(present(fields["Parity"]?.pattern).test("M12"));
      assert.ok(!present(fields["Parity"]?.pattern).test("twelve"));
      assert.deepEqual(fields["Tier"], {});
    });

    it("reads a pattern that holds a pipe", () => {
      const { fields, problems } = sliceFields(index("- **Size:** `^(small|large)$`"));
      assert.deepEqual(problems, []);
      assert.ok(present(present(fields["Size"]).pattern).test("large"));
      assert.ok(!present(present(fields["Size"]).pattern).test("medium"));
    });

    it("reads a pattern that holds a backtick from a longer code span", () => {
      const { fields, problems } = sliceFields(index("- **Mark:** `` ^`\\w+`$ ``"));
      assert.deepEqual(problems, []);
      assert.equal(present(present(fields["Mark"]).pattern).source, "^`\\w+`$");
    });

    it("reads a pattern that is only a space, as any string that compiles is a pattern", () => {
      const { fields, problems } = sliceFields(index("- **Gap:** ` `", "- **Wide:** `  `"));
      assert.deepEqual(problems, []);
      assert.equal(present(present(fields["Gap"]).pattern).source, " ");
      assert.equal(present(present(fields["Wide"]).pattern).source, "  ");
    });

    it("ignores a section inside a fenced block that holds a nested opening fence", () => {
      for (const fence of ["~~~", "```"]) {
        const text = `${HEAD}\n${fence}\n${fence}markdown\n## Slice fields\n- **Tier**\n${fence}\n`;
        assert.deepEqual(sliceFields(text), { fields: {}, problems: [] }, fence);
      }
    });

    it("allows prose around the list and a field name with a space", () => {
      const { fields, problems } = sliceFields(index("Slices here may carry these fields:", "", "- **Review tier:** `^T\\d$`", "", "Ask before adding one."));
      assert.deepEqual(problems, []);
      assert.deepEqual(Object.keys(fields), ["Review tier"]);
    });

    it("ends at the next heading", () => {
      const { fields, problems } = sliceFields(`${index("- **Tier**")}\n## Notes\n\n- not a field\n- **Other**\n`);
      assert.deepEqual(problems, []);
      assert.deepEqual(Object.keys(fields), ["Tier"]);
    });

    it("ignores a section shown inside a fenced block", () => {
      const text = `${HEAD}\n\`\`\`markdown\n## Slice fields\n\n- **Parity:** \`[\`\n\`\`\`\n`;
      assert.deepEqual(sliceFields(text), { fields: {}, problems: [] });
    });

    it("reads a file with Windows line endings", () => {
      const { fields, problems } = sliceFields(index("- **Parity:** `^[A-Z]\\d+$`", "- **Tier**").replace(/\n/g, "\r\n"));
      assert.deepEqual(problems, []);
      assert.deepEqual(Object.keys(fields), ["Parity", "Tier"]);
      assert.ok(present(present(fields["Parity"]).pattern).test("M1"));
    });

    it("may sit above the table, and reports problems under the path it is given", () => {
      const text = `# Planning index\n\n## Slice fields\n\n- **Tier:**\n\n## Plans\n\n| Document | Read when |\n| --- | --- |\n| [One](plans/one.md) | Always |\n`;
      const { problems } = sliceFields(text, "elsewhere/plans.md");
      assert.equal(problems.length, 1);
      assert.match(present(problems[0]), /^elsewhere\/plans\.md:5: /);
    });
  });

  void describe("a mistake in the section", () => {
    it("reports a heading at another level or in other capitals, and still reads its items", () => {
      for (const heading of ["### Slice fields", "# Slice fields", "## Slice Fields", "## slice fields"]) {
        const { fields, problems } = sliceFields(`${HEAD}\n${heading}\n\n- **Tier**\n`);
        assert.equal(problems.length, 1, heading);
        assert.ok(present(problems[0]).startsWith(`docs/plans.md:7: The heading "${heading}" must be written exactly as ## Slice fields. `), problems[0]);
        assert.ok(present(problems[0]).endsWith(EXPECTED), problems[0]);
        assert.deepEqual(Object.keys(fields), ["Tier"], heading);
      }
    });

    it("reports a second section and names the first one's line", () => {
      const { fields, problems } = sliceFields(`${index("- **Tier**")}\n## Slice fields\n\n- **Area**\n`);
      assert.equal(problems.length, 1);
      assert.ok(present(problems[0]).startsWith("docs/plans.md:11: The Slice fields section is already given at line 7; keep one. "), problems[0]);
      assert.deepEqual(Object.keys(fields), ["Tier", "Area"]);
    });

    it("reports a list item that does not declare a field", () => {
      for (const line of ["- Parity", "* **Parity**", "1. **Parity**", "- **Parity", "  - **Parity**", "- Parity: `^x$`"]) {
        assert.ok(present(problemOf([present(line)])).includes(`"${line.trim()}" does not declare a field.`), line);
      }
    });

    it("reports a name a field list cannot write", () => {
      for (const [line, name] of [
        ["- ****", ""],
        ["- **:** `^x$`", ""],
        ["- ** Parity**", " Parity"],
        ["- **Parity :** `^x$`", "Parity "],
        ["- **A:B**", "A:B"],
      ]) {
        assert.ok(present(problemOf([present(line)])).includes(`"${String(name)}" is not a usable field name; a name cannot be empty, start or end with a space, or hold * or :.`), line);
      }
    });

    it("reports a built-in field name", () => {
      for (const name of ["Status", "Merge", "Depends on", "Gates"]) {
        assert.ok(present(problemOf([`- **${name}**`])).includes(`${name} is already a built-in field (Status, Merge, Depends on, Gates); declare only extra fields.`), name);
        assert.deepEqual(sliceFields(index(`- **${name}:** \`^x$\``)).fields, {}, name);
      }
    });

    it("reports a field declared twice and keeps the first", () => {
      const lines = ["- **Tier:** `^T\\d$`", "- **Area**", "- **Tier**"];
      assert.ok(present(problemOf(lines, FIRST + 2)).includes("Tier is declared more than once; keep one item."));
      assert.ok(present(present(sliceFields(index(...lines)).fields["Tier"]).pattern).test("T1"));
    });

    it("reports text after a name that has no colon", () => {
      for (const line of ["- **Tier** `^T\\d$`", "- **Tier** T1, T2", "- **Tier**: `^T\\d$`"]) {
        assert.ok(present(problemOf([present(line)])).includes("Tier is followed by text; a pattern goes after a colon inside the bold name, as - **Tier:** `pattern`."), line);
      }
    });

    it("reports a colon with no pattern after it", () => {
      assert.ok(present(problemOf(["- **Tier:**"])).includes("Tier has a colon but no pattern; write - **Tier** for a field without one."));
    });

    it("reports a pattern that is not one code span", () => {
      for (const value of ["^T\\d$", "`^T\\d$` for tiers", "`^T\\d$", "`^T` or `^U`", "``", "\"^T\\d$\""]) {
        assert.ok(present(problemOf([`- **Tier:** ${value}`])).includes("The pattern of Tier must be one code span with nothing after it, such as `^T\\d+$`."), value);
      }
    });

    it("reports a pattern that is not a valid regular expression, and shows it", () => {
      const message = problemOf(["- **Tier:** `^[A-Z`"]);
      assert.ok(present(message).includes("The pattern of Tier is not a valid regular expression: ^[A-Z ("), message);
    });

    it("still declares a field whose pattern is wrong, so its slices are not reported too", () => {
      for (const line of ["- **Tier:**", "- **Tier:** `[`", "- **Tier:** T1", "- **Tier** T1"]) {
        const { fields, problems } = sliceFields(index(line));
        assert.equal(problems.length, 1, line);
        assert.deepEqual(fields, { Tier: {} }, line);
      }
    });

    it("reports every mistake, each on its own line", () => {
      const { problems } = sliceFields(index("- **Tier:**", "- nope", "- **Area**", "- **Gates**"));
      assert.deepEqual(
        problems.map((problem) => /^docs\/plans\.md:(\d+): /.exec(problem)?.[1]),
        ["9", "10", "12"],
      );
    });
  });

  void describe("a field named like something every object has", () => {
    const NAMES = ["__proto__", "constructor", "toString", "hasOwnProperty", "valueOf"];
    const plan = (name: string, value: string) => ({ name: "one.md", text: `# One\n\n**Status:** active\n\n## Slice 1: First\n\n- **Status:** proposed\n- **${name}:** ${value}\n` });

    it("is declared as an ordinary field, with its pattern", () => {
      for (const name of NAMES) {
        const { fields, problems } = sliceFields(index(`- **${name}:** \`^T\\d$\``, "- **Area**"));
        assert.deepEqual(problems, [], name);
        assert.deepEqual(Object.keys(fields), [name, "Area"], name);
        assert.ok(Object.hasOwn(fields, name), name);
        assert.ok(present(present(fields[name]).pattern).test("T1"), name);
        assert.equal(Object.getPrototypeOf(fields), Object.prototype, name);
      }
    });

    it("is reported when declared twice", () => {
      for (const name of NAMES) {
        const { fields, problems } = sliceFields(index(`- **${name}**`, `- **${name}**`));
        assert.equal(problems.length, 1, name);
        assert.ok(present(problems[0]).startsWith(`docs/plans.md:10: ${name} is declared more than once; keep one item. `), problems[0]);
        assert.deepEqual(Object.keys(fields), [name], name);
      }
    });

    it("is not a field until the index declares it", () => {
      for (const name of NAMES) {
        const found = checkPlanDocs(HEAD, [plan(name, "T1")], { fields: sliceFields(HEAD).fields }).problems;
        assert.equal(found.length, 1, name);
        assert.ok(present(found[0]).includes(`${name} is not a field; fields are Status, Merge, Depends on, Gates, Risk, and Touches`), found[0]);
      }
    });

    it("is checked against its pattern and reported under fields, in JSON too", () => {
      for (const name of NAMES) {
        const text = index(`- **${name}:** \`^T\\d$\``);
        const options = { fields: sliceFields(text).fields };
        assert.deepEqual(checkPlanDocs(text, [plan(name, "T1, T2")], options).problems, [], name);
        const bad = checkPlanDocs(text, [plan(name, "T1, high")], options).problems;
        assert.equal(bad.length, 1, name);
        assert.ok(present(bad[0]).includes(`${name} items must match /^T\\d$/, not high`), bad[0]);
        assert.ok(present(bad[0]).includes(`and - **${name}:** … items`), bad[0]);
        const [info] = parsePlans([plan(name, "T1, T2")], options);
        const { fields } = present(present(info).slices[0]);
        assert.deepEqual(Object.keys(fields), [name], name);
        assert.deepEqual(fields[name], ["T1", "T2"], name);
        assert.deepEqual(JSON.parse(JSON.stringify(fields)), JSON.parse(`{ "${name}": ["T1", "T2"] }`), name);
        assert.equal(JSON.stringify(fields), `{"${name}":["T1","T2"]}`, name);
      }
    });
  });

  void describe("the index check", () => {
    const files = new Set(["one.md"]);
    const plan = (fields: string) => ({ name: "one.md", text: `# One\n\n**Status:** active\n\n## Slice 1: First\n\n- **Status:** proposed\n${fields}` });

    it("accepts the section beside a table with one row per plan", () => {
      assert.deepEqual(indexProblems("docs/plans.md", index("- **Parity:** `^[A-Z]{1,2}\\d+$`", "- **Tier**"), files), []);
    });

    it("still requires one row per plan, and does not count a field item as a row", () => {
      const found = indexProblems("docs/plans.md", index("- **Tier**", "- **[Two](plans/two.md)**"), new Set(["one.md", "two.md"]));
      assert.equal(found.length, 1);
      assert.match(present(found[0]), /^docs\/plans\.md:1: plans\/two\.md has no row in the planning index/);
    });

    it("reports a mistake in the section with the index's other problems", () => {
      const found = indexProblems("docs/plans.md", index("- **Tier:**"), new Set(["one.md", "two.md"]));
      assert.equal(found.length, 2);
      assert.match(present(found[0]), /^docs\/plans\.md:1: plans\/two\.md has no row/);
      assert.match(present(found[1]), /^docs\/plans\.md:9: Tier has a colon but no pattern/);
    });

    it("makes checkPlanDocs fail on a mistake in the section, whatever options the caller passes", () => {
      const text = index("- **Tier:** `[`");
      for (const options of [undefined, { fields: {} }, { fields: sliceFields(text).fields }]) {
        const result = checkPlanDocs(text, [plan("")], options);
        assert.equal(result.problems.length, 1);
        assert.match(present(result.problems[0]), /^docs\/plans\.md:9: The pattern of Tier is not a valid regular expression/);
      }
    });

    it("checks plans against the fields the caller passes, as the section's reader returns them", () => {
      const text = index("- **Parity:** `^[A-Z]{1,2}\\d+$`");
      const { fields } = sliceFields(text);
      assert.deepEqual(checkPlanDocs(text, [plan("- **Parity:** M12, H5 and AD1\n")], { fields }).problems, []);
      const bad = checkPlanDocs(text, [plan("- **Parity:** M12, twelve\n")], { fields }).problems;
      assert.equal(bad.length, 1);
      assert.match(present(bad[0]), /^docs\/plans\/one\.md:7: .*Parity items must match .*twelve/);
    });
  });
});
