import type { Phase, Provider, Shown } from "../../shared/timeline/index.ts";
import { type ColorMode, PHASE_COLORS, PROVIDER_COLORS, SESSION_COLOR, UNKNOWN_COLOR } from "./colors.ts";
import type { Look } from "./pieces.ts";

export interface LegendEntry {
  name: string;
  color: string;
  look: Look | "outlined" | "dot" | "diamond" | "live" | "quiet";
}

const PROVIDERS: readonly Provider[] = ["claude", "codex", "antigravity"];

/** What the colors and shapes mean that the shown rows have. The marks that mean the same in every mode come last. */
export function legendOf({ plans, others }: Shown, mode: ColorMode, colors: ReadonlyMap<string, string>, nameOf: (provider: Provider) => string): LegendEntry[] {
  const segments = plans.flatMap(({ slices }) => slices.flatMap((slice) => slice.segments));
  const phases = new Set(segments.map(({ phase }) => phase));
  const solid = (name: string, color: string): LegendEntry => ({ name, color, look: "solid" });
  const some = (entry: LegendEntry, isThere: boolean) => isThere ? [entry] : [];
  const has = (phase: Phase) => phases.has(phase);

  const byMode = (): LegendEntry[] => {
    if (mode === "status") return [solid("Planning", PHASE_COLORS.planning), solid("Building", PHASE_COLORS.implementation), solid("Reviewing", PHASE_COLORS.review)];
    if (mode === "plan") return plans.map(({ node }) => solid(node.plan.title, colors.get(node.name) ?? UNKNOWN_COLOR));
    const used = new Set([...segments.filter(({ phase }) => phase !== "failed").flatMap(({ runs }) => runs.map(({ provider }) => provider)), ...others?.providers ?? []]);
    return [...PROVIDERS.filter((provider) => used.has(provider)).map((provider) => solid(nameOf(provider), PROVIDER_COLORS[provider])), ...some(solid("Not known", UNKNOWN_COLOR), used.has("other"))];
  };
  return [
    ...byMode(),
    ...some({ name: "Queued", color: PHASE_COLORS.queued, look: "dashed" }, has("queued")),
    ...some({ name: "Unknown", color: UNKNOWN_COLOR, look: "outlined" }, plans.some(plan => plan.slices.some(slice => slice.stage === "unknown"))),
    ...some({ name: "Failed", color: PHASE_COLORS.failed, look: "low" }, has("failed")),
    ...some({ name: "Ad-hoc session", color: SESSION_COLOR, look: "dot" }, mode !== "model" && (others?.sessions ?? 0) > 0),
    ...some(solid("No plan", UNKNOWN_COLOR), mode === "plan" && (others?.unlinked ?? 0) > 0),
    { name: "Waiting", color: PHASE_COLORS.waiting, look: "hatched" },
    { name: "Merged", color: PHASE_COLORS.merged, look: "diamond" },
    { name: "Running now", color: PHASE_COLORS.implementation, look: "live" },
    ...some({ name: "Quiet for long", color: PHASE_COLORS.waiting, look: "quiet" }, segments.some(({ isQuiet }) => isQuiet)),
  ];
}
