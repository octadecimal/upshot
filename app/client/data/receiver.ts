import type { ProjectSection } from "../../shared/project.ts";
import { questionSourceKey, type WorkspaceView } from "../../shared/receiver-workspace.ts";
import { useProjects, useReceiverWorkspace } from "./store.ts";

export function receiverQuestions(workspace: WorkspaceView | null, projects: readonly ProjectSection[], project: string | null) {
  const names = new Map(projects.filter(row => project === null || row.id === project).map(row => [row.id, row.name]));
  const reports = workspace?.snapshots.flatMap(snapshot => {
    const name = snapshot.kind === "questions" ? names.get(snapshot.project) : undefined;
    return snapshot.kind === "questions" && name !== undefined ? [{ snapshot, name }] : [];
  }) ?? [];
  const sources = workspace?.questionSources?.filter(row => names.has(row.project));
  const copies = new Set(reports.map(({ snapshot }) => questionSourceKey(snapshot)));
  const issues = sources?.flatMap(row => {
    const name = names.get(row.project);
    if (name === undefined || row.status === "available" || row.status === "empty") return [];
    return [{ ...row, status: row.status, name, retained: copies.has(questionSourceKey(row)) }];
  }) ?? [];
  const coverage = workspace?.availability.questions === "off" || sources?.length === 0 ? "off"
    : sources === undefined ? "unknown" : issues.length > 0 ? "incomplete" : "complete";
  const count = reports.reduce((total, { snapshot }) => total + snapshot.questions.length, 0);
  return { reports, issues, coverage, count };
}

export function useReceiverQuestions(project: string | null) {
  return receiverQuestions(useReceiverWorkspace(), useProjects(), project);
}

export function questionCountLabel(count: number, coverage: ReturnType<typeof receiverQuestions>["coverage"]): string {
  return `${String(count)} ${coverage === "complete" ? "" : "known "}shared ${count === 1 ? "question" : "questions"}`;
}

export function useReceiverSummaries() {
  const projects = useProjects();
  const workspace = useReceiverWorkspace();
  return projects.map(project => {
    const live = project.state === "available" ? project.summary : undefined;
    const saved = workspace?.snapshots.find(row => row.kind === "plans" && row.project === project.id);
    if (live?.coverage === "available") return { project, plans: live.plans, label: "Current summary", source: live.source,
      status: "available" as const, readAt: live.lastRead, saved: false, refresh: "ok" as const };
    if (saved?.kind === "plans") return { project, plans: saved.plans,
      label: saved.refresh === "unknown" ? "Last known · Refresh unknown" : "Last known", source: saved.source,
      status: "available" as const, readAt: saved.lastRead, saved: true, refresh: saved.refresh };
    const status: "off" | "unavailable" | "read-failed" = live?.coverage === "off" ? "off"
      : live?.coverage === "unavailable" && live.expiresAt !== null ? "read-failed" : "unavailable";
    return { project, plans: [], status, label: status === "off" ? "Plan summary sharing is off" : "Plan summary unavailable",
      source: null, readAt: null, saved: false, refresh: "ok" as const };
  });
}
