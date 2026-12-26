import type { HubPlan } from "../../shared/hub.ts";
import type { Slice } from "../../shared/project.ts";
import { OPEN_STATES } from "./model.ts";

export interface DependentSliceLink {
  ref: string;
  id: string;
  title: string;
  plan: string;
  planTitle: string;
  state: Slice["state"];
  open: boolean;
}

export interface DependentPlanGroup {
  plan: string;
  planTitle: string;
  planState: HubPlan["state"];
  slices: DependentSliceLink[];
  openCount: number;
}

export interface PlanDependencyReach {
  sliceCount: number;
  planCount: number;
  openCount: number;
  partialCoverage: boolean;
  byPlan: DependentPlanGroup[];
  summary: string;
}

function targetPlanOf(target: string): string | null {
  const slash = target.indexOf("/");
  if (slash <= 0) return null;
  const raw = target.slice(0, slash);
  return raw.endsWith(".md") ? raw : `${raw}.md`;
}

function formatReachSummary({
  sliceCount,
  planCount,
  openCount,
  partialCoverage,
}: {
  sliceCount: number;
  planCount: number;
  openCount: number;
  partialCoverage: boolean;
}): string {
  if (sliceCount === 0) {
    return partialCoverage
      ? "Relied on by at least 0 slices (some slices could not be read)"
      : "No other plan depends on this";
  }
  const sliceWord = sliceCount === 1 ? "slice" : "slices";
  const planWord = planCount === 1 ? "plan" : "plans";
  const prefix = partialCoverage ? "at least " : "";
  const openText = openCount > 0
    ? `${prefix}${String(openCount)} still open`
    : partialCoverage
      ? "at least 0 still open"
      : "none still open";
  return `Relied on by ${prefix}${String(sliceCount)} ${sliceWord} in ${prefix}${String(planCount)} ${planWord}, ${openText}`;
}

/**
 * Computes direct cross-plan dependency reach for every plan in a Hub snapshot.
 * Only resolved `Depends on` references from other plans are counted; same-plan
 * dependencies, transitive chains, and plain-text items are excluded.
 */
export function computeHubDependencyReach(
  plans: readonly Pick<HubPlan, "name" | "title" | "state" | "unreadableSlices">[],
  slices: readonly Pick<Slice, "ref" | "id" | "title" | "plan" | "state" | "dependsOn">[],
): Map<string, PlanDependencyReach> {
  const partialCoverage = plans.some((plan) => plan.unreadableSlices > 0);
  const planByName = new Map(plans.map((plan) => [plan.name, plan]));
  const dependentsByTargetPlan = new Map<string, Map<string, DependentSliceLink>>();

  for (const plan of plans) {
    dependentsByTargetPlan.set(plan.name, new Map());
  }

  for (const slice of slices) {
    const sourcePlan = planByName.get(slice.plan);
    const sourcePlanTitle = sourcePlan?.title ?? slice.plan;
    const open = sourcePlan?.state !== "superseded" && OPEN_STATES.has(slice.state);

    for (const dep of slice.dependsOn) {
      if (dep.target === null) continue;
      const targetPlan = targetPlanOf(dep.target);
      if (targetPlan === null || targetPlan === slice.plan) continue;
      const bucket = dependentsByTargetPlan.get(targetPlan);
      if (bucket === undefined || bucket.has(slice.ref)) continue;

      bucket.set(slice.ref, {
        ref: slice.ref,
        id: slice.id,
        title: slice.title,
        plan: slice.plan,
        planTitle: sourcePlanTitle,
        state: slice.state,
        open,
      });
    }
  }

  const result = new Map<string, PlanDependencyReach>();
  for (const plan of plans) {
    const bucket = dependentsByTargetPlan.get(plan.name);
    const links = bucket === undefined ? [] : [...bucket.values()];
    const groupsMap = new Map<string, DependentPlanGroup>();

    let openCount = 0;
    for (const link of links) {
      if (link.open) openCount += 1;
      let group = groupsMap.get(link.plan);
      if (group === undefined) {
        const sourcePlan = planByName.get(link.plan);
        group = {
          plan: link.plan,
          planTitle: link.planTitle,
          planState: sourcePlan?.state ?? null,
          slices: [],
          openCount: 0,
        };
        groupsMap.set(link.plan, group);
      }
      group.slices.push(link);
      if (link.open) group.openCount += 1;
    }

    const byPlan = [...groupsMap.values()];
    const sliceCount = links.length;
    const planCount = byPlan.length;

    result.set(plan.name, {
      sliceCount,
      planCount,
      openCount,
      partialCoverage,
      byPlan,
      summary: formatReachSummary({ sliceCount, planCount, openCount, partialCoverage }),
    });
  }

  return result;
}
