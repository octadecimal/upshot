import { memo, type MouseEvent, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import type { AvailableProject } from "../../shared/project.ts";
import { activeSlices, isAtWork, isInside, type Others, runningNow, type Shown, type ShownPlan, type SliceNode, spanOf, type Starts, type Timeline, timelineOf, viewOf, workIn } from "../../shared/timeline/index.ts";
import { useDataTime, useInbox, useIsConnected, useOverview, useProject, useProjects } from "../data/index.ts";
import { linkTo, Screen, useParameters } from "../frame/index.ts";
import { RunningTabs } from "../running/index.tsx";
import { buttonClass, Choice, EmptyState, Loading, Sheet } from "../ui/index.ts";
import { AxisTimes, Crosshair, GridLayer, Spark, usePeak } from "./axis.tsx";
import { BlipLane, SliceLane } from "./bars.tsx";
import { Callouts, Phases, StateLine, TaskList, taskName } from "./card.tsx";
import { UNKNOWN_COLOR } from "./colors.ts";
import { legendOf } from "./legend.ts";
import { Pips, Ring, STAGE_COLORS } from "./marks.tsx";
import { MovingWindow, useMoving } from "./moving.tsx";
import { StaleLine, Unreadable } from "./notes.tsx";
import { isSelection, nameIn, type Selection, useLeaveSelection, useSelection } from "./selection.ts";
import { keptBy, subjectOf } from "./subject.ts";
import { Legend, MergedToggle } from "./toolbar.tsx";
import { type PhoneChoice, usePhoneView, useZone } from "./view.ts";
import { clock, phasesInWords, quietWords, stageWord } from "./words.ts";
import "./timeline.css";

const RANGES = [{ value: "30m", label: "30m" }, { value: "2h", label: "2h" }, { value: "6h", label: "6h" }, { value: "24h", label: "24h" }] as const satisfies readonly { value: PhoneChoice["range"]; label: string }[];
/** Only the range `all`, which a phone does not offer, begins at one of these. */
const NO_STARTS: Starts = { tasks: [], others: [] };
/** The most times that have room on the axis. */
const MOST_TICKS = 6;

/** What the phone shows of one project. */
interface Part {
  project: AvailableProject;
  timeline: Timeline;
  shown: Shown;
}

/** The Timeline of every project in one window, or of the project and the plan that the address names. */
export function PhoneTimeline() {
  const { project: only, plan, of } = useParameters();
  const listed = (useOverview()?.data.projects ?? []).filter(({ id }) => only === null || id === only);
  const projects = useProjects();
  const inbox = useInbox()?.data ?? null;
  const [{ range, showsMerged }, setView] = usePhoneView();
  const [selected, select] = useSelection();
  const zone = useZone();
  const panel = useRef<HTMLDivElement>(null);
  const owner = of ?? only;

  const parts = projects.flatMap((project): Part[] => {
    if (project.state === "unavailable" || !listed.some(({ id }) => id === project.id)) return [];
    const keep = project.id === owner ? keptBy(selected, project) : null;
    const timeline = timelineOf(project, inbox);
    return [{ project, timeline, shown: viewOf(timeline, { plan, showsMerged, keep }) }];
  });
  const all: Shown = { plans: parts.flatMap(({ shown }) => shown.plans), mergedSlices: 0, others: null };
  const work = parts.flatMap(({ shown }) => workIn(shown));
  const choice = useMemo(() => ({ range, custom: null }), [range]);

  // One listener for every row. A bar lies over its row's button, and a press there means the row too.
  const press = ({ target }: MouseEvent) => {
    const row = target instanceof Element ? target.closest("[data-project]") : null;
    const item = row?.querySelector("[data-select]")?.getAttribute("data-select") ?? null;
    if (item !== null && isSelection(item)) select(item, only === null ? row?.getAttribute("data-project") : null);
  };
  return (
    <MovingWindow ref={panel} choice={choice} className="tl-phone flex flex-1 flex-col" starts={NO_STARTS}>
      <Screen
        title="Running"
        top={(
          <>
            <div className="flex flex-col gap-2 [@media(max-height:520px)]:flex-row">
              <div className="flex-1"><RunningTabs current="/timeline" /></div>
              <div className="flex flex-1 gap-2">
                <div className="flex-1"><Choice label="Range of time" options={RANGES} value={range} onChange={(value) => { setView({ range: value }); }} /></div>
                <MergedToggle isPressed={showsMerged} onPress={() => { setView({ showsMerged: !showsMerged }); }}><MergedInside nodes={mergedIn(parts, plan)} /></MergedToggle>
              </div>
            </div>
            <div className="tl-axis mt-2"><AxisTimes mostTicks={MOST_TICKS} roomForNow={0.17} zone={zone} /></div>
          </>
        )}
      >
        {listed.map(({ id }) => <ProjectNote key={id} id={id} />)}
        <Count only={only} parts={parts} plan={plan} range={range} work={work} />
        <div className="relative -mx-4 select-none" data-rows="" onClick={press}>
          <GridLayer mostTicks={MOST_TICKS} zone={zone} />
          {parts.map(({ project, shown }) => shown.plans.map((one) => (
            <PlanGroup key={`${project.id} ${one.node.name}`} plan={one} project={project} selected={project.id === owner ? keptBy(selected, project)?.slice ?? null : null} />
          )))}
          {parts.map(({ project, shown }) => shown.others === null ? null : <OthersRow key={project.id} others={shown.others} projectName={project.name} />)}
          <div aria-hidden="true" className="tl-grid tl-layer"><div className="tl-layer-column"><Crosshair panel={panel} zone={zone} /></div></div>
        </div>
        {parts.length === 0 ? null : (
          <Below all={all} showsMerged={showsMerged}>
            {only === null && plan === null ? null : <Link className={`mt-3 w-full ${buttonClass()}`} to={linkTo("/timeline")}>Show every project</Link>}
          </Below>
        )}
      </Screen>
      {owner === null ? null : <SelectionSheet projectId={owner} selected={selected} />}
    </MovingWindow>
  );
}

/** The merged slices of every plan that is shown, also while they are hidden. */
function mergedIn(parts: readonly Part[], plan: string | null): SliceNode[] {
  return parts.flatMap(({ timeline }) => timeline.plans)
    .filter(({ name }) => plan === null || name === plan)
    .flatMap(({ slices }) => slices.filter(({ stage }) => stage === "merged"));
}

/** How many of them the window shows. */
function MergedInside({ nodes }: { nodes: readonly SliceNode[] }) {
  return useMoving(({ window }) => nodes.filter((node) => isAtWork(node, window)).length);
}

/** Says when a project is missing or old. The others are shown meanwhile. */
function ProjectNote({ id }: { id: string }) {
  const section = useProject(id);
  if (section === null) return <Loading>Loading the Timeline</Loading>;
  if (section.data.state === "unavailable") return <div className="mb-2"><Unreadable project={section.data} /></div>;
  return section.stale === null ? null : <StaleLine name={section.data.name} stale={section.stale} />;
}

/** How many tasks run now and how many ran at once. */
function Count({ parts, only, plan, range, work }: { parts: readonly Part[]; only: string | null; plan: string | null; range: PhoneChoice["range"]; work: Parameters<typeof Spark>[0]["work"] }) {
  const zone = useZone();
  const overview = useOverview();
  const isConnected = useIsConnected();
  const at = useDataTime();
  const peak = usePeak(work);
  const counts = parts.map(({ project }) => runningNow(project, plan));
  const { verified: count, coverage } = only === null && plan === null && overview !== null
    ? overview.data.activeCount
    : { verified: counts.reduce((sum, one) => sum + one.count, 0), coverage: counts.length > 0 && counts.every(({ isComplete }) => isComplete) ? "complete" : "incomplete" };
  const isComplete = coverage === "complete";
  return (
    <section aria-label="Work side by side" className="pt-1 pb-2.5">
      <p className="flex flex-wrap items-baseline gap-x-2 pb-1 text-sm text-sub">
        <b className="font-mono text-2xl/none font-semibold text-ink">{count}{isComplete ? "" : "+"}</b>
        <span className="flex-1">{isConnected ? "running now" : `running at ${clock(at, zone)}`}</span>
        <span className="font-semibold text-sky">peak {peak} in {range}</span>
      </p>
      {isComplete ? null : <p className="pb-1 text-compact text-amber">There may be more, because not everything could be read.</p>}
      <Spark className="h-11 w-full" work={work} />
    </section>
  );
}

const PlanGroup = memo(function PlanGroup({ plan: { node, slices }, project, selected }: { plan: ShownPlan; project: AvailableProject; selected: string | null }) {
  const id = useId();
  const [isOpen, setOpen] = useState(true);
  // As text, so that a tick draws the rows again only when others belong in the window.
  const refs = useMoving(({ window }) => slices.filter((one) => isAtWork(one, window) || one.slice.ref === selected).map(({ slice }) => slice.ref).join(" "));
  if (refs === "") return null;
  const rows = refs.split(" ").flatMap((ref) => slices.find(({ slice }) => slice.ref === ref) ?? []);
  return (
    <section aria-label={node.plan.title}>
      <button aria-controls={isOpen ? id : undefined} aria-expanded={isOpen} className="tl-plan-head" type="button" onClick={() => { setOpen(!isOpen); }}>
        <svg aria-hidden="true" className={`size-3 flex-none fill-none stroke-dim stroke-2 ${isOpen ? "rotate-90" : ""}`} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 10 10"><path d="M3.5 1.5 7 5 3.5 8.5" /></svg>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-semibold">{node.plan.title}</span>
          <span className="block text-compact text-sub">{project.name} · {activeSlices(node)} active</span>
        </span>
        <span className="max-w-24 flex-none"><Pips slices={node.slices} /></span>
      </button>
      {isOpen ? <ul aria-label={`Slices of ${node.plan.title}`} id={id}>{rows.map((one) => <SliceRow key={one.slice.ref} isSelected={one.slice.ref === selected} node={one} projectId={project.id} />)}</ul> : null}
    </section>
  );
});

const SliceRow = memo(function SliceRow({ node, projectId, isSelected }: { node: SliceNode; projectId: string; isSelected: boolean }) {
  const zone = useZone();
  const id = useId();
  const { slice, stage } = node;
  return (
    <li className="tl-row" data-look="slice" data-project={projectId} data-selected={isSelected}>
      <div className="tl-words">
        <Ring stage={stage} />
        <span className="flex-none font-mono text-compact text-sub">#{slice.id}</span>
        <button aria-describedby={id} aria-haspopup="dialog" className="tl-select" data-select={`slice:${slice.ref}`} type="button">{slice.title}</button>
        <StateWord id={id} node={node} />
      </div>
      <SliceLane mode="status" node={node} planColor={UNKNOWN_COLOR} room="narrow" />
      <span className="sr-only">{phasesInWords(node, zone)}</span>
    </li>
  );
});

/** The state, or that everything which runs here fell silent. */
function StateWord({ node, id }: { node: SliceNode; id: string }) {
  const quiet = useMoving(({ at }) => quietWords(node.tasks, at));
  return <span className={`ml-auto flex-none text-compact font-semibold ${quiet === null ? "" : "text-amber"}`} id={id} style={quiet === null ? { color: STAGE_COLORS[node.stage] } : {}}>{quiet ?? stageWord(node)}</span>;
}

/** Work outside the plans has no sheet, but it counts as running, so it shows in one lane. */
const OthersRow = memo(function OthersRow({ others, projectName }: { others: Others; projectName: string }) {
  const { tasks, running } = others;
  const isShown = useMoving(({ window, at }) => tasks.some((task) => { const span = spanOf(task); return span !== null && isInside(span, window, at); }));
  if (!isShown) return null;
  return (
    <section aria-label={`Ad-hoc sessions in ${projectName}`} className="tl-row tl-others">
      <p className="tl-words"><span className="min-w-0 truncate font-semibold">Ad-hoc sessions</span><span className="text-compact text-sub">{projectName}</span><span className="ml-auto flex-none text-compact font-semibold text-sub">{running === 0 ? "Idle" : `Active · ${String(running)}`}</span></p>
      <BlipLane mode="status" tasks={tasks} />
    </section>
  );
});

/** What stands below the rows: what the marks mean, or why there are none. */
function Below({ all, showsMerged, children }: { all: Shown; showsMerged: boolean; children: React.ReactNode }) {
  const isEmpty = useMoving(({ window }) => !all.plans.some(({ slices }) => slices.some((node) => isAtWork(node, window))));
  return (
    <>
      {isEmpty
        ? <div className="mt-3"><EmptyState icon="clock" title="Nothing is being worked on">{showsMerged ? "No slice is open, and none merged in this time." : "No slice is open. Merged shows those that merged in this time."}</EmptyState></div>
        : (
          <div className="flex flex-col gap-2.5 pt-3 text-compact text-sub">
            <Legend entries={legendOf(all, "status", new Map(), String)} />
            <p>Tap a slice to see its phases and tasks. Slide a finger across the rows to read a time.</p>
          </div>
        )}
      {children}
    </>
  );
}

/** The selected slice, over the rows. The address holds it, so the browser's Back button closes it. */
function SelectionSheet({ projectId, selected }: { projectId: string; selected: Selection | null }) {
  const project = useProject(projectId)?.data;
  const inbox = useInbox()?.data ?? null;
  const zone = useZone();
  const leave = useLeaveSelection();
  const available = project?.state === "available" ? project : null;
  const timeline = useMemo(() => available === null ? null : timelineOf(available, inbox), [available, inbox]);
  if (nameIn(selected, "slice") === null && nameIn(selected, "task") === null) return null;
  const subject = timeline === null ? null : subjectOf(selected, timeline, []);
  if (subject === null) return <Sheet title="Slice" onClose={leave}><p className="text-sub">{project?.state === "unavailable" ? `${project.name} could not be read.` : "Its project is not here yet."}</p></Sheet>;

  // A task is part of its slice here. Only one without a slice stands for itself.
  const node = subject.kind === "slice" ? subject.node : subject.kind === "task" ? subject.slice : null;
  if (node !== null) {
    const { slice, tasks } = node;
    const plan = available?.plans.find(({ name }) => name === slice.plan)?.title;
    return (
      <Sheet
        footer={<Link className={`w-full ${buttonClass()}`} to={linkTo("/slice", { project: projectId, slice: slice.ref })}>Open slice</Link>}
        title={`#${slice.id} ${slice.title}`}
        onClose={leave}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-dim">{[project?.name, plan].filter((part) => part !== undefined).join(" · ")}</p>
          <div role="status"><StateLine node={node} /></div>
          <Callouts inbox={inbox} node={node} projectId={projectId} zone={zone} />
          <Phases node={node} zone={zone} />
          {tasks.length === 0 ? null : <TaskList slice={slice} tasks={tasks} zone={zone} />}
        </div>
      </Sheet>
    );
  }
  if (subject.kind === "task") return <Sheet title={taskName(subject.task, null)} onClose={leave}><TaskList slice={null} tasks={[subject.task]} zone={zone} /></Sheet>;
  return (
    <Sheet title={nameIn(selected, "slice") === null ? "This task is not on the dashboard" : "This slice is not in the project"} onClose={leave}>
      <p className="text-sub" role="status">{nameIn(selected, "slice") === null ? "Old tasks are cleared after a while, or the link is wrong." : "It was removed or renamed in its plan, or the link is wrong."}</p>
    </Sheet>
  );
}
