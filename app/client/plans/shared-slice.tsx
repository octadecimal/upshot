import type { ReactNode } from "react";
import { Link } from "react-router";

import { type ProjectSection, type Slice, taskMachineLabel } from "../../shared/project.ts";
import { isRunning, timeOf } from "../../shared/timeline/index.ts";
import { useNow } from "../data/index.ts";
import { linkTo, OpenOnPC } from "../frame/index.ts";
import { buttonClass, shortDuration } from "../ui/index.ts";
import { plural } from "./marks.tsx";

/** A verified summary and any current activity tied to this exact slice. */
export function SharedSliceDetail({ owner, slice, standalone = false, showHeading = true, children }: {
  owner: ProjectSection; slice: Slice; standalone?: boolean; showHeading?: boolean; children?: ReactNode;
}) {
  return (
    <article className="flex min-w-0 flex-col gap-2.5 wrap-anywhere">
      <header>
        {showHeading ? <h2 className="font-mono text-base font-semibold" tabIndex={-1}>{slice.ref}</h2> : null}
        <p className="mt-1 text-sub capitalize">{slice.state}</p>
        {slice.state === "authorized" ? <p className="text-sub">Readiness unavailable</p> : null}
      </header>
      {children}
      <SliceActivity owner={owner} slice={slice} />
      <p className="text-sub">Plan text and dependencies are available on the source PC.</p>
      <SharedSliceActions owner={owner.id} slice={slice} standalone={standalone} />
    </article>
  );
}

export function SharedSliceActions({ owner, slice, standalone }: { owner: string; slice: Slice; standalone: boolean }) {
  return <div className="flex flex-wrap gap-2">
    <Link className={buttonClass("quiet")} to={linkTo(standalone ? "/plan" : "/slice", { project: owner, plan: slice.plan, slice: slice.ref })}>
      {standalone ? "Plan summary" : "Slice page"}
    </Link>
    {standalone ? <OpenOnPC owner={owner} /> : null}
  </div>;
}

export function SliceActivity({ owner, slice }: { owner: ProjectSection; slice: Slice }) {
  const now = useNow();
  const tasks = owner.tasks?.filter(row => row.sliceRef === slice.ref && isRunning(row)) ?? [];
  const waits = owner.sharing?.waits.filter(row => row.sliceRef === slice.ref) ?? [];
  if (tasks.length + waits.length === 0) return null;
  return <section className="space-y-1 border-y border-hair py-2">
    <h3 className="label">{tasks.length === 0 ? "Waiting" : `Live work · ${plural(tasks.length, "task")}`}</h3>
    <ul className="space-y-1">
    {tasks.map(task => {
      const machine = taskMachineLabel(task);
      const started = timeOf(task.startedAt);
      return <li key={task.id}>
        <p>{task.title}</p>
        <p className="text-xs text-sub">{task.role}{machine === null ? null : <> · <bdi>{machine}</bdi></>}
          {started === null ? null : ` · ${shortDuration(Math.max(0, now - started))}`}
        </p>
      </li>;
    })}
    {waits.map(wait => <li key={wait.id}>Waiting for {wait.state === "dependency" ? "a dependency" : wait.state === "ci" ? "CI" : "approval"} · <bdi>{wait.machine}</bdi></li>)}
    </ul>
  </section>;
}
