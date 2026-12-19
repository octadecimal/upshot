import { useIsPhone } from "../frame/index.ts";
import { Overview } from "./overview.tsx";
import { PhonePlans } from "./phone-plans.tsx";

export { BoardScreen } from "./board.tsx";
export { GraphScreen } from "./graph-screen.tsx";
export { ListScreen } from "./list.tsx";

/** Every project with its plans. On a wide page this is the overview of all projects. */
export function PlansScreen() {
  return useIsPhone() ? <PhonePlans /> : <Overview />;
}
