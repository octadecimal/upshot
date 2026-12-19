import { memo, type ReactNode, useId } from "react";

import type { Task } from "../../shared/project.ts";
import {
  activeSlices, flatSlices, isLongWait, isRunning, modelName, type Others, previewLanes, providerOf, type Shown, type ShownPlan, showsTasks, type SliceNode, type SliceStage,
} from "../../shared/timeline/index.ts";
import { ProviderMark, StageMark } from "../ui/index.ts";
import { BlipLane, PlanLine, PlanPreview, SliceLane, TaskLane } from "./bars.tsx";
import { type ColorMode, PHASE_COLORS, UNKNOWN_COLOR } from "./colors.ts";
import { useMoving } from "./moving.tsx";
import { nameIn, type Selection } from "./selection.ts";
import type { ViewChoice } from "./view.ts";
import { duration, phasesInWords, quietWords, stageWord, statusDetail, taskStatus, type Zone } from "./words.ts";

/** Which rows the person opened or closed, or a selection opened, by the same names as a selection. The others are as they come. */
export type Opened = Readonly<Partial<Record<string, boolean>>>;

interface RowsProps extends Pick<ViewChoice, "color" | "zone" | "layout"> {
  shown: Shown;
  opened: Opened;
  selected: Selection | null;
  planColors: ReadonlyMap<string, string>;
}

/** The rows know nothing of the clock. Only their words that change with it follow it, each for itself. */
export const Rows = memo(function Rows({ shown, opened, selected, color, zone, layout, planColors }: RowsProps) {
  const { others, plans } = shown;
  const colorOf = (plan: string) => planColors.get(plan) ?? UNKNOWN_COLOR;
  const group = others === null ? null : <OthersGroup key="others" isOpen={opened["sessions"] ?? others.running > 0} mode={color} others={others} selected={selected} zone={zone} />;
  const isFirst = others !== null && others.running > 0;
  const sliceRows = (nodes: readonly SliceNode[], isFlat: boolean) => nodes.map((node) => (
    <SliceRow
      key={node.slice.ref}
      isFlat={isFlat}
      isOpen={opened[`slice:${node.slice.ref}`] ?? isOpenAtFirst(node)}
      isSelected={nameIn(selected, "slice") === node.slice.ref}
      mode={color}
      node={node}
      planColor={colorOf(node.slice.plan)}
      selectedTask={node.tasks.find(({ id }) => id === nameIn(selected, "task"))?.id ?? null}
      zone={zone}
    />
  ));
  return (
    <ul aria-label={layout === "flat" ? "Slices" : "Plans"} className="relative">
      {isFirst ? group : null}
      {layout === "flat" ? sliceRows(flatSlices(shown), true) : plans.map((plan) => (
        <PlanGroup
          key={plan.node.name}
          isOpen={opened[`plan:${plan.node.name}`] ?? true}
          isSelected={nameIn(selected, "plan") === plan.node.name}
          mode={color}
          plan={plan}
          planColor={colorOf(plan.node.name)}
        >
          {sliceRows(plan.slices, false)}
        </PlanGroup>
      ))}
      {isFirst ? null : group}
    </ul>
  );
});

/** A slice starts open when its tasks say more than the slice does. */
function isOpenAtFirst({ slice, tasks, isRunning: runs }: SliceNode): boolean {
  return runs && showsTasks(slice, tasks);
}

/** The names of every row that can be opened, for the two buttons that open or close them all. */
export function openable({ plans, others }: Shown): string[] {
  return [
    ...plans.flatMap(({ node, slices }) => [`plan:${node.name}`, ...slices.filter(({ tasks }) => tasks.length > 0).map(({ slice }) => `slice:${slice.ref}`)]),
    ...others === null ? [] : ["sessions"],
  ];
}

/** The name of the row that a task is in, or `null` when no row that can be opened has it. */
export function rowWith(task: string, { plans, others }: Shown): string | null {
  const isIt = ({ id }: Task) => id === task;
  if (others?.tasks.some(isIt) === true) return "sessions";
  const node = plans.flatMap(({ slices }) => slices).find(({ tasks }) => tasks.some(isIt));
  return node === undefined ? null : `slice:${node.slice.ref}`;
}

/**
 * A row of the chart. Its name is the button that selects it, and that button covers the whole row, so the
 * chevron beside it is not inside another control.
 */
function Row({ item, isSelected, title, below, mark = null, depth, look, toggle = null, lane, status, children = null }: {
  item: Selection;
  isSelected: boolean;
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
    <div className="tl-grid tl-row" data-look={look} data-selected={isSelected}>
      <div className="flex min-w-0 items-center gap-2" style={{ paddingLeft: `${String(depth * 1.25)}rem` }}>
        {toggle === null ? <span className="w-5 flex-none" /> : (
          <button aria-controls={toggle.isOpen ? toggle.controls : undefined} aria-expanded={toggle.isOpen} aria-label={toggle.name} className="tl-chevron" data-toggle={item} type="button">
            <svg aria-hidden="true" viewBox="0 0 10 10"><path d="M3.5 1.5 7 5 3.5 8.5" /></svg>
          </button>
        )}
        {mark}
        <div className={isTask ? "flex min-w-0 items-baseline gap-1.5" : "min-w-0 flex-1"}>
          <button aria-describedby={`${id}-status`} aria-pressed={isSelected} className="tl-select" data-select={item} title={title} type="button">{title}</button>
          <div className="truncate text-2xs text-dim">{below}</div>
        </div>
      </div>
      {lane}
      <div className="flex min-w-0 flex-col items-end gap-0.5 pr-0.5 text-right" id={`${id}-status`}>{status}</div>
      {children}
    </div>
  );
}

function PlanGroup({ plan: { node, slices }, isOpen, isSelected, mode, planColor, children }: {
  plan: ShownPlan;
  isOpen: boolean;
  isSelected: boolean;
  mode: ColorMode;
  planColor: string;
  children: ReactNode;
}) {
  const id = useId();
  const { plan, name, isComplete, completedAt, merged } = node;
  const total = node.slices.length;
  return (
    <li className="tl-group">
      <Row
        below={<>{activeSlices(node)} active · {total} {total === 1 ? "slice" : "slices"}{isOpen ? null : <LeftOut slices={slices} />}</>}
        depth={0}
        isSelected={isSelected}
        item={`plan:${name}`}
        lane={isOpen ? <PlanLine completedAt={completedAt} slices={slices} /> : <PlanPreview completedAt={completedAt} mode={mode} planColor={planColor} slices={slices} />}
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

const STAGE_COLORS: Readonly<Record<SliceStage, string>> = { ...PHASE_COLORS, "not-started": UNKNOWN_COLOR, closed: UNKNOWN_COLOR };

/** A small square for each slice in the plan's order. It fills as the slice advances, so its color is not alone. */
function Pips({ slices }: { slices: readonly SliceNode[] }) {
  return (
    <span aria-hidden="true" className="flex flex-wrap justify-end gap-[2.5px]">
      {slices.map((node) => <i key={node.slice.ref} className="tl-pip" data-stage={node.stage} style={{ "--c": STAGE_COLORS[node.stage] }} title={`${node.slice.id}: ${stageWord(node)}`} />)}
    </span>
  );
}

/** A circle that fills as the slice advances. The word at the end of the row says the same. */
function Ring({ stage }: { stage: SliceStage }) {
  const isShared = stage !== "failed" && stage !== "closed" && stage !== "in-progress";
  return (
    <span aria-hidden="true" className="inline-flex flex-none" data-ring={stage}>
      {isShared ? <StageMark stage={stage} /> : <i className="size-3.25 rounded-full border-[1.5px]" style={{ borderColor: STAGE_COLORS[stage] }} />}
    </span>
  );
}

const SliceRow = memo(function SliceRow({ node, isFlat, isOpen, isSelected, selectedTask, mode, planColor, zone }: {
  node: SliceNode;
  isFlat: boolean;
  isOpen: boolean;
  isSelected: boolean;
  selectedTask: string | null;
  mode: ColorMode;
  planColor: string;
  zone: Zone;
}) {
  const id = useId();
  const { slice, stage, tasks } = node;
  const depth = isFlat ? 0 : 1;
  const isShown = isOpen && tasks.length > 0;
  return (
    <li>
      <Row
        below={(
          <>
            <span className="font-mono text-sub">{isFlat ? slice.ref : `#${slice.id}`}</span>
            {tasks.length === 0 ? null : ` · ${String(tasks.length)} ${tasks.length === 1 ? "task" : "tasks"}`}
            <Alarm node={node} />
          </>
        )}
        depth={depth}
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
        toggle={tasks.length === 0 ? null : { name: `Tasks of ${slice.title}`, isOpen, controls: id }}
      >
        <span className="sr-only">{phasesInWords(node, zone)}</span>
      </Row>
      {isShown ? (
        <ul aria-label={`Tasks of ${slice.title}`} id={id}>
          {tasks.map((task) => <TaskRow key={task.id} depth={isFlat ? 1 : 2} isSelected={task.id === selectedTask} mode={mode} planColor={planColor} sliceTitle={slice.title} task={task} />)}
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

const TaskRow = memo(function TaskRow({ task, sliceTitle, depth, isSelected, mode, planColor }: {
  task: Task;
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
            {[model, isNamed ? task.role : null].filter((part) => part !== null).join(" · ")}
            <TaskAlarm task={task} />
          </>
        )}
        depth={depth}
        isSelected={isSelected}
        item={`task:${task.id}`}
        lane={<TaskLane mode={mode} planColor={planColor} task={task} />}
        look="task"
        mark={<ProviderMark provider={providerOf(task)} />}
        status={<TaskDetail task={task} />}
        title={isNamed ? task.title : task.role}
      />
    </li>
  );
});

function TaskDetail({ task }: { task: Task }) {
  return <span className="font-mono text-2xs text-dim">{useMoving(({ at }) => taskStatus(task, at))}</span>;
}

function TaskAlarm({ task }: { task: Task }) {
  const words = useMoving(({ at }) => quietWords([task], at));
  return words === null ? null : <span className="font-semibold text-amber"> · {words}</span>;
}

/** Sessions and tasks outside the plans. Idle ones stand below the plans. */
function OthersGroup({ others, isOpen, selected, mode }: { others: Others; isOpen: boolean; selected: Selection | null; mode: ColorMode; zone: Zone }) {
  const id = useId();
  const { tasks, sessions, unlinked, running } = others;
  return (
    <li className="tl-group">
      <Row
        below={<>{sessions} {sessions === 1 ? "session" : "sessions"}{unlinked === 0 ? null : ` · ${String(unlinked)} unlinked`}</>}
        depth={0}
        isSelected={selected === "sessions"}
        item="sessions"
        lane={<BlipLane mode={mode} tasks={tasks} />}
        look="plan"
        status={running > 0
          ? <span className="text-2xs font-semibold text-mint">Active · {running}</span>
          : <><span className="text-2xs font-semibold text-dim">Idle</span><LastUse at={others.lastAt} /></>}
        title="Ad-hoc sessions"
        toggle={{ name: "Ad-hoc sessions and tasks", isOpen, controls: id }}
      />
      {isOpen ? <ul aria-label="Ad-hoc sessions and tasks" id={id}><TaskRows depth={1} mode={mode} selected={selected} tasks={tasks} /></ul> : null}
    </li>
  );
}

function LastUse({ at: last }: { at: number | null }) {
  const words = useMoving(({ at }) => last === null ? null : `last ${duration(at - last)} ago`);
  return words === null ? null : <span className="font-mono text-2xs text-dim">{words}</span>;
}

function TaskRows({ tasks, depth, mode, selected }: { tasks: readonly Task[]; depth: 0 | 1; mode: ColorMode; selected: Selection | null }) {
  return tasks.map((task) => <TaskRow key={task.id} depth={depth} isSelected={nameIn(selected, "task") === task.id} mode={mode} planColor={UNKNOWN_COLOR} sliceTitle={null} task={task} />);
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

