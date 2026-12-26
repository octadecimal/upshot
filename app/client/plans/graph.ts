import type { Slice } from "../../shared/project.ts";
import { type PlanFacts, planProgress, slicesOf } from "./slices.ts";

/** One slice waits for another: `to` can start once `from` is merged. */
export interface Edge {
  from: string;
  to: string;
  merged: boolean;
}

export interface DependencyGraph {
  /** Slices that are linked to others, by how many steps come before them. Those that wait on each other share a column. */
  columns: string[][];
  /** Slices without a link inside the graph. */
  independent: string[];
  edges: Edge[];
  /** Groups of slices that wait on each other, so none of them can start. */
  cycles: string[][];
  /** What a slice waits for outside the graph. */
  external: ReadonlyMap<string, { ref: string; merged: boolean }[]>;
  /** Finished plans that were left out. */
  hiddenPlans: number;
}

/** Which slices wait on which, in one plan or over all of them. Over all, a plan without open slices is left out. */
export function dependencyGraph(plans: PlanFacts & { slices: (Pick<Slice, "ref" | "dependsOn" | "plan" | "state"> & { ready?: boolean })[] }, { plan, showsMerged }: { plan: string | null; showsMerged: boolean }): DependencyGraph {
  const finished = new Set(plan === null && !showsMerged ? planProgress(plans).filter(({ open }) => open === 0).map(({ name }) => name) : []);
  const slices = slicesOf(plans, plan).filter((slice) => !finished.has(slice.plan));
  const after = new Map(slices.map(({ ref }) => [ref, new Set<string>()]));
  const before = new Map(slices.map(({ ref }) => [ref, new Set<string>()]));
  const edges: Edge[] = [];
  const external = new Map<string, { ref: string; merged: boolean }[]>();
  for (const { ref, dependsOn } of slices) {
    for (const { target, resolved } of dependsOn) {
      if (target === null) continue;
      const next = after.get(target);
      if (next === undefined) external.set(ref, [...external.get(ref) ?? [], { ref: target, merged: resolved }]);
      else if (!next.has(ref)) {
        next.add(ref);
        before.get(ref)?.add(target);
        edges.push({ from: target, to: ref, merged: resolved });
      }
    }
  }

  const groups = groupsOf([...after.keys()], after, before);
  const groupOf = new Map(groups.flatMap((group) => group.map((ref) => [ref, group] as const)));
  // The groups come in an order in which each one follows all that it waits for.
  const depths = new Map(groups.map((group) => [group, 0]));
  for (const group of groups) {
    for (const next of group.flatMap((ref) => [...after.get(ref) ?? []])) {
      const other = groupOf.get(next);
      if (other !== undefined && other !== group) depths.set(other, Math.max(depths.get(other) ?? 0, (depths.get(group) ?? 0) + 1));
    }
  }

  const columns: string[][] = [];
  const independent: string[] = [];
  for (const { ref } of slices) {
    const group = groupOf.get(ref);
    if (group === undefined || (after.get(ref)?.size === 0 && before.get(ref)?.size === 0)) independent.push(ref);
    else (columns[depths.get(group) ?? 0] ??= []).push(ref);
  }
  return { columns, independent, edges, external, hiddenPlans: finished.size, cycles: groups.filter((group) => group.length > 1 || group.some((ref) => after.get(ref)?.has(ref))) };
}

type Links = ReadonlyMap<string, ReadonlySet<string>>;

/** Puts slices that wait on each other into one group (Kosaraju's algorithm). It keeps its own stack, because a chain can be long. */
function groupsOf(refs: readonly string[], after: Links, before: Links): string[][] {
  const seen = new Set<string>();
  const finished: string[] = [];
  for (const start of refs) {
    if (seen.has(start)) continue;
    seen.add(start);
    const stack = [{ ref: start, next: [...after.get(start) ?? []] }];
    for (let top = stack.at(-1); top !== undefined; top = stack.at(-1)) {
      const ref = top.next.shift();
      if (ref === undefined) {
        finished.push(top.ref);
        stack.pop();
      } else if (!seen.has(ref)) {
        seen.add(ref);
        stack.push({ ref, next: [...after.get(ref) ?? []] });
      }
    }
  }
  const grouped = new Set<string>();
  return finished.reverse().flatMap((start) => {
    if (grouped.has(start)) return [];
    const group = reach([start], before, grouped);
    return [group];
  });
}

/** Everything that the links lead to from some slices, with those slices first. It adds what it finds to `seen`, and passes nothing twice. */
function reach(from: readonly string[], links: Links, seen: Set<string>): string[] {
  const found = [...from];
  for (const ref of from) seen.add(ref);
  for (const ref of found) {
    for (const next of links.get(ref) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      found.push(next);
    }
  }
  return found;
}

/** Everything that must be merged before a slice, and everything that waits for it, at any distance. */
export function dependencyChain(edges: readonly Edge[], ref: string): { before: Set<string>; after: Set<string> } {
  const links = (key: "from" | "to", other: "from" | "to"): Links => {
    const map = new Map<string, Set<string>>();
    for (const edge of edges) map.set(edge[key], (map.get(edge[key]) ?? new Set()).add(edge[other]));
    return map;
  };
  const other = (one: Links) => new Set(reach([ref], one, new Set()).slice(1));
  return { before: other(links("to", "from")), after: other(links("from", "to")) };
}

/** Where a key leads from a slice in the graph, or null when it leads nowhere. */
export function nextInGraph({ columns, edges }: Pick<DependencyGraph, "columns" | "edges">, ref: string, key: string): string | null {
  const column = columns.findIndex((refs) => refs.includes(ref));
  const row = columns[column]?.indexOf(ref) ?? 0;
  const rowOf = (one: string) => columns.find((refs) => refs.includes(one))?.indexOf(one) ?? 0;
  const nearest = (refs: string[]) => refs.filter((one) => one !== ref).sort((a, b) => Math.abs(rowOf(a) - row) - Math.abs(rowOf(b) - row))[0] ?? null;
  switch (key) {
    case "ArrowRight": return nearest(edges.filter(({ from }) => from === ref).map(({ to }) => to));
    case "ArrowLeft": return nearest(edges.filter(({ to }) => to === ref).map(({ from }) => from));
    case "ArrowDown": return columns[column]?.[row + 1] ?? null;
    case "ArrowUp": return columns[column]?.[row - 1] ?? null;
    case "Home": return columns[0]?.[0] ?? null;
    case "End": return columns.at(-1)?.at(-1) ?? null;
    default: return null;
  }
}
