import { summaryPlanRows } from "../../shared/plan-summary.ts";
import type { useReceiverSummaries } from "../data/index.ts";
import { PAGE } from "../page/index.ts";
import type { PlanEvidence } from "./evidence.tsx";
import type { View } from "./workspace.tsx";

export type Presentation = Pick<View, "project" | "hasPlanDetails" | "knowsReadiness" | "evidence">;

/** Rich receiver fixtures use the real view without expanding any live receiver feed. */
export function receiverPresentation(row: ReturnType<typeof useReceiverSummaries>[number]): Presentation | null {
  if (row.status !== "available" || row.project.state !== "available") return null;
  if (PAGE.isReceiverDemo && row.project.plans.length !== 0) {
    const project = {
      ...row.project,
      plans: row.project.plans.map(plan => ({ ...plan, name: plan.name.replace(/\.md$/, "") })),
      slices: row.project.slices.map(slice => ({ ...slice, plan: slice.plan.replace(/\.md$/, "") })),
    };
    return { project, hasPlanDetails: true, knowsReadiness: true, evidence: restoreEvidence };
  }
  return { project: { ...row.project, ...summaryPlanRows(row.plans) }, hasPlanDetails: false, knowsReadiness: false };
}

const checkTime = Date.UTC(2026, 11, 19, 18, 26);
const restoreEvidence: PlanEvidence = new Map([
  ["offline-maps/Aa", { subagents: 2, checks: { pullRequest: null, jobs: [
    { name: "Desktop browser journeys", state: "failed", at: checkTime, url: null },
    { name: "Unit tests", state: "passed", at: checkTime - 60_000, url: null },
  ] } }],
  ["offline-maps/5", { checks: { pullRequest: null, jobs: [
    { name: "Desktop browser journeys", state: "running", at: checkTime, url: null },
  ] } }],
]);
