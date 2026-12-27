import { Link } from "react-router";

import type { AvailableHub, HubPlan } from "../../shared/hub.ts";
import { useProjectLink } from "../frame/index.ts";
import { type HubArea, type HubColor, lineageOf } from "./area-model.ts";

const CHOICES = [["type", "Type"], ["area", "Area"]] as const;

/** Switches the timeline's color from type to area. */
export function ColorByChoice({ color, onChoose }: { color: HubColor; onChoose: (color: HubColor) => void }) {
  return (
    <div aria-label="Color by" className="ml-auto flex items-center gap-2 text-xs text-sub" role="group">
      <span aria-hidden="true">Color by</span>
      <span className="inline-flex rounded-lg border border-edge p-0.5">
        {CHOICES.map(([value, words]) => (
          <button
            key={value}
            aria-pressed={color === value}
            className="min-h-6 cursor-pointer rounded-md px-2.5 hover:text-ink aria-pressed:bg-elev aria-pressed:text-ink"
            type="button"
            onClick={() => { onChoose(value); }}
          >
            {words}
          </button>
        ))}
      </span>
    </div>
  );
}

/** An area's name beside its color, so that color is never the only cue. */
export function AreaName({ area }: { area: HubArea }) {
  return (
    <span className="inline-flex items-center gap-1.5" data-area={area.name}>
      <i aria-hidden="true" className={`block size-2 rounded-full bg-current ${area.color ?? "text-dim"}`} />
      {area.name}
    </span>
  );
}

/** An open plan's ancestry: the plan it follows and the plans that follow it. Neither means replaced. */
export function PlanAncestry({ hub, plan }: { hub: AvailableHub; plan: HubPlan }) {
  const projectLink = useProjectLink();
  const { follows, followedBy } = lineageOf(plan, hub.plans);
  if (follows === null && followedBy.length === 0) return null;
  const linkOf = (name: string, title: string) => (
    <Link className="text-ink underline-offset-2 hover:underline" state={{ defaultOnly: true }} to={projectLink("/plan", { project: hub.id, plan: name })}>{title}</Link>
  );
  return (
    <section aria-label="Ancestry" className="flex flex-col gap-1 px-2.5 pt-1 pb-2 text-compact text-sub">
      {follows === null ? null : (
        <p className="wrap-anywhere">
          Follows {follows.title === null ? <><span className="font-mono text-xs">{follows.name}</span>, which this commit does not have</> : linkOf(follows.name, follows.title)}
        </p>
      )}
      {followedBy.length === 0 ? null : (
        <p className="wrap-anywhere">
          Followed by {followedBy.map(({ name, title }, index) => <span key={name}>{index === 0 ? null : ", "}{linkOf(name, title)}</span>)}
        </p>
      )}
    </section>
  );
}
