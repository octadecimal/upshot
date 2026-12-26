import type { HubActivityItem } from "../../shared/hub.ts";
import type { HubThread, HubThreads } from "../../shared/hub-threads.ts";

/**
 * The thread whose row stands for work of these sessions: exactly one listed thread is theirs, and it has a row. `rows` can
 * hold more than the list, because a thread with a draft keeps its row.
 */
export function threadOf(sessions: readonly string[], list: HubThreads | null, rows: readonly HubThread[]): string | undefined {
  if (list?.state !== "read") return undefined;
  const isShown = (session: string) => rows.some(({ key }) => key === session);
  const listed = new Set([...list.moreThreads ?? [], ...sessions.filter(isShown)]);
  const [only, ...others] = sessions.filter((session) => listed.has(session));
  return only !== undefined && others.length === 0 && isShown(only) ? only : undefined;
}

/**
 * The activity that needs a row of its own beside the thread rows. An item whose sessions match exactly one listed thread is
 * that thread, so the thread's row stands for both. With no match, several, or a match that has no row, both stay.
 */
export function withoutThreadRows(activity: readonly HubActivityItem[], list: HubThreads | null, rows: readonly HubThread[]): readonly HubActivityItem[] {
  if (list?.state !== "read") return activity;
  return activity.filter(({ sessions = [] }) => threadOf(sessions, list, rows) === undefined);
}
