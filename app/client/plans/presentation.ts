import { type ReceiverPlan, receiverPlanRows } from "../data/index.ts";
import type { View } from "./workspace.tsx";

export type Presentation = Pick<View, "project" | "hasPlanDetails" | "knowsReadiness" | "excerpts" | "detailLoading">;

/** The shared view uses the chosen read without substituting live or recorded activity. */
export function receiverPresentation(row: ReceiverPlan): Presentation | null {
  if (row.status !== "available" || row.project.state !== "available") return null;
  return { project: { ...row.project, ...receiverPlanRows(row) }, hasPlanDetails: row.detail !== null,
    knowsReadiness: row.detail !== null, detailLoading: row.detailLoading, ...(row.detail === null ? {} : { excerpts: row.detail }) };
}
