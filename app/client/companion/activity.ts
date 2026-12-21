import type { ProjectSection, ProjectSharing } from "../../shared/project.ts";
import { isRunning } from "../../shared/timeline/index.ts";

type Source = ProjectSharing["sources"][number];

export function companionActivity(projects: readonly ProjectSection[]) {
  const groups = projects.map(project => ({
    project, tasks: project.tasks?.filter(isRunning) ?? [], waits: project.sharing?.waits ?? [],
    complete: project.state === "available" && project.activeCount.coverage === "complete",
  }));
  const reports = projects.flatMap(project => project.sharing?.sources ?? []);
  const sources = Array.from(Map.groupBy(reports, row => row.name).values(), rows => {
    const newest = rows.reduce((latest, row) => (row.lastContact ?? 0) > (latest.lastContact ?? 0) ? row : latest);
    const status = rows.every(row => row.status === newest.status) ? newest.status : "partial coverage";
    const lastRead = rows.reduce<number | null>((latest, row) => Math.max(latest ?? 0, row.lastRead ?? 0) || null, null);
    return { ...newest, status, lastRead } satisfies Source;
  });
  const complete = groups.length > 0 && groups.every(group => group.complete);
  const current = projects.some(project => project.sharing?.activityCoverage === "complete" || project.sharing?.activityCoverage === "partial");
  return {
    groups, sources, complete, current,
    count: complete ? groups.reduce((count, row) => count + row.tasks.length, 0) : null,
    off: reports.length > 0 && reports.every(row => row.status === "sharing off"),
  };
}
