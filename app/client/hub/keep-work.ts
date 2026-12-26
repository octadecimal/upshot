import type { HubActivityItem } from "../../shared/hub.ts";
import type { HubItem } from "../../shared/hub-items.ts";
import type { HubThread, HubThreads } from "../../shared/hub-threads.ts";
import { threadOf } from "./same-session.ts";

/** A kept item, with the recent activity of the same work while its session records exist. */
export interface OneOff {
  item: HubItem;
  held: readonly HubActivityItem[];
}

/**
 * Splits recent activity into what was kept and the rest. Activity is a kept item's by its ID, or by a session: a bare session
 * is the same work under another ID once the record that named it is gone. A title never counts.
 */
export function keptWork(items: readonly HubItem[], activity: readonly HubActivityItem[]): { oneOffs: OneOff[]; rest: HubActivityItem[] } {
  const oneOffs = items.map((item): OneOff => ({ item, held: heldBy(item, activity) }));
  const kept = new Set(oneOffs.flatMap(({ held }) => held));
  return { oneOffs, rest: activity.filter((one) => !kept.has(one)) };
}

function heldBy({ id, type, sessions }: HubItem, activity: readonly HubActivityItem[]): readonly HubActivityItem[] {
  const named = activity.find((one) => one.id === id);
  if (named !== undefined) return [named];
  const shared = activity.filter((one) => one.sessions?.some((session) => sessions.includes(session)) === true);
  const bare = shared.filter(({ role }) => role === "Session");
  if (bare.length > 0) return bare;
  return type === "Session" && shared.length === 1 ? shared : [];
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
    const sessions = [...new Set([...oneOff.item.sessions, ...oneOff.held.flatMap(({ sessions: own = [] }) => own)])];
    const thread = threadOf(sessions, list, rows);
    if (thread !== undefined) of(thread).oneOffs.push(oneOff);
  }
  return work;
}

/** The place of a work row, which stays the same while the work goes from recent activity to a one-off and back. */
export const workRow = (id: string) => `work:${id}`;
export const threadRow = (key: string) => `thread:${key}`;
