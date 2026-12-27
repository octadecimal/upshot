import { type MouseEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";

import type { InboxSection } from "../../shared/inbox.ts";
import { UNPLACED } from "../../shared/project-entry.ts";
import { DAY, earliestIn, flatSlices, panned, runningNow, type Shown, type Starts, timelineOf, type TimelineProject, viewOf, windowOf, workIn } from "../../shared/timeline/index.ts";
import { HISTORY_AGE } from "../../shared/timeline-history.ts";
import { useIsPhone } from "../frame/index.ts";
import { Button, providerName } from "../ui/index.ts";
import { Axis, Crosshair, GridLayer, Navigator } from "./axis.tsx";
import { planColors } from "./colors.ts";
import { Inspector } from "./inspector.tsx";
import { legendOf } from "./legend.ts";
import { MovingWindow, useMomentNow, useMoving } from "./moving.tsx";
import { openable, type Opened, Rows, rowWith, TasksOnly } from "./rows.tsx";
import { isSelection, nameIn, type Selection, useSelection } from "./selection.ts";
import { keptBy, type Subject, subjectOf } from "./subject.ts";
import { OpenAll, Toolbar, type ToolbarProps } from "./toolbar.tsx";
import { useInspectorShown, useView } from "./view.ts";
import { useDragToZoom } from "./zoom.ts";
import "./timeline.css";

interface ChartProps {
  project: TimelineProject;
  inbox: InboxSection | null;
  /** The name of the only plan to show. */
  plan: string | null;
  confirmedThrough?: number | undefined;
  showProjectLabels?: boolean | undefined;
  live?: { selected: Selection | null; privatePick: boolean; dismissPrivate: () => void;
    hasSummaryReference: (item: Selection) => boolean; select: (item: Selection | null, privateItem: boolean) => void;
    label: string; header: ReactNode; now: number; longer: boolean; hasHistory: boolean };
}

/** The Timeline of one project. It draws itself again when the data or a choice changes, and not when time passes. */
export function Chart({ project: fullProject, inbox, plan, live, confirmedThrough, showProjectLabels = false }: ChartProps) {
  const isLive = live !== undefined;
  const narrow = useIsPhone();
  const [chosen, setView] = useView(fullProject.id, isLive);
  const [item, choose] = useSelection();
  const requested = live ? live.selected : item;
  const [opened, setOpened] = useState<Opened>({});
  const [hasInspector, showInspector] = useInspectorShown();
  const panel = useRef<HTMLElement>(null);

  const hasPlans = fullProject.plans.length > 0;
  const rangeChoice = live && !live.longer && chosen.range === "72h" ? { ...chosen, range: "6h" as const, custom: null } : chosen;
  const view = hasPlans ? rangeChoice : { ...rangeChoice, layout: "plans" as const, color: chosen.color === "plan" ? "status" as const : chosen.color };
  const { range, custom, layout, color, zone, showsMerged } = view;
  const mostTicks = isLive ? narrow ? 3 : range === "72h" || (custom && custom.to - custom.from > DAY) ? 4 : undefined : undefined;
  const choice = useMemo(() => ({ range, custom }), [range, custom]);
  const now = live?.now;
  const project = useMemo(() => {
    if (now === undefined || !fullProject.tasks.some(task => task.recorded)) return fullProject;
    const window = windowOf(choice, now, { tasks: [], others: [] });
    const tasks = fullProject.tasks.flatMap(task => {
      const { recorded } = task;
      if (!recorded) return [task];
      const inside = recorded.points.some(at => at >= window.from && at <= Math.min(now, window.to))
        || [...recorded.work, ...recorded.waits].some(({ from, to }) => to >= window.from && from <= Math.min(now, window.to));
      if (inside) return [task];
      if (!task.active) return [];
      return [{ ...task, recorded: undefined }];
    });
    return { ...fullProject, tasks };
  }, [fullProject, now, choice]);
  const timeline = useMemo(() => timelineOf(project, inbox, isLive), [project, inbox, isLive]);
  const subject = isLive ? subjectOf(requested, timeline, []) : null;
  const subjectPlan = subject?.kind === "plan" ? subject.plan.name : subject?.kind === "task" ? subject.plan?.name : subject?.kind === "slice" ? subject.plan.name : undefined;
  const invalid = live?.privatePick === true && (subject?.kind === "gone"
    || (plan !== null && subjectPlan !== undefined && subjectPlan !== plan)
    || !hasRecordedSubject(subject, fullProject));
  const privateSubject = (selection: Selection, picked: Subject | null) =>
    ((picked?.kind === "plan" || picked?.kind === "slice") && live?.hasSummaryReference(selection) === false)
    || (picked?.kind === "task" && !picked.task.active);
  const addressNamesPrivateSubject = live && !live.privatePick && requested !== null && privateSubject(requested, subject);
  const selected = invalid || addressNamesPrivateSubject ? null : requested;
  const dismissPrivate = live?.dismissPrivate;
  useEffect(() => {
    if (invalid) dismissPrivate?.();
  }, [invalid, dismissPrivate]);
  const select = (selection: Selection | null) => {
    if (!live) choose(selection);
    else live.select(selection, selection !== null && privateSubject(selection, subjectOf(selection, timeline, [])));
  };
  const keep = useMemo(() => keptBy(selected, project), [selected, project]);
  const shown = useMemo(() => viewOf(timeline, { plan, showsMerged, keep }, isLive), [timeline, plan, showsMerged, keep, isLive]);
  const starts = useMemo(() => earliestIn(project, shown, { plan }), [project, shown, plan]);
  const work = useMemo(() => workIn(isLive && plan !== null ? { ...shown, others: null } : shown), [shown, plan, isLive]);
  const projectLabels = useMemo(() => showProjectLabels && fullProject.projects?.length
    ? new Map(fullProject.plans.map(({ name, project }) => [name, project ?? UNPLACED]))
    : null, [fullProject, showProjectLabels]);
  const colors = useMemo(() => planColors(project.plans.map(({ name }) => name)), [project]);
  const legend = useMemo(() => legendOf(shown, color, colors, providerName), [shown, color, colors]);

  // A task that becomes the selection opens its row once. After that the row is the person's to close.
  const [seen, setSeen] = useState<string | null>(null);
  const task = nameIn(selected, "task");
  const row = useMemo(() => task === null ? null : rowWith(task, shown), [task, shown]);
  const found = row === null ? null : task;
  if (found !== seen) {
    setSeen(found);
    if (row !== null) setOpened((all) => ({ ...all, [row]: true }));
  }

  // One listener for every row, so that a row gets nothing new when another is pressed.
  const press = ({ target }: MouseEvent) => {
    if (!(target instanceof Element)) return;
    // A bar or a square lies over its row's button, and a press there means the row too.
    const button = target.closest("[data-select], [data-toggle]") ?? target.closest(".tl-row")?.querySelector("[data-select]") ?? null;
    const item = button?.getAttribute("data-select") ?? null;
    const row = button?.getAttribute("data-toggle") ?? null;
    if (row !== null) setOpened((all) => ({ ...all, [row]: button?.getAttribute("aria-expanded") !== "true" }));
    if (item !== null && isSelection(item)) select(item === selected ? null : item);
  };
  // Not back in the history, which would also undo the scrolling since.
  const close = () => {
    panel.current?.querySelector<HTMLElement>("[data-selected=true] [data-select], [data-pin][aria-pressed=true]")?.focus({ preventScroll: true });
    select(null);
  };
  const isEmpty = layout === "flat" ? flatSlices(shown).length === 0 : shown.plans.length === 0;
  return (
    <MovingWindow choice={choice} className={[hasInspector ? "tl-beside" : "", isLive ? "tl-receiver" : ""].join(" ")} starts={starts} confirmedThrough={confirmedThrough}>
      <section ref={panel} aria-label="Timeline" className="min-w-0 rounded-xl border border-edge bg-surface" onClick={press}>
        <DragToZoom isZoomed={custom !== null} panel={panel} onZoom={(window) => { setView({ custom: window }); }} />
        <div className="tl-head">
          {live?.header}
          <div className="tl-toolbar">
            <TimeToolbar hasInspector={hasInspector} legend={legend} merged={hasPlans ? shown.mergedSlices : null} starts={starts} view={view}
              sharedRanges={live ? live.longer ? "with-72h" : "recent" : undefined} onChange={setView} onInspector={showInspector} />
          </div>
          <Navigator work={work} {...runningNow(project, plan, isLive)} live={isLive} zone={zone} />
          <Axis milestones={project.milestones} plan={plan} selected={selected} zone={zone} mostTicks={mostTicks} narrow={narrow} shared={isLive}>
            {hasPlans
              ? <OpenAll onOpen={(isOpen) => { setOpened(Object.fromEntries(openable(shown).map((name) => [name, isOpen]))); }}>Work</OpenAll>
              : <span className="label">Tasks</span>}
          </Axis>
        </div>
        <div className="relative pb-1.5 select-none" data-rows="" data-track="">
          <GridLayer zone={zone} mostTicks={mostTicks}><span className="tl-drag" /><Crosshair panel={panel} zone={zone} /></GridLayer>
          {!isLive && hasPlans && isEmpty ? <NothingShown mergedSlices={shown.mergedSlices} showsMerged={showsMerged} onShowMerged={() => { setView({ showsMerged: true }); }} /> : null}
          {isLive && shown.others === null && shown.plans.length === 0
            ? <p className="relative px-3 py-3 text-sub">{project.activeCount.coverage === "complete" ? "No current work or waits." : "No verified work or waits in this view."}</p>
            : null}
          {live?.hasHistory && !project.tasks.some(task => task.recorded)
            ? <p role="status" className="relative px-3 py-2 text-compact text-sub">No recorded activity in this time window.</p> : null}
          {hasPlans || isLive
            ? <Rows live={isLive} color={color} layout={layout} opened={opened} planColors={colors} projectLabels={projectLabels} selected={selected} shown={shown} zone={zone} />
            : <TasksOnly mode={color} selected={selected} tasks={shown.others?.tasks ?? []} />}
        </div>
      </section>
      {hasInspector ? <Inspector liveLabel={live?.label} hasSummaryReference={live?.hasSummaryReference} inbox={inbox} plan={plan}
        project={project} selected={selected} showsMerged={showsMerged} timeline={timeline} zone={zone} onClose={close} onSelect={select} /> : null}
    </MovingWindow>
  );
}

function hasRecordedSubject(subject: Subject | null, project: TimelineProject): boolean {
  switch (subject?.kind) {
    case "task": return subject.task.recorded !== undefined;
    case "slice": return project.tasks.some(task => task.recorded && task.sliceRef === subject.node.slice.ref);
    case "plan": {
      const slices = new Set(subject.plan.slices.map(node => node.slice.ref));
      return project.tasks.some(task => task.recorded && (task.sliceRef === null ? task.planKey === subject.plan.name : slices.has(task.sliceRef)));
    }
    case "gone":
    case "milestone":
    case "sessions":
    case undefined: return false;
  }
}

/** Inside the window, so that the pointer's place can be read as a time. */
function DragToZoom({ panel, isZoomed, onZoom }: { panel: RefObject<HTMLElement | null>; isZoomed: boolean; onZoom: Parameters<typeof useDragToZoom>[2] }): ReactNode {
  useDragToZoom(panel, isZoomed, onZoom);
  return null;
}

function TimeToolbar({ starts, ...rest }: Omit<ToolbarProps, "onPan" | "notice"> & { starts: Starts }) {
  const momentNow = useMomentNow();
  const notice = useMoving(({ window }) => window.notice);
  const { view, onChange } = rest;
  return <Toolbar {...rest} notice={notice} onPan={(direction) => {
    const { now } = momentNow();
    const custom = panned(view, now, starts, direction);
    if (rest.sharedRanges && custom && custom.from < now - HISTORY_AGE) {
      const width = custom.to - custom.from;
      custom.from = now - HISTORY_AGE;
      custom.to = custom.from + width;
    }
    onChange({ custom });
  }} />;
}

/** In place of the rows, when the view leaves out every slice. */
function NothingShown({ mergedSlices, showsMerged, onShowMerged }: { showsMerged: boolean; onShowMerged: () => void } & Pick<Shown, "mergedSlices">) {
  const isHidden = !showsMerged && mergedSlices > 0;
  return (
    <div className="relative flex flex-col items-center gap-2 px-4 py-8 text-center text-sub select-text">
      <p>{isHidden ? `Nothing is open here. ${String(mergedSlices)} merged ${mergedSlices === 1 ? "slice is" : "slices are"} hidden.` : "No slice was started yet."}</p>
      {isHidden ? <Button onClick={onShowMerged}>Show what merged</Button> : null}
    </div>
  );
}
