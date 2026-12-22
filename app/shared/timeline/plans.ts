import type { InboxSection } from "../inbox.ts";
import type { AvailableProject, MachineWait, Slice, SliceReport, Task } from "../project.ts";
import { isClosed, mergeTime, phaseOf, type Segment, sliceSegments, waitsOf } from "./segments.ts";
import { stageOf, type SliceStage, type StageNow } from "./stage.ts";
import { isRunning, isSession, type Provider, providerOf, type Span, spanOf, timeOf, workSpansOf } from "./work.ts";

type Plan = AvailableProject["plans"][number];

export interface SliceNode extends StageNow {
  slice: Slice;
  /** Its tasks without sessions. Those that run come first, then the latest. */
  tasks: Task[];
  segments: Segment[];
  reportedAt: number | null;
  history: Task[];
  machineWaits?: MachineWait[];
  live?: boolean;
  mergedAt: number | null;
  isRunning: boolean;
  /** When something last began or ended here, or `-Infinity`. */
  latest: number;
}

export interface PlanNode {
  name: string;
  plan: Plan;
  /** In the plan's order. */
  slices: SliceNode[];
  tasks?: Task[];
  isRunning: boolean;
  isComplete: boolean;
  completedAt: number | null;
  merged: number;
  counts: Partial<Record<SliceStage, number>>;
}

/** Sessions, and tasks of no known slice. */
export interface Others {
  tasks: Task[];
  waits?: MachineWait[];
  sessions: number;
  unlinked: number;
  running: number;
  providers: Provider[];
  /** When the last of the finished ones ended. */
  lastAt: number | null;
}

/** A project's whole history. Nothing in it changes while time passes. */
export interface Timeline {
  plans: PlanNode[];
  others: Others | null;
}

/** What the person chose to see. */
export interface View {
  /** The name of the only plan to show. */
  plan: string | null;
  showsMerged: boolean;
  /** A plan or slice that stays although it merged, because the person selected it. */
  keep: { plan: string | null; slice: string | null } | null;
}

export interface ShownPlan {
  node: PlanNode;
  slices: SliceNode[];
}

/** What a view shows, in its order. */
export interface Shown {
  plans: ShownPlan[];
  /** How many merged slices there are, shown or not. */
  mergedSlices: number;
  others: Others | null;
}

export function timelineOf(project: AvailableProject, inbox: InboxSection | null, live = false): Timeline {
  const known = new Set(project.slices.map(({ ref }) => ref));
  const isLinked = (task: Task) => (live || !isSession(task)) && task.sliceRef !== null && known.has(task.sliceRef);
  const tasks = Map.groupBy(sorted(project.tasks), (task) => isLinked(task) ? task.sliceRef : null);
  const byPlan = Map.groupBy(tasks.get(null) ?? [], task => live ? task.planKey : undefined);
  const projectWaits = live ? project.sharing?.waits.filter(wait => !project.slices.some(slice =>
    slice.ref === wait.sliceRef && slice.state !== "merged" && !isClosed(slice))) ?? [] : [];
  const past = Map.groupBy(project.history ?? [], task => task.sliceRef);
  const transitions = Map.groupBy(project.reports ?? [], report => report.sliceRef);
  const waits = waitsOf(inbox, project.id);
  const slices = Map.groupBy(project.slices, ({ plan }) => plan);
  const nodeOf = (slice: Slice): SliceNode => {
    const own = tasks.get(slice.ref) ?? [];
    const history = past.get(slice.ref) ?? [];
    const reports = transitions.get(slice.ref) ?? [];
    const reportedAt = reports.at(-1)?.at ?? null;
    const machineWaits = project.sharing?.waits.filter(wait => wait.sliceRef === slice.ref && slice.state !== "merged" && !isClosed(slice));
    const explicit = live ? machineWaits?.map(wait => ({ from: wait.at, to: Infinity, waitsFor: wait.state })) : undefined;
    const segments = sliceSegments(slice, [...history, ...own], waits.get(slice.ref), reports, explicit, live);
    const times = [reportedAt, ...own.map(latestOf), timeOf(slice.mergedAt), timeOf(slice.startedAt), timeOf(slice.authorizedAt), ...explicit?.map(wait => wait.from) ?? []];
    const stage = live ? stageOfLiveSlice(slice, own, segments, machineWaits ?? []) : stageOfProject(project, slice, own, segments, reports);
    return { slice, tasks: own, history, ...(machineWaits && { machineWaits }), ...(live && { live }), reportedAt, segments, mergedAt: mergeTime(slice), isRunning: !isClosed(slice) && slice.state !== "merged" && own.some(isRunning), latest: latest(times), ...stage };
  };
  return {
    plans: project.plans.map((plan): PlanNode => {
      const own = slices.get(plan.name) ?? [];
      const nodes = own.map(nodeOf);
      const planTasks = byPlan.get(plan.name) ?? [];
      const counts: PlanNode["counts"] = {};
      for (const { stage } of nodes) counts[stage] = (counts[stage] ?? 0) + 1;
      const isComplete = isPlanComplete(plan, own);
      return {
        name: plan.name, plan, slices: nodes, counts, isComplete, ...(live && { tasks: planTasks }),
        isRunning: nodes.some((node) => node.isRunning) || project.tasks.some(task => task.planKey === plan.name && isRunning(task)),
        completedAt: isComplete ? timeOf(plan.completedAt) : null,
        merged: own.filter(({ state }) => state === "merged").length,
      };
    }),
    others: othersOf(byPlan.get(undefined) ?? [], projectWaits),
  };
}

function othersOf(tasks: Task[], waits: MachineWait[]): Others | null {
  if (tasks.length === 0 && waits.length === 0) return null;
  const sessions = tasks.filter(isSession).length;
  const last = latest(tasks.map((task) => spanOf(task)?.to ?? null).filter((to) => to !== Infinity));
  return {
    tasks, ...(waits.length && { waits }), sessions, unlinked: tasks.length - sessions, running: tasks.filter(isRunning).length,
    providers: [...new Set(tasks.map(providerOf))], lastAt: last === -Infinity ? null : last,
  };
}

/** A plan is complete when it says so, or when every slice that is to be built merged. */
export function isPlanComplete({ state }: Pick<Plan, "state">, slices: readonly Slice[]): boolean {
  if (state === "complete" || state === "superseded") return state === "complete";
  const wanted = slices.filter((slice) => !isClosed(slice));
  return wanted.length > 0 && wanted.every((slice) => slice.state === "merged");
}

function latest(times: readonly (number | null)[]): number {
  return Math.max(-Infinity, ...times.filter((time) => time !== null));
}

/** When a task last began or ended, or otherwise when it last reported. */
function latestOf(task: Task): number {
  const start = timeOf(task.startedAt);
  return (isRunning(task) ? start : timeOf(task.endedAt) ?? start) ?? timeOf(task.reportedAt) ?? -Infinity;
}

/** The first list that has an order for two items decides. Equal items keep their places. */
function by<Item>(...values: readonly ((item: Item) => number)[]): (a: Item, b: Item) => number {
  return (a, b) => {
    for (const value of values) {
      const [first, second] = [value(a), value(b)];
      if (first !== second) return first < second ? -1 : 1;
    }
    return 0;
  };
}

function sorted(tasks: readonly Task[]): Task[] {
  return tasks.toSorted(by((task) => isRunning(task) ? 0 : 1, (task) => -latestOf(task)));
}

function sliceGroup({ slice, isRunning: runs }: SliceNode): number {
  if (runs) return -1;
  if (slice.state === "in progress") return 0;
  return slice.state === "merged" || isClosed(slice) ? 2 : 1;
}

function planGroup({ plan, isRunning: runs, isComplete, slices }: PlanNode): number {
  if (runs) return -1;
  if (slices.some(({ slice }) => slice.state === "in progress")) return 0;
  return isComplete || plan.state === "superseded" ? 2 : 1;
}

/** Plans with work in progress keep the order that they have in the project, so that they do not trade places. */
function planLatest(node: PlanNode): number {
  if (planGroup(node) <= 0) return Infinity;
  return latest([...node.slices.map((slice) => slice.latest), node.completedAt, timeOf(node.plan.startedAt)]);
}

export function viewOf({ plans, others }: Timeline, { plan, showsMerged, keep }: View, live = false): Shown {
  const chosen = plans.filter(({ name }) => plan === null || name === plan);
  const isKept = ({ slice }: SliceNode) => slice.ref === keep?.slice;
  return {
    plans: chosen
      .filter((node) => showsMerged || !node.isComplete || (live && (!!node.tasks?.length || node.slices.some(hasRecorded))) || node.name === keep?.plan || node.slices.some(isKept))
      .toSorted(by(planGroup, (node) => -planLatest(node)))
      .map((node) => ({
        node,
        slices: node.slices.filter((slice) => showsMerged || slice.stage !== "merged" || (live && hasRecorded(slice)) || isKept(slice)).toSorted(by(sliceGroup, (slice) => -slice.latest)),
      })),
    mergedSlices: chosen.reduce((sum, { merged }) => sum + merged, 0),
    others: plan === null || live ? others : null,
  };
}

function hasRecorded(slice: SliceNode): boolean {
  return slice.tasks.some(task => task.recorded);
}

const IDLE: ReadonlySet<SliceStage> = new Set(["not-started", "merged", "closed"]);

/** Resolve current reported phases independently of the summary's timing. */
function stageOfLiveSlice(slice: Slice, tasks: readonly Task[], segments: readonly Segment[], waits: readonly MachineWait[]): StageNow {
  const running = tasks.filter(isRunning);
  if (running.length > 0) {
    const phase = ["implementation", "review", "planning"].find(phase => running.some(task => phaseOf(task) === phase));
    if (phase === "implementation" || phase === "review" || phase === "planning") {
      return { stage: phase, since: segments.findLast(segment => segment.phase === phase && segment.isGrowing)?.from ?? null, waitsFor: null };
    }
  }
  const wait = waits.toSorted((a, b) => a.at - b.at)[0];
  if (wait !== undefined) return { stage: "waiting", since: wait.at, waitsFor: wait.state };
  if (tasks.some(task => task.state === "reserved" || task.state === "pending")) return { stage: "queued", since: null, waitsFor: null };
  if (slice.state === "proposed" && tasks.some(task => task.recorded)) return { stage: "unknown", since: null, waitsFor: null };
  return stageOf(slice, tasks.filter(task => task.active), segments.filter(segment => segment.to === Infinity));
}

/** Resolve a slice for a plan view using the same evidence as the Timeline. */
export function currentStage(project: AvailableProject, slice: Slice): StageNow {
  const tasks = project.tasks.filter(task => !isSession(task) && task.sliceRef === slice.ref);
  const reports = project.reports?.filter(report => report.sliceRef === slice.ref);
  const past = project.history?.filter(task => task.sliceRef === slice.ref) ?? [];
  return stageOfProject(project, slice, tasks, sliceSegments(slice, [...past, ...tasks], [], reports), reports);
}

function stageOfProject(project: AvailableProject, slice: Slice, tasks: readonly Task[], segments: readonly Segment[], reports?: readonly SliceReport[]): StageNow {
  const stage = stageOf(slice, tasks, segments, reports);
  if (!project.sharing || project.sharing.localOnly || stage.stage === "closed" || stage.stage === "merged"
      || stage.waitsFor === "you" || stage.waitsFor === "reply") return stage;
  const phases = ["implementation", "review", "planning"] as const;
  const waits = project.sharing.waits.filter(wait => wait.sliceRef === slice.ref);
  const groups = Map.groupBy(tasks, ({ machineGroup }) => machineGroup);
  const states = [...groups].map(([id, work]) => {
    if (id === undefined) return stageOf(slice, work, sliceSegments(slice, work));
    const own = waits.find(wait => wait.id === id);
    const transition = own ? [{ sliceRef: own.sliceRef, at: own.at, state: own.state }] : [];
    return stageOf(slice, work, sliceSegments(slice, work, [], transition), transition);
  });
  for (const phase of phases) {
    const active = states.find(state => state.stage === phase);
    if (active) return active;
  }
  const outstanding = waits.toSorted((a, b) => a.at - b.at)[0];
  if (outstanding) return { stage: "waiting", since: outstanding.at, waitsFor: outstanding.state };
  return stage.stage === "waiting" && project.sharing.localWaitsProjected === true
    ? { stage: "unknown", since: null, waitsFor: null } : stage;
}

/** The slices without their plans. Those that run come first, then the latest. A slice that never began has nothing to show. */
export function flatSlices({ plans }: Shown): SliceNode[] {
  return plans.flatMap(({ slices }) => slices)
    .filter(({ stage, segments }) => stage !== "not-started" && (stage !== "closed" || segments.length > 0))
    .toSorted(by((node) => node.isRunning ? 0 : 1, (node) => -node.latest));
}

/** Whether any of the span is inside the window. `at` is the last moment that is known. */
export function isInside({ from, to }: Span, window: Span, at: number): boolean {
  return Math.min(to, at) > Math.max(from, window.from) && from < window.to;
}

const MOST_LANES = 6;

/** What a small screen shows: the slices that are being worked on, wait or failed, and those that merged inside the window. */
export function isAtWork({ stage, mergedAt }: SliceNode, { from, to }: Span): boolean {
  return stage === "merged" ? mergedAt !== null && mergedAt >= from && mergedAt <= to : !IDLE.has(stage);
}

/** What a closed plan shows of its slices: a lane for each active or merged one inside the window, up to six, and how many more there are. */
export function previewLanes(slices: readonly SliceNode[], window: Span, at: number): { lanes: SliceNode[]; left: number } {
  const all = slices.toSorted(by(sliceGroup)).filter(({ stage, segments }) => (stage === "merged" || !IDLE.has(stage)) && segments.some((segment) => isInside(segment, window, at)));
  return { lanes: all.slice(0, MOST_LANES), left: Math.max(0, all.length - MOST_LANES) };
}

/** How many tasks run now, in the project or in one plan, as far as anyone can verify. */
export function runningNow({ activeCount, slices, tasks }: AvailableProject, plan: string | null, live = false): { count: number; isComplete: boolean } {
  const refs = new Set(slices.filter((slice) => slice.plan === plan).map(({ ref }) => ref));
  const inPlan = () => tasks.filter((task) => isRunning(task) && (live || !isSession(task)) && (task.planKey === plan || (task.sliceRef !== null && refs.has(task.sliceRef)))).length;
  return { count: plan === null ? tasks.filter(isRunning).length : inPlan(), isComplete: activeCount.coverage === "complete" };
}

export interface Summary {
  counts: { waiting: number; inReview: number; merged: number };
  /** The slices that wait, then those in review, each the longest first. */
  needsAttention: SliceNode[];
  latestMerges: SliceNode[];
}

/** What stands out in a project right now. */
export function summaryOf({ plans }: Timeline): Summary {
  const slices = plans.flatMap((plan) => plan.slices);
  const longest = (stage: SliceStage) => slices.filter((node) => node.stage === stage).toSorted(by(({ since }) => since ?? Infinity));
  const [waiting, inReview] = [longest("waiting"), longest("review")];
  return {
    counts: { waiting: waiting.length, inReview: inReview.length, merged: slices.filter(({ stage }) => stage === "merged").length },
    needsAttention: [...waiting, ...inReview],
    latestMerges: slices.filter(({ mergedAt }) => mergedAt !== null).toSorted(by(({ mergedAt }) => -(mergedAt ?? 0))).slice(0, 3),
  };
}

function tasksOf({ plans, others }: Shown): Task[] {
  return [...plans.flatMap(({ node, slices }) => [...node.tasks ?? [], ...slices.flatMap(({ tasks, history }) => [...tasks, ...history])]), ...others?.tasks ?? []];
}

/** When the shown tasks and sessions worked. One that nothing verifies does not count, also when it says that it ended. */
export function workIn(shown: Shown): Span[] {
  return tasksOf(shown).flatMap((task) => task.evidence === "unverified" ? [] : workSpansOf(task));
}

/** The moments from which the range `all` chooses its start. */
export interface Starts {
  tasks: number[];
  /** When plans and slices were authorized, started and finished, and the milestones. */
  others: number[];
}

export function earliestIn({ milestones }: AvailableProject, shown: Shown, { plan }: Pick<View, "plan">): Starts {
  const known = (times: readonly (string | null)[]) => times.flatMap((time) => timeOf(time) ?? []);
  return {
    tasks: [
      ...known(tasksOf(shown).map(({ startedAt }) => startedAt)),
      ...shown.plans.flatMap(({ slices }) => slices.flatMap(({ segments }) => segments.filter(part => part.phase === "queued").map(part => part.from))),
    ],
    others: [
      ...shown.others?.waits?.map(wait => wait.at) ?? [],
      ...shown.plans.flatMap(({ slices }) => slices.flatMap(({ live, machineWaits }) => live ? machineWaits?.map(wait => wait.at) ?? [] : [])),
      ...known([
        ...shown.plans.flatMap(({ node, slices }) => [
          node.plan.startedAt, node.plan.completedAt, ...slices.flatMap(({ slice }) => [slice.authorizedAt, slice.startedAt, slice.mergedAt]),
        ]),
        ...milestones.filter((milestone) => plan === null || milestone.plan === plan).map(({ at }) => at),
      ]),
    ],
  };
}
