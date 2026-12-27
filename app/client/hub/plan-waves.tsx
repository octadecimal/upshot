import { useHookstate } from "@hookstate/core";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useHubLink } from "./links.ts";

import { type AvailableHub, buildableSlice, type HubPlan } from "../../shared/hub.ts";
import { buildSentence, titleOf } from "../../shared/hub-threads.ts";
import type { Slice } from "../../shared/project.ts";
import { areaName, replacingState, useParameters } from "../frame/index.ts";
import { dependencyGraph, gitHubLink } from "../plans/index.tsx";
import { Notice } from "../ui/index.ts";
import { ReplacementDetails, SliceReplacement } from "./replacement.tsx";
import { QUIET_LINK } from "./start-parts.tsx";
import type { StartsHandle } from "./starts-model.ts";
import { dependencyWords, planWaves, waitsElsewhere } from "./waves.ts";

/** Marks the history entry that opened a plan, so that closing it goes back instead of adding an entry. */
export const OPENED_HERE = { openedHubPlan: true };
export const openedHere = (state: unknown) => typeof state === "object" && state !== null && "openedHubPlan" in state;

/**
 * The link that opens or closes a plan in place. The address holds the open plan, so Back closes it.
 * Moving from one open plan to another replaces the entry, so that one Back press closes either. An address can
 * name a plan that the timeline does not show, which does not count as open: `anotherIsOpen` says which it is.
 */
export function usePlanToggle(projectId: string, plan: string, isOpen: boolean, anotherIsOpen: boolean) {
  const projectLink = useHubLink();
  const location = useLocation();
  const { key } = location;
  const state: unknown = location.state;
  const { type, still, only } = useParameters();
  const navigate = useNavigate();
  const closing = useRef(false);
  useEffect(() => { closing.current = false; }, [key]);
  const shared = { preventScrollReset: true, "aria-expanded": isOpen };
  if (!isOpen) {
    const to = projectLink("/hub", { project: projectId, plan, type, still, only });
    return { ...shared, to, replace: anotherIsOpen, state: anotherIsOpen ? replacingState(location, state) : OPENED_HERE };
  }
  return {
    ...shared,
    to: projectLink("/hub", { project: projectId, type, still, only }),
    replace: true,
    state: replacingState(location, null),
    onClick: (event: MouseEvent) => {
      if (!openedHere(state) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      // Going back takes a moment, and a second press must not leave the Hub.
      if (closing.current) return;
      closing.current = true;
      void navigate(-1);
    },
  };
}

/** An open plan: its slices in waves from top to bottom, with their pull requests and no dependency lines. */
export function PlanWaves({ hub, plan, starts }: { hub: AvailableHub; plan: HubPlan; /** Set while the Hub has its box, which "Build this slice" writes into. */ starts?: StartsHandle | undefined }) {
  const projectLink = useHubLink();
  const slices = hub.slices.filter((slice) => slice.plan === plan.name);
  const graph = dependencyGraph(hub, { plan: plan.name, showsMerged: true });
  const waves = planWaves(graph, slices);
  const own = new Set(slices.map(({ ref }) => ref));
  const targets = new Map(hub.slices.map((slice) => [slice.ref, slice]));
  const projects = hub.projects?.length ? new Map(hub.plans.map(({ name, project }) => [name, project ?? ""])) : null;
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
                  {wave.map((slice) => <SliceCell key={slice.ref} section={hub} own={own} slice={slice} starts={starts} targets={targets} projects={projects} />)}
                </ul>
              </div>
            );
          })}
        </>
      )}
      <p className="text-compact">
        <Link className="text-mint underline-offset-2 hover:underline" state={{ defaultOnly: true }} to={projectLink("/plan", { project: hub.id, plan: plan.name })}>
          Read the plan
        </Link>
      </p>
    </div>
  );
}

interface SliceCellProps {
  projects: ReadonlyMap<string, string> | null;
  section: AvailableHub;
  slice: Slice;
  own: ReadonlySet<string>;
  targets: ReadonlyMap<string, Slice>;
  starts: StartsHandle | undefined;
}

/**
 * Writes the request to build a slice into the Hub's box and moves the focus there. It sends nothing: the person's Enter in the
 * box does. It asks first when the box holds something else.
 */
function BuildThis({ slice, starts }: { slice: string; starts: StartsHandle }) {
  const { text, phase } = useHookstate(starts.box.state).get({ noproxy: true });
  // The text that the question is about. After any change to the box the question is gone, also when the box holds that text again.
  const [asked, setAsked] = useState<string | null>(null);
  if (asked !== null && asked !== text) setAsked(null);
  const sentence = buildSentence(slice);
  const isAsking = asked === text && titleOf(text) !== "" && text !== sentence;
  const replace = useRef<HTMLButtonElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Where the focus goes once the question has come or gone. The element that had it is no longer there by then. */
  const next = useRef<"question" | "button" | null>(null);
  useEffect(() => {
    (next.current === "question" ? replace : next.current === "button" ? button : null)?.current?.focus();
    next.current = null;
  }, [isAsking]);
  const fill = () => {
    setAsked(null);
    if (!starts.box.fill(slice)) return;
    starts.field.current?.focus();
    starts.field.current?.scrollIntoView({ block: "center" });
  };
  if (isAsking) {
    return (
      <span className="relative z-10 flex flex-col items-start gap-1 text-2xs text-ink" role="group" aria-label={`Replace the text in the box with the request to build ${slice}?`}>
        The box already holds text. Replace it?
        <span className="flex gap-2.5">
          <button ref={replace} className={QUIET_LINK} type="button" onClick={fill}>Replace it</button>
          <button
            className={QUIET_LINK} type="button"
            onClick={() => {
              next.current = "button";
              setAsked(null);
            }}
          >
            Keep it
          </button>
        </span>
      </span>
    );
  }
  return (
    <button
      ref={button} aria-disabled={phase !== "ready"} className={`relative z-10 self-start text-2xs text-mint aria-disabled:opacity-40 ${QUIET_LINK}`} type="button"
      onClick={() => {
        if (phase !== "ready") return;
        if (titleOf(text) === "" || text === sentence) fill();
        else {
          next.current = "question";
          setAsked(text);
        }
      }}
    >
      Build this slice
    </button>
  );
}

function SliceCell({ section, slice, own, targets, starts, projects }: SliceCellProps) {
  const projectLink = useHubLink();
  const hub = section.id;
  const waits = waitsElsewhere(slice, own);
  const linkOf = (one: Slice) => projectLink("/plan", { project: hub, plan: one.plan, slice: one.ref });
  return (
    <li className={`relative flex min-w-0 flex-col gap-1 rounded-lg border px-2 py-1.5 text-xs wrap-anywhere ${cellTone(slice.state)}`} data-slice={slice.ref}>
      {/* The title's link covers the cell. The links below it are above that cover. */}
      <Link className="after:absolute after:inset-0 after:rounded-lg hover:underline" data-hub-stop state={{ defaultOnly: true }} title={slice.title} to={linkOf(slice)}>
        <span className="line-clamp-2"><b className="mr-0.5 font-mono font-medium text-sky">{slice.id}</b>{" "}{slice.title}</span>
      </Link>
      <span className="text-2xs text-sub">{slice.state}</span>
      <SliceReplacement hub={section} slice={slice} />
      {starts === undefined || buildableSlice(section, slice.ref) === null ? null : <BuildThis slice={slice.ref} starts={starts} />}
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
            const other = found === undefined ? undefined : projects?.get(found.plan);
            const words = dependencyWords(text);
            return (
              <span key={index}>
                {index === 0 ? null : ", "}
                {found === undefined ? words : <Link className="relative z-10 underline underline-offset-2" state={{ defaultOnly: true }} to={linkOf(found)}>{words}</Link>}
                {other === undefined || other === projects?.get(slice.plan) ? null : ` in ${areaName(other)}`}
              </span>
            );
          })}
        </span>
      )}
    </li>
  );
}

export function cellTone(state: Slice["state"]): string {
  switch (state) {
    case "merged": return "border-sky/40 bg-sky/10 text-ink";
    case "in progress": return "border-mint/60 bg-mint/10 text-ink";
    case "authorized": return "border-sky/40 text-ink";
    case "proposed": return "border-dashed border-edge-strong text-ink";
    case "not kept":
    case "superseded": return "border-edge text-dim line-through";
  }
}
