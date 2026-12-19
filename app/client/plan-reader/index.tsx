import { findVersion } from "../../shared/plan.ts";
import { useProject } from "../data/index.ts";
import { Screen, useParameters } from "../frame/index.ts";
import { EmptyState } from "../ui/index.ts";

/** The whole text of one version of a plan, with its comments. */
export function PlanScreen() {
  const { project: id, plan, worktree } = useParameters();
  const project = useProject(id)?.data;
  const version = project?.state === "available" ? findVersion(project.planVersions, plan, worktree) : undefined;
  if (version === undefined || project === undefined) {
    return <Screen title="Plan"><EmptyState icon="document" title="No plan is open">Choose a project, and then one of its plans.</EmptyState></Screen>;
  }
  return (
    <Screen place={`${project.name} · Plan`} title={version.title}>
      <EmptyState icon="document" title="Plans are not here yet">You will read {version.title} here and comment on it.</EmptyState>
    </Screen>
  );
}
