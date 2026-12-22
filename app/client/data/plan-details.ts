import { useEffect } from "react";

import { type ReceiverPlan, reconcilePlan } from "./plan-selection.ts";
import { useReceiverSummaries } from "./receiver.ts";
import { watchPlanDetails } from "./start.ts";
import { useHeldPlanDetails, useIsConnected } from "./store.ts";

/** One permitted plan read per project, also usable by Companion. */
export function useReceiverPlans(enabled = true): ReceiverPlan[] {
  const summaries = useReceiverSummaries();
  const details = useHeldPlanDetails();
  const connected = useIsConnected();
  useEffect(() => enabled ? watchPlanDetails() : undefined, [enabled]);
  return summaries.map(row => reconcilePlan(row, connected ? details : null, connected && details === null));
}
