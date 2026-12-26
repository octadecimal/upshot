import { setImmediate } from "node:timers/promises";

import { defaultDetail, type DetailStatus } from "../../shared/plan-detail.ts";
import { SUMMARY_CONSENT, SUMMARY_LIFETIME } from "../../shared/plan-summary.ts";
import { SNAPSHOT_BYTES } from "../../shared/receiver-workspace.ts";
import { readDetail } from "./detail-source.ts";
import { historyBinding } from "./history.ts";
import { checkProject, refreshProject } from "./projects.ts";
import type { MachineStore, Peer, State } from "./state.ts";
import { type DetailMessage, detailMessage } from "./wire.ts";
import { approvedSnapshot, type SnapshotAuthority } from "./workspace.ts";

type Send = (peer: Peer, message: DetailMessage, ready: () => boolean) => Promise<{
  status: string; generation?: string | null; revision?: string | number | null;
}>;

function targets(state: State, peer: Peer) {
  if (!state.peers.some(one => one.key === peer.key && one.relationship === peer.relationship && one.origin === peer.origin
    && one.role === "send" && !one.revoked)) return [];
  return state.grants.flatMap(grant => {
    const binding = historyBinding(grant);
    const summary = grant.summaryPermission;
    if (!binding || grant.peer !== peer.key || !summary?.enabled || summary.consentVersion !== SUMMARY_CONSENT) return [];
    const permission = state.details?.[grant.sender.id] ?? defaultDetail;
    return [{ action: "plan-detail" as const, version: 1 as const, relationship: peer.relationship,
      ...binding, summaryRevision: summary.revision, permission }];
  });
}
interface Schedule { due: number; status: DetailStatus; binding: string; lastSaved?: string | null; blocked?: number }

/** Sending installations have exactly one active receiver. This lane never waits on workspace publication. */
export class DetailFeed {
  readonly #store: MachineStore;
  readonly #now: () => number;
  readonly #send: Send;
  readonly #source: { current: typeof checkProject; read: typeof readDetail };
  readonly #authority: SnapshotAuthority | undefined;
  readonly #schedule = new Map<string, Schedule>();
  readonly #openings: { at: number; part: boolean }[] = [];
  #running: Promise<void> | undefined;
  #timer: NodeJS.Timeout | undefined;
  #peer: Peer | undefined;
  #closed = false;
  #backoff = 0;

  constructor(store: MachineStore, now: () => number, send: Send, authority?: SnapshotAuthority,
    source = { current: checkProject, read: readDetail }) {
    this.#source = source;
    this.#store = store;
    this.#now = now;
    this.#send = send;
    this.#authority = authority;
  }

  start() {
    this.#timer ??= setInterval(() => { void this.poll(); }, 1_500).unref();
  }

  close() {
    this.#closed = true;
    clearInterval(this.#timer);
    return this.#running;
  }

  negotiate(peer: Peer, enabled: boolean) {
    if (peer.relationship !== this.#peer?.relationship || !enabled) this.#schedule.clear();
    this.#peer = enabled ? peer : undefined;
  }

  status(id: string): DetailStatus {
    return this.#schedule.get(id)?.status ?? (this.#peer ? "waiting" : "incompatible");
  }

  changed() { if (this.#timer) void this.poll(); }

  poll() {
    if (this.#closed || !this.#peer) return Promise.resolve();
    return this.#running ??= this.#step(this.#peer).catch(() => {
      this.#backoff = this.#now() + 5_000;
    }).finally(() => { this.#running = undefined; });
  }

  #queue(peer: Peer) {
    const rows = targets(this.#store.read(), peer);
    for (const id of this.#schedule.keys()) if (!rows.some(row => row.grant === id)) this.#schedule.delete(id);
    return rows.map(target => {
      const binding = JSON.stringify(target);
      let item = this.#schedule.get(target.grant);
      if (item?.binding !== binding) {
        item = { binding, due: 0, status: target.permission.enabled ? "waiting" : "pending" };
        this.#schedule.set(target.grant, item);
      }
      return { target, item };
    }).filter(row => row.item.due <= this.#now()).sort((a, b) =>
      Number(a.target.permission.enabled) - Number(b.target.permission.enabled)
      || (a.item.blocked ?? Infinity) - (b.item.blocked ?? Infinity) || a.item.due - b.item.due);
  }

  #room(parts: number) {
    while (this.#openings.length && (this.#openings[0]?.at ?? 0) <= this.#now() - 60_000) this.#openings.shift();
    return this.#openings.length + (parts || 1) <= 192 && (!parts || this.#openings.filter(row => row.part).length + parts <= 128);
  }

  async #exchange(peer: Peer, message: DetailMessage, ready: () => boolean) {
    const part = message.kind === "part";
    if (!this.#room(Number(part)) || !ready() || Buffer.byteLength(JSON.stringify(message)) > SNAPSHOT_BYTES) throw new Error("Detail delayed");
    this.#openings.push({ at: this.#now(), part });
    return this.#send(peer, detailMessage.parse(message), ready);
  }

  async #step(peer: Peer) {
    const row = this.#queue(peer)[0];
    // Keep an opening for every project withdrawal even when all projects are due.
    if (!row || !this.#room(0) || (row.target.permission.enabled && (this.#now() < this.#backoff || this.#openings.length >= 175))) return;
    const { target, item } = row;
    const ready = () => !this.#closed && this.#peer?.relationship === peer.relationship
      && targets(this.#store.read(), peer).some(one => JSON.stringify(one) === item.binding);
    // Retry a withdrawal on the next tick even if we lose the reply or abandon a previous hello.
    item.due = this.#now() + (target.permission.enabled ? 30_000 : 1_500);
    item.status = target.permission.enabled ? "delayed" : "pending";
    if (target.permission.enabled) {
      await refreshProject(this.#store.home, target.project);
      if (!ready()) return;
    }
    const answer = await this.#exchange(peer, { ...target, kind: "check" }, ready);
    if (answer.status !== "detail-selection" || !ready()) return;
    if (!target.permission.enabled) {
      this.#backoff = 0;
      item.status = "off";
      item.due = Infinity;
      return;
    }
    const generation = answer.generation;
    if (!generation) { item.status = "waiting"; return; }
    const state = this.#store.read();
    const readAt = this.#now();
    const saved = state.snapshots?.rows.flatMap(row => {
      const scope = row.confirmed?.selection.scope;
      if (scope?.feed !== "plans" || scope.grant !== target.grant || scope.sourceGeneration !== generation) return [];
      const approval = approvedSnapshot(this.#authority, peer.key, scope);
      return approval && readAt >= approval.readAfter ? [scope] : [];
    })[0] ?? null;
    const base = { ...target, generation, saved, readAt };
    const permitted = () => ready() && this.#now() < readAt + SUMMARY_LIFETIME
      && (saved === null || !!approvedSnapshot(this.#authority, peer.key, saved))
      && this.#source.current(this.#store.home, target.project) === "current";
    const fail = async (reason: "failed" | "too-large" | "delayed") => {
      item.status = reason;
      await this.#exchange(peer, { ...base, kind: "failed", reason, sentAt: this.#now() }, ready);
    };
    if (!permitted()) return fail("failed");
    const read = this.#source.read(this.#store.home, target.project.id);
    if (typeof read === "string") return fail(read);
    const { revision, parts } = read;
    const retention = saved?.generation ?? null;
    const renew = answer.revision === revision && item.lastSaved === retention;
    if (!this.#room(renew ? 0 : parts.length) || (!renew && this.#openings.length + parts.length > 176)) {
      item.blocked ??= readAt;
      const partWindow = this.#openings.filter(one => one.part);
      const releaseAt = partWindow[partWindow.length + parts.length - 129]?.at;
      item.due = Math.max(this.#now() + 5_000, (releaseAt ?? 0) + 60_000);
      return fail("delayed");
    }
    delete item.blocked;
    for (const [ordinal, data] of parts.entries()) {
      if (ordinal) {
        await setImmediate();
        // An owner withdrawal preempts queued data, including a different project's transfer.
        if (this.#queue(peer).some(row => !row.target.permission.enabled)) {
          item.due = this.#now() + 2_000;
          return;
        }
      }
      const common = { ...base, revision, sentAt: this.#now() };
      const result = await this.#exchange(peer, renew ? { ...common, kind: "renew" }
        : { ...common, kind: "part", data, ordinal, count: parts.length }, permitted);
      if (result.status !== "accepted") {
        delete item.lastSaved;
        item.status = result.status === "workspace-capacity" ? "capacity" : "delayed";
        item.due = this.#now() + 5_000;
        return;
      }
      if (renew) break;
    }
    item.lastSaved = retention;
    item.status = "current";
  }
}
