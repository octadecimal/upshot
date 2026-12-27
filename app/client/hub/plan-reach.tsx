import { Link } from "react-router";

import type { HubPlan } from "../../shared/hub.ts";
import { useProjectLink } from "../frame/index.ts";
import { hubAffectsWords } from "./model.ts";
import type { PlanDependencyReach } from "./dependency-reach.ts";
import { ReplacedMark } from "./replacement.tsx";

interface PlanReachProps {
  projectId: string;
  reach: PlanDependencyReach;
}

/** Displays direct cross-plan dependency reach for a Hub plan row, with expandable links and coverage exclusions. */
export function PlanReach({ projectId, reach }: PlanReachProps) {
  const projectLink = useProjectLink();
  return (
    <details className="pt-0.5 text-xs text-sub open:basis-full">
      <summary className="cursor-pointer select-none rounded text-xs text-sub hover:text-ink">
        {reach.summary}
      </summary>
      <div className="mt-1.5 flex flex-col gap-1.5 border-l border-edge pl-3">
        {reach.byPlan.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {reach.byPlan.map((group) => (
              <li key={group.plan} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <Link
                  className="font-medium text-ink underline-offset-2 hover:underline"
                  state={{ defaultOnly: true }}
                  to={projectLink("/plan", { project: projectId, plan: group.plan })}
                >
                  {group.planTitle}
                </Link>
                {group.planState === "superseded" ? <ReplacedMark /> : null}
                <span className="flex flex-wrap items-center gap-1.5">
                  {group.slices.map((slice) => (
                    <Link
                      key={slice.ref}
                      className="inline-flex items-center gap-1 rounded border border-edge px-1.5 py-px text-2xs text-sub hover:border-edge-strong hover:text-ink"
                      state={{ defaultOnly: true }}
                      to={projectLink("/plan", { project: projectId, plan: group.plan, slice: slice.ref })}
                    >
                      <span className="font-mono">{slice.id}</span>
                      <span>{slice.title}</span>
                      <span className="text-dim">({slice.state})</span>
                    </Link>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-2xs text-dim">
          Only resolved links to a slice are counted; dependencies in plain text or missing targets are not counted.
          {reach.partialCoverage ? " Some slices could not be read, so these counts may be incomplete." : null}
        </p>
      </div>
    </details>
  );
}

/** The areas the plan itself declares, shown beside what relies on it and never scored with it. */
export function PlanAffects({ affects }: { affects: HubPlan["affects"] }) {
  return (
    <span className="pt-0.5 text-xs text-sub wrap-anywhere">{hubAffectsWords(affects)}</span>
  );
}
