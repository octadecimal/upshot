import type { HubPlan } from "../../shared/hub.ts";

/** What the timeline's color stands for. */
export type HubColor = "type" | "area";

/** The colors that areas take in the index's order. A project with more areas reuses them in turn, and the name tells them apart. */
export const AREA_COLORS = ["text-area-1", "text-area-2", "text-area-3", "text-area-4", "text-area-5", "text-area-6"] as const;

export interface HubArea {
  name: string;
  /** Null for a plan without a declared area, which is drawn in a neutral color. */
  color: (typeof AREA_COLORS)[number] | null;
}

export function areaOf(plan: HubPlan, areas: readonly string[]): HubArea {
  const index = plan.area === undefined ? -1 : areas.indexOf(plan.area);
  const color = index < 0 ? null : AREA_COLORS[index % AREA_COLORS.length] ?? null;
  return color === null || plan.area === undefined ? { name: "No area", color: null } : { name: plan.area, color };
}

export interface HubLineage {
  /** A null title means the commit has no plan of that name. */
  follows: { name: string; title: string | null } | null;
  followedBy: { name: string; title: string }[];
}

/** The plan's direct ancestry, with the newest follower first. It says nothing about replacement. */
export function lineageOf(plan: Pick<HubPlan, "name" | "follows">, plans: readonly Pick<HubPlan, "name" | "title" | "follows" | "firstSeenAt">[]): HubLineage {
  const followed = plan.follows;
  return {
    follows: followed === undefined ? null : { name: followed, title: plans.find((one) => one.name === followed)?.title ?? null },
    followedBy: plans
      .filter((one) => one.follows === plan.name)
      .sort((a, b) => Date.parse(b.firstSeenAt ?? "1970-01-01") - Date.parse(a.firstSeenAt ?? "1970-01-01") || (a.name < b.name ? -1 : 1))
      .map(({ name, title }) => ({ name, title })),
  };
}

const KEY = "upshot.hub-color";

/** The choice kept in this browser. It is by type until a person chooses areas, and when storage is refused. */
export function readHubColor(storage: Pick<Storage, "getItem">): HubColor {
  try {
    return storage.getItem(KEY) === "area" ? "area" : "type";
  } catch {
    return "type";
  }
}

export function writeHubColor(color: HubColor, storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(KEY, color);
  } catch {
    // Private storage can be disabled. The choice then lasts for this page.
  }
}
