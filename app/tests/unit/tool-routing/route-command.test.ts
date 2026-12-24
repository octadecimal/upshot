import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { run } from "../../../cli/entry.ts";
import { loadRoutingPreferences, projectPreferencesPath, selectAssignment } from "../../../server/routing/index.ts";

function scratch(t: test.TestContext) {
  const home = mkdtempSync(join(tmpdir(), "upshot-route-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  return home;
}

const output = z.object({
  availability: z.string(), routeId: z.string().nullable(), orderedRoutes: z.array(z.string()),
  decisive: z.looseObject({ code: z.string() }).nullable(),
  held: z.array(z.object({ routeId: z.string(), decision: z.object({ code: z.string() }) })),
  preferences: z.array(z.object({ scope: z.string(), source: z.string(), prefer: z.array(z.record(z.string(), z.string())) })),
});

test("route explains stored order without claiming live availability or writing files", async t => {
  const home = scratch(t);
  const prefer = [{ modelProvider: "google" }, { modelProvider: "anthropic" }];
  writeFileSync(projectPreferencesPath(home), JSON.stringify({ version: 1, rules: [{ role: "worker.routine", prefer, reason: "Build order" }] }));
  const { code, stdout, stderr } = await run(["route", "worker.routine", "--project", home], { home });
  assert.equal(code, 0, stderr);
  const answer = output.parse(JSON.parse(stdout));
  assert.equal(answer.availability, "unknown");
  assert.deepEqual(answer.orderedRoutes, []);
  assert.equal(answer.routeId, null);
  assert.deepEqual(answer.preferences, [{ scope: "project", source: "rule", prefer }]);
  assert.deepEqual(readdirSync(home), [".upshot-routing.json"]);
});

test("route matches the selector for every role and reports held credit routes", async t => {
  const home = scratch(t);
  const live = { enabled: true, listed: true, dispatchSupported: true };
  const candidates = [
    { routeId: "first", modelProvider: "google", discovery: live, cost: { kind: "included" } },
    { routeId: "second", modelProvider: "anthropic", discovery: live, cost: { kind: "included" } },
    { routeId: "credits", modelProvider: "openai", discovery: live, cost: { kind: "metered", includedExhausted: true } },
  ];
  const capacity = { now: Date.now(), maxAgeMs: 60_000, pools: [] };
  const roles = ["planner", "planner.deep", "worker.narrow", "worker.routine", "worker.difficult", "reviewer"];
  writeFileSync(projectPreferencesPath(home), JSON.stringify({ version: 1,
    rules: roles.map(role => ({ role, prefer: [{ modelProvider: "anthropic" }], reason: `Order for ${role}` })),
  }));
  const loaded = loadRoutingPreferences({ home, projectRoot: home, now: capacity.now });
  for (const role of roles) {
    const independentOf = role === "reviewer" ? ["google"] : [];
    const [family, difficulty] = role.split(".");
    const task = { role: family, difficulty, authorized: true, bounded: true, requiredCapabilities: [], independentOf };
    const expected = selectAssignment({ ...loaded, task, candidates, capacity, learningHome: home });
    const { code, stdout, stderr } = await run(["route", role, "--project", home, "--input"], {
      home, input: JSON.stringify({ candidates, capacity, task: { bounded: true, independentOf } }),
    });
    assert.equal(code, 0, stderr);
    const answer = output.parse(JSON.parse(stdout));
    assert.equal(answer.routeId, expected.routeId);
    assert.deepEqual(answer.orderedRoutes, expected.eligibleRouteIds);
    assert.deepEqual(answer.decisive, expected.decisive);
    assert.equal(answer.held.find(entry => entry.routeId === "credits")?.decision.code, "credits-need-approval");
  }
  assert.deepEqual(readdirSync(home), [".upshot-routing.json"]);
});

test("route rejects review input without an independence check and refuses approval fields", async t => {
  const home = scratch(t);
  const args = ["route", "reviewer", "--project", home, "--input"];
  const candidates = [{ routeId: "one" }];
  const input = JSON.stringify({ candidates });
  const missing = await run(args, { home, input });
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /independentOf/);
  const approval = await run(args, { home, input: JSON.stringify({ candidates,
    task: { independentOf: ["google"], creditApproval: { routeId: "one" } },
  }) });
  assert.equal(approval.code, 2);
  assert.match(approval.stderr, /creditApproval/);
});

test("route takes a session preference ahead of stored order", async t => {
  const home = scratch(t);
  writeFileSync(projectPreferencesPath(home), JSON.stringify({ version: 1, prefer: [{ modelId: "first" }] }));
  const args = ["route", "worker.routine", "--project", home, "--input"];
  const candidates = ["first", "second"].map(modelId => ({ routeId: modelId, modelId,
    discovery: { enabled: true, listed: true, dispatchSupported: true }, cost: { kind: "included" },
  }));
  const input = JSON.stringify({ candidates, task: { bounded: true }, session: { prefer: [{ modelId: "second" }] } });
  const answer = await run(args, { home, input });
  assert.equal(answer.code, 0, answer.stderr);
  assert.equal(output.parse(JSON.parse(answer.stdout)).decisive?.code, "task-preference");
  assert.equal(output.parse(JSON.parse(answer.stdout)).routeId, "second");
});
