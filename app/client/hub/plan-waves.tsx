import { type MouseEvent, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import type { AvailableHub, HubPlan } from "../../shared/hub.ts";
import type { Slice } from "../../shared/project.ts";
import { linkTo, useParameters } from "../frame/index.ts";
import { dependencyGraph, gitHubLink } from "../plans/index.tsx";
import { Notice } from "../ui/index.ts";
import { ReplacementDetails, SliceReplacement } from "./replacement.tsx";
import { dependencyWords, planWaves, waitsElsewhere } from "./waves.ts";

/** Marks the history entry that opened a plan, so that closing it goes back instead of adding an entry. */
const OPENED_HERE = { openedHubPlan: true };

/**
 * The link that opens or closes a plan in place. The address holds the open plan, so Back closes it.
 * Moving from one open plan to another replaces the entry, so that one Back press closes either. An address can
 * name a plan that the timeline does not show, which does not count as open: `anotherIsOpen` says which it is.
 */
export function usePlanToggle(projectId: string, plan: string, isOpen: boolean, anotherIsOpen: boolean) {
  const location = useLocation();
  const { key } = location;
  const state: unknown = location.state;
  const { type, still } = useParameters();
  const navigate = useNavigate();
  const closing = useRef(false);
  useEffect(() => { closing.current = false; }, [key]);
  const shared = { preventScrollReset: true, "aria-expanded": isOpen };
  if (!isOpen) {
    const to = linkTo("/hub", { project: projectId, plan, type, still });
    return { ...shared, to, replace: anotherIsOpen, state: anotherIsOpen ? state : OPENED_HERE };
  }
  const openedHere = typeof state === "object" && state !== null && "openedHubPlan" in state;
  return {
    ...shared,
    to: linkTo("/hub", { project: projectId, type, still }),
    replace: true,
    state: null,
    onClick: (event: MouseEvent) => {
      if (!openedHere || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      // Going back takes a moment, and a second press must not leave the Hub.
      if (closing.current) return;
      closing.current = true;
      void navigate(-1);
    },
  };
}

/** An open plan: its slices in waves from top to bottom, with their pull requests and no dependency lines. */
export function PlanWaves({ hub, plan }: { hub: AvailableHub; plan: HubPlan }) {
  const slices = hub.slices.filter((slice) => slice.plan === plan.name);
  const graph = dependencyGraph(hub, { plan: plan.name, showsMerged: true });
  const waves = planWaves(graph, slices);
  const own = new Set(slices.map(({ ref }) => ref));
  const targets = new Map(hub.slices.map((slice) => [slice.ref, slice]));
  const unreadable = plan.unreadableSlices;

  return (
    <div className="flex flex-col gap-3 px-2.5 pt-1 pb-3">
      {unreadable === 0 ? null : (
        <Notice icon="warning" title="This grid is incomplete">
          {unreadable === 1 ? "1 slice of this plan could not be read." : `${String(unreadable)} slices of this plan could not be read.`}
        </Notice>
      )}
      {graph.cycles.length === 0 ? null : (
        <Notice icon="warning" title="Some slices wait on each other">
          {graph.cycles.map((cycle) => cycle.length === 1 ? `${cycle.join("")} waits on itself` : `${cycle.join(", ")} wait on each other`).join("; ")}.
        </Notice>
      )}
      <ReplacementDetails hub={hub} plan={plan} />
      {waves.length === 0 ? (
        <p className="text-compact text-sub">{unreadable === 0 ? "This plan has no slices." : "No slice of this plan could be read."}</p>
      ) : (
        <>
          <p className="text-xs text-dim">A wave is a slice&apos;s depth in the plan&apos;s dependencies. It does not say what is authorized, running or next.</p>
          {waves.map((wave, index) => {
            const label = waves.length > 1 ? `Wave ${String(index + 1)}` : "Slices";
            return (
              <div key={label} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3">
                <h4 className="label pt-1.5 text-sub">{label}</h4>
                <ul aria-label={label} className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2">
                  {wave.map((slice) => <SliceCell key={slice.ref} section={hub} own={own} slice={slice} targets={targets} />)}
                </ul>
              </div>
            );
          })}
        </>
      )}
      <p className="text-compact">
        <Link className="text-mint underline-offset-2 hover:underline" state={{ defaultOnly: true }} to={linkTo("/plan", { project: hub.id, plan: plan.name })}>
          Read the plan
        </Link>
      </p>
    </div>
  );
}

interface SliceCellProps {
  section: AvailableHub;
  slice: Slice;
  own: ReadonlySet<string>;
  targets: ReadonlyMap<string, Slice>;
}

function SliceCell({ section, slice, own, targets }: SliceCellProps) {
  const hub = section.id;
  const waits = waitsElsewhere(slice, own);
  const linkOf = (one: Slice) => linkTo("/plan", { project: hub, plan: one.plan, slice: one.ref });
  return (
    <li className={`relative flex min-w-0 flex-col gap-1 rounded-lg border px-2 py-1.5 text-xs wrap-anywhere ${cellTone(slice.state)}`} data-slice={slice.ref}>
      {/* The title's link covers the cell. The links below it are above that cover. */}
      <Link className="after:absolute after:inset-0 after:rounded-lg hover:underline" state={{ defaultOnly: true }} title={slice.title} to={linkOf(slice)}>
        <span className="line-clamp-2"><b className="mr-0.5 font-mono font-medium text-sky">{slice.id}</b>{" "}{slice.title}</span>
      </Link>
      <span className="text-2xs text-sub">{slice.state}</span>
      <SliceReplacement hub={section} slice={slice} />
      <span className="flex flex-wrap gap-x-1.5 font-mono text-2xs text-sub">
        {slice.prs.length === 0 ? <span className="font-sans">No pull request named</span> : slice.prs.map(({ number, url }, index) => {
          const address = gitHubLink(url);
          const name = `#${String(number)}`;
          return address === null
            ? <span key={index}>{name}</span>
            : <a key={index} className="relative z-10 text-mint underline underline-offset-2" href={address} rel="noreferrer" target="_blank">{name}</a>;
        })}
      </span>
      {waits.length === 0 ? null : (
        <span className="text-2xs text-amber">
          Also waits for {waits.map(({ text, target }, index) => {
            const found = target === null ? undefined : targets.get(target);
            const words = dependencyWords(text);
            return (
              <span key={index}>
                {index === 0 ? null : ", "}
                {found === undefined ? words : <Link className="relative z-10 underline underline-offset-2" state={{ defaultOnly: true }} to={linkOf(found)}>{words}</Link>}
              </span>
            );
          })}
        </span>
      )}
    </li>
  );
}

function cellTone(state: Slice["state"]): string {
  switch (state) {
    case "merged": return "border-sky/40 bg-sky/10 text-ink";
    case "in progress": return "border-mint/60 bg-mint/10 text-ink";
    case "authorized": return "border-sky/40 text-ink";
    case "proposed": return "border-dashed border-edge-strong text-ink";
    case "not kept":
    case "superseded": return "border-edge text-dim line-through";
  }
}
