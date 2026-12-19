import { Screen } from "../frame/index.ts";
import { EmptyState } from "../ui/index.ts";

/** Everything that the person can change. It is on the PC only. */
export function SettingsScreen() {
  return <Screen title="Settings"><EmptyState icon="settings" title="Settings are not here yet">You will change how the dashboard works here.</EmptyState></Screen>;
}
