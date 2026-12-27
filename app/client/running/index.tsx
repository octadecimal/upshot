import type { ReactNode } from "react";

import { narrowInbox, narrowProject, runningWords } from "../../shared/project-entry.ts";

import { receiverPlanRows, useInbox, useIsConnected, useLastContact, useNow, useOldProjects, useOverview, useProjects, useReceiverPlans } from "../data/index.ts";
import { linkTo, ProjectFilter, Screen, useIsPhone, useParameters, useProjectArea } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { clockTime, EmptyState, Tab, Tabs } from "../ui/index.ts";
import { PanelRow, QuietCard, WorkRow } from "./rows.tsx";
import { MachineWaitRow, placeSummaryRows, SummaryPlans } from "./summary.tsx";
import { subagentWords, useRunningSubagents } from "./subagents.ts";
import { type RunningWork, runningWork } from "./tasks.ts";

export { subagentWords, useRunningSubagents } from "./subagents.ts";

function useWork(projectId: string | null, area: string | null = null): RunningWork {
  const listed = useOverview()?.data.projects ?? [];
  const local = useProjects();
  const shared = useReceiverPlans();
  const projects = PAGE.isReceiver ? shared.map(row => row.project.state === "available"
    ? { ...row.project, ...receiverPlanRows(row) } : row.project) : local;
  const inbox = useInbox()?.data ?? null;
  const repository = projects.find(({ id }) => id === projectId);
  return runningWork({ listed, projectId,
    projects: repository?.state === "available" && area !== null ? [narrowProject(repository, area)] : projects,
    inbox: repository?.state === "available" && inbox !== null ? narrowInbox(inbox, repository, area) : inbox,
  });
}

function useOld(projectId: string | null): ReturnType<typeof useOldProjects> {
  return useOldProjects().filter(({ id }) => projectId === null || id === projectId);
}

/** Whether the lists hold every task, so that an empty one means that nothing runs. */
function useIsComplete({ gaps, unconfirmed }: RunningWork, projectId: string | null): boolean {
  const old = useOld(projectId);
  return useOverview() !== null && old.length === 0 && gaps.length === 0 && unconfirmed === 0;
}

export function useCachedTime(): string | null {
  const isConnected = useIsConnected();
  const overview = useOverview();
  const contact = useLastContact();
  const now = useNow();
  return isConnected || overview === null || contact === null ? null : clockTime(contact, now);
}

function emptyTitle(isCertain: boolean, cachedAt: string | null): string {
  if (cachedAt === null) return isCertain ? "Nothing is running" : "No running task is known";
  return isCertain ? `Nothing ran at ${cachedAt}` : `No running task was known at ${cachedAt}`;
}

/** Running tasks: the quiet ones first, then the rest, then those that wait. */
export function RunningScreen() {
  const overview = useOverview();
  const isPhone = useIsPhone();
  const { project } = useParameters();
  const area = useProjectArea();
  const work = useWork(project, area);
  const subagents = useRunningSubagents(project);
  const isCertain = useIsComplete(work, project);
  const cachedAt = useCachedTime();
  const countOf = (id: string | null) => {
    const count = (id === null ? overview?.data : overview?.data.projects.find((one) => one.id === id))?.activeCount;
    return PAGE.isReceiver && count?.coverage !== "complete" ? 0 : count?.verified ?? 0;
  };
  const showCounts = (!PAGE.isReceiver && area === null) || isCertain;
  const projects = useProjects().filter(({ id }) => project === null || id === project)
    .map(one => one.state === "available" ? narrowProject(one, area) : one);
  const plans = useReceiverPlans().filter(row => (project === null || row.project.id === project)
    && row.project.state === "available" && (row.project.summary !== undefined || row.detail !== null || row.saved));
  const active = area === null ? undefined : projects.find(one => one.state === "available")?.activeCount;
  const unknown = PAGE.isReceiver && projects.every(one => one.sharing?.activityCoverage === "unknown");
  const machineWaits = projects.flatMap(one => (one.sharing?.waits ?? []).filter(wait =>
    one.state !== "available" || !one.slices.some(slice => slice.ref === wait.sliceRef && ["merged", "superseded", "not kept"].includes(slice.state)))
    .map(wait => ({ ...wait, project: one.name, projectId: one.id })));
  const placements = placeSummaryRows(plans, [...work.quiet, ...work.running, ...work.waiting], machineWaits);
  const outside = (row: (typeof work.running)[number]) => !placements.attachedWork.has(row.key);
  const quiet = work.quiet.filter(outside);
  const running = work.running.filter(outside);
  const waiting = work.waiting.filter(outside);
  const outsideWaits = machineWaits.filter(row => !placements.attachedWaits.has(row));
  return (
    <Screen title="Running" top={isPhone && !PAGE.isReceiver ? <RunningTabs current="/running" /> : null}>
      {isPhone && !PAGE.isReceiver ? <ProjectFilter countOf={countOf} path="/running" /> : null}
      <div className="max-w-3xl">
        {area === null ? <p className="mt-2 text-compact text-sub">{subagentWords(subagents)}</p>
          : active !== undefined && active.verified > 0 ? <p className="mt-2 text-compact text-sub">{runningWords(active)}</p> : null}
        <MachineStatus projectId={project} />
        {(!PAGE.isReceiver || overview !== null) && work.quiet.length + work.running.length + work.waiting.length + machineWaits.length === 0
          ? <div className="mt-4">{area === null && subagents.verified > 0
            ? <p className="text-sub">No running assignments are listed.</p>
            : <Nothing hasProjects={overview?.data.projects.length !== 0} isCertain={isCertain} cachedAt={cachedAt} unknown={unknown} />}</div> : null}
        <SummaryPlans {...placements} />
        {quiet.length === 0 ? null : (
          <Group count={showCounts ? quiet.length : null} title="Quiet too long"><ul className="flex flex-col gap-2.5">{quiet.map((one) => <QuietCard key={one.key} work={one} />)}</ul></Group>
        )}
        {running.length === 0 ? null : <Group count={showCounts ? running.length : null} title={cachedAt === null ? "Running" : `Running at ${cachedAt}`}><List>{running.map((one) => <WorkRow key={one.key} work={one} />)}</List></Group>}
        {waiting.length === 0 ? null : <Group count={showCounts ? waiting.length : null} title="Waiting"><List>{waiting.map((one) => <WorkRow key={one.key} work={one} />)}</List></Group>}
        {outsideWaits.length === 0 ? null : (
          <Group count={showCounts ? outsideWaits.length : null} title="Machine waits">
            <List>{outsideWaits.map(wait => <MachineWaitRow key={wait.projectId + wait.id} wait={wait} />)}</List>
          </Group>
        )}
        <Missing projectId={project} work={work} />
      </div>
    </Screen>
  );
}

function Group({ title, count, children }: { title: string; count: number | null; children: ReactNode }) {
  return <section><h2 className="label mt-5 mb-2">{title}{count === null ? null : <> <b className="text-sub">{count}</b></>}</h2>{children}</section>;
}

function List({ children }: { children: ReactNode }) {
  return <ul className="overflow-hidden rounded-2xl border border-edge bg-surface">{children}</ul>;
}

function Nothing({ hasProjects, isCertain, cachedAt, unknown }: { hasProjects: boolean; isCertain: boolean; cachedAt: string | null; unknown: boolean }) {
  if (!hasProjects && cachedAt === null) return <EmptyState icon="pulse" title="No projects yet">The tasks of your projects will be listed here once a project is on the dashboard.</EmptyState>;
  return (
    <EmptyState icon="pulse" title={unknown ? "Activity unknown" : emptyTitle(isCertain, cachedAt)}>
      {isCertain ? "A task is listed here from its start to its end, with its last checkpoint." : "Some tasks may be missing from this list."}
    </EmptyState>
  );
}

const names = new Intl.ListFormat("en");

/** What the lists may lack, and why. */
function Missing({ work: { gaps, unconfirmed }, projectId }: { work: RunningWork; projectId: string | null }) {
  const old = useOld(projectId);
  const now = useNow();
  const cachedAt = useCachedTime();
  const partial = names.format(gaps.filter(({ sources }) => sources !== null && sources.assignmentsReadFailed !== true
    && (sources.assignments === "partial" || sources.assignments === "available")).map(({ name }) => name));
  const unavailable = names.format(gaps.filter(({ sources }) => sources === null).map(({ name }) => name));
  const absent = names.format(gaps.filter(({ sources }) => sources?.assignments === "unavailable" && sources.assignmentsReadFailed !== true).map(({ name }) => name));
  const failed = names.format(gaps.filter(({ sources }) => sources?.assignmentsReadFailed === true).map(({ name }) => name));
  return (
    <div className="mt-4 flex flex-col gap-1.5 text-compact text-sub empty:hidden">
      {cachedAt === null ? null : <p>Disconnected. Showing activity as of {cachedAt}.</p>}
      {old.map(({ id, name, since }) => (
        <p key={id}><b className="text-amber">Old data:</b> {name} could not be read again. Its tasks are as of {clockTime(Date.parse(since), now)}.</p>
      ))}
      {unavailable === "" ? null : <p><b className="text-amber">Project unavailable:</b> {unavailable}. Some activity may be missing.</p>}
      {partial === "" ? null : <p>{partial}. Only reported tasks are shown.</p>}
      {absent === "" ? null : <p>No task reports from {absent}.</p>}
      {gaps.map(({ id, name, sources }) => sources?.assignments === "stale"
        ? <p key={id}>{sources.assignmentsObservedAt === null ? `Task reports from ${name} are out of date.`
          : `Last task report from ${name} at ${clockTime(Date.parse(sources.assignmentsObservedAt), now)}.`}</p>
        : null)}
      {failed === "" ? null : <p>Some task reports from {failed} could not be read.</p>}
      {unconfirmed === 0 ? null : (
        <p>{unconfirmed === 1 ? "1 more task began and has not reported for an hour or more. It may have ended." : `${String(unconfirmed)} more tasks began and have not reported for an hour or more. They may have ended.`}</p>
      )}
    </div>
  );
}

/** A phone shows the Timeline beside the list of running tasks. */
export function RunningTabs({ current }: { current: "/running" | "/timeline" }) {
  const { project } = useParameters();
  return (
    <Tabs label="Running work">
      <Tab isCurrent={current === "/running"} to={linkTo("/running", { project })}>Now</Tab>
      <Tab isCurrent={current === "/timeline"} to={linkTo("/timeline", { project })}>Timeline</Tab>
    </Tabs>
  );
}

/** What the desktop's bar opens below its number of running tasks: the tasks that it counts. */
export function RunningPanel({ projectId = null }: { projectId?: string | null }) {
  const work = useWork(projectId);
  const isCertain = useIsComplete(work, projectId);
  const cachedAt = useCachedTime();
  const subagents = useRunningSubagents(projectId);
  const rows = [...work.quiet, ...work.running, ...work.waiting.filter(({ isRunning }) => isRunning)];
  return (
    <>
      <p>{subagentWords(subagents)}</p>
      {rows.length === 0
        ? <p>{subagents.verified > 0 ? "No running assignments are listed" : emptyTitle(isCertain, cachedAt)}.</p>
        : <ul className="flex flex-col gap-1.5">{rows.map((one) => <PanelRow key={one.key} work={one} />)}</ul>}
      {PAGE.isReceiver ? <MachineStatus projectId={projectId} /> : null}
      <Missing projectId={projectId} work={work} />
    </>
  );
}

function MachineStatus({ projectId }: { projectId: string | null }) {
  const now = useNow();
  const projects = useProjects().filter(({ id }) => projectId === null || id === projectId);
  const away = projects.flatMap(({ id, name, sharing }) => (sharing?.sources ?? [])
    .filter(row => PAGE.isReceiver || row.status !== "current").map(row => ({ ...row, project: name, id })));
  if (!away.length) return null;
  return (
    <div className="mt-3 flex flex-col gap-1.5 text-compact wrap-anywhere text-sub">
      {away.map((row, index) => (
        <p key={row.id + String(index)}><bdi>{row.name}</bdi>{projectId === null ? ` · ${row.project}` : ""} · {row.status}
          {row.lastContact === null ? "" : ` · Last contact ${clockTime(row.lastContact, now)}`}
          {row.lastRead == null ? "" : ` · Last successful read ${clockTime(row.lastRead, now)}`}</p>
      ))}
    </div>
  );
}
