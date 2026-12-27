import type { AvailableHub } from "../shared/hub.ts";
import { countedBranches, type ListedProject, placingOf, type WorkRecord } from "../shared/repository-projects.ts";
import { type DemoPlan, type DemoSlice, merged, task } from "./describe.ts";
import { MAP_CHECK_SESSION } from "./hub-threads.ts";
import { demoProject, type DemoReader, idOf } from "./project.ts";

/** Lantern's projects, as its planning index lists them. */
export const lanternProjects: ListedProject[] = [
  { name: "Beacon", folder: "apps/beacon" },
  { name: "Tidewater", folder: "apps/tidewater" },
  { name: "Quarry", folder: "apps/quarry" },
  { name: "Shared" },
];

const DAY = 24 * 60;

function open(title: string, state: Exclude<DemoSlice["state"], "merged">, more: Partial<DemoSlice> = {}): DemoSlice {
  return { title, state, ...more };
}

function lanternPlan(name: string, area: string | undefined, title: string, slices: readonly DemoSlice[]): DemoPlan {
  return { name, title, state: "active", ...(area !== undefined && { area }), body: `## Goal\n\n${title}.`, slices };
}

const PLANS: readonly DemoPlan[] = [
  lanternPlan("beacon-map-layers", "Beacon", "Map layers", [
    merged("Layer list", 401, -9 * DAY), merged("Show and hide", 402, -8 * DAY), open("Save a view", "active", { from: -5 * DAY, tasks: [task("Sol", "codex", "Implementation", -25)] }), open("Legend", "authorized", { dependsOn: ["shared-parts/3"] }),
  ]),
  lanternPlan("tidewater-charts", "Tidewater", "Tide charts", [
    merged("One station", 403, -7 * DAY), open("Compare stations", "active", { from: -4 * DAY }), open("Print a week", "proposed"),
  ]),
  lanternPlan("shared-parts", "Shared", "Interface parts", [
    merged("Buttons", 404, -11 * DAY), merged("Fields", 405, -10 * DAY), open("Color scales", "authorized"),
  ]),
  lanternPlan("quarry-first-release", "Quarry", "First release", [
    merged("Open a file", 406, -12 * DAY), open("Export", "authorized"),
  ]),
  lanternPlan("repository-scripts", undefined, "Repository scripts", [merged("One command to set up", 407, -14 * DAY)]),
];

/** Only a worktree has it yet. */
const EXPORT_PLAN = lanternPlan("quarry-export", "Quarry", "Export to other tools", [open("Choose a format", "proposed")]);

const BRANCH = "beacon-map-layers-3";

/** Lantern, a repository with four projects, and its Hub section. */
export function lanternDemo(reader: DemoReader, now: number): {
  project: ReturnType<typeof demoProject>["section"];
  hub: AvailableHub;
  documents: ReturnType<typeof demoProject>["documents"];
} {
  const { section, documents } = demoProject({
    number: 0xa6,
    name: "Lantern",
    now,
    plans: PLANS,
    worktreePlans: [{ plan: EXPORT_PLAN, branch: "quarry-export-draft" }],
    projects: lanternProjects,
    sessions: [task("Sol", "codex", "Session", -20, 0, { title: "Check the repository setup" })],
    branches: [BRANCH, "tidewater-charts-2", "try-a-library"],
  }, reader);

  const at = (hoursAgo: number) => new Date(now - hoursAgo * 60 * 60_000).toISOString();
  const trees = section.worktrees.map(({ id, branch }) => ({ id, branch, branchSince: 0 }));
  const placing = placingOf(
    lanternProjects, new Map(section.plans.map(({ name, project }) => [name, project])), section.slices.map(({ ref }) => ref),
  );
  const work = (branch: string | null): WorkRecord[] => {
    const tree = trees.find((one) => one.branch === branch);
    return tree === undefined ? [] : [{ worktreeKey: tree.id, observedAt: now }];
  };
  const activity = [
    { id: "lantern-legend", title: "Fix the overlapping legend", role: "Session" as const, startedAt: at(2), branch: BRANCH },
    { id: "lantern-weekly", title: "Weekly look at dependencies", role: "Session" as const, startedAt: at(26), branch: null },
  ].map(({ branch, ...item }) => {
    const records = work(branch);
    const branches = countedBranches(records, trees, section.slices.map(({ ref }) => ref));
    const project = placing.ofWork(records, trees);
    return { ...item, notFound: null, ...(branches.length > 0 && { branches }), ...(project !== undefined && { project }) };
  });

  const hub: AvailableHub = {
    id: section.id,
    name: section.name,
    status: "available",
    branch: "main",
    commit: idOf(0xd6).slice(0, 40),
    noPlans: false,
    history: "available",
    areas: lanternProjects.map(({ name }) => name),
    projects: lanternProjects.map(({ name }) => ({ name })),
    origin: { host: "github.com", repository: "example/demo" },
    sessionPlans: [{ session: MAP_CHECK_SESSION, plans: ["beacon-map-layers.md"] }],
    plans: section.plans.map((plan, position) => ({
      ...plan, area: PLANS.find((one) => `${one.name}.md` === plan.name)?.area,
      firstSeenAt: new Date(now - (position + 2) * DAY * 60_000).toISOString(), unreadableSlices: 0,
      ...(plan.name === "beacon-map-layers.md" && { follows: "shared-parts.md" }),
    })),
    slices: section.slices,
    problems: section.problems,
    activity: { partial: false, items: activity },
  };

  return { project: section, hub, documents };
}
