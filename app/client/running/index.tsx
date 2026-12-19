import { useOverview } from "../data/index.ts";
import { linkTo, ProjectFilter, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { EmptyState, Tab, Tabs } from "../ui/index.ts";

/** Running tasks: the quiet ones first, then the rest, then those that wait. */
export function RunningScreen() {
  const overview = useOverview();
  const isPhone = useIsPhone();
  const countOf = (id: string | null) => (id === null ? overview?.data : overview?.data.projects.find((project) => project.id === id))?.activeCount.verified ?? 0;
  return (
    <Screen title="Running" top={isPhone ? <RunningTabs current="/running" /> : null}>
      {isPhone ? <ProjectFilter countOf={countOf} path="/running" /> : null}
      <div className="mt-4"><EmptyState icon="pulse" title="The list is not here yet">The tasks that run now will be listed here, each with its last checkpoint.</EmptyState></div>
    </Screen>
  );
}

/** A phone shows the Timeline beside the list of running tasks. */
export function RunningTabs({ current }: { current: "/running" | "/timeline" }) {
  const { project } = useParameters();
  return (
    <Tabs label="Running work">
      <Tab isCurrent={current === "/running"} to={linkTo("/running", { project })}>Now</Tab>
      <Tab isCurrent={current === "/timeline"} to={linkTo("/timeline", { project })}>Timeline</Tab>
    </Tabs>
  );
}

/** What the desktop's bar opens below its number of running tasks. */
export function RunningPanel() {
  return <p>The tasks that run now will be listed here.</p>;
}
