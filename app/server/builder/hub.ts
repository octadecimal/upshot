import { type HubSection, hubPlanSchema, hubSectionSchema } from "../../shared/hub.ts";
import { sliceSchema } from "../../shared/project.ts";
import { buildSliceSnapshot, loadVerifiedHubPlans, readPlanFirstSeen, readPlanHistory, type SnapshotMemory } from "../library/index.ts";
import { declaredAreas, parsePlans, sliceFields } from "../plan-tools/index.ts";
import { resolveReplacements } from "./hub-replacements.ts";

export interface HubBuildInput {
  id: string;
  name: string;
  root: string;
  gitRoot?: SnapshotMemory["root"] | undefined;
}

/**
 * Builds the PC-only Hub section for one project from a single verified default-branch commit.
 * Never reads the working tree or recorded session attempts.
 */
export function buildHubSection({ id, name, root, gitRoot }: HubBuildInput): HubSection {
  try {
    const source = loadVerifiedHubPlans(root, { gitRoot });
    if (source.status === "unavailable") {
      return hubSectionSchema.parse({ id, name, status: "unavailable", reason: source.reason });
    }
    if (source.status === "empty") {
      return hubSectionSchema.parse({
        id,
        name,
        status: "available",
        branch: source.branch,
        commit: source.commitOid,
        noPlans: true,
        history: "available",
        plans: [],
        slices: [],
        problems: [],
      });
    }

    const declaredFields = sliceFields(source.loaded.indexText).fields;
    const firstSeen = readPlanFirstSeen(root, source.commitOid, { fields: declaredFields });
    const history = readPlanHistory(root, source.commitOid, { fields: declaredFields });
    const snapshot = buildSliceSnapshot(source.loaded, { project: name, history });

    const parsed = parsePlans(source.loaded.plans, { fields: declaredFields });
    const replacements = resolveReplacements(parsed);
    const header = new Map(parsed.map((plan) => [plan.name, plan]));
    const areas = declaredAreas(source.loaded.indexText);

    return hubSectionSchema.parse({
      id,
      name,
      status: "available",
      branch: source.branch,
      commit: source.commitOid,
      noPlans: false,
      ...(replacements.length === 0 ? {} : { replacements }),
      ...(areas.length === 0 ? {} : { areas }),
      history: firstSeen.status,
      plans: snapshot.plans.map((plan) => hubPlanSchema.parse({
        name: plan.name,
        title: plan.title,
        state: plan.state,
        startedAt: plan.startedAt,
        completedAt: plan.completedAt,
        firstSeenAt: firstSeen.plans.get(plan.name) ?? null,
        unreadableSlices: plan.unreadableSlices,
        area: header.get(plan.name)?.area,
        follows: header.get(plan.name)?.follows,
      })),
      slices: snapshot.slices.map((slice) => sliceSchema.parse({
        id: slice.id,
        ref: slice.ref,
        title: slice.title,
        state: slice.state,
        authorizedOn: slice.authorizedOn,
        merge: slice.merge,
        gates: slice.gates,
        anchor: slice.anchor,
        dependsOn: slice.dependsOn,
        plan: slice.plan,
        summary: slice.summary,
        url: slice.planUrl,
        prs: slice.prs,
        ready: slice.ready,
        authorizedAt: slice.authorizedAt,
        startedAt: slice.startedAt,
        mergedAt: slice.mergedAt,
        mergePr: slice.mergePr,
      })),
      problems: snapshot.problems,
    });
  } catch {
    return hubSectionSchema.parse({ id, name, status: "unavailable", reason: "invalid-data" });
  }
}
