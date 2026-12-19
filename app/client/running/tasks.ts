import { needsYou } from "../../shared/attention.ts";
import type { InboxSection, Question } from "../../shared/inbox.ts";
import type { AvailableProject, ProjectSection, Slice, Task } from "../../shared/project.ts";

export type Provider = Question["provider"];

/** An open question that a slice waits on, and who has to act: the person here, the agent that has a reply to read, or the person in chat. */
export interface Wait {
  question: Question;
  on: "you" | "agent" | "chat";
}

export interface Work {
  key: string;
  project: { id: string; name: string };
  title: string;
  /** The last task of the slice when none runs. Null only for a slice that had no task yet. */
  task: Task | null;
  isRunning: boolean;
  slice: Slice | null;
  planTitle: string | null;
  wait: Wait | null;
}

export interface RunningWork {
  /** Silent for much longer than usual, the longest silence first. */
  quiet: Work[];
  running: Work[];
  /** Slices with an open question, what the person can answer first. Some of them have no task that runs. */
  waiting: Work[];
  /** Tasks that began and have no recent report, so nobody knows whether they still run. */
  unconfirmed: number;
  /** Projects whose tasks are not all in the lists. */
  gaps: { id: string; name: string; isRead: boolean }[];
}

interface Sources {
  /** Every project of the dashboard, also one whose data did not arrive. */
  listed: readonly { id: string; name: string }[];
  projects: readonly ProjectSection[];
  inbox: InboxSection | null;
  /** Only this project, or every one. */
  projectId: string | null;
}

/** What runs and what waits. A task that waits for an answer is silent for a reason, so it is never called quiet. */
export function runningWork({ listed, projects, inbox, projectId }: Sources): RunningWork {
  const isWanted = ({ id }: { id: string }) => projectId === null || id === projectId;
  const available = projects.filter((project) => project.state === "available").filter(isWanted);
  const waits = inbox === null ? new Map<string, Wait>() : waitsOf(inbox, projects);
  const all = available.map((project) => workOf(project, waits));
  const work = all.flatMap((one) => one.work);
  const active = work.filter(({ wait }) => wait === null).sort((a, b) => timeOf(a.task?.startedAt) - timeOf(b.task?.startedAt));
  return {
    quiet: active.filter(({ task }) => task?.quietSince != null).sort((a, b) => timeOf(a.task?.quietSince) - timeOf(b.task?.quietSince)),
    running: active.filter(({ task }) => task?.quietSince == null),
    waiting: work.filter(({ wait }) => wait !== null).sort((a, b) => orderOf(a.wait) - orderOf(b.wait) || timeOf(a.wait?.question.askedAt) - timeOf(b.wait?.question.askedAt)),
    unconfirmed: all.reduce((sum, one) => sum + one.unconfirmed, 0),
    gaps: listed.filter(isWanted).flatMap(({ id, name }) => {
      const project = available.find((one) => one.id === id);
      return project?.activeCount.coverage === "complete" ? [] : [{ id, name, isRead: project !== undefined }];
    }),
  };
}

const WAIT_ORDER = ["you", "agent", "chat"] as const;

function orderOf(wait: Wait | null): number {
  return wait === null ? WAIT_ORDER.length : WAIT_ORDER.indexOf(wait.on);
}

/** The open question of each slice. With several, the one that the person can answer comes first. */
function waitsOf(inbox: InboxSection, projects: readonly ProjectSection[]): Map<string, Wait> {
  const { questions, chat } = needsYou(inbox, projects);
  const waits = inbox.questions.filter(({ state }) => state === "open").map((question): Wait => {
    if (chat.includes(question)) return { question, on: "chat" };
    return { question, on: questions.includes(question) ? "you" : "agent" };
  });
  // The last one set for a slice stays, so the first in order is set last.
  return new Map(waits.sort((a, b) => orderOf(b) - orderOf(a) || timeOf(b.question.askedAt) - timeOf(a.question.askedAt))
    .flatMap((wait) => wait.question.sliceRef === null ? [] : [[placeOf(wait.question.projectId, wait.question.sliceRef), wait] as const]));
}

function workOf(project: AvailableProject, waits: ReadonlyMap<string, Wait>): { work: Work[]; unconfirmed: number } {
  const { id, name, tasks, slices, plans } = project;
  const running = tasks.filter(({ active, evidence }) => active && evidence === "current");
  const describe = (key: string, task: Task | null, sliceRef: string | null, isRunning: boolean): Work => {
    const slice = slices.find(({ ref }) => ref === sliceRef) ?? null;
    // Several tasks of one slice would all have its title, so each goes by its own.
    const isShared = sliceRef !== null && running.filter((one) => one.sliceRef === sliceRef).length > 1;
    return {
      key: `${id} ${key}`, project: { id, name }, task, isRunning, slice, title: (isShared ? task?.title : slice?.title) ?? task?.title ?? "",
      planTitle: plans.find((plan) => plan.name === slice?.plan)?.title ?? null,
      wait: sliceRef === null ? null : waits.get(placeOf(id, sliceRef)) ?? null,
    };
  };
  const busy = new Set(running.map(({ sliceRef }) => sliceRef));
  const paused = slices.filter(({ ref, state }) => !busy.has(ref) && state !== "merged" && waits.has(placeOf(id, ref)));
  return {
    work: [
      ...running.map((task) => describe(`task ${task.id}`, task, task.sliceRef, true)),
      ...paused.map(({ ref }) => describe(`slice ${ref}`, lastTask(tasks, ref), ref, false)),
    ],
    unconfirmed: tasks.filter(({ active, evidence, sliceRef }) => active && evidence !== "current" && !paused.some(({ ref }) => ref === sliceRef)).length,
  };
}

function lastTask(tasks: readonly Task[], sliceRef: string): Task | null {
  return tasks.filter((task) => task.sliceRef === sliceRef).sort((a, b) => timeOf(b.startedAt) - timeOf(a.startedAt))[0] ?? null;
}

function placeOf(projectId: string, sliceRef: string): string {
  return `${projectId} ${sliceRef}`;
}

function timeOf(time: string | null | undefined): number {
  return time == null ? 0 : Date.parse(time);
}

/** Tools name a harness in their own way, such as `claude-code`. */
const HARNESSES: readonly (readonly [RegExp, Provider])[] = [[/claude/i, "claude"], [/codex/i, "codex"], [/antigravity|agy/i, "antigravity"]];

/** Whose agent does the work. A slice without any task has only its question to go by. */
export function providerOf({ task, wait }: Pick<Work, "task" | "wait">): Provider {
  if (task === null) return wait?.question.provider ?? "other";
  const name = task.harness ?? task.source ?? "";
  return HARNESSES.find(([pattern]) => pattern.test(name))?.[1] ?? "other";
}
