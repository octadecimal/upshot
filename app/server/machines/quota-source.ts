import {
  snapshotDeadline, type SnapshotPublication, type SnapshotScope, WORKSPACE_VERSION,
} from "../../shared/receiver-workspace.ts";
import type { ReaderProvider } from "../../shared/quota.ts";
import type { ReaderStore } from "../quota/index.ts";
import type { Sender } from "./sender.ts";
import { approvedSnapshot, checkedPublication, type SnapshotAuthority } from "./workspace.ts";

type QuotaScope = Extract<SnapshotScope, { feed: "quota" }>;

/** Local mapping of the approved opaque pool and window to one reader. Never sent. */
export interface QuotaWindowSelection {
  provider: ReaderProvider;
  readerScope: string;
  poolId: string;
  window: string;
}

interface QuotaSource {
  peer: string;
  authority: SnapshotAuthority;
  select: (peer: string, scope: QuotaScope) => QuotaWindowSelection | undefined;
  readers: Pick<ReaderStore, "get">;
  sender: Pick<Sender, "publishWorkspace">;
  now: () => number;
}

/** Publishes one window from the reader store. Scheduling and withdrawal belong to the approval owner. */
export async function publishQuotaWindow(source: QuotaSource, scope: QuotaScope, signal?: AbortSignal): Promise<boolean> {
  function current() {
    if (signal?.aborted) return undefined;
    const approval = approvedSnapshot(source.authority, source.peer, scope);
    const selection = approval && source.select(source.peer, scope);
    if (!approval || !selection) return undefined;

    const { provider, readerScope, poolId } = selection;
    const record = source.readers.get(provider);
    if (record.state !== "on" || record.scope !== readerScope || record.provider !== provider) return undefined;

    const now = source.now();
    const result = observation(record, poolId, selection.window);
    if (!result || result.readAt < approval.readAfter || result.readAt > now) return undefined;
    const message = checkedPublication({ action: "workspace-update", version: WORKSPACE_VERSION, scope, sentAt: now, result });
    if (!message || (result.kind !== "failed" && snapshotDeadline(result, now, now) <= now)) return undefined;
    return { message, binding: JSON.stringify([provider, readerScope, poolId, selection.window, message.result]) };
  }

  try {
    const read = current();
    if (!read) return false;
    return await source.sender.publishWorkspace(read.message, signal, () => current()?.binding === read.binding);
  } catch {
    return false;
  }
}

function observation(record: ReturnType<ReaderStore["get"]>, poolId: string, window: string): SnapshotPublication["result"] | undefined {
  const { provider, problem, reading, triedAt } = record;
  if (problem !== null) {
    return triedAt !== null && triedAt > (reading?.observedAt ?? -1) ? { kind: "failed", readAt: triedAt } : undefined;
  }
  if (!reading) return undefined;
  const pools = reading.pools.filter(pool => pool.id === poolId);
  const windows = pools.length === 1 ? pools[0]?.windows.filter(row => row.window === window) : undefined;
  const observed = windows?.length === 1 ? windows[0] : undefined;
  if (!observed) return undefined;
  return { kind: "quota", readAt: reading.observedAt,
    reading: { provider, remainingPercent: observed.remaining, resetAt: observed.resetAt } };
}
