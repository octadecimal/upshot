import type { ReactNode } from "react";
import { Link } from "react-router";

import { bindingWindow } from "../../shared/quota.ts";
import { useOverview, useProjects, useQuota } from "../data/index.ts";
import { linkTo, type Path } from "../frame/index.ts";
import { providerName } from "../ui/index.ts";

/** How the rest stands, below what needs the person. */
export function Glance() {
  const overview = useOverview()?.data;
  const pools = useQuota()?.data.pools ?? [];
  const tasks = useProjects().flatMap((project) => project.state === "available" ? project.tasks : []);
  const quiet = tasks.filter(({ active, quietSince }) => active && quietSince !== null).length;
  const [lowest] = pools.flatMap((pool) => {
    const left = bindingWindow(pool)?.remaining ?? null;
    return left === null ? [] : [{ left, pool }];
  }).sort((a, b) => a.left - b.left);
  // When not every project could be read, the number is only the least that it can be.
  const isLeast = overview?.activeCount.coverage === "incomplete" && overview.projects.length > 0;
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Tile name="Running now" note={quiet === 0 ? "None silent for too long" : `${String(quiet)} silent for too long`} to="/running">
        {overview === undefined ? "–" : `${String(overview.activeCount.verified)}${isLeast ? "+" : ""}`}
      </Tile>
      <Tile name="Lowest quota" note={lowest === undefined ? "No reading yet" : [providerName(lowest.pool.provider), lowest.pool.name].filter((part) => part !== null).join(" · ")} to="/quota">
        {lowest === undefined ? "–" : <>{Math.round(lowest.left)}%<small className="ml-1 text-sm font-medium text-sub">left</small></>}
      </Tile>
    </div>
  );
}

function Tile({ to, name, note, children }: { to: Path; name: string; note: string; children: ReactNode }) {
  return (
    <Link className="flex flex-col rounded-2xl border border-edge bg-surface px-3.5 py-3 hover:bg-panel" to={linkTo(to)}>
      <span className="text-compact text-sub">{name}</span>
      <span className="text-[1.75rem]/tight font-bold">{children}</span>
      <span className="text-compact text-dim">{note}</span>
    </Link>
  );
}
