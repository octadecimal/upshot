import { z } from "zod";

import { type AvailableProject, graphSchema, milestoneSchema, planSchema, type PlanSet, projectSectionSchema, sliceSchema, sourcesSchema, taskSchema, worktreeSchema } from "../../shared/project.ts";
import { type QuotaPool, quotaPoolSchema, type QuotaSection, quotaSectionSchema, quotaWindowSchema } from "../../shared/quota.ts";
import type { DashboardSnapshot, SliceSnapshot } from "../library/index.ts";
import type { Report } from "../protocol/index.ts";
import type { PlanVersion } from "../../shared/plan.ts";
import { timeSchema } from "../../shared/values.ts";

/*
 * The 3.x snapshot leaves a field out where a contract says null, and some fields have another name there.
 * Every contract object below is made field by field, so a field that the contracts lack never gets further.
 */

type Fields = Readonly<Record<string, unknown>>;
const storedTaskSchema = taskSchema.omit({
  machine: true, reporter: true, machineGroup: true, machineExpiresAt: true, verifiedChildUntil: true, expiresAt: true, planKey: true, project: true,
});

/** Takes only the contract's fields and gives each missing one its empty value. */
function pick<Shape extends z.ZodRawShape>(schema: z.ZodObject<Shape>, fields: Fields): z.infer<z.ZodObject<Shape>> {
  return schema.parse(Object.fromEntries(Object.keys(schema.shape).map((name) => [name, fields[name] ?? null])));
}

export interface Projection {
  section: AvailableProject;
  reports: Report[];
  pools: QuotaPool[];
}

export interface ProjectFacts {
  id: string;
  name: string;
  planVersions: readonly PlanVersion[];
  /** Whether the project's own checkout has no plans folder. */
  noPlansFolder: boolean;
  /** The folders whose paths must not leave the server in something an agent wrote. */
  folders: readonly string[];
}

/** Turns a 3.x snapshot of one project into its section. It throws when the snapshot does not fit the contracts. */
export function projectOf(snapshot: DashboardSnapshot, { id, name, planVersions, noPlansFolder, folders }: ProjectFacts): Projection {
  const { projects: [project], pools } = snapshot;
  if (!project || snapshot.projects.length !== 1) throw new Error("Expected one dashboard project.");
  const clean = pathRemover(folders);
  const groups = new Map(pools.map((pool) => [pool.id, pool.groupId]));
  const poolIds = (ids: readonly string[]) => [...new Set(ids.map((pool) => groups.get(pool) ?? pool))];

  const projectTask = (task: typeof project.tasks[number]) => pick(storedTaskSchema, {
    ...clean(task, "title", "subscription", "rationale", "note"),
    learning: task.learning === undefined ? null : filled(clean(task.learning, "summary", "detail"), "detail"),
    state: task.status,
    evidence: task.activityEvidence,
    reportedAt: task.assignmentObservedAt,
    poolIds: poolIds(task.poolIds),
  });
  // A reset retires older assignments without changing the v1 snapshot or losing their intervals.
  const resets = new Map(project.reports?.filter(report => report.state === "reset").map(report => [report.sliceRef, report.at]));
  const history = project.history?.map(projectTask) ?? [];
  const tasks = project.tasks.filter(record => {
    const reset = typeof record.sliceRef === "string" && record.role !== "Session" ? resets.get(record.sliceRef) : undefined;
    if (reset === undefined || (record.assignmentObservedAt && Date.parse(record.assignmentObservedAt) > reset)) return true;
    history.push({ ...projectTask(record), active: false });
    return false;
  });
  const decision = project.decision === undefined ? null : filled(clean(project.decision, "title", "detail"), "detail");
  const section = projectSectionSchema.parse({
    id,
    name,
    state: "available",
    progress: project.progress ?? null,
    activeCount: project.activeCount,
    decision,
    sources: pick(sourcesSchema, {
      ...project.sources,
      // Plans that are not there although their branch is named were looked for in that branch itself.
      noPlans: project.sources.plans === "unavailable" && (typeof project.sources.plansRef === "string" || noPlansFolder),
    }),
    planVersions,
    ...planSetOf(project.slices ?? { plans: [], slices: [], problems: [], graph: { columns: [], independent: [], edges: [], cycles: [] } }),
    tasks: tasks.map(projectTask),
    history: history.length ? history : undefined,
    reports: project.reports,
    milestones: project.milestones.map((milestone) => pick(milestoneSchema, clean({ ...milestone }, "label"))),
    worktrees: project.worktrees.map((worktree) => pick(worktreeSchema.omit({ project: true }), worktree)),
    poolIds: poolIds(project.poolIds),
  });
  if (section.state !== "available") throw new Error("A project that was built is available.");
  return { section, reports: reportsOf(tasks), pools: poolsOf(pools) };
}

/** The plans and slices of a 3.x slice list. */
export function planSetOf({ plans, slices, problems, graph }: Pick<SliceSnapshot, "plans" | "slices" | "problems" | "graph">): PlanSet {
  return {
    plans: plans.map((plan) => pick(planSchema.omit({ project: true }), plan)),
    slices: slices.map((slice) => pick(sliceSchema, { ...slice, url: slice.planUrl })),
    problems,
    graph: graphSchema.parse(graph),
  };
}

function filled(fields: Fields, ...names: string[]): Fields {
  return { ...Object.fromEntries(names.map((name) => [name, null])), ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) };
}

function reportsOf(tasks: readonly Fields[]): Report[] {
  const reportSchema = z.object({ id: z.string(), attemptId: z.string(), status: z.literal("started"), active: z.literal(true), assignmentObservedAt: z.iso.datetime() });
  return tasks.flatMap((task) => {
    const { data } = reportSchema.safeParse(task);
    return data === undefined ? [] : [{ taskId: data.id, attemptId: data.attemptId, at: Date.parse(data.assignmentObservedAt) }];
  });
}

/** Joins the 3.x list, which has one row for each window, into one pool for each allowance. */
function poolsOf(rows: DashboardSnapshot["pools"]): QuotaPool[] {
  const pools = new Map<string, QuotaPool>();
  for (const row of rows) {
    const pool = pick(quotaPoolSchema, { ...row, id: row.groupId, windows: [] });
    const known = pools.get(pool.id) ?? pool;
    pools.set(pool.id, known);
    // 3.x stores a reset in any year. One that cannot be written as a date must not cost the other readings.
    const resetAt = timeSchema.safeParse(row.resetAt).data;
    known.windows.push(pick(quotaWindowSchema, { ...row, resetAt, stale: row.stale === true }));
  }
  return [...pools.values()].sort((a, b) => a.id < b.id ? -1 : 1);
}

/** The quota section of a 3.x snapshot that holds no project. */
export function quotaOf({ pools, capacitySource }: DashboardSnapshot): QuotaSection {
  return quotaSectionSchema.parse({ coverage: capacitySource, pools: poolsOf(pools) });
}

/** Does the same as `pathCleaner` for the named fields. */
function pathRemover(folders: readonly string[]): (fields: Fields, ...names: string[]) => Fields {
  const clean = pathCleaner(folders);
  return (fields, ...names) => ({
    ...fields,
    ...Object.fromEntries(names.flatMap((name) => {
      const value = fields[name];
      return typeof value === "string" ? [[name, clean(value)]] : [];
    })),
  });
}

/**
 * Takes paths on this computer out of text that an agent wrote: those of the known folders, then anything that
 * starts like one.
 */
export function pathCleaner(folders: readonly string[]): (text: string) => string {
  const known = folders.flatMap((folder) => [folder, folder.replaceAll("\\", "/")]).sort((a, b) => b.length - a.length)
    .map((folder) => folder.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"));
  const any = String.raw`(?<![\p{L}\p{N}])[A-Za-z]:[\\/]|\\\\|(?<![\p{L}\p{N}:/.~])/(?:home|Users|root|tmp|var|private|mnt|opt|etc|usr)/`;
  const pattern = new RegExp(`(?:${[...known, any].join("|")})[^\\s"'<>|\`]*`, "giu");
  return (text) => text.replace(pattern, "[path]");
}
