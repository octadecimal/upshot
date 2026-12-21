import type { MachineWait, ProjectSection, Task } from "../../shared/project.ts";
import type { WorkspaceView } from "../../shared/receiver-workspace.ts";
import { isRunning, timeOf } from "../../shared/timeline/index.ts";

export type Report = { id: string; plan: string | null; slice: string | null } & (
  | { kind: "work"; task: Task; at: number | null }
  | { kind: "wait"; wait: MachineWait; at: number }
);

export function receiverReports(project: ProjectSection, snapshots: WorkspaceView["snapshots"], only: string | null): Report[] {
  const live = project.state === "available" ? project.summary : undefined;
  const saved = snapshots.find(row => row.kind === "plans" && row.project === project.id);
  const plans = live?.coverage === "available" ? live.plans : saved?.kind === "plans" ? saved.plans : [];
  const planKeys = new Set(plans.map(plan => plan.key));
  const slices = new Map(plans.flatMap(plan => plan.slices.map(slice => [plan.key + "/" + slice.id, plan.key] as const)));
  const placement = (ref: string | null, planKey: string | null | undefined) => {
    if (ref !== null) {
      const plan = slices.get(ref) ?? null;
      return { plan, slice: plan === null ? null : ref };
    }
    const plan = planKey?.endsWith(".md") ? planKey.slice(0, -3) : null;
    return { plan: plan !== null && planKeys.has(plan) ? plan : null, slice: null };
  };
  const work: Report[] = (project.tasks ?? []).filter(task => task.active && task.evidence === "current").map(task => {
    const start = timeOf(task.startedAt);
    const read = timeOf(task.reportedAt);
    const at = isRunning(task) && start !== null && read !== null && start <= read ? start : null;
    return { kind: "work", id: project.id + ":work:" + task.id, task, at, ...placement(task.sliceRef, task.planKey) };
  });
  const waits: Report[] = (project.sharing?.waits ?? []).map(wait => ({
    kind: "wait", id: project.id + ":wait:" + wait.id, wait, at: wait.at, ...placement(wait.sliceRef, null),
  }));
  return [...work, ...waits].filter(row => only === null || row.plan === null || row.plan === only);
}
