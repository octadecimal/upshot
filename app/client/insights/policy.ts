import type { Filter, Layer, Policy } from "../../shared/insights.ts";

type Rules = Pick<Layer, "strategy" | "pin" | "allow" | "prefer">;
/** Rules of one kind, with the file that has them. */
export interface Source {
  from: string;
  rules: string[];
}

export interface EffectivePolicy {
  project: Policy["projects"][number] | null;
  strategy: { name: string; from: string };
  /** A route must match every one of these. */
  pins: Source[];
  allowed: Source[];
  /** Tried first, in this order. */
  preferred: Source[];
  /** `left` is in milliseconds. It is null for timed rules that ended and count for nothing. */
  timed: { from: string; left: number | null }[];
  paid: string;
  maxCost: string;
}

/** The rules that count for a project: its own file goes before the person's, and timed rules before lasting ones. */
export function policyFor({ personal, projects }: Policy, projectId: string | null, now: number): EffectivePolicy {
  const project = projects.find(({ id }) => id === projectId) ?? (projectId === null && projects.length === 1 ? projects[0] : undefined) ?? null;
  const files = [{ layer: project?.layer ?? null, whose: "the project's" }, { layer: personal.layer, whose: "your" }];
  const layers = files.flatMap(({ layer, whose }): (Rules & { from: string })[] => {
    if (layer === null) return [];
    const { override } = layer;
    const isActive = override !== null && Date.parse(override.expiresAt) > now;
    return [...(isActive ? [{ ...override, from: `${whose} timed rules` }] : []), { ...layer, from: `${whose} rules` }];
  });
  const sources = (rulesOf: (layer: Rules) => readonly Filter[]): Source[] => layers.flatMap((layer) => {
    const rules = rulesOf(layer).map(filterText);
    return rules.length === 0 ? [] : [{ from: layer.from, rules }];
  });
  const chosen = layers.find(({ strategy }) => strategy !== null);
  const limits = project?.limits ?? personal.layer?.limits;
  const hasTwoCurrencies = project?.hasTwoCurrencies ?? false;
  const maxCost = limits?.maxCost ?? null;
  return {
    project,
    strategy: { name: chosen?.strategy ?? "balanced", from: chosen?.from ?? "nobody chose one" },
    pins: sources(({ pin }) => pin === null ? [] : [pin]),
    allowed: sources(({ allow }) => allow),
    preferred: sources(({ prefer }) => prefer),
    timed: files.flatMap(({ layer, whose }) => {
      const override = layer?.override ?? null;
      if (override === null) return [];
      const left = Date.parse(override.expiresAt) - now;
      return [{ from: `${whose} timed rules`, left: left > 0 ? left : null }];
    }),
    paid: hasTwoCurrencies
      ? "Blocked, because the two files name their highest cost in different currencies."
      : limits?.allowMetered === true ? "Allowed" : "Blocked. Only what a subscription includes is used.",
    maxCost: hasTwoCurrencies ? "Two currencies" : maxCost === null ? "No limit set" : `${String(maxCost.amount)} ${maxCost.currency} for each task`,
  };
}

export function filterText(filter: Filter): string {
  return Object.entries(filter).map(([name, value]) => `${name}=${value}`).join(", ");
}
