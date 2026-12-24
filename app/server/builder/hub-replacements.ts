import type { HubReplacement, HubReplacementTarget } from "../../shared/hub.ts";
import { namedRef, namedSlice, type PlanInfo, splitList } from "../plan-tools/index.ts";

/**
 * Where each superseded slice's work went, from its own words. A link with an anchor or a reference
 * must name a slice, and a link to a plan file without an anchor means that plan. Anything else, or a
 * target that is part of a loop, gives no target: the text as written is all that is known.
 */
export function resolveReplacements(plans: readonly PlanInfo[]): HubReplacement[] {
  const byName = new Map(plans.map((plan) => [plan.name, plan]));
  const found = plans.flatMap((plan) =>
    plan.slices.flatMap((slice) => {
      if (slice.replacedBy === undefined) return [];
      const items = splitList(slice.replacedBy);
      const targets = items.flatMap((item) => targetOf(item, plan, byName) ?? []);
      return [{ slice: slice.ref, plan: plan.name, text: slice.replacedBy, targets: targets.length === items.length ? targets : [] }];
    }),
  );
  const looping = loopingNodes(found, plans);
  return found.map(({ slice, plan, text, targets }) => ({
    slice,
    text,
    // A target is no answer when it loops, or when it sends the work to another plan that does.
    targets: targets.some((target) => looping.has(target.slice ?? target.plan) || (target.plan !== plan && looping.has(target.plan))) ? [] : targets,
  }));
}

const LINK = /^\[[^\]]*\]\(([^)\s]*)\)$/;

function targetOf(item: string, plan: PlanInfo, plans: ReadonlyMap<string, PlanInfo>): HubReplacementTarget | null {
  const own = namedSlice(item);
  if (own !== undefined) return slicesWhere(plan, (slice) => slice.id === own);
  const ref = namedRef(item);
  if (ref !== undefined) return slicesWhere(plans.get(`${ref.plan}.md`), (slice) => slice.id === ref.id);
  const destination = LINK.exec(item)?.[1];
  if (destination === undefined) return null;
  const hash = destination.indexOf("#");
  const file = (hash < 0 ? destination : destination.slice(0, hash)).replace(/^\.\//, "");
  const named = file === "" && hash >= 0 ? plan : plans.get(file);
  if (hash < 0) return named === undefined ? null : { plan: named.name, slice: null };
  const anchor = destination.slice(hash + 1);
  return slicesWhere(named, (slice) => slice.anchor === anchor);
}

/** The one slice of a plan that matches. A plan that is missing, or ids used twice, name none. */
function slicesWhere(plan: PlanInfo | undefined, matches: (slice: PlanInfo["slices"][number]) => boolean): HubReplacementTarget | null {
  const [slice, more] = plan?.slices.filter(matches) ?? [];
  return plan === undefined || slice === undefined || more !== undefined ? null : { plan: plan.name, slice: slice.ref };
}

function hasMovedOn({ state, slices, unreadableSlices }: PlanInfo): boolean {
  if (state === "superseded") return true;
  return slices.length > 0 && unreadableSlices === 0 && slices.every((slice) => slice.state === "not kept" || slice.state === "superseded");
}

/**
 * The slices and plans that lead back to themselves. A slice leads to its targets, and a plan leads on,
 * to where its slices went and to the other plans that hold them, only when it is superseded or nothing
 * was built from it. A slice that names its own plan loops.
 */
function loopingNodes(found: readonly { slice: string; plan: string; targets: readonly HubReplacementTarget[] }[], plans: readonly PlanInfo[]) {
  const movedOn = new Set(plans.filter(hasMovedOn).map((plan) => plan.name));
  const next = new Map<string, string[]>();
  const lead = (from: string, to: string) => {
    const list = next.get(from);
    if (list === undefined) next.set(from, [to]);
    else list.push(to);
  };
  for (const { slice, plan, targets } of found) {
    for (const target of targets) {
      const node = target.slice ?? target.plan;
      lead(slice, node);
      if (movedOn.has(plan)) {
        lead(plan, node);
        if (target.slice !== null && target.plan !== plan) lead(plan, target.plan);
      }
      if (target.slice === null && target.plan === plan) lead(plan, slice);
    }
  }
  const looping = new Set<string>();
  for (const start of next.keys()) {
    const seen = new Set<string>();
    const queue = [...next.get(start) ?? []];
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      if (node === start) {
        looping.add(start);
        break;
      }
      if (seen.has(node)) continue;
      seen.add(node);
      queue.push(...next.get(node) ?? []);
    }
  }
  return looping;
}
