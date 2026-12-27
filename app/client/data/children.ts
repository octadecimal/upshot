import type { ProjectSection, Task } from "../../shared/project.ts";
import { isRunning } from "../../shared/timeline/index.ts";
import { useActivityNow, useIsConnected, useProject } from "./store.ts";

export function isVerifiedChild(task: Task, now: number) {
  return isRunning(task) && task.verifiedChildUntil !== undefined && task.verifiedChildUntil > now;
}

export function useVerifiedChild(task: Task | null) {
  const now = useActivityNow();
  const connected = useIsConnected();
  return connected && task !== null && isVerifiedChild(task, now);
}

export function useSliceSubagents(project: ProjectSection, ref: string) {
  const now = useActivityNow();
  const connected = useIsConnected();
  const whole = useProject(project.id)?.data;
  return connected ? sliceSubagents(project.state === "available" && project.projects?.length ? whole ?? project : project, ref, now) : null;
}

export function sliceSubagents(project: ProjectSection, ref: string, now: number) {
  const attributed = project.tasks?.filter(task => task.sliceRef !== null && isVerifiedChild(task, now)) ?? [];
  const verified = attributed.filter(task => task.sliceRef === ref).length;
  const report = project.subagents;
  const complete = report?.coverage === "complete" && report.expiresAt !== null
    && report.expiresAt > now && report.verified === attributed.length;
  return verified || complete ? { verified, complete } : null;
}
