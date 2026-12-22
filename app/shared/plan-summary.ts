import { z } from "zod";

import { planStateSchema, sliceStateSchema } from "./plan.ts";
import type { PlanSet } from "./project.ts";
import { countSchema, hashSchema } from "./values.ts";

export const SUMMARY_CONSENT = 1;
export const summaryDisclosure = "Share default plan keys, slice IDs, states, read times, coverage and an opaque revision. The receiver's paired viewers can see the summary. Compatible receivers also get titles, short excerpts and dependency details by default. Excerpts may be sensitive. Turn off Plan details in Machines to share only the summary. Documents, paths, branches and PR details stay on this PC.";
export const SUMMARY_LIFETIME = 60_000;

const key = z.string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
// Keep existing wire IDs and accept the plan parser's letter IDs verbatim.
const sliceId = z.string().regex(/^(?:[a-z0-9][a-z0-9.-]{0,63}|[A-Z][a-z]?)$/);
const slice = z.strictObject({ id: sliceId, state: sliceStateSchema });
const plan = z.strictObject({ key, state: planStateSchema.nullable(), slices: z.array(slice).max(512) });
export const summaryPlans = z.array(plan).max(128).refine(rows =>
  new Set(rows.map(row => row.key)).size === rows.length
  && rows.reduce((sum, row) => sum + row.slices.length, 0) <= 512
  && rows.every(row => new Set(row.slices.map(one => one.id)).size === row.slices.length), "Invalid plan or slice set");

export const summarySnapshot = z.discriminatedUnion("coverage", [
  z.strictObject({ coverage: z.literal("available"), readAt: countSchema, revision: hashSchema, plans: summaryPlans }),
  z.strictObject({ coverage: z.literal("unavailable"), readAt: countSchema }),
]);
export type SummarySnapshot = z.infer<typeof summarySnapshot>;

export const summaryView = z.strictObject({
  coverage: z.enum(["off", "unavailable", "stale", "available", "consent-required"]),
  source: z.string().max(64).nullable(),
  lastRead: countSchema.nullable(),
  expiresAt: countSchema.nullable(),
  plans: summaryPlans,
});
export type SummaryView = z.infer<typeof summaryView>;

/** Keys stand in for unavailable titles. View capabilities govern the other absent fields. */
export function summaryPlanRows(summary: SummaryView["plans"]): Pick<PlanSet, "plans" | "slices"> {
  return {
    plans: summary.map(({ key, state }) => ({ name: key, title: key, state, startedAt: null, completedAt: null })),
    slices: summary.flatMap(({ key, slices }) => slices.map(({ id, state }) => ({
      id, state, ref: key + "/" + id, title: key + "/" + id, plan: key, anchor: "", authorizedOn: null,
      merge: null, gates: null, dependsOn: [], summary: "", url: null, prs: [], ready: false,
      authorizedAt: null, startedAt: null, mergedAt: null, mergePr: null,
    }))),
  };
}
