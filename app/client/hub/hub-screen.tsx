import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";

import type { AvailableHub, HubPlan, HubSection } from "../../shared/hub.ts";
import type { HubThread } from "../../shared/hub-threads.ts";
import type { PlanVersion } from "../../shared/plan.ts";
import { type Connection, useConnection, useGeneral, useHub, useNow, useOverview, useProject } from "../data/index.ts";
import { linkTo, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { buttonClass, clockTime, EmptyState, Loading, Notice } from "../ui/index.ts";
import { shownZone } from "../zone/index.ts";
import type { Known } from "./already-here.ts";
import { ChooseProject } from "./choose-project.tsx";
import { hubEntryWords, type HubEntry, hubTimeline, type HubType, shownType } from "./activity-model.ts";
import { HubActivityLimits, HubTypeFilter } from "./activity.tsx";
import { areaOf, type HubArea, readHubColor, writeHubColor } from "./area-model.ts";
import { AreaName, ColorByChoice, PlanAncestry } from "./area.tsx";
import { computeHubDependencyReach, type PlanDependencyReach } from "./dependency-reach.ts";
import { useFirstWait, useShowAgain } from "./keep-late.ts";
import { type KeptHandle, useKept } from "./keep-model.ts";
import { keptWork, type OneOff, threadWork, workRow } from "./keep-work.ts";
import { ActivityRow, OneOffRow } from "./keep.tsx";
import { KeyLine } from "./keys.tsx";
import { countHubPlanSlices, historyMessage, hubOpenWords, hubProjectOpenSummary, type HubSliceCounts, type HubDay, staleReason, stateTone, unavailableHubMessage } from "./model.ts";
import { PlanAffects, PlanReach } from "./plan-reach.tsx";
import { PlanWaves, usePlanToggle } from "./plan-waves.tsx";
import { ReplacementMarks } from "./replacement.tsx";
import { type RepliesHandle, useReplies } from "./replies-model.ts";
import { withoutThreadRows } from "./same-session.ts";
import { StartField, StartRow } from "./start.tsx";
import { QUIET_LINK } from "./start-parts.tsx";
import { ownStarts } from "./start-words.ts";
import { type StartsHandle, useHubStarts } from "./starts-model.ts";
import { openPlanCount, stillOpenPlans } from "./still-open-model.ts";
import { PhoneHubScreen } from "./phone-hub.tsx";
import { StillOpenChoice } from "./still-open.tsx";
import { type ThreadsHandle, useHubThreads } from "./threads-model.ts";
import { ThreadRow, ThreadsSwitch } from "./threads.tsx";

/** The Hub of a single registered project, on the PC only. */
export function HubScreen() {
  const { project: projectId, plan: selectedPlan, type, still } = useParameters();
  const isPhone = useIsPhone();
  const overview = useOverview();
  const projectSection = useProject(projectId);
  const hubSection = useHub(projectId);
  const connection = useConnection();
  const now = useNow();
  useGeneral();
  const timeZone = shownZone();
  const trouble = isConnectionTrouble(connection);

  const listedName = overview?.data.projects.find(({ id }) => id === projectId)?.name ?? null;
  const placeName = hubSection?.data.name ?? projectSection?.data.name ?? listedName;

  // A paired device reads its own part of the Hub, at any width.
  if (PAGE.isPhoneListener) return <PhoneHubScreen />;

  if (isPhone) {
    return (
      <Screen place={placeName} title="Hub">
        <EmptyState
          action={<Link className={buttonClass()} to={linkTo("/plans", projectId === null ? {} : { project: projectId })}>Plans</Link>}
          icon="document"
          title="Open the Hub on your PC"
        >
          The Hub opens on the PC in a wider window.
        </EmptyState>
      </Screen>
    );
  }

  if (projectId === null) return <ChooseProject />;

  if (hubSection === null) {
    if (trouble) {
      return (
        <Screen place={placeName} title="Hub">
          <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-4 py-2">
            <ConnectionNotice connection={connection} hasSnapshot={false} />
          </div>
        </Screen>
      );
    }
    return (
      <Screen place={placeName} title="Hub">
        <Loading>Loading this project</Loading>
      </Screen>
    );
  }

  const worktreeVersions = projectSection?.data.state === "available"
    ? projectSection.data.planVersions.filter((version) => version.source.kind === "worktree")
    : [];

  return (
    <Screen place={hubSection.data.name} title="Hub">
      <HubProject
        key={projectId}
        connection={connection}
        hub={hubSection.data}
        now={now}
        selectedPlan={selectedPlan}
        stale={hubSection.stale}
        stillOpen={still === "open"}
        timeZone={timeZone}
        type={type}
        worktreeVersions={worktreeVersions}
      />
    </Screen>
  );
}

/** One project's Hub. Its T3 threads come from the server on request, and go when the person leaves the page. */
function HubProject({ hub, type, ...rest }: Omit<HubTimelineProps, "threads" | "starts" | "replies" | "kept" | "hub"> & { hub: HubSection }) {
  const threads = useHubThreads(hub.id);
  const activity = hub.status === "available" ? hub.activity : undefined;
  const kept = useKept(hub.id, `${String(type)} ${String(rest.stillOpen)}`, threads.list?.state === "read" ? threads.list : null,
    { activity: activity?.items ?? [], canRemove: activity !== undefined && !activity.partial });
  const starts = useHubStarts(hub.id, threads);
  const replies = useReplies(hub.id, threads);
  // Only the view of everything has rows that late kept items would push down.
  const isFirstWait = useFirstWait(type === null && !rest.stillOpen && kept.items === null && !kept.isUnread && !isConnectionTrouble(rest.connection));
  if (isFirstWait) return <Loading>Loading this project</Loading>;
  return hub.status === "available"
    ? <HubTimeline {...rest} hub={hub} kept={kept} replies={replies} starts={starts} threads={threads} type={shownType(type, threads.list, threads.isStale)} />
    : <UnavailablePlans connection={rest.connection} hub={hub} kept={kept} now={rest.now} replies={replies} starts={starts} threads={threads} timeZone={rest.timeZone} />;
}

/** Threads and one-offs do not depend on plans, so they and the box stay when a project's plans cannot be read. */
function UnavailablePlans({ hub, connection, now, timeZone, threads, starts, replies, kept }: Pick<HubTimelineProps, "connection" | "now" | "timeZone" | "threads" | "starts" | "replies" | "kept"> & {
  hub: Extract<HubSection, { status: "unavailable" }>;
}) {
  // Without plans no session record is read, so a one-off can only be removed.
  const { oneOffs } = keptWork(kept.items ?? [], []);
  const work = threadWork(oneOffs, [], threads.list, replies.rows);
  const oneOffList = useListedOneOffs(withoutWorkOfThreads(oneOffs, work), kept);
  const { days, undated } = hubTimeline([], [], null, timeZone, now, replies.rows, ownStarts(starts.starts ?? [], threads.list), replies.marks, oneOffList.shown);
  const { openThread, toggleThread, showThread, sought, clearSought } = useOpenThread();
  return (
    <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-4 py-2">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">{hub.name}</h2>
      </header>
      {isConnectionTrouble(connection) ? <ConnectionNotice connection={connection} hasSnapshot /> : null}
      <KeptUnread kept={kept} />
      <KeptStatus kept={kept} />
      <Rail
        days={days} hub={hub} showsThreads starts={starts} threads={threads} known={knownOf([], replies.rows)} onThread={showThread} undated={undated}
        rowOf={(entry) => entry.kind === "start" ? <StartRow key={entry.key} byArea={false} handle={starts} list={threads.list} start={entry.start} />
          : entry.kind === "oneoff" ? <OneOffRow key={entry.key} byArea={false} kept={kept} oneOff={entry.oneOff} /> : entry.kind !== "thread" ? null : (
          <ThreadRow
            key={entry.key} byArea={false} hasMore={hasMoreThreads(threads)} isOpen={openThread === entry.thread.key} projectId={hub.id} replies={replies} starts={starts} thread={entry.thread}
            sought={sought?.key === entry.thread.key ? sought.time : null}
            kept={kept} work={work.get(entry.thread.key)}
            onOpen={showThread}
            onSought={clearSought}
            onToggle={() => { toggleThread(entry.thread.key); }}
          />
        )}
      />
      <OlderOneOffs count={oneOffList.older} onShowAll={oneOffList.showAll} />
      <EmptyState icon="warning" title={hub.reason === "missing-folder" ? "Folder missing" : "Plans unavailable"}>
        {unavailableHubMessage(hub.reason)}
        {hub.reason === "missing-folder" ? <code className="mt-3 block font-mono text-sm wrap-anywhere text-ink">upshot dashboard move {hub.id} NEW_FOLDER</code> : null}
      </EmptyState>
      <KeyLine hasBox={hasBoxOf(threads, starts)} hasFilters={false} />
    </div>
  );
}

/** The one-offs that no thread's row stands for. */
function withoutWorkOfThreads(oneOffs: readonly OneOff[], work: ReadonlyMap<string, { oneOffs: readonly OneOff[] }>): OneOff[] {
  const inThreads = new Set([...work.values()].flatMap((one) => one.oneOffs));
  return oneOffs.filter((one) => !inThreads.has(one));
}

/** Says that the kept items could not be read, so that their absence is not taken for none. */
function KeptUnread({ kept }: { kept: KeptHandle }) {
  return kept.isUnread ? (
    <p className="text-compact text-amber" role="status">Your PC did not say what you kept. <button className={QUIET_LINK} type="button" onClick={kept.reload}>Try again</button></p>
  ) : null;
}

/** How many one-offs the page lists until the person asks for the rest. Nothing is cut in the records. */
const ONE_OFFS_AT_ONCE = 50;

/** The newest of the one-offs that a view lists, those with a line, and how many are left out. */
function useListedOneOffs(listed: readonly OneOff[], kept: KeptHandle): { shown: readonly OneOff[]; older: number; showAll: () => void } {
  const [showsAll, setShowsAll] = useState(false);
  const time = ({ item }: OneOff) => Date.parse(item.startedAt ?? "1970-01-01");
  const newest = new Set([...listed].sort((a, b) => time(b) - time(a)).slice(0, ONE_OFFS_AT_ONCE));
  const shown = showsAll ? listed : listed.filter((one) => newest.has(one) || kept.lines.has(workRow(one.item.id)));
  return { shown, older: listed.length - shown.length, showAll: () => { setShowsAll(true); } };
}

function OlderOneOffs({ count, onShowAll }: { count: number; onShowAll: () => void }) {
  return count === 0 ? null : (
    <p className="text-compact text-sub">
      {String(count)} older {count === 1 ? "one-off is" : "one-offs are"} not listed here.{" "}
      <button className={QUIET_LINK} type="button" onClick={onShowAll}>Show all</button>
    </p>
  );
}

/** What the last choice did, for a screen reader. */
function KeptStatus({ kept }: { kept: KeptHandle }) {
  return <p className="sr-only" role="status">{kept.said}</p>;
}

/** One thread is open at a time. Its messages go with it when it closes. `sought` is the one that the box last pointed to. */
function useOpenThread() {
  const [openThread, setOpenThread] = useState<string | null>(null);
  const [sought, setSought] = useState<{ key: string; time: number } | null>(null);
  const clearSought = useCallback(() => { setSought(null); }, []);
  return {
    openThread, sought, clearSought,
    toggleThread: (key: string) => {
      setSought(null);
      setOpenThread((open) => open === key ? null : key);
    },
    showThread: (key: string) => {
      setOpenThread(key);
      setSought({ key, time: performance.now() });
    },
  };
}

/** Whether the Hub has its box, which needs T3 actions and a T3 that this PC supports. */
function hasBoxOf(threads: ThreadsHandle, starts: StartsHandle): boolean {
  return starts.starts !== null && threads.list?.state !== "unsupported";
}

function hasMoreThreads({ list }: ThreadsHandle): boolean {
  return list?.state === "read" && list.more > 0;
}

/** What the box can point to: the plans and the thread rows. */
function knownOf(plans: readonly HubPlan[], threads: readonly HubThread[]): Known[] {
  return [
    ...plans.map(({ name, title, firstSeenAt }): Known => ({ kind: "plan", key: name, title, time: firstSeenAt })),
    ...threads.map(({ key, title, startedAt }): Known => ({ kind: "thread", key, title, time: startedAt })),
  ];
}

/** The vertical timeline: the box and the T3 actions at its top, then each day, and what has no date at its end. */
function Rail({ hub, days, undated = [], threads, starts, known, onThread, showsThreads, rowOf }: {
  hub: HubSection;
  days: readonly HubDay<HubEntry>[];
  undated?: readonly HubEntry[];
  threads: ThreadsHandle;
  starts: StartsHandle;
  known: readonly Known[];
  onThread: (key: string) => void;
  /** Whether the filters let the threads in. A thread with a draft stays without that. */
  showsThreads: boolean;
  rowOf: (entry: HubEntry) => ReactNode;
}) {
  const hasBox = hasBoxOf(threads, starts);
  return (
    <div className="relative ml-1.5 border-l border-edge pl-6">
      {hasBox ? <StartField handle={starts} hub={hub} known={known} onThread={onThread} /> : null}
      <ThreadsSwitch handle={threads} isBelowBox={hasBox} showsThreads={showsThreads} />
      {days.map((group) => (
        <section key={group.key} aria-label={group.label} className="mb-6 last:mb-0">
          <div className="relative mb-1.5 flex items-center gap-3 px-2.5">
            <span aria-hidden="true" className="absolute top-1/2 -left-[1.8125rem] h-px w-2.5 bg-dim" />
            <h3 className="label text-ink">{group.label}</h3>
            <span className="text-xs text-dim">{hubEntryWords(group.items)}</span>
          </div>
          <ul className="flex flex-col gap-0.5">{group.items.map(rowOf)}</ul>
        </section>
      ))}

      {undated.length > 0 ? (
        <section aria-label="Start date unknown" className="mb-2">
          <div className="relative mb-1.5 flex items-center gap-3 px-2.5">
            <span aria-hidden="true" className="absolute top-1/2 -left-[1.8125rem] h-px w-2.5 bg-dim" />
            <h3 className="label text-sub">Start date unknown</h3>
            <span className="text-xs text-dim">{hubEntryWords(undated)}</span>
          </div>
          <ul className="flex flex-col gap-0.5">{undated.map(rowOf)}</ul>
        </section>
      ) : null}
    </div>
  );
}

interface HubTimelineProps {
  hub: AvailableHub;
  stale: { since: string; reason: "timeout" | "crash" | "error" } | null;
  connection: Connection;
  now: number;
  timeZone: string | undefined;
  selectedPlan: string | null;
  stillOpen: boolean;
  type: HubType | null;
  worktreeVersions: readonly PlanVersion[];
  threads: ThreadsHandle;
  starts: StartsHandle;
  replies: RepliesHandle;
  kept: KeptHandle;
}

function HubTimeline({ hub, stale, connection, now, timeZone, selectedPlan, stillOpen, type, worktreeVersions, threads, starts, replies, kept }: HubTimelineProps) {
  const trouble = isConnectionTrouble(connection);
  const [color, setColor] = useState(() => readHubColor(localStorage));
  const areas = hub.areas ?? [];
  const byArea = color === "area" && areas.length > 0;
  const activity = hub.activity?.items ?? [];
  const threadRows = replies.rows;
  const startRows = ownStarts(starts.starts ?? [], threads.list);
  const threadCount = threadRows.length + startRows.length;
  const hasThreads = threads.list?.state === "read";
  const { openThread, toggleThread, showThread, sought, clearSought } = useOpenThread();
  const { oneOffs, rest } = keptWork(kept.items ?? [], activity);
  // Until the kept items are known, the page cannot say which activity is a one-off, so those rows and counts wait.
  const waits = kept.items === null && !kept.isUnread && !trouble;
  const recent = waits ? [] : rest;
  const work = threadWork(oneOffs, recent, threads.list, threadRows);
  // Under one type, or with "Still open", the item has a row of its own, and a thread's row gets no menu for it.
  const narrowed = stillOpen && hub.plans.length > 0;
  const menuWork = type === null && !narrowed ? work : undefined;
  // In the timeline of everything, one row stands for a session. Under one type alone no thread row could stand for one.
  const apart = withoutThreadRows(recent, threads.list, threadRows);
  const apartOneOffs = withoutWorkOfThreads(oneOffs, work);
  const oneOffList = useListedOneOffs(type === null ? apartOneOffs : oneOffs, kept);
  const olderOneOffs = narrowed || (type !== null && type !== "oneoff") ? 0 : oneOffList.older;
  const countsByPlan = new Map(hub.plans.map((plan) => [plan.name, countHubPlanSlices(plan, hub.slices)]));
  const openPlans = stillOpenPlans(hub.plans, countsByPlan);
  // Activity and threads have no slices to count, so "Still open" shows plans alone, whatever type the address names. Only a start
  // without a thread, and a thread with a draft or a reply that did not end well, stay beside them, because the person has to know of those.
  const openStarts = startRows.filter(({ state }) => state !== "started");
  const markedRows = threadRows.filter(({ key }) => replies.marks.has(key));
  const { boxes } = replies;
  // Before the browser draws the next view, a row that was only held in this one goes.
  useLayoutEffect(() => () => { boxes.release(); }, [boxes, narrowed, type]);
  const { days, undated } = hubTimeline(
    narrowed ? openPlans : hub.plans, narrowed ? [] : type === null ? apart : recent, narrowed ? null : type, timeZone, now,
    narrowed ? markedRows : threadRows, narrowed ? openStarts : startRows, replies.marks, narrowed ? [] : oneOffList.shown, kept.stays);
  const openShown = [...days.flatMap((day) => day.items), ...undated]
    .some((entry) => entry.kind === "plan" && entry.plan.name === selectedPlan);
  const reachByPlan = computeHubDependencyReach(hub.plans, hub.slices);
  const projectOpen = hubProjectOpenSummary([...countsByPlan.values()].map((counts) => ({ counts })));
  const planCount = hub.plans.length;
  const showsTypes = !narrowed && (activity.length > 0 || oneOffs.length > 0 || threadCount > 0 || type !== null);
  const openSummary = projectOpen.open > 0 || projectOpen.atLeast
    ? `${projectOpen.atLeast ? "at least " : ""}${String(projectOpen.open)} ${projectOpen.open === 1 ? "slice" : "slices"} still open`
    : planCount > 0 ? "none still open" : null;
  const rowOf = (entry: HubEntry) => entry.kind === "activity" ? <ActivityRow key={entry.key} item={entry.item} kept={kept} /> : entry.kind === "oneoff" ? (
    <OneOffRow key={entry.key} byArea={byArea} kept={kept} oneOff={entry.oneOff} />
  ) : entry.kind === "start" ? (
    <StartRow key={entry.key} byArea={byArea} handle={starts} list={threads.list} start={entry.start} />
  ) : entry.kind === "thread" ? (
    <ThreadRow
      key={entry.key}
      byArea={byArea}
      hasMore={hasMoreThreads(threads)}
      isOpen={openThread === entry.thread.key}
      projectId={hub.id}
      replies={replies}
      starts={starts}
      sought={sought?.key === entry.thread.key ? sought.time : null}
      kept={kept}
      work={menuWork?.get(entry.thread.key)}
      onOpen={showThread}
      onSought={clearSought}
      thread={entry.thread}
      onToggle={() => { toggleThread(entry.thread.key); }}
    />
  ) : (
    <PlanRow
      key={entry.key}
      area={byArea ? areaOf(entry.plan, areas) : undefined}
      counts={countsByPlan.get(entry.plan.name) ?? countHubPlanSlices(entry.plan, hub.slices)}
      hub={hub}
      plan={entry.plan}
      reach={reachByPlan.get(entry.plan.name)}
      selected={selectedPlan === entry.plan.name}
      starts={hasBoxOf(threads, starts) ? starts : undefined}
      anotherIsOpen={openShown && selectedPlan !== entry.plan.name}
      isPending={kept.items === null}
      worktrees={worktreeVersions.filter((version) => version.plan === entry.plan.name)}
    />
  );

  return (
    <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-4 py-2">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">{hub.name}</h2>
        <p className="text-compact text-sub">
          {String(planCount)} {planCount === 1 ? "plan" : "plans"}
          {openSummary === null ? null : <> · {openSummary}</>}
          {" · "}
          <span className="font-mono text-xs text-dim">{hub.branch} @ {hub.commit.slice(0, 7)}</span>
          {" · "}as last fetched
        </p>
      </header>

      {trouble ? <ConnectionNotice connection={connection} hasSnapshot /> : null}
      {stale === null ? null : (
        <Notice icon="warning" level={2} title="Showing an earlier read">
          The latest Hub snapshot could not be read ({staleReason(stale.reason)}), so this view is from {clockTime(Date.parse(stale.since), now)}.
        </Notice>
      )}
      {hub.history === "available" ? null : (
        <Notice icon="clock" level={2} title="Some start dates are unknown">
          {historyMessage(hub.history)}
        </Notice>
      )}

      {hub.plans.length === 0 ? null : (
        <StillOpenChoice
          aside={areas.length === 0 ? null : (
            <ColorByChoice color={color} onChoose={(next) => { setColor(next); writeHubColor(next, localStorage); }} />
          )}
          hiddenActivity={apart.length}
          hiddenOneOffs={apartOneOffs.length}
          hiddenThreads={threadCount - openStarts.length - markedRows.length}
          hiddenPlans={planCount - openPlans.length}
          isOn={narrowed}
          {...openPlanCount(openPlans, countsByPlan)}
          projectId={hub.id}
          selectedPlan={selectedPlan}
          type={type}
        />
      )}
      {!showsTypes ? null : (
        <HubTypeFilter activityCount={waits ? null : rest.length} oneOffCount={kept.items === null ? null : oneOffs.length} mergedCount={recent.length - apart.length + oneOffs.length - apartOneOffs.length} byArea={byArea} planCount={planCount} projectId={hub.id} selectedPlan={selectedPlan} threads={{ rows: threadCount, isSure: !threads.isStale && (hasThreads || threads.list?.state === "off"), isOffered: hasThreads || threadCount > 0 || type === "thread" }} type={type} />
      )}
      {narrowed || hub.activity === undefined || (type !== null && type !== "activity") ? null : <HubActivityLimits activity={hub.activity} />}
      {narrowed ? null : <KeptUnread kept={kept} />}
      <KeptStatus kept={kept} />

      <Rail
        days={days} hub={hub} known={knownOf(hub.plans, threadRows)} onThread={showThread} rowOf={rowOf}
        showsThreads={!narrowed && (type === null || type === "thread")} starts={starts} threads={threads} undated={undated}
      />
      <OlderOneOffs count={olderOneOffs} onShowAll={oneOffList.showAll} />
      {narrowed && openPlans.length === 0 ? (
        <EmptyState icon="check" title="Nothing still open">
          No plan on <span className="font-mono">{hub.branch}</span> has a slice left to build.
        </EmptyState>
      ) : planCount === 0 && (type === "plan" || (!waits && type === null && activity.length === 0 && oneOffs.length === 0 && threadCount === 0)) ? (
        <EmptyState icon="document" title="This project has no plans">
          No plans were found on <span className="font-mono">{hub.branch}</span> as last fetched.
        </EmptyState>
      ) : days.length > 0 || undated.length > 0 ? null : waits && type !== "thread" && type !== "plan" ? (
        <Loading>Reading what you kept</Loading>
      ) : type === "oneoff" ? (
        // Without an answer, the lines above say what is missing.
        kept.items === null ? null : <EmptyState icon="list" title="No one-offs yet">Keep something from recent activity to make one.</EmptyState>
      ) : type === "thread" ? (
        // Without a list, the line at the top of the timeline says why.
        hasThreads ? <EmptyState icon="message" title="No threads yet">T3 Code has no thread in this project.</EmptyState>
          : threads.list === null ? <Loading>Reading the threads</Loading> : null
      ) : (
        <EmptyState icon="list" title="No recent activity">
          No record that Upshot still holds is without a plan of this commit.
        </EmptyState>
      )}
      <KeyLine hasBox={hasBoxOf(threads, starts)} hasFilters={showsTypes || planCount > 0} />
    </div>
  );
}

interface PlanRowProps {
  hub: AvailableHub;
  /** The plan's area, only while color stands for area. */
  area?: HubArea | undefined;
  plan: HubPlan;
  counts: HubSliceCounts;
  reach?: PlanDependencyReach | undefined;
  selected: boolean;
  anotherIsOpen: boolean;
  /** Set while rows that the kept items decide are still to come. */
  isPending: boolean;
  worktrees: readonly PlanVersion[];
  /** Set while the Hub has its box. */
  starts: StartsHandle | undefined;
}

function PlanRow({ hub, area, plan, counts, reach, selected, anotherIsOpen, isPending, worktrees, starts }: PlanRowProps) {
  const projectId = hub.id;
  const toggle = usePlanToggle(projectId, plan.name, selected, anotherIsOpen);
  const rowRef = useRef<HTMLDivElement>(null);
  const wasSelected = useRef(selected);
  useEffect(() => {
    // A close that goes back restores the earlier scroll position, which can leave the row with the focus out of view. This runs after that.
    const closedHere = wasSelected.current && !selected && rowRef.current?.contains(document.activeElement) === true;
    wasSelected.current = selected;
    if (selected || closedHere) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  useShowAgain(rowRef, selected, isPending);

  const openText = hubOpenWords(counts);
  const isReplaced = counts.isReplaced;
  const stateLabel = plan.state ?? "state unknown";

  return (
    <li
      className={`relative rounded-xl transition-colors ${selected ? "bg-sky/10 ring-1 ring-sky/40" : "hover:bg-hover"}`}
      data-plan={plan.name}
    >
      <span aria-hidden="true" className="pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center">
        <i className={`block size-2.25 rounded-[2.5px] ring-[3px] ring-bg ${area === undefined
          ? isReplaced ? "border-[1.5px] border-dim bg-bg" : "bg-sky"
          : `${area.color ?? "text-dim"} ${isReplaced ? "border-[1.5px] border-current bg-bg" : "bg-current"}`}`} />
      </span>

      <div ref={rowRef} className="flex min-h-9.5 flex-wrap items-baseline gap-x-2.5 gap-y-1 px-2.5 py-2">
        <span className={`inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium ${area === undefined ? "text-sky" : "text-sub"}`}>
          Plan
        </span>
        <Link
          {...toggle}
          aria-current={selected ? "true" : undefined}
          data-hub-stop
          className={`min-w-0 text-sm underline-offset-2 hover:underline ${isReplaced ? "font-normal text-sub" : "font-medium text-ink"}`}
        >
          {plan.title}
        </Link>

        <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-px text-2xs leading-4 ${stateTone(plan.state)}`}>
          {stateLabel}
        </span>

        <span className="ml-auto flex flex-wrap items-baseline gap-x-2 text-xs text-sub">
          {counts.total > 0 || counts.unreadable > 0 ? (
            <span>
              {String(counts.merged)} merged
              {openText === null ? null : <> · <span className={counts.isContradictory ? "text-amber" : undefined}>{openText}</span></>}
            </span>
          ) : (
            <span>No slices</span>
          )}
          {area === undefined ? null : <AreaName area={area} />}
        </span>

        <ReplacementMarks hub={hub} plan={plan} />

        <div className="flex basis-full flex-wrap items-baseline gap-x-4">
          {reach === undefined ? null : <PlanReach projectId={projectId} reach={reach} />}
          <PlanAffects affects={plan.affects} />
        </div>

        {worktrees.length > 0 ? (
          <span className="flex flex-wrap items-center gap-1.5 basis-full pl-0 text-xs text-dim">
            {worktrees.map((version) => (
              <Link
                key={version.source.kind === "worktree" ? version.source.id : version.plan}
                className="inline-flex items-center gap-1 rounded-md border border-edge px-1.5 py-0.5 font-mono text-2xs text-sub hover:border-edge-strong hover:text-ink"
                to={linkTo("/plan", {
                  project: projectId,
                  plan: plan.name,
                  worktree: version.source.kind === "worktree" ? version.source.id : null,
                })}
              >
                {version.source.kind === "worktree" ? version.source.branch ?? "another worktree" : "worktree"}
              </Link>
            ))}
          </span>
        ) : null}
      </div>
      {selected ? (
        <>
          <PlanAncestry hub={hub} plan={plan} />
          <PlanWaves hub={hub} plan={plan} starts={starts} />
        </>
      ) : null}
    </li>
  );
}

function isConnectionTrouble(connection: Connection): boolean {
  return connection === "unreachable" || connection === "updated";
}

function ConnectionNotice({ connection, hasSnapshot }: { connection: Connection; hasSnapshot: boolean }) {
  if (connection === "updated") {
    return (
      <Notice icon="retry" level={2} title="Upshot was updated">
        Reload this page to open the Hub on the current version.
      </Notice>
    );
  }
  return (
    <Notice icon="offline" level={2} title={hasSnapshot ? "Can't reach Upshot" : "Can't reach the PC"}>
      {hasSnapshot
        ? "Showing the last Hub snapshot received by this session while reconnecting."
        : "The Hub cannot load while the server is unreachable. It will load automatically when the connection returns."}
    </Notice>
  );
}
