import type { InboxSection, Question } from "./inbox.ts";
import type { PlanVersion } from "./plan.ts";
import type { ProjectSection } from "./project.ts";

/** A version of a plan, with the project it belongs to. */
export type ProjectPlan = PlanVersion & { projectId: string };

export interface NeedsYou {
  /** Open questions without a reply that still waits for the agent. A question that changed after its reply is back here. */
  questions: Question[];
  /** Proposed worktree versions whose exact text the person has not marked as read. */
  plans: ProjectPlan[];
  /** What only the agent's own chat can answer. It is shown and never counted. */
  chat: Question[];
  count: number;
}

/** What waits for the person, in every project or in one. */
export function needsYou(inbox: InboxSection, projects: readonly ProjectSection[], projectId: string | null = null): NeedsYou {
  const wanted = (id: string) => projectId === null || id === projectId;
  const replied = new Set(inbox.replies.flatMap(({ state, target }) => state !== "outdated" && target.kind === "question" ? [target.questionId] : []));
  const open = inbox.questions.filter((question) => question.state === "open" && wanted(question.projectId));
  const questions = open.filter(({ answerIn, id }) => answerIn === "dashboard" && !replied.has(id));
  const read = new Set(inbox.readPlans.map(planKey));
  const plans = projects.flatMap((project) => project.state === "available" && wanted(project.id)
    ? project.planVersions.filter(({ state, source }) => state === "proposed" && source.kind === "worktree").map((version) => ({ ...version, projectId: project.id }))
    : []).filter((version) => !read.has(planKey(version)));
  return { questions, plans, chat: open.filter(({ answerIn }) => answerIn === "chat"), count: questions.length + plans.length };
}

function planKey({ projectId, plan, hash }: { projectId: string; plan: string; hash: string }): string {
  return JSON.stringify([projectId, plan, hash]);
}
