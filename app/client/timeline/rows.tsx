import { memo, type ReactNode, useId } from "react";

import { type MachineWait, taskMachineLabel, type Task } from "../../shared/project.ts";
import {
  flatSlices, foldedTask, isLongWait, isRunning, modelName, type Others, previewLanes, providerOf, type Shown, type ShownPlan, type SliceNode,
} from "../../shared/timeline/index.ts";
import { ProviderMark } from "../ui/index.ts";
import { BlipLane, PlanLine, PlanPreview, SliceLane, TaskLane, WaitLane } from "./bars.tsx";
import { type ColorMode, UNKNOWN_COLOR } from "./colors.ts";
import { Pips, Ring, STAGE_COLORS } from "./marks.tsx";
import { useMoving } from "./moving.tsx";
import { nameIn, type Selection } from "./selection.ts";
import type { ViewChoice } from "./view.ts";
import { duration, machineWaitWord, phasesInWords, quietWords, breakdown, stageWord, statusDetail, taskStatus, type Zone } from "./words.ts";

/** Which rows the person opened or closed, or a selection opened, by the same names as a selection. The others are as they come. */
export type Opened = Readonly<Partial<Record<string, boolean>>>;

interface RowsProps extends Pick<ViewChoice, "color" | "zone" | "layout"> {
  shown: Shown;
  opened: Opened;
  selected: Selection | null;
  planColors: ReadonlyMap<string, string>;
  projectLabels: ReadonlyMap<string, string> | null;
  live?: boolean;
}

/** The rows know nothing of the clock. Only their words that change with it follow it, each for itself. */
export const Rows = memo(function Rows({ shown, opened, selected, color, zone, layout, planColors, projectLabels, live = false }: RowsProps) {
  const { others, plans } = shown;
  const colorOf = (plan: string) => planColors.get(plan) ?? UNKNOWN_COLOR;
  const group = others === null ? null : <OthersGroup key="others" live={live} isOpen={opened["sessions"] ?? (live || others.running > 0)} mode={color} others={others} selected={selected} zone={zone} />;
  const isFirst = !live && others !== null && others.running > 0;
  const sliceRows = (nodes: readonly SliceNode[], isFlat: boolean) => nodes.map((node) => (
    <SliceRow
      key={node.slice.ref}
      isFlat={isFlat}
      isOpen={opened[`slice:${node.slice.ref}`] ?? isOpenAtFirst(node)}
      isSelected={nameIn(selected, "slice") === node.slice.ref}
      mode={color}
      node={node}
      planColor={colorOf(node.slice.plan)}
      area={isFlat ? projectLabels?.get(node.slice.plan) ?? null : null}
      selectedTask={node.tasks.find(({ id }) => id === nameIn(selected, "task"))?.id ?? null}
      zone={zone}
    />
  ));
  const planGroup = (plan: ShownPlan, includeSlices: boolean) => (
    <PlanGroup key={plan.node.name} live={live} isOpen={opened[`plan:${plan.node.name}`] ?? true}
      isSelected={nameIn(selected, "plan") === plan.node.name} mode={color} plan={plan} planColor={colorOf(plan.node.name)} area={projectLabels?.get(plan.node.name) ?? null}>
      {includeSlices ? sliceRows(plan.slices, false) : null}
      {plan.node.tasks?.map(task => <TaskRow key={task.id} live={live} task={task} depth={1} isSelected={nameIn(selected, "task") === task.id}
        mode={color} planColor={colorOf(plan.node.name)} sliceTitle={null} />)}
    </PlanGroup>
  );
  return (
    <ul aria-label={layout === "flat" ? "Slices" : "Plans"} className="relative">
      {isFirst ? group : null}
      {layout === "flat" ? <>{sliceRows(flatSlices(shown), true)}{plans.filter(plan => plan.node.tasks?.length).map(plan => planGroup(plan, false))}</>
        : plans.map(plan => planGroup(plan, true))}
      {isFirst ? null : group}
    </ul>
  );
});

/** A slice starts open when its tasks say more than the slice does. */
function isOpenAtFirst(node: SliceNode): boolean {
  return (node.live === true || node.isRunning) && hasSliceRows(node);
}

function foldedIn({ live, slice, tasks }: SliceNode): Task | null {
  // A shared placeholder can repeat the reference without carrying a title.
  return live && slice.title === slice.ref ? null : foldedTask(slice, tasks);
}

function hasSliceRows(node: SliceNode): boolean {
  return (node.tasks.length > 0 && foldedIn(node) === null) || (node.live === true && (node.machineWaits?.length ?? 0) > 0);
}

/** The names of every row that can be opened, for the two buttons that open or close them all. */
export function openable({ plans, others }: Shown): string[] {
  return [
    ...plans.flatMap(({ node, slices }) => [`plan:${node.name}`, ...slices.filter(hasSliceRows).map(({ slice }) => `slice:${slice.ref}`)]),
    ...others === null ? [] : ["sessions"],
  ];
}

/** The name of the row that has to be open for a task to show, or `null` when its slice's row stands for it, or no row does. */
export function rowWith(task: string, { plans, others }: Shown): string | null {
  const isIt = ({ id }: Task) => id === task;
  if (others?.tasks.some(isIt) === true) return "sessions";
  const plan = plans.find(({ node }) => node.tasks?.some(isIt));
  if (plan) return `plan:${plan.node.name}`;
  const node = plans.flatMap(({ slices }) => slices).find(node => node.tasks.some(isIt) && foldedIn(node) === null);
  return node === undefined ? null : `slice:${node.slice.ref}`;
}

/**
 * A row of the chart. Its name is the button that selects it, and that button covers the whole row, so the
 * chevron beside it is not inside another control.
 */
function Row({ item, isSelected, isMarked = isSelected, title, below, mark = null, depth, look, toggle = null, lane, status, children = null }: {
  item: Selection;
  isSelected: boolean;
  /** Whether the row is marked as the selected one, also when it only stands for what is selected. */
  isMarked?: boolean;
  title: string;
  /** The second line, or the rest of the first one in a row for a task. */
  below: ReactNode;
  mark?: ReactNode;
  depth: 0 | 1 | 2;
  look: "plan" | "slice" | "task";
  /** Set for a row that has others below it. `null` keeps the room of a chevron. */
  toggle?: { name: string; isOpen: boolean; controls: string } | null;
  lane: ReactNode;
  status: ReactNode;
  children?: ReactNode;
}) {
  const id = useId();
  const isTask = look === "task";
  return (
    <div className="tl-grid tl-row" data-look={look} data-selected={isMarked}>
      <div className="flex min-w-0 items-center gap-2" style={{ paddingLeft: `calc(${String(depth)} * var(--tl-indent, 1.25rem))` }}>
        {toggle === null ? <span className="w-5 flex-none" /> : (
          <button aria-controls={toggle.isOpen ? toggle.controls : undefined} aria-expanded={toggle.isOpen} aria-label={toggle.name} className="tl-chevron" data-toggle={item} type="button">
            <svg aria-hidden="true" viewBox="0 0 10 10"><path d="M3.5 1.5 7 5 3.5 8.5" /></svg>
          </button>
        )}
        {mark}
        <div className={isTask ? "flex min-w-0 items-baseline gap-1.5" : "min-w-0 flex-1"}>
          <button aria-describedby={`${id}-status`} aria-pressed={isSelected} className="tl-select" data-select={item} title={title} type="button">{title}</button>
          <div className={look === "plan" ? "text-2xs text-sub" : "truncate text-2xs text-dim"}>{below}</div>
        </div>
      </div>
      {lane}
      <div className="flex min-w-0 flex-col items-end gap-0.5 pr-0.5 text-right" id={`${id}-status`}>{status}</div>
      {children}
    </div>
  );
}

function PlanGroup({ plan: { node, slices }, isOpen, isSelected, mode, planColor, live, children, area }: {
  plan: ShownPlan;
  isOpen: boolean;
  isSelected: boolean;
  mode: ColorMode;
  planColor: string;
  live: boolean;
  children: ReactNode;
  area: string | null;
}) {
  const id = useId();
  const { plan, name, isComplete, completedAt, merged } = node;
  const total = node.slices.length;
  return (
    <li className="tl-group">
      <Row
        below={<>{area === null ? null : <span>{area} · </span>}{breakdown(node)}{isOpen ? null : <LeftOut slices={slices} />}</>}
        depth={0}
        isSelected={isSelected}
        item={`plan:${name}`}
        lane={isOpen ? <PlanLine completedAt={completedAt} slices={slices} live={live} /> : <PlanPreview completedAt={completedAt} mode={mode} planColor={planColor} slices={slices} />}
        look="plan"
        status={(
          <>
            <Pips slices={node.slices} />
            <span className="text-2xs text-dim">{isComplete ? "Complete · " : ""}{merged}/{total} merged</span>
          </>
        )}
        title={plan.title}
        toggle={{ name: `Slices of ${plan.title}`, isOpen, controls: id }}
      />
      {isOpen ? <ul aria-label={`Slices of ${plan.title}`} id={id}>{children}</ul> : null}
    </li>
  );
}

/** A closed plan draws only so many of its slices. */
function LeftOut({ slices }: { slices: readonly SliceNode[] }) {
  const left = useMoving(({ window, at }) => previewLanes(slices, window, at).left);
  return left === 0 ? null : ` · ${String(left)} more not drawn`;
}

const SliceRow = memo(function SliceRow({ node, isFlat, isOpen, isSelected, selectedTask, mode, planColor, zone, area }: {
  node: SliceNode;
  isFlat: boolean;
  isOpen: boolean;
  isSelected: boolean;
  selectedTask: string | null;
  mode: ColorMode;
  planColor: string;
  zone: Zone;
  area: string | null;
}) {
  const id = useId();
  const { slice, stage, tasks } = node;
  const depth = isFlat ? 0 : 1;
  const folded = foldedIn(node);
  const taskRows = folded === null ? tasks : [];
  const hasRows = taskRows.length > 0 || (node.live === true && (node.machineWaits?.length ?? 0) > 0);
  return (
    <li>
      <Row
        below={(
          <>
            <span className="font-mono text-sub">{isFlat ? slice.ref : `#${slice.id}`}{isFlat && area !== null ? ` · ${area}` : ""}</span>
            {taskRows.length > 0 ? ` · ${String(taskRows.length)} ${taskRows.length === 1 ? "task" : "tasks"}` : null}
            {[...new Set(taskRows.map(taskMachineLabel).filter(label => label !== null))].map(machine => <span key={machine}> · <bdi>{machine}</bdi></span>)}
            {folded === null ? null : <> · <ProviderMark provider={providerOf(folded)} /> {[folded.model === null ? null : modelName(folded.model), folded.role, taskMachineLabel(folded)].filter((part) => part !== null).join(" · ")}</>}
            <Alarm node={node} />
          </>
        )}
        depth={depth}
        isMarked={isSelected || (selectedTask !== null && folded?.id === selectedTask)}
        isSelected={isSelected}
        item={`slice:${slice.ref}`}
        lane={<SliceLane mode={mode} node={node} planColor={planColor} />}
        look="slice"
        mark={<Ring stage={stage} />}
        status={(
          <>
            <span className="text-2xs font-semibold" style={{ color: STAGE_COLORS[stage] }}>{stageWord(node)}</span>
            <Detail node={node} />
          </>
        )}
        title={slice.title}
        toggle={!hasRows ? null : { name: `Tasks of ${slice.title}`, isOpen, controls: id }}
      >
        <span className="sr-only">{phasesInWords(node, zone)}</span>
      </Row>
      {isOpen && hasRows ? (
        <ul aria-label={`Tasks of ${slice.title}`} id={id}>
          {taskRows.map((task) => <TaskRow key={task.id} live={node.live === true} depth={isFlat ? 1 : 2} isSelected={task.id === selectedTask} mode={mode} planColor={planColor} sliceTitle={node.live ? null : slice.title} task={task} />)}
          {node.live ? <WaitRows waits={node.machineWaits} depth={isFlat ? 1 : 2} /> : null}
        </ul>
      ) : null}
    </li>
  );
});

function Detail({ node }: { node: SliceNode }) {
  return <span className="font-mono text-2xs text-dim">{useMoving(({ at }) => statusDetail(node, at))}</span>;
}

/** What should not go unnoticed: that everything fell silent, or that nobody has taken the slice on for long. */
function Alarm({ node }: { node: SliceNode }) {
  const words = useMoving(({ at }) => quietWords(node.tasks, at) ?? (node.stage === "waiting" && isLongWait(node.segments, at) ? "a long wait" : null));
  return words === null ? null : <span className="font-semibold text-amber"> · {words}</span>;
}

const TaskRow = memo(function TaskRow({ task, sliceTitle, depth, isSelected, mode, planColor, live = false }: {
  task: Task;
  live?: boolean;
  /** The server gives a slice's tasks its title. Such a task is named after its role. */
  sliceTitle: string | null;
  depth: 0 | 1 | 2;
  isSelected: boolean;
  mode: ColorMode;
  planColor: string;
}) {
  const model = task.model === null ? null : modelName(task.model);
  const isNamed = task.title !== sliceTitle;
  return (
    <li>
      <Row
        below={(
          <>
            {[model, isNamed ? task.role : null, taskMachineLabel(task)].filter((part) => part !== null).join(" · ")}
            <TaskAlarm task={task} />
          </>
        )}
        depth={depth}
        isSelected={isSelected}
        item={`task:${task.id}`}
        lane={<TaskLane mode={mode} planColor={planColor} task={task} />}
        look="task"
        mark={<ProviderMark provider={providerOf(task)} />}
        status={<TaskDetail task={task} live={live} />}
        title={isNamed ? task.title : task.role}
      />
    </li>
  );
});

function TaskDetail({ task, live }: { task: Task; live: boolean }) {
  const text = useMoving(({ at }) => taskStatus(task, at));
  return <span className="font-mono text-2xs text-dim">{live && isRunning(task) && task.startedAt === null ? "Start time unknown" : text}</span>;
}

function TaskAlarm({ task }: { task: Task }) {
  const words = useMoving(({ at }) => quietWords([task], at));
  return words === null ? null : <span className="font-semibold text-amber"> · {words}</span>;
}

/** Sessions and tasks outside the plans. Idle ones stand below the plans. */
function OthersGroup({ others, isOpen, selected, mode, live }: { others: Others; isOpen: boolean; selected: Selection | null; mode: ColorMode; zone: Zone; live: boolean }) {
  const id = useId();
  const { tasks, sessions, unlinked, running } = others;
  const waits = others.waits?.length ?? 0;
  return (
    <li className="tl-group">
      <Row
        below={live ? `${String(tasks.length)} work ${tasks.length === 1 ? "report" : "reports"} · ${String(waits)} ${waits === 1 ? "wait" : "waits"}` : <>{sessions} {sessions === 1 ? "session" : "sessions"}{unlinked === 0 ? null : ` · ${String(unlinked)} unlinked`}</>}
        depth={0}
        isSelected={selected === "sessions"}
        item="sessions"
        lane={<BlipLane mode={mode} tasks={tasks} />}
        look="plan"
        status={live ? <span className="text-2xs text-sub">Project-level</span> : running > 0
          ? <span className="text-2xs font-semibold text-mint">Active · {running}</span>
          : <><span className="text-2xs font-semibold text-dim">Idle</span><LastUse at={others.lastAt} /></>}
        title={live ? "Project-level reports" : "Ad-hoc sessions"}
        toggle={{ name: live ? "Project-level work and waits" : "Ad-hoc sessions and tasks", isOpen, controls: id }}
      />
      {isOpen ? <ul aria-label="Ad-hoc sessions and tasks" id={id}><TaskRows depth={1} live={live} mode={mode} selected={selected} tasks={tasks} /><WaitRows waits={others.waits} depth={1} /></ul> : null}
    </li>
  );
}

function LastUse({ at: last }: { at: number | null }) {
  const words = useMoving(({ at }) => last === null ? null : `last ${duration(at - last)} ago`);
  return words === null ? null : <span className="font-mono text-2xs text-dim">{words}</span>;
}

function TaskRows({ tasks, depth, mode, selected, live = false }: { live?: boolean; tasks: readonly Task[]; depth: 0 | 1; mode: ColorMode; selected: Selection | null }) {
  return tasks.map((task) => <TaskRow key={task.id} live={live} depth={depth} isSelected={nameIn(selected, "task") === task.id} mode={mode} planColor={UNKNOWN_COLOR} sliceTitle={null} task={task} />);
}

/** A project without plans has only tasks: those that run, and below them the earlier ones. */
export const TasksOnly = memo(function TasksOnly({ tasks, mode, selected }: { tasks: readonly Task[]; mode: ColorMode; selected: Selection | null }) {
  const running = tasks.filter(isRunning);
  const earlier = tasks.filter((task) => !isRunning(task));
  return (
    <>
      {running.length === 0 ? <p className="relative px-3 py-3 text-sub">Nothing runs right now.</p> : <ul aria-label="Running" className="relative"><TaskRows depth={0} mode={mode} selected={selected} tasks={running} /></ul>}
      {earlier.length === 0 ? null : (
        <details className="relative border-t border-edge" open={earlier.some(({ id }) => id === nameIn(selected, "task")) || undefined}>
          <summary className="px-3 py-2 font-medium text-sub hover:text-ink">Earlier ({earlier.length})</summary>
          <ul aria-label="Earlier"><TaskRows depth={0} mode={mode} selected={selected} tasks={earlier} /></ul>
        </details>
      )}
    </>
  );
});


function WaitRows({ waits, depth }: { waits: readonly MachineWait[] | undefined; depth: 1 | 2 }) {
  return waits?.map(wait => <li key={wait.id} className="tl-grid tl-row" data-look="task">
    <div className="min-w-0 truncate text-compact" style={{ paddingLeft: `calc(${String(depth)} * var(--tl-indent, 1.25rem) + 1.75rem)` }}>
      <span className="font-semibold text-amber">{machineWaitWord(wait.state)}</span>
      <span className="text-dim"> · {wait.sliceRef} · <bdi>{wait.machine}</bdi></span>
    </div>
    <WaitLane from={wait.at} />
  </li>);
}
