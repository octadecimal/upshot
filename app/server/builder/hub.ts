import { type HubSection, hubPlanSchema, hubSectionSchema } from "../../shared/hub.ts";
import { sliceSchema } from "../../shared/project.ts";
import { buildSliceSnapshot, hubOrigin, isLocalPath, isMissingFolder, loadVerifiedHubPlans, readPlanFirstSeen, readPlanHistory, type SnapshotMemory } from "../library/index.ts";
import { declaredAreas, declaredProjects, parsePlans, planReplacements, sliceFields } from "../plan-tools/index.ts";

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
    // Nothing here looks for the folder. The person says where it went, with `dashboard move`.
    if (isLocalPath(root) && isMissingFolder(root)) return { id, name, status: "unavailable", reason: "missing-folder" };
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
    const { headers, slices: replacements } = planReplacements(parsed);
    const areas = declaredAreas(source.loaded.indexText);
    const statements = new Map(parsed.map(({ name, retired, affects }) => [name, {
      ...(retired && { retired }),
      ...(affects && { affects: { areas: affects.filter((area) => areas.includes(area)), unknown: affects.filter((area) => !areas.includes(area)) } }),
    }]));
    const projects = declaredProjects(source.loaded.indexText);
    const listed = new Set(projects.map((project) => project.name));
    const successors = new Map(headers.map(({ plan, text, targets }) => [plan, { text, targets }]));
    const header = new Map(parsed.map((plan) => [plan.name, plan]));

    return hubSectionSchema.parse({
      id,
      name,
      status: "available",
      branch: source.branch,
      commit: source.commitOid,
      noPlans: false,
      origin: hubOrigin(root),
      ...(replacements.length === 0 ? {} : { replacements }),
      ...(areas.length === 0 ? {} : { areas }),
      ...(projects.length === 0 ? {} : { projects }),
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
        ...(listed.has(header.get(plan.name)?.area ?? "") && { project: header.get(plan.name)?.area }),
        follows: header.get(plan.name)?.follows,
        replacedBy: successors.get(plan.name),
        ...statements.get(plan.name),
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
