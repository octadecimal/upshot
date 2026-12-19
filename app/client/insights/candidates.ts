import type { Candidate, Learning, LearningGroup } from "../../shared/insights.ts";
import { capitalized } from "./names.ts";

interface Verdict {
  label: string;
  /** How good the news is. */
  tone: "good" | "waiting" | "plain";
  note: string;
}

/** How one model compares with the others that did the same kind of work, in words. */
export function describeCandidate(candidate: Candidate, group: LearningGroup, learning: Pick<Learning, "enabled" | "minSamples">): Verdict & { share: string; range: string | null } {
  const { samples, accepted, interval } = candidate;
  return {
    ...judge(candidate, group, learning),
    share: samples === 0 ? "No finished task" : `${String(accepted)} of ${String(samples)} accepted at the first try (${percent(accepted / samples)})`,
    range: interval === null ? null : `${percent(interval.lower)} to ${percent(interval.upper)}`,
  };
}

function judge({ model, samples }: Candidate, { preferred, reason }: LearningGroup, { enabled, minSamples }: Pick<Learning, "enabled" | "minSamples">): Verdict {
  const missing = Math.max(0, minSamples - samples);
  const more = `${String(missing)} more finished ${missing === 1 ? "task" : "tasks"}`;
  if (!enabled) return { label: "Paused", tone: "plain", note: "Nothing is compared while recording is off." };
  if (samples === 0) return { label: "No finished task", tone: "waiting", note: "Its tasks were cancelled, or a broken tool ended them." };
  if (preferred === model) return { label: "Preferred", tone: "good", note: "Better than every other model here by more than chance explains." };
  if (preferred !== null) return { label: "Outranked", tone: "plain", note: "The preferred model did better by more than chance explains." };
  if (reason === "fewer-than-two-candidates") {
    return {
      label: "Single model", tone: "plain",
      note: missing === 0 ? "Another model has to do this kind of work before they can be compared." : `Another model has to do this kind of work, and this one needs ${more}.`,
    };
  }
  if (missing > 0) return { label: `Needs ${String(minSamples)} tasks`, tone: "waiting", note: `${more} until it is compared.` };
  if (reason === "insufficient-samples") return { label: "Waiting", tone: "plain", note: "It has enough finished tasks. Another model here needs more." };
  return { label: "Overlapping", tone: "waiting", note: "The ranges overlap, so none of them is clearly better." };
}

/** The kind of work that a group is about. */
export function groupName({ difficulty, role, taskClass }: LearningGroup): string {
  return capitalized(`${difficulty} ${role}, ${taskClass}`);
}

function percent(share: number): string {
  return `${String(Math.round(share * 100))}%`;
}
