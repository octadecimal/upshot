import { useState } from "react";
import { Link } from "react-router";

import { useOverview, useReceiverSummaries } from "../data/index.ts";
import { linkTo, Screen, useParameters } from "../frame/index.ts";
import { EmptyState, Loading } from "../ui/index.ts";
import { Chart } from "./chart.tsx";
import { liveTimelineProject, reportingSource } from "./receiver-rows.ts";

export function ReceiverReportTimeline() {
  const { project, plan, of, item } = useParameters();
  const overview = useOverview();
  const summaries = useReceiverSummaries().filter(row => project === null || row.project.id === project);
  const charts = summaries.filter(row => row.project.state === "available");
  const legacyOwner = charts.find(({ project }) => item?.startsWith(`task:${project.id}:work:`))?.project.id;
  const selectedProject = project ?? of ?? legacyOwner ?? charts[0]?.project.id;
  const selectedMissing = of !== null && project === null && summaries.every(row => row.project.id !== of);
  return <Screen title="Timeline"><div className="flex min-w-0 flex-col gap-3">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <Link className="text-sub underline underline-offset-2" to={linkTo("/running", { project })}>Running</Link>
      <Link className="text-sub underline underline-offset-2" to={linkTo("/open-on-pc", { project })}>Open on this PC</Link>
      <span className="text-dim">Current work and waits</span>
    </div>
    {overview === null ? <Loading>Loading the Timeline</Loading> : charts.length === 0
      ? <EmptyState icon="clock" title={project === null ? "No shared projects" : "This project is unavailable"}>Choose an available shared project to see its Timeline.</EmptyState>
      : null}
    {selectedMissing && overview !== null ? <p role="status" className="text-sub">The selected project is unavailable.</p> : null}
    {charts.map(({ project: section, plans, label }) => section.state === "available"
      ? <ProjectChart key={section.id} section={section} plans={plans} label={label} plan={plan} grouped={project === null}
          ownsSelection={section.id === selectedProject} showName={charts.length > 1} />
      : null)}
  </div></Screen>;
}

function ProjectChart({ section, plans, label, plan, grouped, ownsSelection, showName }: {
  section: Parameters<typeof liveTimelineProject>[0];
  plans: Parameters<typeof liveTimelineProject>[1];
  label: string;
  plan: string | null;
  grouped: boolean;
  ownsSelection: boolean;
  showName: boolean;
}) {
  const [source, setSource] = useState<string | null>(null);
  const sources = [...new Set([
    ...(section.sharing?.sources.map(row => row.name) ?? []),
    ...section.tasks.flatMap(task => reportingSource(task) ?? []),
    ...(section.sharing?.waits.map(wait => wait.machine) ?? []),
  ])];
  const chosen = source !== null && sources.includes(source) ? source : null;
  const project = liveTimelineProject(section, plans, chosen, plan);
  const coverage = project.sharing?.activityCoverage;
  const status = coverage === "complete" ? "Current activity reports" : coverage === "partial" ? "Partial activity coverage" : "Activity unknown";
  return <section aria-label={section.name} className="flex min-w-0 flex-col gap-2">
    {showName ? <h2 className="font-semibold">{section.name}</h2> : null}
    {plan !== null && !plans.some(row => row.key === plan) ? <p role="status" className="text-sub">This plan is unavailable in the shared summary. Project-level reports are shown below.</p> : null}
    <Chart project={project} inbox={null} plan={plan} live={{ ownsSelection, grouped, label, header: (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-2 text-compact text-sub">
        <span role="status" className="font-semibold">{status}</span>
        {sources.length < 2 ? null : <label className="flex items-center gap-1.5">Reporting source
          <select className="rounded border border-edge bg-panel px-1.5 py-0.5" value={chosen ?? ""} onChange={event => { setSource(event.target.value || null); }}>
            <option value="">All sources</option>
            {sources.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>}
        {project.sharing?.sources.filter(row => row.status !== "current").map((row, index) =>
          <span key={index}><bdi>{row.name}</bdi> · {row.status}</span>)}
      </div>
    ) }} />
  </section>;
}
