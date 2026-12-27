/*
 * The projects in one repository, and the one place that decides which of them a thing belongs to. The planning index
 * lists them. A thing has at most one, and with none it is not in a project: it is never guessed.
 */
import type { AvailableProject } from "./project.ts";

/** One project that the index lists. The folder is where T3 Code has it, and decides nothing about plans. */
export interface ListedProject {
  name: string;
  folder?: string | undefined;
}

/** What a stored record of work says about its place. Times are in milliseconds. */
export interface WorkRecord {
  sliceRef?: string | undefined;
  planKey?: string | undefined;
  worktreeKey?: string | undefined;
  observedAt: number;
  endedAt?: number | undefined;
}

/** A worktree that was checked, with the time its branch was last switched to. */
export interface CheckedTree {
  id: string;
  branch: string | null;
  branchSince?: number | undefined;
}

export interface Placing {
  names: string[];
  /** The project of a plan, by its file name. */
  ofPlan: (plan: string) => string | undefined;
  /** The project of the slice that has this branch. */
  ofBranch: (branch: string | null) => string | undefined;
  /** The project of a task or a piece of activity, by its records. */
  ofWork: (records: readonly WorkRecord[], trees: readonly CheckedTree[]) => string | undefined;
}

/** The first line of evidence that names exactly one project decides. A line that names two leaves it to the next. */
export function placeByEvidence(...lines: readonly (readonly (string | undefined)[])[]): string | undefined {
  for (const line of lines) {
    const named = new Set(line.filter((project) => project !== undefined));
    if (named.size === 1) return [...named][0];
  }
  return undefined;
}

/** A slice's branch is its plan and ID, whatever a host puts before it. A branch at the display limit may be cut short. */
function sliceOfBranch(branch: string | null, slices: ReadonlySet<string>): string | undefined {
  const last = branch === null || branch.length >= 120 ? undefined : branch.split("/").at(-1);
  return last !== undefined && slices.has(last) ? last : undefined;
}

/** A slice's branch counts only when the worktree was on it no later than the record's last report or end. */
export function countedBranches(records: readonly WorkRecord[], trees: readonly CheckedTree[], refs: readonly string[]): string[] {
  const slices = new Set(refs.map((ref) => ref.replace("/", "-")));
  const byId = new Map(trees.map((tree) => [tree.id, tree]));
  return [...new Set(records.flatMap(({ worktreeKey, observedAt, endedAt }) => {
    const tree = worktreeKey === undefined ? undefined : byId.get(worktreeKey);
    if (tree === undefined || tree.branch === null || tree.branchSince === undefined) return [];
    return sliceOfBranch(tree.branch, slices) !== undefined && tree.branchSince <= Math.max(observedAt, endedAt ?? 0) ? [tree.branch] : [];
  }))];
}

/** `plans` has every plan the section knows, by its file name, with its project if it has one. `refs` are the slices. */
export function placingOf(listed: readonly ListedProject[], plans: ReadonlyMap<string, string | undefined>, refs: readonly string[]): Placing {
  const slices = new Map(refs.map((ref) => [ref.replace("/", "-"), `${ref.slice(0, ref.indexOf("/"))}.md`]));
  const names = new Set(slices.keys());
  const ofPlan = (plan: string) => plans.get(plan);
  const ofBranch = (branch: string | null) => {
    const slice = sliceOfBranch(branch, names);
    return slice === undefined ? undefined : ofPlan(slices.get(slice) ?? "");
  };
  return {
    names: listed.map(({ name }) => name),
    ofPlan,
    ofBranch,
    ofWork: (records, trees) => {
      const named = records.flatMap(({ sliceRef, planKey }) => {
        const plan = sliceRef?.split("/")[0] ?? planKey;
        return plan !== undefined && plans.has(`${plan}.md`) ? [`${plan}.md`] : [];
      });
      // Work that names a plan is where that plan is, also when the plan is in no project.
      if (named.length > 0 && named.every((plan) => ofPlan(plan) === undefined)) return undefined;
      return placeByEvidence(named.map(ofPlan), countedBranches(records, trees, refs).map(ofBranch));
    },
  };
}

function labelled<Item extends object>(item: Item, project: string | undefined): Item & { project?: string } {
  return project === undefined ? item : { ...item, project };
}

/**
 * The project section with its names and labels. A task that names a plan or slice gets no label of its own, because the
 * section shows that plan's, so another machine's task needs none either.
 */
export function labelSection(
  section: AvailableProject, placing: Placing, recordsOf: (task: string) => readonly WorkRecord[], trees: readonly CheckedTree[],
): AvailableProject {
  const branches = new Map(trees.map(({ id, branch }) => [id, branch]));
  const planOf = (ref: string | null) => ref === null ? null : `${ref.slice(0, ref.indexOf("/"))}.md`;
  const known = new Set([...section.plans, ...section.planVersions.map(({ plan }) => ({ name: plan }))].map(({ name }) => name));
  const task = (one: AvailableProject["tasks"][number]) => known.has(planOf(one.sliceRef) ?? "") ? one
    : labelled(one, placing.ofWork(recordsOf(one.id), trees));
  return {
    ...section,
    projects: placing.names,
    plans: section.plans.map((plan) => labelled(plan, placing.ofPlan(plan.name))),
    planVersions: section.planVersions.map((version) => labelled(version, placing.ofPlan(version.plan))),
    worktrees: section.worktrees.map((tree) => labelled(tree, placing.ofBranch(branches.get(tree.id) ?? null))),
    tasks: section.tasks.map(task),
    ...(section.history && { history: section.history.map(task) }),
  };
}

/**
 * The project of anything a project section holds or that waits in it: its own label, or that of the plan or slice it names.
 * Undefined is **Not in a project**.
 */
export function projectIn(
  section: AvailableProject, { project, sliceRef, planKey }: { project?: string | undefined; sliceRef?: string | null | undefined; planKey?: string | undefined },
): string | undefined {
  const name = sliceRef ? `${sliceRef.slice(0, sliceRef.indexOf("/"))}.md` : planKey;
  if (name === undefined) return project;
  const plan = section.plans.find((one) => one.name === name) ?? section.planVersions.find((one) => one.plan === name);
  return plan === undefined ? project : plan.project;
}
