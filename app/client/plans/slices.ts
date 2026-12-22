import type { AvailableProject, Slice } from "../../shared/project.ts";

export type PlansOf = Pick<AvailableProject, "plans" | "slices">;

/** A slice's state as a person asks for it: an authorized slice is ready, or waits for something. */
export type SliceStatus = Exclude<Slice["state"], "authorized"> | "ready" | "blocked";

export function sliceStatus({ state, ready }: Slice): SliceStatus {
  if (state !== "authorized") return state;
  return ready ? "ready" : "blocked";
}

/** The states that the list can be narrowed to, in the order of its buttons. Blocked slices are authorized ones too. */
const FILTERS = ["in progress", "authorized", "blocked", "proposed", "merged", "not kept", "superseded"] as const;
export type StatusFilter = (typeof FILTERS)[number];

export function readFilter(text: string | null): StatusFilter | null {
  return FILTERS.find((filter) => filter === text) ?? null;
}

function passes(slice: Slice, filter: StatusFilter | null, knowsReadiness: boolean): boolean {
  return filter === null || (filter === "blocked" ? knowsReadiness && sliceStatus(slice) === "blocked" : slice.state === filter);
}

export interface PlanProgress {
  name: string;
  title: string;
  total: number;
  merged: number;
  inProgress: number;
  blocked: number;
  /** Every slice that is not merged. */
  open: number;
}

export function planProgress({ plans, slices }: PlansOf): PlanProgress[] {
  return plans.map(({ name, title }) => {
    const own = slices.filter(({ plan }) => plan === name);
    const count = (status: SliceStatus) => own.filter((slice) => sliceStatus(slice) === status).length;
    const merged = count("merged");
    return { name, title, total: own.length, merged, inProgress: count("in progress"), blocked: count("blocked"), open: own.length - merged };
  });
}

/** Whether every word of the search is in the slice's reference, title, summary or plan. */
export function searchOf({ plans }: PlansOf, query: string): (slice: Slice) => boolean {
  const words = query.toLowerCase().split(/\s+/).filter((word) => word !== "");
  const titles = new Map(plans.map(({ name, title }) => [name, title]));
  return ({ ref, title, summary, plan }) => {
    const text = [ref, title, summary, titles.get(plan)].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  };
}

export interface ListOptions {
  /** One plan, or every plan. */
  plan: string | null;
  showsMerged: boolean;
  status: StatusFilter | null;
  query: string;
  knowsReadiness?: boolean;
}

/** What the list shows, with the number behind each of its state buttons. */
export function filterSlices(plans: PlansOf, { plan, showsMerged, status: wanted, query, knowsReadiness = true }: ListOptions): {
  slices: Slice[];
  status: StatusFilter | null;
  chips: { key: StatusFilter | null; count: number }[];
  /** The merged slices of the plan, whether they show or not. */
  mergedCount: number;
} {
  const inPlan = slicesOf(plans, plan);
  const found = inPlan.filter((slice) => showsMerged || slice.state !== "merged").filter(searchOf(plans, query));
  const status = !showsMerged && wanted === "merged" ? null : wanted;
  const counts = FILTERS.map((key) => ({ key, count: found.filter((slice) => passes(slice, key, knowsReadiness)).length }));
  return {
    slices: found.filter((slice) => passes(slice, status, knowsReadiness)),
    status,
    chips: [{ key: null, count: found.length }, ...counts.filter(({ key, count }) => count > 0 || key === status)],
    mergedCount: inPlan.filter(({ state }) => state === "merged").length,
  };
}

export function slicesOf({ slices }: PlansOf, plan: string | null): Slice[] {
  return plan === null ? slices : slices.filter((slice) => slice.plan === plan);
}

/** The board's lanes. Merged slices are apart, because there are many of them and nothing happens to them any more. */
export function boardLanes(plans: PlansOf, { plan, query, status = null, knowsReadiness = true }: Pick<ListOptions, "plan" | "query" | "knowsReadiness"> & { status?: StatusFilter | null }): {
  lanes: { title: string; slices: Slice[] }[];
  merged: Slice[];
  /** The merged slices before the search. */
  mergedCount: number;
} {
  const inPlan = slicesOf(plans, plan);
  const found = inPlan.filter(searchOf(plans, query)).filter(slice => passes(slice, status, knowsReadiness));
  const lane = (state: Slice["state"]) => found.filter((slice) => slice.state === state);
  const [notKept, superseded] = [lane("not kept"), lane("superseded")];
  const ended = notKept.length === 0 ? "Superseded" : superseded.length === 0 ? "Not kept" : "Not kept or superseded";
  return {
    lanes: [
      { title: "In progress", slices: lane("in progress") },
      { title: "Authorized", slices: lane("authorized") },
      { title: "Proposed", slices: lane("proposed") },
      ...(notKept.length + superseded.length === 0 ? [] : [{ title: ended, slices: [...notKept, ...superseded] }]),
    ].filter(({ slices }) => status === null || slices.length > 0),
    merged: lane("merged"),
    mergedCount: inPlan.filter(({ state }) => state === "merged").length,
  };
}

/** The slice that is explained before the person chooses one. */
export function defaultSlice(slices: readonly Slice[]): Slice | null {
  const first = (status: SliceStatus) => slices.find((slice) => sliceStatus(slice) === status);
  return first("in progress") ?? first("blocked") ?? first("ready") ?? slices[0] ?? null;
}
