import { createHash } from "node:crypto";

import { windowName } from "../../shared/quota.ts";
import type { SnapshotScope } from "../../shared/receiver-workspace.ts";
import { type QuestionOverflow, snapshotWindow } from "../../shared/snapshot-consent.ts";
import type { Inbox } from "../inbox/index.ts";
import type { ReaderStore } from "../quota/index.ts";
import { publishOpenQuestions } from "./open-questions.ts";
import { publishQuotaWindow } from "./quota-source.ts";
import type { Sender } from "./sender.ts";
import type { SnapshotApprovals } from "./snapshot-approvals.ts";
import type { MachineStore } from "./state.ts";
import { DECISIONS_PER_REQUEST } from "./wire.ts";

const TICK = 2_500;
const REFRESH = 20_000;

export function quotaWindows(readers: ReaderStore) {
  return readers.list().flatMap(({ provider, state, scope, reading }) => {
    if (state !== "on" || scope === null || !reading) return [];
    return (reading.shareWindows ?? []).flatMap(({ pool: poolId, window: localWindow, generation }) => {
      const pools = reading.pools.filter(pool => pool.id === poolId);
      const pool = pools.length === 1 ? pools[0] : undefined;
      const window = snapshotWindow.safeParse(windowName(localWindow === "5h" ? "five_hour" : localWindow));
      if (!window.success || pool?.windows.filter(row => row.window === localWindow).length !== 1) return [];
      const opaque = createHash("sha256").update(generation).digest("hex");
      return [{ pool: opaque, window: window.data, label: `${provider} · ${pool.name} · ${localWindow}`.slice(0, 160).toWellFormed(),
        local: { provider, readerScope: scope, poolId, window: localWindow } }];
    });
  });
}

interface Options {
  store: MachineStore;
  approvals: SnapshotApprovals;
  sender: Sender;
  inbox: Inbox;
  readers: ReaderStore;
  now: () => number;
  tick?: () => number;
}

/** One running operation per source. Diagnostic state is local and bound to the active approval. */
export class SnapshotFeeds {
  readonly #options: Options;
  readonly #tick: () => number;
  readonly #due = new Map<string, { feed: SnapshotScope["feed"]; at: number }>();
  readonly #questionOverflows = new Map<string, QuestionOverflow>();
  #running: Promise<void> | undefined;
  #timer: NodeJS.Timeout | undefined;
  #closed = false;
  #relationship: string | undefined;
  #withdrawal: string | undefined;
  #nextDecision = 0;
  #cursor = 0;

  constructor(options: Options) {
    this.#options = options;
    this.#tick = options.tick ?? (() => performance.now());
  }

  start() {
    this.#timer ??= setInterval(() => { void this.poll(); }, TICK).unref();
    void this.poll();
  }

  changed(feed?: SnapshotScope["feed"]) {
    const at = this.#tick();
    for (const due of this.#due.values()) if (!feed || due.feed === feed) due.at = Math.min(at, due.at);
    if (!feed) this.#nextDecision = 0;
  }

  questionOverflow(generation: string) { return this.#questionOverflows.get(generation); }

  poll() {
    if (this.#closed) return Promise.resolve();
    return this.#running ??= this.#step().catch(() => undefined).finally(() => { this.#running = undefined; });
  }

  close() {
    this.#closed = true;
    clearInterval(this.#timer);
    return this.#running;
  }

  async #step() {
    const { store, approvals, sender, inbox, readers, now } = this.#options;
    approvals.retireMissingQuota();
    const peer = store.read().peers.find(one => one.role === "send" && !one.revoked);
    if (!peer) {
      this.#questionOverflows.clear();
      return;
    }
    if (this.#relationship !== peer.relationship) {
      this.#relationship = peer.relationship;
      this.#cursor = this.#nextDecision = 0;
      this.#withdrawal = undefined;
      this.#due.clear();
      this.#questionOverflows.clear();
    }
    const changes = approvals.changesFor(peer.key);
    const active = changes.flatMap(row => {
      const scope = row.selection?.scope;
      return row.confirmed && scope ? [{ id: row.offer.id, scope, target: row.offer.target }] : [];
    });
    const ids = new Set(active.map(row => row.id));
    for (const id of this.#due.keys()) if (!ids.has(id)) this.#due.delete(id);
    for (const generation of this.#questionOverflows.keys()) {
      if (!active.some(row => row.scope.generation === generation)) this.#questionOverflows.delete(generation);
    }
    const at = this.#tick();
    const eligible = active.map(row => ({ ...row, due: this.#due.get(row.id)?.at ?? 0 }))
      .filter(row => row.due <= at).sort((left, right) => left.due - right.due);
    const next = eligible[0];
    const withdrawal = changes.find(row => row.withdrawal);
    if (withdrawal && this.#withdrawal !== withdrawal.offer.id) this.#nextDecision = 0;
    this.#withdrawal = withdrawal?.offer.id;
    if (at >= this.#nextDecision) {
      const decisions = changes.filter(row => !row.retired);
      const batch = withdrawal ? [withdrawal] : [];
      for (let i = 0; i < Math.min(decisions.length, DECISIONS_PER_REQUEST - batch.length); i++) {
        const row = decisions[(this.#cursor + i) % decisions.length];
        if (row) batch.push(row);
      }
      this.#cursor += batch.filter(row => !row.retired).length;
      const ready = await sender.syncWorkspaceDecisions(peer, batch.map(row => ({
        offer: row.offer, confirmation: row.confirmed ? row.selection?.scope.generation ?? null : null,
        withdrawal: row.withdrawal?.token ?? null,
      })), approvals);
      this.#nextDecision = this.#tick() + (!ready || batch.length === 0 ? REFRESH : next ? 2 * TICK : TICK);
      return;
    }
    if (!next || sender.workspaceCompatibility(peer.relationship) !== "ready") return;
    const { id, scope, target } = next;
    this.#due.set(id, { feed: scope.feed, at: at + REFRESH });
    switch (scope.feed) {
      case "plans":
        await sender.publishPlanSummary(scope);
        break;
      case "questions":
        await publishOpenQuestions(scope, { store, sender, inbox, authority: approvals, now, diagnose: problem => {
          if (problem) this.#questionOverflows.set(scope.generation, problem);
          else this.#questionOverflows.delete(scope.generation);
        } });
        break;
      case "quota":
        if (target.feed === "quota") await publishQuotaWindow({
          peer: peer.key, authority: approvals,
          select: () => quotaWindows(readers).find(row => row.pool === target.pool && row.window === target.window)?.local,
          readers, sender, now,
        }, scope);
    }
  }
}
