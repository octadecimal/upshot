import type { HubPlan, HubReplacement, HubReplacementTarget } from "../../shared/hub.ts";
import type { Slice } from "../../shared/project.ts";

/** What the account of a replacement reads from a slice, which the PC and a phone both have. */
export type ReplacementSlice = Pick<Slice, "id" | "ref" | "plan" | "title" | "state">;

export interface HubMove {
  from: ReplacementSlice;
  /** The slice named, or null when the whole plan is named. */
  to: string | null;
}

export interface HubSuccessor {
  plan: string;
  moves: HubMove[];
}

export interface HubOutcome {
  replaced: boolean;
  nothingBuilt: boolean;
  /** "2 of 7 slices replaced" when only some are, counting only replacements that resolve. */
  part: string | null;
  replacedSlices: number;
  /** Other plans that the slices name. */
  successors: HubSuccessor[];
  /** Replacements by another slice of this plan. */
  within: HubMove[];
  unclear: { slice: ReplacementSlice; text: string }[];
  noSlices: boolean;
  /** What the plan's `Replaced by` line names. It wins over what the slices say. */
  header: HubReplacementTarget[];
  /** The line as written, when it names nothing that resolves. */
  headerUnclear: string | null;
  retired: string | null;
  /** Plans that the slices name and the header's line does not. */
  unnamed: string[];
  unreadable: number;
  noneRecorded: boolean;
}

const CLOSED = new Set<Slice["state"]>(["not kept", "superseded"]);

/**
 * What a plan's own statements say about it being replaced or never built. Silence is not evidence
 * either way: with none of the marks, only "No replacement recorded" is said.
 */
export function describeReplacement(
  plan: Pick<HubPlan, "name" | "state" | "unreadableSlices" | "replacedBy" | "retired">,
  slices: readonly ReplacementSlice[],
  replacements: readonly HubReplacement[],
): HubOutcome {
  const own = slices.filter((slice) => slice.plan === plan.name);
  const byRef = new Map(replacements.map((one) => [one.slice, one]));
  const successors = new Map<string, HubMove[]>();
  const within: HubMove[] = [];
  const unclear: HubOutcome["unclear"] = [];
  let replacedSlices = 0;
  for (const slice of own) {
    const replacement = slice.state === "superseded" ? byRef.get(slice.ref) : undefined;
    if (replacement === undefined) continue;
    if (replacement.targets.length === 0) {
      unclear.push({ slice, text: replacement.text });
      continue;
    }
    replacedSlices += 1;
    for (const target of replacement.targets) {
      const move = { from: slice, to: target.slice };
      if (target.plan === plan.name) within.push(move);
      else successors.set(target.plan, [...successors.get(target.plan) ?? [], move]);
    }
  }
  const all = own.length + plan.unreadableSlices;
  const replaced = plan.state === "superseded";
  const nothingBuilt = own.length > 0 && plan.unreadableSlices === 0 && own.every((slice) => CLOSED.has(slice.state));
  const part = replacedSlices > 0 && replacedSlices < all ? `${String(replacedSlices)} of ${String(all)} slices replaced` : null;
  const header = plan.replacedBy?.targets ?? [];
  const headerUnclear = plan.replacedBy && header.length === 0 ? plan.replacedBy.text : null;
  const retired = plan.retired ?? null;
  const named = new Set(header.map((target) => target.plan));
  return {
    header,
    headerUnclear,
    retired,
    unnamed: header.length === 0 ? [] : [...successors.keys()].filter((name) => !named.has(name)),
    replaced,
    nothingBuilt,
    part,
    replacedSlices,
    successors: [...successors].map(([name, moves]) => ({ plan: name, moves })),
    within,
    unclear,
    noSlices: all === 0,
    unreadable: plan.unreadableSlices,
    noneRecorded: !replaced && !nothingBuilt && replacedSlices === 0 && unclear.length === 0 && !plan.replacedBy && retired === null,
  };
}
