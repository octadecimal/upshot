import assert from "node:assert/strict";
import { test } from "node:test";

import { checkPlanDocs, declaredProjects, indexProblems } from "../../server/plan-tools/index.ts";

const AREAS = ["Beacon", "Tidewater", "Quarry", "Shared", "Tooling"];

/** An index whose `## Areas` list the areas, and whose `## Projects` section starts on line 11. */
function index(...projects: string[]): string {
  return ["# Planning index", "", "## Areas", "", ...AREAS.map((area) => `- ${area}`), "", "## Projects", "", ...projects, ""].join("\n");
}

const FIRST = 13;
const found = (text: string) => checkPlanDocs(text, []).problems;
const at = (line: number, message: string) => `docs/plans.md:${String(line)}: ${message}`;
const FORM = "List each project as - **Name:** `folder`, or - **Name** without a folder.";
const FOLDER = "Name the folder from the repository's top, with / between the names, and without \\, : or a part that is empty, . or ...";

test("a list of projects is read in its order, with the folders it names", () => {
  const text = index("- **Beacon:** `apps/beacon`", "- **Shared**", "- **Tidewater:** `tidewater`");
  assert.deepEqual(found(text), []);
  assert.deepEqual(declaredProjects(text), [{ name: "Beacon", folder: "apps/beacon" }, { name: "Shared" }, { name: "Tidewater", folder: "tidewater" }]);
  assert.deepEqual(declaredProjects(text.replaceAll("\n", "\r\n")), declaredProjects(text), "Windows line ends read the same");
});

test("prose around the list is no item, and the next heading ends it", () => {
  const text = index("The products of this repository.", "", "- **Shared**", "", "More about them.", "", "### Older", "", "- **Gone**");
  assert.deepEqual(found(text), []);
  assert.deepEqual(declaredProjects(text), [{ name: "Shared" }]);
});

const BROKEN: readonly (readonly [name: string, lines: readonly string[], line: number, message: string])[] = [
  ["a name that is no declared area", ["- **Shared**", "- **Harbor**"], FIRST + 1, "Project \"Harbor\" is not an area that ## Areas declares."],
  ["a name listed twice", ["- **Shared**", "- **Shared**"], FIRST + 1, "Project \"Shared\" is listed more than once."],
  ["a second section", ["- **Shared**", "", "## Projects", "", "- **Quarry**"], FIRST + 2, "Keep one Projects section."],
  ["an item without a bold name", ["- **Shared**", "- Quarry"], FIRST + 1, FORM],
  ["a colon after the bold name", ["- **Shared**", "- **Quarry**: `apps/quarry`"], FIRST + 1, FORM],
  ["a folder without backticks", ["- **Quarry:** apps/quarry"], FIRST, FORM],
  ["a colon without a folder", ["- **Quarry:**"], FIRST, FORM],
  ["another list marker", ["- **Shared**", "* **Quarry**"], FIRST + 1, FORM],
  ["a numbered item", ["- **Shared**", "1. **Quarry**"], FIRST + 1, FORM],
  ["a nested item", ["- **Shared**", "  - **Quarry**"], FIRST + 1, FORM],
  ["a folder on the next line", ["- **Quarry:**", "`apps/quarry`"], FIRST, FORM],
  ["an item that goes on", ["- **Shared**", "and more"], FIRST + 1, FORM],
  ["two folders", ["- **Quarry:** `apps/quarry`, `tools/quarry`"], FIRST, "Name one folder for a project."],
  ["two folders with a word between", ["- **Quarry:** `apps/quarry` and `tools/quarry`"], FIRST, "Name one folder for a project."],
  ...["/apps/quarry", "C:/apps/quarry", "apps\\quarry", "apps:quarry", "apps//quarry", "apps/quarry/", "./apps", "apps/./quarry", "../quarry", "apps/..", ""].map((folder) =>
    [`the folder "${folder}"`, [`- **Quarry:** \`${folder}\``], FIRST, FOLDER] as const),
  ["the same folder", ["- **Beacon:** `apps/beacon`", "- **Quarry:** `apps/beacon`"], FIRST + 1, "The folder of \"Quarry\" is the folder of \"Beacon\", or one is inside the other."],
  ["a folder that differs only in case", ["- **Beacon:** `apps/beacon`", "- **Quarry:** `Apps/Beacon`"], FIRST + 1, "The folder of \"Quarry\" is the folder of \"Beacon\", or one is inside the other."],
  ["a folder inside another", ["- **Beacon:** `apps`", "- **Quarry:** `Apps/quarry`"], FIRST + 1, "The folder of \"Quarry\" is the folder of \"Beacon\", or one is inside the other."],
  ["a folder that holds another", ["- **Beacon:** `apps/beacon`", "- **Quarry:** `apps`"], FIRST + 1, "The folder of \"Quarry\" is the folder of \"Beacon\", or one is inside the other."],
];

for (const [name, lines, line, message] of BROKEN) {
  test(`check reports ${name}, and no list is read`, () => {
    const text = index(...lines);
    assert.ok(found(text).includes(at(line, message)), found(text).join("\n"));
    assert.deepEqual(indexProblems("docs/plans.md", text, new Set()), found(text));
    assert.deepEqual(declaredProjects(text), []);
  });
}

test("check refuses the name of the entry for what no project has", () => {
  const text = index("- **Not in a project**").replace("- Tooling", "- Not in a project");
  assert.ok(found(text).includes(at(FIRST, "\"Not in a project\" is not a project's name.")), found(text).join("\n"));
  assert.deepEqual(declaredProjects(text), []);
});

test("folders beside each other that only start alike are two folders", () => {
  const text = index("- **Beacon:** `apps/beacon`", "- **Quarry:** `apps/beacon-old`");
  assert.deepEqual(found(text), []);
  assert.equal(declaredProjects(text).length, 2);
});

test("an index that means something else by the heading passes unchanged", () => {
  const area = ["# Planning index", "", "## Areas", "", "- Projects", "- Sync", "", "## Projects", "", "- **Roadmap**", ""].join("\n");
  const noAreas = "# Planning index\n\n## Projects\n\n- **Roadmap** for later\n";
  const prose = index("Our projects are described in the README.", "", "- the first one", "- the **second** one");
  for (const text of [area, noAreas, prose]) {
    assert.deepEqual(found(text), []);
    assert.deepEqual(declaredProjects(text), []);
  }
});

test("an example of the section inside a code block is not the list", () => {
  const text = "# Planning index\n\n## Areas\n\n- Shared\n\n```markdown\n## Projects\n\n- **Nothing**\n```\n";
  assert.deepEqual(found(text), []);
  assert.deepEqual(declaredProjects(text), []);
});

test("a list item or an indented line before the first heading is not part of a section that ends the index", () => {
  const list = index("- **Shared**");
  for (const before of ["- an item", "- **Quarry**", "  an indented line", "- **Harbor:** `x`"]) {
    const text = `${before}\n\n${list}`;
    assert.deepEqual(found(text), [], before);
    assert.deepEqual(declaredProjects(text), [{ name: "Shared" }], before);
  }
});
