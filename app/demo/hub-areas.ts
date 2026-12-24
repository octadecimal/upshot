import type { HubPlan } from "../shared/hub.ts";

/** Harbor's invented areas, in its index's order. */
export const harborAreas = ["Platform", "Sync", "Telemetry", "Releases"];

/** Each plan's area and predecessor. One plan has no area, and one follows a plan that is still open. */
const HEADERS: Record<string, Pick<HubPlan, "area" | "follows">> = {
  "platform-migration.md": { area: "Platform", follows: "initial-release.md" },
  "initial-release.md": { area: "Releases" },
  "legacy-sync.md": { area: "Sync" },
  "contradiction.md": { area: "Telemetry", follows: "platform-migration.md" },
  "broken-slice.md": { area: "Platform" },
  "early-notes.md": { area: "Sync" },
};

export function withHarborHeaders(plans: readonly HubPlan[]): HubPlan[] {
  return plans.map((plan) => ({ ...plan, ...HEADERS[plan.name] }));
}
