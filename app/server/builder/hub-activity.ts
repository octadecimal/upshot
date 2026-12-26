import type { HubActivity, HubActivityItem, HubSection } from "../../shared/hub.ts";
import type { readObservations, VerifiedWorktree } from "../library/index.ts";
import type { PhoneHubBuild } from "../protocol/index.ts";
import { pathCleaner } from "./projection.ts";

type Stored = ReturnType<typeof readObservations>["projects"][number];
type Attempt = Stored["assignments"][number];
type Commit = Pick<Extract<HubSection, { status: "available" }>, "plans" | "slices">;

/** Adds what the stored sessions and tasks say to a Hub section that has plans to compare them with. */
export function withHubActivity(hub: HubSection, stored: Stored | undefined, folders: readonly string[], trees: readonly VerifiedWorktree[]): HubSection {
  return hub.status === "available" ? { ...hub, activity: hubActivity(stored, hub, folders, trees) } : hub;
}

function hubActivity(stored: Stored | undefined, commit: Commit, folders: readonly string[], trees: readonly VerifiedWorktree[]): HubActivity {
  // Only a branch that could explain a suggestion is needed. A branch at the display limit may have been cut short.
  const names = new Set(commit.slices.map(({ ref }) => ref.replace("/", "-")));
  const byTree = new Map(trees.flatMap(({ id, branch, branchSince }) => branchSince !== undefined && branch !== null && branch.length < 120 && names.has(branch.split("/").at(-1) ?? "")
    ? [[id, { branch, branchSince }] as const] : []));
  return {
    partial: stored?.assignmentsReadFailed ?? false,
    items: unlinkedWork(stored, commit, folders).map(({ id, title, role, startedAt, notFound, records }): HubActivityItem => {
      const sessions = [...new Set(records.flatMap(({ sessionKey }) => sessionKey === undefined ? [] : [sessionKey]))];
      const branches = new Set<string>();
      for (const { worktreeKey, observedAt, endedAt } of records) {
        const tree = worktreeKey === undefined ? undefined : byTree.get(worktreeKey);
        if (tree !== undefined && tree.branchSince <= Math.max(observedAt, endedAt ?? 0)) branches.add(tree.branch);
      }
      return { ...branches.size > 0 ? { branches: [...branches] } : {}, id, title: title ?? `Untitled ${role.toLowerCase()}`, role, startedAt, notFound, ...(sessions.length === 0 ? {} : { sessions }) };
    }),
  };
}

/**
 * The recent activity that no record from T3 is a part of. T3 fills in a record that names a run of T3, so that one counts too.
 * It asks every stored record, because the grouping below may put one of the same task or session elsewhere. Work without a
 * title is left out, because a phone's project section has no title for it either.
 */
export function phoneActivity(hub: HubSection, stored: Stored | undefined, folders: readonly string[]): PhoneHubBuild["activity"] {
  if (hub.status === "unavailable") return [];
  const fromT3 = (stored?.assignments ?? []).filter(({ source, t3AttemptId }) => source === "t3" || t3AttemptId !== undefined);
  const ids = new Set(fromT3.map((record) => record.id));
  const sessions = new Set(fromT3.flatMap(({ sessionKey }) => sessionKey === undefined ? [] : [sessionKey]));
  return unlinkedWork(stored, hub, folders).flatMap(({ id, title, role, startedAt, notFound, records }) =>
    title === undefined || ids.has(id) || records.some((record) => ids.has(record.id) || (record.sessionKey !== undefined && sessions.has(record.sessionKey))) ? []
      : [{ task: id, item: { title, role, startedAt, notFound } }]);
}

interface UnlinkedWork extends Omit<HubActivityItem, "title" | "sessions"> {
  /** Without the paths of this computer. */
  title: string | undefined;
  /** Every record of the work, from whatever source. */
  records: Attempt[];
}

/**
 * Each task or session that names no plan or slice of the commit. A session that did a stored task is that task, so it keeps
 * whatever link either of them states.
 */
function unlinkedWork(stored: Stored | undefined, { plans, slices }: Commit, folders: readonly string[]): UnlinkedWork[] {
  const clean = pathCleaner(folders);
  const planNames = new Set(plans.map((plan) => plan.name));
  const unreadable = new Set(plans.filter((plan) => plan.unreadableSlices > 0).map((plan) => plan.name));
  const sliceRefs = new Set(slices.map((slice) => slice.ref));
  // A slice that could not be read is still in its plan, so its reference is not called missing.
  const isKnown = ({ sliceRef, planKey }: Attempt): boolean => {
    if (sliceRef !== undefined) return sliceRefs.has(sliceRef) || unreadable.has(`${sliceRef.slice(0, sliceRef.indexOf("/"))}.md`);
    return planKey !== undefined && planNames.has(`${planKey}.md`);
  };

  return [...workOf(stored?.assignments ?? [])].flatMap(([id, { own, covered }]): UnlinkedWork[] => {
    const records = [...own, ...covered];
    if (records.some(isKnown)) return [];
    const latest = own.at(-1);
    if (latest === undefined) return [];
    const named = records.findLast((record) => record.sliceRef !== undefined || record.planKey !== undefined);
    const start = earliestStart(records);
    const title = own.findLast((record) => record.title?.trim())?.title;
    return [{
      id,
      title: title === undefined ? undefined : clean(title),
      role: latest.kind === "session" ? "Session" : latest.kind === "plan" ? "Planning" : latest.kind === "review" ? "Review" : "Implementation",
      startedAt: start === undefined ? null : new Date(start).toISOString(),
      notFound: named?.sliceRef ?? named?.planKey ?? null,
      records,
    }];
  });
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
