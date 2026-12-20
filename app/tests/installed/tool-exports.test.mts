import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

const expected = new Map<string, string[]>([
  ["tools/dashboard/cli.mjs", ["runDashboard"]],
  ["tools/dashboard/observations.mjs", ["publishObservation", "readObservations"]],
  ["tools/dashboard/plan-history.mjs", ["readPlanHistory"]],
  ["tools/dashboard/registry.mjs", ["openRegistry", "privateDirectory", "readLocalJson", "writePrivate"]],
  ["tools/dashboard/slice-browser.mjs", ["runSliceBrowser"]],
  ["tools/dashboard/t3-reconciliation.mjs", ["reconcileT3Observations"]],
  [
    "tools/plans/cli.mjs",
    [
      "loadPlans",
      "run"
    ]
  ],
  [
    "tools/plans/plan-queries.mjs",
    [
      "USAGE",
      "readySlices",
      "runQuery",
      "statusSlices",
      "usage"
    ]
  ],
  [
    "tools/plans/plan-status.mjs",
    [
      "checkPlanDocs",
      "headingAnchor",
      "indexProblems",
      "namedRef",
      "namedSlice",
      "parsePlans",
      "planProblems",
      "sliceFields"
    ]
  ],
  [
    "tools/routing/antigravity-evidence.mjs",
    [
      "ANTIGRAVITY_GROUPS",
      "antigravityGroupFor",
      "antigravityQuestionGroups",
      "antigravityRoutingEvidence"
    ]
  ],
  [
    "tools/routing/assignments.mjs",
    [
      "reconcileAssignment",
      "routeAssignments"
    ]
  ],
  [
    "tools/routing/capacity.mjs",
    [
      "capacityEvidence",
      "estimateBuild",
      "interpretCapacity"
    ]
  ],
  [
    "tools/routing/claude-evidence.mjs",
    [
      "claudeRoutingEvidence"
    ]
  ],
  [
    "tools/routing/codex-evidence.mjs",
    [
      "allowanceCost",
      "codexRoutingEvidence"
    ]
  ],
  [
    "tools/routing/learning-cli.mjs",
    [
      "runLearning"
    ]
  ],
  [
    "tools/routing/learning.mjs",
    [
      "EFFORT_SUFFIXES",
      "modelRevision",
      "openLearningStore",
      "sameDispatchedModel"
    ]
  ],
  [
    "tools/routing/preferences.mjs",
    [
      "PROJECT_PREFERENCES_FILE",
      "loadRoutingPreferences",
      "mergeRoutingPreferences",
      "parseRoutingPreferences",
      "personalPreferencesPath",
      "projectPreferencesPath",
      "readRoutingPreferences"
    ]
  ],
  [
    "tools/routing/profiles.mjs",
    [
      "MODEL_PROVIDERS",
      "PROFILES",
      "PROFILE_KEYS",
      "attachProfile",
      "modelFamily",
      "profileFor"
    ]
  ],
  [
    "tools/routing/recovery.mjs",
    [
      "openOwnershipLedger",
      "ownershipReleaseDigest"
    ]
  ],
  [
    "tools/routing/selector.mjs",
    [
      "selectAssignment"
    ]
  ]
]);
const ROOT = process.argv[2] ?? join(import.meta.dirname, "../../..");

function documentedModules(folder: string): Set<string> {
  const paths = new Set<string>();
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory() && entry.name !== "plans") {
      for (const name of documentedModules(path)) paths.add(name);
    } else if (entry.name.endsWith(".md")) {
      const text = readFileSync(path, "utf8");
      for (const [module] of text.matchAll(/tools\/(?:dashboard|plans|routing)\/[a-z0-9-]+\.mjs/g)) paths.add(module);
    }
  }
  return paths;
}

test("every documented plan and routing path has a named export contract", () => {
  for (const folder of ["docs", "references"]) {
    for (const path of documentedModules(join(import.meta.dirname, "../../..", folder))) assert.ok(expected.has(path), path);
  }
});

for (const [path, names] of expected) {
  test(path, async () => {
    const module: unknown = await import(pathToFileURL(join(ROOT, path)).href);
    assert.ok(module && typeof module === "object");
    assert.deepEqual(Object.keys(module).sort(), names);
    for (const name of names) assert.notEqual(field(module, name), undefined, name);
  });
}

function field(value: unknown, key: string): unknown {
  if (value === null || typeof value !== "object") return undefined;
  return Object.getOwnPropertyDescriptor(value, key)?.value;
}

function call(value: unknown, key: string, arg: unknown): unknown {
  const operation = field(value, key);
  assert.equal(typeof operation, "function");
  if (typeof operation !== "function") throw new Error(`Missing export ${key}`);
  return Reflect.apply(operation, value, [arg]);
}

test("the installed selector preserves the diagnostic for invalid capabilities", async () => {
  const selector: unknown = await import(pathToFileURL(join(ROOT, "tools/routing/selector.mjs")).href);
  const input = {
    task: { authorized: true, requiredCapabilities: false },
    candidates: [{
      routeId: "worker",
      discovery: { enabled: true, listed: true, dispatchSupported: true }
    }],
    capacity: { now: 0 }
  };
  assert.throws(() => call(selector, "selectAssignment", input), {
    name: "TypeError",
    message: "required.filter is not a function"
  });
});

test("the installed ledger preserves the diagnostics for null release evidence", async t => {
  const recovery: unknown = await import(pathToFileURL(join(ROOT, "tools/routing/recovery.mjs")).href);
  function ledger() {
    const directory = mkdtempSync(join(tmpdir(), "upshot-release-contract-"));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    const store = call(recovery, "openOwnershipLedger", directory);
    return { id: field(store, "id"), change: (request: unknown) => call(store, "change", request) };
  }
  const source = ledger();
  const destination = ledger();
  const revision = { commit: "a".repeat(40), branch: "test", dirty: null, pr: null, design: null };
  const assignment = { id: "task", kind: "work", attemptId: "attempt", state: "started" };
  const authority = { task: assignment.id, kind: assignment.kind, scope: null, revision,
    source: "original-message", constraints: [] };
  const live = { processesReconciled: true, revision };
  const first = source.change({ operation: "begin", owner: "first", expected: null, assignment,
    authority: { ...authority, owner: "first", operation: "begin" },
    live: { ...live, initialOwner: { owner: "first", attempt: assignment.attemptId, source: "dispatch" } } });
  const to = { store: destination.id, owner: "second" };
  const stopped = { ...assignment, state: "completed" };
  const release = { operation: "release", owner: "first", expected: field(first, "token"), assignment: stopped, to,
    authority: { ...authority, owner: "first", operation: "release" },
    live: { ...live, outgoing: { owner: "first", attempt: assignment.attemptId, state: "stopped", source: "harness" },
      release: { source: "original-release-message", token: field(first, "token"), to } } };
  const explicitRelease = { name: "Error", message: "Expected an explicit release to the new owner for this checkpoint" };
  assert.throws(() => source.change({ ...release, to: null }), explicitRelease);
  assert.throws(() => source.change({ ...release, live: { ...release.live, release: null } }), explicitRelease);
  const released = source.change(release);
  assert.throws(() => destination.change({ operation: "accept", owner: "second", expected: null,
    assignment: stopped, released, authority: { ...authority, owner: "second", operation: "accept" },
    live: { ...live, release: null } }), { name: "Error", message: "Expected a verified release" });
});
