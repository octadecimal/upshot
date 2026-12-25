import type { HubActivity, HubActivityItem, HubSection } from "../../shared/hub.ts";
import type { readObservations } from "../library/index.ts";
import { pathCleaner } from "./projection.ts";

type Stored = ReturnType<typeof readObservations>["projects"][number];
type Attempt = Stored["assignments"][number];
type Commit = Pick<Extract<HubSection, { status: "available" }>, "plans" | "slices">;

/** Adds what the stored sessions and tasks say to a Hub section that has plans to compare them with. */
export function withHubActivity(hub: HubSection, stored: Stored | undefined, folders: readonly string[]): HubSection {
  return hub.status === "available" ? { ...hub, activity: hubActivity(stored, hub, folders) } : hub;
}

/**
 * One item for each task or session that names no plan or slice of the commit. A session that did a stored task
 * is that task, so it keeps whatever link either of them states.
 */
function hubActivity(stored: Stored | undefined, { plans, slices }: Commit, folders: readonly string[]): HubActivity {
  const clean = pathCleaner(folders);
  const planNames = new Set(plans.map((plan) => plan.name));
  const unreadable = new Set(plans.filter((plan) => plan.unreadableSlices > 0).map((plan) => plan.name));
  const sliceRefs = new Set(slices.map((slice) => slice.ref));
  // A slice that could not be read is still in its plan, so its reference is not called missing.
  const isKnown = ({ sliceRef, planKey }: Attempt): boolean => {
    if (sliceRef !== undefined) return sliceRefs.has(sliceRef) || unreadable.has(`${sliceRef.slice(0, sliceRef.indexOf("/"))}.md`);
    return planKey !== undefined && planNames.has(`${planKey}.md`);
  };

  return {
    partial: stored?.assignmentsReadFailed ?? false,
    items: [...workOf(stored?.assignments ?? [])].flatMap(([id, { own, covered }]): HubActivityItem[] => {
      const records = [...own, ...covered];
      if (records.some(isKnown)) return [];
      const latest = own.at(-1);
      if (latest === undefined) return [];
      const named = records.findLast((record) => record.sliceRef !== undefined || record.planKey !== undefined);
      const start = earliestStart(records);
      const role = latest.kind === "session" ? "Session" : latest.kind === "plan" ? "Planning" : latest.kind === "review" ? "Review" : "Implementation";
      const title = own.findLast((record) => record.title?.trim())?.title;
      const sessions = [...new Set(records.flatMap(({ sessionKey }) => sessionKey === undefined ? [] : [sessionKey]))];
      return [{
        id,
        title: title === undefined ? `Untitled ${role.toLowerCase()}` : clean(title),
        role,
        startedAt: start === undefined ? null : new Date(start).toISOString(),
        notFound: named?.sliceRef ?? named?.planKey ?? null,
        ...(sessions.length === 0 ? {} : { sessions }),
      }];
    }),
  };
}

interface Work {
  own: Attempt[];
  /** Records of the sessions that did this task. */
  covered: Attempt[];
}

/** Groups the attempts, which are in the order they were first seen, by the work that they are about. */
function workOf(attempts: readonly Attempt[]): Map<string, Work> {
  const tasks = new Map<string, Work>();
  const bySession = new Map<string, Work[]>();
  const byRun = new Map<string, Work>();
  const sessionKeys = new Map<string, string>();
  for (const record of attempts) {
    if (record.kind === "session") {
      if (record.sessionKey !== undefined) sessionKeys.set(record.id, record.sessionKey);
      continue;
    }
    const work = tasks.get(record.id) ?? { own: [], covered: [] };
    tasks.set(record.id, work);
    work.own.push(record);
    if (record.sessionKey !== undefined) bySession.set(record.sessionKey, [...bySession.get(record.sessionKey) ?? [], work]);
    if (record.t3AttemptId !== undefined) byRun.set(record.t3AttemptId, work);
  }
  // One session can be seen by T3 and by a hook under two IDs, and each turn is one more attempt.
  const sessions = Map.groupBy(attempts.filter((record) => record.kind === "session"), (record) => sessionKeys.get(record.id) ?? record.id);
  const found = new Map(tasks);
  for (const [key, records] of sessions) {
    const did = new Set(bySession.get(key));
    for (const record of records) {
      const run = byRun.get(record.attemptId);
      if (run !== undefined) did.add(run);
    }
    if (did.size === 0) found.set(records[0]?.id ?? key, { own: records, covered: [] });
    else for (const work of did) work.covered.push(...records);
  }
  return found;
}

function earliestStart(records: readonly Attempt[]): number | undefined {
  const starts = records.flatMap((record) => record.startedAt === undefined ? [] : [record.startedAt]);
  return starts.length === 0 ? undefined : Math.min(...starts);
}
