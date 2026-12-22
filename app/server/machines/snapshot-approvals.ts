import { randomUUID } from "node:crypto";

import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { SNAPSHOT_SCOPES, type SnapshotScope, snapshotScope } from "../../shared/receiver-workspace.ts";
import {
  narrowerAudience, type QuestionOverflow, SNAPSHOT_DISCLOSURE, snapshotDestination, type SnapshotOffer, snapshotOffer, type SnapshotOwnerAction, type SnapshotOwnerSettings,
  type SnapshotSelection, snapshotSelection, snapshotWithdrawal,
} from "../../shared/snapshot-consent.ts";
import { openRegistry } from "../library/index.ts";
import { checkProject } from "./projects.ts";
import { type ConfirmedSnapshot, exact, liveBinding, livePeer, retire, SNAPSHOT_RECORD_LIMIT, type SnapshotRecord } from "./snapshot-records.ts";
import { type MachineStore, type Peer, requireRevision, revisionOf, SharingConflict, type State } from "./state.ts";
import { REPORT_CONSENT, type WorkspaceDecision, type WorkspaceDecisionAnswer } from "./wire.ts";
import type { SnapshotApproval, SnapshotAuthority } from "./workspace.ts";

type Viewers = SnapshotOwnerSettings["eligibleViewers"];
type Compatibility = SnapshotOwnerSettings["compatibility"];
type QuotaChoices = NonNullable<SnapshotOwnerSettings["quotaChoices"]>;
interface Options {
  now?: () => number;
  compatibility?: (peer: Peer) => Compatibility;
  viewers?: () => Viewers;
  quotaChoices?: (peer: Peer) => QuotaChoices;
  capacity?: (id: string) => boolean;
  questionOverflow?: (generation: string) => QuestionOverflow | undefined;
}

class SnapshotCapacity extends Error {}

function rows(state: State) { return state.snapshots?.rows ?? []; }

function add(state: State, peer: string, offer: SnapshotOffer): SnapshotRecord {
  state.snapshots ??= { version: 1, rows: [] };
  if (state.snapshots.rows.length >= SNAPSHOT_RECORD_LIMIT) throw new SnapshotCapacity("The approval record limit is full. Remove obsolete machine relationships.");
  const row: SnapshotRecord = { peer, offer, selection: null, confirmed: null, retained: [], retired: null };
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

function sameBinding(previous: SnapshotScope, next: SnapshotScope) {
  const { generation, audience, approvalRevision } = next;
  return exact({ ...previous, generation, audience, approvalRevision }, next);
}

function audienceIds(selection: SnapshotSelection) { return selection.viewers.map(viewer => viewer.id); }

function narrowedSelection(previous: SnapshotSelection, next: SnapshotSelection) {
  return sameBinding(previous.scope, next.scope)
    && next.scope.approvalRevision > previous.scope.approvalRevision
    && next.scope.generation !== previous.scope.generation && next.scope.audience !== previous.scope.audience
    && narrowerAudience(audienceIds(previous), audienceIds(next));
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
  readonly #quotaChoices: Options["quotaChoices"];
  readonly #capacity: Options["capacity"];
  readonly #questionOverflow: Options["questionOverflow"];

  constructor(store: MachineStore, side: SnapshotOwnerSettings["side"], options: Options = {}) {
    this.#store = store;
    this.#side = side;
    this.#now = options.now ?? Date.now;
    this.#compatibility = options.compatibility ?? (() => "unavailable");
    this.#viewers = () => (options.viewers?.() ?? []).map(({ id, name }) => ({ id, name }));
    this.#quotaChoices = options.quotaChoices;
    this.#capacity = options.capacity;
    this.#questionOverflow = options.questionOverflow;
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
      ...(this.#quotaChoices && { quotaChoices: target ? this.#quotaChoices(target) : [] }),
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
        const atCapacity = this.#capacity && (this.#capacity(row.offer.id) || (row.selection && this.#capacity(row.selection.scope.generation)));
        const questionOverflow = this.#side === "send" && row.confirmed && usable(state, row) && target.feed === "questions"
          ? this.#questionOverflow?.(row.confirmed.selection.scope.generation) : undefined;
        return [{ offer: row.offer, peer: peer.label, source: target.feed === "quota" ? `${target.pool} / ${target.window}`
          : names.get(project ?? "") ?? "Project unavailable", selection: row.selection, compatibility,
        ...(!row.retired && atCapacity && { capacity: true as const }),
        ...(questionOverflow && { questionOverflow }),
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
      if (this.#side === "send" && row.offer.target.feed === "quota" && !this.#hasQuota(peer, row.offer.target)) throw new SharingConflict();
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
    if (action.action === "offer-quota") {
      if (!this.#hasQuota(peer, action)) throw new SharingConflict();
      target = { feed: "quota", pool: action.pool, window: action.window };
    }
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

  #checkCapacity(state: State, historySlots = 0) {
    if (rows(state).filter(row => !row.retired).length + historySlots >= SNAPSHOT_SCOPES) throw new SnapshotCapacity("Withdraw an existing snapshot permission before adding another.");
  }

  #hasQuota(peer: Peer, target: { pool: string; window: string }) {
    return this.#quotaChoices?.(peer).some(choice => choice.pool === target.pool && choice.window === target.window) ?? true;
  }

  retireMissingQuota() {
    const choices = this.#quotaChoices;
    if (!choices || this.#side !== "send") return;
    const state = this.#store.read();
    const peer = state.peers.find(peer => peer.role === "send" && !peer.revoked);
    if (!peer) return;
    const quota = rows(state).filter(row => !row.retired && row.peer === peer.key && row.offer.target.feed === "quota");
    if (!quota.length) return;
    const available = choices(peer);
    const missing = new Set(quota.flatMap(({ offer }) => {
      const target = offer.target;
      return target.feed === "quota" && !available.some(row => row.pool === target.pool && row.window === target.window) ? [offer.id] : [];
    }));
    if (!missing.size) return;
    this.#store.change(state => {
      for (const row of rows(state)) if (missing.has(row.offer.id)) retire(row);
    });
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
    const key = snapshotDestination(next.scope);
    const previous = rows(state).find(one => one.selection && snapshotDestination(one.selection.scope) === key);
    if ((previous?.selection?.scope.generation ?? null) !== action.previous) throw new SharingConflict();
    if (previous && previous !== row) retire(previous);
    // Moving a quota window between allowances also retires its copy under the old allowance.
    this.#selectAudience(row, next);
  }

  #selectAudience(row: SnapshotRecord, next: SnapshotSelection) {
    const previous = row.selection;
    if (previous && sameBinding(previous.scope, next.scope) && exact(audienceIds(previous), audienceIds(next))) return;
    if (previous && narrowedSelection(previous, next)) {
      if (row.confirmed) row.retained.push(row.confirmed);
    } else row.retained = [];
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
        else if (viewers.length !== row.selection.viewers.length) this.#selectAudience(row, issue(row.selection.scope, viewers));
      }
    });
  }

  // Call the peer methods only after the machine channel verifies the pinned key and relationship.
  receiveOffer(peer: string, input: unknown, historySlots = 0) {
    if (this.#side !== "receive") throw new SharingConflict();
    const offer = snapshotOffer.parse(input);
    this.#store.change(state => {
      const known = rows(state).find(row => row.offer.id === offer.id);
      if (known) {
        if (known.peer !== peer || !exact(known.offer, offer) || known.retired) throw new SharingConflict();
        return;
      }
      this.#checkCapacity(state, historySlots);
      const row = add(state, peer, offer);
      if (livePeer(state, row)?.role !== "receive" || !liveBinding(state, row)) throw new SharingConflict();
    });
  }

  receiveSelection(peer: string, id: string, input: unknown) {
    if (this.#side !== "send") throw new SharingConflict();
    const selection = snapshotSelection.parse(input);
    this.#store.change(state => {
      const row = current(state, id, peer);
      if (livePeer(state, row)?.role !== "send" || !usable(state, row) || !matchesOffer(row.offer, selection.scope)) throw new SharingConflict();
      if (exact(row.selection, selection)) return;
      const previous = row.selection?.scope;
      if (previous && (selection.scope.approvalRevision <= previous.approvalRevision
        || selection.scope.generation === previous.generation || selection.scope.audience === previous.audience)) throw new SharingConflict();
      const approved = row.confirmed;
      const narrows = approved !== null && narrowedSelection(approved.selection, selection)
        && this.#approval(state, row, approved) !== undefined;
      row.selection = selection;
      row.retained = [];
      row.confirmed = narrows ? { selection, readAfter: this.#now() } : null;
    });
  }

  receiveConfirmation(peer: string, id: string, input: unknown) {
    if (this.#side !== "receive") throw new SharingConflict();
    const selection = snapshotSelection.parse(input);
    this.reconcileViewers();
    this.#store.change(state => {
      const row = current(state, id, peer);
      if (livePeer(state, row)?.role !== "receive" || !usable(state, row) || !exact(row.selection, selection)) throw new SharingConflict();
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
      // The source echoes a receiver withdrawal after durably retiring its offer.
      retire(row, token, this.#side === "send");
      if (this.#side === "receive" && row.retired) row.retired.pending = false;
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

  receiveDecision(peer: string, { offer, confirmation, withdrawal }: WorkspaceDecision, historySlots = 0, reportCapacity = false): WorkspaceDecisionAnswer {
    const id = offer.id;
    try {
      if (withdrawal) return { kind: "ack", id, token: this.receiveWithdrawal(peer, { offer, token: withdrawal }) };
      const prior = rows(this.#store.read()).find(row => row.offer.id === id && row.peer === peer && exact(row.offer, offer));
      if (prior?.retired) return { kind: "withdraw", id, token: prior.retired.token };
      if (offer.disclosureVersion !== SNAPSHOT_DISCLOSURE) return { kind: "ignored", id };
      // The stable offer and confirmation are already recorded on regular refreshes.
      if (!prior) this.receiveOffer(peer, offer, historySlots);
      const selection = rows(this.#store.read()).find(row => row.offer.id === id)?.selection ?? null;
      if (selection?.scope.generation === confirmation) this.receiveConfirmation(peer, id, selection);
      return { kind: "selection", id, selection };
    } catch (error) {
      if (error instanceof SnapshotCapacity) return { kind: reportCapacity ? "capacity" : "ignored", id };
      if (error instanceof SharingConflict) return { kind: "ignored", id };
      throw error;
    }
  }

  #approval(state: State, row: SnapshotRecord, approval: ConfirmedSnapshot | null, retained = false,
    eligible: ReadonlySet<string> | undefined = this.#eligibleViewers(), checkLocal = true): SnapshotApproval | undefined {
    const peer = livePeer(state, row);
    if (!approval || peer?.role !== this.#side || this.#compatibility(peer) === "incompatible"
      || !usable(state, row) || !liveBinding(state, row, approval.selection.scope)) return;
    if (this.#side === "send" && row.offer.target.feed === "quota" && !this.#hasQuota(peer, row.offer.target)) return;
    const { scope, viewers } = approval.selection;
    if (checkLocal && this.#side === "send" && scope.feed !== "quota") {
      const grant = state.grants.find(grant => grant.id === scope.grant);
      if (!grant || checkProject(this.#store.home, grant.sender) !== "current") return;
    }
    const audience = viewers.filter(viewer => (!eligible || eligible.has(viewer.id))
      && (!retained || row.selection?.viewers.some(one => one.id === viewer.id)));
    return { scope, viewers: new Set(audience.map(viewer => viewer.id)), readAfter: approval.readAfter };
  }

  lookup(peer: string, scope: SnapshotScope) { return this.#lookup(peer, scope, false); }
  /** The action lane verifies the selected project separately with bounded asynchronous Git reads. */
  actionApproval(peer: string, scope: Extract<SnapshotScope, { feed: "questions" }>) {
    return this.#lookup(peer, scope, false, this.#store.read(), undefined, false);
  }
  retained(peer: string, scope: SnapshotScope) { return this.#lookup(peer, scope, true); }

  #eligibleViewers() {
    return this.#side === "receive" ? new Set(this.#viewers().map(viewer => viewer.id)) : undefined;
  }

  /** Used only inside one synchronous receiver operation, before any further state changes. */
  forState(state: State): SnapshotAuthority {
    const eligible = this.#eligibleViewers();
    return {
      lookup: (peer, scope) => this.#lookup(peer, scope, false, state, eligible),
      retained: (peer, scope) => this.#lookup(peer, scope, true, state, eligible),
      forViewer: viewer => this.#forViewer(viewer, state, eligible),
    };
  }

  #lookup(peer: string, input: SnapshotScope, retained: boolean, state = this.#store.read(), eligible = this.#eligibleViewers(), checkLocal = true) {
    const scope = snapshotScope.parse(input);
    for (const row of rows(state)) {
      if (row.peer !== peer) continue;
      const approvals = retained ? row.retained : [row.confirmed];
      const approval = approvals.find(approval => exact(approval?.selection.scope, scope));
      if (approval) return this.#approval(state, row, approval, retained, eligible, checkLocal);
    }
    return undefined;
  }

  forViewer(viewer: string) {
    return this.#forViewer(viewer, this.#store.read(), this.#eligibleViewers());
  }

  #forViewer(viewer: string, state: State, eligible: ReadonlySet<string> | undefined) {
    return rows(state).flatMap(row => {
      const approval = this.#approval(state, row, row.confirmed, false, eligible);
      return approval?.viewers.has(viewer) ? [{ peer: row.peer, scope: approval.scope }] : [];
    });
  }
}
