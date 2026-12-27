import type { AvailableHub, HubActivityItem } from "../../shared/hub.ts";
import { type HubThread, type HubThreads, inThreadRepository } from "../../shared/hub-threads.ts";
import { placeByEvidence } from "../../shared/repository-projects.ts";
import { planRow } from "./archive-model.ts";
import { type OneOff, threadRow, threadWork, workRow } from "./keep-work.ts";

type Evidence = Pick<AvailableHub, "origin" | "sessionPlans"> & {
  plans: readonly Pick<AvailableHub["plans"][number], "name" | "project">[];
  slices: readonly Pick<AvailableHub["slices"][number], "plan" | "prs">[];
};

/** Place the whole joined row once, even when a filter shows one of its parts alone. */
export function placeHubRows(
  hub: Evidence,
  oneOffs: readonly OneOff[], activity: readonly HubActivityItem[], list: HubThreads | null, threads: readonly HubThread[],
  otherPlans: ReadonlyMap<string, string | undefined> = new Map(),
): ReadonlyMap<string, string> {
  const placed = new Map<string, string>();
  const byPlan = new Map(hub.plans.map(({ name, project }) => [name, project]));
  const bySession = new Map(hub.sessionPlans?.map(({ session, plans }) => [session, plans]));
  const work = threadWork(oneOffs, activity, list, threads);
  const ofWork = (kept: readonly OneOff[], recent: readonly HubActivityItem[], thread?: HubThread): string => {
    const records = [...recent, ...kept.flatMap(({ held }) => held)];
    const sessions = [...kept.flatMap(({ item }) => item.sessions), ...records.flatMap(({ sessions }) => sessions ?? [])];
    if (thread !== undefined) sessions.push(thread.key);
    const pulled = new Set(thread?.pulls?.filter((pull) => inThreadRepository(pull, hub.origin)).map(({ number }) => number));
    return placeByEvidence(
      kept.map(({ item }) => item.plan === null ? undefined : byPlan.get(item.plan)),
      sessions.flatMap((session) => bySession.get(session) ?? []).map((plan) => byPlan.has(plan) ? byPlan.get(plan) : otherPlans.get(plan)),
      pulled.size === 0 ? [] : hub.slices.filter(({ prs }) => prs.some(({ number }) => pulled.has(number))).map(({ plan }) => byPlan.get(plan)),
      records.map(({ project }) => project),
    ) ?? "";
  };
  for (const plan of hub.plans) placed.set(planRow(plan.name), plan.project ?? "");
  for (const thread of threads) {
    const { oneOffs: kept = [], activity: recent = [] } = work.get(thread.key) ?? {};
    const area = ofWork(kept, recent, thread);
    placed.set(threadRow(thread.key), area);
    for (const { item } of kept) placed.set(workRow(item.id), area);
    for (const item of recent) placed.set(workRow(item.id), area);
  }
  for (const one of oneOffs) {
    const key = workRow(one.item.id);
    if (!placed.has(key)) placed.set(key, ofWork([one], []));
  }
  for (const item of activity) {
    const key = workRow(item.id);
    if (!placed.has(key)) placed.set(key, ofWork([], [item]));
  }
  return placed;
}
