import { Link } from "react-router";

import type { HubActivity } from "../../shared/hub.ts";
import { useProjectLink } from "../frame/index.ts";
import { Notice } from "../ui/index.ts";
import type { HubType } from "./activity-model.ts";
import { OneOffMark } from "./keep.tsx";

interface HubTypeFilterProps {
  projectId: string;
  selectedPlan: string | null;
  type: HubType | null;
  planCount: number;
  /** Null while the page does not know which activity was kept. */
  activityCount: number | null;
  /** Null while the kept items are not known. */
  oneOffCount: number | null;
  /** The activity and one-offs that a thread's row stands for in the timeline of everything, which the total therefore leaves out. */
  mergedCount: number;
  /** The threads in the timeline. While their number is not sure, neither it nor the total is shown. */
  threads: { rows: number; isSure: boolean; isOffered: boolean };
  /** Set while color stands for area, so that no type keeps a color of its own. */
  byArea?: boolean;
  compact?: boolean;
}

/** Shows one type of item at a time. The choice is in the address. */
export function HubTypeFilter({ projectId, selectedPlan, type, planCount, activityCount, oneOffCount, mergedCount, threads, byArea = false, compact = false }: HubTypeFilterProps) {
  const projectLink = useProjectLink();
  const threadChoice = threads.isOffered ? [{ value: "thread", label: "Threads", count: threads.isSure ? threads.rows : null } as const] : [];
  const choices = [
    { value: null, label: "All", count: threads.isSure && oneOffCount !== null && activityCount !== null ? planCount + activityCount + oneOffCount - mergedCount + threads.rows : null },
    { value: "plan", label: "Plans", count: planCount },
    ...compact ? threadChoice : [],
    { value: "oneoff", label: "One-offs", count: oneOffCount },
    { value: "activity", label: "Recent activity", count: activityCount },
    ...compact ? [] : threadChoice,
  ] as const;
  return (
    <nav aria-label="Filter by type" className="flex flex-wrap gap-1.5" data-hub-filter>
      {choices.filter(({ value, count }) => !compact || value === null || value === type || count !== 0).map((choice) => (
        <Link
          key={choice.label}
          aria-current={choice.value === type ? "true" : undefined}
          className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-edge bg-surface px-2.5 text-xs font-medium text-sub hover:text-ink aria-[current]:border-edge-strong aria-[current]:bg-elev aria-[current]:text-ink"
          to={projectLink("/hub", { project: projectId, plan: selectedPlan, type: choice.value })}
        >
          {choice.value === null ? null : <TypeMark byArea={byArea} type={choice.value} />}
          {choice.label}
          {choice.count === null ? null : <>{compact ? " " : null}<b className="font-mono font-semibold text-dim">{choice.count}</b></>}
        </Link>
      ))}
    </nav>
  );
}

/** A speech bubble, which no other type has. */
export const THREAD_SHAPE = "block size-2.25 rounded-full rounded-bl-none";

/** The shape of a type, so that color is never the only cue. */
export function TypeMark({ type, byArea }: { type: HubType; byArea: boolean }) {
  switch (type) {
    case "plan": return <i aria-hidden="true" className={`block size-2.25 rounded-[2.5px] ${byArea ? "bg-sub" : "bg-sky"}`} />;
    case "activity": return <i aria-hidden="true" className="block h-1 w-2.75 rounded-xs bg-dim" />;
    case "oneoff": return <OneOffMark byArea={byArea} />;
    case "thread": return <i aria-hidden="true" className={`${THREAD_SHAPE} ${byArea ? "bg-sub" : "bg-violet"}`} />;
  }
}

/** What recent activity cannot show. */
export function HubActivityLimits({ activity, showRecent }: { activity: HubActivity; showRecent: boolean }) {
  return (
    <>
      {activity.partial ? (
        <Notice icon="warning" title="Some activity could not be read">
          At least one session record on this PC could not be read, so the Hub suggests no plans. You can still attach work yourself.
        </Notice>
      ) : null}
      {showRecent ? (
        <p className="text-xs text-dim">
          Recent activity comes from the session records that Upshot still holds, so older activity may be missing. Upshot
          keeps at most 200 finished sessions for each run file, and a session not seen for seven days counts as ended. Keep an
          item to make it stay.
        </p>
      ) : null}
    </>
  );
}
