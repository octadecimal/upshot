import { overviewOf } from "../shared/project.ts";
import { type DemoPlan, type DemoSlice, task } from "./describe.ts";
import type { Demo } from "./index.ts";
import { demoProject, type DemoReader } from "./project.ts";

const now = Date.UTC(2026, 11, 19, 18, 30);

const OFFLINE: DemoPlan = {
  name: "offline-maps", title: "Offline maps", state: "active", body: "Keep a walking route usable without a connection.",
  slices: [
    { title: "Map tile storage", text: "Keep downloaded tiles in a bounded local store.", state: "merged", pr: 101 },
    { title: "Save trail geometry", text: "Record the trail coordinates for later use.", state: "merged", pr: 102, dependsOn: [1] },
    { title: "Download queue", text: "Resume downloads after losing service.", state: "merged", pr: 103, dependsOn: [1] },
    { id: "Aa", title: "Cache the walking route", text: "Store the route and nearby map tiles together so walkers can follow the trail without service.",
      state: "active", dependsOn: [2, 3], merge: "after testing",
      tasks: [task("Sol", "codex", "Implementation", -28, 0, { title: "Cache the route and map tiles" })] },
    { title: "Show download progress", text: "Show how much of the map is available offline.", state: "active", dependsOn: [3] },
    { title: "Retry missing tiles", text: "Retry incomplete downloads on reconnect.", state: "proposed", dependsOn: [5] },
    { title: "Verify an offline walk", text: "Check the saved route with the device in airplane mode.", state: "authorized", dependsOn: ["Aa", 5] },
  ],
};

const MORE = [
  ["Download elevation profiles", "active", 3, "Preload the climb profile beside each trail."],
  ["Mark offline trailheads", "active", 1, "Draw trailheads from the downloaded map index."],
  ["Show cache size", "active", 2, "Report how much storage this region uses."],
  ["Recover interrupted walks", "active", 2, "Restore the last known position and selected route."],
  ["Handle low storage", "authorized", 10, "Warn walkers before a region fills the device."],
  ["Refresh saved regions", "authorized", 3, "Refresh outdated tiles when the device reconnects."],
  ["Export a route backup", "authorized", 11, "Save a portable copy of the current walk."],
  ["Verify elevation offline", "authorized", 8, "Check the profile with no signal."],
  ["Use large map labels", "proposed", 9, "Keep trail names legible while walking."],
  ["Show region boundaries", "proposed", 9, "Outline the area available without service."],
  ["Schedule overnight updates", "proposed", 13, "Offer downloads while connected to a charger."],
  ["Remove unused regions", "proposed", 12, "Offer a list of old maps before deleting anything."],
  ["Record offline checkpoints", "proposed", 11, "Save trail landmarks to the current route."],
] as const satisfies readonly (readonly [string, DemoSlice["state"], string | number, string])[];

export function restorationDemo(count: "seven" | "twenty" | "hundred", reader: DemoReader, receiver = false): Demo {
  const more: DemoSlice[] = MORE.map(([title, state, parent, text]) => ({ title, state, dependsOn: [parent], text }));
  const tail: DemoSlice[] = Array.from({ length: 80 }, (_, index) => ({
    title: `Check trail segment ${String(index + 21)}`, state: "proposed", text: "Verify that this trail segment stays visible offline.",
  }));
  const slices = [...OFFLINE.slices, ...(count === "seven" ? [] : more), ...(count === "hundred" ? tail : [])];
  const { section, documents } = demoProject({ name: "Atlas", number: 0xb3, now, plans: [{ ...OFFLINE, slices }] }, reader);
  const until = now + 45_000;
  const tasks = section.tasks.flatMap(task => task.sliceRef !== "offline-maps/Aa" ? [task] : [
    { ...task, verifiedChildUntil: until },
    { ...task, id: task.id + "-review", role: "Review" as const, title: "Review the offline cache", verifiedChildUntil: until },
  ]);
  const data = receiver ? { ...section, tasks, subagents: { verified: 2, coverage: "complete" as const, expiresAt: until, deadlines: [until, until] },
    activeCount: { coverage: "complete" as const, verified: tasks.length }, planVersions: [], worktrees: [], summary: {
    coverage: "available" as const, source: "Desktop", lastRead: now, expiresAt: now + 60_000,
    plans: section.plans.map(plan => ({ key: plan.name.replace(/\.md$/, ""), state: plan.state,
      slices: section.slices.filter(slice => slice.plan === plan.name).map(({ id, state }) => ({ id, state })) })),
  } } : section;
  return {
    now, documents: receiver ? [] : documents, stale: [],
    sections: [{ name: `project:${section.id}`, data }, { name: "overview", data: overviewOf([data]) },
      ...(receiver ? [] : [
        { name: "quota" as const, data: { coverage: "unavailable" as const, pools: [] } },
        { name: "inbox" as const, data: { questions: [], replies: [], readPlans: [] } },
        { name: "devices" as const, data: { devices: [] } },
      ])],
  };
}
