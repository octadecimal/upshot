import { detailGraph, type DetailEntry, type DetailPlans } from "../../shared/plan-detail.ts";
import { summaryPlanRows, type SummaryView } from "../../shared/plan-summary.ts";
import type { AvailableProject } from "../../shared/project.ts";
import type { HeldPlanDetails } from "./detail-reader.ts";
import type { useReceiverSummaries } from "./receiver.ts";

type Summary = ReturnType<typeof useReceiverSummaries>[number];
export type ReceiverPlan = Summary & {
  detail: DetailPlans | null;
  detailNotice: string | null;
  detailLoading: boolean;
};

export function excerptTitle(text: string | undefined, key: string) {
  return text === "" ? key : text ?? key;
}

function keysAndStates(plans: SummaryView["plans"] | DetailPlans) {
  return JSON.stringify(plans.map(plan => [plan.key, plan.state,
    plan.slices.map(slice => [slice.id, slice.state]).sort()]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
}

function unavailable(row: Summary, entry: DetailEntry | undefined, status: HeldPlanDetails["status"] | undefined) {
  if (entry?.reason === "off") return "Plan details sharing is off at the source";
  if (entry?.reason === "permission" || row.status === "consent-required" || row.status === "off") return "Plan details permission required";
  if (entry?.reason === "incompatible" || status === "incompatible") return "Plan details need a compatible source and receiver";
  if (entry?.refresh === "too-large") return "The source plan is too large to share in detail";
  if (entry?.refresh === "capacity" || entry?.refresh === "delayed") return "Plan details refresh delayed";
  if (entry?.refresh === "failed" || status === "unavailable") return "Plan details could not be refreshed";
  return "Plan details unavailable from the source";
}

export function reconcilePlan(row: Summary, held: HeldPlanDetails | null, waiting = false): ReceiverPlan {
  const entry = held?.index.find(one => one.project === row.project.id);
  const copy = held?.copies[row.project.id];
  const legacyIsCurrent = row.status === "available" && !row.saved;
  const detailIsCurrent = entry?.coverage === "current";
  const detailLoading = waiting || held?.loading?.includes(row.project.id) === true;
  if (entry?.revision == null || entry.readAt === null || copy?.revision !== entry.revision) {
    return { ...row, detail: null, detailLoading, detailNotice: detailLoading ? "Loading plan details" : unavailable(row, entry, held?.status) };
  }
  // Current outranks retained. A newer contradictory summary in the same class wins in full.
  if ((legacyIsCurrent && !detailIsCurrent)
    || (row.status === "available" && legacyIsCurrent === detailIsCurrent
      && (row.readAt ?? 0) > entry.readAt && keysAndStates(row.plans) !== keysAndStates(copy.plans))) {
    return { ...row, detail: null, detailLoading: false, detailNotice: entry.refresh === "ok" && held?.status === "available"
      ? "Showing the newer plan summary while details refresh" : unavailable(row, entry, held?.status) };
  }
  return { ...row, plans: copy.plans, status: "available", detail: copy.plans, source: entry.source, readAt: entry.readAt,
    saved: !detailIsCurrent, detailLoading: false, label: detailIsCurrent ? "Current plan details" : "Last known plan details",
    detailNotice: entry.refresh === "ok" && held?.status === "available" ? null : unavailable(row, entry, held?.status) };
}

/** Build the view model from the chosen copy. Numeric edges never cross revisions. */
export function receiverPlanRows(row: Pick<ReceiverPlan, "plans" | "detail">): Pick<AvailableProject, "plans" | "slices"> {
  const { detail } = row;
  if (detail === null) return summaryPlanRows(row.plans);
  const graph = detailGraph(detail);
  const edgesByRef = new Map(graph.slices.map(row => [row.ref, row.dependsOn]));
  return {
    plans: graph.plans.map(({ key, title, state }) => ({
      name: key, title: excerptTitle(title.text, key), state, startedAt: null, completedAt: null,
    })),
    slices: detail.flatMap(plan => plan.slices.map(slice => {
      const ref = plan.key + "/" + slice.id;
      const edges = edgesByRef.get(ref) ?? [];
      return {
        id: slice.id, plan: plan.key, ref, state: slice.state, title: excerptTitle(slice.title.text, ref), summary: slice.summary.text,
        anchor: "", authorizedOn: null, merge: slice.merge, gates: slice.gated ? "Additional requirement" : null,
        dependsOn: edges.map(edge => ({ ...edge, text: edge.target })), ready: slice.ready, url: null, prs: [],
        authorizedAt: null, startedAt: null, mergedAt: null, mergePr: null,
      };
    })),
  };
}
