import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { taskMachineLabel } from "../../shared/project.ts";
import { isRunning, RANGES, type Range, timeOf } from "../../shared/timeline/index.ts";
import { useConnection, useNow, useOverview, useProjects, useReceiverWorkspace } from "../data/index.ts";
import { linkTo, useIsPhone, useParameters } from "../frame/index.ts";
import { Choice } from "../ui/index.ts";
import { AxisTimes } from "./axis.tsx";
import { TaskLane } from "./bars.tsx";
import { Fact, Facts } from "./card.tsx";
import { UNKNOWN_COLOR } from "./colors.ts";
import { Frame, useEscape } from "./inspector.tsx";
import { MovingWindow, useMoving, usePlace } from "./moving.tsx";
import { type Report, receiverReports } from "./receiver-rows.ts";
import { useSelection } from "./selection.ts";
import { useZone } from "./view.ts";
import { timeWords } from "./words.ts";
import "./timeline.css";

const labels: Record<Range, string> = { "30m": "30 minutes", "2h": "2 hours", "6h": "6 hours", "24h": "24 hours", all: "All reported time" };
const ranges = RANGES.map(value => ({ value, label: labels[value] }));

export function ReceiverReportTimeline() {
  const { project, plan } = useParameters();
  const projects = useProjects().filter(row => project === null || row.id === project);
  const overview = useOverview();
  const connection = useConnection();
  const workspace = useReceiverWorkspace();
  const [selection, select] = useSelection();
  const [range, setRange] = useState<Range>("30m");
  const zone = useZone();
  const isPhone = useIsPhone();
  const panel = useRef<HTMLElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const groups = projects.map(row => ({ project: row, reports: receiverReports(row, workspace?.snapshots ?? [], plan) }));
  const reports = groups.flatMap(row => row.reports);
  const selected = reports.find(row => selection === `task:${row.id}`);
  const canCheck = connection === "reconnecting" || connection === "unreachable" || overview?.data.projects
    .filter(row => project === null || row.id === project)
    .every(row => projects.some(section => section.id === row.id)) === true;
  useEffect(() => {
    if (canCheck && selection !== null && selected === undefined) {
      if (document.activeElement === document.body && lastFocus.current?.isConnected === false) status.current?.focus();
      select(null);
    }
  }, [canCheck, select, selected, selection]);
  const close = () => {
    panel.current?.querySelector<HTMLButtonElement>("button[data-report][aria-pressed=true]")?.focus();
    select(null);
  };

  const coverage = projects.map(row => row.sharing?.activityCoverage);
  const activity = coverage.every(value => value === undefined || value === "unknown") ? "Activity unknown"
    : coverage.every(value => value === "complete") ? "Current activity reports" : "Partial activity coverage";
  const times = reports.flatMap(row => row.at ?? []);
  return <div className="flex flex-col gap-3" onFocusCapture={event => {
    if (event.target instanceof HTMLElement) lastFocus.current = event.target;
  }}>
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <p ref={status} role="status" tabIndex={-1} className="font-semibold">{activity}</p>
      <Link className="text-sub underline underline-offset-2" to={linkTo("/running", { project })}>Running</Link>
    </div>
    <span role="status" className="sr-only">{selected === undefined ? null : `${reportName(selected)} · ${machineOf(selected)}`}</span>
    {reports.length === 0 ? <p className="text-sub">No current work reports match this view.</p> :
      <MovingWindow choice={{ range, custom: null }} starts={{ tasks: times, others: [] }} className="tl-beside">
        <section ref={panel} aria-label="Reported work" className="min-w-0 rounded-xl border border-edge bg-surface">
          <div className="border-b border-hair p-2">
            <Choice label="Range of time" options={ranges} value={range} onChange={setRange} />
          </div>
          <div className="h-8 px-3"><AxisTimes zone={zone} mostTicks={isPhone ? 4 : 8} /></div>
          {groups.filter(group => group.reports.length > 0).map(group => <section key={group.project.id} className="border-t border-hair px-3 py-2">
            <h2 className="break-words font-semibold">{group.project.name}</h2>
            {[...Map.groupBy(group.reports, row => row.plan)].map(([name, rows]) => <div key={name ?? ""} className="mt-2">
              <h3 className="break-all text-sm font-medium text-sub">{name ?? "Project-level reports"}</h3>
              {[...Map.groupBy(rows, row => row.slice)].map(([slice, items]) => <div key={slice ?? ""}>
                {slice === null ? null : <h4 className="mt-1 break-all text-compact text-sub">{slice}</h4>}
                <ul>{items.map(row => <ReportRow key={row.id} row={row} selected={row === selected}
                  onSelect={() => { select(row === selected ? null : `task:${row.id}`); }} />)}</ul>
              </div>)}
            </div>)}
          </section>)}
        </section>
        {selected === undefined ? null : <ReportInspector key={selected.id} row={selected} onClose={close} />}
      </MovingWindow>}
  </div>;
}

function reportName(row: Report): string {
  if (row.kind === "work") return row.task.title;
  return row.wait.state === "ci" ? "Waiting for CI" : row.wait.state === "approval" ? "Waiting for approval" : "Waiting for a dependency";
}

function machineOf(row: Report): string {
  return (row.kind === "wait" ? row.wait.machine : taskMachineLabel(row.task)) ?? "Reporting machine unknown";
}

function stateOf(row: Report): string {
  if (row.kind === "wait") return "Reported wait";
  if (isRunning(row.task)) return row.at === null ? "Running · Start time unknown" : "Running";
  return row.task.state === "pending" || row.task.state === "reserved" ? "Queued" : "Reported activity";
}

function ReportRow({ row, selected, onSelect }: { row: Report; selected: boolean; onSelect: () => void }) {
  return <li className="border-b border-hair last:border-b-0">
    <button className="w-full min-h-11 rounded px-1 py-1 text-left hover:bg-panel aria-pressed:bg-panel" type="button" data-report="" aria-pressed={selected} onClick={onSelect}>
      <span className="block break-words text-sm font-medium">{reportName(row)}</span>
      <span className="block break-words text-compact text-sub">{stateOf(row)} · <bdi>{machineOf(row)}</bdi></span>
    </button>
    {row.kind === "wait" ? <WaitMark at={row.at} /> : row.at === null ? null :
      <div className="overflow-hidden"><div className="[&>.tl-lane]:h-5"><TaskLane task={row.task} mode="status" planColor={UNKNOWN_COLOR} /></div></div>}
  </li>;
}

function WaitMark({ at }: { at: number }) {
  const place = usePlace();
  const inside = useMoving(({ window }) => at >= window.from && at <= window.to);
  return <div aria-hidden="true" className="tl-lane h-5 overflow-hidden">{inside ?
    <i className="tl-tick size-2 rounded-full bg-amber" data-wait-mark="" style={place.point(at)} /> : null}</div>;
}

function ReportInspector({ row, onClose }: { row: Report; onClose: () => void }) {
  const rail = useRef<HTMLElement>(null);
  const now = useNow();
  const zone = useZone();
  const read = row.kind === "work" ? timeOf(row.task.reportedAt) : null;
  useEffect(() => { rail.current?.focus(); }, []);
  useEscape(rail, true, onClose);
  return <aside ref={rail} className="tl-rail" aria-label="Inspector" tabIndex={-1}>
    <Frame title={reportName(row)} place={stateOf(row)} onClose={onClose}>
      <Facts>
        <Fact name="Machine"><bdi>{machineOf(row)}</bdi></Fact>
        <Fact name="Reference">{row.kind === "wait" ? row.wait.sliceRef : row.task.sliceRef ?? row.plan}</Fact>
        <Fact name={row.kind === "wait" ? "Wait reported at" : "Started"}>{row.at === null ? null : timeWords(row.at, now, zone)}</Fact>
        <Fact name="Last read">{read === null ? null : timeWords(read, now, zone)}</Fact>
      </Facts>
    </Frame>
  </aside>;
}
