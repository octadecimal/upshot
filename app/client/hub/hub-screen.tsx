import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { HubLinks, useHubLink, useHubLinkResolver } from "./links.ts";

import type { AvailableHub, HubActivityItem, HubPlan, HubSection } from "../../shared/hub.ts";
import type { HubThread } from "../../shared/hub-threads.ts";
import type { PlanVersion } from "../../shared/plan.ts";
import { type Connection, useConnection, useGeneral, useHub, useNow, useOverview, useProjectSnapshot } from "../data/index.ts";
import { areaName, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { useHeldPlaces } from "./held-places.ts";
import { placeHubRows } from "./project-rows.ts";
import { PAGE } from "../page/index.ts";
import { buttonClass, clockTime, EmptyState, Loading, Notice } from "../ui/index.ts";
import { shownZone } from "../zone/index.ts";
import type { Known } from "./already-here.ts";
import { archiveChoice, ArchivedChip, ArchivedChoice, ArchivedNarrow, ArchivedNote, BringBack, LeftRow, NothingArchived, usePlanPlace } from "./archive.tsx";
import { ofView, planRow } from "./archive-model.ts";
import { ChooseProject } from "./choose-project.tsx";
import { hubEntryWords, type HubEntry, hubTimeline, type HubType, shownType } from "./activity-model.ts";
import { HubActivityLimits, HubTypeFilter } from "./activity.tsx";
import { areaOf, type HubArea, readHubColor, writeHubColor } from "./area-model.ts";
import { AreaName, ColorByChoice, PlanAncestry } from "./area.tsx";
import { computeHubDependencyReach, type PlanDependencyReach } from "./dependency-reach.ts";
import { AttachedList } from "./attach.tsx";
import { type AttachHandle, useAttach } from "./attach-state.ts";
import { useFirstWait, useShowAgain } from "./keep-late.ts";
import { type KeptHandle, useKept } from "./keep-model.ts";
import { keptWork, type OneOff, threadRow, threadWork, workRow } from "./keep-work.ts";
import { ActivityRow, OneOffRow, ResultLine } from "./keep.tsx";
import { KeyLine } from "./keys.tsx";
import { countHubPlanSlices, historyMessage, hubOpenWords, hubProjectOpenSummary, type HubSliceCounts, type HubDay, staleReason, stateTone, unavailableHubMessage } from "./model.ts";
import { PlanAffects, PlanReach } from "./plan-reach.tsx";
import { PlanWaves, usePlanToggle } from "./plan-waves.tsx";
import { ReplacementMarks } from "./replacement.tsx";
import { useRowFocus } from "./row-focus.ts";
import { RowMenu } from "./row-menu.tsx";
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
  const { project: projectId, area: requestedArea, plan: selectedPlan, type, still, only } = useParameters();
  const isPhone = useIsPhone();
  const overview = useOverview();
  const projectSection = useProjectSnapshot(projectId);
  const projectLink = useHubLinkResolver(projectSection?.data, requestedArea, isPhone);
  const hubSection = useHub(projectId);
  const connection = useConnection();
  const now = useNow();
  useGeneral();
  const timeZone = shownZone();
  const trouble = isConnectionTrouble(connection);

  const listedName = overview?.data.projects.find(({ id }) => id === projectId)?.name ?? null;
  const placeName = hubSection?.data.name ?? projectSection?.data.name ?? listedName;

  const area = !isPhone && projectSection?.data.state === "available" && projectSection.data.projects?.length
    && (requestedArea === "" || (requestedArea !== null && projectSection.data.projects.includes(requestedArea))) ? requestedArea : null;
  const versions = projectSection?.data.state === "available" ? projectSection.data.planVersions : null;
  const worktreeVersions = useMemo(() => versions?.filter((version) => version.source.kind === "worktree") ?? [], [versions]);

  // A paired device reads its own part of the Hub, at any width.
  if (PAGE.isPhoneListener) return <HubLinks value={projectLink}><PhoneHubScreen /></HubLinks>;

  if (isPhone) {
    return (
      <Screen place={placeName} title="Hub">
        <EmptyState
          action={<Link className={buttonClass()} to={projectLink("/plans", projectId === null ? {} : { project: projectId })}>Plans</Link>}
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

  return (
    <HubLinks value={projectLink}>
      <Screen place={hubSection.data.name} title="Hub">
        <HubProject
          key={projectId}
          area={hubSection.data.status === "available" && hubSection.data.projects?.length ? area : null}
          connection={connection}
          hub={hubSection.data}
          isArchive={only === "archived"}
          now={now}
          selectedPlan={selectedPlan}
          stale={hubSection.stale}
          stillOpen={still === "open"}
          timeZone={timeZone}
          type={type}
          worktreeVersions={worktreeVersions}
        />
      </Screen>
    </HubLinks>
  );
}

/** One project's Hub. Its T3 threads come from the server on request, and go when the person leaves the page. */
function HubProject({ hub, type, ...rest }: Omit<HubTimelineProps, "threads" | "starts" | "replies" | "kept" | "hub"> & { hub: HubSection }) {
  const threads = useHubThreads(hub.id);
  const activity = hub.status === "available" ? hub.activity : undefined;
  const { isArchive, stillOpen } = rest;
  const kept = useKept(hub.id, JSON.stringify([rest.area, type, stillOpen, isArchive]), isArchive, threads.list?.state === "read" ? threads.list : null,
    { activity: activity?.items ?? [], canRemove: activity !== undefined && !activity.partial, plans: hub.status === "available" ? hub.plans : null });
  const starts = useHubStarts(hub.id, threads);
  const replies = useReplies(hub.id, threads);
  // Late kept items push rows down in the view of everything, and take archived plans out of each view with plans.
  const awaitsKept = (type === null || type === "plan" || stillOpen || isArchive) && kept.items === null && !kept.isUnread;
  // A thread's pull can add a question under a one-off. An off switch is already an answer.
  const awaitsThreads = type === "oneoff" && !stillOpen && !isArchive && threads.list === null && !threads.isStale;
  const isFirstWait = useFirstWait((awaitsKept || awaitsThreads) && !isConnectionTrouble(rest.connection));
  if (isFirstWait) return <Loading>Loading this project</Loading>;
  return hub.status === "available"
    ? <HubTimeline {...rest} hub={hub} kept={kept} replies={replies} starts={starts} threads={threads} type={shownType(type, threads.list, threads.isStale)} />
    : <UnavailablePlans connection={rest.connection} hub={hub} kept={kept} now={rest.now} isArchive={isArchive} replies={replies} starts={starts} threads={threads} timeZone={rest.timeZone} type={type} />;
}

/** Threads and one-offs do not depend on plans, so they and the box stay when a project's plans cannot be read. */
function UnavailablePlans({ hub, connection, now, timeZone, threads, starts, replies, kept, isArchive, type }: Pick<HubTimelineProps, "connection" | "now" | "timeZone" | "threads" | "starts" | "replies" | "kept" | "isArchive" | "type"> & {
  hub: Extract<HubSection, { status: "unavailable" }>;
}) {
  useRowFocus();
  // Without plans no session record is read, so a one-off can only be removed.
  const { oneOffs } = keptWork(kept.items ?? [], []);
  const sides = ofView(oneOffs, oneOffRow, kept.archived, isArchive, kept.left);
  const work = threadWork(sides.here, [], threads.list, replies.rows);
  const attach = useAttach({ projectId: hub.id, kept, plans: null, areas: null, recent: [], work, type: null, isNarrowed: isArchive, selectedPlan: null });
  const oneOffList = useListedOneOffs(isArchive ? sides.shown : withoutWorkOfThreads(sides.shown, threadWork(sides.shown, [], threads.list, replies.rows)), kept, attach);
  const { days, undated } = isArchive ? hubTimeline([], [], null, timeZone, now, [], [], new Map(), oneOffList.shown)
    : hubTimeline([], [], null, timeZone, now, replies.rows, ownStarts(starts.starts ?? [], threads.list), replies.marks, oneOffList.shown);
  const isEmpty = days.length === 0 && undated.length === 0;
  const archivedCount = kept.items === null ? null : oneOffs.filter((one) => kept.archived.has(oneOffRow(one))).length;
  const hidesPlans = [...kept.archived].some((row) => row.startsWith(planRow("")));
  const { openThread, toggleThread, showThread, sought, clearSought } = useOpenThread();
  return (
    <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-4 py-2">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">{hub.name}</h2>
      </header>
      {isConnectionTrouble(connection) ? <ConnectionNotice connection={connection} hasSnapshot /> : null}
      <KeptUnread kept={kept} />
      <KeptStatus kept={kept} />
      {isArchive || hidesPlans || oneOffs.length > 0 ? <ArchivedNarrow atLeast={hidesPlans} count={archivedCount} isOn={isArchive} projectId={hub.id} type={type} /> : null}
      {isArchive && hidesPlans ? <p className="text-compact text-sub">Archived plans are listed here once the plans can be read again.</p> : null}
      {isArchive && isEmpty ? <NothingArchived hidesPlans={hidesPlans} kept={kept} /> : <Rail
        days={days} hub={hub} isBare={isArchive} left={kept.left} showsThreads starts={starts} threads={threads} known={knownOf([], replies.rows)} onThread={showThread} undated={undated}
        rowOf={(entry) => kept.left.has(entry.key) ? <LeftRow key={entry.key} isSelected={false} kept={kept} row={entry.key} /> : entry.kind === "start" ? <StartRow key={entry.key} byArea={false} handle={starts} list={threads.list} start={entry.start} />
          : entry.kind === "oneoff" ? <OneOffRow key={entry.key} attach={attach} byArea={false} kept={kept} oneOff={entry.oneOff} /> : entry.kind !== "thread" ? null : (
          <ThreadRow
            key={entry.key} byArea={false} hasMore={hasMoreThreads(threads)} isOpen={openThread === entry.thread.key} projectId={hub.id} replies={replies} starts={starts} thread={entry.thread}
            sought={sought?.key === entry.thread.key ? sought.time : null}
            attach={attach} kept={kept} work={work.get(entry.thread.key)}
            onOpen={showThread}
            onSought={clearSought}
            onToggle={() => { toggleThread(entry.thread.key); }}
          />
        )}
      />}
      <OlderOneOffs count={oneOffList.older} onShowAll={oneOffList.showAll} />
      <EmptyState icon="warning" title={hub.reason === "missing-folder" ? "Folder missing" : "Plans unavailable"}>
        {unavailableHubMessage(hub.reason)}
        {hub.reason === "missing-folder" ? <code className="mt-3 block font-mono text-sm wrap-anywhere text-ink">upshot dashboard move {hub.id} NEW_FOLDER</code> : null}
      </EmptyState>
      <KeyLine hasBox={!isArchive && hasBoxOf(threads, starts)} hasFilters={isArchive || hidesPlans || (archivedCount ?? 0) > 0} />
    </div>
  );
}

const oneOffRow = ({ item }: OneOff) => workRow(item.id);

/** The one-offs that no thread's row stands for. */
function withoutWorkOfThreads(oneOffs: readonly OneOff[], work: ReadonlyMap<string, { oneOffs: readonly OneOff[] }>): OneOff[] {
  const inThreads = new Set([...work.values()].flatMap((one) => one.oneOffs));
  return oneOffs.filter((one) => !inThreads.has(one));
}

/** Says that the kept items could not be read, so that their absence is not taken for none. */
function KeptUnread({ kept }: { kept: KeptHandle }) {
  return kept.isUnread ? (
    <p className="text-compact text-amber" role="status">Your PC did not say what you kept or archived. <button className={QUIET_LINK} type="button" onClick={kept.reload}>Try again</button></p>
  ) : null;
}

/** How many one-offs the page lists until the person asks for the rest. Nothing is cut in the records. */
const ONE_OFFS_AT_ONCE = 50;

/** The newest of the one-offs that a view lists, those with a line or that a link pointed to, and how many are left out. */
function useListedOneOffs(listed: readonly OneOff[], kept: KeptHandle, attach: AttachHandle): { shown: readonly OneOff[]; older: number; showAll: () => void } {
  const [showsAll, setShowsAll] = useState(false);
  const time = ({ item }: OneOff) => Date.parse(item.startedAt ?? "1970-01-01");
  const newest = new Set([...listed].sort((a, b) => time(b) - time(a)).slice(0, ONE_OFFS_AT_ONCE));
  const shown = showsAll ? listed : listed.filter((one) => newest.has(one) || kept.lines.has(workRow(one.item.id)) || attach.found?.row === workRow(one.item.id));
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
function Rail({ hub, area = null, days, undated = [], threads, starts, known, onThread, showsThreads, isBare = false, left, rowOf }: {
  hub: HubSection;
  area?: string | null;
  days: readonly HubDay<HubEntry>[];
  undated?: readonly HubEntry[];
  threads: ThreadsHandle;
  starts: StartsHandle;
  known: readonly Known[];
  onThread: (key: string) => void;
  /** Whether the filters let the threads in. A thread with a draft stays without that. */
  showsThreads: boolean;
  /** Set in the view of what is archived, which has no box and no T3 actions. */
  isBare?: boolean;
  /** The rows whose place a line takes, which no day counts. */
  left: ReadonlySet<string>;
  rowOf: (entry: HubEntry) => ReactNode;
}) {
  const projectLink = useHubLink();
  const hasBox = area === null && hasBoxOf(threads, starts);
  return (
    <div className="relative ml-1.5 border-l border-edge pl-6">
      {hasBox && !isBare ? <StartField handle={starts} hub={hub} known={known} onThread={onThread} /> : null}
      {isBare || !area || !hasBoxOf(threads, starts) ? null : <p className="mb-4 px-2.5 text-compact text-sub">
        <Link className={QUIET_LINK} to={projectLink("/hub", { project: hub.id, area: null })}>Open {hub.name}’s Hub to start a thread</Link>
      </p>}
      {isBare ? null : <ThreadsSwitch handle={threads} isBelowBox={hasBox} showsThreads={showsThreads} />}
      {days.map((group) => (
        <section key={group.key} aria-label={group.label} className="mb-6 last:mb-0">
          <div className="relative mb-1.5 flex items-center gap-3 px-2.5">
            <span aria-hidden="true" className="absolute top-1/2 -left-[1.8125rem] h-px w-2.5 bg-dim" />
            <h3 className="label text-ink">{group.label}</h3>
            <span className="min-h-4 text-xs text-dim">{hubEntryWords(group.items.filter(({ key }) => !left.has(key)))}</span>
          </div>
          <ul className="flex flex-col gap-0.5">{group.items.map(rowOf)}</ul>
        </section>
      ))}

      {undated.length > 0 ? (
        <section aria-label="Start date unknown" className="mb-2">
          <div className="relative mb-1.5 flex items-center gap-3 px-2.5">
            <span aria-hidden="true" className="absolute top-1/2 -left-[1.8125rem] h-px w-2.5 bg-dim" />
            <h3 className="label text-sub">Start date unknown</h3>
            <span className="min-h-4 text-xs text-dim">{hubEntryWords(undated.filter(({ key }) => !left.has(key)))}</span>
          </div>
          <ul className="flex flex-col gap-0.5">{undated.map(rowOf)}</ul>
        </section>
      ) : null}
    </div>
  );
}

interface HubTimelineProps {
  hub: AvailableHub;
  area: string | null;
  stale: { since: string; reason: "timeout" | "crash" | "error" } | null;
  connection: Connection;
  now: number;
  timeZone: string | undefined;
  selectedPlan: string | null;
  stillOpen: boolean;
  /** Whether the view shows only what is archived. */
  isArchive: boolean;
  type: HubType | null;
  worktreeVersions: readonly PlanVersion[];
  threads: ThreadsHandle;
  starts: StartsHandle;
  replies: RepliesHandle;
  kept: KeptHandle;
}

const NO_RECENT: readonly HubActivityItem[] = [];

function HubTimeline({ hub, area, stale, connection, now, timeZone, selectedPlan, stillOpen, isArchive, type, worktreeVersions, threads, starts, replies, kept }: HubTimelineProps) {
  useRowFocus();
  const trouble = isConnectionTrouble(connection);
  const [color, setColor] = useState(() => readHubColor(localStorage));
  const areas = hub.areas ?? [];
  const byArea = color === "area" && areas.length > 0;
  const activity = hub.activity?.items;
  const projectLink = useHubLink();
  const allThreads = replies.rows;
  const allStarts = ownStarts(starts.starts ?? [], threads.list);
  const hasThreads = threads.list?.state === "read";
  const { openThread, toggleThread, showThread, sought, clearSought } = useOpenThread();
  const { items } = kept;
  const { list, isStale } = threads;
  const { oneOffs, rest } = useMemo(() => keptWork(items ?? [], activity ?? [], {
    origin: hub.origin, plans: hub.plans, slices: hub.slices, partial: hub.activity?.partial !== false || isArchive || stale !== null || trouble,
    list: isStale ? null : list,
  }), [items, activity, hub, isArchive, stale, trouble, isStale, list]);
  // Until the kept items are known, the page cannot say which activity is a one-off, so those rows and counts wait.
  const waits = kept.items === null && !kept.isUnread && !trouble;
  const { archived } = kept;
  const visibleOneOffs = useMemo(() => oneOffs.filter((one) => !archived.has(oneOffRow(one))), [oneOffs, archived]);
  const allRecent = waits ? NO_RECENT : rest;
  const placement = useMemo(() => hub.projects?.length ? placeHubRows(hub, oneOffs, allRecent, list, allThreads,
    new Map(worktreeVersions.map(({ plan, project }) => [plan, project])), archived) : null,
    [hub, oneOffs, allRecent, list, allThreads, worktreeVersions, archived]);
  // Attachment and suggestion lookups use the complete repository.
  const work = useMemo(() => threadWork(isArchive && placement === null
    ? oneOffs.filter((one) => archived.has(oneOffRow(one))) : visibleOneOffs, allRecent, list, allThreads),
    [isArchive, placement, oneOffs, archived, visibleOneOffs, allRecent, list, allThreads]);
  const isStill = stillOpen && !isArchive && hub.plans.some(({ project }) => area === null || (project ?? "") === area);
  const narrowed = isStill || isArchive;
  const placesRef = useRef<ReadonlyMap<string, string> | null>(null);
  const attach = useAttach({ projectId: hub.id, kept, plans: hub.plans, areas: byArea ? areas : null, recent: allRecent, work, type, isNarrowed: narrowed, selectedPlan,
    itemArea: area === null ? undefined : (id) => placesRef.current?.get(workRow(id)) ?? "" });
  const places = useHeldPlaces(area, placement, kept, replies, hub.projects ?? [], work, attach.picking?.row ?? null, attach.confirming);
  useLayoutEffect(() => { placesRef.current = places; }, [places]);
  const { entryPlans, entryOneOffs, recent, threadRows } = useMemo(() => {
    const inEntry = (row: string) => area === null || (places?.get(row) ?? "") === area;
    return {
      entryPlans: hub.plans.filter(({ name }) => inEntry(planRow(name))),
      entryOneOffs: oneOffs.filter((one) => inEntry(oneOffRow(one))),
      recent: waits ? [] : rest.filter(({ id }) => inEntry(workRow(id))),
      threadRows: allThreads.filter(({ key }) => inEntry(threadRow(key))),
    };
  }, [area, places, hub.plans, oneOffs, waits, rest, allThreads]);
  const startRows = area ? [] : allStarts;
  const threadCount = threadRows.length + startRows.length;
  const planSides = ofView(entryPlans, ({ name }) => planRow(name), kept.archived, isArchive, kept.left);
  const oneOffSides = ofView(entryOneOffs, oneOffRow, kept.archived, isArchive, kept.left);
  const menuWork = type === null && !narrowed ? work : undefined;
  // A filter may show one part of a joined row alone. Its place was already determined above.
  const apart = withoutThreadRows(recent, threads.list, allThreads);
  const apartOneOffs = withoutWorkOfThreads(oneOffSides.here, work);
  const oneOffList = useListedOneOffs(isArchive || type !== null ? oneOffSides.shown
    : withoutWorkOfThreads(oneOffSides.shown, threadWork(oneOffSides.shown, allRecent, threads.list, allThreads)), kept, attach);
  const olderOneOffs = isArchive ? oneOffList.older : isStill || (type !== null && type !== "oneoff") ? 0 : oneOffList.older;
  const countsByPlan = new Map(entryPlans.map((plan) => [plan.name, countHubPlanSlices(plan, hub.slices)]));
  const active = isArchive ? entryPlans.filter(({ name }) => !kept.archived.has(planRow(name))) : planSides.here;
  const openPlans = stillOpenPlans(active, countsByPlan);
  const archivedCount = kept.items === null ? null : entryPlans.length - active.length + entryOneOffs.filter((one) => kept.archived.has(oneOffRow(one))).length;
  const unplacedCount = area && places !== null && items !== null && !isStale && (hasThreads || list?.state === "off")
    ? [...hub.plans.filter(({ name }) => !kept.archived.has(planRow(name))).map(({ name }) => planRow(name)),
      ...withoutWorkOfThreads(visibleOneOffs, work).map(oneOffRow),
      ...withoutThreadRows(allRecent, threads.list, allThreads).map(({ id }) => workRow(id)),
      ...allThreads.map(({ key }) => threadRow(key))].filter((key) => places.get(key) === "").length + allStarts.length
    : null;
  // Activity and threads have no slices to count, so "Still open" shows plans alone, whatever type the address names. Only a start
  // without a thread, and a thread with a draft or a reply that did not end well, stay beside them, because the person has to know of those.
  const openStarts = startRows.filter(({ state }) => state !== "started");
  const markedRows = threadRows.filter(({ key }) => replies.marks.has(key));
  const { boxes } = replies;
  // Before the browser draws the next view, a row that was only held in this one goes.
  useLayoutEffect(() => () => { boxes.release(); }, [boxes, area, isStill, isArchive, type]);
  const isListed = hub.plans.some(({ name }) => name === selectedPlan);
  usePlanPlace(hub.id, selectedPlan, kept.items === null ? null : isListed && kept.archived.has(planRow(selectedPlan ?? "")) !== isArchive, isArchive);
  const { days, undated } = isArchive ? hubTimeline(planSides.shown, [], null, timeZone, now, [], [], new Map(), oneOffList.shown) : hubTimeline(
    narrowed ? stillOpenPlans(planSides.shown, countsByPlan) : planSides.shown, narrowed ? [] : type === null ? apart : recent, narrowed ? null : type, timeZone, now,
    narrowed ? markedRows : threadRows, narrowed ? openStarts : startRows, replies.marks, narrowed ? [] : oneOffList.shown, kept.stays);
  const openShown = [...days.flatMap((day) => day.items), ...undated]
    .some((entry) => entry.kind === "plan" && entry.plan.name === selectedPlan && !kept.left.has(entry.key));
  const reachByPlan = computeHubDependencyReach(hub.plans, hub.slices);
  const projectOpen = hubProjectOpenSummary([...countsByPlan.values()].map((counts) => ({ counts })));
  const planCount = entryPlans.length;
  const showsTypes = !narrowed && (area !== null || (activity?.length ?? 0) > 0 || oneOffs.length > 0 || threadCount > 0 || type !== null);
  const hasBox = area === null && !isArchive && hasBoxOf(threads, starts);
  const openSummary = projectOpen.open > 0 || projectOpen.atLeast
    ? `${projectOpen.atLeast ? "at least " : ""}${String(projectOpen.open)} ${projectOpen.open === 1 ? "slice" : "slices"} still open`
    : planCount > 0 ? "none still open" : null;
  const entryName = area === null ? null : areaName(area);
  const projectOf = (row: string) => {
    const name = area === null ? places?.get(row) : undefined;
    return name === "" ? undefined : name;
  };
  const rowOf = (entry: HubEntry) => kept.left.has(entry.key) ? (
    <LeftRow key={entry.key} isSelected={entry.kind === "plan" && entry.plan.name === selectedPlan} kept={kept} row={entry.key} />
  ) : entry.kind === "activity" ? <ActivityRow key={entry.key} attach={attach} item={entry.item} kept={kept} project={projectOf(entry.key)} unplaced={area === ""} /> : entry.kind === "oneoff" ? (
    <OneOffRow key={entry.key} attach={attach} byArea={byArea} kept={kept} oneOff={entry.oneOff} project={projectOf(entry.key)} unplaced={area === ""} />
  ) : entry.kind === "start" ? (
    <StartRow key={entry.key} byArea={byArea} handle={starts} list={threads.list} start={entry.start} />
  ) : entry.kind === "thread" ? (
    <ThreadRow
      key={entry.key}
      byArea={byArea}
      hasMore={hasMoreThreads(threads)}
      isOpen={openThread === entry.thread.key}
      projectId={hub.id}
      replies={area === null ? replies : { ...replies, threadArea: (key) => places?.get(threadRow(key)) ?? "" }}
      starts={starts}
      sought={sought?.key === entry.thread.key ? sought.time : null}
      attach={attach}
      kept={kept}
      work={menuWork?.get(entry.thread.key)}
      onOpen={showThread}
      onSought={clearSought}
      thread={entry.thread}
      project={projectOf(entry.key)}
      unplaced={area === ""}
      onToggle={() => { toggleThread(entry.thread.key); }}
    />
  ) : (
    <PlanRow
      key={entry.key}
      area={byArea ? areaOf(entry.plan, areas) : undefined}
      attach={attach}
      counts={countsByPlan.get(entry.plan.name) ?? countHubPlanSlices(entry.plan, hub.slices)}
      hub={hub}
      plan={entry.plan}
      project={projectOf(entry.key)}
      reach={reachByPlan.get(entry.plan.name)}
      selected={selectedPlan === entry.plan.name}
      starts={hasBox ? starts : undefined}
      kept={kept}
      anotherIsOpen={openShown && selectedPlan !== entry.plan.name}
      isPending={kept.items === null}
      worktrees={worktreeVersions.filter((version) => version.plan === entry.plan.name)}
    />
  );

  return (
    <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-4 py-2">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {area === null ? <h2 className="text-2xl font-semibold tracking-tight text-ink">{hub.name}</h2> : (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-2xl font-semibold tracking-tight text-ink">{areaName(area)}</h2>
            <span className="text-compact text-sub">in <Link className={QUIET_LINK} to={projectLink("/hub", { project: hub.id, area: null })}>{hub.name}</Link></span>
          </div>
        )}
        {area === null ? <p className="text-compact text-sub">
          {String(planCount)} {planCount === 1 ? "plan" : "plans"}
          {openSummary === null ? null : <> · {openSummary}</>}
          {" · "}
          <span className="font-mono text-xs text-dim">{hub.branch} @ {hub.commit.slice(0, 7)}</span>
          {" · "}as last fetched
        </p> : openSummary === null ? null : <p className="text-compact text-sub">{openSummary}</p>}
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

      {entryPlans.length === 0 ? isArchive || entryOneOffs.length > 0 ? <ArchivedNarrow count={archivedCount} isOn={isArchive} projectId={hub.id} type={type} /> : null : (
        <StillOpenChoice
          beside={<ArchivedChoice count={archivedCount} isOn={isArchive} projectId={hub.id} type={type} />}
          isArchive={isArchive}
          note={isArchive ? <ArchivedNote projectId={hub.id} /> : null}
          aside={areas.length === 0 ? null : (
            <ColorByChoice color={color} onChoose={(next) => { setColor(next); writeHubColor(next, localStorage); }} />
          )}
          hiddenActivity={apart.length}
          hiddenOneOffs={apartOneOffs.length}
          hiddenThreads={threadCount - openStarts.length - markedRows.length}
          hiddenPlans={active.length - openPlans.length}
          isOn={isStill}
          {...openPlanCount(openPlans, countsByPlan)}
          projectId={hub.id}
          selectedPlan={selectedPlan}
          type={type}
        />
      )}
      {!showsTypes ? null : (
        <HubTypeFilter activityCount={waits ? null : recent.length} oneOffCount={kept.items === null ? null : oneOffSides.here.length} mergedCount={recent.length - apart.length + oneOffSides.here.length - apartOneOffs.length} byArea={byArea} planCount={active.length} projectId={hub.id} selectedPlan={selectedPlan} threads={{ rows: threadCount, isSure: !threads.isStale && (hasThreads || threads.list?.state === "off"), isOffered: hasThreads || threadCount > 0 || type === "thread" }} type={type} compact={area !== null} />
      )}
      {area !== "" ? null : <p className="text-compact text-sub">Nothing says which project these belong to, so Upshot does not guess. Attach a one-off to a plan to place it.</p>}
      {narrowed || hub.activity === undefined || type === "plan" || type === "thread" ? null : <HubActivityLimits activity={hub.activity} showRecent={type !== "oneoff"} />}
      <KeptUnread kept={kept} />
      <KeptStatus kept={kept} />

      {isArchive && days.length === 0 && undated.length === 0 ? null : <Rail
        area={area} days={days} hub={hub} isBare={isArchive} known={knownOf(hub.plans, allThreads)} left={kept.left} onThread={showThread} rowOf={rowOf}
        showsThreads={!narrowed && (type === null || type === "thread")} starts={starts} threads={threads} undated={undated}
      />}
      <OlderOneOffs count={olderOneOffs} onShowAll={oneOffList.showAll} />
      {isArchive ? days.length > 0 || undated.length > 0 ? null : <NothingArchived kept={kept} /> : isStill && openPlans.length === 0 ? (
        <EmptyState icon="check" title="Nothing still open">
          {stillOpenPlans(entryPlans, countsByPlan).length > 0 ? "Every plan with a slice left to build is archived."
            : entryName === null ? <>No plan on <span className="font-mono">{hub.branch}</span> has a slice left to build.</> : `No plan in ${entryName} has a slice left to build.`}
        </EmptyState>
      ) : planCount === 0 && (type === "plan" || (!waits && type === null && (area === null ? activity?.length ?? 0 : recent.length) === 0 && entryOneOffs.length === 0 && threadCount === 0)) ? (
        <EmptyState icon="document" title={entryName === null ? "This project has no plans" : `No plans in ${entryName}.`}>
          {entryName === null ? <>No plans were found on <span className="font-mono">{hub.branch}</span> as last fetched.</> : null}
        </EmptyState>
      ) : days.length > 0 || undated.length > 0 ? null : waits && type !== "thread" && type !== "plan" ? (
        <Loading>Reading what you kept</Loading>
      ) : type === "plan" ? (
        <EmptyState icon="document" title="Every plan is archived">You can bring them back from what is archived.</EmptyState>
      ) : type === "oneoff" && entryOneOffs.length > 0 ? (
        <EmptyState icon="list" title="Every one-off is archived">You can bring them back from what is archived.</EmptyState>
      ) : type === null && (archivedCount ?? 0) > 0 ? (
        <EmptyState icon="list" title="Everything here is archived">You can bring it back from what is archived.</EmptyState>
      ) : type === "oneoff" ? (
        // Without an answer, the lines above say what is missing.
        kept.items === null ? null : <EmptyState icon="list" title="No one-offs yet">Keep something from recent activity to make one.</EmptyState>
      ) : type === "thread" ? (
        // Without a list, the line at the top of the timeline says why.
        hasThreads ? <EmptyState icon="message" title="No threads yet">{entryName === null ? "T3 Code has no thread in this project." : `No threads in ${entryName}.`}</EmptyState>
          : threads.list === null ? <Loading>Reading the threads</Loading> : null
      ) : (
        <EmptyState icon="list" title="No recent activity">
          {entryName === null ? "No record that Upshot still holds is without a plan of this commit." : `No recent activity in ${entryName}.`}
        </EmptyState>
      )}
      {unplacedCount === null || unplacedCount === 0 || isArchive ? null : (
        <p className="border-t border-edge pt-3 text-compact text-sub">
          {unplacedCount} other {unplacedCount === 1 ? "thing" : "things"} in {hub.name} {unplacedCount === 1 ? "belongs" : "belong"} to no project.{" "}
          <Link className={QUIET_LINK} to={projectLink("/hub", { project: hub.id, area: "" })}>Show them</Link>
        </p>
      )}
      <KeyLine hasBox={hasBox} hasFilters={showsTypes || planCount > 0 || isArchive} />
    </div>
  );
}

interface PlanRowProps {
  hub: AvailableHub;
  attach: AttachHandle;
  /** The plan's area, only while color stands for area. */
  area?: HubArea | undefined;
  plan: HubPlan;
  project?: string | undefined;
  counts: HubSliceCounts;
  reach?: PlanDependencyReach | undefined;
  selected: boolean;
  anotherIsOpen: boolean;
  /** Set while rows that the kept items decide are still to come. */
  isPending: boolean;
  worktrees: readonly PlanVersion[];
  /** Set while the Hub has its box. */
  starts: StartsHandle | undefined;
  kept: KeptHandle;
}

function PlanRow({ hub, attach, area, plan, project, counts, reach, selected, anotherIsOpen, isPending, worktrees, starts, kept }: PlanRowProps) {
  const projectLink = useHubLink();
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
  const row = planRow(plan.name);
  const what = { plan: plan.name };
  const isArchived = kept.archived.has(row);

  return (
    <li
      className={`relative rounded-xl transition-colors ${selected ? "bg-sky/10 ring-1 ring-sky/40" : "hover:bg-hover"}`}
      data-hub-row={row}
      data-plan={plan.name}
    >
      <span aria-hidden="true" className="pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center">
        <i className={`block size-2.25 rounded-[2.5px] ring-[3px] ring-bg ${area === undefined
          ? isReplaced ? "border-[1.5px] border-dim bg-bg" : "bg-sky"
          : `${area.color ?? "text-dim"} ${isReplaced ? "border-[1.5px] border-current bg-bg" : "bg-current"}`}`} />
      </span>

      <div ref={rowRef} className="flex min-h-9.5 flex-wrap items-baseline gap-x-2.5 gap-y-1 py-2 pr-10.5 pl-2.5">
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
        {isArchived ? <ArchivedChip /> : null}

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
          {project === undefined || project === area?.name ? null : <span>{project}</span>}
          {isArchived ? <BringBack kept={kept} title={plan.title} what={what} /> : null}
        </span>

        <ReplacementMarks hub={hub} plan={plan} />

        <div className="flex basis-full flex-wrap items-baseline gap-x-4 gap-y-1.5">
          {reach === undefined ? null : <PlanReach projectId={projectId} reach={reach} />}
          <PlanAffects affects={plan.affects} />
          <AttachedList attach={attach} plan={plan.name} />
        </div>

        {worktrees.length > 0 ? (
          <span className="flex flex-wrap items-center gap-1.5 basis-full pl-0 text-xs text-dim">
            {worktrees.map((version) => (
              <Link
                key={version.source.kind === "worktree" ? version.source.id : version.plan}
                className="inline-flex items-center gap-1 rounded-md border border-edge px-1.5 py-0.5 font-mono text-2xs text-sub hover:border-edge-strong hover:text-ink"
                to={projectLink("/plan", {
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
        <ResultLine kept={kept} row={row} />
      </div>
      {isArchived ? null : <RowMenu choices={[archiveChoice(kept, what, plan.title)]} name={plan.title} />}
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
