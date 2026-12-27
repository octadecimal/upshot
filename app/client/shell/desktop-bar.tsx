import { useId, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";

import { needsYou } from "../../shared/attention.ts";
import { narrowProject, unplacedThings } from "../../shared/project-entry.ts";
import { findVersion } from "../../shared/plan.ts";
import { withoutActionCopies } from "../../shared/receiver-workspace.ts";
import { excerptTitle, useActivityNow, useInbox, useIsConnected, useOverview, useProject, useProjects, useReceiverPlans, useReceiverWorkspace, useServer } from "../data/index.ts";
import { areaMark, areaName, ConnectionButton, entriesOf, linkTo, type Path, useFirstView, useParameters, usePath, useProjectArea } from "../frame/index.ts";
import { CapacityMeters, CapacityPanel } from "../quota/index.tsx";
import { RunningPanel, subagentWords, useRunningSubagents } from "../running/index.tsx";
import { RetrieverLink } from "../settings/index.tsx";
import { Icon, iconButtonClass, LiveDot, Popover, Tab, Tabs } from "../ui/index.ts";
import { PAGE } from "../page/index.ts";
import { useRunningCount } from "./counts.ts";
import { PLAN_TAB, usePlanChoices } from "./plan-tab.tsx";
import { ReceiverCapacity } from "./receiver-capacity.tsx";
import { questionBadge } from "./receiver-telemetry.ts";
import "./desktop-bar.css";

const BASE_VIEWS = [["/plan", "Plan"], ["/list", "List"], ["/board", "Board"], ["/graph", "Graph"], ["/timeline", "Timeline"]] as const satisfies readonly (readonly [Path, string])[];
const VIEWS: readonly (readonly [Path, string])[] = PAGE.isReceiver || PAGE.isPhoneListener
  ? BASE_VIEWS
  : [...BASE_VIEWS, ["/hub", "Hub"]];

/** The one bar of a wide page. A narrower one leaves out words, and then it wraps. The connection's panel has the whole version. */
export function DesktopBar() {
  const bar = useRef<HTMLElement>(null);
  const path = usePath();
  const server = useServer();
  // A tab shows the same plan, slice and filter in another way. What else a screen selects is its own, so another screen's tab drops it.
  const { project, area, plan, worktree, slice, show, status, item, of } = useParameters();
  const place = { project, area: PAGE.isReceiver ? null : area, plan, worktree: PAGE.isReceiver ? null : worktree, slice, show, status, of };
  const planChoices = usePlanChoices();
  const planPlace = planChoices?.length === 1 ? planChoices[0]?.place ?? place : place;
  const viewerLink = (to: Path) => linkTo(to, { project });
  const showPlanPicker = !PAGE.isReceiver || path === "/plans" || path === "/slice" || VIEWS.some(([view]) => view === path);
  useLayoutEffect(() => {
    const header = bar.current;
    if (!header) return;
    const root = document.documentElement;
    const measure = () => { root.style.setProperty("--dashboard-bar-height", `${String(header.getBoundingClientRect().height)}px`); };
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--dashboard-bar-height");
    };
  }, []);
  return (
    <header ref={bar} className="dashboard-bar relative flex min-h-11.5 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-edge bg-surface px-3 py-1 compact:gap-x-1">
      <button className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:rounded-lg focus:bg-mint focus:px-3 focus:py-1.5 focus:font-semibold focus:text-on-fill" type="button" onClick={() => { document.querySelector("h1")?.focus(); }}>
        Skip to the content
      </button>
      <Link className="inline-flex min-h-7.5 shrink-0 items-center gap-1.5 text-sm font-bold tracking-tight" to="/plans">
        <svg aria-hidden="true" className="size-[17px] shrink-0" viewBox="0 0 512 512">
          <path d="M152 214V306a104 104 0 0 0 208 0V236" fill="none" stroke="currentColor" strokeWidth="48" strokeLinecap="round" strokeLinejoin="round" />
          <circle className="fill-amber" cx="360" cy="132" r="54" />
        </svg>
        Upshot
        {server === null ? null : <span className="rounded-full border border-edge px-1.5 font-mono text-2xs font-semibold text-dim phone:hidden">v{server.data.version.replace(/-.*/, "")}</span>}
      </Link>
      <nav aria-label="Project and plan" className="flex min-w-0 items-center gap-1">
        <ProjectPicker />
        {showPlanPicker ? <>
          <span aria-hidden="true" className="text-dim">/</span>
          <PlanPicker />
        </> : null}
      </nav>
      <Tabs className="shrink-0" label="Views">
        {VIEWS.map(([to, name]) => <Tab key={to} isCurrent={to === path} state={to === "/plan" ? PLAN_TAB : undefined} to={linkTo(to, to === "/timeline"
          ? { ...place, item } : to === "/plan" ? planPlace : place)}>{name}</Tab>)}
      </Tabs>
      <div className="dashboard-telemetry ml-auto flex min-w-0 flex-wrap items-center gap-1">
        <NeedsYouLink isCurrent={path === "/needs-you"} project={project} />
        <Running project={project} />
        {PAGE.isReceiver ? <ReceiverCapacity project={project} /> : <Capacity />}
        <ConnectionButton />
        <Link aria-current={path === "/insights" ? "page" : undefined} aria-label="Insights" className={iconButtonClass} title="Insights" to={PAGE.isReceiver ? viewerLink("/insights") : "/insights"}><Icon name="insights" /></Link>
        {PAGE.isReceiver ? <RetrieverLink /> : <Link aria-current={path === "/settings" ? "page" : undefined} aria-label="Settings" className={iconButtonClass} title="Settings" to="/settings"><Icon name="settings" /></Link>}
      </div>
    </header>
  );
}

const bare = "inline-flex min-h-7.5 items-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent px-1.5 text-sub hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
const picker = "inline-flex min-h-7.5 min-w-0 items-center gap-1 rounded-lg border border-transparent px-1.5 font-semibold hover:border-edge hover:bg-hover aria-expanded:border-edge aria-expanded:bg-hover";
const choice = "flex min-h-8 items-center gap-2 rounded-lg px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=true]:bg-mint/10 aria-[current=true]:font-semibold aria-[current=true]:text-mint";

function ProjectPicker() {
  const overview = useOverview();
  const sections = useProjects();
  const inbox = useInbox()?.data ?? null;
  const selectedArea = useProjectArea();
  const path = usePath();
  const view = useView();
  const first = useFirstView();
  const { project, show, status, section } = useParameters();
  const receiverPlace = { show, status, section: path === "/settings" ? section : null };
  const projects = overview?.data.projects ?? [];
  const name = selectedArea === null ? projects.find(({ id }) => id === project)?.name ?? "All projects" : areaName(selectedArea);
  const attention = path === "/running" ? path : path === "/needs-you" || path === "/replies" || path === "/question" ? "/needs-you" : null;
  const destination = PAGE.isReceiver ? path === "/slice" ? "/list" : path ?? "/plans" : view ?? first;
  return (
    <Popover
      button={<><span className="label shrink-0 whitespace-nowrap max-[1600px]:sr-only">Project</span> <span className="min-w-0 max-w-36 truncate" title={name}>{name}</span><Icon className="size-3 shrink-0 text-dim" name="down" /></>}
      buttonClass={`${picker} shrink-[3]`}
      label="Choose a project"
    >
      <Link aria-current={project === null ? "true" : undefined} className={choice} to={PAGE.isReceiver ? linkTo(destination, receiverPlace) : "/plans"}>All projects</Link>
      {projects.map(({ id, name: one }) => {
        const section = sections.find(row => row.id === id);
        const entries = PAGE.isReceiver || section?.state !== "available" ? [] : entriesOf(section, inbox);
        if (entries.length === 0) return <Link key={id} aria-current={id === project ? "true" : undefined} className={choice}
          to={linkTo(destination, PAGE.isReceiver ? { project: id, ...receiverPlace } : { project: id })}>{one}</Link>;
        const open = (area: string | null) => section?.state === "available"
          ? narrowProject(section, area).slices.filter(slice => slice.state !== "merged").length : 0;
        const to = attention ?? destination;
        return <div key={id} className="shrink-0">
          <Link aria-current={id === project && selectedArea === null ? "true" : undefined} className={choice}
            to={linkTo(to, { project: id })}>
            {one}{" "}<span className="text-xs text-dim">whole repository</span>{" "}<span className="ml-auto shrink-0 text-xs text-dim">{open(null)} open</span>
          </Link>
          <div role="group" aria-label={one} className="ml-3 border-l border-edge pl-1">
            {entries.map((area, index) => <Link key={area} aria-current={id === project && area === selectedArea ? "true" : undefined}
              className={choice + " wrap-anywhere"} to={linkTo(to, { project: id, area })}>{area === "" ? null : <span aria-hidden="true" className={areaMark(index)} />}<span className="min-w-0">{areaName(area)}</span>{" "}<span className="ml-auto shrink-0 text-xs text-dim">
                {area === "" && section?.state === "available" ? thingCount(unplacedThings(section, inbox)) : `${String(open(area))} open`}
              </span></Link>)}
          </div>
        </div>;
      })}
    </Popover>
  );
}

function thingCount(count: number): string {
  return `${String(count)} ${count === 1 ? "thing" : "things"}`;
}

function PlanPicker() {
  return PAGE.isReceiver ? <SharedPlanPicker /> : <LocalPlanPicker />;
}

function SharedPlanPicker() {
  const { project, of, plan, show, status } = useParameters();
  const path = usePath();
  const owner = project ?? of;
  const summary = useReceiverPlans().find(row => row.project.id === owner);
  const plans = summary?.plans ?? [];
  if (plans.length === 0) return <span className="truncate px-1.5 text-dim">
    {owner === null ? "No project chosen" : summary?.detailLoading ? "Loading plans"
      : summary?.status === "off" || summary?.status === "available" ? "No shared plans" : "Plans unavailable"}
  </span>;
  const to = path === "/slice" || path === "/plans" ? "/plan" : path ?? "/plan";
  const selected = plans.find(row => row.key === plan);
  const titleFor = (key: string) => excerptTitle(summary?.detail?.find(row => row.key === key)?.title.text, key);
  const progress = selected === undefined
    ? `${String(plans.filter(row => row.slices.some(slice => slice.state !== "merged")).length)} open`
    : mergedProgress(selected.slices);
  return <Popover buttonClass={picker} label="Choose a plan" button={<>
    <PickerLabel title={selected ? titleFor(selected.key) : "All plans"} progress={progress} cached={summary?.saved === true} />
  </>}>
    {[null, ...plans.map(row => row.key)].map(key => <Link key={key ?? ""} aria-current={key === plan ? "true" : undefined}
      className={choice + " wrap-anywhere"} to={linkTo(to, { project, of, plan: key, show, status })}>{key === null ? "All plans" : titleFor(key)}</Link>)}
  </Popover>;
}

function LocalPlanPicker() {
  const view = useView();
  const first = useFirstView();
  const { project: id, plan, worktree, show } = useParameters();
  const section = useProject(id);
  const area = useProjectArea();
  const data = section?.data;
  const project = data?.state === "available" ? narrowProject(data, area) : data;
  if (project?.state !== "available" || project.planVersions.length === 0) return <span className="truncate px-1.5 text-dim">{id === null ? "No project chosen" : "No plans"}</span>;
  const open = findVersion(project.planVersions, plan, worktree);
  const title = open?.title ?? "All plans";
  const progress = open === undefined
    ? `${String(new Set(project.slices.filter(row => row.state !== "merged").map(row => row.plan)).size)} open`
    : open.source.kind === "default" ? mergedProgress(project.slices.filter(row => row.plan === open.plan)) : null;
  return (
    <Popover
      button={<PickerLabel title={title} progress={progress} cached={section?.stale != null} />}
      buttonClass={picker}
      label="Choose a plan"
    >
      <Link aria-current={plan === null ? "true" : undefined} className={choice} to={linkTo(view ?? first, { project: id, area, show })}>All plans</Link>
      {project.planVersions.map((version) => {
        const { source } = version;
        const worktreeId = source.kind === "default" ? null : source.id;
        return (
          <Link
            key={`${version.plan} ${worktreeId ?? ""}`}
            aria-current={version === open ? "true" : undefined}
            className={choice}
            to={linkTo(view ?? "/plan", { project: id, area, plan: version.plan, worktree: worktreeId, show })}
          >
            <span className="min-w-0 flex-1">{version.title}</span>
            {source.kind === "default" ? null : <span className="max-w-32 truncate font-mono text-2xs font-normal text-dim">{source.branch ?? "another worktree"}</span>}
          </Link>
        );
      })}
    </Popover>
  );
}

function mergedProgress(slices: readonly { state: string }[]): string {
  return `${String(slices.filter(row => row.state === "merged").length)}/${String(slices.length)} merged`;
}

function PickerLabel({ title, progress, cached }: { title: string; progress: string | null; cached: boolean }) {
  return <>
    <span className="sr-only">Plan</span><span className="min-w-0 max-w-40 truncate" title={title}>{title}</span>
    {progress === null ? null : <small className="shrink-0 whitespace-nowrap font-mono font-medium text-dim" title={progress + (cached ? " · saved" : "")}>
      <span className="max-[1600px]:sr-only">{progress}{cached ? " · saved" : ""}</span>
      <span aria-hidden="true" className="min-[1601px]:hidden">{progress.split(" ")[0]}{progress.endsWith(" open") ? " open" : ""}{cached ? "?" : ""}</span>
    </small>}
    <Icon className="size-3 shrink-0 text-dim" name="down" />
  </>;
}

/** The current tab, which a new project or plan keeps. */
function useView(): Path | null {
  const path = usePath();
  return VIEWS.find(([view]) => view === path)?.[0] ?? null;
}

function NeedsYouLink({ isCurrent, project }: { isCurrent: boolean; project: string | null }) {
  const summaryId = useId();
  const inbox = useInbox();
  const projects = useProjects();
  const workspace = useReceiverWorkspace();
  const overview = useOverview();
  const now = useActivityNow();
  if (PAGE.isReceiver) {
    const reports = withoutActionCopies(workspace).filter(row => row.kind === "questions");
    const scope = overview?.data.projects.filter(({ id }) => project === null || project === id) ?? [];
    const { text, label } = workspace?.availability.questions === "off"
      ? { text: "–", label: "Question sharing is off" }
      : questionBadge(reports, scope, now, workspace?.questionSources, workspace?.actions);
    return <Link aria-current={isCurrent ? "page" : undefined} aria-label="Needs you" aria-describedby={summaryId} title={label}
      className={bare + " phone:min-w-11 phone:justify-center"} to={linkTo("/needs-you", { project })}>
      <Icon className="size-3.5" name="inbox" /><span className="phone:sr-only">Needs you</span><b className="font-mono text-amber">{text}</b>
      <span className="sr-only" id={summaryId}>{label}</span>
    </Link>;
  }
  const count = inbox === null ? null : needsYou(inbox.data, projects).count;
  const look = count === null || count === 0 ? "border-edge text-sub hover:text-ink" : "border-amber/50 bg-amber/12 text-amber hover:bg-amber/20";
  return (
    <Link aria-current={isCurrent ? "page" : undefined} className={`inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border px-2.25 font-medium ${look}`} to="/needs-you">
      {count === 0 ? "Nothing needs you" : (
        <><span aria-hidden="true" className={`size-3 rounded-full border-[1.5px] border-current ${count === null ? "" : "hatched"}`} /><b className="font-mono font-semibold">{count ?? "–"}</b> need you</>
      )}
    </Link>
  );
}

function Running({ project }: { project: string | null }) {
  const scope = PAGE.isReceiver ? project : null;
  const { text, words, label, isCached, isSome, verified } = useRunningCount(scope);
  const subagents = useRunningSubagents(scope);
  const isConnected = useIsConnected();
  const separateProofs = subagents.verified > verified;
  return (
    <Popover
      button={(
        <>
          <LiveDot isLive={(isSome || subagents.verified > 0) && isConnected && !isCached} />
          <span className="sr-only">{separateProofs ? "Running assignments. " : null}{words}</span>
          <span aria-hidden="true" className="inline-flex gap-1"><b className="font-mono font-semibold text-ink">{text}</b>
            <span>{separateProofs ? verified === 1 ? "task" : "tasks" : label}</span>
          </span>
          {subagents.verified > 0 || subagents.coverage === "complete" ? <small className="rounded border border-edge px-1 text-dim" title={subagentWords(subagents)}>
            {subagents.verified}{subagents.coverage === "partial" ? "+" : ""} sub
          </small> : null}
        </>
      )}
      buttonClass={bare}
      label="Running tasks"
    >
      <h2 className="label">{isCached ? `Running ${label === "cached" ? "with cached data" : label}` : "Running now"}</h2>
      <RunningPanel projectId={scope} />
      <Link className={choice} to={linkTo("/running", { project: scope })}>Open Running</Link>
    </Popover>
  );
}

/** What is left of each pool, at the limit that binds. Without any reading the panel says how to get one. */
function Capacity() {
  return (
    <Popover button={<CapacityMeters />} buttonClass={bare} label="Capacity">
      <h2 className="label">Capacity left</h2>
      <CapacityPanel />
      <Link className={choice} to="/quota">Open Quota</Link>
    </Popover>
  );
}
