import { Screen } from "../frame/index.ts";
import { EmptyState } from "../ui/index.ts";

/** What is left of each provider's limits, and when they reset. */
export function QuotaScreen() {
  return <Screen title="Quota"><EmptyState icon="gauge" title="Quota is not here yet">What is left of each provider&apos;s limits will be listed here.</EmptyState></Screen>;
}

/** What the desktop's bar opens below its meters. */
export function CapacityPanel() {
  return <p>Every limit, with the time it resets, will be listed here.</p>;
}
