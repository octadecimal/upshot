import type { ReactNode } from "react";
import { Link } from "react-router";

import { needsYou } from "../../shared/attention.ts";
import { findVersion } from "../../shared/plan.ts";
import { bindingWindow, type QuotaPool } from "../../shared/quota.ts";
import { useInbox, useIsConnected, useOverview, useProject, useProjects, useQuota, useServer } from "../data/index.ts";
import { ConnectionButton, linkTo, type Path, useFirstView, useParameters, usePath } from "../frame/index.ts";
import { CapacityPanel } from "../quota/index.tsx";
import { RunningPanel } from "../running/index.tsx";
import { Icon, iconButtonClass, LiveDot, Meter, Popover, ProviderMark, providerName, Tab, Tabs } from "../ui/index.ts";
import { runningCount } from "./counts.ts";

const VIEWS = [["/plan", "Plan"], ["/list", "List"], ["/board", "Board"], ["/graph", "Graph"], ["/timeline", "Timeline"]] as const satisfies readonly (readonly [Path, string])[];

/** The one bar of a wide page. A narrower one leaves out words, and then it wraps. The connection's panel has the whole version. */
export function DesktopBar() {
  const path = usePath();
  const server = useServer();
  // A tab shows the same plan, slice and filter in another way. What else a screen selects is its own, so another screen's tab drops it.
  const { project, plan, worktree, slice, show, status, item } = useParameters();
  const place = { project, plan, worktree, slice, show, status };
  return (
    <header className="flex min-h-11.5 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-edge bg-surface px-3.5 py-1.5 compact:gap-x-2">
      <button className="sr-only focus:not-sr-only focus:rounded-lg focus:bg-mint focus:px-3 focus:py-1.5 focus:font-semibold focus:text-on-fill" type="button" onClick={() => { document.querySelector("h1")?.focus(); }}>
        Skip to the content
      </button>
      <Link className="inline-flex min-h-7.5 items-center gap-1.5 text-sm font-bold tracking-tight" to="/plans">
        Upshot
        {server === null ? null : <span className="rounded-full border border-edge px-1.5 font-mono text-2xs font-semibold text-dim compact:hidden">v{server.data.version.replace(/-.*/, "")}</span>}
      </Link>
      <nav aria-label="Project and plan" className="flex min-w-0 items-center gap-1">
        <ProjectPicker />
        <span aria-hidden="true" className="text-dim">/</span>
        <PlanPicker />
      </nav>
      <Tabs label="Views">
        {VIEWS.map(([to, name]) => <Tab key={to} isCurrent={to === path} to={linkTo(to, { ...place, item: to === "/timeline" ? item : null })}>{name}</Tab>)}
      </Tabs>
      <div className="ml-auto flex flex-wrap items-center gap-2 compact:gap-1">
        <NeedsYouLink isCurrent={path === "/needs-you"} />
        <Running />
        <Capacity />
        <ConnectionButton />
        <Link aria-current={path === "/insights" ? "page" : undefined} aria-label="Insights" className={iconButtonClass} title="Insights" to="/insights"><Icon name="insights" /></Link>
        <Link aria-current={path === "/settings" ? "page" : undefined} aria-label="Settings" className={iconButtonClass} title="Settings" to="/settings"><Icon name="settings" /></Link>
      </div>
    </header>
  );
}

const bare = "inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border border-transparent px-2.25 text-sub compact:px-1.5 hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
const picker = "inline-flex min-h-7.5 min-w-0 items-center gap-1 rounded-lg border border-transparent px-1.5 font-semibold hover:border-edge hover:bg-hover aria-expanded:border-edge aria-expanded:bg-hover";
const choice = "flex min-h-8 items-center gap-2 rounded-lg px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=true]:bg-mint/10 aria-[current=true]:font-semibold aria-[current=true]:text-mint";

function ProjectPicker() {
  const overview = useOverview();
  const view = useView();
  const first = useFirstView();
  const { project } = useParameters();
  const projects = overview?.data.projects ?? [];
  const name = projects.find(({ id }) => id === project)?.name ?? "All projects";
  return (
    <Popover
      button={<><span className="label compact:sr-only">Project</span> <span className="max-w-56 truncate compact:max-w-40">{name}</span><Icon className="size-3.5 text-dim" name="down" /></>}
      buttonClass={picker}
      label="Choose a project"
    >
      <Link aria-current={project === null ? "true" : undefined} className={choice} to="/plans">All projects</Link>
      {projects.map(({ id, name: one }) => (
        <Link key={id} aria-current={id === project ? "true" : undefined} className={choice} to={linkTo(view ?? first, { project: id })}>{one}</Link>
      ))}
    </Popover>
  );
}

function PlanPicker() {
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
  const { text, words, isSome } = runningCount(useOverview());
  const isConnected = useIsConnected();
  return (
    <Popover
      button={(
        <>
          <LiveDot isLive={isSome && isConnected} />
          <span className="sr-only">{words}</span>
          <span aria-hidden="true" className="inline-flex gap-1.75"><b className="font-mono font-semibold text-ink">{text}</b><span className="compact:hidden">running</span></span>
        </>
      )}
      buttonClass={bare}
      label="Running tasks"
    >
      <h2 className="label">Running</h2>
      <RunningPanel />
    </Popover>
  );
}

/** What is left of each provider's emptiest limit. */
function Capacity() {
  const pools = useQuota()?.data.pools ?? [];
  const tightest = new Map<QuotaPool["provider"], number | null>();
  for (const pool of pools) {
    const left = bindingWindow(pool)?.remaining ?? null;
    const earlier = tightest.get(pool.provider) ?? null;
    tightest.set(pool.provider, left === null ? earlier : Math.min(left, earlier ?? 100));
  }
  if (tightest.size === 0) return <Bare>No quota readings</Bare>;
  const readings = [...tightest].map(([provider, left]) => ({ provider, left, text: left === null ? "–" : `${String(Math.round(left))}%` }));
  return (
    <Popover
      button={(
        <>
          <span className="sr-only">{`Capacity left: ${readings.map(({ provider, left, text }) => `${providerName(provider)} ${left === null ? "not known" : text}`).join(", ")}`}</span>
          {readings.map(({ provider, left, text }, index) => (
            <span key={provider} aria-hidden="true" className={`inline-flex items-center gap-1.25 ${index === 0 ? "" : "border-l border-edge pl-2.5"}`}>
              <ProviderMark provider={provider} />
              <span className="compact:hidden"><Meter label={providerName(provider)} left={left} /></span>
              <b className="font-mono text-xs font-semibold text-ink">{text}</b>
            </span>
          ))}
        </>
      )}
      buttonClass={bare}
      label="Capacity"
    >
      <h2 className="label">Capacity</h2>
      <CapacityPanel />
    </Popover>
  );
}

function Bare({ children }: { children: ReactNode }) {
  return <span className="px-2.25 text-dim">{children}</span>;
}
