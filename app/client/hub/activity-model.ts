import type { HubActivityItem, HubPlan } from "../../shared/hub.ts";
import { groupByDay, type HubDay, orderHubPlans } from "./model.ts";

export type HubType = "plan" | "activity";

export type HubEntry =
  | { kind: "plan"; key: string; time: string | null; name: string; plan: HubPlan }
  | { kind: "activity"; key: string; time: string | null; name: string; item: HubActivityItem };

/**
 * Plans and recent activity in one timeline, newest start first and then by name, with the items that have no
 * recorded start after them. `type` keeps one of the two.
 */
export function hubTimeline(
  plans: readonly HubPlan[], activity: readonly HubActivityItem[], type: HubType | null, timeZone: string | undefined, now: number,
): { days: HubDay<HubEntry>[]; undated: HubEntry[] } {
  const { dated, undated } = orderHubPlans(plans);
  const entries: HubEntry[] = [
    ...type === "activity" ? [] : [...dated, ...undated].map((plan): HubEntry => (
      { kind: "plan", key: `plan:${plan.name}`, time: plan.firstSeenAt, name: plan.name, plan })),
    ...type === "plan" ? [] : activity.map((item): HubEntry => (
      { kind: "activity", key: `activity:${item.id}`, time: item.startedAt, name: item.title, item })),
  ];
  const byName = (a: HubEntry, b: HubEntry) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  const timed = entries.filter((entry) => entry.time !== null)
    .sort((a, b) => Date.parse(b.time ?? "") - Date.parse(a.time ?? "") || byName(a, b));
  return {
    days: groupByDay(timed, (entry) => entry.time, timeZone, now),
    undated: entries.filter((entry) => entry.time === null).sort(byName),
  };
}

/** How many plans and how much activity a day holds. */
export function hubEntryWords(entries: readonly HubEntry[]): string {
  const plans = entries.filter((entry) => entry.kind === "plan").length;
  const activity = entries.length - plans;
  return [
    ...plans === 0 ? [] : [`${String(plans)} ${plans === 1 ? "plan" : "plans"}`],
    ...activity === 0 ? [] : [`${String(activity)} recent`],
  ].join(" · ");
}
