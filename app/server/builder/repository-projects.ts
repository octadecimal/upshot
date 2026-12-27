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
  // A session's records are in every task that it did. A task's own records decide for it. The session that the section
  // keeps as a task of its own has no records of its own there, so it takes those of all the tasks that it did.
  const own = new Map<string, Attempt[]>();
  const covering = new Map<string, Attempt[]>();
  for (const work of workOf(attempts).values()) {
    const records = [...work.own, ...work.covered];
    for (const { id } of work.own) own.set(id, records);
    for (const id of new Set(work.covered.map((record) => record.id))) covering.set(id, [...covering.get(id) ?? [], ...records]);
  }
  return labelSection(section, placing, (task) => own.get(task) ?? covering.get(task) ?? [], trees);
}
