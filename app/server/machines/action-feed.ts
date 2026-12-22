import { createHash } from "node:crypto";

import { ACTION_BYTES, ACTION_FRESH_MS, ACTION_RATE } from "../../shared/human-action.ts";
import type { ActionObservation, ActionPublication } from "../../shared/receiver-workspace.ts";
import type { Inbox } from "../inbox/index.ts";
import { readActions } from "./open-questions.ts";
import { checkActionProject } from "./projects.ts";
import type { Sender } from "./sender.ts";
import type { SnapshotApprovals } from "./snapshot-approvals.ts";
import type { MachineStore } from "./state.ts";
import { approvedSnapshot, type SnapshotAuthority } from "./workspace.ts";

type Full = Extract<ActionObservation["result"], { kind: "full" }>;
export const actionDigest = (data: Full) => createHash("sha256").update(JSON.stringify(data)).digest("hex");
interface Schedule { due: number; original?: string; digest?: string; priority?: string }
const RENEW = 20_000;
const CHANGE_BUDGET = 96; // Leave openings available for confirmation under sustained edits.
const PRIORITY_BUDGET = 108;

interface Source {
  store: MachineStore;
  authority: Pick<SnapshotApprovals, "changesFor" | "actionApproval">;
  sender: Pick<Sender, "actionsReady" | "publishActions">;
  inbox: Pick<Inbox, "actionsFor" | "recordTransfers">;
  now: () => number;
}

export class ActionFeed {
  readonly #source: Source;
  readonly #schedule = new Map<string, Schedule>();
  readonly #attempts: number[] = [];
  readonly #tick: () => number;
  readonly #read: typeof readActions;
  readonly #verify: typeof checkActionProject;
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<void> | undefined;
  #closed = false;
  #dirty = true;

  constructor(source: Source, tick = () => performance.now(), read = readActions, verify = checkActionProject) {
    this.#source = source;
    this.#tick = tick;
    this.#read = read;
    this.#verify = verify;
  }

  start() {
    this.#timer ??= setInterval(() => { void this.poll(); }, 250).unref();
    void this.poll();
  }

  changed() {
    this.#dirty = true;
    void this.poll();
  }

  close() {
    this.#closed = true;
    clearInterval(this.#timer);
    return this.#running;
  }

  poll() {
    if (this.#closed) return Promise.resolve();
    return this.#running ??= this.#step().catch(() => undefined).finally(() => { this.#running = undefined; });
  }

  async #step() {
    const { store, authority, sender, now } = this.#source;
    const { peers, grants } = store.read();
    const peer = peers.find(row => row.role === "send" && !row.revoked);
    if (!peer || !sender.actionsReady(peer)) return;
    const tick = this.#tick();
    while (this.#attempts[0] !== undefined && this.#attempts[0] <= tick - ACTION_FRESH_MS) this.#attempts.shift();
    if (this.#attempts.length >= ACTION_RATE) return;
    const active = authority.changesFor(peer.key).flatMap(row => {
      const scope = row.selection?.scope;
      return row.confirmed && scope?.feed === "questions" ? [scope] : [];
    });
    const keys = new Set(active.map(scope => scope.generation));
    for (const key of this.#schedule.keys()) if (!keys.has(key)) this.#schedule.delete(key);
    const dirty = this.#dirty && this.#attempts.length < PRIORITY_BUDGET;
    if (dirty) this.#dirty = false;
    const due = active.map(scope => ({ scope, prior: this.#schedule.get(scope.generation) }))
      .filter(({ prior }) => dirty || prior === undefined || prior.due <= tick)
      .sort((a, b) => (a.prior?.due ?? 0) - (b.prior?.due ?? 0));
    if (!due.length) return;
    const observations: ActionObservation[] = [];
    const publication: ActionPublication = { action: "human-actions", version: 1, sentAt: now(), observations };
    const digests = new Map<string, Omit<Schedule, "due">>();
    const checks = new Map<string, boolean>();
    const projects = new Map<string, string>();
    const authorityView: SnapshotAuthority = { lookup: (key, scope) =>
      scope.feed === "questions" ? authority.actionApproval(key, scope) : undefined };
    for (const { scope, prior } of due) {
      const observed = this.#read(scope, { ...this.#source, authority: authorityView });
      let result = observed.result;
      const periodic = prior === undefined || prior.due <= tick;
      let signatures: Omit<Schedule, "due"> = {};
      if (result.kind === "full") {
        const original = actionDigest(result);
        const priority = actionDigest({ kind: "full", gap: false, rows: result.rows.filter(row => row.state !== "open" || row.transfer !== undefined) });
        signatures = { original, digest: original, priority };
        if (!periodic && this.#attempts.length >= CHANGE_BUDGET && prior.priority === priority) {
          this.#dirty = true;
          continue;
        }
        if (prior?.original === original && prior.digest !== undefined) {
          if (!periodic) continue;
          observed.result = { kind: "renew", digest: prior.digest };
          signatures.digest = prior.digest;
        }
      }
      const grant = grants.find(row => row.id === scope.grant && row.peer === peer.key);
      if (grant) {
        const binding = JSON.stringify(grant.sender);
        const checked = checks.get(binding) ?? await this.#verify(store.home, grant.sender);
        checks.set(binding, checked);
        projects.set(scope.generation, grant.sender.id);
        if (!checked) {
          signatures = {};
          result = observed.result = { kind: "failed" };
        }
      }
      observations.push(observed);
      publication.sentAt = now();
      if (Buffer.byteLength(JSON.stringify(publication)) <= ACTION_BYTES) {
        digests.set(scope.generation, signatures);
        continue;
      }
      if (observations.length > 1) {
        observations.pop();
        this.#dirty ||= dirty;
        break;
      }
      if (result.kind !== "full") return;
      result.gap = true;
      while (Buffer.byteLength(JSON.stringify(publication)) > ACTION_BYTES) {
        const boundary = result.rows.findIndex(row => row.state !== "open" || row.transfer !== undefined);
        if (boundary > 1 && result.rows.length - boundary === 1) result.rows.splice(boundary - 1, 1);
        else result.rows.pop();
      }
      signatures.digest = actionDigest(result);
      digests.set(scope.generation, signatures);
      this.#dirty ||= dirty;
      break;
    }
    if (!observations.length) return;
    const ready = () => sender.actionsReady(peer)
      && observations.every(({ scope }) => approvedSnapshot(authorityView, peer.key, scope) !== undefined);
    this.#attempts.push(this.#tick());
    const receipts = await sender.publishActions(peer, publication, ready);
    for (const [index, { scope }] of observations.entries()) {
      const receipt = receipts?.[index];
      const accepted = receipt?.result === "accepted";
      this.#schedule.set(scope.generation, { due: tick + (accepted ? RENEW : 2_000), ...(accepted && digests.get(scope.generation)) });
      const project = projects.get(scope.generation);
      if (project && receipt?.transfers) this.#source.inbox.recordTransfers(project, receipt.transfers);
    }
  }
}
