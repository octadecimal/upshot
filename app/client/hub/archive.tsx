import { type ReactNode, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useHubLink } from "./links.ts";

import { replacingState } from "../frame/index.ts";
import { EmptyState, Loading } from "../ui/index.ts";
import type { HubType } from "./activity-model.ts";
import { ARCHIVE_WORDS, type ArchiveChoice, rowOf } from "./archive-model.ts";
import type { KeptHandle } from "./keep-model.ts";
import { ResultLine } from "./keep.tsx";
import { openedHere } from "./plan-waves.tsx";
import type { RowChoice } from "./row-menu.tsx";
import { QUIET_LINK } from "./start-parts.tsx";

function choose(kept: KeptHandle, action: ArchiveChoice["action"], what: ArchiveChoice["what"], title: string): void {
  kept.choose({ action, what, row: rowOf(what), title, words: ARCHIVE_WORDS[action] });
}

/** The choice in a row's menu. Threads and recent activity do not have it, so nothing that waits for the person can be hidden. */
export function archiveChoice(kept: KeptHandle, what: ArchiveChoice["what"], title: string): RowChoice {
  return { id: `archive:${rowOf(what)}`, label: "Archive", hint: "Hides it here. Deletes nothing.", choose: () => { choose(kept, "archive", what, title); } };
}

export function ArchivedChip() {
  return <span className="inline-flex shrink-0 items-center rounded-full border border-edge px-2 py-px text-2xs leading-4 text-sub">Archived</span>;
}

export function BringBack({ kept, what, title, className = "" }: { kept: KeptHandle; what: ArchiveChoice["what"]; title: string; className?: string }) {
  return (
    <button aria-label={`Bring back ${title}`} className={`text-ink ${QUIET_LINK} ${className}`} type="button" onClick={() => { choose(kept, "bring-back", what, title); }}>
      Bring back
    </button>
  );
}

/** Stands where a row was that this view no longer shows, so that nothing jumps and Undo is at hand. */
export function LeftRow({ kept, row, isSelected }: { kept: KeptHandle; row: string; /** Whether the address still names it as the open plan. */ isSelected: boolean }) {
  const place = useRef<HTMLLIElement>(null);
  const wasSelected = useRef(isSelected);
  useEffect(() => {
    // Closing the plan can go back, which restores an earlier scroll position.
    if (wasSelected.current && !isSelected && place.current?.contains(document.activeElement) === true) place.current.scrollIntoView({ block: "nearest" });
    wasSelected.current = isSelected;
  }, [isSelected]);
  return (
    <li ref={place} className="relative rounded-xl px-2.5 py-2" data-hub-left={kept.stays.has(row) || isSelected ? "here" : "elsewhere"} data-hub-row={row}>
      <ResultLine isPlace kept={kept} row={row} />
    </li>
  );
}

interface ArchivedChoiceProps {
  projectId: string;
  /** The type filter, which the choice keeps for when it is turned off again. */
  type: HubType | null;
  isOn: boolean;
  /** Null while the page does not know it. */
  count: number | null;
  /** Set where archived plans cannot be read, so that the count is not certain. */
  atLeast?: boolean;
}

const hasChoice = ({ isOn, count, atLeast = false }: ArchivedChoiceProps) => isOn || atLeast || (count ?? 0) > 0;

/** How many items are archived. A press shows only those, held in the address, and another leaves them. */
export function ArchivedChoice(props: ArchivedChoiceProps) {
  const projectLink = useHubLink();
  const { projectId, type, isOn, count, atLeast = false } = props;
  if (!hasChoice(props)) return null;
  return (
    <Link
      aria-current={isOn ? "true" : undefined}
      className="inline-flex min-h-7 items-baseline gap-1.5 border-b border-transparent pt-1 text-sub hover:text-ink aria-[current]:border-ink aria-[current]:text-ink"
      data-hub-still
      to={projectLink("/hub", { project: projectId, type, only: isOn ? null : "archived" })}
    >
      {count === null || (atLeast && count === 0) ? "Archived" : <>{atLeast ? "at least " : null}<b className="font-medium text-ink tabular-nums">{count}</b> archived</>}
    </Link>
  );
}

/** The choice where the Hub has no plans to narrow. Its place is kept, so that the first archived item moves no row. */
export function ArchivedNarrow(props: ArchivedChoiceProps) {
  return (
    <div className="flex flex-col gap-3" data-hub-narrow>
      <div className="min-h-7">
        {hasChoice(props) ? <nav aria-label="Narrow the Hub" className="flex flex-wrap gap-x-5 text-compact"><ArchivedChoice {...props} /></nav> : null}
      </div>
      {props.isOn ? <ArchivedNote projectId={props.projectId} /> : null}
    </div>
  );
}

export function ArchivedNote({ projectId }: { projectId: string }) {
  const projectLink = useHubLink();
  return (
    <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-hover px-3.5 py-2 text-compact text-sub">
      <span>Only what you archived. It is out of the timeline, and nothing else about it changed.</span>
      <Link className="underline decoration-edge-strong underline-offset-4 hover:text-ink" to={projectLink("/hub", { project: projectId })}>Show everything</Link>
    </p>
  );
}

/** What the archived view says without a row. Without an answer, the line above says what is missing. */
export function NothingArchived({ kept, hidesPlans = false }: { kept: KeptHandle; /** Set where archived plans exist and cannot be read. */ hidesPlans?: boolean }): ReactNode {
  if (kept.items === null) return kept.isUnread ? null : <Loading>Reading what you archived</Loading>;
  return hidesPlans ? null : <EmptyState icon="list" title="Nothing is archived">Archive a plan or a one-off from its menu to put it out of the way.</EmptyState>;
}

/**
 * Brings the plan that the address names together with the view that has it. Once for each address, a link to an archived plan
 * goes to the archived view, and one to a plan that is back goes to the timeline. A plan that leaves the view while it is open
 * closes. `isMisplaced` is null until the page knows.
 */
export function usePlanPlace(projectId: string, plan: string | null, isMisplaced: boolean | null, isArchive: boolean): void {
  const projectLink = useHubLink();
  const location = useLocation();
  const navigate = useNavigate();
  const looked = useRef<string | null>(null);
  const leaving = useRef<string | null>(null);
  const { key } = location;
  const destination = projectLink("/hub", { project: projectId, plan, only: isArchive ? null : "archived" });
  useEffect(() => {
    if (leaving.current !== key) leaving.current = null;
    if (isMisplaced === null) return;
    const isArrival = looked.current !== key;
    looked.current = key;
    // Going there takes a moment, in which nothing may go a second time.
    if (!isMisplaced || plan === null || leaving.current === key) return;
    leaving.current = key;
    const replace = { replace: true, preventScrollReset: true, state: replacingState(location, null) };
    if (isArrival) void navigate(destination, replace);
    else if (openedHere(location.state)) void navigate(-1);
    else {
      const search = new URLSearchParams(location.search);
      search.delete("plan");
      void navigate(`${location.pathname}?${search.toString()}`, replace);
    }
  }, [key, location, navigate, destination, plan, isMisplaced]);
}
