import { z } from "zod";

import { activitySliceRef } from "./activity-report.ts";
import { countSchema, hashSchema } from "./values.ts";

export const CHECKS_PATH = "/api/slice-checks/v1";
export const OPEN_FOR = 86_400_000;
export const repositoryName = z.string().regex(/^[a-z\d-]{1,39}\/(?!\.{1,2}$)[\w.-]{1,100}$/i);
export const pull = z.strictObject({
  repository: repositoryName, number: z.int().positive(), run: z.uuid(),
  refs: z.array(z.string().max(128).regex(activitySliceRef)).min(1).max(32),
  published: countSchema,
});
export type Pull = z.infer<typeof pull>;
export const pulls = z.array(pull).max(16).refine(rows => {
  const refs = rows.flatMap(row => row.refs);
  return new Set(refs).size === refs.length && new Set(rows.map(row => row.number)).size === rows.length;
});
export const outcomes = ["pending", "passed", "failed", "cancelled", "skipped", "unknown"] as const;
export const job = z.strictObject({
  id: z.int().positive(), kind: z.enum(["check", "status"]),
  name: z.string().min(1).max(120).regex(/^[^<>\p{C}]+$/u),
  outcome: z.enum(outcomes), at: countSchema.nullable(), duration: countSchema.nullable(),
});
export type Job = z.infer<typeof job>;
export const observation = z.strictObject({
  head: z.string().regex(/^[a-f0-9]{40}$/), readAt: countSchema,
  incomplete: z.boolean(), jobs: z.array(job).max(500),
});
export type Observation = z.infer<typeof observation>;
export const checkSelection = z.strictObject({ project: hashSchema, ref: z.string().max(128).regex(activitySliceRef) });
export const checkView = z.strictObject({
  repository: repositoryName, number: z.int().positive(), source: z.enum(["host", "source"]),
  stale: z.boolean(), result: observation.nullable(),
}).nullable();
export type CheckView = z.infer<typeof checkView>;

const checkSummary = checkSelection.extend({
  stale: z.boolean(), source: z.enum(["host", "source"]),
  outcomes: z.partialRecord(z.enum(outcomes), countSchema).nullable(), incomplete: z.boolean(),
});
export const checkSummaries = z.array(checkSummary).max(8192);
export type CheckSummary = z.infer<typeof checkSummary>;

export function summarizeChecks(selection: z.infer<typeof checkSelection>, view: NonNullable<CheckView>): CheckSummary {
  const counts: NonNullable<CheckSummary["outcomes"]> = {};
  for (const { outcome } of view.result?.jobs ?? []) counts[outcome] = (counts[outcome] ?? 0) + 1;
  return { ...selection, stale: view.stale, source: view.source,
    outcomes: view.result ? counts : null, incomplete: view.result?.incomplete ?? false };
}
