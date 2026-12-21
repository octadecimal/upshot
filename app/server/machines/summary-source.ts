import { createHash } from "node:crypto";

import { type SummarySnapshot, summarySnapshot } from "../../shared/plan-summary.ts";
import { buildSliceSnapshot, openRegistry, readSummaryPlanTexts } from "../library/index.ts";

export function summaryRevision(plans: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify(plans)).digest("hex");
}

/** Read only the default plan set, fresh from local Git with no dashboard cache or network. */
export function readSummary(home: string, id: string, now: () => number): SummarySnapshot {
  const readAt = now();
  try {
    const entry = openRegistry(home).list().find(one => one.id === id);
    const files = entry && readSummaryPlanTexts(entry.path);
    if (files && files.plans.length <= 128) {
      const result = buildSliceSnapshot(files);
      if (!result.problems.length) {
        const byPlan = Map.groupBy(result.slices, slice => slice.plan);
        const plans = result.plans.map(({ name, state }) => ({
          key: name.slice(0, -3), state, slices: (byPlan.get(name) ?? []).map(({ id, state }) => ({ id, state })),
        }));
        const revision = summaryRevision(plans);
        const checked = summarySnapshot.safeParse({ coverage: "available", readAt, plans, revision });
        if (checked.success) return checked.data;
      }
    }
  } catch { /* A failed read has no local details on the wire or in logs. */ }
  return { coverage: "unavailable", readAt };
}
