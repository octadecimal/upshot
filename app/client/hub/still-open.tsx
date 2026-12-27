import type { ReactNode } from "react";
import { Link } from "react-router";

import { useProjectLink } from "../frame/index.ts";
import type { HubType } from "./activity-model.ts";
import { hiddenWords } from "./still-open-model.ts";

interface StillOpenProps {
  projectId: string;
  selectedPlan: string | null;
  /** The type filter, which the choice keeps for when it is turned off again. */
  type: HubType | null;
  isOn: boolean;
  openCount: number;
  /** Whether a plan that is shown may or may not be open, so that the count is not certain. */
  atLeast: boolean;
  hiddenPlans: number;
  hiddenActivity: number;
  hiddenThreads: number;
  hiddenOneOffs: number;
  /** Set in the view of what is archived, which this choice leaves. An archived plan is not open in the other one. */
  isArchive: boolean;
  /** Another way to narrow the Hub, after this one. */
  beside?: ReactNode;
  /** What says that `beside` is on. */
  note?: ReactNode;
  /** A control that shares the choice's line, at its far end. */
  aside?: ReactNode;
}

/** The Hub's "Still open" choice, held in the address, and what it hides while it is on. */
export function StillOpenChoice({ projectId, selectedPlan, type, isOn, openCount, atLeast, hiddenPlans, hiddenActivity, hiddenThreads, hiddenOneOffs, isArchive, beside, note, aside }: StillOpenProps) {
  const projectLink = useProjectLink();
  const address = (still: "open" | null) => projectLink("/hub", { project: projectId, plan: isArchive ? null : selectedPlan, type, still });
  return (
    <div className="flex flex-col gap-3" data-hub-narrow>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <nav aria-label="Narrow the Hub" className="flex flex-wrap gap-x-5 text-compact">
          <Link
            aria-current={isOn ? "true" : undefined}
            data-hub-still
            className="inline-flex min-h-7 items-baseline gap-1.5 border-b border-transparent pt-1 text-sub hover:text-ink aria-[current]:border-ink aria-[current]:text-ink"
            to={address(isOn ? null : "open")}
          >
            {atLeast ? "at least " : null}
            <b className="font-medium text-ink tabular-nums">{openCount}</b>{" "}
            {openCount === 1 ? "plan still open" : "plans still open"}
          </Link>
          {beside}
        </nav>
        {aside}
      </div>
      {isOn ? (
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-hover px-3.5 py-2 text-compact text-sub">
          <span>{hiddenWords(hiddenPlans, hiddenActivity, hiddenThreads, hiddenOneOffs)}</span>
          <Link className="underline decoration-edge-strong underline-offset-4 hover:text-ink" to={projectLink("/hub", { project: projectId, plan: selectedPlan })}>Show everything</Link>
        </p>
      ) : note}
    </div>
  );
}
