import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { z } from "zod";

import { run } from "../../../server/plan-tools/index.ts";
import { commit, git } from "../git-fixture.ts";

const entry = fileURLToPath(new URL("../../../cli/entry.ts", import.meta.url));
const field = (name: string, value: string) => `- **${name}:** ${value}\n`;
const slice = (id: number, fields = "") =>
  `### Slice ${String(id)}: Example ${String(id)}\n\n- **Status:** authorized on Dec 1, 2026\n${fields}\nWork.\n\n`;
const plan = (...slices: string[]) => `# Example\n\n**Status:** active\n\n${slices.join("")}`;
const INDEX = "# Plans\n\n| Plan | Read when |\n| --- | --- |\n| [Atlas](plans/atlas.md) | Example |\n";

function fixture(t: TestContext, body: string, index = INDEX) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "upshot-touches-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  git(root, "init", "-q", "-b", "main");
  commit(root, { "docs/plans.md": index, "docs/plans/atlas.md": body, "lib/old.ts": "export const value = 1;\n" }, "Add plans");
  git(root, "switch", "-q", "-c", "atlas-1");
  return root;
}

const rows = z.array(z.looseObject({
  ref: z.string(), risk: z.array(z.string()).optional(), touches: z.array(z.string()).optional(),
  fields: z.record(z.string(), z.array(z.string())),
}));
const status = (root: string) => rows.parse(JSON.parse(run(["plans", "status", "--json"], root).stdout));
const report = z.strictObject({
  version: z.literal(1), refs: z.array(z.string()), base: z.string(), checked: z.boolean(),
  missing: z.array(z.string()), changed: z.number(), outside: z.array(z.string()),
});
const touches = (root: string, ...args: string[]) => {
  const result = run(["plans", "touches", ...args, "--json"], root);
  assert.equal(result.code, 0, result.stderr);
  return report.parse(JSON.parse(result.stdout));
};

void test("reads Risk and Touches, and leaves them out when a slice has neither", (t) => {
  const root = fixture(t, plan(
    slice(1, field("Risk", "security, shared protocol and data") + field("Touches", "`app/**/*.ts`, docs/")),
    slice(2),
  ));
  const [first, second] = status(root);
  assert.deepEqual(first?.risk, ["security", "shared protocol", "data"]);
  assert.deepEqual(first.touches, ["app/**/*.ts", "docs/"]);
  assert.deepEqual(Object.keys(second ?? {}).filter((key) => key === "risk" || key === "touches"), []);
  assert.match(run(["plans", "status", "atlas/1"], root).stdout, /risk: security, shared protocol, data/);
});

void test("fails an unknown risk and a path pattern outside the grammar", (t) => {
  for (const [name, value] of [["Risk", "performance"], ["Risk", "Security"], ["Touches", "../lib"], ["Touches", "lib\\old.ts"], ["Touches", "``"]] as const) {
    const result = run(["plans", "check"], fixture(t, plan(slice(1, field(name, value)))));
    assert.equal(result.code, 1, `${name}: ${value}`);
    assert.match(result.stderr, new RegExp(`${name} items must`));
  }
});

void test("keeps a project's own Risk and Touches and acts on neither", (t) => {
  const index = `${INDEX}\n## Slice fields\n\n- **Risk:** \`^R\\d$\`\n- **Touches**\n`;
  const root = fixture(t, plan(slice(1, field("Risk", "R1") + field("Touches", "the billing service"))), index);
  const [row] = status(root);
  assert.deepEqual(row?.fields, { Risk: ["R1"], Touches: ["the billing service"] });
  assert.deepEqual(Object.keys(row).filter((key) => key === "risk" || key === "touches"), []);
  commit(root, { "other.txt": "changed" });
  assert.deepEqual(touches(root, "atlas/1"), {
    version: 1, refs: ["atlas/1"], base: git(root, "rev-parse", "main").trim(),
    checked: false, missing: ["atlas/1"], changed: 1, outside: [],
  });
});

void test("warns about both sides of a rename and never fails for it", (t) => {
  const root = fixture(t, plan(slice(1, field("Touches", "src/**")), slice(2, field("Touches", "lib/")), slice(3)));
  git(root, "mv", "lib/old.ts", "src.ts");
  commit(root, { "src/new.ts": "new", "docs/plans/atlas.md": plan(slice(1, field("Touches", "src/**")), slice(2, field("Touches", "lib/")), slice(3), "Done.\n") });
  writeFileSync(join(root, "loose.txt"), "untracked");
  assert.deepEqual(touches(root, "atlas/1").outside, ["lib/old.ts", "loose.txt", "src.ts"]);
  assert.deepEqual(touches(root, "atlas/1", "atlas/2").outside, ["loose.txt", "src.ts"]);
  const shared = touches(root, "atlas/1", "atlas/3");
  assert.deepEqual([shared.checked, shared.missing, shared.outside], [false, ["atlas/3"], []]);
  const text = run(["plans", "touches", "atlas/1", "--base", "main"], root);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /warning: src\.ts is outside the Touches of atlas\/1/);
  assert.match(run(["plans", "touches", "atlas/3"], root).stdout, /Not checked: atlas\/3 has no Touches/);
});

void test("touches rejects what it cannot read", (t) => {
  const root = fixture(t, plan(slice(1, field("Touches", "lib/"))));
  for (const args of [[], ["atlas/9"], ["atlas"], ["atlas/1", "--base"], ["atlas/1", "--base", "missing"], ["atlas/1", "--all"]]) {
    assert.equal(run(["plans", "touches", ...args], root).code, 2, args.join(" "));
  }
});

void test("build plan reads Touches from the plan, and the coordinator's record wins", (t) => {
  const body = plan(slice(1, field("Risk", "data") + field("Touches", "app/**")), slice(2, field("Touches", "app/main.ts")), slice(3));
  const root = fixture(t, body);
  git(root, "switch", "-q", "main");
  const build = (...args: string[]) => spawnSync(process.execPath, [entry, "build", ...args], { cwd: root, encoding: "utf8" });
  const order = z.looseObject({
    slices: z.array(z.looseObject({ ref: z.string(), touches: z.array(z.string()).nullable() })),
    overlaps: z.array(z.looseObject({ status: z.string() })),
  });
  const planned = build("plan", "atlas", "--json");
  assert.deepEqual(order.parse(JSON.parse(planned.stdout)).overlaps.map(({ status: s }) => s), ["shared", "unknown", "unknown"]);
  writeFileSync(join(root, "record.json"), JSON.stringify({ touches: { "atlas/2": ["docs/"], "atlas/3": ["tests/"] } }));
  const recorded = order.parse(JSON.parse(build("plan", "atlas", "--record", "record.json", "--json").stdout));
  assert.deepEqual(recorded.slices.map(({ touches: paths }) => paths), [["app/**"], ["docs/"], ["tests/"]]);
  assert.deepEqual(recorded.overlaps.map(({ status: s }) => s), ["none", "none", "none"]);
  writeFileSync(join(root, "order.json"), planned.stdout);
  const prompted = (review: unknown) => {
    writeFileSync(join(root, "context.json"), JSON.stringify({ review }));
    return build("prompt", "atlas/1", "--order", "order.json", "--context", "context.json").stdout;
  };
  assert.match(prompted({ providers: ["north"] }), /atlas\/1 has a risk \(data\)\..*waits for the owner/);
  assert.doesNotMatch(prompted("none"), /has a risk/);
  commit(root, { "docs/plans/atlas.md": body.replace("app/main.ts", "other/") });
  const stale = build("prompt", "atlas/1", "--order", "order.json");
  assert.equal(stale.status, 2);
  assert.match(stale.stderr, /stale/i);
});
