import { randomUUID } from "node:crypto";

import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { SNAPSHOT_SCOPES, type SnapshotScope, snapshotScope } from "../../shared/receiver-workspace.ts";
import {
  SNAPSHOT_DISCLOSURE, type SnapshotOffer, snapshotOffer, type SnapshotOwnerAction, type SnapshotOwnerSettings,
  type SnapshotSelection, snapshotSelection, snapshotWithdrawal,
} from "../../shared/snapshot-consent.ts";
import { openRegistry } from "../library/index.ts";
import { checkProject } from "./projects.ts";
import { exact, liveBinding, livePeer, retire, SNAPSHOT_RECORD_LIMIT, type SnapshotRecord } from "./snapshot-records.ts";
import { type MachineStore, type Peer, requireRevision, revisionOf, SharingConflict, type State } from "./state.ts";
import { REPORT_CONSENT } from "./wire.ts";
import type { SnapshotApproval, SnapshotAuthority } from "./workspace.ts";

type Viewers = SnapshotOwnerSettings["eligibleViewers"];
type Compatibility = SnapshotOwnerSettings["compatibility"];
interface Options { now?: () => number; compatibility?: (peer: Peer) => Compatibility; viewers?: () => Viewers }

function rows(state: State) { return state.snapshots?.rows ?? []; }

function add(state: State, peer: string, offer: SnapshotOffer): SnapshotRecord {
  state.snapshots ??= { version: 1, rows: [] };
  if (state.snapshots.rows.length >= SNAPSHOT_RECORD_LIMIT) throw new Error("The approval record limit is full. Remove obsolete machine relationships.");
  const row = { peer, offer, selection: null, confirmed: null, retained: null, retired: null };
  state.snapshots.rows.push(row);
  return row;
}

function current(state: State, id: string, key?: string) {
  const row = rows(state).find(one => one.offer.id === id && (key === undefined || key === one.peer));
  if (!row || !livePeer(state, row)) throw new SharingConflict();
  return row;
}

function usable(state: State, row: SnapshotRecord) {
  return !row.retired && row.offer.disclosureVersion === SNAPSHOT_DISCLOSURE && liveBinding(state, row, row.selection?.scope);
}

function matchesOffer(offer: SnapshotOffer, scope: SnapshotScope) {
  const target = offer.target;
  if (scope.relationship !== offer.relationship || scope.disclosureVersion !== offer.disclosureVersion || scope.feed !== target.feed) return false;
  if (scope.feed === "quota" || target.feed === "quota") return scope.feed === "quota" && target.feed === "quota" && scope.window === target.window;
  return scope.grant === target.grant && scope.project === target.project
    && scope.senderGeneration === target.senderGeneration && scope.receiverGeneration === target.receiverGeneration;
}

function destinationKey(scope: SnapshotScope) {
  return scope.feed === "quota" ? JSON.stringify([scope.pool, scope.window]) : JSON.stringify([scope.feed, scope.project]);
}

function issue(scope: SnapshotScope, viewers: Viewers): SnapshotSelection {
  return snapshotSelection.parse({
    scope: { ...scope, generation: randomUUID(), audience: randomUUID(), approvalRevision: scope.approvalRevision + 1 },
    viewers: viewers.slice().sort((left, right) => left.id.localeCompare(right.id)),
  });
}

export class SnapshotApprovals implements SnapshotAuthority {
  readonly #store: MachineStore;
  readonly #side: SnapshotOwnerSettings["side"];
  readonly #now: () => number;
  readonly #compatibility: (peer: Peer) => Compatibility;
  readonly #viewers: () => Viewers;

  constructor(store: MachineStore, side: SnapshotOwnerSettings["side"], options: Options = {}) {
    this.#store = store;
    this.#side = side;
    this.#now = options.now ?? Date.now;
    this.#compatibility = options.compatibility ?? (() => "unavailable");
    this.#viewers = () => (options.viewers?.() ?? []).map(({ id, name }) => ({ id, name }));
  }

  terminalState() {
    const state = this.#store.read();
    return { revision: revisionOf(state), records: rows(state).flatMap(row => {
      const peer = livePeer(state, row);
      return peer?.role === this.#side ? [{ id: row.offer.id, feed: row.offer.target.feed, peer: peer.label,
        state: row.retired ? (row.retired.pending ? "withdrawal pending" : "off") : row.confirmed ? "active" : "pending" }] : [];
    }) };
  }

  settings(): SnapshotOwnerSettings {
    this.reconcileViewers();
    const state = this.#store.read();
    const target = state.peers.find(peer => !peer.revoked && peer.role === "send");
    const names = this.#side === "send" ? new Map(openRegistry(this.#store.home).list().map(project => [project.id, project.name]))
      : new Map(state.receiverProjects?.map(project => [project.id, project.label]));
    return {
      revision: revisionOf(state), side: this.#side,
      destination: target ? { name: target.label, origin: target.origin } : null,
      compatibility: target ? this.#compatibility(target) : "unavailable",
      eligibleViewers: this.#viewers(),
      projects: target ? state.grants.flatMap(grant => grant.peer === target.key && !grant.revoked && grant.receiver
        && grant.approval && grant.consentVersion === REPORT_CONSENT && names.has(grant.sender.id) ? [{
          grant: grant.id, name: names.get(grant.sender.id) ?? "Registered project",
          plans: grant.summaryPermission?.enabled === true && grant.summaryPermission.consentVersion === SUMMARY_CONSENT,
        }] : []) : [],
      records: rows(state).flatMap(row => {
        const peer = livePeer(state, row);
        if (peer?.role !== this.#side) return [];
        const compatibility = this.#compatibility(peer);
        const target = row.offer.target;
        const grant = target.feed === "quota" ? undefined : state.grants.find(grant => grant.id === target.grant);
        const project = this.#side === "send" ? grant?.sender.id : grant?.receiver?.id;
        return [{ offer: row.offer, peer: peer.label, source: target.feed === "quota" ? `${target.pool} / ${target.window}`
          : names.get(project ?? "") ?? "Project unavailable", selection: row.selection, compatibility,
        state: row.retired ? (row.retired.pending ? "withdrawal-pending" : "off")
          : row.offer.disclosureVersion !== SNAPSHOT_DISCLOSURE || compatibility === "incompatible" ? "incompatible"
            : row.confirmed ? "active" : row.selection && this.#side === "send" ? "confirmation-required" : "pending" }];
      }),
    };
  }

  change(action: SnapshotOwnerAction) {
    this.#store.change(state => {
      requireRevision(state, action.revision);
      if (action.action === "offer-project" || action.action === "offer-quota") {
        this.#offer(state, action);
        return;
      }
      const row = current(state, action.id);
      const peer = livePeer(state, row);
      if (peer?.role !== this.#side) throw new SharingConflict();
      if (action.action === "withdraw") {
        retire(row);
        return;
      }
      if (this.#compatibility(peer) !== "ready" || !usable(state, row)) throw new SharingConflict();
      if (action.action === "select" && peer.role === "receive") {
        this.#select(state, row, action);
        return;
      }
      if (action.action === "confirm" && peer.role === "send" && row.selection?.scope.generation === action.generation) {
        row.confirmed ??= { selection: row.selection, readAfter: this.#now() };
        return;
      }
      throw new SharingConflict();
    });
  }

  #offer(state: State, action: Extract<SnapshotOwnerAction, { action: "offer-project" | "offer-quota" }>) {
    const peer = state.peers.find(one => !one.revoked && one.role === "send");
    if (this.#side !== "send" || !peer || this.#compatibility(peer) !== "ready") throw new SharingConflict();
    let target: SnapshotOffer["target"];
    if (action.action === "offer-quota") target = { feed: "quota", pool: action.pool, window: action.window };
    else {
      const grant = state.grants.find(grant => grant.id === action.grant && grant.peer === peer.key);
      if (!grant?.receiver || checkProject(this.#store.home, grant.sender) !== "current") throw new SharingConflict();
      const project = { grant: grant.id, project: grant.receiver.id, senderGeneration: grant.sender.generation, receiverGeneration: grant.receiver.generation };
      target = action.feed === "plans" ? { ...project, feed: "plans", summaryRevision: grant.summaryPermission?.revision ?? 0 }
        : { ...project, feed: "questions" };
    }
    const offer = snapshotOffer.parse({ id: randomUUID(), relationship: peer.relationship, disclosureVersion: SNAPSHOT_DISCLOSURE, target });
    if (rows(state).some(row => row.peer === peer.key && !row.retired && exact(row.offer.target, offer.target))) return;
    this.#checkCapacity(state);
    const row = add(state, peer.key, offer);
    if (!usable(state, row)) throw new SharingConflict();
  }

  #checkCapacity(state: State) {
    if (rows(state).filter(row => !row.retired).length >= SNAPSHOT_SCOPES) throw new Error("Withdraw an existing snapshot permission before adding another.");
  }

  #select(state: State, row: SnapshotRecord, action: Extract<SnapshotOwnerAction, { action: "select" }>) {
    const target = row.offer.target;
    const eligible = this.#viewers();
    const viewers = eligible.filter(viewer => action.viewers.includes(viewer.id));
    if (!viewers.length || viewers.length !== action.viewers.length || (target.feed === "quota") !== (action.pool !== undefined)) throw new SharingConflict();
    const binding = { relationship: row.offer.relationship, disclosureVersion: SNAPSHOT_DISCLOSURE,
      approvalRevision: row.selection?.scope.approvalRevision ?? 0 };
    let draft;
    if (target.feed === "quota") draft = { ...target, pool: action.pool, ...binding };
    else {
      const { grant, project, senderGeneration, receiverGeneration, feed } = target;
      const projectScope = { ...binding, grant, project, senderGeneration, receiverGeneration, feed };
      const source = state.receiverProjects?.find(one => one.id === project)?.summarySource;
      draft = feed === "plans" ? { ...projectScope, sourceGeneration: source?.generation } : projectScope;
    }
    const next = snapshotSelection.parse({ scope: { ...draft, approvalRevision: binding.approvalRevision + 1,
      generation: randomUUID(), audience: randomUUID() }, viewers: viewers.sort((left, right) => left.id.localeCompare(right.id)) });
    const key = destinationKey(next.scope);
    const previous = rows(state).find(one => one.selection && destinationKey(one.selection.scope) === key);
    if ((previous?.selection?.scope.generation ?? null) !== action.previous) throw new SharingConflict();
    if (previous && previous !== row) retire(previous);
    // Moving a quota window between allowances also retires its copy under the old allowance.
    this.#replace(row, next, previous === row);
  }

  #replace(row: SnapshotRecord, next: SnapshotSelection, preserve: boolean) {
    const last = row.confirmed ?? row.retained;
    const oldViewers = row.selection?.viewers ?? [];
    row.retained = preserve && last && next.viewers.length < oldViewers.length
      && next.viewers.every(viewer => oldViewers.some(old => old.id === viewer.id)) ? last : null;
    row.selection = next;
    row.confirmed = null;
  }

  reconcileViewers(removed?: string) {
    if (this.#side !== "receive") return;
    const selected = rows(this.#store.read()).flatMap(row => row.selection?.viewers ?? []);
    if (!selected.length) return;
    const eligible = new Set(this.#viewers().filter(viewer => viewer.id !== removed).map(viewer => viewer.id));
    if (selected.every(viewer => eligible.has(viewer.id))) return;
    this.#store.change(state => {
      for (const row of rows(state)) {
        if (!row.selection) continue;
        const viewers = row.selection.viewers.filter(viewer => eligible.has(viewer.id));
        if (!viewers.length) retire(row);
        else if (viewers.length !== row.selection.viewers.length) this.#replace(row, issue(row.selection.scope, viewers), true);
      }
    });
  }

  // Call the peer methods only after the machine channel verifies the pinned key and relationship.
  receiveOffer(peer: string, input: unknown) {
    if (this.#side !== "receive") throw new SharingConflict();
    const offer = snapshotOffer.parse(input);
    this.#store.change(state => {
      const known = rows(state).find(row => row.offer.id === offer.id);
      if (known) {
        if (known.peer !== peer || !exact(known.offer, offer) || known.retired) throw new SharingConflict();
        return;
      }
      this.#checkCapacity(state);
      const row = add(state, peer, offer);
      if (livePeer(state, row)?.role !== "receive" || !liveBinding(state, row)) throw new SharingConflict();
    });
  }

  receiveSelection(peer: string, id: string, input: unknown) {
    if (this.#side !== "send") throw new SharingConflict();
    const selection = snapshotSelection.parse(input);
    this.#store.change(state => {
      const row = current(state, id, peer);
      if (!usable(state, row) || !matchesOffer(row.offer, selection.scope)) throw new SharingConflict();
      if (exact(row.selection, selection)) return;
      if (selection.scope.approvalRevision <= (row.selection?.scope.approvalRevision ?? 0)) throw new SharingConflict();
      this.#replace(row, selection, false);
    });
  }

  receiveConfirmation(peer: string, id: string, input: unknown) {
    if (this.#side !== "receive") throw new SharingConflict();
    const selection = snapshotSelection.parse(input);
    this.reconcileViewers();
    this.#store.change(state => {
      const row = current(state, id, peer);
      if (!usable(state, row) || !exact(row.selection, selection)) throw new SharingConflict();
      row.confirmed ??= { selection, readAfter: this.#now() };
    });
  }

  receiveWithdrawal(peer: string, input: unknown) {
    const { offer, token } = snapshotWithdrawal.parse(input);
    return this.#store.change(state => {
      const known = rows(state).find(row => row.offer.id === offer.id);
      if (!known && this.#side !== "receive") throw new SharingConflict();
      const row = known ?? add(state, peer, offer);
      if (row.peer !== peer || livePeer(state, row)?.role !== this.#side || !exact(row.offer, offer)) throw new SharingConflict();
      retire(row, token, false);
      return token;
    });
  }

  acknowledgeWithdrawal(peer: string, id: string, token: string) {
    this.#store.change(state => {
      const row = current(state, id, peer);
      if (row.retired?.token !== token) throw new SharingConflict();
      row.retired.pending = false;
    });
  }

  /** Durable outbound state for the authenticated negotiation driver. */
  changesFor(peer: string) {
    this.reconcileViewers();
    const state = this.#store.read();
    return rows(state).filter(row => row.peer === peer && livePeer(state, row)?.role === this.#side).map(row => ({
      offer: row.offer, selection: row.selection, confirmed: row.confirmed !== null,
      withdrawal: row.retired?.pending ? { offer: row.offer, token: row.retired.token } : null,
      retired: row.retired !== null,
    }));
  }

  #approval(state: State, row: SnapshotRecord, retained: boolean): SnapshotApproval | undefined {
    const peer = livePeer(state, row);
    const approval = retained ? row.retained : row.confirmed;
    if (!approval || peer?.role !== this.#side || this.#compatibility(peer) === "incompatible"
      || !usable(state, row) || !liveBinding(state, row, approval.selection.scope)) return;
    const { scope, viewers } = approval.selection;
    if (this.#side === "send" && scope.feed !== "quota") {
      const grant = state.grants.find(grant => grant.id === scope.grant);
      if (!grant || checkProject(this.#store.home, grant.sender) !== "current") return;
    }
    const eligible = this.#side === "receive" ? new Set(this.#viewers().map(viewer => viewer.id)) : undefined;
    const audience = viewers.filter(viewer => (!eligible || eligible.has(viewer.id))
      && (!retained || row.selection?.viewers.some(one => one.id === viewer.id)));
    return { scope, viewers: new Set(audience.map(viewer => viewer.id)), readAfter: approval.readAfter };
  }

  lookup(peer: string, scope: SnapshotScope) { return this.#lookup(peer, scope, false); }
  retained(peer: string, scope: SnapshotScope) { return this.#lookup(peer, scope, true); }

  #lookup(peer: string, input: SnapshotScope, retained: boolean) {
    const scope = snapshotScope.parse(input);
    const state = this.#store.read();
    const row = rows(state).find(row => row.peer === peer && exact((retained ? row.retained : row.confirmed)?.selection.scope, scope));
    return row ? this.#approval(state, row, retained) : undefined;
  }

  forViewer(viewer: string) {
    const state = this.#store.read();
    return rows(state).flatMap(row => {
      const approval = this.#approval(state, row, false);
      return approval?.viewers.has(viewer) ? [{ peer: row.peer, scope: approval.scope }] : [];
    });
  }
}
