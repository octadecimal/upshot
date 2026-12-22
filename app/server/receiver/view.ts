import { type AvailableProject, overviewOf } from "../../shared/project.ts";
import type { Receiver, ReceiverProject } from "../machines/index.ts";
import type { SectionStore } from "../sections/index.ts";
import { CombinedActivity, receivedProject } from "../snapshots/index.ts";

/** Rebuild synchronously from current grants and reports. No reader or pending build can overwrite this view. */
export function combinedView(receiver: Receiver, sections: SectionStore, now: () => number) {
  const merged = new Map<string, CombinedActivity>();
  return (discard = false) => {
    if (discard) for (const activity of merged.values()) activity.forgetRevoked(new Set());
    try {
      const state = receiver.refresh();
      const at = now();
      const projects = (state.receiverProjects ?? []).map(project => {
        const { id } = project;
        const combined = merged.get(id) ?? new CombinedActivity();
        merged.set(id, combined);
        const combinedProject = receivedProject(emptyProject(project), receiver, combined, at, state);
        return { ...combinedProject, summary: receiver.summaries.view(state, project) };
      });
      for (const id of merged.keys()) {
        if (projects.some(project => project.id === id)) continue;
        sections.remove(`project:${id}`);
        merged.delete(id);
      }
      for (const project of projects) sections.set({ name: `project:${project.id}`, data: project });
      sections.set({ name: "overview", data: overviewOf(projects) });
    } catch {
      receiver.disconnect();
      for (const id of merged.keys()) sections.remove(`project:${id}`);
      merged.clear();
      sections.set({ name: "overview", data: overviewOf([]) });
    }
  };
}

function emptyProject({ id, label }: ReceiverProject): AvailableProject {
  return {
    id, name: label, state: "available", progress: null, activeCount: { coverage: "incomplete", verified: 0 }, decision: null,
    sharing: { sources: [], waits: [], localOnly: false, receiver: null, activityCoverage: "unknown" },
    sources: { plans: "unavailable", noPlans: false, assignments: "unavailable", assignmentsObservedAt: null,
      worktrees: "unavailable", plansRef: null, plansBehindRef: null, plansCheckoutBehind: null, worktreesTotal: null },
    plans: [], planVersions: [], slices: [], problems: [], graph: { columns: [], independent: [], edges: [], cycles: [] },
    tasks: [], milestones: [], worktrees: [], poolIds: [],
  };
}
