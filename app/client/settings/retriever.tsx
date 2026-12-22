import { useId } from "react";
import { Link } from "react-router";

import { useIsConnected, useLastContact, useNow, useProjects, useReceiverWorkspace } from "../data/index.ts";
import { linkTo, useParameters, usePath } from "../frame/index.ts";
import { buttonClass, clockTime, Icon } from "../ui/index.ts";
import { Part } from "./parts.tsx";

export function RetrieverLink() {
  const place = useParameters();
  const path = usePath();
  const connected = useIsConnected();
  const statusId = useId();
  return <Link className="inline-flex min-h-7.5 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sub hover:bg-hover hover:text-ink aria-[current=page]:bg-mint/10 aria-[current=page]:text-mint phone:min-h-11"
    to={linkTo("/settings", { ...timelinePlace(place), section: "machines" })}
    aria-current={path === "/settings" ? "page" : undefined} aria-label="Retriever module settings" aria-describedby={statusId} title="Retriever module settings">
    <Icon name="settings" />
    <span className="text-compact compact:sr-only">Retriever <span className={connected ? "text-sub" : "text-amber"}>
      <span aria-hidden="true">· </span><span id={statusId}>{connected ? "Connected" : "Reconnecting"}</span>
    </span></span>
  </Link>;
}

export function RetrieverSettings() {
  const place = useParameters();
  const projects = useProjects().filter(project => place.project === null || project.id === place.project);
  const workspace = useReceiverWorkspace();
  const now = useNow();
  const contact = useLastContact();
  const connected = useIsConnected();
  if (!connected) return <p role="status" className="text-amber">Reconnecting to verify viewer access.</p>;
  const [onlyProject] = projects.length === 1 ? projects : [];

  return <>
    <Part title={onlyProject ? `${onlyProject.name} · Reporting sources` : "Reporting sources"}>
      {projects.every(project => !project.sharing?.sources.some(row => row.status !== "sharing off"))
        ? <p className="text-sub">No reporting sources are available to this viewer.</p> : null}
      {projects.map(project => {
        const sources = project.sharing?.sources.filter(row => row.status !== "sharing off") ?? [];
        if (sources.length === 0) return null;
        const coverage = project.sharing?.activityCoverage;
        return <div key={project.id} className="grid gap-2">
          {projects.length > 1 ? <h4 className="font-semibold"><bdi>{project.name}</bdi></h4> : null}
          <p className="text-compact text-sub">{coverage === "complete" ? "Complete coverage" : coverage === "partial" ? "Partial coverage" : "Current coverage unknown"}</p>
          <ul className="grid gap-2">
            {sources.map((row, index) => <li key={index} className="rounded-lg border border-edge bg-bg px-3 py-2.5">
              <div className="flex flex-wrap justify-between gap-x-3">
                <bdi className="break-words font-semibold">{row.name}</bdi>
                <span className={row.status === "current" ? "text-mint" : "text-amber"}>
                  {row.status === "current" ? "Reporting" : row.status === "no report" || row.status === "offline" ? "No current report" : row.status}
                </span>
              </div>
              <p className="text-compact text-sub">Last read {row.lastRead == null ? "unknown" : clockTime(row.lastRead, now)}</p>
            </li>)}
          </ul>
        </div>;
      })}
    </Part>
    <Part title="Sharing on this device" about="This paired browser can read approved work. Machine owners manage pairing and sharing.">
      <p className="text-compact text-sub">Connected{contact === null ? null : ` · Last contact ${clockTime(contact, now)}`}</p>
      <dl className="grid gap-1 text-compact">
        {([["plans", "Plan snapshots"], ["questions", "Question snapshots"], ["quota", "Quota snapshots"]] as const).map(([feed, label]) => {
          const state = workspace?.availability[feed];
          return <div key={feed} className="flex flex-wrap justify-between gap-x-3">
            <dt>{label}</dt><dd className="text-sub">{state === "off" ? "Off" : state === "last-known" ? "Available" : "Unknown"}</dd>
          </div>;
        })}
      </dl>
      <p className="text-compact text-sub">Timeline history is managed on each source PC.</p>
    </Part>
    <Link className={`${buttonClass("quiet")} self-start`} to={linkTo("/timeline", timelinePlace(place))}>Back to Timeline</Link>
  </>;
}

export function timelinePlace({ project, plan, slice, item, of, show, status }: ReturnType<typeof useParameters>) {
  return { project, plan, slice, item, of, show, status };
}
