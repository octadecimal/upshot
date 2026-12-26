import type { HubHistoryStatus, HubPlan, HubUnavailableReason } from "../../shared/hub.ts";
import type { Slice } from "../../shared/project.ts";

export const OPEN_STATES = new Set<Slice["state"]>(["proposed", "authorized", "in progress"]);
const CLOSED_WITHOUT_BUILD_STATES = new Set<Slice["state"]>(["not kept", "superseded"]);

export interface HubSliceCounts {
  total: number;
  merged: number;
  open: number;
  closedWithoutBuild: number;
  unreadable: number;
  isReplaced: boolean;
  isContradictory: boolean;
  countsTowardProjectOpen: boolean;
}

/** Counts a plan's slices by the Hub's definition of still open vs done vs closed without being built. */
export function countHubPlanSlices(plan: Pick<HubPlan, "name" | "state" | "unreadableSlices">, slices: readonly Pick<Slice, "plan" | "state">[]): HubSliceCounts {
  let merged = 0;
  let open = 0;
  let closedWithoutBuild = 0;
  let total = 0;
  for (const slice of slices) {
    if (slice.plan !== plan.name) continue;
    total += 1;
    if (slice.state === "merged") merged += 1;
    else if (OPEN_STATES.has(slice.state)) open += 1;
    else if (CLOSED_WITHOUT_BUILD_STATES.has(slice.state)) closedWithoutBuild += 1;
  }
  const isReplaced = plan.state === "superseded";
  return {
    total,
    merged,
    open,
    closedWithoutBuild,
    unreadable: plan.unreadableSlices,
    isReplaced,
    isContradictory: plan.state === "complete" && open > 0,
    countsTowardProjectOpen: !isReplaced,
  };
}

/** Describes how many slices of a plan are still open, or why none are counted. */
export function hubOpenWords(counts: HubSliceCounts): string | null {
  if (counts.total === 0 && counts.unreadable === 0) return "No slices";
  const prefix = counts.unreadable > 0 ? "at least " : "";
  if (counts.isReplaced) {
    if (counts.open === 0 && counts.unreadable === 0) return null;
    return `${prefix}${String(counts.open)} left open in a replaced plan`;
  }
  if (counts.open > 0 || counts.unreadable > 0) {
    return `${prefix}${String(counts.open)} still open`;
  }
  return null;
}

/** Sums open slices across plans, leaving out open slices in replaced (`superseded`) plans. */
export function hubProjectOpenSummary(plans: readonly { counts: HubSliceCounts }[]): { open: number; atLeast: boolean } {
  let open = 0;
  let atLeast = false;
  for (const { counts } of plans) {
    if (!counts.countsTowardProjectOpen) continue;
    open += counts.open;
    if (counts.unreadable > 0) atLeast = true;
  }
  return { open, atLeast };
}

function compareNames(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Orders dated plans newest-first by `firstSeenAt` then name, and undated plans by name after them. */
export function orderHubPlans<P extends Pick<HubPlan, "name" | "firstSeenAt">>(plans: readonly P[]): { dated: P[]; undated: P[] } {
  const dated: P[] = [];
  const undated: P[] = [];
  for (const plan of plans) {
    if (plan.firstSeenAt === null) undated.push(plan);
    else dated.push(plan);
  }
  dated.sort((a, b) => {
    const timeA = a.firstSeenAt === null ? 0 : Date.parse(a.firstSeenAt);
    const timeB = b.firstSeenAt === null ? 0 : Date.parse(b.firstSeenAt);
    if (timeB !== timeA) return timeB - timeA;
    return compareNames(a.name, b.name);
  });
  undated.sort((a, b) => compareNames(a.name, b.name));
  return { dated, undated };
}

export interface HubDay<Item> {
  key: string;
  label: string;
  items: Item[];
}

/** Groups items that are in time order by their calendar day in the displayed time zone, preserving their order. */
export function groupByDay<Item>(items: readonly Item[], timeOf: (item: Item) => string | null, timeZone: string | undefined, now: number): HubDay<Item>[] {
  const keyFmt = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });
  const labelFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone });
  const todayKey = keyFmt.format(new Date(now));
  const groups: HubDay<Item>[] = [];
  const byKey = new Map<string, HubDay<Item>>();
  for (const item of items) {
    const time = timeOf(item);
    if (time === null) continue;
    const date = new Date(time);
    const key = keyFmt.format(date);
    let group = byKey.get(key);
    if (group === undefined) {
      group = { key, label: key === todayKey ? "Today" : labelFmt.format(date), items: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

export interface HubDayGroup {
  key: string;
  label: string;
  plans: HubPlan[];
}

/** Groups dated plans by day. */
export function groupHubPlansByDay(dated: readonly HubPlan[], timeZone: string | undefined, now: number): HubDayGroup[] {
  return groupByDay(dated, (plan) => plan.firstSeenAt, timeZone, now).map(({ key, label, items }) => ({ key, label, plans: items }));
}

/** Truthful explanation for why a project's Hub snapshot is unavailable. */
export function unavailableHubMessage(reason: HubUnavailableReason): string {
  switch (reason) {
    case "no-default-branch":
      return "No verified default branch was found as last fetched (repositories with remotes require a verified origin/HEAD; local-only repositories require main or master).";
    case "unreadable":
      return "Plans could not be read from the verified default-branch commit (for example, the commit or planning index could not be read).";
    case "invalid-data":
      return "The Hub snapshot could not be read.";
    case "no-answer":
      return "The worker did not answer in time.";
    case "missing-folder":
      return "This project's registered folder is missing. If you moved or renamed it, run this command with the new folder, and the project keeps its records. It says first what it would do.";
  }
}

/** The areas a plan's own header declares, as one line. */
export function hubAffectsWords(affects: HubPlan["affects"]): string {
  if (affects === undefined) return "Affected areas not recorded";
  return [
    affects.areas.length > 0 ? `Affects ${affects.areas.join(", ")}` : null,
    affects.unknown.length > 0 ? `Not a declared area: ${affects.unknown.join(", ")}` : null,
  ].filter((part) => part !== null).join(" · ");
}

/** Why plans' start dates may be unknown. */
export function historyMessage(status: Exclude<HubHistoryStatus, "available">): string {
  switch (status) {
    case "shallow":
      return "This is a shallow clone, so plan first appearances on the default branch could not be read.";
    case "limit":
      return "The commit history search reached its limit, so older plans may appear under Start date unknown.";
    case "unavailable":
      return "Commit history could not be read, so plan first appearances are unknown.";
  }
}

export function staleReason(reason: "timeout" | "crash" | "error"): string {
  switch (reason) {
    case "timeout": return "timed out";
    case "crash": return "reader exited";
    case "error": return "read failed";
  }
}

/** The colors of a plan's state chip. */
export function stateTone(state: HubPlan["state"]): string {
  switch (state) {
    case "active": return "border-mint/60 text-mint";
    case "complete": return "border-edge-strong text-ink";
    case "proposed": return "border-amber/60 text-amber";
    case "superseded": return "border-edge text-dim";
    case null: return "border-edge text-dim";
  }
}
