import type { InboxSection, Question } from "./inbox.ts";
import type { AvailableProject } from "./project.ts";
import { projectIn } from "./repository-projects.ts";
import { isRunning, milestoneId } from "./timeline/index.ts";

export const UNPLACED = "Not in a project";

export function runningWords({ coverage, verified }: AvailableProject["activeCount"]): string {
  if (coverage === "complete") return verified === 0 ? "Nothing running" : `${String(verified)} running`;
  return verified === 0 ? "Running tasks not known" : `At least ${String(verified)} running`;
}

export function listedArea(section: AvailableProject, area: string): boolean {
  return !!section.projects?.length && (area === "" || section.projects.includes(area));
}

/** Resolve a named plan or slice before narrowing any lists. Unknown references leave the entry as it was. */
export function areaForPlan(section: AvailableProject, plan: string | null, slice: string | null): string | undefined {
  if (!section.projects?.length) return undefined;
  const name = slice === null ? plan : slicePlan(slice) ?? plan;
  if (name === null) return undefined;
  const known = section.plans.find((one) => one.name === name) ?? section.planVersions.find((one) => one.plan === name);
  return known === undefined ? undefined : known.project ?? "";
}

export function slicePlan(slice: string): string | null {
  const slash = slice.indexOf("/");
  return slash > 0 ? `${slice.slice(0, slash)}.md` : null;
}

export function areaForTimelineItem(section: AvailableProject, item: string | null): string | undefined {
  if (item?.startsWith("plan:")) return areaForPlan(section, item.slice(5), null);
  if (item?.startsWith("task:")) {
    const task = [...section.tasks, ...section.history ?? []].find(({ id }) => id === item.slice(5));
    return task === undefined ? undefined : projectIn(section, task) ?? "";
  }
  if (item?.startsWith("milestone:")) {
    const milestone = section.milestones.find(one => milestoneId(one) === item.slice(10));
    return milestone === undefined ? undefined : projectIn(section, { sliceRef: milestone.sliceRef, planKey: milestone.plan ?? undefined }) ?? "";
  }
  return undefined;
}

export function dependencyArea(section: AvailableProject, from: string, target: string | null): string | null {
  if (target === null) return null;
  const other = areaForPlan(section, null, target);
  return other === undefined || other === areaForPlan(section, null, from) ? null : other || UNPLACED;
}

export function areaForQuestion(section: AvailableProject, question: Question): string {
  return projectIn(section, { sliceRef: question.sliceRef, planKey: question.plan ?? undefined }) ?? "";
}

/** A section's entry is a projection of the labels already assigned to its repository. */
export function narrowProject(section: AvailableProject, area: string | null): AvailableProject {
  if (area === null || !listedArea(section, area)) return section;
  const belongs = (item: Parameters<typeof projectIn>[1]) => (projectIn(section, item) ?? "") === area;
  const plans = section.plans.filter(belongs);
  const names = new Set(plans.map(({ name }) => name));
  const slices = section.slices.filter(({ plan }) => names.has(plan));
  const tasks = section.tasks.filter(belongs);
  const verified = tasks.filter(isRunning).length;
  const hasUnplacedWork = area !== "" && section.tasks.some(task => isRunning(task) && projectIn(section, task) === undefined);
  return {
    ...section, plans, slices, tasks,
    sources: { ...section.sources, worktreesTotal: null },
    planVersions: section.planVersions.filter(belongs),
    worktrees: section.worktrees.filter(belongs),
    ...(section.history && { history: section.history.filter(belongs) }),
    ...(section.reports && { reports: section.reports.filter(belongs) }),
    milestones: section.milestones.filter(({ sliceRef, plan }) => belongs({ sliceRef, planKey: plan ?? undefined })),
    ...(section.sharing && { sharing: { ...section.sharing, waits: section.sharing.waits.filter(belongs) } }),
    decision: area === "" ? section.decision : null,
    progress: section.progress === null ? null : {
      completed: slices.filter(({ state }) => state === "merged").length,
      total: slices.length,
      inProgress: slices.filter(({ state }) => state === "in progress").length,
    },
    activeCount: { verified, coverage: !hasUnplacedWork ? section.activeCount.coverage : "incomplete" },
  };
}

export function narrowInbox(inbox: InboxSection, section: AvailableProject, area: string | null): InboxSection {
  if (area === null || !listedArea(section, area)) return inbox;
  const questions = inbox.questions.filter(question => question.projectId === section.id && areaForQuestion(section, question) === area);
  const ids = new Set(questions.map(({ id }) => id));
  return { ...inbox, questions, replies: inbox.replies.filter(({ target }) => target.kind === "question"
    ? ids.has(target.questionId)
    : target.projectId === section.id && (areaForPlan(section, target.plan, null) ?? "") === area) };
}

/** Count the items the unplaced entry advertises in the picker and Hub. */
export function unplacedThings(section: AvailableProject, inbox: InboxSection | null): number {
  const entry = narrowProject(section, "");
  const plans = new Set([...entry.plans.map(({ name }) => name), ...entry.planVersions.map(({ plan }) => plan)]);
  const questions = inbox === null ? [] : narrowInbox(inbox, section, "").questions;
  return plans.size + entry.worktrees.length
    + entry.tasks.filter(task => task.sliceRef === null && task.planKey === undefined).length
    + questions.filter(question => question.state === "open" && question.plan === null && question.sliceRef === null).length
    + Number(entry.decision !== null);
}

export function hasProjectContent(section: AvailableProject, inbox: InboxSection | null): boolean {
  return section.plans.length > 0 || section.planVersions.length > 0 || section.tasks.length > 0
    || !!section.history?.length || !!section.reports?.length || section.milestones.length > 0
    || section.worktrees.length > 0 || !!section.sharing?.waits.length
    || section.decision !== null || !!inbox?.questions.length || !!inbox?.replies.length;
}
