import type { ProjectSharing } from "../../shared/project.ts";
import { type ActionCopy, questionSourceKey, type QuestionSource, reportIsRecent, type SavedSnapshot } from "../../shared/receiver-workspace.ts";

export { reportIsRecent };

type QuestionReport = Extract<SavedSnapshot, { kind: "questions" }>;
type QuotaReport = Extract<SavedSnapshot, { kind: "quota" }>;

export function sourceAway(report: SavedSnapshot, sources: ProjectSharing["sources"]): boolean {
  const matching = sources.filter(({ name }) => name === report.source);
  return matching.length > 0 && matching.every(({ status }) => status !== "current");
}

export function questionBadge(reports: readonly QuestionReport[], projects: readonly { id: string }[], now: number, sources?: readonly QuestionSource[], actions: readonly ActionCopy[] = []) {
  const selected = new Set(projects.map(({ id }) => id));
  const open = actions.filter(row => row.state === "open" && row.expiresAt > now && selected.has(row.project));
  const recent = open.filter(row => row.confirmedUntil > now);
  const authorized = sources?.filter(row => selected.has(row.project));
  if (authorized?.length === 0 && open.length === 0) return { text: "–", label: "Question sharing is off for this selection" };
  const authorizedKeys = authorized && new Set(authorized.map(questionSourceKey));
  const usable = reports.filter(report => report.expiresAt > now && selected.has(report.project)
    && (authorizedKeys === undefined || authorizedKeys.has(questionSourceKey(report))));
  const current = usable.filter(report => reportIsRecent(report, now));
  const countOf = (rows: readonly QuestionReport[], requests: readonly ActionCopy[]) => new Set([
    ...rows.flatMap(row => row.questions.flatMap(({ id, deadline }) => deadline === null || deadline > now ? [`${row.project}/${id}`] : [])),
    ...requests.map(row => `${row.project}/${row.id}`),
  ]).size;
  const count = countOf(current, recent);
  const recentKeys = new Set(current.map(questionSourceKey));
  if (open.length === recent.length && authorized && authorized.length > 0 && authorized.every(row => (row.status === "available" || row.status === "empty") && recentKeys.has(questionSourceKey(row)))) {
    return { text: String(count), label: `${String(count)} open at last report` };
  }
  const last = countOf(usable, open);
  if (last > count) return { text: `${String(last)}?`, label: `${String(last)} open at last report. Current total unknown.` };
  if (count > 0) return { text: `${String(count)}+`, label: `At least ${String(count)} open in recent reports. Question coverage is incomplete or unknown.` };
  return { text: "–", label: "Open question total unknown" };
}

/** Retain a lower saved limit when another window for the provider was read more recently. */
export function bindingSnapshot(readings: readonly QuotaReport[], now: number): QuotaReport | undefined {
  return readings.filter(row => row.expiresAt > now).toSorted((a, b) =>
    a.reading.remainingPercent - b.reading.remainingPercent || b.lastRead - a.lastRead)[0];
}
