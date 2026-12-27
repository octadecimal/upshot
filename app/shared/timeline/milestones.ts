import type { AvailableProject } from "../project.ts";
import type { Span } from "./work.ts";

export type Milestone = AvailableProject["milestones"][number];
export interface Pin extends Milestone {
  id: string;
  time: number;
}
/** One mark on the axis, for one milestone or several that stand too close together. */
export interface Mark {
  time: number;
  items: Pin[];
  /** The most important one, or the latest of equals. */
  primary: Pin;
}

/** From the least to the most important, which is also the order in which they happen. */
const KINDS: readonly Milestone["kind"][] = ["pr-opened", "ci-green", "pr-merged", "plan-finished"];
const TOO_CLOSE = 0.025;

export function milestoneId({ kind, at, plan, sliceRef, prNumber }: Milestone): string {
  return [kind, Date.parse(at), sliceRef ?? plan ?? "", prNumber ?? ""].join(" ");
}

/** The milestones inside the window in the order in which they happened, of one plan or of all. */
export function milestonesIn(milestones: readonly Milestone[], window: Span, plan: string | null): Pin[] {
  return milestones
    .filter((milestone) => plan === null || milestone.plan === plan)
    .map((milestone) => ({ ...milestone, id: milestoneId(milestone), time: Date.parse(milestone.at) }))
    .filter(({ time }) => time >= window.from && time <= window.to)
    .sort((a, b) => a.time - b.time || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.id.localeCompare(b.id));
}

/** Puts pins together that stand less than a fortieth of the window apart. */
export function cluster(pins: readonly Pin[], { from, to }: Span): Mark[] {
  const groups: Pin[][] = [];
  for (const pin of pins) {
    const group = groups.at(-1);
    const last = group?.at(-1);
    if (group !== undefined && last !== undefined && pin.time - last.time <= (to - from) * TOO_CLOSE) group.push(pin);
    else groups.push([pin]);
  }
  return groups.flatMap((items) => {
    const [first] = items;
    if (first === undefined) return [];
    const primary = items.reduce((best, pin) => KINDS.indexOf(pin.kind) >= KINDS.indexOf(best.kind) ? pin : best, first);
    return [{ items, primary, time: items.reduce((sum, { time }) => sum + time, 0) / items.length }];
  });
}
