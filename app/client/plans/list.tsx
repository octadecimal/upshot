import { Link } from "react-router";

import { runningNow } from "../../shared/timeline/index.ts";
import type { Slice } from "../../shared/project.ts";
import { areaName, useProjectArea, useProjectLink } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { Button, EmptyState } from "../ui/index.ts";
import { SliceBadges } from "./evidence.tsx";
import { ProgressBar, StatusTag } from "./marks.tsx";
import { SliceLink, useChange, useSearch } from "./place.tsx";
import { filterSlices, planProgress, type PlanProgress, type StatusFilter } from "./slices.ts";
import { type View, Workspace } from "./workspace.tsx";

/** A project's slices, grouped by plan. This is also a phone's view of slices. */
export function ListScreen() {
  return <Workspace filters={(view) => <StatusChips {...view} />} shownIn={(view) => filterSlices(view.project, view).slices} title="List">{(view) => <List {...view} />}</Workspace>;
}

const CHIPS: Readonly<Record<StatusFilter, string>> = {
  "in progress": "In progress", authorized: "Authorized", blocked: "Blocked", proposed: "Proposed", merged: "Merged", "not kept": "Not kept", superseded: "Superseded",
};

export function StatusChips(view: View) {
  const { chips, status } = filterSlices(view.project, view);
  const change = useChange();
  return (
    <div aria-label="State" className="flex flex-wrap gap-1.5 phone:-mx-4 phone:flex-nowrap phone:gap-2 phone:overflow-x-auto phone:px-4 phone:py-1 phone:[scrollbar-width:none]" role="group">
      {chips.map(({ key, count }) => (
        <button key={key} aria-pressed={key === status} className="group inline-flex flex-none items-center phone:min-h-11" type="button" onClick={() => { change({ status: key }); }}>
          <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-edge bg-surface px-2.5 font-medium text-sub group-hover:text-ink group-aria-pressed:border-edge-strong group-aria-pressed:bg-elev group-aria-pressed:text-ink phone:min-h-9 phone:px-3.5 phone:text-sm">
            {key === null ? "All" : CHIPS[key]}<b className="font-mono text-xs font-semibold text-dim group-aria-pressed:text-ink">{count}</b>
          </span>
        </button>
      ))}
    </div>
  );
}

export function List(view: View) {
  const { slices, mergedCount } = filterSlices(view.project, view);
  const groups = planProgress(view.project).map((plan) => ({ plan, own: slices.filter((slice) => slice.plan === plan.name) }))
    .filter(({ plan, own }) => own.length > 0 || (PAGE.isReceiver && plan.name === view.plan && plan.total === 0));
  if (groups.length === 0) return <Nothing mergedCount={mergedCount} view={view} />;
  return (
    <div className="flex flex-col gap-3">
      {groups.map(({ plan, own }) => <Plan key={plan.name} plan={plan} slices={own} view={view} />)}
    </div>
  );
}

function Plan({ plan: { title, name, merged, total }, slices, view }: { plan: PlanProgress; slices: readonly Slice[]; view: View }) {
  const linkTo = useProjectLink();
  const { count, isComplete } = runningNow(view.project, name);
  const area = useProjectArea();
  const placement = view.project.plans.find(row => row.name === name)?.project ?? "";
  return (
    <section className="overflow-hidden rounded-xl border border-edge bg-surface">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hair px-3.5 py-2.5">
        <h2 className="min-w-0 flex-1 font-semibold wrap-anywhere phone:basis-full phone:text-base">{PAGE.isReceiver
          ? <Link className="underline-offset-2 hover:underline phone:inline-flex phone:min-h-11 phone:items-center" to={linkTo("/plan", { project: view.project.id, plan: name })}>{title}</Link> : title}</h2>
        {!PAGE.isReceiver && view.project.projects?.length && area === null ? <span className="text-xs text-sub">{areaName(placement)}</span> : null}
        {PAGE.isReceiver ? <span className="text-compact text-sub capitalize">{view.project.plans.find(row => row.name === name)?.state}</span> : null}
        <span className="text-xs text-sub phone:text-compact">{merged} of {total} merged{count === 0 && isComplete ? null : <span className="text-mint"> · {area === null ? `${String(count)}${isComplete ? "" : "+"} running` : isComplete ? `${String(count)} running` : count === 0 ? "Running tasks not known" : `At least ${String(count)} running`}</span>}</span>
        <ProgressBar done={merged} total={total} />
      </header>
      <ul className="divide-y divide-hair">
        {slices.map((slice) => (
          <li key={slice.ref}>
            <SliceLink
              className="flex min-h-[45px] items-center gap-x-3 px-2.5 py-1.5 -outline-offset-2 hover:bg-hover aria-[current=true]:bg-mint/8 aria-[current=true]:inset-ring aria-[current=true]:inset-ring-mint/40
                phone:min-h-14 phone:flex-wrap phone:gap-y-1 phone:py-2.5"
              slice={slice.ref}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere">
                <span className="font-mono text-2xs text-dim">{slice.ref}</span>{" "}
                {view.hasPlanDetails ? <strong className="text-compact leading-tight phone:text-[0.9375rem]">{slice.title}</strong> : null}
              </span>{" "}
              <span className="flex flex-wrap justify-end gap-1">
                <StatusTag project={view.project} slice={slice} knowsReadiness={view.knowsReadiness} />
                <SliceBadges project={view.project} slice={slice.ref} />
              </span>
            </SliceLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Nothing({ view: { project, showsMerged, query, status, plan }, mergedCount }: { view: View; mergedCount: number }) {
  const change = useChange();
  const [, search] = useSearch(project.id);
  if (!showsMerged && mergedCount > 0 && query.trim() === "" && status === null) {
    return (
      <EmptyState action={<Button onClick={() => { change({ show: "merged" }); }}>Include merged</Button>} icon="check" title="Everything is merged">
        {`All ${String(mergedCount)} slices ${plan === null ? "of this project" : "of this plan"} are merged.`}
      </EmptyState>
    );
  }
  if (query.trim() === "" && status === null) return <EmptyState icon="list" title="No slices yet">This plan has no slices.</EmptyState>;
  return <EmptyState action={<Button onClick={() => { search(""); change({ status: null }); }}>Clear the filters</Button>} icon="list" title="No slice matches">Try other words, or another state.</EmptyState>;
}
