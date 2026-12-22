import { createHmac } from "node:crypto";

import {
  type ActivityAssignment, type ActivityReport, type ActivitySample, type ActivityTransition, type ChildProof,
  activityReportSchema, MAX_CHILD_PROOFS, sampleHealthSchema,
} from "../../shared/activity-report.ts";
import { countSchema, hashSchema } from "../../shared/values.ts";
import { ASSIGNMENT_FRESH_MS, type ObservedAttempt, readObservationRuns } from "../library/index.ts";
import { SAMPLE_FRESH_MS, type Sample, sampleSchema } from "../protocol/index.ts";

const BINDING_AFTER_EXPIRY_MS = 60 * 60_000;
const CORRELATION_BYTES = 32;

/** Only these domains share a receiver-issued project key. The versioned tag is itself a framed field. */
export function activityKey(key: Uint8Array, ...parts:
  | [type: "assignment", run: string, task: string, attempt: string]
  | [type: "t3-attempt" | "environment" | "coordinator-run" | "native-child", field: string]
  | [type: "history-transition", run: string, slice: string]
): string {
  if (key.byteLength !== CORRELATION_BYTES) throw new Error("Invalid activity correlation key.");
  const [type, ...fields] = parts;
  const hmac = createHmac("sha256", key);
  for (const field of [`upshot/activity/v1/${type}`, ...fields]) {
    const bytes = Buffer.from(field, "utf8");
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    hmac.update(length).update(bytes);
  }
  return hmac.digest("hex");
}

export function sampleIsCurrent({ observedAt }: Sample, now: number): boolean {
  return observedAt <= now && now - observedAt < SAMPLE_FRESH_MS;
}

/** Checkout IDs come from the worker's completed verification. */
function currentActivitySamples(samples: readonly Sample[], checkouts: readonly string[], now: number): Sample[] {
  const verified = new Set(checkouts);
  return samples.filter(sample => sampleIsCurrent(sample, now) && verified.has(sample.checkout));
}

interface LocalActivity {
  projectId: string;
  store: string;
  now: number;
  grantId: string;
  correlationKey: Uint8Array;
  /** Pass local T3 sync output and checkouts already verified for this project. */
  samples: readonly Sample[];
  sampleHealth: ActivityReport["sampleHealth"];
  checkouts: readonly string[];
  discoveryComplete?: boolean;
  /** Current hook turns that survived the local snapshot's evidence and suppression checks. */
  nativeTurns?: ReadonlyMap<string, number>;
}

type Work = Extract<ActivityAssignment, { kind: "current" }>;
type Suppression = Extract<ActivityAssignment, { kind: "suppression" }>;
type Reference = Work["reference"];
type Execution = Work["execution"];

function scopeOf({ sliceRef, kind, planKey }: ObservedAttempt): Reference {
  if (sliceRef !== undefined) return { kind: "slice", key: sliceRef };
  if (kind === "plan" && planKey !== undefined) return { kind: "plan", key: planKey };
  return { kind: "project" };
}

function assignmentOf(
  key: Uint8Array, run: string, record: ObservedAttempt, reset: number | undefined, now: number, nativeTurn: boolean,
): ActivityAssignment | undefined {
  const { id, attemptId, observedAt, firstObservedAt, startedAt, state } = record;
  const age = now - observedAt;
  if (record.kind === "session" && (!nativeTurn || !record.source?.endsWith("-hook") || state !== "started" || age >= ASSIGNMENT_FRESH_MS)) return undefined;
  if (age >= ASSIGNMENT_FRESH_MS + BINDING_AFTER_EXPIRY_MS) return undefined;

  const assignmentKey = activityKey(key, "assignment", run, id, attemptId);
  const t3Key = record.t3AttemptId === undefined ? undefined : activityKey(key, "t3-attempt", record.t3AttemptId);
  const execution: Execution = record.kind === "session" ? { source: "reporter" } : record.executionEnvironment === undefined ? { source: "unknown" }
    : { source: "environment", key: activityKey(key, "environment", record.executionEnvironment) };
  const match = { assignmentKey, runKey: activityKey(key, "coordinator-run", run), ...(t3Key === undefined ? {} : { t3Key }), execution, observedAt };
  if (state === "completed" || state === "cancelled" || state === "failed") {
    const ended = record.endedAt ?? observedAt;
    return now - ended < BINDING_AFTER_EXPIRY_MS ? { kind: "suppression", ...match, observedAt: ended } : undefined;
  }
  const retired = reset !== undefined && firstObservedAt <= reset;
  if (state !== "reserved" && state !== "pending" && state !== "started") return undefined;
  const reference = scopeOf(record);
  const role = record.kind === "session" ? "session" : record.kind === "plan" ? "planning" : record.kind === "review" ? "review" : "implementation";
  if (!retired && age < ASSIGNMENT_FRESH_MS) return {
    kind: "current", ...match, reference, role, state, firstObservedAt,
    ...(startedAt !== undefined && startedAt <= observedAt ? { startedAt } : {}),
  };
  if (state === "started" && t3Key !== undefined && reference.kind !== "project") {
    return { kind: "binding", ...match, t3Key, reference, role, firstObservedAt };
  }
  return undefined;
}

function matchesSample(execution: Execution, local: ActivitySample["execution"]): boolean {
  return execution.source !== "environment" || (local.source === "environment" && execution.key === local.key);
}

/** A legacy match is usable only when the exact attempt has one candidate on this execution environment. */
function joinSamples(assignments: ActivityAssignment[], samples: ActivitySample[]): ActivitySample[] {
  const candidates = Map.groupBy(assignments, row => row.t3Key);
  const executions = Map.groupBy(samples, row => row.t3Key);
  return samples.filter(sample => {
    const matches = candidates.get(sample.t3Key)?.filter(row => matchesSample(row.execution, sample.execution)) ?? [];
    if (matches.length !== 1) return true;
    const [match] = matches;
    if (match?.kind !== "current" && match?.kind !== "suppression") return true;
    // Keep the coordinator's original phase and clock. A sample only establishes its machine.
    const owned: Work | Suppression = match;
    if (owned.execution.source === "unknown") {
      if (executions.get(sample.t3Key)?.length !== 1) return true;
      owned.execution = sample.execution;
    }
    return false;
  });
}

/** Reads local publications and samples only. A received report is never an input to this reader. */
export function readActivityReport(input: LocalActivity): ActivityReport {
  return readLocalActivity(input).report;
}

export function readLocalActivity(input: LocalActivity): { report: ActivityReport; ids: Map<string, string> } {
  const { store, grantId, correlationKey: key } = input;
  const now = countSchema.parse(input.now);
  if (key.byteLength !== CORRELATION_BYTES) throw new Error("Invalid activity correlation key.");
  const projectId = hashSchema.parse(input.projectId);
  const sampleHealth = sampleHealthSchema.parse(input.sampleHealth);
  const project = readObservationRuns(store, projectId, now);
  const assignments: ActivityAssignment[] = [];
  const transitions: ActivityTransition[] = [];
  const proofs: ChildProof[] = [];
  const ids = new Map<string, string>();
  for (const run of project.runs) {
    const resets = new Map<string, number>();
    const runKey = activityKey(key, "coordinator-run", run.runId);
    for (const [sliceRef, events] of Map.groupBy(run.reports, row => row.sliceRef)) {
      const latest = events.toSorted((a, b) => a.at - b.at || Number(a.state === "reset") - Number(b.state === "reset")).at(-1);
      if (!latest) continue;
      const lastReset = events.reduce<ActivityTransition["at"] | undefined>((last, event) =>
        event.state === "reset" ? Math.max(last ?? 0, event.at) : last, undefined);
      if (lastReset !== undefined) resets.set(sliceRef, lastReset);
      transitions.push({ runKey, ...latest, ...(lastReset !== undefined && { lastResetAt: lastReset }) });
    }
    for (const record of run.assignments) {
      const reset = record.sliceRef === undefined ? undefined : resets.get(record.sliceRef);
      const row = assignmentOf(key, run.runId, record, reset, now, input.nativeTurns?.get(record.id) === record.observedAt);
      if (row) {
        assignments.push(row);
        ids.set(row.assignmentKey, record.id);
        if (row.kind === "current" && row.state === "started" && record.verifiedChild !== undefined
          && now - row.observedAt < SAMPLE_FRESH_MS) {
          const environment = record.verifiedChildEnvironment ?? record.executionEnvironment;
          if (row.t3Key && environment !== undefined) {
            proofs.push({ key: row.t3Key, t3: true, observedAt: row.observedAt, environment: activityKey(key, "environment", environment) });
          } else if (row.t3Key === undefined) {
            proofs.push({ key: activityKey(key, "native-child", record.verifiedChild), assignment: row.assignmentKey, observedAt: row.observedAt });
          }
        }
      }
    }
  }

  // A poll may repeat a sample. Keep only its latest original observation without exporting its checkout or session key.
  const samples = new Map<string, ActivitySample>();
  const suppliedSamples = sampleHealth === "ok" || sampleHealth === "failed" ? input.samples : [];
  const checkedSamples = suppliedSamples.flatMap(row => {
    const checked = sampleSchema.safeParse(row).data;
    return checked ? [checked] : [];
  });
  const environments = new Map<string, number>();
  for (const { attemptId, observedAt, state, executionEnvironment, crossEnvironmentParent, sessionKey, verifiedChild } of
    currentActivitySamples(checkedSamples, input.checkouts, now)) {
    const t3Key = activityKey(key, "t3-attempt", attemptId);
    if (executionEnvironment !== undefined) {
      const environment = activityKey(key, "environment", executionEnvironment);
      environments.set(environment, Math.max(observedAt, environments.get(environment) ?? 0));
      if (verifiedChild && state === "started") proofs.push({ key: t3Key, t3: true, observedAt, environment });
    }
    // A foreign delegation sample can confirm an exact assignment, but cannot create independent work.
    if (!crossEnvironmentParent) ids.set(t3Key, "t3-" + sessionKey.slice(0, 16));
    const execution: ActivitySample["execution"] = executionEnvironment === undefined ? { source: "reporter" }
      : { source: "environment", key: activityKey(key, "environment", executionEnvironment) };
    const identity = JSON.stringify([t3Key, execution]);
    if (observedAt > (samples.get(identity)?.observedAt ?? -1)) {
      samples.set(identity, { t3Key, execution, observedAt, state, ...(crossEnvironmentParent && { boundOnly: true }) });
    }
  }
  const report = activityReportSchema.parse({
    version: proofs.length ? 3 : 2, grantId, assignments, transitions, environments: [...environments].map(([key, observedAt]) => ({ key, observedAt })),
    ...(proofs.length && { children: { coverage: "partial", proofs: proofs.slice(0, MAX_CHILD_PROOFS) } }),
    samples: joinSamples(assignments, [...samples.values()]),
    readHealth: project.assignmentsReadFailed || (sampleHealth !== "disabled" && input.discoveryComplete === false) ? "partial" : "ok",
    sampleHealth: suppliedSamples.length !== checkedSamples.length ? "failed" : sampleHealth,
  });
  return { report, ids };
}
