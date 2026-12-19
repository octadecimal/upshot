import type { AvailableProject, Slice, Task } from "../../shared/project.ts";

type Dependency = string | { on: string; merged?: boolean };

/** One slice. `sync/3` belongs to `sync.md`, and what it waits for is merged only when that is said. */
export function slice(ref: string, state: Slice["state"], dependsOn: readonly Dependency[] = [], more: Partial<Slice> = {}): Slice {
  const [plan = "", id = ""] = ref.split("/");
  return {
    id, ref, state, plan: `${plan}.md`, title: `Title of ${ref}`, summary: "", authorizedOn: null, merge: null, gates: null, anchor: `slice-${id}`, url: null, prs: [],
    ready: false, authorizedAt: null, startedAt: null, mergedAt: null, mergePr: null,
    dependsOn: dependsOn.map((one) => typeof one === "string" ? { text: one, target: one, resolved: false } : { text: one.on, target: one.on, resolved: one.merged ?? false }),
    ...more,
  };
}

export function planNamed(name: string, title: string): AvailableProject["plans"][number] {
  return { name, title, state: "active", startedAt: null, completedAt: null };
}

/** The plans of the 3.x tests: one under way, one with every state, and one that is finished. */
export function richPlans(): Pick<AvailableProject, "plans" | "slices"> {
  return {
    plans: [planNamed("release-24.md", "Release 2.4"), planNamed("saved-views.md", "Saved views"), planNamed("legacy-done.md", "Legacy cleanup")],
    slices: [
      slice("release-24/1", "merged", [], { title: "Shared search index", ready: true }),
      slice("release-24/2", "merged", [{ on: "release-24/1", merged: true }], { title: "Export schema & streaming types", ready: true }),
      slice("release-24/3", "in progress", [{ on: "release-24/1", merged: true }], { title: "Search filters & keyboard nav", summary: "Facet pills, Escape-to-clear, and roving focus." }),
      slice("release-24/4", "authorized", ["release-24/3"], { title: "CSV streaming export", summary: "Stream filtered rows without buffering in memory." }),
      slice("release-24/5", "proposed", [], { title: "Empty states & recovery" }),
      slice("saved-views/1", "authorized", [{ on: "release-24/1", merged: true }], { title: "Persist named filter presets", ready: true }),
      slice("saved-views/2", "authorized", ["saved-views/1"], { title: "Shareable preset links" }),
      slice("saved-views/3", "superseded", [], { title: "Old preset format" }),
      slice("saved-views/4", "not kept", [], { title: "Unused cloud sync" }),
      slice("legacy-done/1", "merged", [], { title: "Archive historical docs", ready: true }),
    ],
  };
}

export function task(id: string, more: Partial<Task> = {}): Task {
  return {
    id, title: `Task ${id}`, role: "Implementation", source: null, sliceRef: null, state: "started", active: true, evidence: "current", reportedAt: null, note: null, noteAt: null,
    quietSince: null, startedAt: null, endedAt: null, prOpenedAt: null, ciGreenAt: null, harness: null, model: null, subscription: null, rationale: null, learning: null, poolIds: [], ...more,
  };
}

/** A project with nothing in it, apart from what a test adds. */
export function project(name: string, more: Partial<AvailableProject> = {}): AvailableProject {
  return {
    id: name.charCodeAt(0).toString(16).padStart(64, "0"), name, state: "available", progress: null, activeCount: { coverage: "complete", verified: 0 }, decision: null,
    sources: {
      plans: "available", noPlans: false, assignments: "available", worktrees: "available", assignmentsObservedAt: null, plansRef: null, plansBehindRef: null,
      plansCheckoutBehind: null, worktreesTotal: null,
    },
    plans: [], planVersions: [], slices: [], problems: [], graph: { columns: [], independent: [], edges: [], cycles: [] }, tasks: [], milestones: [], worktrees: [], poolIds: [], ...more,
  };
}
