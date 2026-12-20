import type { AvailableProject, Task } from "../../shared/project.ts";
import { useDataTime } from "../data/index.ts";
import { plural } from "./marks.tsx";
import { RECENT_HOURS, recentWork } from "./work.ts";

const COLORS: Readonly<Record<Task["role"], string>> = { Planning: "bg-silver", Implementation: "bg-mint", Review: "bg-sky", Session: "bg-sub" };

/** A project's last two hours: a thin line for each slice that was worked on, and words that count them. */
export function RecentStrip({ project }: { project: AvailableProject }) {
  const lanes = recentWork(project, useDataTime());
  const hours = `the last ${String(RECENT_HOURS)} hours`;
  return (
    <div className="rounded-xl border border-edge bg-surface px-3.5 py-2.5">
      {lanes.length === 0 ? null : (
        <div aria-hidden="true" className="mb-1.5 flex flex-col gap-0.75 border-r border-sub">
          {lanes.map((lane, index) => (
            <div key={index} className="relative h-1 rounded-full bg-hair">
              {lane.map(({ role, from, to }) => <i key={`${role} ${String(from)}`} className={`absolute h-full min-w-0.5 rounded-full ${COLORS[role]}`} style={{ left: `${String(from)}%`, width: `${String(to - from)}%` }} />)}
            </div>
          ))}
        </div>
      )}
      <p className="text-compact text-sub">{lanes.length === 0 ? `Nothing ran in ${hours}` : `${plural(lanes.length, "piece")} of work in ${hours}`}</p>
    </div>
  );
}
