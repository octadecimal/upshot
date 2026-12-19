import type { useOverview } from "../data/index.ts";

/** How many tasks run now. When not every project could be read, the number is only the least that it can be. */
export function runningCount(overview: ReturnType<typeof useOverview>): { text: string; words: string; isSome: boolean } {
  if (overview === null) return { text: "–", words: "Running tasks not known yet", isSome: false };
  const { coverage, verified } = overview.data.activeCount;
  // Without projects nothing is missing from the count.
  const isExact = coverage === "complete" || overview.data.projects.length === 0;
  return isExact
    ? { text: String(verified), words: `${String(verified)} running`, isSome: verified > 0 }
    : { text: `${String(verified)}+`, words: `At least ${String(verified)} running`, isSome: verified > 0 };
}
