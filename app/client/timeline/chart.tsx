import { type MouseEvent, type ReactNode, type RefObject, useMemo, useRef, useState } from "react";

import type { InboxSection } from "../../shared/inbox.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { earliestIn, flatSlices, panned, runningNow, type Shown, type Starts, timelineOf, viewOf, workIn } from "../../shared/timeline/index.ts";
import { Button, providerName } from "../ui/index.ts";
import { Axis, GridLayer, Navigator } from "./axis.tsx";
import { planColors } from "./colors.ts";
import { legendOf } from "./legend.ts";
import { MovingWindow, useMomentNow, useMoving } from "./moving.tsx";
import { openable, type Opened, Rows, rowWith, TasksOnly } from "./rows.tsx";
import { isSelection, nameIn, type Selection, useSelection } from "./selection.ts";
import { OpenAll, Toolbar, type ToolbarProps } from "./toolbar.tsx";
import { useView } from "./view.ts";
import { useDragToZoom } from "./zoom.ts";
import "./timeline.css";

interface ChartProps {
  project: AvailableProject;
  inbox: InboxSection | null;
  /** The name of the only plan to show. */
  plan: string | null;
}

/** The Timeline of one project. It draws itself again when the data or a choice changes, and not when time passes. */
export function Chart({ project, inbox, plan }: ChartProps) {
  const [chosen, setView] = useView(project.id);
  const [selected, select] = useSelection();
  const [opened, setOpened] = useState<Opened>({});
  const panel = useRef<HTMLElement>(null);

  const hasPlans = project.plans.length > 0;
  const view = hasPlans ? chosen : { ...chosen, layout: "plans" as const, color: chosen.color === "plan" ? "status" as const : chosen.color };
  const { range, custom, layout, color, zone, showsMerged } = view;
  const timeline = useMemo(() => timelineOf(project, inbox), [project, inbox]);
  const keep = useMemo(() => keptBy(selected, project), [selected, project]);
  const shown = useMemo(() => viewOf(timeline, { plan, showsMerged, keep }), [timeline, plan, showsMerged, keep]);
  const starts = useMemo(() => earliestIn(project, shown, { plan }), [project, shown, plan]);
  const choice = useMemo(() => ({ range, custom }), [range, custom]);
  const work = useMemo(() => workIn(shown), [shown]);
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
  const isEmpty = layout === "flat" ? flatSlices(shown).length === 0 : shown.plans.length === 0;
  return (
    <MovingWindow choice={choice} starts={starts}>
      <section ref={panel} aria-label="Timeline" className="rounded-xl border border-edge bg-surface" onClick={press}>
        <DragToZoom isZoomed={custom !== null} panel={panel} onZoom={(window) => { setView({ custom: window }); }} />
        <div className="tl-head">
          <TimeToolbar legend={legend} merged={hasPlans ? shown.mergedSlices : null} starts={starts} view={view} onChange={setView} />
          <Navigator work={work} {...runningNow(project, plan)} />
          <Axis milestones={project.milestones} plan={plan} selected={selected} zone={zone}>
            {hasPlans
              ? <OpenAll onOpen={(isOpen) => { setOpened(Object.fromEntries(openable(shown).map((name) => [name, isOpen]))); }}>Work</OpenAll>
              : <span className="label">Tasks</span>}
          </Axis>
        </div>
        <div className="relative pb-1.5 select-none" data-rows="" data-track="">
          <GridLayer panel={panel} zone={zone} />
          {hasPlans && isEmpty ? <NothingShown mergedSlices={shown.mergedSlices} showsMerged={showsMerged} onShowMerged={() => { setView({ showsMerged: true }); }} /> : null}
          {hasPlans
            ? <Rows color={color} layout={layout} opened={opened} planColors={colors} selected={selected} shown={shown} zone={zone} />
            : <TasksOnly mode={color} selected={selected} tasks={shown.others?.tasks ?? []} />}
        </div>
      </section>
    </MovingWindow>
  );
}

/** What stays in view although it merged: the plan and the slice that the selection belongs to. */
function keptBy(selected: Selection | null, { slices, tasks }: AvailableProject): { plan: string | null; slice: string | null } | null {
  const plan = nameIn(selected, "plan");
  if (plan !== null) return { plan, slice: null };
  const ref = nameIn(selected, "slice") ?? tasks.find(({ id }) => id === nameIn(selected, "task"))?.sliceRef ?? null;
  return ref === null ? null : { plan: slices.find((slice) => slice.ref === ref)?.plan ?? null, slice: ref };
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
  return <Toolbar {...rest} notice={notice} onPan={(direction) => { onChange({ custom: panned(view, momentNow().now, starts, direction) }); }} />;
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
