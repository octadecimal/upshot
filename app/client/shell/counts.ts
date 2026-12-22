import { useOldProjects, useOverview } from "../data/index.ts";
import { PAGE } from "../page/index.ts";
import { useCachedTime } from "../running/index.tsx";

/** The overview count, qualified when any of it is cached or its coverage is partial. */
export function useRunningCount(projectId: string | null = null) {
  const overview = useOverview();
  const cachedAt = useCachedTime();
  const hasOldProjects = useOldProjects().some(({ id }) => projectId === null || id === projectId);
  const scope = projectId === null ? overview?.data : overview?.data.projects.find(({ id }) => id === projectId);
  if (scope === undefined) return { text: "–", words: "Running tasks not known yet", phoneNote: null, label: "running", isCached: false, isSome: false, verified: 0 };
  const { coverage, verified } = scope.activeCount;
  const isPartial = coverage !== "complete" && (overview?.data.projects.length ?? 0) > 0;
  const isCached = cachedAt !== null || hasOldProjects;
  const count = String(verified);
  const unknown = PAGE.isReceiver && isPartial && verified === 0;
  const text = unknown ? "–" : isPartial ? `${count}+` : count;
  const qualifier = cachedAt !== null ? ` at ${cachedAt}` : hasOldProjects ? " with cached data" : "";
  const words = unknown ? `Running total unknown${qualifier}` : `${isPartial ? "At least " : ""}${count} running${qualifier}`;
  return {
    text, words, phoneNote: isCached || isPartial || verified > 0 ? text + qualifier : null, isCached,
    label: cachedAt !== null ? `at ${cachedAt}` : hasOldProjects ? "cached" : "running",
    isSome: verified > 0, verified,
  };
}
