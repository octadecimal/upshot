import { useEffect, useRef } from "react";
import { Link } from "react-router";

import type { PhoneHubSection } from "../../shared/hub.ts";
import { useProjectLink } from "../frame/index.ts";
import { dependencyGraph } from "../plans/index.tsx";
import { buttonClass, Icon, Notice } from "../ui/index.ts";
import { lineageOf } from "./area-model.ts";
import { hubAffectsWords, hubOpenWords, type HubSliceCounts, stateTone } from "./model.ts";
import { PhoneSliceCell } from "./phone-slice.tsx";
import { usePlanToggle } from "./plan-waves.tsx";
import { describeReplacement } from "./replacement-model.ts";
import { ReplacementDetails } from "./replacement.tsx";
import { planWaves } from "./waves.ts";

type AvailablePhoneHub = Extract<PhoneHubSection, { status: "available" }>;
type PhoneHubPlan = AvailablePhoneHub["plans"][number];

interface PhonePlanRowProps {
  hub: AvailablePhoneHub;
  plan: PhoneHubPlan;
  counts: HubSliceCounts;
  /** What relies on this plan, in words. */
  reach: string | null;
  selected: boolean;
  anotherIsOpen: boolean;
}

/** One plan in a phone's timeline. It opens in place, and the address holds which one is open. */
export function PhonePlanRow({ hub, plan, counts, reach, selected, anotherIsOpen }: PhonePlanRowProps) {
  const toggle = usePlanToggle(hub.id, plan.name, selected, anotherIsOpen);
  const row = useRef<HTMLLIElement>(null);
  /** Whether it was open when last drawn, or null before the first time. */
  const wasSelected = useRef<boolean | null>(null);
  useEffect(() => {
    // A plan that a press opens starts below the title. One that is open on arrival, or that Back closed, only has to be in
    // view, so that a place which the browser restored stays.
    if (selected) row.current?.scrollIntoView({ block: wasSelected.current === false ? "start" : "nearest" });
    else if (wasSelected.current === true) row.current?.scrollIntoView({ block: "nearest" });
    wasSelected.current = selected;
  }, [selected]);
  const openWords = hubOpenWords(counts);
  return (
    <li ref={row} className={`relative scroll-mt-16 rounded-xl transition-colors ${selected ? "bg-sky/10 ring-1 ring-sky/40" : ""}`} data-plan={plan.name}>
      <span aria-hidden="true" className="pointer-events-none absolute top-0 -left-[2.15625rem] grid h-10 w-5 place-items-center">
        <i className={`block size-2.25 rounded-[2.5px] ring-[3px] ring-bg ${counts.isReplaced ? "border-[1.5px] border-dim bg-bg" : "bg-sky"}`} />
      </span>
      <Link {...toggle} aria-current={selected ? "true" : undefined} className="flex min-h-11 items-start gap-2 rounded-xl px-2.5 py-2">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={`text-base/snug ${counts.isReplaced ? "text-sub" : "font-medium text-ink"}`}>{plan.title}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-sub">
            <span className="text-sky">Plan</span>
            <span className={`inline-flex min-w-0 items-center rounded-full border px-2 py-px text-xs leading-5 ${stateTone(plan.state)}`}>{plan.state ?? "state unknown"}</span>
            {counts.total > 0 || counts.unreadable > 0 ? (
              <span>
                {String(counts.merged)} merged
                {openWords === null ? null : <> · <span className={counts.isContradictory ? "text-amber" : undefined}>{openWords}</span></>}
              </span>
            ) : <span>No slices</span>}
          </span>
          <Outcome hub={hub} plan={plan} />
        </span>
        <Icon className={`mt-px size-5 flex-none text-dim transition-transform ${selected ? "rotate-180" : ""}`} name="down" />
      </Link>
      {selected ? <OpenPlan hub={hub} plan={plan} reach={reach} /> : null}
    </li>
  );
}

/** What a closed row says about a plan that was replaced or retired. */
function Outcome({ hub, plan }: { hub: AvailablePhoneHub; plan: PhoneHubPlan }) {
  const { replaced, retired, header, successors } = describeReplacement(plan, hub.slices, hub.replacements);
  if (retired !== null) return <span className="text-compact text-sub">Retired: {retired}</span>;
  if (!replaced) return null;
  const named = header.length > 0
    ? header.map((target) => target.slice ?? titleOf(hub, target.plan))
    : successors.map((one) => titleOf(hub, one.plan));
  return <span className="text-compact text-sub">{named.length === 0 ? "Replaced" : `Replaced by ${named.join(", ")}`}</span>;
}

function titleOf(hub: AvailablePhoneHub, name: string): string {
  return hub.plans.find((one) => one.name === name)?.title ?? name;
}

/** An open plan: its waves, what it follows, what replaced it and what relies on it. */
function OpenPlan({ hub, plan, reach }: { hub: AvailablePhoneHub; plan: PhoneHubPlan; reach: string | null }) {
  const projectLink = useProjectLink();
  const slices = hub.slices.filter((slice) => slice.plan === plan.name);
  const graph = dependencyGraph(hub, { plan: plan.name, showsMerged: true });
  const waves = planWaves(graph, slices);
  const unreadable = plan.unreadableSlices;
  const { follows, followedBy } = lineageOf(plan, hub.plans);
  return (
    <div className="flex flex-col gap-4 px-2.5 pt-1 pb-3">
      {unreadable === 0 ? null : (
        <Notice icon="warning" title="These waves are incomplete">
          {unreadable === 1 ? "1 slice of this plan could not be read." : `${String(unreadable)} slices of this plan could not be read.`}
        </Notice>
      )}
      {graph.cycles.length === 0 ? null : (
        <Notice icon="warning" title="Some slices wait on each other">
          {graph.cycles.map((cycle) => cycle.length === 1 ? `${cycle.join("")} waits on itself` : `${cycle.join(", ")} wait on each other`).join("; ")}.
        </Notice>
      )}
      {waves.length === 0 ? (
        <p className="text-sm text-sub">{unreadable === 0 ? "This plan has no slices." : "No slice of this plan could be read."}</p>
      ) : (
        <>
          {waves.map((wave, index) => {
            const label = `Wave ${String(index + 1)}`;
            return (
              <div key={label} className="flex flex-col gap-2">
                <h3 className="label text-sub">{label}</h3>
                <ul aria-label={label} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))] gap-2">
                  {wave.map((slice) => <PhoneSliceCell key={slice.ref} slice={slice} />)}
                </ul>
              </div>
            );
          })}
          <p className="text-compact text-sub">A wave is a slice&apos;s depth in the plan&apos;s dependencies. It does not say what is authorized, running or next.</p>
        </>
      )}
      <div className="flex flex-col gap-1.5 border-t border-edge pt-3 text-compact text-sub">
        {follows === null ? null : (
          <p>Follows {follows.title ?? <><span className="font-mono text-xs">{follows.name}</span>, which this commit does not have</>}</p>
        )}
        {followedBy.length === 0 ? null : <p>Followed by {followedBy.map(({ title }) => title).join(", ")}</p>}
        {/* Its links look and measure like those in a slice's sheet. The row says already why a plan was retired. */}
        <div className="[&_a]:inline-block [&_a]:min-h-6 [&_a]:text-mint [&_a]:underline [&_a]:underline-offset-2">
          <ReplacementDetails hub={hub} plan={plan} showsRetired={false} />
        </div>
        {reach === null ? null : <p>{reach}</p>}
        <p>{hubAffectsWords(plan.affects)}</p>
      </div>
      <Link className={buttonClass()} state={{ defaultOnly: true }} to={projectLink("/plan", { project: hub.id, plan: plan.name })}>Read the plan</Link>
    </div>
  );
}
