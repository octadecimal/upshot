import type { InboxSection } from "../inbox.ts";
import type { AvailableProject } from "../project.ts";
import { runningNow, type Summary, summaryOf, type Timeline } from "./plans.ts";

/** Something that could not be read, or not completely, so that a count may miss some. */
export interface Gap {
  what: "plans" | "tasks" | "questions";
  state: "partial" | "stale" | "unavailable";
}

export interface Count {
  count: number;
  /** Whether there may be more, because something is missing. */
  isAtLeast: boolean;
}

export type CountName = "running" | "waiting" | "inReview" | "merged";
/** What each count rests on. */
const RESTS_ON: Readonly<Record<CountName, readonly Gap["what"][]>> = {
  running: ["tasks"], waiting: ["plans", "tasks", "questions"], inReview: ["plans", "tasks"], merged: ["plans"],
};

export interface RightNow extends Omit<Summary, "counts"> {
  /** `null` when nothing could be read that says it, which is not the same as none. */
  counts: Readonly<Record<CountName, Count | null>>;
  gaps: Gap[];
}

/** What could not be read of a project. One that surely has no plans misses none. */
function gapsOf({ sources: { plans, noPlans, assignments }, activeCount }: AvailableProject, inbox: InboxSection | null): Gap[] {
  const tasks = assignments === "available" && activeCount.coverage === "incomplete" ? "partial" : assignments;
  return [
    ...plans === "available" || noPlans ? [] : [{ what: "plans", state: plans } as const],
    ...tasks === "available" ? [] : [{ what: "tasks", state: tasks } as const],
    ...inbox === null ? [{ what: "questions", state: "unavailable" } as const] : [],
  ];
}

/** What stands out in a project right now, or in one of its plans, and how far that can be known. */
export function rightNow(project: AvailableProject, timeline: Timeline, inbox: InboxSection | null, plan: string | null, live = false): RightNow {
  const plans = timeline.plans.filter(({ name }) => plan === null || name === plan);
  const { counts, ...lists } = summaryOf({ ...timeline, plans });
  const explicitWaits = plan === null ? project.sharing?.waits.length ?? 0
    : plans.flatMap(({ slices }) => slices.flatMap(({ machineWaits }) => machineWaits ?? [])).length;
  const gaps = gapsOf(project, inbox).filter(gap => !live || gap.what !== "questions");
  const countOf = (name: CountName, count: number): Count | null => {
    const missing = gaps.filter(({ what }) => RESTS_ON[name].includes(what));
    return count === 0 && missing.some(({ state }) => state === "unavailable") ? null : { count, isAtLeast: missing.length > 0 };
  };
  return {
    ...lists, gaps,
    counts: {
      running: countOf("running", runningNow(project, plan, live).count), waiting: countOf("waiting", live ? explicitWaits : counts.waiting),
      inReview: countOf("inReview", counts.inReview), merged: countOf("merged", counts.merged),
    },
  };
}
