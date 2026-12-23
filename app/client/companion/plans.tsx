import { useState } from "react";
import { Link } from "react-router";

import { detailGraph } from "../../shared/plan-detail.ts";
import type { ProjectSection } from "../../shared/project.ts";
import { CheckStatus, SliceChecks } from "../checks/index.tsx";
import { excerptTitle, type ReceiverPlan, useSliceSubagents } from "../data/index.ts";
import { linkTo } from "../frame/index.ts";
import { Icon } from "../ui/index.ts";
import { SourceTime } from "./cards.tsx";

type GraphSlice = ReturnType<typeof detailGraph>["slices"][number];
const tone = (state: string) => state === "merged" ? "text-mint" : state === "in progress" ? "text-sky" : "text-sub";

export function PlanCards({ rows, overview = false, now }: { rows: readonly ReceiverPlan[]; overview?: boolean; now: number }) {
  return rows.map(({ project, plans, detail, detailNotice, source, readAt, saved, refresh }) => {
    if (!plans.length) return null;
    const graph = detail ? detailGraph(detail) : null;
    const byRef = new Map(graph?.slices.map(slice => [slice.ref, slice]));
    return <div className="comp-group" key={project.id}>
      {detailNotice ? <p className="comp-small">{detailNotice}</p> : null}
      {plans.map(plan => {
        const merged = plan.slices.filter(row => row.state === "merged").length;
        const progress = plan.slices.filter(row => row.state === "in progress").length;
        const proposed = plan.slices.filter(row => row.state === "proposed").length;
        const title = graph?.plans.find(row => row.key === plan.key)?.title.text;
        return <section className="comp-card comp-plan" key={plan.key}>
          <div className="comp-between"><p className="comp-line"><Icon name="document" /><bdi>{project.name}</bdi></p>
            <span className="comp-small">{merged} of {plan.slices.length} merged</span></div>
          <h2 className="mt-2"><Link className="comp-jump" to={linkTo("/plan", { project: project.id, plan: plan.key })}>
            <bdi>{excerptTitle(title, plan.key)}</bdi><Icon name="forward" />
          </Link></h2>
          <div className="comp-slice-bar" aria-hidden="true">{plan.slices.map(slice => <i key={slice.id} className={tone(slice.state)} />)}</div>
          <p className="comp-small">{progress} in progress · {proposed} proposed</p>
          {source !== null && readAt !== null
            ? <SourceTime source={source} at={readAt} now={now} saved={saved} refresh={refresh} /> : null}
          {!overview && plan.slices.length > 0 ? <details><summary>{detail ? "Slices and dependencies" : "Slice states"}</summary>
            <ul className="comp-divided">{plan.slices.map(slice => {
              const ref = plan.key + "/" + slice.id;
              return <SliceItem key={slice.id} project={project} refId={ref} id={slice.id} state={slice.state} detail={byRef.get(ref)} />;
            })}</ul>
          </details> : null}
        </section>;
      })}
    </div>;
  });
}

function SliceItem({ project, refId, id, state, detail }: {
  project: ProjectSection; refId: string; id: string; state: string; detail: GraphSlice | undefined;
}) {
  const title = excerptTitle(detail?.title.text, "#" + id);
  const [open, setOpen] = useState(false);
  return <li>
    <details className="comp-slice-details" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary><bdi>{title}</bdi> <span className={tone(state)}>{state}</span></summary>
      {detail?.summary.text ? <p>{detail.summary.text}</p> : null}
      {detail ? <>
        <p>{detail.ready ? "Ready" : detail.gated ? "Additional requirement" : detail.waits > 0 ? `${String(detail.waits)} waiting` : null}</p>
        <References project={project.id} label="Prerequisites" refs={detail.dependsOn} />
        <References project={project.id} label="Dependents" refs={detail.dependents.map(target => ({ target, resolved: true }))} />
      </> : null}
      <Link className="comp-jump" to={linkTo("/slice", { project: project.id, slice: refId })}>
        Open slice <Icon name="forward" />
      </Link>
      {open ? <SliceEvidence project={project} refId={refId} /> : null}
    </details>
    <CheckStatus project={project.id} slice={refId} />
  </li>;
}

function SliceEvidence({ project, refId }: { project: ProjectSection; refId: string }) {
  const subagents = useSliceSubagents(project, refId);
  return <>
    {subagents === null ? <p>Subagent coverage unavailable</p>
      : <p>{subagents.verified} verified {subagents.verified === 1 ? "subagent" : "subagents"}{subagents.complete ? "" : " · Partial"}</p>}
    <SliceChecks project={project.id} slice={refId} />
  </>;
}

function References({ project, label, refs }: {
  project: string; label: string; refs: readonly { target: string; resolved: boolean }[];
}) {
  if (!refs.length) return null;
  return <div><p className="label">{label}</p><ul>{refs.map(({ target, resolved }) => <li key={target}>
    <Link className="comp-jump" to={linkTo("/slice", { project, slice: target })}><bdi>{target}</bdi><Icon name="forward" /></Link>
    {resolved ? null : " · Waiting"}
  </li>)}</ul></div>;
}
