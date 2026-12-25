import type { HubActivityItem } from "../../shared/hub.ts";
import type { HubThread, HubThreads } from "../../shared/hub-threads.ts";

/**
 * The activity that needs a row of its own beside the thread rows. An item whose sessions match exactly one listed thread is
 * that thread, so the thread's row stands for both. With no match, several, or a match that has no row, both stay. `rows` can hold
 * more than the list, because a thread with a draft keeps its row.
 */
export function withoutThreadRows(activity: readonly HubActivityItem[], list: HubThreads | null, rows: readonly HubThread[]): readonly HubActivityItem[] {
  if (list?.state !== "read") return activity;
  const shown = new Set(rows.map(({ key }) => key));
  const listed = new Set([...shown, ...list.moreThreads ?? []]);
  return activity.filter(({ sessions = [] }) => {
    const [only, ...others] = sessions.filter((session) => listed.has(session));
    return only === undefined || others.length > 0 || !shown.has(only);
  });
}
