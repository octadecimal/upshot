import { Link } from "react-router";

import { useOverview } from "../data/index.ts";
import { linkTo, type Path, useParameters } from "./links.ts";

/** The projects as a row of chips above a phone's list. `countOf` gives the number on each chip, and `null` means all projects. */
export function ProjectFilter({ path, countOf }: { path: Path; countOf: (projectId: string | null) => number }) {
  const overview = useOverview();
  const { project } = useParameters();
  if (overview === null || overview.data.projects.length === 0) return null;
  const chips = [{ id: null, name: "All" }, ...overview.data.projects];
  return (
    <nav aria-label="Project" className="-mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
      {chips.map(({ id, name }) => {
        const count = countOf(id);
        return (
          <Link key={id} aria-current={id === project ? "true" : undefined} className="group inline-flex min-h-11 flex-none items-center" to={linkTo(path, { project: id })}>
            <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-edge bg-surface px-3.5 text-sm font-medium text-sub group-aria-current:border-edge-strong group-aria-current:bg-elev group-aria-current:text-ink">
              <span className="max-w-44 truncate">{name}</span>
              {count === 0 ? null : <b className="font-mono text-xs font-semibold text-dim group-aria-current:text-amber">{count}</b>}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
