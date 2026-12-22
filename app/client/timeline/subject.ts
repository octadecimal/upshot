import type { AvailableProject, Task } from "../../shared/project.ts";
import type { Others, Pin, PlanNode, SliceNode, Timeline } from "../../shared/timeline/index.ts";
import { nameIn, type Selection } from "./selection.ts";

/** What a selection means in a project. `gone` is a name that the project does not have, or not any more. */
export type Subject =
  | { kind: "slice"; node: SliceNode; plan: PlanNode }
  | { kind: "plan"; plan: PlanNode }
  | { kind: "task"; task: Task; slice: SliceNode | null; plan: PlanNode | null }
  | { kind: "milestone"; pin: Pin }
  | { kind: "sessions"; others: Others }
  /** `name` is null where it is only an ID, which says nothing to a person. */
  | { kind: "gone"; what: "slice" | "plan" | "task" | "milestone" | "sessions"; name: string | null };

export function subjectOf(selected: Selection | null, { plans, others }: Timeline, pins: readonly Pin[]): Subject | null {
  if (selected === null) return null;
  const places = plans.flatMap((plan) => plan.slices.map((node) => ({ plan, node })));

  const ref = nameIn(selected, "slice");
  if (ref !== null) {
    const place = places.find(({ node }) => node.slice.ref === ref);
    return place === undefined ? { kind: "gone", what: "slice", name: ref } : { kind: "slice", ...place };
  }
  const name = nameIn(selected, "plan");
  if (name !== null) {
    const plan = plans.find((one) => one.name === name);
    return plan === undefined ? { kind: "gone", what: "plan", name } : { kind: "plan", plan };
  }
  const id = nameIn(selected, "task");
  if (id !== null) {
    const isIt = (task: Task) => task.id === id;
    const place = places.find(({ node }) => node.tasks.some(isIt));
    const direct = plans.find(plan => plan.tasks?.some(isIt));
    const task = (place?.node.tasks ?? direct?.tasks ?? others?.tasks)?.find(isIt);
    return task === undefined ? { kind: "gone", what: "task", name: null } : { kind: "task", task, slice: place?.node ?? null, plan: place?.plan ?? direct ?? null };
  }
  const milestone = nameIn(selected, "milestone");
  if (milestone !== null) {
    const pin = pins.find((one) => one.id === milestone);
    return pin === undefined ? { kind: "gone", what: "milestone", name: null } : { kind: "milestone", pin };
  }
  return others === null ? { kind: "gone", what: "sessions", name: null } : { kind: "sessions", others };
}

/** What stays in view although it merged: the plan and the slice that the selection belongs to. */
export function keptBy(selected: Selection | null, { slices, tasks }: AvailableProject): { plan: string | null; slice: string | null } | null {
  const plan = nameIn(selected, "plan");
  if (plan !== null) return { plan, slice: null };
  const ref = nameIn(selected, "slice") ?? tasks.find(({ id }) => id === nameIn(selected, "task"))?.sliceRef ?? null;
  return ref === null ? null : { plan: slices.find((slice) => slice.ref === ref)?.plan ?? null, slice: ref };
}
