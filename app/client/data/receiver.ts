import type { ProjectSection } from "../../shared/project.ts";
import { questionSourceKey, reportIsRecent, type WorkspaceView, withoutActionCopies } from "../../shared/receiver-workspace.ts";
import { useActivityNow, useProjects, useReceiverWorkspace } from "./store.ts";

export function receiverQuestions(workspace: WorkspaceView | null, projects: readonly ProjectSection[], project: string | null, now: number) {
  const names = new Map(projects.filter(row => project === null || row.id === project).map(row => [row.id, row.name]));
  const reports = withoutActionCopies(workspace).flatMap(snapshot => {
    const name = snapshot.kind === "questions" ? names.get(snapshot.project) : undefined;
    return snapshot.kind === "questions" && name !== undefined ? [{ snapshot, name }] : [];
  });
  const sources = workspace?.questionSources?.filter(row => names.has(row.project));
  const copies = new Map(reports.map(({ snapshot }) => [questionSourceKey(snapshot), snapshot]));
  const issues = sources?.flatMap(row => {
    const name = names.get(row.project);
    if (name === undefined) return [];
    const copy = copies.get(questionSourceKey(row));
    const status: "missing" | "failed" | "expired" | "stale" | null = row.status === "available" || row.status === "empty"
      ? copy && reportIsRecent(copy, now) ? null : copy ? "stale" : "missing"
      : row.status;
    return status === null ? [] : [{ ...row, status, name, retained: copy !== undefined }];
  }) ?? [];
  const coverage = workspace?.availability.questions === "off" || sources?.length === 0 ? "off"
    : sources === undefined ? "unknown" : issues.length > 0 ? "incomplete" : "complete";
  const actions = workspace?.actions?.filter(row => names.has(row.project) && row.expiresAt > now) ?? [];
  const openActions = new Set(actions.filter(row => row.state === "open").map(row => `${row.project}/${row.id}`));
  const count = reports.reduce((total, { snapshot }) => total + snapshot.questions.length, openActions.size);
  return { reports, issues, coverage, count, actions };
}

export function useReceiverQuestions(project: string | null) {
  return receiverQuestions(useReceiverWorkspace(), useProjects(), project, useActivityNow());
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
    const status = live?.coverage === "off" || live?.coverage === "consent-required" ? live.coverage
      : live?.coverage === "unavailable" && live.expiresAt !== null ? "read-failed" : "unavailable";
    const label = status === "off" ? "Plan summary sharing is off"
      : status === "consent-required" ? "Plan summary consent required" : "Plan summary unavailable";
    return { project, plans: [], status, label,
      source: live?.source ?? null, readAt: null, saved: false, refresh: "ok" as const };
  });
}
