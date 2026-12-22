import type { ProjectSharing } from "../../shared/project.ts";
import { SNAPSHOT_SKEW, type SavedSnapshot } from "../../shared/receiver-workspace.ts";
import { HOUR, MINUTE } from "../../shared/timeline/index.ts";

type QuestionReport = Extract<SavedSnapshot, { kind: "questions" }>;
type QuotaReport = Extract<SavedSnapshot, { kind: "quota" }>;

export function sourceAway(report: SavedSnapshot, sources: ProjectSharing["sources"]): boolean {
  const matching = sources.filter(({ name }) => name === report.source);
  return matching.length > 0 && matching.every(({ status }) => status !== "current");
}

/** Retention keeps a report visible after its normal refresh window. */
export function reportIsRecent(report: SavedSnapshot, now: number): boolean {
  const age = now - report.lastRead;
  return report.refresh === "ok" && now < report.expiresAt && age >= -SNAPSHOT_SKEW && age < (report.kind === "quota" ? HOUR : MINUTE);
}

export function questionBadge(reports: readonly QuestionReport[], projects: readonly { id: string }[], now: number) {
  const usable = reports.filter(report => report.expiresAt > now && projects.some(({ id }) => id === report.project));
  const current = usable.filter(report => reportIsRecent(report, now));
  const countOf = (rows: readonly QuestionReport[]) =>
    new Set(rows.flatMap(row => row.questions.map(({ id }) => `${row.project}/${id}`))).size;
  const count = countOf(current);
  if (projects.length > 0 && projects.every(({ id }) => current.some(report => report.project === id))) {
    return { text: String(count), label: `${String(count)} open at last report` };
  }
  if (count > 0) return { text: `${String(count)}+`, label: `At least ${String(count)} open in recent reports. Other reports are missing or out of date.` };
  const last = countOf(usable);
  return last > 0 ? { text: `${String(last)}?`, label: `${String(last)} open at last report. Current total unknown.` }
    : { text: "–", label: "Open question total unknown" };
}

/** Retain a lower saved limit when another window for the provider was read more recently. */
export function bindingSnapshot(readings: readonly QuotaReport[], now: number): QuotaReport | undefined {
  return readings.filter(row => row.expiresAt > now).toSorted((a, b) =>
    a.reading.remainingPercent - b.reading.remainingPercent || b.lastRead - a.lastRead)[0];
}
