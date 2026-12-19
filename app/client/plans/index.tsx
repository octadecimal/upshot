import { useProjects } from "../data/index.ts";
import { ProjectFilter, Screen, useIsPhone } from "../frame/index.ts";
import { EmptyState } from "../ui/index.ts";

/** Every project with its plans. On a wide page this is the overview of all projects. */
export function PlansScreen() {
  const projects = useProjects();
  const isPhone = useIsPhone();
  const countOf = (id: string | null) => projects.reduce((sum, project) => (
    project.state === "available" && (id === null || id === project.id) ? sum + new Set(project.planVersions.map(({ plan }) => plan)).size : sum
  ), 0);
  return (
    <Screen title={isPhone ? "Plans" : "All projects"}>
      {isPhone ? <ProjectFilter countOf={countOf} path="/plans" /> : null}
      <div className="mt-4"><EmptyState icon="document" title="The overview is not here yet">Your projects and their plans will be listed here, with their progress.</EmptyState></div>
    </Screen>
  );
}

/** A project's slices, grouped by plan. This is also a phone's view of slices. */
export function ListScreen() {
  return <Screen title="List"><EmptyState icon="list" title="The list is not here yet">The slices of a project will be listed here.</EmptyState></Screen>;
}

/** A project's slices in columns by state. */
export function BoardScreen() {
  return <Screen title="Board"><EmptyState icon="insights" title="The board is not here yet">The slices of a project will be in columns here, by state.</EmptyState></Screen>;
}

/** Which slices wait on which. */
export function GraphScreen() {
  return <Screen title="Graph"><EmptyState icon="pulse" title="The graph is not here yet">You will see here which slices wait on others.</EmptyState></Screen>;
}
