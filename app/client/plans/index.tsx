import { useIsPhone, useProjectArea } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { PlanOutline, SharedPlansOverview } from "./outline.tsx";
import { Overview } from "./overview.tsx";
import { PhonePlans } from "./phone-plans.tsx";
import { slicesOf } from "./slices.ts";
import { Workspace } from "./workspace.tsx";

export { BoardScreen } from "./board.tsx";
export { gitHubLink, SliceBadges } from "./evidence.tsx";
export { dependencyGraph } from "./graph.ts";
export { GraphScreen } from "./graph-screen.tsx";
export { ListScreen } from "./list.tsx";
export { SharedSliceScreen } from "./shared-slice-screen.tsx";

/** Every project with its plans. On a wide page this is the overview of all projects. */
export function PlansScreen() {
  const isPhone = useIsPhone();
  const area = useProjectArea();
  if (area !== null) return <PlanSummaryScreen />;
  return PAGE.isReceiver ? <SharedPlansOverview /> : isPhone ? <PhonePlans /> : <Overview />;
}

export function PlanSummaryScreen() {
  return <Workspace shownIn={view => slicesOf(view.project, view.plan)} title="Plan">{view => <PlanOutline {...view} />}</Workspace>;
}
