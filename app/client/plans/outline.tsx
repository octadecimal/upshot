import { Link } from "react-router";

import { linkTo, OpenOnPC, Screen, useParameters, useProjectLink } from "../frame/index.ts";
import { useNow, useReceiverPlans } from "../data/index.ts";
import { clockTime, EmptyState } from "../ui/index.ts";
import { SliceBadges } from "./evidence.tsx";
import { ProgressBar, StatusTag } from "./marks.tsx";
import { SliceLink } from "./place.tsx";
import { receiverPresentation } from "./presentation.ts";
import { planProgress, slicesOf } from "./slices.ts";
import type { View } from "./workspace.tsx";

/** A receiver's plan can show the permitted outline independently of the document reader. */
export function PlanOutline(view: View) {
  const { project, plan, hasPlanDetails } = view;
  const planLink = useProjectLink();
  return <div className="space-y-3">
    {hasPlanDetails ? null : <p className="text-sub">Plan text and comments are available on the source PC.</p>}
    {planProgress(project).filter(row => plan === null || row.name === plan).map(({ name, title, merged, total }) => <section
      key={name} className="rounded-lg border border-edge bg-surface">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hair px-3 py-2">
        <h2 className="min-w-0 flex-1 font-semibold wrap-anywhere">{project.projects?.length ? <Link className="underline-offset-2 hover:underline" to={planLink("/plan", { project: project.id, plan: name })}>{title}</Link> : title}</h2>
        <span className="text-sub">{merged} of {total} merged</span>
        <ProgressBar done={merged} total={total} />
      </header>
      <ol className="divide-y divide-hair">
        {slicesOf(project, name).map(slice => <li key={slice.ref}>
          <SliceLink className="flex min-h-11 items-start gap-3 px-3 py-2 wrap-anywhere -outline-offset-2 hover:bg-hover aria-[current=true]:bg-mint/8 phone:flex-wrap" slice={slice.ref}>
            <div className="min-w-0 flex-1">
              <span className="font-mono text-xs text-dim">{slice.ref}</span>
              {hasPlanDetails ? <h3 className="font-semibold">{slice.title}</h3> : null}
              {slice.summary === "" ? null : <p className="mt-0.5 whitespace-pre-line text-sub">{slice.summary}</p>}
            </div>
            <span className="flex max-w-full flex-wrap gap-1">
              <StatusTag project={project} slice={slice} knowsReadiness={view.knowsReadiness} />
              <SliceBadges project={view.project} slice={slice.ref} />
            </span>
          </SliceLink>
        </li>)}
      </ol>
    </section>)}
  </div>;
}

export function SharedPlansOverview() {
  const { project: id } = useParameters();
  const summaries = useReceiverPlans().filter(row => id === null || row.project.id === id);
  const now = useNow();
  return <Screen title="Plans">
    {summaries.length === 0 ? <EmptyState icon="document" title="No shared projects">Shared projects appear here when a source is approved.</EmptyState> : <div className="space-y-3">
      {summaries.map(row => {
        const { project, label, source, readAt, detailNotice } = row;
        const presentation = receiverPresentation(row);
        const plans = presentation === null ? [] : planProgress(presentation.project);
        return <section key={project.id} className="space-y-2 rounded-lg border border-edge bg-surface p-3">
        <header className="flex flex-wrap items-baseline gap-x-3">
          <h2 className="font-semibold wrap-anywhere">{project.name}</h2>
          <p className="text-sub">{label}{source === null ? null : <> · <bdi>{source}</bdi></>}{readAt === null ? null : <> · Read {clockTime(readAt, now)}</>}</p>
          {detailNotice && <p className="basis-full text-sub" role="status">{detailNotice}</p>}
        </header>
        {plans.length === 0 ? <p className="text-sub">No permitted plan summary is available for this project.</p> : <ul className="divide-y divide-hair">
          {plans.map(({ name, title, merged, total }) => <li key={name}>
              <Link className="flex min-h-10 flex-wrap items-center gap-x-3 rounded px-2 py-1 hover:bg-hover phone:min-h-11" to={linkTo("/plan", { project: project.id, plan: name })}>
                <strong className="min-w-0 flex-1 wrap-anywhere">{title}</strong>
                <span className="text-sub">{merged} of {total} merged</span>
                <ProgressBar done={merged} total={total} />
              </Link>
            </li>)}
        </ul>}
        <OpenOnPC owner={project.id} />
      </section>;
      })}
    </div>}
  </Screen>;
}
