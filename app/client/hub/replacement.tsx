import { Link } from "react-router";

import type { HubPlan, HubReplacement, HubReplacementTarget } from "../../shared/hub.ts";
import type { Slice } from "../../shared/project.ts";
import { useProjectLink } from "../frame/index.ts";
import { describeReplacement, type HubMove, type HubOutcome, type ReplacementSlice } from "./replacement-model.ts";

/** The facts of a Hub that these read, from the PC's section or a phone's. */
interface ReplacementHub {
  id: string;
  plans: readonly Pick<HubPlan, "name" | "title">[];
  slices: readonly ReplacementSlice[];
  replacements?: readonly HubReplacement[] | undefined;
}

interface PlanProps {
  hub: ReplacementHub;
  plan: Pick<HubPlan, "name" | "state" | "unreadableSlices" | "replacedBy" | "retired">;
}

const outcomeOf = ({ hub, plan }: PlanProps) => describeReplacement(plan, hub.slices, hub.replacements ?? []);
const titleOf = (hub: ReplacementHub, name: string) => hub.plans.find((one) => one.name === name)?.title ?? name;

const CHIP = "inline-flex shrink-0 items-center rounded-full border border-edge px-2 py-px text-2xs leading-4 text-sub";
const LINKED = "underline-offset-2 hover:underline";

export function ReplacedMark() {
  return <span className={CHIP}>Replaced</span>;
}

/** A plan row's marks for being replaced or never built, with the plans that its slices name. */
export function ReplacementMarks({ hub, plan }: PlanProps) {
  const outcome = outcomeOf({ hub, plan });
  const { replaced, nothingBuilt, part, successors, unclear, header, headerUnclear, retired, unnamed } = outcome;
  if (!replaced && !nothingBuilt && part === null && unclear.length === 0 && retired === null && headerUnclear === null) return null;
  const derived = successors.map((one) => one.plan);
  return (
    <div className="flex basis-full flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-sub" data-replacement={plan.name}>
      {replaced ? <ReplacedMark /> : null}
      {retired === null ? null : <span className={CHIP}>Retired</span>}
      {nothingBuilt ? <span className={CHIP}>Nothing built</span> : null}
      {part === null ? null : <span className={CHIP}>{part}</span>}
      {unclear.length === 0 && headerUnclear === null ? null : <span className={CHIP}>Replacement unclear</span>}
      {retired === null ? null : <span className="wrap-anywhere">{retired}</span>}
      {header.length > 0 ? (
        <span>by <TargetLinks hub={hub} targets={header} /></span>
      ) : derived.length > 0 ? (
        <span>{replaced ? "by " : "moved to "}<PlanLinks hub={hub} plans={derived} /></span>
      ) : replaced ? <PlanTextLink hub={hub.id} plan={plan.name} words="See its text" /> : null}
      {unnamed.length === 0 ? null : <span>slices also name <PlanLinks hub={hub} plans={unnamed} /></span>}
    </div>
  );
}

function PlanLinks({ hub, plans }: { hub: ReplacementHub; plans: readonly string[] }) {
  return plans.map((name, index) => (
    <span key={name}>
      {index === 0 ? null : ", "}
      <PlanTextLink hub={hub.id} plan={name} words={titleOf(hub, name)} />
    </span>
  ));
}

/** What a statement names: a plan by its title, or a slice by its reference. */
function TargetLinks({ hub, targets }: { hub: ReplacementHub; targets: readonly HubReplacementTarget[] }) {
  const projectLink = useProjectLink();
  return targets.map((target, index) => (
    <span key={index}>
      {index === 0 ? null : ", "}
      <Link className={`text-ink ${LINKED}`} state={{ defaultOnly: true }} to={projectLink("/plan", { project: hub.id, plan: target.plan, slice: target.slice })}>
        {target.slice ?? titleOf(hub, target.plan)}
      </Link>
    </span>
  ));
}

/** The open plan's account of where its work went, or that no replacement is recorded. */
export function ReplacementDetails({ hub, plan, showsRetired = true }: PlanProps & { /** False where the plan's row says it already. */ showsRetired?: boolean }) {
  const outcome = outcomeOf({ hub, plan });
  return (
    <section aria-label="Replacement" className="flex flex-col gap-1.5 text-compact text-sub">
      <p>{summary(outcome)}</p>
      {outcome.retired === null || !showsRetired ? null : <p className="wrap-anywhere">Retired: {outcome.retired}</p>}
      {outcome.header.length === 0 ? null : <p>This plan names <TargetLinks hub={hub} targets={outcome.header} /></p>}
      {outcome.headerUnclear === null ? null : (
        <p className="wrap-anywhere">Replacement unclear, written as <q className="font-mono text-xs">{outcome.headerUnclear}</q></p>
      )}
      {outcome.unnamed.length === 0 ? null : <p>Its slices also name <PlanLinks hub={hub} plans={outcome.unnamed} /></p>}
      {outcome.successors.map((successor) => (
        <div key={successor.plan} className="flex flex-col gap-1 border-l border-edge pl-3">
          <PlanTextLink hub={hub.id} plan={successor.plan} words={titleOf(hub, successor.plan)} />
          <Moves hub={hub} moves={successor.moves} plan={successor.plan} />
        </div>
      ))}
      {outcome.within.length === 0 ? null : (
        <div className="flex flex-col gap-1 border-l border-edge pl-3">
          <span>Within this plan</span>
          <Moves hub={hub} moves={outcome.within} plan={plan.name} />
        </div>
      )}
      {outcome.unclear.map(({ slice, text }) => (
        <p key={slice.ref} className="wrap-anywhere">
          Replacement unclear for slice <span className="font-mono">{slice.id}</span>, written as <q className="font-mono text-xs">{text}</q>
        </p>
      ))}
      {outcome.replaced && outcome.successors.length === 0 && outcome.header.length === 0 ? (
        <p><PlanTextLink hub={hub.id} plan={plan.name} words="Its own text may say what replaced it" /></p>
      ) : null}
    </section>
  );
}

function summary(outcome: HubOutcome): string {
  const marks = [
    outcome.replaced ? "Replaced" : null,
    outcome.retired === null ? null : "Retired",
    outcome.nothingBuilt ? "Nothing built" : null,
    outcome.part,
    outcome.noneRecorded ? "No replacement recorded" : null,
    outcome.noSlices ? "No slices" : null,
    outcome.unreadable > 0 ? "Some slices could not be read" : null,
  ].filter((mark) => mark !== null);
  return marks.length === 0 ? "Replacement" : marks.join(" · ");
}

/** Each named slice once, with the slices of this plan that name it. A whole plan has no slice to show. */
function Moves({ hub, plan, moves }: { hub: ReplacementHub; plan: string; moves: readonly HubMove[] }) {
  const projectLink = useProjectLink();
  const byTarget = new Map<string | null, string[]>();
  for (const { from, to } of moves) byTarget.set(to, [...byTarget.get(to) ?? [], from.id]);
  return (
    <ul className="flex flex-col gap-0.5 text-xs">
      {[...byTarget].map(([ref, ids]) => {
        const target = ref === null ? null : hub.slices.find((slice) => slice.ref === ref);
        return (
          <li key={ref ?? ""}>
            {ids.length === 1 ? "Slice " : "Slices "}<span className="font-mono">{ids.join(", ")}</span>
            {" → "}
            {target ? (
              <Link className={`text-ink ${LINKED}`} state={{ defaultOnly: true }} to={projectLink("/plan", { project: hub.id, plan, slice: target.ref })}>
                <span className="font-mono">{target.id}</span> {target.title}
              </Link>
            ) : "the whole plan"}
          </li>
        );
      })}
    </ul>
  );
}

function PlanTextLink({ hub, plan, words }: { hub: string; plan: string; words: string }) {
  const projectLink = useProjectLink();
  return (
    <Link className={`text-ink ${LINKED}`} state={{ defaultOnly: true }} to={projectLink("/plan", { project: hub, plan })}>{words}</Link>
  );
}

/** A superseded slice's cell: what it was replaced by, or that this is unclear. */
export function SliceReplacement({ hub, slice }: { hub: ReplacementHub; slice: Slice }) {
  if (slice.state !== "superseded") return null;
  const replacement = hub.replacements?.find((one) => one.slice === slice.ref);
  if (replacement === undefined) return null;
  return (
    <span>
      {/* An inline block inside keeps the cell's line through off these words. */}
      <span className="relative z-10 inline-block text-2xs text-sub wrap-anywhere">
        {replacement.targets.length === 0 ? (
          <>Replacement unclear: {replacement.text}</>
        ) : (
          <>
            Replaced by{" "}
            <TargetLinks hub={hub} targets={replacement.targets} />
          </>
        )}
      </span>
    </span>
  );
}
