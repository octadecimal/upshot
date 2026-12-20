import { createHmac } from "node:crypto";

import {
  type ActivityAssignment, type ActivityReport, type ActivitySample, type ActivityTransition, activityReportSchema, sampleHealthSchema,
} from "../../shared/activity-report.ts";
import { countSchema, hashSchema } from "../../shared/values.ts";
import { ASSIGNMENT_FRESH_MS, type ObservedAttempt, readObservationRuns } from "../library/index.ts";
import { type Sample, sampleSchema } from "../protocol/index.ts";

const SAMPLE_FRESH_MS = 60_000;
const BINDING_AFTER_EXPIRY_MS = 60 * 60_000;
const CORRELATION_BYTES = 32;

/** Only these domains share a receiver-issued project key. The versioned tag is itself a framed field. */
export function activityKey(key: Uint8Array, ...parts:
  | [type: "assignment", run: string, task: string, attempt: string]
  | [type: "t3-attempt" | "environment" | "coordinator-run", field: string]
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

/** Used before either projection strips run identity. Checkout IDs come from verified local Git worktrees. */
export function currentActivitySamples(samples: readonly Sample[], checkouts: readonly string[], now: number): Sample[] {
  const verified = new Set(checkouts);
  return samples.filter(({ observedAt, checkout }) =>
    observedAt <= now && now - observedAt < SAMPLE_FRESH_MS && verified.has(checkout));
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
  key: Uint8Array, run: string, record: ObservedAttempt, reset: number | undefined, now: number,
): ActivityAssignment | undefined {
  const { id, attemptId, observedAt, firstObservedAt, startedAt, state } = record;
  if (record.kind === "session") return undefined;
  const age = now - observedAt;
  if (age >= ASSIGNMENT_FRESH_MS + BINDING_AFTER_EXPIRY_MS) return undefined;

  const assignmentKey = activityKey(key, "assignment", run, id, attemptId);
  const t3Key = record.t3AttemptId === undefined ? undefined : activityKey(key, "t3-attempt", record.t3AttemptId);
  const execution: Execution = record.executionEnvironment === undefined ? { source: "unknown" }
    : { source: "environment", key: activityKey(key, "environment", record.executionEnvironment) };
  const match = { assignmentKey, ...(t3Key === undefined ? {} : { t3Key }), execution, observedAt };
  if (state === "completed" || state === "cancelled" || state === "failed") return { kind: "suppression", ...match };
  if (reset !== undefined && firstObservedAt <= reset) return undefined;
  if (state !== "reserved" && state !== "pending" && state !== "started") return undefined;
  const reference = scopeOf(record);
  const role = record.kind === "plan" ? "planning" : record.kind === "review" ? "review" : "implementation";
  if (age < ASSIGNMENT_FRESH_MS) return {
    kind: "current", ...match, reference, role, state, firstObservedAt,
    ...(startedAt !== undefined && startedAt <= observedAt ? { startedAt } : {}),
  };
  if (state === "started" && t3Key !== undefined && reference.kind !== "project") {
    return { kind: "binding", ...match, t3Key, reference, role };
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
  const { store, grantId, correlationKey: key } = input;
  const now = countSchema.parse(input.now);
  if (key.byteLength !== CORRELATION_BYTES) throw new Error("Invalid activity correlation key.");
  const projectId = hashSchema.parse(input.projectId);
  const sampleHealth = sampleHealthSchema.parse(input.sampleHealth);
  const project = readObservationRuns(store, projectId, now);
  const assignments: ActivityAssignment[] = [];
  const transitions: ActivityTransition[] = [];
  for (const run of project.runs) {
    const resets = new Map<string, number>();
    const runKey = activityKey(key, "coordinator-run", run.runId);
    for (const [sliceRef, events] of Map.groupBy(run.reports, row => row.sliceRef)) {
      const latest = events.sort((a, b) => a.at - b.at || Number(a.state === "reset") - Number(b.state === "reset")).at(-1);
      if (!latest) continue;
      const lastReset = events.findLast(({ state }) => state === "reset");
      if (lastReset) resets.set(sliceRef, lastReset.at);
      transitions.push({ runKey, ...latest, ...(lastReset && { lastResetAt: lastReset.at }) });
    }
    for (const record of run.assignments) {
      const reset = record.sliceRef === undefined ? undefined : resets.get(record.sliceRef);
      const row = assignmentOf(key, run.runId, record, reset, now);
      if (row) assignments.push(row);
    }
  }

  // A poll may repeat a sample. Keep only its latest original observation without exporting its checkout or session key.
  const samples = new Map<string, ActivitySample>();
  const suppliedSamples = sampleHealth === "ok" || sampleHealth === "failed" ? input.samples : [];
  const checkedSamples = suppliedSamples.flatMap(row => {
    const checked = sampleSchema.safeParse(row).data;
    return checked ? [checked] : [];
  });
  for (const { attemptId, observedAt, state, executionEnvironment } of currentActivitySamples(checkedSamples, input.checkouts, now)) {
    const t3Key = activityKey(key, "t3-attempt", attemptId);
    const execution: ActivitySample["execution"] = executionEnvironment === undefined ? { source: "reporter" }
      : { source: "environment", key: activityKey(key, "environment", executionEnvironment) };
    const identity = JSON.stringify([t3Key, execution]);
    if (observedAt > (samples.get(identity)?.observedAt ?? -1)) {
      samples.set(identity, { t3Key, execution, observedAt, state });
    }
  }
  return activityReportSchema.parse({
    version: 1, grantId, assignments, transitions,
    samples: joinSamples(assignments, [...samples.values()]),
    readHealth: project.assignmentsReadFailed ? "partial" : "ok",
    sampleHealth: suppliedSamples.length === checkedSamples.length ? sampleHealth : "failed",
  });
}
