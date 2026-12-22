import { useActivityNow, useIsConnected, useOldProjects, useOverview, useProjects } from "../data/index.ts";
import { runningSubagents, type SubagentCount } from "./tasks.ts";

export function useRunningSubagents(projectId: string | null): SubagentCount {
  const listed = useOverview()?.data.projects ?? [];
  const projects = useProjects();
  const stale = useOldProjects();
  const connected = useIsConnected();
  const now = useActivityNow();
  return runningSubagents(listed.filter(({ id }) => projectId === null || id === projectId),
    connected ? projects : [], new Set(stale.map(({ id }) => id)), now);
}

export function subagentWords({ coverage, verified }: SubagentCount): string {
  if (coverage === "unknown") return "Running subagent count unknown";
  return `${coverage === "partial" ? "At least " : ""}${String(verified)} running ${verified === 1 ? "subagent" : "subagents"}`;
}
