import { useIsPhone } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { List } from "./list.tsx";
import { Overview } from "./overview.tsx";
import { PhonePlans } from "./phone-plans.tsx";
import { slicesOf } from "./slices.ts";
import { Workspace } from "./workspace.tsx";

export { BoardScreen } from "./board.tsx";
export { GraphScreen } from "./graph-screen.tsx";
export { ListScreen } from "./list.tsx";
export { SharedSliceDetail } from "./shared-slice.tsx";

/** Every project with its plans. On a wide page this is the overview of all projects. */
export function PlansScreen() {
  const isPhone = useIsPhone();
  return PAGE.isReceiver ? <PlanSummaryScreen collection /> : isPhone ? <PhonePlans /> : <Overview />;
}

export function PlanSummaryScreen({ collection = false }: { collection?: boolean }) {
  return <Workspace shownIn={view => slicesOf(view.project, view.plan)} title={collection ? "Plans" : "Plan"}>{view => <List {...view} />}</Workspace>;
}
