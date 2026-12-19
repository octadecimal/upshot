import type { Task } from "../../shared/project.ts";
import { isSession, type Phase, phaseOf, type Provider, providerOf } from "../../shared/timeline/index.ts";

/** What the color of a bar means: its phase, its provider or its plan. */
export type ColorMode = "status" | "model" | "plan";

export const PHASE_COLORS: Readonly<Record<Phase, string>> = {
  planning: "var(--color-sky)",
  implementation: "var(--color-mint)",
  review: "var(--color-violet)",
  failed: "var(--color-rose)",
  waiting: "var(--color-amber)",
  merged: "var(--color-merged)",
  "in-progress": "var(--color-mint)",
};
export const SESSION_COLOR = "var(--color-violet)";
/** For work of which nobody knows the model or the plan. */
export const UNKNOWN_COLOR = "var(--color-dim)";
/** As `ProviderMark` draws them. */
export const PROVIDER_COLORS: Readonly<Record<Provider, string>> = {
  claude: "var(--color-amber)", codex: "var(--color-sky)", antigravity: "var(--color-violet)", other: UNKNOWN_COLOR,
};

export function taskColor(task: Task, mode: ColorMode, planColor: string): string {
  if (phaseOf(task) === "failed") return PHASE_COLORS.failed;
  if (mode === "model") return PROVIDER_COLORS[providerOf(task)];
  if (isSession(task)) return SESSION_COLOR;
  return mode === "plan" ? planColor : PHASE_COLORS[phaseOf(task)];
}

/** How many `--tl-plan` colors `timeline.css` has. */
export const PLAN_HUES = 10;

/**
 * A color for each plan. It follows from the plan's name, so that the others coming and going rarely
 * changes it, and no two plans share one while there are enough.
 */
export function planColors(names: readonly string[]): ReadonlyMap<string, string> {
  const used = new Set<number>();
  return new Map(names.toSorted().map((name) => {
    const first = hash(name) % PLAN_HUES;
    const free = Array.from({ length: PLAN_HUES }, (_, step) => (first + step) % PLAN_HUES).find((hue) => !used.has(hue)) ?? first;
    used.add(free);
    return [name, `var(--tl-plan-${String(free + 1)})`];
  }));
}

function hash(text: string): number {
  return Array.from(text, (letter) => letter.codePointAt(0) ?? 0).reduce((sum, code) => Math.imul(sum ^ code, 16777619), 2166136261) >>> 0;
}
