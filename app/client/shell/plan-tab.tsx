import { Link, Navigate, useLocation } from "react-router";

import { findVersion } from "../../shared/plan.ts";
import { excerptTitle, useConnection, useProjects, useReceiverPlans } from "../data/index.ts";
import { linkTo, type Params, Screen, useParameters } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { PlanScreen } from "../plan-reader/index.tsx";
import { buttonClass, EmptyState, Loading } from "../ui/index.ts";

interface PlanChoice {
  name: string;
  title: string;
  place: Params;
}

export const PLAN_TAB = { resolvePlan: true };

/** Only match a slice against the permitted plans of the project that owns it. */
export function usePlanChoices(): PlanChoice[] | null {
  const { project, area, of, plan, worktree, slice, show, status } = useParameters();
  const connection = useConnection();
  const projects = useProjects();
  const summaries = useReceiverPlans(PAGE.isReceiver && slice !== null && (project === null || plan === null));
  if (slice === null || (project !== null && plan !== null)) return [];
  const owner = project ?? of;
  const owns = (id: string) => owner === null || id === owner;
  if (PAGE.isReceiver) {
    return summaries.flatMap(({ project: section, plans, detail, status: availability }) => {
      if (!owns(section.id) || section.state !== "available" || availability !== "available") return [];
      return plans.flatMap(({ key, slices }) =>
        (plan === null || plan === key) && slices.some(({ id }) => slice === key + "/" + id)
          ? [{ name: section.name, title: excerptTitle(detail?.find(row => row.key === key)?.title.text, key),
            place: { project: section.id, plan: key, slice, show, status } }] : []);
    });
  }
  // A saved list can omit a second owner. Keep the bookmark and tab unscoped until the live list arrives.
  if (owner === null && (connection === "connecting" || connection === "reconnecting")) return null;
  const choices = projects.flatMap(section => {
    if (!owns(section.id) || section.state !== "available") return [];
    const matched = section.slices.find(row => row.ref === slice && (plan === null || row.plan === plan));
    if (matched === undefined) return [];
    const version = findVersion(section.planVersions, matched.plan, worktree)
      ?? findVersion(section.planVersions, matched.plan, null);
    if (version === undefined) return [];
    return [{ name: section.name, title: version.title, place: {
      project: section.id, plan: version.plan, worktree: version.source.kind === "worktree" ? version.source.id : null,
      slice, show, status, area,
    } }];
  });
  return owner === null && connection === "unreachable" && choices.length === 1 ? [] : choices;
}

/** An unscoped reference can exist in more than one project. Let the person decide. */
export function PlanTabScreen() {
  const { slice } = useParameters();
  const location = useLocation();
  const state: unknown = location.state;
  const fromTab = typeof state === "object" && state !== null && "resolvePlan" in state && state.resolvePlan === true;
  const choices = usePlanChoices();
  if (choices === null) return <Screen title="Plan"><Loading>Checking which project owns this slice</Loading></Screen>;
  const [only] = choices;
  // Receiver rows can change the inspector in the all-project Plan view itself.
  if (only && choices.length === 1 && (!PAGE.isReceiver || fromTab || location.key === "default")) {
    return <Navigate replace to={linkTo("/plan", only.place)} />;
  }
  if (choices.length < 2) return <PlanScreen />;
  return <Screen title="Plan">
    <EmptyState icon="document" title="Choose the project for this slice" action={
      <div className="flex flex-wrap justify-center gap-2">
        {choices.map(({ name, title, place }) => <Link key={place.project} className={buttonClass()} replace to={linkTo("/plan", place)}>
          {name} · {title}
        </Link>)}
      </div>
    }>{slice} appears in more than one project.</EmptyState>
  </Screen>;
}
