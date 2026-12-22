import type { ProjectSection } from "../../shared/project.ts";
import { isRunning } from "../../shared/timeline/index.ts";

export function companionActivity(projects: readonly ProjectSection[]) {
  const groups = projects.map(project => ({
    project, tasks: project.tasks?.filter(isRunning) ?? [], waits: project.sharing?.waits ?? [],
    complete: project.state === "available" && project.activeCount.coverage === "complete",
  }));
  const sources = projects.flatMap(project => (project.sharing?.sources ?? []).map(source => ({ ...source, project })));
  const complete = groups.length > 0 && groups.every(group => group.complete);
  const current = projects.some(project => project.sharing?.activityCoverage === "complete" || project.sharing?.activityCoverage === "partial");
  return {
    groups, sources, complete, current,
    count: complete ? groups.reduce((count, row) => count + row.tasks.length, 0) : null,
    off: sources.length > 0 && sources.every(row => row.status === "sharing off"),
  };
}
