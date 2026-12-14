// The "Slice fields" section of docs/plans.md: the one place a repository declares extra slice fields.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkPlanDocs, indexProblems, parsePlans, sliceFields } from "../tools/plans/plan-status.mjs";

const HEAD = "# Planning index\n\n| Document | Read when |\n| --- | --- |\n| [One](plans/one.md) | Always |\n";
/** An index whose "Slice fields" section holds the given lines. The heading is line 7, and the first line under it is line 9. */
const index = (...lines) => `${HEAD}\n## Slice fields\n\n${lines.join("\n")}\n`;
const FIRST = 9;
const EXPECTED = "Expected a level-two heading ## Slice fields, then one list item per field: - **Name**, or - **Name:** `pattern` when every item of the field must match a regular expression.";

/** The one problem in the section's lines, after checking where it is reported and that it shows the format. */
function problemOf(lines, at = FIRST) {
  const { problems } = sliceFields(index(...lines));
  assert.equal(problems.length, 1, problems.join("\n"));
  assert.ok(problems[0].startsWith(`docs/plans.md:${at}: `), problems[0]);
  assert.ok(problems[0].endsWith(EXPECTED), problems[0]);
  return problems[0];
}

describe("an index without the section", () => {
  it("declares no fields and has no problems", () => {
    assert.deepEqual(sliceFields(HEAD), { fields: {}, problems: [] });
    assert.deepEqual(sliceFields(""), { fields: {}, problems: [] });
  });

  it("declares no fields when the section is empty", () => {
    assert.deepEqual(sliceFields(`${HEAD}\n## Slice fields\n`), { fields: {}, problems: [] });
  });
});

describe("the Slice fields section", () => {
  it("turns each item into a checker option, with a compiled pattern when one is given", () => {
    const { fields, problems } = sliceFields(index("- **Parity:** `^[A-Z]{1,2}\\d+$`", "- **Tier**"));
    assert.deepEqual(problems, []);
    assert.deepEqual(Object.keys(fields), ["Parity", "Tier"]);
    assert.ok(fields.Parity.pattern instanceof RegExp);
    assert.equal(fields.Parity.pattern.source, "^[A-Z]{1,2}\\d+$");
    assert.equal(fields.Parity.pattern.flags, "");
    assert.ok(fields.Parity.pattern.test("M12"));
    assert.ok(!fields.Parity.pattern.test("twelve"));
    assert.deepEqual(fields.Tier, {});
  });

  it("reads a pattern that holds a pipe", () => {
    const { fields, problems } = sliceFields(index("- **Size:** `^(small|large)$`"));
    assert.deepEqual(problems, []);
    assert.ok(fields.Size.pattern.test("large"));
    assert.ok(!fields.Size.pattern.test("medium"));
  });

  it("reads a pattern that holds a backtick from a longer code span", () => {
    const { fields, problems } = sliceFields(index("- **Mark:** `` ^`\\w+`$ ``"));
    assert.deepEqual(problems, []);
    assert.equal(fields.Mark.pattern.source, "^`\\w+`$");
  });

  it("reads a pattern that is only a space, as any string that compiles is a pattern", () => {
    const { fields, problems } = sliceFields(index("- **Gap:** ` `", "- **Wide:** `  `"));
    assert.deepEqual(problems, []);
    assert.equal(fields.Gap.pattern.source, " ");
    assert.equal(fields.Wide.pattern.source, "  ");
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
    assert.ok(fields.Parity.pattern.test("M1"));
  });

  it("may sit above the table, and reports problems under the path it is given", () => {
    const text = `# Planning index\n\n## Slice fields\n\n- **Tier:**\n\n## Plans\n\n| Document | Read when |\n| --- | --- |\n| [One](plans/one.md) | Always |\n`;
    const { problems } = sliceFields(text, "elsewhere/plans.md");
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^elsewhere\/plans\.md:5: /);
  });
});

describe("a mistake in the section", () => {
  it("reports a heading at another level or in other capitals, and still reads its items", () => {
    for (const heading of ["### Slice fields", "# Slice fields", "## Slice Fields", "## slice fields"]) {
      const { fields, problems } = sliceFields(`${HEAD}\n${heading}\n\n- **Tier**\n`);
      assert.equal(problems.length, 1, heading);
      assert.ok(problems[0].startsWith(`docs/plans.md:7: The heading "${heading}" must be written exactly as ## Slice fields. `), problems[0]);
      assert.ok(problems[0].endsWith(EXPECTED), problems[0]);
      assert.deepEqual(Object.keys(fields), ["Tier"], heading);
    }
  });

  it("reports a second section and names the first one's line", () => {
    const { fields, problems } = sliceFields(`${index("- **Tier**")}\n## Slice fields\n\n- **Area**\n`);
    assert.equal(problems.length, 1);
    assert.ok(problems[0].startsWith("docs/plans.md:11: The Slice fields section is already given at line 7; keep one. "), problems[0]);
    assert.deepEqual(Object.keys(fields), ["Tier", "Area"]);
  });

  it("reports a list item that does not declare a field", () => {
    for (const line of ["- Parity", "* **Parity**", "1. **Parity**", "- **Parity", "  - **Parity**", "- Parity: `^x$`"]) {
      assert.ok(problemOf([line]).includes(`"${line.trim()}" does not declare a field.`), line);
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
      assert.ok(problemOf([line]).includes(`"${name}" is not a usable field name; a name cannot be empty, start or end with a space, or hold * or :.`), line);
    }
  });

  it("reports a built-in field name", () => {
    for (const name of ["Status", "Merge", "Depends on", "Gates"]) {
      assert.ok(problemOf([`- **${name}**`]).includes(`${name} is already a built-in field (Status, Merge, Depends on, Gates); declare only extra fields.`), name);
      assert.deepEqual(sliceFields(index(`- **${name}:** \`^x$\``)).fields, {}, name);
    }
  });

  it("reports a field declared twice and keeps the first", () => {
    const lines = ["- **Tier:** `^T\\d$`", "- **Area**", "- **Tier**"];
    assert.ok(problemOf(lines, FIRST + 2).includes("Tier is declared more than once; keep one item."));
    assert.ok(sliceFields(index(...lines)).fields.Tier.pattern.test("T1"));
  });

  it("reports text after a name that has no colon", () => {
    for (const line of ["- **Tier** `^T\\d$`", "- **Tier** T1, T2", "- **Tier**: `^T\\d$`"]) {
      assert.ok(problemOf([line]).includes("Tier is followed by text; a pattern goes after a colon inside the bold name, as - **Tier:** `pattern`."), line);
    }
  });

  it("reports a colon with no pattern after it", () => {
    assert.ok(problemOf(["- **Tier:**"]).includes("Tier has a colon but no pattern; write - **Tier** for a field without one."));
  });

  it("reports a pattern that is not one code span", () => {
    for (const value of ["^T\\d$", "`^T\\d$` for tiers", "`^T\\d$", "`^T` or `^U`", "``", "\"^T\\d$\""]) {
      assert.ok(problemOf([`- **Tier:** ${value}`]).includes("The pattern of Tier must be one code span with nothing after it, such as `^T\\d+$`."), value);
    }
  });

  it("reports a pattern that is not a valid regular expression, and shows it", () => {
    const message = problemOf(["- **Tier:** `^[A-Z`"]);
    assert.ok(message.includes("The pattern of Tier is not a valid regular expression: ^[A-Z ("), message);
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

describe("a field named like something every object has", () => {
  const NAMES = ["__proto__", "constructor", "toString", "hasOwnProperty", "valueOf"];
  const plan = (name, value) => ({ name: "one.md", text: `# One\n\n**Status:** active\n\n## Slice 1: First\n\n- **Status:** proposed\n- **${name}:** ${value}\n` });

  it("is declared as an ordinary field, with its pattern", () => {
    for (const name of NAMES) {
      const { fields, problems } = sliceFields(index(`- **${name}:** \`^T\\d$\``, "- **Area**"));
      assert.deepEqual(problems, [], name);
      assert.deepEqual(Object.keys(fields), [name, "Area"], name);
      assert.ok(Object.hasOwn(fields, name), name);
      assert.ok(fields[name].pattern.test("T1"), name);
      assert.equal(Object.getPrototypeOf(fields), Object.prototype, name);
    }
  });

  it("is reported when declared twice", () => {
    for (const name of NAMES) {
      const { fields, problems } = sliceFields(index(`- **${name}**`, `- **${name}**`));
      assert.equal(problems.length, 1, name);
      assert.ok(problems[0].startsWith(`docs/plans.md:10: ${name} is declared more than once; keep one item. `), problems[0]);
      assert.deepEqual(Object.keys(fields), [name], name);
    }
  });

  it("is not a field until the index declares it", () => {
    for (const name of NAMES) {
      const found = checkPlanDocs(HEAD, [plan(name, "T1")], { fields: sliceFields(HEAD).fields }).problems;
      assert.equal(found.length, 1, name);
      assert.ok(found[0].includes(`${name} is not a field; fields are Status, Merge, Depends on, and Gates`), found[0]);
    }
  });

  it("is checked against its pattern and reported under fields, in JSON too", () => {
    for (const name of NAMES) {
      const text = index(`- **${name}:** \`^T\\d$\``);
      const options = { fields: sliceFields(text).fields };
      assert.deepEqual(checkPlanDocs(text, [plan(name, "T1, T2")], options).problems, [], name);
      const bad = checkPlanDocs(text, [plan(name, "T1, high")], options).problems;
      assert.equal(bad.length, 1, name);
      assert.ok(bad[0].includes(`${name} items must match /^T\\d$/, not high`), bad[0]);
      assert.ok(bad[0].includes(`and - **${name}:** … items`), bad[0]);
      const [info] = parsePlans([plan(name, "T1, T2")], options);
      const { fields } = info.slices[0];
      assert.deepEqual(Object.keys(fields), [name], name);
      assert.deepEqual(fields[name], ["T1", "T2"], name);
      assert.deepEqual(JSON.parse(JSON.stringify(fields)), JSON.parse(`{ "${name}": ["T1", "T2"] }`), name);
      assert.equal(JSON.stringify(fields), `{"${name}":["T1","T2"]}`, name);
    }
  });
});

describe("the index check", () => {
  const files = new Set(["one.md"]);
  const plan = (fields) => ({ name: "one.md", text: `# One\n\n**Status:** active\n\n## Slice 1: First\n\n- **Status:** proposed\n${fields}` });

  it("accepts the section beside a table with one row per plan", () => {
    assert.deepEqual(indexProblems("docs/plans.md", index("- **Parity:** `^[A-Z]{1,2}\\d+$`", "- **Tier**"), files), []);
  });

  it("still requires one row per plan, and does not count a field item as a row", () => {
    const found = indexProblems("docs/plans.md", index("- **Tier**", "- **[Two](plans/two.md)**"), new Set(["one.md", "two.md"]));
    assert.equal(found.length, 1);
    assert.match(found[0], /^docs\/plans\.md:1: plans\/two\.md has no row in the planning index/);
  });

  it("reports a mistake in the section with the index's other problems", () => {
    const found = indexProblems("docs/plans.md", index("- **Tier:**"), new Set(["one.md", "two.md"]));
    assert.equal(found.length, 2);
    assert.match(found[0], /^docs\/plans\.md:1: plans\/two\.md has no row/);
    assert.match(found[1], /^docs\/plans\.md:9: Tier has a colon but no pattern/);
  });

  it("makes checkPlanDocs fail on a mistake in the section, whatever options the caller passes", () => {
    const text = index("- **Tier:** `[`");
    for (const options of [undefined, { fields: {} }, { fields: sliceFields(text).fields }]) {
      const result = checkPlanDocs(text, [plan("")], options);
      assert.equal(result.problems.length, 1);
      assert.match(result.problems[0], /^docs\/plans\.md:9: The pattern of Tier is not a valid regular expression/);
    }
  });

  it("checks plans against the fields the caller passes, as the section's reader returns them", () => {
    const text = index("- **Parity:** `^[A-Z]{1,2}\\d+$`");
    const { fields } = sliceFields(text);
    assert.deepEqual(checkPlanDocs(text, [plan("- **Parity:** M12, H5 and AD1\n")], { fields }).problems, []);
    const bad = checkPlanDocs(text, [plan("- **Parity:** M12, twelve\n")], { fields }).problems;
    assert.equal(bad.length, 1);
    assert.match(bad[0], /^docs\/plans\/one\.md:7: .*Parity items must match .*twelve/);
  });
});
