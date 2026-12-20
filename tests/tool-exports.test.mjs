import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

const expected = new Map([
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
const ROOT = process.argv[2] ?? join(import.meta.dirname, "..");

function documentedModules(folder) {
  const paths = new Set();
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      for (const name of documentedModules(path)) paths.add(name);
    } else if (entry.name.endsWith(".md")) {
      const text = readFileSync(path, "utf8");
      for (const [module] of text.matchAll(/tools\/(?:plans|routing)\/[a-z-]+\.mjs/g)) paths.add(module);
    }
  }
  return paths;
}

test("every documented plan and routing path has a named export contract", () => {
  for (const path of documentedModules(join(import.meta.dirname, "..", "references"))) {
    assert.ok(expected.has(path), path);
  }
});

for (const [path, names] of expected) {
  test(path, async () => {
    const module = await import(pathToFileURL(join(ROOT, path)).href);
    assert.deepEqual(Object.keys(module).sort(), names);
    for (const name of names) assert.notEqual(module[name], undefined, name);
  });
}

test("the installed selector preserves the diagnostic for invalid capabilities", async () => {
  const { selectAssignment } = await import(pathToFileURL(join(ROOT, "tools/routing/selector.mjs")).href);
  const input = {
    task: { authorized: true, requiredCapabilities: false },
    candidates: [{
      routeId: "worker",
      discovery: { enabled: true, listed: true, dispatchSupported: true }
    }],
    capacity: { now: 0 }
  };
  assert.throws(() => selectAssignment(input), {
    name: "TypeError",
    message: "required.filter is not a function"
  });
});
