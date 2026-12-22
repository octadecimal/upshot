import { Link } from "react-router";

import { needsYou } from "../../shared/attention.ts";
import { findVersion } from "../../shared/plan.ts";
import { questionCountLabel, useInbox, useIsConnected, useOverview, useProject, useProjects, useReceiverQuestions, useReceiverSummaries, useServer } from "../data/index.ts";
import { ConnectionButton, linkTo, type Path, useFirstView, useParameters, usePath } from "../frame/index.ts";
import { CapacityMeters, CapacityPanel } from "../quota/index.tsx";
import { RunningPanel } from "../running/index.tsx";
import { RetrieverLink } from "../settings/index.tsx";
import { Icon, iconButtonClass, LiveDot, Popover, Tab, Tabs } from "../ui/index.ts";
import { useRunningCount } from "./counts.ts";
import { PAGE } from "../page/index.ts";

const VIEWS = [["/plan", "Plan"], ["/list", "List"], ["/board", "Board"], ["/graph", "Graph"], ["/timeline", "Timeline"]] as const satisfies readonly (readonly [Path, string])[];

/** The one bar of a wide page. A narrower one leaves out words, and then it wraps. The connection's panel has the whole version. */
export function DesktopBar() {
  const path = usePath();
  const server = useServer();
  // A tab shows the same plan, slice and filter in another way. What else a screen selects is its own, so another screen's tab drops it.
  const { project, plan, worktree, slice, show, status, item, of } = useParameters();
  const place = { project, plan, worktree: PAGE.isReceiver ? null : worktree, slice, show, status };
  const viewerLink = (to: Path) => linkTo(to, { project });
  const showPlanPicker = !PAGE.isReceiver || path === "/plans" || path === "/slice" || VIEWS.some(([view]) => view === path);
  return (
    <header className="flex min-h-11.5 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-edge bg-surface px-3.5 py-1.5 compact:gap-x-1 compact:px-2.5">
      <button className="sr-only focus:not-sr-only focus:rounded-lg focus:bg-mint focus:px-3 focus:py-1.5 focus:font-semibold focus:text-on-fill" type="button" onClick={() => { document.querySelector("h1")?.focus(); }}>
        Skip to the content
      </button>
      <Link className="inline-flex min-h-7.5 items-center gap-1.5 text-sm font-bold tracking-tight" to="/plans">
        <svg aria-hidden="true" className="size-[17px] shrink-0" viewBox="0 0 512 512">
          <path d="M152 214V306a104 104 0 0 0 208 0V236" fill="none" stroke="currentColor" strokeWidth="48" strokeLinecap="round" strokeLinejoin="round" />
          <circle className="fill-amber" cx="360" cy="132" r="54" />
        </svg>
        Upshot
        {server === null ? null : <span className="rounded-full border border-edge px-1.5 font-mono text-2xs font-semibold text-dim compact:hidden">v{server.data.version.replace(/-.*/, "")}</span>}
      </Link>
      <nav aria-label="Project and plan" className="flex min-w-0 items-center gap-1">
        <ProjectPicker />
        {showPlanPicker ? <>
          <span aria-hidden="true" className="text-dim">/</span>
          <PlanPicker />
        </> : null}
      </nav>
      <Tabs label="Views">
        {VIEWS.map(([to, name]) => <Tab key={to} isCurrent={to === path} to={linkTo(to, to === "/timeline"
          ? { ...place, item, of } : PAGE.isReceiver ? { ...place, of } : place)}>{name}</Tab>)}
      </Tabs>
      <div className="ml-auto flex flex-wrap items-center gap-2 compact:gap-1">
        {PAGE.isReceiver ? <>
          <SharedNeedsYouTab project={project} isCurrent={path === "/needs-you"} />
          <Tab isCurrent={path === "/running"} to={viewerLink("/running")}>Running</Tab>
          <Tab isCurrent={path === "/quota"} to={viewerLink("/quota")}>Quota</Tab>
        </> : <><NeedsYouLink isCurrent={path === "/needs-you"} /><Running /><Capacity /></>}
        <ConnectionButton />
        <Link aria-current={path === "/insights" ? "page" : undefined} aria-label="Insights" className={iconButtonClass} title="Insights" to={PAGE.isReceiver ? viewerLink("/insights") : "/insights"}><Icon name="insights" /></Link>
        {PAGE.isReceiver ? <RetrieverLink /> : <Link aria-current={path === "/settings" ? "page" : undefined} aria-label="Settings" className={iconButtonClass} title="Settings" to="/settings"><Icon name="settings" /></Link>}
      </div>
    </header>
  );
}

function SharedNeedsYouTab({ project, isCurrent }: { project: string | null; isCurrent: boolean }) {
  const { count, coverage } = useReceiverQuestions(project);
  return <Tab isCurrent={isCurrent} to={linkTo("/needs-you", { project })}
    description={count === 0 ? undefined : questionCountLabel(count, coverage)}>Needs you
    {count === 0 ? null : <span aria-hidden="true" className="rounded-full bg-amber px-1.5 text-2xs font-bold text-on-fill">
      {count}{coverage === "complete" ? "" : " known"}</span>}
  </Tab>;
}

const bare = "inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border border-transparent px-2.25 text-sub compact:gap-1 compact:px-1.5 hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
const picker = "inline-flex min-h-7.5 min-w-0 items-center gap-1 rounded-lg border border-transparent px-1.5 font-semibold hover:border-edge hover:bg-hover aria-expanded:border-edge aria-expanded:bg-hover";
const choice = "flex min-h-8 items-center gap-2 rounded-lg px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=true]:bg-mint/10 aria-[current=true]:font-semibold aria-[current=true]:text-mint";

function ProjectPicker() {
  const overview = useOverview();
  const path = usePath();
  const view = useView();
  const first = useFirstView();
  const { project, show, status, section } = useParameters();
  const receiverPlace = { show, status, section: path === "/settings" ? section : null };
  const projects = overview?.data.projects ?? [];
  const name = projects.find(({ id }) => id === project)?.name ?? "All projects";
  const destination = PAGE.isReceiver ? path === "/slice" ? "/list" : path ?? "/plans" : view ?? first;
  return (
    <Popover
      button={<><span className="label compact:sr-only">Project</span> <span className="max-w-56 truncate compact:max-w-40">{name}</span><Icon className="size-3.5 text-dim" name="down" /></>}
      buttonClass={picker}
      label="Choose a project"
    >
      <Link aria-current={project === null ? "true" : undefined} className={choice} to={PAGE.isReceiver ? linkTo(destination, receiverPlace) : "/plans"}>All projects</Link>
      {projects.map(({ id, name: one }) => (
        <Link key={id} aria-current={id === project ? "true" : undefined} className={choice} to={linkTo(destination, PAGE.isReceiver ? { project: id, ...receiverPlace } : { project: id })}>{one}</Link>
      ))}
    </Popover>
  );
}

function PlanPicker() {
  return PAGE.isReceiver ? <SharedPlanPicker /> : <LocalPlanPicker />;
}

function SharedPlanPicker() {
  const { project, of, plan, slice, show, status } = useParameters();
  const path = usePath();
  const owner = project ?? of;
  const plans = useReceiverSummaries().find(row => row.project.id === owner)?.plans ?? [];
  if (plans.length === 0) return <span className="px-1.5 text-dim">{owner === null ? "No project chosen" : "No shared plans"}</span>;
  const to = path === "/slice" || path === "/plans" ? "/plan" : path ?? "/plan";
  const selected = plan ?? slice?.split("/")[0] ?? null;
  return <Popover buttonClass={picker} label="Choose a plan" button={<>
    <span className="max-w-72 truncate compact:max-w-44">{plans.find(row => row.key === selected)?.key ?? "All plans"}</span>
    <Icon className="size-3.5 text-dim" name="down" />
  </>}>
    {[null, ...plans.map(row => row.key)].map(key => <Link key={key ?? ""} aria-current={key === selected ? "true" : undefined}
      className={choice + " wrap-anywhere"} to={linkTo(to, { project, of, plan: key, show, status })}>{key ?? "All plans"}</Link>)}
  </Popover>;
}

function LocalPlanPicker() {
  const view = useView();
  const first = useFirstView();
  const { project: id, plan, worktree, show } = useParameters();
  const project = useProject(id)?.data;
  if (project?.state !== "available" || project.planVersions.length === 0) return <span className="px-1.5 text-dim">{id === null ? "No project chosen" : "No plans"}</span>;
  const open = findVersion(project.planVersions, plan, worktree);
  const title = open?.title ?? "All plans";
  return (
    <Popover
      button={<><span className="sr-only">Plan</span> <span className="max-w-72 truncate compact:max-w-44">{title}</span><Icon className="size-3.5 text-dim" name="down" /></>}
      buttonClass={picker}
      label="Choose a plan"
    >
      <Link aria-current={plan === null ? "true" : undefined} className={choice} to={linkTo(view ?? first, { project: id, show })}>All plans</Link>
      {project.planVersions.map((version) => {
        const { source } = version;
        const worktreeId = source.kind === "default" ? null : source.id;
        return (
          <Link
            key={`${version.plan} ${worktreeId ?? ""}`}
            aria-current={version === open ? "true" : undefined}
            className={choice}
            to={linkTo(view ?? "/plan", { project: id, plan: version.plan, worktree: worktreeId, show })}
          >
            <span className="min-w-0 flex-1">{version.title}</span>
            {source.kind === "default" ? null : <span className="max-w-32 truncate font-mono text-2xs font-normal text-dim">{source.branch ?? "another worktree"}</span>}
          </Link>
        );
      })}
    </Popover>
  );
}

/** The current tab, which a new project or plan keeps. */
function useView(): Path | null {
  const path = usePath();
  return VIEWS.find(([view]) => view === path)?.[0] ?? null;
}

function NeedsYouLink({ isCurrent }: { isCurrent: boolean }) {
  const inbox = useInbox();
  const projects = useProjects();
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

function Running() {
  const { text, words, label, isCached, isSome } = useRunningCount();
  const isConnected = useIsConnected();
  return (
    <Popover
      button={(
        <>
          <LiveDot isLive={isSome && isConnected && !isCached} />
          <span className="sr-only">{words}</span>
          <span aria-hidden="true" className="inline-flex gap-1.75"><b className="font-mono font-semibold text-ink">{text}</b><span className={isCached ? "" : "compact:hidden"}>{label}</span></span>
        </>
      )}
      buttonClass={bare}
      label="Running tasks"
    >
      <h2 className="label">{isCached ? `Running ${label === "cached" ? "with cached data" : label}` : "Running now"}</h2>
      <RunningPanel />
    </Popover>
  );
}

/** What is left of each pool, at the limit that binds. Without any reading the panel says how to get one. */
function Capacity() {
  return (
    <Popover button={<CapacityMeters />} buttonClass={bare} label="Capacity">
      <h2 className="label">Capacity left</h2>
      <CapacityPanel />
    </Popover>
  );
}
