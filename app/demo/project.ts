import type { PlanContent, PlanDocument, PlanSource } from "../shared/plan.ts";
import type { AvailableProject, PlanSet, Slice, Task } from "../shared/project.ts";
import { labelSection, type ListedProject, placingOf } from "../shared/repository-projects.ts";
import { type DemoPlan, type DemoSlice, type DemoTask, indexText, type Minutes, planText } from "./describe.ts";

/** How the server reads plans. The demo gets it from outside, so that its data is what a real project would give. */
export interface DemoReader {
  content: (file: { name: string; text: string }, index: string) => PlanContent;
  set: (index: string, plans: readonly { name: string; text: string }[]) => PlanSet;
}

export interface DemoProject {
  section: AvailableProject;
  documents: PlanDocument[];
}

type Worktree = AvailableProject["worktrees"][number];

const HOUR = 60;
const DAY = 24 * HOUR;

export function timeAt(now: number): (minutes: Minutes) => string {
  return (minutes) => new Date(now + minutes * 60_000).toISOString();
}

/** An ID that is the same in every run. Real ones are hashes too. */
export function idOf(number: number): string {
  return number.toString(16).padStart(4, "0").repeat(16);
}

export interface ProjectOptions {
  number: number;
  name: string;
  now: number;
  plans: readonly DemoPlan[];
  /** Plans as linked worktrees have them. */
  worktreePlans?: readonly { plan: DemoPlan; branch: string }[];
  sessions?: readonly DemoTask[];
  /** What waits for the person in the project's own chat. */
  decision?: AvailableProject["decision"];
  /** The projects its index lists. The plans then need their areas. */
  projects?: readonly ListedProject[];
  /** More linked worktrees, by their branches. */
  branches?: readonly string[];
}

/** One invented project, with everything that follows from its plans. */
export function demoProject({ number, name, now, plans, worktreePlans = [], sessions = [], decision = null, projects = [], branches = [] }: ProjectOptions, reader: DemoReader): DemoProject {
  const at = timeAt(now);
  const id = idOf(number);
  const index = indexText(plans, projects);
  const set = reader.set(index, plans.map(fileOf));
  const described = new Map<string, DemoSlice>(plans.flatMap((plan) => plan.slices.map((slice, position) => [`${plan.name}/${slice.id ?? String(position + 1)}`, slice] as const)));

  const slices = set.slices.map((slice): Slice => {
    const { from, to, pr, state } = described.get(slice.ref) ?? {};
    return {
      ...slice,
      authorizedAt: state === "proposed" ? null : at((from ?? -DAY) - 3 * HOUR),
      startedAt: from === undefined ? null : at(from),
      mergedAt: to === undefined ? null : at(to),
      mergePr: state === "merged" ? pr ?? null : null,
    };
  });
  const tasks = [
    ...[...described].flatMap(([ref, slice]) => (slice.tasks ?? []).map((one, position) => taskOf(one, at, {
      id: `${ref.replace("/", "-")}-${String(position + 1)}`,
      sliceRef: ref,
      title: one.title ?? slice.title,
      ...(slice.state === "active" && slice.pr !== undefined ? { prOpenedAt: at(one.to - 8), ciGreenAt: at(one.to) } : {}),
    }))),
    ...sessions.map((one, position) => taskOf(one, at, { id: `session-${String(position + 1)}`, source: "claude-hook" })),
  ];
  const running = tasks.filter(({ active }) => active);

  const worktreeId = (position: number) => idOf(number * 256 + position);
  const documentOf = (plan: DemoPlan, source: PlanSource): PlanDocument => ({ ...reader.content(fileOf(plan), index), projectId: id, source });
  const documents = [
    ...plans.map((plan) => documentOf(plan, { kind: "default" })),
    ...worktreePlans.map(({ plan, branch }, position) => documentOf(plan, { kind: "worktree", id: worktreeId(position), branch })),
  ];
  const worktrees = [
    ...worktreePlans.map(({ branch }, position) => worktreeOf(worktreeId(position), branch, { ahead: 1 })),
    ...branches.map((branch, position) => worktreeOf(worktreeId(64 + position), branch, {})),
    ...running.filter(({ sliceRef }) => sliceRef !== null).map(({ id: branch }, position) => worktreeOf(worktreeId(128 + position), branch, {
      dirty: position % 2 === 0, ahead: position, behind: position * 2, locked: position === 1,
    })),
  ];
  const count = (state: Slice["state"]) => slices.filter((slice) => slice.state === state).length;
  const built: DemoProject = {
    documents,
    section: {
      id, name, state: "available", ...set, slices, tasks, worktrees,
      reports: [...described].flatMap(([sliceRef, slice]) => (slice.reports ?? []).map(([when, state]) => ({ sliceRef, state, at: Date.parse(at(when)) }))),
      plans: set.plans.map((plan) => ({ ...plan, startedAt: slices.find((slice) => slice.plan === plan.name)?.startedAt ?? null })),
      planVersions: documents.map(({ plan, source, title, state, hash }) => ({ plan, source, title, state, hash })),
      progress: { completed: count("merged"), total: slices.length, inProgress: count("in progress") },
      activeCount: { coverage: "complete", verified: running.length },
      decision,
      sources: {
        plans: "available", assignments: "available", worktrees: "available", assignmentsObservedAt: at(-1),
        noPlans: false, plansRef: null, plansBehindRef: null, plansCheckoutBehind: null, worktreesTotal: worktrees.length,
      },
      milestones: slices.flatMap(({ ref, plan, title, mergedAt, mergePr }) => mergedAt === null ? [] : [{
        kind: "pr-merged" as const, at: mergedAt, plan, sliceRef: ref, prNumber: mergePr, label: title,
      }]),
      poolIds: [...new Set(tasks.flatMap(({ poolIds }) => poolIds))],
    },
  };
  if (projects.length === 0) return built;
  // By the same functions as over real data.
  const areaOf = new Map([...plans, ...worktreePlans.map(({ plan }) => plan)].map(({ name, area }) => [`${name}.md`, area]));
  const placing = placingOf(projects, areaOf, slices.map(({ ref }) => ref));
  return { documents, section: labelSection(built.section, placing, () => [], worktrees.map(({ id: tree, branch }) => ({ id: tree, branch }))) };
}

export function fileOf(plan: DemoPlan): { name: string; text: string } {
  return { name: `${plan.name}.md`, text: planText(plan) };
}

/** The allowances that a model uses up. */
function poolsFor({ provider, model }: DemoTask): string[] {
  if (provider === "claude") return model.startsWith("Opus") ? ["claude", "claude-opus"] : ["claude"];
  return provider === "codex" ? ["codex"] : ["antigravity-a"];
}

function taskOf(task: DemoTask, at: (minutes: Minutes) => string, more: Partial<Task> & Pick<Task, "id">): Task {
  const { from, to, said, quiet = false, rationale = null, role, model, provider, title = model } = task;
  const active = to === 0;
  const reported = active ? said?.[0] ?? -1 : to;
  return {
    title, role, rationale, model,
    source: null,
    sliceRef: null,
    state: active ? "started" : "completed",
    active,
    evidence: reported > -HOUR ? "current" : "stale",
    reportedAt: at(reported),
    note: said?.[1] ?? null,
    noteAt: said === undefined ? null : at(said[0]),
    quietSince: quiet ? at(reported) : null,
    startedAt: at(from),
    endedAt: active ? null : at(to),
    prOpenedAt: null,
    ciGreenAt: null,
    harness: provider,
    subscription: provider === "claude" ? "Max" : null,
    learning: null,
    poolIds: poolsFor(task),
    ...more,
  };
}

function worktreeOf(id: string, branch: string, state: Partial<Worktree>): Worktree {
  return { id, label: branch, branch, head: id.slice(0, 40), detached: false, locked: false, prunable: false, dirty: false, ahead: 0, behind: 0, ...state };
}
