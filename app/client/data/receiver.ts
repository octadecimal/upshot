import { useProjects, useReceiverWorkspace } from "./store.ts";

export function useReceiverSummaries() {
  const projects = useProjects();
  const workspace = useReceiverWorkspace();
  return projects.map(project => {
    const live = project.state === "available" ? project.summary : undefined;
    const saved = workspace?.snapshots.find(row => row.kind === "plans" && row.project === project.id);
    if (live?.coverage === "available") return { project, plans: live.plans, label: "Current summary", source: live.source,
      readAt: live.lastRead, saved: false, refresh: "ok" as const };
    if (saved?.kind === "plans") return { project, plans: saved.plans,
      label: saved.refresh === "unknown" ? "Last known · Refresh unknown" : "Last known", source: saved.source,
      readAt: saved.lastRead, saved: true, refresh: saved.refresh };
    return { project, plans: [], label: live?.coverage === "off" ? "Plan summary sharing is off" : "Plan summary unavailable",
      source: null, readAt: null, saved: false, refresh: "ok" as const };
  });
}
