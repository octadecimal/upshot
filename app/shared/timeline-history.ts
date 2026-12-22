import { z } from "zod";

import { machineLabel } from "./machines.ts";
import { countSchema, hashSchema } from "./values.ts";

export const HISTORY_HOURS = 72;
export const HISTORY_AGE = HISTORY_HOURS * 60 * 60 * 1000;
export const HISTORY_CHANNEL_VERSION = 3;
export const HISTORY_PATH = "/api/receiver/history/v1";
export const HISTORY_DETAILS = "application/vnd.upshot.timeline-index+json";
export const HISTORY_SETTINGS_PATH = "/api/settings/machines/history";

const time = countSchema.max(Date.UTC(9999, 0));
const index = countSchema.max(1023);
const title = z.string().min(1).max(160).regex(/^[^\p{C}]+$/u).nullable();
const planKey = z.string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
const sliceKey = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,63}$/);
const sampleState = z.enum(["pending", "started"]);
const endState = z.enum(["completed", "cancelled", "failed"]);
const transitionState = z.enum(["queued", "dependency", "ci", "approval", "resumed", "cancelled", "reset"]);
const event = z.union([
  z.tuple([z.literal("start"), time]),
  z.tuple([z.literal("sample"), time, time, sampleState]).refine(([, first, last]) => first <= last),
  z.tuple([z.literal("transition"), time, transitionState]),
  z.tuple([z.literal("end"), time, endState]),
]);
export type HistoryEvent = z.infer<typeof event>;

export const historyEvidence = z.strictObject({
  attempt: hashSchema, run: hashSchema,
  plan: z.tuple([planKey, title]).nullable(),
  slice: z.tuple([sliceKey, title]).nullable(),
  role: z.enum(["implementation", "planning", "review", "session", "coordinator"]),
  execution: z.union([z.enum(["unknown", "reporter"]), hashSchema]),
  events: z.array(event).min(1).max(1024),
}).refine(row => row.plan !== null || row.slice === null);
export type HistoryEvidence = z.infer<typeof historyEvidence>;

const group = z.tuple([
  hashSchema, index, index.nullable(), index.nullable(),
  historyEvidence.shape.role, historyEvidence.shape.execution, historyEvidence.shape.events,
]);
const coverage = z.strictObject({
  earliest: time.nullable(), missing: countSchema, rejected: countSchema,
  omittedGroups: countSchema, omittedEvents: countSchema,
});
export const historyRecords = z.strictObject({
  runs: z.array(hashSchema).max(1024),
  plans: z.array(z.tuple([planKey, title])).max(1024),
  slices: z.array(z.tuple([index, sliceKey, title])).max(1024),
  groups: z.array(group).max(1024),
  coverage,
}).refine(({ runs, plans, slices, groups, coverage }) => {
  const unique = (keys: string[]) => new Set(keys).size === keys.length;
  if (!unique(runs) || !unique(plans.map(row => row[0])) ||
    !unique(slices.map(([plan, key]) => JSON.stringify([plan, key]))) ||
    !unique(groups.map(row => row[0]))) return false;
  const usedRuns = new Set<number>(), usedPlans = new Set<number>(), usedSlices = new Set<number>();
  let earliest = Infinity;
  for (const [, run, plan, slice, , , events] of groups) {
    if (!runs[run] || (plan !== null && !plans[plan]) ||
      (slice !== null && (plan === null || slices[slice]?.[0] !== plan))) return false;
    usedRuns.add(run);
    if (plan !== null) usedPlans.add(plan);
    if (slice !== null) usedSlices.add(slice);
    let previous = -1;
    for (const [, at] of events) {
      if (at < previous) return false;
      earliest = Math.min(earliest, at);
      previous = at;
    }
  }
  return usedRuns.size === runs.length && usedPlans.size === plans.length && usedSlices.size === slices.length
    && coverage.earliest === (Number.isFinite(earliest) ? earliest : null);
}, "Invalid history references, ordering or coverage");
export type HistoryRecords = z.infer<typeof historyRecords>;

export const historyResult = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("history"), readAt: time, records: historyRecords }),
  z.strictObject({ kind: z.literal("failed"), readAt: time }),
]);
export type HistoryResult = z.infer<typeof historyResult>;

export const historyPermission = z.strictObject({ revision: z.int().positive(), enabled: z.boolean() });
export const DEFAULT_HISTORY_PERMISSION: Readonly<z.infer<typeof historyPermission>> = { revision: 1, enabled: true };
export const historySettings = z.strictObject({
  revision: hashSchema,
  compatibility: z.enum(["ready", "incompatible", "unavailable"]),
  projects: z.array(z.strictObject({ grant: z.uuid(), enabled: z.boolean(), capacity: z.literal(true).optional() })).max(16),
});
export const historySettingChange = z.strictObject({ revision: hashSchema, grant: z.uuid(), enabled: z.boolean() });

const revision = z.uuid();
export const historySelection = z.strictObject({ scope: z.uuid(), revision });
const historyEntry = historySelection.extend({
  project: hashSchema, source: machineLabel, readAt: time, expiresAt: time,
  evidenceOffset: z.int().min(-5000).max(0), refresh: z.enum(["ok", "stale"]), coverage,
});
const historySourceStatus = z.strictObject({
  project: hashSchema, source: machineLabel, liveSource: z.uuid(),
  scope: revision.nullable(), state: z.enum(["available", "off", "expired", "waiting"]),
});
export const historyIndex = z.strictObject({
  now: time, scopes: z.array(historyEntry).max(32), sources: z.array(historySourceStatus).optional(),
});
export const historyCopy = z.strictObject({ now: time, scope: historyEntry, records: historyRecords });
export type HistoryIndex = z.infer<typeof historyIndex>;
export type HistoryCopy = z.infer<typeof historyCopy>;
export type HistorySourceStatus = z.infer<typeof historySourceStatus>;

/** Removing evidence also removes any keys and titles that it was the last to use. */
export function unpackHistory({ runs, plans, slices, groups }: HistoryRecords): HistoryEvidence[] {
  return groups.flatMap<HistoryEvidence>(([attempt, runIndex, planIndex, sliceIndex, role, execution, events]) => {
    const run = runs[runIndex];
    const plan = planIndex === null ? null : plans[planIndex];
    const slice = sliceIndex === null ? null : slices[sliceIndex];
    if (!run || plan === undefined || slice === undefined) return [];
    return [{ attempt, run, plan, slice: slice && [slice[1], slice[2]], role, execution, events }];
  });
}

export function packHistory(rows: readonly HistoryEvidence[], counts: Omit<HistoryRecords["coverage"], "earliest">): HistoryRecords {
  const runs: HistoryRecords["runs"] = [], plans: HistoryRecords["plans"] = [], slices: HistoryRecords["slices"] = [];
  const runIndexes = new Map<string, number>(), planIndexes = new Map<string, number>(), sliceIndexes = new Map<string, number>();
  function add<Item>(items: Item[], indexes: Map<string, number>, key: string, item: Item): number {
    const known = indexes.get(key);
    if (known !== undefined) return known;
    const next = items.length;
    items.push(item);
    indexes.set(key, next);
    return next;
  }
  let earliest = Infinity;
  const groups = rows.map<HistoryRecords["groups"][number]>(({ attempt, run, plan, slice, role, execution, events }) => {
    for (const [, at] of events) earliest = Math.min(earliest, at);
    const runIndex = add(runs, runIndexes, run, run);
    const planIndex = plan && add(plans, planIndexes, plan[0], plan);
    const sliceIndex = planIndex !== null && slice
      ? add(slices, sliceIndexes, JSON.stringify([planIndex, slice[0]]), [planIndex, ...slice]) : null;
    return [attempt, runIndex, planIndex, sliceIndex, role, execution, events];
  });
  return { runs, plans, slices, groups, coverage: { ...counts, earliest: Number.isFinite(earliest) ? earliest : null } };
}

/** The caller supplies its nondecreasing time. A point expires at the rolling boundary. */
export function currentHistory(records: HistoryRecords, now: number, skew = 0): HistoryRecords {
  const boundary = now - HISTORY_AGE - skew;
  const rows = unpackHistory(records).flatMap<HistoryEvidence>(row => {
    const events = row.events.flatMap<HistoryEvent>(item => {
      if (item[0] === "sample") return item[2] <= boundary ? [] : [["sample", Math.max(item[1], boundary), item[2], item[3]]];
      return item[1] <= boundary ? [] : [item];
    });
    return events.length ? [{ ...row, events }] : [];
  });
  return packHistory(rows, records.coverage);
}

export function historyEvidenceDeadline(copy: HistoryCopy): number {
  let next = copy.scope.expiresAt;
  for (const row of copy.records.groups) for (const item of row[6]) {
    const at = item[0] === "sample" ? item[2] : item[1];
    next = Math.min(next, at + copy.scope.evidenceOffset + HISTORY_AGE);
  }
  return next;
}
