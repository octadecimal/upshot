/**
 * When a task's work shows that a slice stopped being queued: at its verified start, or null when it shows none.
 * A `queued` report ends at the first such moment after it. The Timeline and `upshot hub status` share this rule.
 */
export function queuedStop(state: string, startedAt: number | null, lastAt: number | null): number | null {
  if (state === "reserved" || state === "pending") return null;
  return startedAt ?? (state === "started" || state === "failed" || state === "cancelled" ? lastAt : null);
}
