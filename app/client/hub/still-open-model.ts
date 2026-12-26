import type { HubPlan } from "../../shared/hub.ts";
import type { HubSliceCounts } from "./model.ts";

/**
 * The plans that still have work open, in the order given: those with an open slice, and those whose slices could
 * not all be read. A replaced plan is never still open, whatever its slices say.
 */
export function stillOpenPlans(plans: readonly HubPlan[], counts: ReadonlyMap<string, HubSliceCounts>): HubPlan[] {
  return plans.filter((plan) => {
    const one = counts.get(plan.name);
    return one !== undefined && !one.isReplaced && (one.open > 0 || one.unreadable > 0);
  });
}

/**
 * How many of the still open plans are open for certain. One with no open slice that could be read, and a slice that
 * could not, may be done, so the count then says "at least".
 */
export function openPlanCount(open: readonly HubPlan[], counts: ReadonlyMap<string, HubSliceCounts>): { openCount: number; atLeast: boolean } {
  const openCount = open.filter((plan) => (counts.get(plan.name)?.open ?? 0) > 0).length;
  return { openCount, atLeast: openCount < open.length };
}

/** Says what the choice hides, so that nothing disappears unseen. */
export function hiddenWords(plans: number, activity: number, threads = 0, oneOffs = 0): string {
  const others = [
    ...oneOffs === 0 ? [] : [oneOffs === 1 ? "1 one-off" : `${String(oneOffs)} one-offs`],
    ...activity === 0 ? [] : [activity === 1 ? "1 recent activity item" : `${String(activity)} recent activity items`],
    ...threads === 0 ? [] : [threads === 1 ? "1 thread" : `${String(threads)} threads`],
  ];
  if (others.length === 0) return hiddenPlansWords(plans);
  const listed = others.length > 2 ? `${others.slice(0, -1).join(", ")} and ${others.at(-1) ?? ""}` : others.join(" and ");
  return `${hiddenPlansWords(plans)} ${listed} ${oneOffs + activity + threads === 1 ? "is" : "are"} hidden too.`;
}

function hiddenPlansWords(hidden: number): string {
  if (hidden === 0) return "No plans are hidden.";
  return hidden === 1
    ? "1 plan is hidden: it has nothing still open, or it was replaced."
    : `${String(hidden)} plans are hidden: they have nothing still open, or were replaced.`;
}
