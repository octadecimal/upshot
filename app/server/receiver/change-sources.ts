import { type ChangeLane, changeRef } from "../../shared/companion-changes.ts";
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
      project: project.id, scope: peerId(JSON.stringify([
        project.generation, project.summarySource?.generation, grant?.approval, grant?.summaryPermission?.revision,
      ])),
      complete: current, facts: current ? summary.plans.flatMap(plan => plan.slices.flatMap(slice => {
        const ref = changeRef.safeParse(plan.key + "/" + slice.id);
        return ref.success ? [{ kind: "slice", ref: ref.data, at, state: slice.state } as const] : [];
      })) : [],
    };
  });
  const actions = receiver.companionActionLanes(viewers, state);
  const checks = receiver.checks.changeLanes(state, authorized, viewers);
  return new Map([...viewers].map(viewer => [viewer, [...plans, ...actions.get(viewer) ?? [], ...checks.get(viewer) ?? []]]));
}
