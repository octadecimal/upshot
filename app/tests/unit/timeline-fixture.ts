import type { InboxSection, Question, Reply } from "../../shared/inbox.ts";
import { type AvailableProject, projectSectionSchema, type Slice, type Task } from "../../shared/project.ts";

/** The moment of most cases. `at("11:30")` is a time on the same day. */
export const NOON = Date.parse("2026-12-18T12:00:00Z");
export const MINUTE = 60_000;

export function at(clock: string): string {
  return `2026-12-18T${clock}:00.000Z`;
}

/** A finished task, or a running one while nothing says when it ended. */
export function aTask(id: string, changes: Partial<Task> = {}): Task {
  const isFinished = changes.state !== undefined && !["reserved", "pending", "started"].includes(changes.state);
  return {
    id, title: "A slice", role: "Implementation", source: null, sliceRef: "alpha/1",
    state: "started", active: !isFinished, evidence: "current", reportedAt: at("11:59"), note: null, noteAt: null, quietSince: null,
    startedAt: null, endedAt: null, prOpenedAt: null, ciGreenAt: null, harness: null, model: null, subscription: null,
    rationale: null, learning: null, poolIds: [], ...changes,
  };
}

export const done = (id: string, from: string, to: string, changes: Partial<Task> = {}) =>
  aTask(id, { state: "completed", startedAt: at(from), endedAt: at(to), ...changes });

export function aSlice(ref: string, changes: Partial<Slice> = {}): Slice {
  const [plan = "", id = ""] = ref.split("/");
  return {
    ref, id, plan: `${plan}.md`, title: "A slice", state: "in progress", summary: "", authorizedOn: null, merge: null, gates: null, anchor: "", dependsOn: [], url: null, prs: [],
    ready: false, authorizedAt: null, startedAt: null, mergedAt: null, mergePr: null, ...changes,
  };
}

const PROJECT = "a".repeat(64);

export function aProject({ plans = [], ...changes }: Partial<Omit<AvailableProject, "plans">> & { plans?: readonly (Partial<AvailableProject["plans"][number]> & { name: string })[] }): AvailableProject {
  const section = projectSectionSchema.parse({
    id: PROJECT, name: "Atlas", state: "available", progress: null, activeCount: { coverage: "complete", verified: 0 }, decision: null,
    sources: {
      plans: "available", noPlans: false, assignments: "available", worktrees: "available", assignmentsObservedAt: at("12:00"),
      plansRef: null, plansBehindRef: null, plansCheckoutBehind: null, worktreesTotal: 0,
    },
    planVersions: [], slices: [], problems: [], graph: { columns: [], independent: [], edges: [], cycles: [] },
    tasks: [], milestones: [], worktrees: [], poolIds: [], ...changes,
    plans: plans.map((plan) => ({ title: plan.name, state: "active", startedAt: null, completedAt: null, ...plan })),
  });
  if (section.state !== "available") throw new Error("The project of a test is available.");
  return section;
}

const uuid = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;

export function aQuestion(number: number, sliceRef: string | null, askedAt: string, changes: Partial<Question> = {}): Question {
  return {
    id: uuid(number), projectId: PROJECT, plan: null, sliceRef, provider: "claude", text: "Which one?", detail: null, options: [], allowText: true,
    revision: 1, previous: null, askedAt: at(askedAt), answerIn: "dashboard", state: "open", ...changes,
  };
}

/** A reply to a question of `aQuestion` that its agent has not read yet. */
export function aReply(question: number, changes: Partial<Reply> = {}): Reply {
  return {
    id: uuid(1000 + question), target: { kind: "question", questionId: uuid(question), revision: 1 }, body: { option: null, note: "The first." }, version: 1,
    state: "waiting", from: { kind: "pc" }, delivery: "checkpoint", sentAt: at("11:55"), pickedUpAt: null, pickedUpBy: null, doneAt: null,
    outdatedAt: null, result: null, ...changes,
  };
}

export function anInbox(questions: Question[], replies: Reply[] = []): InboxSection {
  return { questions, replies, readPlans: [] };
}
