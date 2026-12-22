import { type ActivityAssignment, type ActivityReport, type ActivityTransition,
  legacyActivitySliceRef, legacyAssignment } from "../../shared/activity-report.ts";
import { SAMPLE_FRESH_MS } from "../protocol/index.ts";
import type { request } from "./wire.ts";
import type { z } from "zod";

type ReportMessage = Extract<z.infer<typeof request>, { action: "report" }>;
type CurrentAssignment = Extract<ActivityAssignment, { kind: "current" }>;
const MAX_BYTES = 35_000;
const HOUR = 3_600_000;
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

function compatible(report: ActivityReport): ActivityReport {
  const { correlationIncomplete, ...snapshot } = report;
  const excluded = report.assignments.filter(row => !legacyAssignment(row));
  const attempts = new Set(excluded.map(row => row.t3Key));
  const transitions = report.transitions.filter(row => legacyActivitySliceRef.test(row.sliceRef));
  return { ...snapshot, version: 1, assignments: report.assignments.filter(legacyAssignment), transitions,
    samples: report.samples.filter(row => !attempts.has(row.t3Key)),
    readHealth: excluded.length || transitions.length !== report.transitions.length || correlationIncomplete ? "partial" : report.readHealth };
}

const protectsReset = (row: ActivityTransition) => row.state === "reset" || row.lastResetAt !== undefined;
const protectsAttempt = (row: ActivityAssignment) => row.kind === "binding" || row.t3Key !== undefined;
const group = (run: string, slice: string) => JSON.stringify([run, slice]);
const running = (row: ActivityAssignment) => row.kind === "current" && row.state === "started";

/** Add child proofs only from room left after placing the entire legacy report. */
export function boundActivityMessage(message: ReportMessage): ReportMessage {
  const { children, ...original } = message.snapshot;
  const legacyVersion = message.version === 1 ? 1 : 2;
  const legacy = boundExistingEvidence({ ...message, version: legacyVersion,
    snapshot: { ...original, version: Math.min(original.version, legacyVersion) === 1 ? 1 : 2 } });
  if (message.version !== 3 || children === undefined) return { ...legacy, version: message.version };
  const snapshot: ActivityReport = { ...legacy.snapshot, version: 3, children: { coverage: children.coverage, proofs: [] } };
  const result = { ...message, snapshot };
  if (bytes(result) > MAX_BYTES) return { ...legacy, version: 3 };
  if (!snapshot.children) return result;
  const proofs = snapshot.children.proofs;
  for (const proof of children.proofs) {
    proofs.push(proof);
    if (bytes(result) > MAX_BYTES) {
      proofs.pop();
      snapshot.children.coverage = "partial";
      break;
    }
  }
  return result;
}

/** Keep correlation evidence together and reserve capacity for current work before waits. */
function boundExistingEvidence(message: ReportMessage): ReportMessage {
  const report = message.version === 1 ? compatible(message.snapshot) : message.snapshot;
  const transitions = report.transitions.filter(row => protectsReset(row) || (message.sentAt - row.at < HOUR
    && (row.state === "ci" || row.state === "approval" || row.state === "dependency")));
  const trimmed = { ...message, snapshot: { ...report, transitions } };
  if (bytes({ ...message, snapshot: report }) <= MAX_BYTES) return { ...message, snapshot: report };
  if (bytes(trimmed) <= MAX_BYTES) return trimmed;

  const resets = transitions.filter(protectsReset);
  const protectedAttempts = report.assignments.filter(protectsAttempt);
  const essential = { ...report, readHealth: "partial" as const, assignments: protectedAttempts,
    samples: [], environments: report.environments, transitions: resets } satisfies ActivityReport;
  const canCorrelate = bytes({ ...message, snapshot: essential }) <= MAX_BYTES;
  const snapshot: ActivityReport = canCorrelate ? essential : {
    ...essential, assignments: [], environments: [], transitions: [],
    ...(message.version === 2 && { version: 2, correlationIncomplete: true }),
  };
  let remaining = MAX_BYTES - bytes({ ...message, snapshot });
  function cost<T>(rows: T[], added: T[]) {
    return added.length ? bytes(added) - (rows.length ? 1 : 2) : 0;
  }
  function keep<T>(rows: T[], added: T[]) {
    const size = cost(rows, added);
    if (size > remaining) return false;
    rows.push(...added);
    remaining -= size;
    return true;
  }

  const resetByGroup = new Map(resets.map(row => [group(row.runKey, row.sliceRef), row]));
  const keptResets = new Set(snapshot.transitions);
  const independent = report.assignments.filter((row): row is CurrentAssignment => row.kind === "current" && !protectsAttempt(row));
  const groups: ActivityAssignment[][] = independent.map(row => [row]);
  if (!canCorrelate) {
    groups.push(...Map.groupBy(protectedAttempts, row => row.t3Key ?? row.assignmentKey).values());
  }
  groups.sort((a, b) => Number(b.some(running)) - Number(a.some(running)));
  for (const rows of groups) {
    const required = new Set(rows.flatMap(row => {
      if (row.kind === "suppression" || row.reference.kind !== "slice") return [];
      const reset = resetByGroup.get(group(row.runKey, row.reference.key));
      return reset && !keptResets.has(reset) ? [reset] : [];
    }));
    const needed = [...required];
    if (cost(snapshot.assignments, rows) + cost(snapshot.transitions, needed) > remaining) continue;
    keep(snapshot.assignments, rows);
    keep(snapshot.transitions, needed);
    for (const reset of needed) keptResets.add(reset);
  }
  if (canCorrelate) {
    const bindings = Map.groupBy(snapshot.assignments.filter(row => {
      if (row.kind === "suppression" || row.t3Key === undefined || message.sentAt - row.observedAt >= 2 * HOUR) return false;
      const reset = row.reference.kind === "slice" ? resetByGroup.get(group(row.runKey, row.reference.key)) : undefined;
      const resetAt = reset?.state === "reset" ? reset.at : reset?.lastResetAt;
      return resetAt === undefined || row.firstObservedAt > resetAt;
    }), row => row.t3Key);
    const ordered = report.samples.toSorted((a, b) => Number(b.state === "started") - Number(a.state === "started")
      || b.observedAt - a.observedAt);
    // Keep competing observations of an attempt together so trimming cannot make an ambiguous match unique.
    const sampleGroups = [...Map.groupBy(ordered, row => row.t3Key)].map(([key, rows]) => ({ rows,
      bound: rows.some(sample => message.sentAt - sample.observedAt < SAMPLE_FRESH_MS && bindings.get(key)?.some(({ execution }) =>
        execution.source !== "environment" || (sample.execution.source === "environment" && execution.key === sample.execution.key))),
    }));
    sampleGroups.sort((a, b) => Number(b.bound) - Number(a.bound));
    for (const { rows } of sampleGroups) keep(snapshot.samples, rows);
  } else {
    for (const row of resets) if (!keptResets.has(row)) keep(snapshot.transitions, [row]);
  }
  for (const row of transitions) if (!protectsReset(row)) keep(snapshot.transitions, [row]);
  return { ...message, snapshot };
}
