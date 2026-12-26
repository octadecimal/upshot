import type { HubSection } from "../../shared/hub.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { type CheckedTree, labelSection, type Placing, placingOf, type WorkRecord } from "../../shared/repository-projects.ts";
import type { readObservations } from "../library/index.ts";
import { parsePlans } from "../plan-tools/index.ts";
import { workOf } from "./hub-activity.ts";

type Stored = ReturnType<typeof readObservations>["projects"][number]["assignments"][number];
/** A stored attempt, or a session that T3 shows now. */
type Attempt = Pick<Stored, "id" | "attemptId" | "sessionKey" | "t3AttemptId"> & { kind?: string } & WorkRecord;

/**
 * Places a repository's things by the list and the plans of the Hub's commit. A plan that is not there yet takes the area
 * of its first version. Undefined when the index lists no projects.
 */
export function placingFor(hub: HubSection, firstTexts: ReadonlyMap<string, string>): Placing | undefined {
  if (hub.status !== "available" || hub.projects === undefined) return undefined;
  const listed = new Set(hub.projects.map(({ name }) => name));
  const plans = new Map(hub.plans.map((plan) => [plan.name, plan.project]));
  for (const [name, text] of firstTexts) {
    if (plans.has(name)) continue;
    const area = parsePlans([{ name, text }])[0]?.area;
    plans.set(name, area !== undefined && listed.has(area) ? area : undefined);
  }
  return placingOf(hub.projects, plans, hub.slices.map(({ ref }) => ref));
}

/** The project section with its labels. A session that did a task adds its records to that task's. */
export function placeSection(
  section: AvailableProject, placing: Placing | undefined, attempts: readonly Attempt[], trees: readonly CheckedTree[],
): AvailableProject {
  if (placing === undefined) return section;
  // A group of sessions goes by one of its records' IDs, and the section may keep the task of another.
  const records = new Map([...workOf(attempts).values()].flatMap(({ own, covered }) => {
    const all = [...own, ...covered];
    return all.map(({ id }) => [id, all] as const);
  }));
  return labelSection(section, placing, (task) => records.get(task) ?? [], trees);
}
