import { useState } from "react";
import { Link, useLocation } from "react-router";

import { HOUR } from "../../shared/timeline/index.ts";
import type { HistoryCopy, HistorySourceStatus } from "../../shared/timeline-history.ts";
import { type ReceiverPlan, receiverPlanRows, useHistorySources, useNow, useOverview, useReceiverPlans, useTimelineHistory } from "../data/index.ts";
import { linkTo, Screen, useParameters } from "../frame/index.ts";
import { clockTime, EmptyState, Loading } from "../ui/index.ts";
import { Chart } from "./chart.tsx";
import { recordedProject } from "./recorded.ts";
import { liveTimelineProject, reportingSource } from "./receiver-rows.ts";
import { nameIn, type Selection, useSelection } from "./selection.ts";
import { useZone } from "./view.ts";
import { timeWords } from "./words.ts";

export function ReceiverReportTimeline() {
  const { project, plan, of, item } = useParameters();
  const { key: locationKey } = useLocation();
  const [address, chooseAddress] = useSelection();
  const [pick, setPick] = useState<{ project: string; item: Selection; location: string } | null>(null);
  const overview = useOverview();
  const copies = useTimelineHistory();
  const statuses = useHistorySources();
  const summaries = useReceiverPlans().filter(row => project === null || row.project.id === project);
  const charts = summaries.filter(row => row.project.state === "available");
  if (pick !== null && (pick.location !== locationKey || !charts.some(row => row.project.id === pick.project))) setPick(null);
  const legacyOwner = charts.find(({ project }) => item?.startsWith(`task:${project.id}:work:`))?.project.id;
  const selectedProject = project ?? of ?? legacyOwner ?? charts[0]?.project.id;
  const selectedMissing = of !== null && project === null && summaries.every(row => row.project.id !== of);
  return <Screen title="Timeline"><div className="flex min-w-0 flex-col gap-3">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <Link className="text-sub underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center" to={linkTo("/open-on-pc", { project })}>Open on this PC</Link>
    </div>
    {overview === null ? <Loading>Loading the Timeline</Loading> : charts.length === 0
      ? <EmptyState icon="clock" title={project === null ? "No shared projects" : "This project is unavailable"}>Choose an available shared project to see its Timeline.</EmptyState>
      : null}
    {selectedMissing && overview !== null ? <p role="status" className="text-sub">The selected project is unavailable.</p> : null}
    {charts.map(row => row.project.state === "available"
      ? <ProjectChart key={row.project.id} section={row.project} read={row} plan={plan}
          copies={copies.filter(copy => copy.scope.project === row.project.id)}
          statuses={statuses?.filter(status => status.project === row.project.id) ?? null}
          selected={pick?.project === row.project.id ? pick.item : pick === null && selectedProject === row.project.id ? address : null}
          privatePick={pick?.project === row.project.id}
          dismissPrivate={() => { setPick(null); }}
          select={(item, privateItem) => {
            if (privateItem && item !== null) {
              setPick({ project: row.project.id, item, location: locationKey });
            } else {
              setPick(null);
              if (address !== null || item !== null) chooseAddress(item, project === null ? row.project.id : null);
            }
          }} showName={charts.length > 1} />
      : null)}
  </div></Screen>;
}

function ProjectChart({ section, read, plan, copies, statuses, selected, privatePick, dismissPrivate, select, showName }: {
  section: Parameters<typeof liveTimelineProject>[0];
  read: ReceiverPlan;
  plan: string | null;
  copies: readonly HistoryCopy[];
  statuses: readonly HistorySourceStatus[] | null;
  selected: Selection | null;
  privatePick: boolean;
  dismissPrivate: () => void;
  select: (item: Selection | null, privateItem: boolean) => void;
  showName: boolean;
}) {
  const now = useNow();
  const zone = useZone();
  const [source, setSource] = useState<string | null>(null);
  const sources = [...new Set([
    ...(section.sharing?.sources.map(row => row.name) ?? []),
    ...section.tasks.flatMap(task => reportingSource(task) ?? []),
    ...(section.sharing?.waits.map(wait => wait.machine) ?? []),
    ...copies.map(copy => copy.scope.source),
    ...(statuses?.map(row => row.source) ?? []),
  ])];
  const chosen = source !== null && sources.includes(source) ? source : null;
  if (chosen !== source) setSource(chosen);
  const visibleCopies = copies.filter(copy => chosen === null || copy.scope.source === chosen);
  const visibleStatus = (statuses ?? []).filter(row => chosen === null || row.source === chosen);
  const liveProject = liveTimelineProject(section, receiverPlanRows(read), chosen, plan);
  const project = recordedProject(liveProject, visibleCopies, visibleStatus, plan, read.detail !== null);
  const hasSummaryReference = (item: Selection) => {
    const plan = nameIn(item, "plan");
    if (plan !== null) return liveProject.plans.some(row => row.name === plan);
    return liveProject.slices.some(row => row.ref === nameIn(item, "slice"));
  };
  const longer = project.tasks.some(task => task.recorded && [
    ...task.recorded.work.map(span => span.from), ...task.recorded.waits.map(span => span.from), ...task.recorded.points,
  ].some(at => at < now - 6 * HOUR)) || visibleCopies.some(({ records }) => records.coverage.omittedGroups > 0 || records.coverage.omittedEvents > 0);
  const coverage = project.sharing?.activityCoverage;
  const status = coverage === "complete" ? "Current activity reports" : coverage === "partial" ? "Partial activity coverage" : "Activity unknown";
  return <section aria-label={section.name} className="flex min-w-0 flex-col gap-2">
    {showName ? <h2 className="font-semibold">{section.name}</h2> : null}
    <div role="group" className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-compact text-sub" aria-label="Plan data">
      <p>{read.label}{read.source === null ? null : <> · <bdi>{read.source}</bdi></>}
        {read.readAt === null ? null : <> · Read {clockTime(read.readAt, now)}</>}</p>
      {read.detailNotice && <p role="status">{read.detailNotice}</p>}
    </div>
    {!read.detailLoading && plan !== null && !project.plans.some(row => row.name === plan) ? <p role="status" className="text-sub">This plan is unavailable. Project-level reports are shown below.</p> : null}
    <Chart project={project} inbox={null} plan={plan} live={{ selected, privatePick, dismissPrivate, hasSummaryReference, select, label: read.label, now, longer,
      hasHistory: visibleCopies.some(copy => !visibleStatus.some(row => row.scope === copy.scope.scope && row.state === "expired")), header: (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-2 text-compact text-sub">
        <span role="status" className="font-semibold">{status}</span>
        {sources.length < 2 ? null : <label className="flex items-center gap-1.5">Reporting source
          <select className="rounded border border-edge bg-panel px-1.5 py-0.5 phone:min-h-11" value={chosen ?? ""} onChange={event => {
            setSource(event.target.value || null);
            if (selected !== null) select(null, false);
          }}>
            <option value="">All sources</option>
            {sources.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>}
        {project.sharing?.sources.filter(row => row.status !== "current").map((row, index) =>
          <span key={index}><bdi>{row.name}</bdi> · {row.status}</span>)}
        <div role="status" className="flex basis-full flex-wrap gap-x-3 gap-y-1">
          {visibleStatus.filter(row => row.state !== "available" || !visibleCopies.some(copy => copy.scope.scope === row.scope))
            .map(({ liveSource, source, state }) => <span key={liveSource}><bdi>{source}</bdi> · {{
              available: "Loading recorded history", off: "Timeline history is off", expired: "Recorded history expired",
              waiting: "Waiting for recorded history",
            }[state]}</span>)}
          {visibleCopies.map(({ scope, records }) => {
            const { earliest, missing, rejected, omittedGroups, omittedEvents } = records.coverage;
            const stale = scope.refresh === "stale" || project.sharing?.sources.some(row => row.name === scope.source
              && ["no report", "report expired", "project unavailable", "update required"].includes(row.status));
            const limited = missing + rejected + omittedGroups + omittedEvents > 0;
            if (!stale && !limited) return null;
            return <span key={scope.scope}><bdi>{scope.source}</bdi>
              {stale ? ` · Last known history · Read ${timeWords(scope.readAt, now, zone)}` : ""}
              {limited ? ` · Limited history${earliest === null ? "" : ` · Earliest retained ${timeWords(earliest, now, zone)}`}` : ""}
              {omittedGroups ? ` · ${String(omittedGroups)} attempts omitted` : ""}
              {omittedEvents ? ` · ${String(omittedEvents)} events omitted` : ""}
              {missing ? ` · ${String(missing)} missing` : ""}
              {rejected ? ` · ${String(rejected)} rejected` : ""}
            </span>;
          })}
          {visibleStatus.length === 0 && visibleCopies.length === 0 ? <span>Recorded history is unavailable</span> : null}
        </div>
      </div>
    ) }} />
  </section>;
}
