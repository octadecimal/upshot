import { Screen } from "../frame/index.ts";
import { EmptyState } from "../ui/index.ts";

/** Learning results, the policy and the model profiles. */
export function InsightsScreen() {
  return <Screen title="Insights"><EmptyState icon="insights" title="Insights are not here yet">You will see here how well each model did its work.</EmptyState></Screen>;
}
