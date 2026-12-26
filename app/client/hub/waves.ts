import type { Slice } from "../../shared/project.ts";

/** What the waves read from a plan's dependency graph. */
interface PlanGraph {
  columns: readonly (readonly string[])[];
  independent: readonly string[];
}

/**
 * A plan's slices by dependency depth: Graph's columns, with its slices that have no link in the first one,
 * because they wait for no other slice of the plan.
 */
export function planWaves<S extends Pick<Slice, "ref">>(graph: PlanGraph, slices: readonly S[]): S[][] {
  const first = new Set([...graph.columns[0] ?? [], ...graph.independent]);
  const waves = [first, ...graph.columns.slice(1).map((column) => new Set(column))]
    .map((refs) => slices.filter(({ ref }) => refs.has(ref)));
  return waves.filter((wave) => wave.length > 0);
}

/** States in which a slice can still wait for something, as in the plan commands. */
const WAITING = new Set<Slice["state"]>(["proposed", "authorized", "in progress"]);

/** Unmet prerequisites that the grid does not show: another plan's slice, plain text, or one that was not found. */
export function waitsElsewhere({ state, dependsOn }: Slice, own: ReadonlySet<string>): Slice["dependsOn"] {
  if (!WAITING.has(state)) return [];
  return dependsOn.filter(({ resolved, target }) => !resolved && (target === null || !own.has(target)));
}

/** A prerequisite as written, with each Markdown link shown as its words. */
export function dependencyWords(text: string): string {
  return text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
}
