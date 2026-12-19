import type { ReactNode } from "react";

import { useConnection, useDataTime, useInbox, useNow, useOldProjects, useOverview, useProjects } from "../data/index.ts";
import { linkTo, ProjectFilter, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { clockTime, EmptyState, Tab, Tabs } from "../ui/index.ts";
import { PanelRow, QuietCard, WorkRow } from "./rows.tsx";
import { type RunningWork, runningWork } from "./tasks.ts";

function useWork(projectId: string | null): RunningWork {
  const listed = useOverview()?.data.projects ?? [];
  const projects = useProjects();
  const inbox = useInbox()?.data ?? null;
  return runningWork({ listed, projects, inbox, projectId });
}

function useOld(projectId: string | null): ReturnType<typeof useOldProjects> {
  return useOldProjects().filter(({ id }) => projectId === null || id === projectId);
}

/** Whether the lists hold every task, so that an empty one means that nothing runs. */
function useIsComplete({ gaps, unconfirmed }: RunningWork, projectId: string | null): boolean {
  return useOld(projectId).length === 0 && gaps.length === 0 && unconfirmed === 0;
}

/** Running tasks: the quiet ones first, then the rest, then those that wait. */
export function RunningScreen() {
  const overview = useOverview();
  const isPhone = useIsPhone();
  const { project } = useParameters();
  const work = useWork(project);
  const isCertain = useIsComplete(work, project);
  const isAway = useConnection() === "unreachable";
  const time = clockTime(useDataTime(), useNow());
  const countOf = (id: string | null) => (id === null ? overview?.data : overview?.data.projects.find((one) => one.id === id))?.activeCount.verified ?? 0;
  const { quiet, running, waiting } = work;
  return (
    <Screen title="Running" top={isPhone ? <RunningTabs current="/running" /> : null}>
      {isPhone ? <ProjectFilter countOf={countOf} path="/running" /> : null}
      <div className="max-w-3xl">
        {quiet.length + running.length + waiting.length === 0 ? <div className="mt-4"><Nothing hasProjects={overview?.data.projects.length !== 0} isCertain={isCertain} since={isAway ? time : null} /></div> : null}
        {quiet.length === 0 ? null : (
          <Group count={quiet.length} title="Quiet too long"><ul className="flex flex-col gap-2.5">{quiet.map((one) => <QuietCard key={one.key} work={one} />)}</ul></Group>
        )}
        {running.length === 0 ? null : <Group count={running.length} title={isAway ? `Running at ${time}` : "Running"}><List>{running.map((one) => <WorkRow key={one.key} work={one} />)}</List></Group>}
        {waiting.length === 0 ? null : <Group count={waiting.length} title="Waiting"><List>{waiting.map((one) => <WorkRow key={one.key} work={one} />)}</List></Group>}
        <Missing projectId={project} work={work} />
      </div>
    </Screen>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return <section><h2 className="label mt-5 mb-2">{title} <b className="text-sub">{count}</b></h2>{children}</section>;
}

function List({ children }: { children: ReactNode }) {
  return <ul className="overflow-hidden rounded-2xl border border-edge bg-surface">{children}</ul>;
}

/** `since` is the time of the data while the server is away. */
function Nothing({ hasProjects, isCertain, since }: { hasProjects: boolean; isCertain: boolean; since: string | null }) {
  if (!hasProjects) return <EmptyState icon="pulse" title="No projects yet">The tasks of your projects will be listed here once a project is on the dashboard.</EmptyState>;
  return isCertain
    ? <EmptyState icon="pulse" title={since === null ? "Nothing is running" : `Nothing ran at ${since}`}>A task is listed here from its start to its end, with its last checkpoint.</EmptyState>
    : <EmptyState icon="pulse" title="No running task is known">Some tasks may be missing here, for the reason below.</EmptyState>;
}

const names = new Intl.ListFormat("en");

/** What the lists may lack, and why. */
function Missing({ work: { gaps, unconfirmed }, projectId }: { work: RunningWork; projectId: string | null }) {
  const old = useOld(projectId);
  const now = useNow();
  const namesOf = (isRead: boolean) => names.format(gaps.filter((gap) => gap.isRead === isRead).map(({ name }) => name));
  const partly = namesOf(true);
  const unread = namesOf(false);
  return (
    <div className="mt-4 flex flex-col gap-1.5 text-compact text-sub empty:hidden">
      {old.map(({ id, name, since }) => (
        <p key={id}><b className="text-amber">Old data:</b> {name} could not be read again. Its tasks are as of {clockTime(Date.parse(since), now)}.</p>
      ))}
      {unread === "" ? null : <p><b className="text-amber">Not read:</b> {unread}. Tasks there are missing from this list.</p>}
      {partly === "" ? null : <p>This list may be incomplete: not every task report of {partly} could be read.</p>}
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
export function RunningPanel() {
  const work = useWork(null);
  const isCertain = useIsComplete(work, null);
  const rows = [...work.quiet, ...work.running, ...work.waiting.filter(({ isRunning }) => isRunning)];
  return (
    <>
      {rows.length === 0
        ? <p>{isCertain ? "Nothing is running." : "No running task is known."}</p>
        : <ul className="flex flex-col gap-1.5">{rows.map((one) => <PanelRow key={one.key} work={one} />)}</ul>}
      <Missing projectId={null} work={work} />
    </>
  );
}
