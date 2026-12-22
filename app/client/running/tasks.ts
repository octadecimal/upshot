import { needsYou } from "../../shared/attention.ts";
import type { InboxSection, Question } from "../../shared/inbox.ts";
import type { AvailableProject, ProjectSection, Slice, Task } from "../../shared/project.ts";
import { isRunning, type Provider, providerOf } from "../../shared/timeline/index.ts";

type SubagentCoverage = "complete" | "partial" | "unknown";

export interface SubagentCount {
  coverage: SubagentCoverage;
  verified: number;
}

interface WithSubagents {
  id: string;
  subagents?: SubagentCount & { expiresAt: number | null };
}

/** A project aggregate includes verified attempts that do not have their own list row. */
export function runningSubagents(
  listed: readonly { id: string }[], projects: readonly WithSubagents[], stale: ReadonlySet<string>, now: number,
): SubagentCount {
  const current = listed.map(({ id }) => {
    const report = projects.find(one => one.id === id)?.subagents;
    return stale.has(id) || report === undefined || report.expiresAt === null || report.expiresAt <= now ? undefined : report;
  });
  const verified = current.reduce((sum, report) => sum + (report?.coverage === "unknown" ? 0 : report?.verified ?? 0), 0);
  const complete = current.length > 0 && current.every(report => report?.coverage === "complete");
  return { coverage: complete ? "complete" : verified > 0 ? "partial" : "unknown", verified };
}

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
  gaps: Gap[];
}

interface Gap {
  id: string;
  name: string;
  sources: AvailableProject["sources"] | null;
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
  const all = projects.filter(isWanted).map((project) => workOf(project, waits));
  const work = all.flatMap((one) => one.work);
  const active = work.filter(({ wait }) => wait === null).sort((a, b) => timeOf(a.task?.startedAt) - timeOf(b.task?.startedAt));
  return {
    quiet: active.filter(({ task }) => task?.quietSince != null).sort((a, b) => timeOf(a.task?.quietSince) - timeOf(b.task?.quietSince)),
    running: active.filter(({ task }) => task?.quietSince == null),
    waiting: work.filter(({ wait }) => wait !== null).sort((a, b) => orderOf(a.wait) - orderOf(b.wait) || timeOf(a.wait?.question.askedAt) - timeOf(b.wait?.question.askedAt)),
    unconfirmed: all.reduce((sum, one) => sum + one.unconfirmed, 0),
    gaps: listed.filter(isWanted).flatMap(({ id, name }) => {
      const project = available.find((one) => one.id === id);
      const sources = project?.sources ?? null;
      return project?.activeCount.coverage === "complete" && sources?.assignments === "available" && sources.assignmentsReadFailed !== true
        ? [] : [{ id, name, sources }];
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

function workOf(project: ProjectSection, waits: ReadonlyMap<string, Wait>): { work: Work[]; unconfirmed: number } {
  const { id, name } = project;
  const tasks = project.tasks ?? [];
  const { slices, plans } = project.state === "available" ? project : { slices: [], plans: [] };
  const running = tasks.filter(isRunning);
  const describe = (key: string, task: Task | null, sliceRef: string | null, runs: boolean): Work => {
    const slice = slices.find(({ ref }) => ref === sliceRef) ?? null;
    // Several tasks of one slice would all have its title, so each goes by its own.
    const isShared = sliceRef !== null && running.filter((one) => one.sliceRef === sliceRef).length > 1;
    return {
      key: `${id} ${key}`, project: { id, name }, task, isRunning: runs, slice, title: (isShared ? task?.title : slice?.title) ?? task?.title ?? "",
      planTitle: plans.find((plan) => plan.name === (slice?.plan ?? task?.planKey))?.title ?? null,
      wait: slice === null || (runs && task?.machine !== undefined) ? null : waits.get(placeOf(id, slice.ref)) ?? null,
    };
  };
  const busy = new Set(running.filter(task => task.machine === undefined).map(({ sliceRef }) => sliceRef));
  const paused = slices.filter(({ ref, state }) => !busy.has(ref) && state !== "merged" && waits.has(placeOf(id, ref)));
  return {
    work: [
      ...running.map((task) => describe(`task ${task.id}`, task, task.sliceRef, true)),
      ...paused.map(({ ref }) => describe(`slice ${ref}`, lastTask(tasks, ref), ref, false)),
    ],
    unconfirmed: tasks.filter((task) => task.state === "started" && task.active && !isRunning(task) && !paused.some(({ ref }) => ref === task.sliceRef)).length,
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

/** Whose agent does the work. A slice without any task has only its question to go by. */
export function providerOfWork({ task, wait }: Pick<Work, "task" | "wait">): Provider {
  return task === null ? wait?.question.provider ?? "other" : providerOf(task);
}
