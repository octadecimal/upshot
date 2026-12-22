import type { ChangeLane } from "../../shared/companion-changes.ts";
import { activitySliceRef } from "../../shared/activity-report.ts";
import { activeSummaryGrant, peerId, type Receiver, type State } from "../machines/index.ts";

export function companionChangeSources(receiver: Receiver, state: State, authorized: ReadonlySet<string>, viewers: ReadonlySet<string>) {
  if (!viewers.size) return new Map<string, ChangeLane[]>();
  const plans = (state.receiverProjects ?? []).map((project): ChangeLane => {
    const grant = activeSummaryGrant(state, project);
    const summary = receiver.summaries.view(state, project);
    const current = !!grant && summary.coverage === "available" && summary.lastRead !== null;
    const at = summary.lastRead ?? 0;
    return {
      // Summary source selection and permissions are independent of CI and questions.
      project: project.id, scope: peerId(JSON.stringify([project.generation, project.summarySource?.generation, grant?.approval])),
      complete: current, facts: current ? summary.plans.flatMap(plan => plan.slices.flatMap(slice => {
        const ref = plan.key + "/" + slice.id;
        return ref.length <= 128 && activitySliceRef.test(ref) ? [{ kind: "slice", ref, at, state: slice.state } as const] : [];
      })) : [],
    };
  });
  const actions = receiver.companionActionLanes(viewers, state);
  const checks = receiver.checks.changeLanes(state, authorized, viewers);
  return new Map([...viewers].map(viewer => [viewer, [...plans, ...actions.get(viewer) ?? [], ...checks.get(viewer) ?? []]]));
}
