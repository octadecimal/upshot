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

/** Says what the choice hides, so that nothing disappears unseen. */
export function hiddenWords(plans: number, activity: number): string {
  const words = hiddenPlansWords(plans);
  if (activity === 0) return words;
  const items = activity === 1 ? "1 recent activity item is" : `${String(activity)} recent activity items are`;
  return `${words} ${items} hidden too.`;
}

function hiddenPlansWords(hidden: number): string {
  if (hidden === 0) return "No plans are hidden.";
  return hidden === 1
    ? "1 plan is hidden: it has nothing still open, or it was replaced."
    : `${String(hidden)} plans are hidden: they have nothing still open, or were replaced.`;
}
