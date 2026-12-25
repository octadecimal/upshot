import { type HubSection, type PhoneHubSection, phoneHubReasonSchema } from "../../shared/hub.ts";
import type { PhoneHubBuild } from "../protocol/index.ts";

type Available = Extract<PhoneHubSection, { status: "available" }>;

/**
 * The Hub as a paired phone may read it. Each fact is taken by its name, never by leaving others out. The activity stays
 * apart, because only the server knows what the phone's project section carries at a moment.
 */
export function buildPhoneHub(hub: HubSection, activity: PhoneHubBuild["activity"]): PhoneHubBuild {
  const { id, name } = hub;
  if (hub.status === "unavailable") {
    return { section: { id, name, status: "unavailable", reason: phoneHubReasonSchema.safeParse(hub.reason).data ?? "unreadable" }, activity: [] };
  }
  const { branch, commit, noPlans, history } = hub;
  return {
    section: {
      id, name, status: "available", branch, commit, noPlans, history,
      plans: hub.plans.map((plan): Available["plans"][number] => ({
        name: plan.name, title: plan.title, state: plan.state, firstSeenAt: plan.firstSeenAt, unreadableSlices: plan.unreadableSlices,
        area: plan.area, follows: plan.follows, retired: plan.retired,
        replacedBy: plan.replacedBy && { text: plan.replacedBy.text, targets: plan.replacedBy.targets.map(targetOf) },
        affects: plan.affects && { areas: plan.affects.areas, unknown: plan.affects.unknown },
      })),
      slices: hub.slices.map((slice): Available["slices"][number] => ({
        id: slice.id, ref: slice.ref, plan: slice.plan, title: slice.title, state: slice.state, merge: slice.merge, gates: slice.gates,
        dependsOn: slice.dependsOn.map(({ text, resolved, target }) => ({ text, resolved, target })),
        prs: slice.prs.map(({ number, url }) => ({ number, url })),
      })),
      areas: hub.areas ?? [],
      replacements: (hub.replacements ?? []).map(({ slice, text, targets }) => ({ slice, text, targets: targets.map(targetOf) })),
      activity: { olderMayBeMissing: true, items: [] },
    },
    activity,
  };
}

function targetOf({ plan, slice }: Available["replacements"][number]["targets"][number]) {
  return { plan, slice };
}
