import { Link } from "react-router";

import type { HubActivity, HubActivityItem } from "../../shared/hub.ts";
import { linkTo } from "../frame/index.ts";
import { Notice } from "../ui/index.ts";
import type { HubType } from "./activity-model.ts";

interface HubTypeFilterProps {
  projectId: string;
  selectedPlan: string | null;
  type: HubType | null;
  planCount: number;
  activityCount: number;
  /** The activity that a thread's row stands for in the timeline of everything, which the total therefore leaves out. */
  mergedCount: number;
  /** The threads in the timeline. While their number is not sure, neither it nor the total is shown. */
  threads: { rows: number; isSure: boolean; isOffered: boolean };
  /** Set while color stands for area, so that no type keeps a color of its own. */
  byArea?: boolean;
}

/** Shows one type of item at a time. The choice is in the address. */
export function HubTypeFilter({ projectId, selectedPlan, type, planCount, activityCount, mergedCount, threads, byArea = false }: HubTypeFilterProps) {
  const choices = [
    { value: null, label: "All", count: threads.isSure ? planCount + activityCount - mergedCount + threads.rows : null },
    { value: "plan", label: "Plans", count: planCount },
    { value: "activity", label: "Recent activity", count: activityCount },
    ...!threads.isOffered ? [] : [{ value: "thread", label: "Threads", count: threads.isSure ? threads.rows : null } as const],
  ] as const;
  return (
    <nav aria-label="Filter by type" className="flex flex-wrap gap-1.5" data-hub-filter>
      {choices.map((choice) => (
        <Link
          key={choice.label}
          aria-current={choice.value === type ? "true" : undefined}
          className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-edge bg-surface px-2.5 text-xs font-medium text-sub hover:text-ink aria-[current]:border-edge-strong aria-[current]:bg-elev aria-[current]:text-ink"
          to={linkTo("/hub", { project: projectId, plan: selectedPlan, type: choice.value })}
        >
          {choice.value === null ? null : <TypeMark byArea={byArea} type={choice.value} />}
          {choice.label}
          {choice.count === null ? null : <b className="font-mono font-semibold text-dim">{choice.count}</b>}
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
    case "thread": return <i aria-hidden="true" className={`${THREAD_SHAPE} ${byArea ? "bg-sub" : "bg-violet"}`} />;
  }
}

/** One task or session that names no plan or slice of the commit. It suggests none. */
export function HubActivityRow({ item }: { item: HubActivityItem }) {
  return (
    <li className="relative rounded-xl transition-colors hover:bg-hover" data-activity={item.id}>
      <span aria-hidden="true" className="pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center">
        <i className="block h-1 w-2.75 rounded-xs bg-dim ring-[3px] ring-bg" />
      </span>
      {/* It opens nothing, and `J` and `K` can still stop at it. */}
      <div className="flex min-h-9.5 flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-xl px-2.5 py-2" data-hub-stop tabIndex={-1}>
        <span className="inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium text-sub">
          Recent activity
        </span>
        <span className="min-w-0 text-sm font-medium break-words text-ink">{item.title}</span>
        <span className="inline-flex shrink-0 items-center rounded-full border border-edge px-2 py-px text-2xs leading-4 text-sub">
          {item.role}
        </span>
        <span className="ml-auto min-w-0 text-xs break-words text-sub">
          {item.notFound === null ? "No plan recorded" : <>Plan not found: <span className="font-mono">{item.notFound}</span></>}
        </span>
      </div>
    </li>
  );
}

/** What recent activity cannot show. */
export function HubActivityLimits({ activity }: { activity: HubActivity }) {
  return (
    <>
      {activity.partial ? (
        <Notice icon="warning" title="Some activity could not be read">
          At least one session record on this PC could not be read.
        </Notice>
      ) : null}
      <p className="text-xs text-dim">
        Recent activity comes from the session records that Upshot still holds, so older activity may be missing. Upshot
        keeps at most 200 finished sessions for each run file, and a session not seen for seven days counts as ended.
      </p>
    </>
  );
}
