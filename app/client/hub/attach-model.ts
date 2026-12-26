import type { HubPlan } from "../../shared/hub.ts";
import type { HubItem } from "../../shared/hub-items.ts";
import { workRow } from "./keep-work.ts";
import { orderHubPlans } from "./model.ts";

/** A plan's file name as people write it. */
export const planKey = (name: string) => name.replace(/\.md$/, "");

/**
 * The plans that an item can be attached to whose name has all of the words, newest first and replaced ones last. The one that it
 * is attached to is left out.
 */
export function findPlans(plans: readonly HubPlan[], words: string, current: string | null): HubPlan[] {
  const wanted = words.toLowerCase().split(/\s+/).filter((word) => word !== "");
  const { dated, undated } = orderHubPlans(plans);
  return [...dated, ...undated]
    .filter(({ name, title }) => name !== current && wanted.every((word) => `${title} ${planKey(name)}`.toLowerCase().includes(word)))
    .sort((a, b) => Number(a.state === "superseded") - Number(b.state === "superseded"));
}

/** What tells plans of like names apart. */
export function planFacts(plan: Pick<HubPlan, "state" | "firstSeenAt">, isArchived: boolean, timeZone: string | undefined, now: number): string {
  return [plan.state ?? "state unknown", ...isArchived ? ["archived"] : [], shortDay(plan.firstSeenAt, timeZone, now)].join(" \u00b7 ");
}

/** The day that something started, with its year only when that is not this one. */
export function shortDay(time: string | null, timeZone: string | undefined, now: number): string {
  if (time === null) return "start date unknown";
  const day = (at: number, withYear: boolean) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", ...withYear ? { year: "numeric" } : {}, timeZone });
  const at = Date.parse(time);
  const full = day(at, true);
  if (full === day(now, true)) return "Today";
  const yearOf = (date: number) => new Date(date).toLocaleDateString("en-US", { year: "numeric", timeZone });
  return yearOf(at) === yearOf(now) ? day(at, false) : full;
}

/** What is attached to each plan, newest start first. An item whose row is archived is left out. */
export function attachedByPlan(items: readonly HubItem[], archived: ReadonlySet<string>): ReadonlyMap<string, readonly HubItem[]> {
  const byPlan = new Map<string, HubItem[]>();
  for (const item of items) {
    if (item.plan === null || archived.has(workRow(item.id))) continue;
    byPlan.set(item.plan, [...byPlan.get(item.plan) ?? [], item]);
  }
  const time = ({ startedAt }: HubItem) => startedAt === null ? -Infinity : Date.parse(startedAt);
  for (const own of byPlan.values()) own.sort((a, b) => time(a) === time(b) ? 0 : time(b) - time(a));
  return byPlan;
}
