import type { ReactNode } from "react";
import { Link } from "react-router";

import { projectIn } from "../../shared/repository-projects.ts";
import { areaName, useProjectArea, useProjectLink } from "../frame/index.ts";
import type { Slice } from "../../shared/project.ts";
import { PAGE } from "../page/index.ts";
import { buttonClass, EmptyState } from "../ui/index.ts";
import { SliceBadges } from "./evidence.tsx";
import { StatusTag } from "./marks.tsx";
import { SliceLink, useChange, useSearch } from "./place.tsx";
import { boardLanes } from "./slices.ts";
import { StatusChips } from "./list.tsx";
import { type View, Workspace } from "./workspace.tsx";

/** A project's slices in columns by state. */
export function BoardScreen() {
  return <Workspace {...(PAGE.isReceiver && { filters: (view: View) => <StatusChips {...view} /> })}
    shownIn={shownOnBoard} title="Board">{(view) => <Board {...view} />}</Workspace>;
}

function lanesOf(view: View) {
  return boardLanes(view.project, { ...view, status: PAGE.isReceiver ? view.status : null });
}

function shownOnBoard(view: View): Slice[] {
  const { lanes, merged } = lanesOf(view);
  return [...lanes.flatMap(({ slices }) => slices), ...(view.showsMerged ? merged : [])];
}

function Board(view: View) {
  const { showsMerged, query } = view;
  const { lanes, merged, mergedCount } = lanesOf(view);
  const change = useChange();
  const [, search] = useSearch(view.project.id);
  const card = (slice: Slice) => <Card key={slice.ref} slice={slice} view={view} />;
  if (lanes.length === 0 && (!showsMerged || merged.length === 0)) {
    return <EmptyState icon="list" title="No slice matches" action={<button className={buttonClass()} type="button" onClick={() => {
      search(""); change({ status: null });
    }}>Clear the filters</button>}>Try other words, or another state.</EmptyState>;
  }
  return (
    <>
      {lanes.length === 0 ? null : <div aria-label="Board" className="overflow-x-auto" role="region" tabIndex={0}>
        <div className="grid auto-cols-[minmax(12rem,1fr)] grid-flow-col items-start gap-3 phone:auto-cols-[16rem]">
          {lanes.map(({ title, slices }) => <Lane key={title} count={String(slices.length)} title={title}>{slices.length === 0 ? <p className="px-1 py-2 text-dim">None</p> : slices.map(card)}</Lane>)}
        </div>
      </div>}
      {mergedCount === 0 || (PAGE.isReceiver && view.status !== null && view.status !== "merged") ? null : (
        <section className="rounded-xl border border-edge bg-surface p-2.5">
          <div className="flex flex-wrap items-center gap-2 px-1">
            <h2 className="flex-1 font-semibold">Merged <span className="font-mono text-xs text-dim">{query.trim() === "" ? mergedCount : `${String(merged.length)} of ${String(mergedCount)}`}</span></h2>
            <button aria-expanded={showsMerged} className={buttonClass("quiet")} type="button" onClick={() => {
              change({ show: showsMerged ? "open" : "merged", ...(view.status === "merged" && { status: null }) });
            }}>{showsMerged ? "Hide merged" : "Show merged"}</button>
          </div>
          {showsMerged ? <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2">{merged.length === 0 ? <p className="px-1 text-dim">No merged slice matches.</p> : merged.map(card)}</div> : null}
        </section>
      )}
    </>
  );
}

function Lane({ title, count, children }: { title: string; count: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-edge bg-surface p-2.5">
      <h2 className="flex items-center justify-between gap-2 px-1 pb-2 font-semibold">{title} <span className="font-mono text-xs text-dim">{count}</span></h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function Card({ slice, view }: { slice: Slice; view: View }) {
  const area = useProjectArea();
  const linkTo = useProjectLink();
  const repository = view.repository ?? view.project;
  const own = projectIn(repository, { sliceRef: slice.ref });
  const outside = repository.projects?.length ? slice.dependsOn.flatMap(({ target, resolved }) => {
    if (target === null || resolved) return [];
    const other = projectIn(repository, { sliceRef: target });
    return other === own ? [] : [{ target, area: other ?? "" }];
  }) : [];
  const card = (
    <SliceLink className="flex min-h-11 flex-col gap-0.5 rounded-lg border border-edge bg-panel px-2.5 py-1.5 wrap-anywhere -outline-offset-2 hover:border-edge-strong aria-[current=true]:border-mint aria-[current=true]:bg-mint/8 phone:text-[0.9375rem]" slice={slice.ref}>
      <span className="font-mono text-2xs text-dim">{slice.ref}{area === null && view.project.projects?.length ? ` · ${areaName(projectIn(view.project, { sliceRef: slice.ref }) ?? "")}` : ""}</span>{" "}
      {view.hasPlanDetails ? <strong>{slice.title}</strong> : null}{" "}
      <span className="flex flex-wrap gap-1">
        <StatusTag project={view.project} slice={slice} knowsReadiness={view.knowsReadiness} />
        <SliceBadges project={view.project} slice={slice.ref} />
      </span>
    </SliceLink>
  );
  return outside.length === 0 ? card : <div className="flex min-w-0 flex-col rounded-lg border border-edge bg-panel">
    {card}
    {outside.map(({ target, area: other }) => <p className="px-2.5 py-1.5 text-xs text-sub wrap-anywhere" key={target}>
      Waits for <Link className="font-semibold text-mint underline underline-offset-2" to={linkTo("/board", { project: repository.id, slice: target, area: other })}>{target}</Link> in {areaName(other)}
    </p>)}
  </div>;
}
