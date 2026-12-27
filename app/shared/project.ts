import { isRunning, runningNow } from "./timeline/index.ts";
import { z } from "zod";

import { planSliceSchema, planStateSchema, planVersionSchema } from "./plan.ts";
import { summaryView } from "./plan-summary.ts";
import { countSchema, hashSchema, planNameSchema, sliceRefSchema, timeSchema, tokenSchema } from "./values.ts";

export const sliceReportSchema = z.object({
  sliceRef: sliceRefSchema,
  at: countSchema,
  state: z.enum(["queued", "dependency", "ci", "approval", "resumed", "cancelled", "reset"]),
});
export type SliceReport = z.infer<typeof sliceReportSchema>;

const time = timeSchema.nullable();
const line = z.string().nullable();

export const taskStateSchema = z.enum(["reserved", "pending", "started", "completed", "cancelled", "failed"]);

/** One assignment of an agent, or one session that Upshot only observed. */
export const taskSchema = z.object({
  id: tokenSchema,
  title: z.string(),
  role: z.enum(["Planning", "Implementation", "Review", "Session"]),
  /** Where a session was observed. */
  source: z.enum(["t3", "claude-hook", "antigravity-hook", "codex-hook"]).nullable(),
  sliceRef: sliceRefSchema.nullable(),
  state: taskStateSchema,
  /** Whether the state is one of the first three. Only current started tasks run. */
  active: z.boolean(),
  evidence: z.enum(["current", "stale", "unverified"]),
  reportedAt: time,
  queuedAt: time.optional(),
  /** What the task last said about its progress, and when. */
  note: line,
  noteAt: time,
  /** Set when a running task has been silent for much longer than usual: the time of its last report. */
  quietSince: time,
  startedAt: time,
  endedAt: time,
  prOpenedAt: time,
  ciGreenAt: time,
  harness: line,
  model: line,
  subscription: line,
  rationale: line,
  learning: z.object({ summary: z.string(), detail: line }).nullable(),
  poolIds: z.array(z.string()),
  machine: z.string().nullable().optional(),
  reporter: z.string().optional(),
  machineGroup: z.string().optional(),
  machineExpiresAt: countSchema.optional(),
  verifiedChildUntil: countSchema.optional(),
  expiresAt: countSchema.optional(),
  planKey: planNameSchema.optional(),
  /** A listed project, only where the section doesn't show a plan or slice that says it. */
  project: z.string().optional(),
});
/** A Timeline-only projection of evidence. The live task schema never carries it. */
export interface RecordedTiming {
  work: { from: number; to: number }[];
  waits: { from: number; to: number; state: "queued" | "dependency" | "approval" | "ci" }[];
  points: number[];
  lastAt: number;
  outcome: "completed" | "cancelled" | "failed" | null;
}
export type Task = z.infer<typeof taskSchema> & { recorded?: RecordedTiming | undefined };

/** The same attribution for a task in lists, slice details and plan details. */
export function taskMachineLabel(task: Pick<Task, "machine" | "reporter">): string | null {
  if (task.machine === undefined) return null;
  return task.machine ?? (task.reporter ? `Machine unverified (reported by ${task.reporter})` : "Machine unverified");
}

export const sliceSchema = z.object({
  ...planSliceSchema.shape,
  plan: planNameSchema,
  summary: z.string(),
  dependsOn: z.array(z.object({ text: z.string(), resolved: z.boolean(), target: sliceRefSchema.nullable() })),
  url: z.url().nullable(),
  prs: z.array(z.object({ number: countSchema, url: z.url().nullable() })),
  ready: z.boolean(),
  authorizedAt: time,
  startedAt: time,
  mergedAt: time,
  mergePr: countSchema.nullable(),
});
export type Slice = z.infer<typeof sliceSchema>;

export const planSchema = z.object({
  name: planNameSchema,
  title: z.string(),
  state: planStateSchema.nullable(),
  startedAt: time,
  completedAt: time,
  /** The listed project of the plan. */
  project: z.string().optional(),
});

/** Columns of slices by depth, with the links between them. `cycles` lists slices that wait on each other. */
export const graphSchema = z.object({
  columns: z.array(z.array(sliceRefSchema)),
  independent: z.array(sliceRefSchema),
  edges: z.array(z.object({ from: sliceRefSchema, to: sliceRefSchema, resolved: z.boolean() })),
  cycles: z.array(z.array(sliceRefSchema)),
});

export const milestoneSchema = z.object({
  kind: z.enum(["pr-opened", "ci-green", "pr-merged", "plan-finished"]),
  at: timeSchema,
  plan: planNameSchema.nullable(),
  sliceRef: sliceRefSchema.nullable(),
  prNumber: countSchema.nullable(),
  label: z.string(),
});

export const worktreeSchema = z.object({
  id: hashSchema,
  /** The last part of the worktree's folder name. */
  label: z.string(),
  branch: line,
  head: line,
  detached: z.boolean(),
  locked: z.boolean(),
  prunable: z.boolean(),
  dirty: z.boolean().nullable(),
  ahead: countSchema.nullable(),
  behind: countSchema.nullable(),
  /** The listed project of the slice whose branch this is. */
  project: z.string().optional(),
});

const coverage = z.enum(["available", "partial", "stale", "unavailable"]);
export const sourcesSchema = z.object({
  plans: coverage,
  /** The default version surely has no plans folder. `plans` is `unavailable` for that, and also when a read failed. */
  noPlans: z.boolean(),
  assignments: coverage,
  /** A stored report or its directory could not be read safely. Older cached data may omit it. */
  assignmentsReadFailed: z.boolean().optional(),
  worktrees: coverage,
  assignmentsObservedAt: time,
  /** The branch that the plans came from when the checkout was behind it, or that the checkout is behind. */
  plansRef: line,
  plansBehindRef: line,
  plansCheckoutBehind: countSchema.nullable(),
  worktreesTotal: countSchema.nullable(),
});

export const activeCountSchema = z.object({ coverage: z.enum(["complete", "incomplete"]), verified: countSchema });
export const progressSchema = z.object({ completed: countSchema, total: countSchema, inProgress: countSchema });

const machineWaitSchema = z.object({
  id: z.string(), machine: z.string(), sliceRef: sliceRefSchema,
  state: z.enum(["ci", "approval", "dependency"]), at: countSchema, expiresAt: countSchema,
});
export type MachineWait = z.infer<typeof machineWaitSchema>;

const sharingSchema = z.object({
  sources: z.array(z.object({ name: z.string(), status: z.string(), lastContact: countSchema.nullable(),
    lastRead: countSchema.nullable().optional(), expiresAt: countSchema.optional() })),
  activityCoverage: z.enum(["complete", "partial", "unknown"]).optional(),
  waits: z.array(machineWaitSchema),
  localOnly: z.boolean(),
  localWaitsProjected: z.boolean().optional(),
  receiver: z.object({ origin: z.string().regex(/^https:\/\/[a-z0-9.-]+\.ts\.net:8443$/), expiresAt: countSchema }).nullable(),
});
export type ProjectSharing = z.infer<typeof sharingSchema>;

export function receiverActivityCoverage(sources: ProjectSharing["sources"]): NonNullable<ProjectSharing["activityCoverage"]> {
  if (sources.length && sources.every(row => row.status === "current")) return "complete";
  return sources.some(row => row.expiresAt !== undefined && ["current", "incomplete report", "T3 read failed", "T3 read pending"].includes(row.status))
    ? "partial" : "unknown";
}

export const subagentCountSchema = z.object({
  coverage: z.enum(["complete", "partial", "unknown"]), verified: countSchema, expiresAt: countSchema.nullable(),
  deadlines: z.array(countSchema).optional(),
});
export type SubagentCount = z.infer<typeof subagentCountSchema>;
const identity = { id: hashSchema, name: z.string() };
const subagents = subagentCountSchema.optional();
/** Local plans and current activity can be available independently. */
export const projectSectionSchema = z.discriminatedUnion("state", [
  z.object({
    ...identity,
    state: z.literal("available"),
    /** The projects the planning index lists, in its order. Absent when it lists none. */
    projects: z.array(z.string()).optional(),
    subagents,
    sharing: sharingSchema.optional(),
    summary: summaryView.optional(),
    progress: progressSchema.nullable(),
    activeCount: activeCountSchema,
    decision: z.object({ title: z.string(), detail: line, checklist: z.array(z.string()) }).nullable(),
    sources: sourcesSchema,
    plans: z.array(planSchema),
    /** Every version of every plan. The default branch's come first. */
    planVersions: z.array(planVersionSchema),
    slices: z.array(sliceSchema),
    /** What the plan check reports. */
    problems: z.array(z.string()),
    graph: graphSchema,
    tasks: z.array(taskSchema),
    history: z.array(taskSchema).optional(),
    reports: z.array(sliceReportSchema).optional(),
    milestones: z.array(milestoneSchema),
    worktrees: z.array(worktreeSchema),
    poolIds: z.array(z.string()),
  }),
  z.object({ ...identity, state: z.literal("unavailable"), reason: z.enum(["invalid-data", "no-answer"]),
    sharing: sharingSchema.optional(), tasks: z.array(taskSchema).optional(), subagents }),
]);
export type ProjectSection = z.infer<typeof projectSectionSchema>;
export type AvailableProject = Extract<ProjectSection, { state: "available" }>;
/** What a project's plans say, without when it happened in Git. */
export type PlanSet = Pick<AvailableProject, "plans" | "slices" | "problems" | "graph">;

/** The section `overview`. It lists every registered project, so a project that is not in it is gone. */
export const overviewSectionSchema = z.object({
  projects: z.array(z.object({
    ...identity,
    state: z.enum(["available", "unavailable"]),
    progress: progressSchema.nullable(),
    activeCount: activeCountSchema,
  })),
  activeCount: activeCountSchema,
});
export type OverviewSection = z.infer<typeof overviewSectionSchema>;

/** The app overview carries verified running tasks. Project snapshots retain the v1 active count. */
export function overviewOf(projects: readonly ProjectSection[]): OverviewSection {
  const rows = projects.map((project) => project.state === "available"
    ? { id: project.id, name: project.name, state: project.state, progress: project.progress, activeCount: { coverage: project.activeCount.coverage, verified: runningNow(project, null).count } }
    : { id: project.id, name: project.name, state: project.state, progress: null, activeCount: { coverage: "incomplete" as const, verified: project.tasks?.filter(isRunning).length ?? 0 } });
  return {
    projects: rows,
    activeCount: {
      coverage: rows.length > 0 && rows.every((row) => row.activeCount.coverage === "complete") ? "complete" : "incomplete",
      verified: rows.reduce((sum, row) => sum + row.activeCount.verified, 0),
    },
  };
}

/** Cached activity keeps its original expiry, even when the stream is unavailable. */
export function expireProjectActivity(project: ProjectSection, now: number): ProjectSection {
  if (project.subagents?.expiresAt != null && project.subagents.expiresAt <= now) {
    const deadlines = project.subagents.deadlines?.filter(at => at > now) ?? [];
    project = { ...project, subagents: { coverage: deadlines.length ? "partial" : "unknown",
      verified: deadlines.length, expiresAt: deadlines[0] ?? null, deadlines } };
  }
  if (project.state === "available" && project.summary?.expiresAt != null && project.summary.expiresAt <= now) {
    project = { ...project, summary: { ...project.summary, coverage: "stale", expiresAt: null, plans: [] } };
  }
  const sharing = project.sharing;
  if (!sharing) return project;
  const previous = project.tasks ?? [];
  const tasks = previous.filter(row => row.expiresAt === undefined || row.expiresAt > now)
    .map(row => row.machineExpiresAt !== undefined && row.machineExpiresAt <= now && row.machine !== null
      ? { ...row, machine: null } : row);
  const waits = sharing.waits.filter(row => row.expiresAt > now);
  const absent = sharing.activityCoverage === undefined ? "offline" : "report expired";
  const sources = sharing.sources.map(row => row.expiresAt !== undefined && row.expiresAt <= now && row.status !== absent
    ? { ...row, status: absent } : row);
  const receiver = sharing.receiver && sharing.receiver.expiresAt > now ? sharing.receiver : null;
  if (tasks.length === previous.length && tasks.every((row, i) => row === previous[i]) && waits.length === sharing.waits.length
      && receiver === sharing.receiver && sources.every((row, i) => row === sharing.sources[i])) return project;
  const next = { ...sharing, waits, receiver, sources,
    ...(sharing.activityCoverage !== undefined && { activityCoverage: receiverActivityCoverage(sources) }) };
  return project.state === "available"
    ? { ...project, sharing: next, tasks, activeCount: {
      verified: tasks.filter(isRunning).length,
      coverage: sources.every(row => row.status === "current") ? project.activeCount.coverage : "incomplete",
    } }
    : { ...project, sharing: next, tasks };
}
