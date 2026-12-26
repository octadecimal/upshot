import { type AvailableHub, type HubPlan } from "../shared/hub.ts";
import { overviewOf, type Slice } from "../shared/project.ts";
import type { SectionContent } from "../shared/sections.ts";
import { type DemoPlan, merged } from "./describe.ts";
import { harborActivity, harborKept, harborPhoneActivity } from "./hub-activity.ts";
import { harborAreas, withHarborHeaders } from "./hub-areas.ts";
import type { Demo } from "./index.ts";
import { demoProject, type DemoReader, idOf } from "./project.ts";

const HUB_NOW = Date.UTC(2026, 11, 23, 14, 0);
const DAY = 24 * 60 * 60 * 1000;

const LONG_PLAN: DemoPlan = {
  name: "platform-migration",
  title: "Platform migration and modular runtime boundaries across workspaces",
  state: "active",
  body: "## Goal\n\nMove each workspace to strict module boundaries without breaking existing callers.",
  slices: [
    merged("Core schema extraction", 301, -400),
    merged("Shared validation helpers", 302, -350),
    merged("Read-only snapshot adapter", 303, -300),
    merged("Client store subscriptions", 304, -240),
    merged("Route parameter parser", 305, -180),
    { title: "Workspace boundary lint rule", state: "active", from: -90, dependsOn: [1, 2], merge: "on green" },
    { title: "Lazy module entry points", state: "active", from: -60, dependsOn: [3], merge: "after testing" },
    { title: "History reader migration", state: "authorized", dependsOn: [4], merge: "on green" },
    { title: "Worktree link resolver", state: "authorized", dependsOn: [5], merge: "after testing" },
    { title: "Legacy adapter removal", state: "proposed", dependsOn: [6, 7] },
    { title: "End-to-end boundary checks", state: "proposed", dependsOn: [8, 9] },
    { title: "Release readiness audit", state: "proposed", dependsOn: [10, 11] },
  ],
};

const WORKTREE_LONG_PLAN: DemoPlan = {
  ...LONG_PLAN,
  body: "## Goal\n\nWorktree draft: move each workspace to strict module boundaries.",
};

const FINISHED_PLAN: DemoPlan = {
  name: "initial-release",
  title: "Initial project setup and baseline checks",
  state: "active",
  body: "## Goal\n\nEstablish repository checks and baseline documentation.",
  slices: [
    merged("Repository layout", 101, -2000),
    merged("Lint and typecheck", 102, -1900),
    merged("Unit test harness", 103, -1800),
    merged("Contribution guide", 104, -1700),
  ],
};

const REPLACED_PLAN: DemoPlan = {
  name: "legacy-sync",
  title: "Legacy polling sync",
  state: "active",
  body: "## Goal\n\nSuperseded by event-driven sync.",
  slices: [
    merged("Initial polling loop", 120, -1200),
    { title: "Retry queue", state: "proposed", dependsOn: [1] },
    { title: "Backoff scheduler", state: "proposed", dependsOn: [1] },
  ],
};

const UNDATED_PLAN: DemoPlan = {
  name: "early-notes",
  title: "Early architecture notes",
  state: "active",
  body: "## Goal\n\nCapture early architecture decisions.",
  slices: [
    merged("Initial sketch", 110, -1500),
    { title: "Follow-up notes", state: "proposed", dependsOn: [1] },
  ],
};

const EMPTY_PLAN: DemoPlan = {
  name: "empty-backlog",
  title: "Empty backlog placeholder",
  state: "proposed",
  body: "## Goal\n\nPlaceholder plan with no slices yet.",
  slices: [],
};

const UNREADABLE_PLAN: DemoPlan = {
  name: "broken-slice",
  title: "Incremental cache warming",
  state: "active",
  body: "## Goal\n\nWarm caches incrementally at startup.",
  slices: [
    merged("Cache index format", 210, -600),
    { title: "Background prefetcher", state: "authorized", dependsOn: [1] },
  ],
};

const CONTRADICTORY_PLAN: DemoPlan = {
  name: "contradiction",
  title: "Telemetry export pipeline",
  state: "active",
  body: "## Goal\n\nExport bounded telemetry summaries.",
  slices: [
    merged("Summary schema", 180, -800),
    { title: "Batch serializer", state: "active", from: -120, dependsOn: [1] },
    { title: "Retention pruning", state: "proposed", dependsOn: [2] },
  ],
};

const PLANS = [
  LONG_PLAN,
  FINISHED_PLAN,
  REPLACED_PLAN,
  EMPTY_PLAN,
  UNREADABLE_PLAN,
  CONTRADICTORY_PLAN,
] as const;

const WORKTREE_ONLY_PLAN: DemoPlan = {
  ...UNDATED_PLAN,
  body: "## Goal\n\nWorktree-only draft of early architecture notes.",
};

function extraSlice(plan: string, id: string, title: string, state: Slice["state"]): Slice {
  return {
    id,
    ref: `${plan.replace(/\.md$/, "")}/${id}`,
    title,
    state,
    authorizedOn: null,
    merge: null,
    gates: null,
    anchor: `slice-${id}`,
    dependsOn: [],
    plan,
    summary: title,
    url: null,
    prs: [],
    ready: state === "authorized",
    authorizedAt: null,
    startedAt: null,
    mergedAt: null,
    mergePr: null,
  };
}

/** Builds the invented Harbor project and its Hub section for demo scenarios. */
export function harborDemo(reader: DemoReader, now = HUB_NOW): {
  now: number;
  project: ReturnType<typeof demoProject>["section"];
  hub: AvailableHub;
  documents: ReturnType<typeof demoProject>["documents"];
} {
  const { section, documents } = demoProject({
    number: 0xa4,
    name: "Harbor",
    now,
    plans: PLANS,
    worktreePlans: [
      { plan: WORKTREE_LONG_PLAN, branch: "hub-modular-draft" },
      { plan: WORKTREE_ONLY_PLAN, branch: "early-notes-draft" },
    ],
  }, reader);

  const at = (daysAgo: number) => new Date(now - daysAgo * DAY).toISOString();
  const firstSeen: Record<string, string | null> = {
    "platform-migration.md": at(1),
    "empty-backlog.md": at(2),
    "broken-slice.md": at(3),
    "contradiction.md": at(4),
    "legacy-sync.md": at(5),
    "initial-release.md": at(8),
    "early-notes.md": null,
  };
  const stateOverride: Record<string, HubPlan["state"]> = {
    "initial-release.md": "complete",
    "legacy-sync.md": "superseded",
    "contradiction.md": "complete",
  };
  const unreadableOverride: Record<string, number> = {
    "broken-slice.md": 1,
  };

  // What the plans' headers state. Legacy sync names another plan than one of its slices does.
  const statements: Record<string, Pick<HubPlan, "replacedBy" | "retired" | "affects">> = {
    "platform-migration.md": { affects: { areas: ["Workspaces", "Storage"], unknown: [] } },
    "legacy-sync.md": {
      replacedBy: { text: "[Platform migration](platform-migration.md)", targets: [{ plan: "platform-migration.md", slice: null }] },
    },
    "contradiction.md": { retired: "The export was removed when telemetry was dropped." },
  };

  const hubPlans: HubPlan[] = [
    ...section.plans.map((plan) => ({
      ...plan,
      ...statements[plan.name],
      state: stateOverride[plan.name] ?? plan.state,
      firstSeenAt: firstSeen[plan.name] ?? null,
      unreadableSlices: unreadableOverride[plan.name] ?? 0,
    })),
    {
      name: "early-notes.md",
      title: UNDATED_PLAN.title,
      state: "active",
      startedAt: null,
      completedAt: null,
      firstSeenAt: null,
      unreadableSlices: 0,
    },
  ];

  const hubSlices: Slice[] = [
    ...section.slices.map((slice) => {
      if (slice.ref === "platform-migration/6") {
        return {
          ...slice,
          dependsOn: [...slice.dependsOn, { text: "initial-release/4", resolved: true, target: "initial-release/4" }],
        };
      }
      // A slice of the replaced plan, so that "Relied on by" has one that its open count leaves out.
      if (slice.ref === "legacy-sync/2" || slice.ref === "contradiction/2") {
        return {
          ...slice,
          dependsOn: [...slice.dependsOn, { text: "initial-release/4", resolved: true, target: "initial-release/4" }],
        };
      }
      return slice;
    }),
    extraSlice("legacy-sync.md", "4", "Old delta protocol", "superseded"),
    extraSlice("legacy-sync.md", "5", "Legacy socket fallback", "not kept"),
    extraSlice("legacy-sync.md", "6", "Offline merge rules", "superseded"),
    extraSlice("early-notes.md", "1", "Initial sketch", "merged"),
    extraSlice("early-notes.md", "2", "Follow-up notes", "proposed"),
  ];

  const hub: AvailableHub = {
    id: section.id,
    name: section.name,
    status: "available",
    branch: "main",
    commit: idOf(0xd4).slice(0, 40),
    noPlans: false,
    history: "available",
    areas: harborAreas,
    plans: withHarborHeaders(hubPlans),
    slices: hubSlices,
    problems: [],
    replacements: [
      { slice: "legacy-sync/4", text: "[Prefetcher](broken-slice.md#slice-2)", targets: [{ plan: "broken-slice.md", slice: "broken-slice/2" }] },
      { slice: "legacy-sync/6", text: "the later merge design", targets: [] },
    ],
    activity: harborActivity(now),
  };

  return { now, project: section, hub, documents };
}

/** Builds an invented project exercising all Slice 2 Hub plan cases. */
export function hubDemo(reader: DemoReader): Demo {
  const { now, project, hub, documents } = harborDemo(reader);
  const sections: SectionContent[] = [
    { name: `project:${project.id}`, data: project },
    { name: `hub:${project.id}`, data: hub },
    { name: "overview", data: overviewOf([project]) },
    { name: "quota", data: { coverage: "unavailable", pools: [] } },
    { name: "inbox", data: { questions: [], replies: [], readPlans: [] } },
    { name: "devices", data: { devices: [] } },
  ];

  return { now, documents, stale: [], sections, phoneActivity: { [project.id]: harborPhoneActivity(now) }, kept: { project: project.id, items: harborKept(now) } };
}
