import type { SummaryView } from "../../shared/plan-summary.ts";
import { type AvailableProject, type ProjectSharing, type Task, receiverActivityCoverage } from "../../shared/project.ts";
import { isClosed, isRunning, timeOf } from "../../shared/timeline/index.ts";

export function reportingSource(task: Task): string | null {
  return task.reporter ?? task.machine ?? null;
}

/** Use only the permitted summary keys and reconciled current activity. */
export function liveTimelineProject(
  project: AvailableProject, summary: SummaryView["plans"], source: string | null, plan: string | null,
): AvailableProject {
  const plans = summary.map(({ key, state }) => ({ name: key, title: key, state, startedAt: null, completedAt: null }));
  const slices = summary.flatMap(({ key, slices }) => slices.map(({ id, state }) => ({
    id, state, ref: key + "/" + id, title: key + "/" + id, plan: key,
    anchor: "", authorizedOn: null, merge: null, gates: null, dependsOn: [], summary: "",
    url: null, prs: [], ready: false, authorizedAt: null, startedAt: null, mergedAt: null, mergePr: null,
  })));
  const slicePlans = new Map(slices.map(slice => [slice.ref, slice.plan]));
  const open = new Map(slices.filter(slice => slice.state !== "merged" && !isClosed(slice)).map(slice => [slice.ref, slice.plan]));
  const known = new Set(plans.map(({ name }) => name));
  const sharing = project.sharing;
  const sources = (sharing?.sources ?? []).filter(row => source === null || row.name === source);
  const waits = (sharing?.waits ?? []).filter(wait => (source === null || wait.machine === source)
    && (plan === null || !open.has(wait.sliceRef) || open.get(wait.sliceRef) === plan));
  const activityCoverage = source === null ? sharing?.activityCoverage ?? "unknown" : receiverActivityCoverage(sources);
  const tasks = project.tasks.flatMap(task => {
    if (!task.active || task.evidence !== "current" || (source !== null && reportingSource(task) !== source)) return [];
    const candidate = task.planKey?.slice(0, -3);
    const sliceRef = task.sliceRef !== null && open.has(task.sliceRef) ? task.sliceRef : null;
    const planKey = task.sliceRef === null
      ? candidate !== undefined && known.has(candidate) ? candidate : undefined
      : sliceRef === null ? slicePlans.get(task.sliceRef) : undefined;
    const owner = sliceRef === null ? planKey : open.get(sliceRef);
    if (plan !== null && owner !== undefined && owner !== plan) return [];
    const start = timeOf(task.startedAt);
    const read = timeOf(task.reportedAt);
    const startedAt = isRunning(task) && start !== null && read !== null && start <= read ? task.startedAt : null;
    return [{
      ...task, id: project.id + ":work:" + task.id, sliceRef, planKey, startedAt,
      endedAt: null, queuedAt: null,
    }];
  });
  const visibleSharing: ProjectSharing = {
    localOnly: false, receiver: null, localWaitsProjected: true, activityCoverage, sources, waits,
  };
  return {
    ...project, plans, slices, tasks, sharing: visibleSharing, history: [], reports: [], milestones: [], planVersions: [],
    activeCount: { coverage: activityCoverage === "complete" ? "complete" : "incomplete", verified: tasks.filter(isRunning).length },
    sources: { ...project.sources, plans: summary.length ? "available" : "unavailable",
      assignments: activityCoverage === "complete" ? "available" : activityCoverage === "partial" ? "partial" : "unavailable" },
  };
}
