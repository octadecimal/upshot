import { Link } from "react-router";

import { sliceStateSchema } from "../../shared/plan.ts";
import type { SummaryView } from "../../shared/plan-summary.ts";
import { type ProjectSection, taskMachineLabel } from "../../shared/project.ts";
import { isRunning } from "../../shared/timeline/index.ts";
import { useNow, useProjects, useReceiverWorkspace } from "../data/index.ts";
import { linkTo, Screen, useParameters, usePath } from "../frame/index.ts";
import { buttonClass, clockTime, EmptyState, Icon, Popover } from "../ui/index.ts";
import { OpenOnPC } from "./receiver.tsx";

type Plan = SummaryView["plans"][number];
type Slice = Plan["slices"][number];

function useSummaries() {
  const projects = useProjects();
  const workspace = useReceiverWorkspace();
  return projects.map(project => {
    const live = project.state === "available" ? project.summary : undefined;
    const saved = workspace?.snapshots.find(row => row.kind === "plans" && row.project === project.id);
    if (live?.coverage === "available") return { project, plans: live.plans, label: "Current summary", source: live.source, readAt: live.lastRead };
    if (saved?.kind === "plans") return { project, plans: saved.plans,
      label: saved.refresh === "unknown" ? "Last known · Refresh unknown" : "Last known", source: saved.source, readAt: saved.lastRead };
    return { project, plans: [], label: live?.coverage === "off" ? "Plan summary sharing is off" : "Plan summary unavailable", source: null, readAt: null };
  });
}

export function ReceiverPlanPicker({ buttonClass: picker, choiceClass }: { buttonClass: string; choiceClass: string }) {
  const { project, plan, show, status } = useParameters();
  const path = usePath();
  const plans = useSummaries().find(row => row.project.id === project)?.plans ?? [];
  if (plans.length === 0) return <span className="px-1.5 text-dim">{project === null ? "No project chosen" : "No shared plans"}</span>;
  const to = path === "/slice" || path === "/plans" ? "/plan" : path ?? "/plan";
  const choices = [{ key: null, label: "All plans" }, ...plans.map(row => ({ key: row.key, label: row.key }))];
  return (
    <Popover buttonClass={picker} label="Choose a plan" button={<>
      <span className="max-w-72 truncate compact:max-w-44">{plans.find(row => row.key === plan)?.key ?? "All plans"}</span>
      <Icon className="size-3.5 text-dim" name="down" />
    </>}>
      {choices.map(({ key, label }) => <Link key={label} aria-current={key === plan ? "true" : undefined} className={choiceClass}
        to={linkTo(to, { project, plan: key, show, status })}>{label}</Link>)}
    </Popover>
  );
}

const TITLES = new Map<string, string>([["/plans", "Plans"], ["/plan", "Plan"], ["/graph", "Graph"], ["/list", "List"], ["/board", "Board"], ["/slice", "Slice"]]);

export function ReceiverPlans() {
  const path = usePath();
  const { project, plan, slice, status, show } = useParameters();
  const summaries = useSummaries().filter(row => project === null || row.project.id === project);
  const now = useNow();
  const title = TITLES.get(path ?? "") ?? "Plans";
  const selectedPlan = plan ?? (slice === null ? null : slice.split("/")[0] ?? null);
  const matching = summaries.flatMap(summary => summary.plans.filter(row => selectedPlan === null || selectedPlan === row.key)
    .map(row => ({ ...summary, plan: row })));
  const slices = matching.flatMap(({ project: owner, plan: row }) => row.slices.map(item => ({ owner, plan: row.key, slice: item, sliceRef: `${row.key}/${item.id}` })));
  const inspected = path === "/slice" && project !== null ? slices.find(row => row.sliceRef === slice) : undefined;
  const isListing = path === "/list" || path === "/board";
  const visible = slices.filter(row => (status === null || row.slice.state === status)
    && (show === "merged" || status === "merged" || row.slice.state !== "merged"));
  const states = path === "/board" ? sliceStateSchema.options.filter(state => status === null || state === status) : [null];
  return (
    <Screen title={title}>
      <div className="flex max-w-5xl flex-col gap-3">
        {path === "/plan" ? <p className="text-sub">The receiver has plan summaries. Open the local reader for plan text and comments.</p> : null}
        {path === "/graph" ? <p className="text-sub">Dependency edges are unavailable here. Open Graph on the source PC.</p> : null}
        {summaries.map(row => <p key={row.project.id} className="text-compact text-sub">
          <b className="text-ink">{row.project.name}</b> · {row.label}
          {row.source === null ? null : <> · <bdi>{row.source}</bdi></>}
          {row.readAt === null ? null : <> · Read {clockTime(row.readAt, now)}</>}
        </p>)}
        {isListing && matching.length > 0 ? <>
          <SliceFilters />
          {visible.length === 0 ? <p className="text-sub">No shared slices match these filters.</p> : (
            <div className={path === "/board" ? "flex gap-3 overflow-x-auto" : ""}>
              {states.map(state => <section key={state ?? "all"} className={path === "/board" ? "min-w-40 rounded-xl border border-edge bg-surface p-2.5" : ""}>
                {state === null ? null : <h2 className="px-1 pb-2 font-semibold capitalize">{state}</h2>}
                <ul className="space-y-1">{visible.filter(row => state === null || row.slice.state === state).map(row =>
                  <li key={row.owner.id + row.sliceRef}><SliceLink {...row} /></li>)}</ul>
              </section>)}
            </div>
          )}
        </> : null}
        {path === "/slice" ? inspected === undefined
          ? <EmptyState icon="list" title="Slice summary unavailable">The selected slice has no current shared summary.</EmptyState>
          : <SliceDetail {...inspected} /> : null}
        {!isListing && path !== "/slice" ? matching.map(row => (
          <section key={row.project.id + row.plan.key} className="rounded-xl border border-edge bg-surface p-3.5">
            <h2 className="font-semibold"><Link className="break-all underline-offset-2 hover:underline"
              to={linkTo("/list", { project: row.project.id, plan: row.plan.key })}>{row.plan.key}</Link></h2>
            <p className="text-compact text-sub">{row.project.name}{row.plan.state === null ? null : ` · ${row.plan.state}`}</p>
            <ul className="mt-2 space-y-1 empty:hidden">{row.plan.slices.map(item => (
              <li key={item.id}><SliceLink owner={row.project} plan={row.plan.key} slice={item} sliceRef={`${row.plan.key}/${item.id}`} /></li>
            ))}</ul>
          </section>
        )) : null}
        {path !== "/slice" && matching.length === 0 ? <EmptyState icon="document" title="No shared plans">The receiver has no plan summary for this selection.</EmptyState> : null}
        <OpenOnPC />
      </div>
    </Screen>
  );
}

function SliceFilters() {
  const { project, plan, show, status } = useParameters();
  const path = usePath() === "/board" ? "/board" : "/list";
  const choice = (selected: boolean) => buttonClass(selected ? "primary" : "quiet");
  return (
    <nav aria-label="Slice filters" className="flex flex-wrap gap-1">
      {[null, ...sliceStateSchema.options].map(state => <Link key={state ?? "all"} aria-current={status === state ? "true" : undefined}
        className={`${choice(status === state)} capitalize`} to={linkTo(path, { project, plan, show, status: state })}>{state ?? "All states"}</Link>)}
      <Link className={choice(show === "merged")} to={linkTo(path, { project, plan, show: show === "merged" ? "open" : "merged", status })}>
        {show === "merged" ? "Hide merged" : "Include merged"}
      </Link>
    </nav>
  );
}

interface SlicePlace { owner: ProjectSection; plan: string; slice: Slice; sliceRef: string }

function SliceLink({ owner, plan, slice, sliceRef }: SlicePlace) {
  return <Link className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg border border-edge bg-panel px-2.5 py-2 hover:border-edge-strong"
    to={linkTo("/slice", { project: owner.id, plan, slice: sliceRef })}>
    <span className="min-w-0 break-all font-mono text-sm">{sliceRef}</span><span className="text-compact capitalize text-sub">{slice.state}</span>
  </Link>;
}

function SliceDetail({ owner, slice, sliceRef }: SlicePlace) {
  const tasks = owner.tasks?.filter(row => row.sliceRef === sliceRef && isRunning(row)) ?? [];
  const waits = owner.sharing?.waits.filter(row => row.sliceRef === sliceRef) ?? [];
  return <section className="rounded-xl border border-edge bg-surface p-3.5">
    <h2 className="font-semibold">{sliceRef}</h2>
    <p className="text-sub">{owner.name} · {slice.state}</p>
    <ul className="my-2 space-y-1 empty:hidden">
      {tasks.map(task => <li key={task.id}>{task.title}{taskMachineLabel(task) === null ? null : <> · <bdi>{taskMachineLabel(task)}</bdi></>}</li>)}
      {waits.map(wait => <li key={wait.id}>Waiting for {wait.state === "dependency" ? "a dependency" : wait.state === "ci" ? "CI" : "approval"} · <bdi>{wait.machine}</bdi></li>)}
    </ul>
    <Link className={buttonClass("quiet")} to={linkTo("/running", { project: owner.id })}>View running work</Link>
  </section>;
}
