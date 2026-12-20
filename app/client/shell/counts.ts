import { useOldProjects, useOverview } from "../data/index.ts";
import { useCachedTime } from "../running/index.tsx";

/** The overview count, qualified when any of it is cached or its coverage is partial. */
export function useRunningCount() {
  const overview = useOverview();
  const cachedAt = useCachedTime();
  const hasOldProjects = useOldProjects().length > 0;
  if (overview === null) return { text: "–", words: "Running tasks not known yet", phoneNote: null, label: "running", isCached: false, isSome: false };
  const { coverage, verified } = overview.data.activeCount;
  const isPartial = coverage !== "complete" && overview.data.projects.length > 0;
  const isCached = cachedAt !== null || hasOldProjects;
  const count = String(verified);
  const text = isPartial ? `${count}+` : count;
  const qualifier = cachedAt !== null ? ` at ${cachedAt}` : hasOldProjects ? " with cached data" : "";
  const words = `${isPartial ? "At least " : ""}${count} running${qualifier}`;
  return {
    text, words, phoneNote: isCached || isPartial || verified > 0 ? text + qualifier : null, isCached,
    label: cachedAt !== null ? `at ${cachedAt}` : hasOldProjects ? "cached" : "running",
    isSome: verified > 0,
  };
}
