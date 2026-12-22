import type { ProjectSection, Task } from "../../shared/project.ts";
import { isRunning } from "../../shared/timeline/index.ts";
import { useActivityNow, useIsConnected } from "./store.ts";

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
  if (!connected) return null;
  const verified = project.tasks?.filter(task => task.sliceRef === ref && isVerifiedChild(task, now)).length ?? 0;
  const report = project.subagents;
  const complete = report?.coverage === "complete" && report.expiresAt !== null
    && report.expiresAt > now && report.verified === verified;
  return verified || complete ? { verified, complete } : null;
}
