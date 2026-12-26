import type { AvailableHub, HubActivityItem, HubPlan } from "../../shared/hub.ts";
import type { HubItem, SuggestionChange } from "../../shared/hub-items.ts";
import type { HubThread, HubThreads } from "../../shared/hub-threads.ts";
import type { Slice } from "../../shared/project.ts";
import { threadOf } from "./same-session.ts";

/** A kept item, with the recent activity of the same work while its session records exist. */
export interface OneOff {
  item: HubItem;
  held: readonly HubActivityItem[];
  suggestion?: { plan: HubPlan; reasons: Reason[] } | undefined;
}

interface Evidence {
  origin?: AvailableHub["origin"];
  plans: readonly HubPlan[];
  slices: readonly Pick<Slice, "id" | "plan" | "ref" | "prs">[];
  partial: boolean;
  list: HubThreads | null;
}

type Reason = { slice: string; branch: string } | { slice: string; pull: number };

/** Only this commit's slices count. A pull number alone is not unique across repositories. */
function suggestionFor(item: HubItem, held: readonly HubActivityItem[], evidence: Evidence): OneOff["suggestion"] {
  const { list, plans, slices, partial, origin } = evidence;
  if (partial || item.plan !== null || item.declined === "all" || held.length === 0 || held.some((one) => one.notFound !== null)) return undefined;
  const branches = held.flatMap(({ branches = [] }) => branches);
  const rows = list?.state === "read" ? list.threads : [];
  const key = threadOf(sessionsOf(item, held), list, rows);
  const pulls = rows.find((one) => one.key === key)?.pulls ?? [];
  if (branches.length === 0 && pulls.length === 0) return undefined;
  const reasons: Reason[] = [];
  let name: string | undefined;
  for (const { id, plan, ref, prs } of slices) {
    const branch = branches.find((one) => one.split("/").at(-1) === ref.replace("/", "-"));
    const pull = pulls.find(({ host, repository, number }) => origin?.host === host && origin.repository === repository.toLowerCase()
      && prs.some((pr) => pr.number === number));
    if (branch === undefined && pull === undefined) continue;
    // Count competing plans before looking at which the person declined.
    if (name !== undefined && name !== plan) return undefined;
    name = plan;
    if (branch !== undefined) reasons.push({ slice: id, branch });
    if (pull !== undefined) reasons.push({ slice: id, pull: pull.number });
  }
  const plan = plans.find((one) => one.name === name);
  if (plan === undefined || item.declined?.includes(plan.name) === true) return undefined;
  return { plan, reasons };
}

function sessionsOf(item: HubItem, held: readonly HubActivityItem[]): string[] {
  return [...new Set([...item.sessions, ...held.flatMap(({ sessions = [] }) => sessions)])];
}

/**
 * Splits recent activity into what was kept and the rest. Activity is a kept item's by its ID, or by a session: a bare session
 * is the same work under another ID once the record that named it is gone. A title never counts.
 */
export function keptWork(items: readonly HubItem[], activity: readonly HubActivityItem[], evidence?: Evidence): { oneOffs: OneOff[]; rest: HubActivityItem[] } {
  const oneOffs = items.map((item): OneOff => {
    const held = heldBy(item, items, activity);
    return { item, held, ...evidence === undefined ? {} : { suggestion: suggestionFor(item, held, evidence) } };
  });
  const kept = new Set(oneOffs.flatMap(({ held }) => held));
  return { oneOffs, rest: activity.filter((one) => !kept.has(one)) };
}

/**
 * The item's activity by its ID, or else the one record that its sessions point to. With several such records, or one that
 * another kept item shares, nothing says whose it is, and the item holds nothing.
 */
function heldBy(item: HubItem, items: readonly HubItem[], activity: readonly HubActivityItem[]): readonly HubActivityItem[] {
  const named = activity.find((one) => one.id === item.id);
  if (named !== undefined) return [named];
  const shares = ({ sessions }: HubItem, one: HubActivityItem) => one.sessions?.some((session) => sessions.includes(session)) === true;
  const shared = activity.filter((one) => shares(item, one));
  const bare = shared.filter(({ role }) => role === "Session");
  const [only, ...others] = bare.length > 0 ? bare : item.type === "Session" ? shared : [];
  if (only === undefined || others.length > 0) return [];
  return items.some((other) => other !== item && shares(other, only)) ? [] : [only];
}

/** A choice about kept work. A removal is a forget that the person confirmed. */
export interface WorkChoice {
  action: "keep" | "forget" | "attach";
  /** The activity's ID to keep, or the item's to forget or to attach. */
  id: string;
  /** The plan to attach it to. Null detaches it. A keep without one attaches it to nothing. */
  plan?: string | null;
  /** The plan that the item was attached to when the choice was offered. Without one, none. */
  was?: string | null;
  suggestions?: SuggestionChange | undefined;
  /** The answer a forget would delete, which Undo gives back. */
  declined?: HubItem["declined"] | undefined;
  /** An Undo, which looks again at what is kept before it does anything. */
  isUndo?: boolean;
  isRemoval?: boolean;
}

/**
 * Whether a choice still does what it says. A keep needs the activity there and not kept. A forget needs the item kept, with
 * its activity still held, so that nothing is deleted for good without being asked. A removal needs session records that
 * could all be read. A forget and an attach need the item at the plan where the person saw it, or, for an attach, at the plan
 * that it names already.
 */
export function stillApplies(choice: WorkChoice, items: readonly HubItem[], activity: readonly HubActivityItem[], canRemove: boolean): boolean {
  const { oneOffs, rest } = keptWork(items, activity);
  if (choice.action === "keep") return rest.some(({ id }) => id === choice.id);
  const found = oneOffs.find(({ item }) => item.id === choice.id);
  if (found === undefined) return false;
  const { plan, declined } = found.item;
  const isWhereSeen = plan === (choice.was ?? null);
  if (choice.action === "attach") {
    const same = (answer: HubItem["declined"]) => JSON.stringify(declined) === JSON.stringify(answer);
    const { suggestions } = choice;
    return (isWhereSeen && (suggestions === undefined || same(suggestions.before))) ||
      (choice.isUndo !== true && plan === (choice.plan ?? null) && (suggestions === undefined || same(suggestions.after)));
  }
  if (!isWhereSeen || JSON.stringify(declined) !== JSON.stringify(choice.declined ?? null)) return false;
  return choice.isRemoval === true ? canRemove : found.held.length > 0;
}

/** The second line of each choice on a row with several pieces of work: the title and its type, and the date where those are equal. */
export function menuHints(work: readonly { title: string; type: string; startedAt: string | null }[], timeZone?: string): string[] {
  const hints = work.map(({ title, type }) => `${title} \u00b7 ${type}`);
  const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone });
  return work.map(({ startedAt }, index) => {
    const hint = hints[index] ?? "";
    if (hints.indexOf(hint) === hints.lastIndexOf(hint)) return hint;
    return `${hint} \u00b7 ${startedAt === null ? "start date unknown" : date.format(new Date(startedAt))}`;
  });
}

/** What each thread row stands for: activity that can be kept, and one-offs. */
export interface ThreadWork {
  activity: readonly HubActivityItem[];
  oneOffs: readonly OneOff[];
}

/** Which of the thread rows stands for which work, by the rule that hides activity behind a thread's row. */
export function threadWork(
  oneOffs: readonly OneOff[], activity: readonly HubActivityItem[], list: HubThreads | null, rows: readonly HubThread[],
): ReadonlyMap<string, ThreadWork> {
  const work = new Map<string, { activity: HubActivityItem[]; oneOffs: OneOff[] }>();
  const of = (thread: string) => {
    const found = work.get(thread) ?? { activity: [], oneOffs: [] };
    work.set(thread, found);
    return found;
  };
  for (const one of activity) {
    const thread = threadOf(one.sessions ?? [], list, rows);
    if (thread !== undefined) of(thread).activity.push(one);
  }
  for (const oneOff of oneOffs) {
    const sessions = sessionsOf(oneOff.item, oneOff.held);
    const thread = threadOf(sessions, list, rows);
    if (thread !== undefined) of(thread).oneOffs.push(oneOff);
  }
  return work;
}

/** The place of a work row, which stays the same while the work goes from recent activity to a one-off and back. */
export const workRow = (id: string) => `work:${id}`;
export const threadRow = (key: string) => `thread:${key}`;
