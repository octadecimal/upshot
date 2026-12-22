import { randomUUID } from "node:crypto";

import { SNAPSHOT_BYTES, SNAPSHOT_SCOPES, SNAPSHOT_SKEW } from "../../shared/receiver-workspace.ts";
import {
  currentHistory, DEFAULT_HISTORY_PERMISSION, HISTORY_AGE, type HistoryCopy, type HistoryEvidence, type HistoryIndex,
  historyEvidence, type HistoryRecords, type HistoryResult, packHistory,
} from "../../shared/timeline-history.ts";
import type { Grant, State } from "./state.ts";
import { peerId } from "./state.ts";
import { type HistoryBinding, type HistoryPublication, historyPublication, REPORT_CONSENT, sameProject } from "./wire.ts";

export function historyBinding(grant: Grant): HistoryBinding | undefined {
  return grant.receiver && grant.approval && !grant.revoked && grant.consentVersion === REPORT_CONSENT
    ? { grant: grant.id, project: grant.sender, receiver: grant.receiver, approval: grant.approval }
    : undefined;
}

export function boundHistoryGrant(state: State, peer: string, binding: HistoryBinding): Grant | undefined {
  const grant = state.grants.find(one => one.id === binding.grant && one.peer === peer);
  const active = grant && historyBinding(grant);
  return active?.approval === binding.approval && sameProject(active.project, binding.project)
    && sameProject(active.receiver, binding.receiver) ? grant : undefined;
}

export function historySource(state: State, peer: string, relationship: string, binding: HistoryBinding) {
  const source = state.peers.find(one => one.key === peer && !one.revoked && one.role === "receive" && one.relationship === relationship);
  const project = state.receiverProjects?.find(one => sameProject(one, binding.receiver));
  const grant = boundHistoryGrant(state, peer, binding);
  return source && grant && project?.senders.includes(peerId(peer)) ? { grant, label: source.label } : undefined;
}

export function checkedHistory(input: unknown): HistoryPublication | undefined {
  const parsed = historyPublication.safeParse(input);
  return parsed.success && bytes(parsed.data) <= SNAPSHOT_BYTES ? parsed.data : undefined;
}

function bytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value));
}

export type HistoryRead = {
  kind: "history"; readAt: number; evidence: readonly HistoryEvidence[]; missing: number; rejected: number;
  omittedGroups?: number; omittedEvents?: number;
} | Extract<HistoryResult, { kind: "failed" }>;

/** Fit whole attempts into the same single-publication budget as other workspace feeds. */
export function fitHistory(
  header: Omit<HistoryPublication, "result">, read: HistoryRead,
): HistoryPublication | undefined {
  if (read.kind === "failed") return checkedHistory({ ...header, result: read });
  const { missing, readAt, omittedGroups = 0, omittedEvents = 0 } = read;
  const attempts = new Set<string>();
  let rejected = read.rejected;
  const rows = read.evidence.flatMap<HistoryEvidence>(value => {
    const parsed = historyEvidence.safeParse(value);
    if (!parsed.success || attempts.has(parsed.data.attempt) ||
      parsed.data.events.some(item => (item[0] === "sample" ? item[2] : item[1]) > read.readAt)) {
      rejected++;
      return [];
    }
    attempts.add(parsed.data.attempt);
    return [{ ...parsed.data, events: parsed.data.events.toSorted((a, b) => a[1] - b[1]) }];
  });
  const active = rows.flatMap(row => {
    const clipped = currentHistory(packHistory([row], { missing: 0, rejected: 0, omittedGroups: 0, omittedEvents: 0 }), read.readAt);
    const events = clipped.groups[0]?.[6];
    return events ? [{ ...row, events }] : [];
  });
  const latest = (row: HistoryEvidence) => Math.max(...row.events.map(item => item[0] === "sample" ? item[2] : item[1]));
  active.sort((a, b) => latest(b) - latest(a) || a.attempt.localeCompare(b.attempt));
  const totalEvents = active.reduce((n, row) => n + row.events.length, 0);
  function message(included: readonly HistoryEvidence[]): HistoryPublication {
    const records = packHistory(included, { missing, rejected, omittedGroups: omittedGroups + active.length - included.length,
      omittedEvents: omittedEvents + totalEvents - included.reduce((n, row) => n + row.events.length, 0) });
    return { ...header, result: { kind: "history", readAt, records } };
  }
  // A group that cannot fit by itself must not displace every smaller group behind it.
  const eligible = active.filter(row => bytes(message([row])) <= SNAPSHOT_BYTES);
  let lo = 0, hi = Math.min(1024, eligible.length);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (bytes(message(eligible.slice(0, mid))) <= SNAPSHOT_BYTES) lo = mid;
    else hi = mid - 1;
  }
  return checkedHistory(message(eligible.slice(0, lo)));
}

interface Entry {
  peer: string; relationship: string; binding: HistoryBinding; permission: number; id: string;
  observed: number; copy: Omit<HistoryCopy, "now">; offset: number;
}

export class ReceiverHistory {
  readonly #copies = new Map<string, Entry>();
  readonly #expired = new Map<string, Pick<Entry, "peer" | "relationship" | "binding" | "permission">>();
  #readAfter: number;
  readonly #wall: () => number;
  readonly #tick: () => number;
  #clock: { wall: number; tick: number };

  constructor(wall: () => number, tick: () => number) {
    this.#wall = wall;
    this.#tick = tick;
    this.#readAfter = wall();
    this.#clock = { wall: this.#readAfter, tick: tick() };
  }

  #now(): number {
    const tick = this.#tick();
    const wall = Math.max(this.#wall(), this.#clock.wall + Math.max(0, tick - this.#clock.tick));
    this.#clock = { wall, tick };
    return Math.floor(wall);
  }

  clear(): void {
    this.#copies.clear();
    this.#expired.clear();
    this.#readAfter = this.#wall();
  }

  get size(): number { return this.#copies.size; }

  prune(state: State): void {
    const now = this.#now();
    for (const [key, entry] of this.#expired) if (!this.#allowed(state, entry)) this.#expired.delete(key);
    for (const [key, entry] of this.#copies) {
      const source = this.#allowed(state, entry);
      if (!source) {
        this.#copies.delete(key);
        continue;
      }
      if (entry.observed + HISTORY_AGE <= now || entry.copy.scope.expiresAt <= now) {
        const { peer, relationship, binding, permission } = entry;
        this.#expired.set(key, { peer, relationship, binding, permission });
        this.#copies.delete(key);
        continue;
      }
      const copy = entry.copy;
      const records = currentHistory(copy.records, now, entry.offset);
      if (copy.records.groups.length && records.groups.length === 0) {
        const { peer, relationship, binding, permission } = entry;
        this.#expired.set(key, { peer, relationship, binding, permission });
      }
      entry.copy = { records, scope: { ...copy.scope, source: source.label, coverage: records.coverage,
        revision: eventCount(records) === eventCount(copy.records) ? copy.scope.revision : randomUUID() } };
    }
  }

  #allowed(state: State, entry: Pick<Entry, "peer" | "relationship" | "binding" | "permission">) {
    const source = historySource(state, entry.peer, entry.relationship, entry.binding);
    const permission = source?.grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
    return permission.enabled && permission.revision === entry.permission ? source : undefined;
  }

  accept(state: State, peer: string, relationship: string, input: unknown, occupied: number) {
    const received = this.#wall();
    this.prune(state);
    const message = checkedHistory(input);
    const now = this.#now();
    if (!message) return "workspace-denied";
    const { sentAt, result } = message;
    const source = historySource(state, peer, relationship, message);
    const permission = source?.grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
    const offset = Math.min(0, received - sentAt);
    const expiresAt = result.readAt + offset + HISTORY_AGE;
    if (!source || !permission.enabled || !message.permission.enabled || message.permission.revision !== permission.revision ||
      Math.abs(received - sentAt) > SNAPSHOT_SKEW || result.readAt < this.#readAfter || expiresAt <= now) return "workspace-denied";
    const previous = this.#copies.get(message.grant);
    if (previous && result.readAt <= previous.observed) return "workspace-denied";
    if (result.kind === "failed") {
      if (previous) this.#copies.set(message.grant, { ...previous, observed: result.readAt,
        copy: { ...previous.copy, scope: { ...previous.copy.scope, refresh: "stale" } } });
      return "accepted";
    }
    if (!previous && this.size + occupied >= SNAPSHOT_SCOPES) return "workspace-capacity";
    const id = previous?.id ?? randomUUID();
    const { grant, project, receiver, approval } = message;
    // A later receipt of the same evidence cannot extend its deadline.
    const evidenceOffset = Math.min(previous?.offset ?? offset, offset);
    const records = currentHistory(result.records, now, evidenceOffset);
    const prior = previous?.copy;
    const unchanged = prior && JSON.stringify(prior.records) === JSON.stringify(records);
    const copy = { scope: { scope: id, revision: unchanged ? prior.scope.revision : randomUUID(),
      project: receiver.id, source: source.label, readAt: result.readAt, expiresAt, evidenceOffset,
      refresh: "ok" as const, coverage: records.coverage }, records };
    this.#copies.set(grant, { peer, relationship, binding: { grant, project, receiver, approval }, permission: permission.revision,
      id, observed: result.readAt, offset: evidenceOffset, copy });
    this.#expired.delete(grant);
    return "accepted";
  }

  index(state: State, details = false): HistoryIndex {
    this.prune(state);
    const now = this.#now();
    const scopes = [...this.#copies.values()].map(entry => entry.copy.scope);
    if (!details) return { now, scopes };
    const sources = state.grants.flatMap<NonNullable<HistoryIndex["sources"]>[number]>(grant => {
      const binding = historyBinding(grant);
      const peer = state.peers.find(one => one.key === grant.peer && !one.revoked && one.role === "receive");
      if (!binding || !peer || !historySource(state, peer.key, peer.relationship, binding)) return [];
      const enabled = (grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION).enabled;
      const copy = this.#copies.get(grant.id);
      return [{ project: binding.receiver.id, source: peer.label, liveSource: grant.id, scope: copy?.id ?? null,
        state: !enabled ? "off" : this.#expired.has(grant.id) ? "expired" : copy ? "available" : "waiting" }];
    });
    return { now, scopes, sources };
  }

  copy(state: State, scope: string, revision: string): HistoryCopy | null {
    this.prune(state);
    const entry = [...this.#copies.values()].find(one => one.id === scope);
    return entry?.copy.scope.revision === revision ? { now: this.#now(), ...entry.copy } : null;
  }
}

function eventCount(records: HistoryRecords): number {
  return records.groups.reduce((n, row) => n + row[6].length, 0);
}
