import { createHash, randomUUID } from "node:crypto";

import { z } from "zod";

import { activityReportSchema, type ActivityReport } from "../../shared/activity-report.ts";
import { defaultDetail } from "../../shared/plan-detail.ts";
import type { SenderSummaryStatus as SummaryStatus } from "../../shared/machines.ts";
import { SUMMARY_CONSENT, type SummarySnapshot, summarySnapshot } from "../../shared/plan-summary.ts";
import { type ActionPublication, SNAPSHOT_SCOPES, type SnapshotPublication, type SnapshotScope, WORKSPACE_VERSION } from "../../shared/receiver-workspace.ts";
import { DEFAULT_HISTORY_PERMISSION } from "../../shared/timeline-history.ts";
import type { Identity } from "../identity/index.ts";
import { openRegistry } from "../library/index.ts";
import { type Log, noLog } from "../log/index.ts";
import { boundActivityMessage } from "./activity-publication.ts";
import { begin, changedIdentity, PeerProofRefused } from "./channel.ts";
import { Checks } from "./checks.ts";
import { DetailFeed } from "./detail-feed.ts";
import { fitHistory, historyBinding, type HistoryRead } from "./history.ts";
import { checkProject, checkProjectStatus, refreshProject, registeredProject } from "./projects.ts";
import type { SnapshotApprovals } from "./snapshot-approvals.ts";
import { type Grant, GRANT_LIMIT, GRANT_RECORD_LIMIT, type MachineStore, newGrant, type Peer, PEER_LIMIT, peerId, requireRevision, SharingConflict } from "./state.ts";
import { summaryRevision } from "./summary-source.ts";
import { SummaryEndpointUnavailable, type Transport } from "./transport.ts";
import { changedProof, envelope, FEATURES, hasHistory, hello, mutualFeatures, invitation, paths, REPORT_CONSENT, request, response, sameProject,
  WORKSPACE_CHANNEL_VERSIONS, type WorkspaceDecision } from "./wire.ts";
import { approvedSnapshot, checkedPublication, type SnapshotAuthority } from "./workspace.ts";

type Scope = z.infer<typeof hello>["scope"];
type Request = z.infer<typeof request>;
type Answer = z.infer<typeof response>;
interface SummaryRead { generation: string; started: number; snapshot: SummarySnapshot }
interface PeerWork { relationship: string; controller: AbortController }
const CONTACT_INTERVAL = 20_000;
const MAX_BACKOFF = 60_000;

export type LocalReports = (project: string, grant: string, key: Uint8Array) => ActivityReport;
export type LocalSummary = (project: string) => SummarySnapshot;
export type HistoryPublishStatus = "accepted" | "unchanged" | "capacity" | "disabled" | "unavailable" | "denied";
const HISTORY_REFRESH = 60_000;
const DEADLINE = 10_000;
const GRANT_CONCURRENCY = 3;
const MAX_GRANT_SKIPS = 2;

async function eachGrant(grants: readonly Grant[], run: (grant: Grant) => Promise<void>) {
  const queue = grants.values();
  await Promise.all(Array.from({ length: Math.min(grants.length, GRANT_CONCURRENCY) }, async () => {
    for (const grant of queue) await run(grant);
  }));
}

export class PairingBusy extends Error {
  constructor() { super("A machine pairing is already in progress."); }
}

export class PairingUncertain extends Error {
  constructor(cause: unknown) {
    super("Pairing was not confirmed. Check both PCs before retrying. If only the receiver saved the relationship, remove it there. Then request a fresh code and use distinct machine names.", { cause });
  }
}

export class PairingUnavailable extends Error {
  constructor(cause: unknown) {
    super("The receiver could not be reached to start pairing. Check that the receiver is online and its code is current.", { cause });
  }
}

export class Sender {
  readonly #stop = new AbortController();
  readonly #work = new Map<string, PeerWork>();
  readonly #grantRetry = new Map<string, { failures: number; skip: number }>();
  readonly #contacts = new Map<string, { at: number | null; status: string; failures?: number }>();
  readonly #paused = new Set<string>();
  readonly #reports = new Map<string, { at: number; health: "idle" | "active" | "read-incomplete" }>();
  readonly #keys = new Map<string, { relationship: string; correlation: string }>();
  readonly #summaryStatus = new Map<string, SummaryStatus>();
  readonly #summaryWork = new Map<string, AbortController>();
  readonly #summaryLanes = new Map<string, Promise<unknown>>();
  readonly #shortReads = new Map<string, Promise<SummaryRead | undefined>>();
  readonly #capacity = new Set<string>();
  readonly #historySent = new Map<string, { scope: string; digest: string; at: number }>();
  #historyWork: { scope: string; grant: string; controller: AbortController } | undefined;
  #pollTrust: PeerWork | undefined;
  readonly details: DetailFeed;
  readonly checks: Checks;
  #checkPeer: string | undefined;
  readonly #checksSent = new Map<string, string>();
  readonly #checksPending = new Set<string>();
  #checksRunning = Promise.resolve();
  #workspacePeer: { relationship: string; status: "ready"; version: number } | { relationship: string; status: "incompatible" } | undefined;
  #actionPeer: string | undefined;
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<boolean> | undefined;
  #summaryTimer: NodeJS.Timeout | undefined;
  #summaryRunning: Promise<void> | undefined;
  #workspaceRunning: Promise<unknown> = Promise.resolve();
  #paired = false;
  #started = false;
  #delay = CONTACT_INTERVAL;
  readonly #store: MachineStore;
  readonly #identity: Identity;
  readonly #transport: Transport;
  readonly #now: () => number;
  readonly #versions: number[] | undefined;
  readonly #report: LocalReports | undefined;
  readonly #readSummary: LocalSummary | undefined;
  readonly #snapshotAuthority: SnapshotAuthority | undefined;
  readonly #log: Log;

  constructor(store: MachineStore, identity: Identity, transport: Transport, now: () => number, versions?: number[],
    report?: LocalReports, readSummary?: LocalSummary, snapshotAuthority?: SnapshotAuthority, log: Log = noLog) {
    this.#store = store;
    this.#identity = identity;
    this.#transport = transport;
    this.#now = now;
    this.#versions = versions;
    this.#report = report;
    this.#readSummary = readSummary;
    this.#snapshotAuthority = snapshotAuthority;
    this.#log = log;
    this.checks = new Checks(store, now);
    this.details = new DetailFeed(store, now, async (peer, message, ready) => {
      try {
        return await this.#exchange(peer, { kind: "detail", relationship: peer.relationship, part: message.kind === "part" },
          message, ready);
      } catch (error) {
        if (error instanceof PeerProofRefused) this.#lostTrust(peer);
        throw error;
      }
    }, snapshotAuthority);
  }

  publishWorkspace(input: unknown, signal = this.#stop.signal, sourceReady?: () => boolean): Promise<boolean> {
    const message = checkedPublication(input);
    if (!message || message.scope.feed === "plans") return Promise.resolve(false);
    return this.#queueWorkspace(() => this.#publishWorkspace(message, signal, sourceReady), false);
  }

  /** Plan retention always starts with a fresh read of the selected source. */
  publishPlanSummary(scope: Extract<SnapshotScope, { feed: "plans" }>, signal = this.#stop.signal): Promise<boolean> {
    return this.#queueWorkspace(() => this.#publishPlanSummary(scope, signal), false);
  }

  /** Takes a new observation once the workspace channel is ready for this send. */
  publishWorkspaceFrom(read: (signal: AbortSignal) => SnapshotPublication | undefined | Promise<SnapshotPublication | undefined>, signal = this.#stop.signal): Promise<boolean> {
    return this.#queueWorkspace(async () => {
      const reading = AbortSignal.any([signal, this.#stop.signal]);
      if (reading.aborted) return false;
      const message = checkedPublication(await read(reading));
      reading.throwIfAborted();
      return message && message.scope.feed !== "plans" ? this.#publishWorkspace(message, signal) : false;
    }, false);
  }

  #queueWorkspace<T>(send: () => Promise<T>, failed: T): Promise<T> {
    // Workspace exchanges use one receiver session slot per relationship.
    const pending = this.#workspaceRunning.then(send).catch(() => failed);
    this.#workspaceRunning = pending;
    return pending;
  }

  workspaceCompatibility(relationship: string) {
    return this.#workspacePeer?.relationship === relationship ? this.#workspacePeer.status : "unavailable";
  }

  actionsReady(peer: Peer) {
    return this.#actionPeer === peer.relationship && this.workspaceCompatibility(peer.relationship) === "ready";
  }

  async publishActions(peer: Peer, message: ActionPublication, ready: () => boolean) {
    if (!this.actionsReady(peer) || !ready()) return undefined;
    try {
      const answer = await this.#exchange(peer, { kind: "actions", relationship: peer.relationship }, message, ready);
      if (answer.status === "action-receipts" && answer.receipts.length === message.observations.length &&
          answer.receipts.every((row, index) => row.generation === message.observations[index]?.scope.generation)) return answer.receipts;
      return undefined;
    } catch (error) {
      if (error instanceof PeerProofRefused) this.#lostTrust(peer);
      return undefined;
    }
  }

  historyCompatibility(relationship: string): "ready" | "incompatible" | "unavailable" {
    const peer = this.#workspacePeer;
    if (peer?.relationship !== relationship) return "unavailable";
    return peer.status === "ready" && hasHistory(peer.version) ? "ready" : "incompatible";
  }

  historyTargets() {
    const { peers, grants } = this.#store.read();
    const peer = peers.find(one => one.role === "send" && !one.revoked);
    const compatibility = peer ? this.historyCompatibility(peer.relationship) : "unavailable";
    const targets = !peer || compatibility === "incompatible" ? [] : grants.flatMap(grant => {
      const binding = grant.peer === peer.key && historyBinding(grant);
      const policy = grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
      return binding && policy.enabled ? [{ grant: grant.id, project: binding.project.id,
        scope: JSON.stringify([peer.key, peer.relationship, peer.origin, binding, policy]), ready: compatibility === "ready",
        publish: compatibility === "ready" && this.#keys.has(grant.id) }] : [];
    });
    const active = new Map(targets.map(target => [target.grant, target.scope]));
    for (const [id, sent] of this.#historySent) if (active.get(id) !== sent.scope) this.#historySent.delete(id);
    const work = this.#historyWork;
    if (work && active.get(work.grant) !== work.scope) work.controller.abort();
    return targets;
  }

  workspaceAtCapacity(id: string): boolean { return this.#capacity.has(id); }

  #recordCapacity(id: string, full: boolean): void {
    this.#capacity.delete(id);
    if (!full) return;
    this.#capacity.add(id);
    if (this.#capacity.size > SNAPSHOT_SCOPES) {
      const oldest = this.#capacity.values().next();
      if (!oldest.done) this.#capacity.delete(oldest.value);
    }
  }

  /** Obtain each read inside the authenticated, serialized workspace lane. */
  publishHistory(grantId: string, read: (project: string, signal: AbortSignal) => HistoryRead | Promise<HistoryRead>,
    signal = this.#stop.signal, expectedScope?: string): Promise<HistoryPublishStatus> {
    return this.#queueWorkspace<HistoryPublishStatus>(async () => {
      const state = this.#store.read();
      const grant = state.grants.find(one => one.id === grantId);
      const peer = state.peers.find(one => one.key === grant?.peer && one.role === "send" && !one.revoked);
      const binding = grant && historyBinding(grant);
      const permission = grant?.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
      if (!permission.enabled) return "disabled";
      if (signal.aborted || this.#stop.signal.aborted) return "unavailable";
      if (!peer || !binding || this.historyCompatibility(peer.relationship) !== "ready") return "unavailable";
      const scope = JSON.stringify([peer.key, peer.relationship, peer.origin, binding, permission]);
      if (expectedScope !== undefined && expectedScope !== scope) return "unavailable";
      const ready = () => {
        if (signal.aborted || this.#stop.signal.aborted) return false;
        const current = this.#store.read();
        const active = current.grants.find(one => one.id === grantId && one.peer === peer.key);
        const currentBinding = active && historyBinding(active);
        const policy = active?.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
        return currentBinding?.approval === binding.approval && sameProject(currentBinding.project, binding.project)
          && sameProject(currentBinding.receiver, binding.receiver) && policy.enabled && policy.revision === permission.revision
          && current.peers.some(one => one.key === peer.key && one.origin === peer.origin && one.relationship === peer.relationship
            && one.role === "send" && !one.revoked)
          && checkProject(this.#store.home, binding.project) === "current";
      };
      const controller = new AbortController();
      this.#historyWork = { scope, grant: grantId, controller };
      const exchangeSignal = AbortSignal.any([signal, this.#stop.signal, controller.signal]);
      let digest: string | undefined;
      try {
        await refreshProject(this.#store.home, binding.project);
        if (exchangeSignal.aborted || !ready()) return "unavailable";
        const reading = AbortSignal.any([exchangeSignal, AbortSignal.timeout(DEADLINE)]);
        let result: HistoryRead;
        try { result = await read(binding.project.id, reading); }
        catch { result = { kind: "failed", readAt: this.#now() }; }
        exchangeSignal.throwIfAborted();
        if (!ready()) return "unavailable";
        const sentAt = this.#now();
        const publication = fitHistory({ action: "timeline-history", version: 1, ...binding, permission, sentAt }, result);
        if (!publication) throw new Error("History publication exceeded its bounds.");
        if (expectedScope !== undefined) {
          digest = publication.result.kind === "failed" ? "failed"
            : createHash("sha256").update(JSON.stringify(publication.result.records)).digest("hex");
          const prior = this.#historySent.get(grantId);
          if (prior?.scope === scope && prior.digest === digest && sentAt - prior.at < HISTORY_REFRESH) return "unchanged";
        }
        const negotiation: { version: number | null } = { version: null };
        const answer = await this.#exchange(peer, { kind: "workspace", relationship: peer.relationship }, version => {
          negotiation.version = version;
          return hasHistory(version) ? { ...publication, sentAt: this.#now() } : { action: "workspace-decisions", decisions: [] };
        }, ready, exchangeSignal);
        if (!hasHistory(negotiation.version)) {
          this.#workspacePeer = { relationship: peer.relationship, status: "incompatible" };
          this.#historySent.delete(grantId);
          return "unavailable";
        }
        this.#recordCapacity(grantId, answer.status === "workspace-capacity");
        if (answer.status === "accepted" && ready()) {
          if (digest !== undefined) this.#historySent.set(grantId, { digest, scope, at: this.#now() });
          return "accepted";
        }
        this.#historySent.delete(grantId);
        if (answer.status === "workspace-capacity") return "capacity";
        if (answer.status === "update-required") this.#workspacePeer = { relationship: peer.relationship, status: "incompatible" };
        return "denied";
      } catch (error) {
        this.#historySent.delete(grantId);
        if (error instanceof PeerProofRefused) this.#lostTrust(peer);
        return "unavailable";
      } finally {
        this.#historyWork = undefined;
      }
    }, "unavailable");
  }

  syncWorkspaceDecisions(peer: Peer, decisions: WorkspaceDecision[], approvals: SnapshotApprovals): Promise<boolean> {
    return this.#queueWorkspace(async () => {
      const ready = () => this.#store.read().peers.some(one => one.key === peer.key && one.origin === peer.origin
        && one.role === "send" && one.relationship === peer.relationship && !one.revoked);
      if (!ready()) return false;
      const scope = { kind: "workspace", relationship: peer.relationship } as const;
      try {
        let negotiated = 0;
        const answer = await this.#exchange(peer, scope, version => {
          negotiated = version ?? 0;
          const base = { action: "workspace-decisions", decisions, ...(version === 4 && { features: FEATURES }) } as const;
          if (!hasHistory(version)) return base;
          const history = this.#store.read().grants.flatMap(grant => {
            const binding = grant.peer === peer.key && historyBinding(grant);
            return binding && grant.historyPermission ? [{ ...binding, permission: grant.historyPermission }] : [];
          });
          return history.length ? { ...base, history } : base;
        }, ready);
        if (!ready()) return false;
        if (answer.status !== "workspace-decisions") {
          this.#checkPeer = undefined;
          this.details.negotiate(peer, false);
          this.#actionPeer = undefined;
          if (answer.status === "update-required" || answer.status === "revoked") this.#workspacePeer = { relationship: peer.relationship, status: "incompatible" };
          return false;
        }
        if (answer.decisions.length !== decisions.length
          || answer.decisions.some((result, index) => result.id !== decisions[index]?.offer.id)) return false;
        const features = negotiated === 4 ? mutualFeatures(answer.features) : [];
        this.details.negotiate(peer, features.some(row => row.name === "plan-detail"));
        this.#checkPeer = features.some(row => row.name === "pull-checks") ? peer.relationship : undefined;
        this.#actionPeer = features.some(row => row.name === "human-actions") ? peer.relationship : undefined;
        this.#workspacePeer = { relationship: peer.relationship, status: "ready", version: negotiated };
        for (const [index, result] of answer.decisions.entries()) {
          const offered = decisions[index];
          if (!offered) continue;
          this.#recordCapacity(result.id, result.kind === "capacity");
          try {
            if (result.kind === "ack" && result.token === offered.withdrawal) approvals.acknowledgeWithdrawal(peer.key, result.id, result.token);
            else if (result.kind === "withdraw") approvals.receiveWithdrawal(peer.key, { offer: offered.offer, token: result.token });
            else if (result.kind === "selection" && result.selection && !offered.withdrawal) approvals.receiveSelection(peer.key, result.id, result.selection);
          } catch (error) {
            if (!(error instanceof SharingConflict)) throw error;
          }
        }
        return true;
      } catch (error) {
        if (error instanceof PeerProofRefused) this.#lostTrust(peer);
        else if (this.#workspacePeer?.relationship === peer.relationship && this.#workspacePeer.status === "ready") this.#workspacePeer = undefined;
        return false;
      }
    }, false);
  }

  #withSummary<T>(id: string, run: () => Promise<T>): Promise<T> {
    const previous = this.#summaryLanes.get(id) ?? Promise.resolve();
    const pending = previous.catch(() => undefined).then(run).finally(() => {
      if (this.#summaryLanes.get(id) === pending) this.#summaryLanes.delete(id);
    });
    this.#summaryLanes.set(id, pending);
    return pending;
  }

  async #publishPlanSummary(scope: Extract<SnapshotScope, { feed: "plans" }>, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted || this.#stop.signal.aborted) return false;
    const state = this.#store.read();
    const peer = state.peers.find(one => one.role === "send" && !one.revoked && one.relationship === scope.relationship);
    const grant = state.grants.find(one => one.id === scope.grant && one.peer === peer?.key && !one.revoked);
    const reader = this.#readSummary;
    const permission = grant?.summaryPermission;
    if (!peer || !grant?.receiver || !grant.approval || !reader || !permission?.enabled
        || permission.consentVersion !== SUMMARY_CONSENT) return false;
    const binding = { project: grant.sender, receiver: grant.receiver, approval: grant.approval };
    const ready = () => {
      if (this.#stop.signal.aborted) return false;
      const current = this.#store.read();
      const active = current.grants.find(one => one.id === grant.id && one.peer === peer.key && !one.revoked);
      return active?.approval === binding.approval && active.consentVersion === REPORT_CONSENT
        && active.sender.generation === scope.senderGeneration && active.receiver?.generation === scope.receiverGeneration
        && active.receiver.id === scope.project && sameProject(active.sender, binding.project) && sameProject(active.receiver, binding.receiver)
        && active.summaryPermission?.enabled === true && active.summaryPermission.revision === permission.revision
        && active.summaryPermission.consentVersion === SUMMARY_CONSENT
        && current.peers.some(one => one.key === peer.key && one.origin === peer.origin && one.relationship === scope.relationship
          && one.role === "send" && !one.revoked)
        && checkProject(this.#store.home, active.sender) === "current";
    };
    await refreshProject(this.#store.home, grant.sender);
    signal.throwIfAborted();
    if (!ready() || !approvedSnapshot(this.#snapshotAuthority, peer.key, scope)) return false;
    // Join an ordinary short read in flight. A retention withdrawal must never cancel that exchange.
    const read = await (this.#shortReads.get(grant.id) ?? this.#withSummary(grant.id, async (): Promise<SummaryRead | undefined> => {
      if (!ready() || signal.aborted || !approvedSnapshot(this.#snapshotAuthority, peer.key, scope)) return;
      const answer = await this.#exchange(peer, { kind: "grant", id: grant.id, relationship: scope.relationship },
        { action: "summary-check", ...binding, permission }, ready, this.#stop.signal, undefined, true);
      signal.throwIfAborted();
      if (answer.status !== "summary-selection" || answer.generation !== scope.sourceGeneration || !ready()) return;
      const started = this.#now();
      const parsed = summarySnapshot.safeParse(reader(grant.sender.id));
      return { generation: answer.generation, started, snapshot: parsed.data ?? { coverage: "unavailable", readAt: started } };
    }));
    signal.throwIfAborted();
    const approval = approvedSnapshot(this.#snapshotAuthority, peer.key, scope);
    if (!read || !approval || read.generation !== scope.sourceGeneration || read.started < approval.readAfter || !ready()) return false;
    const { started } = read;
    const snapshot = read.snapshot.readAt >= started ? read.snapshot : undefined;
    const failed = { kind: "failed", readAt: snapshot?.readAt ?? started } as const;
    const message = { action: "workspace-update", version: WORKSPACE_VERSION, scope, sentAt: this.#now(),
      result: snapshot?.coverage === "available" && snapshot.revision === summaryRevision(snapshot.plans)
        ? { kind: "plans" as const, plans: snapshot.plans, readAt: snapshot.readAt } : failed } as const;
    return this.#publishWorkspace(checkedPublication(message) ?? { ...message, result: failed }, signal, ready);
  }

  async #publishWorkspace(message: SnapshotPublication, signal: AbortSignal, sourceReady = () => true): Promise<boolean> {
    if (signal.aborted || this.#stop.signal.aborted) return false;
    const { scope } = message;
    const state = this.#store.read();
    const peer = state.peers.find(one => one.role === "send" && !one.revoked && one.relationship === scope.relationship);
    if (!peer) return false;
    const ready = () => {
      if (signal.aborted || this.#stop.signal.aborted || !sourceReady()) return false;
      const state = this.#store.read();
      const current = state.peers.find(one => one.key === peer.key && one.origin === peer.origin
        && one.role === "send" && !one.revoked && one.relationship === scope.relationship);
      const approval = approvedSnapshot(this.#snapshotAuthority, peer.key, scope);
      if (!current || !approval || message.result.readAt < approval.readAfter || message.result.readAt > message.sentAt) return false;
      if (scope.feed === "quota") return true;
      const grant = state.grants.find(one => one.id === scope.grant && one.peer === peer.key && !one.revoked && one.approval
        && one.sender.generation === scope.senderGeneration && one.receiver?.generation === scope.receiverGeneration
        && one.receiver.id === scope.project && one.consentVersion === REPORT_CONSENT);
      return grant !== undefined && checkProject(this.#store.home, grant.sender) === "current";
    };
    if (scope.feed !== "quota") {
      const grant = state.grants.find(one => one.id === scope.grant && one.peer === peer.key && !one.revoked);
      if (grant) await refreshProject(this.#store.home, grant.sender);
    }
    if (!ready()) return false;
    try {
      const answer = await this.#exchange(peer, { kind: "workspace", relationship: scope.relationship }, message, ready, signal);
      this.#recordCapacity(scope.generation, answer.status === "workspace-capacity");
      return answer.status === "accepted" && ready();
    } catch (error) {
      if (error instanceof PeerProofRefused) this.#lostTrust(peer);
      return false;
    }
  }

  start() {
    if (this.#started) return;
    this.#started = true;
    this.checks.start();
    this.details.start();
    this.#schedule(0);
    this.#scheduleSummaries(0);
  }

  close() {
    clearTimeout(this.#timer);
    clearTimeout(this.#summaryTimer);
    this.#stop.abort();
    this.#keys.clear();
    return Promise.allSettled([this.#running, this.#summaryRunning, this.#workspaceRunning, this.#checksRunning, this.details.close(), this.checks.close()]);
  }

  #schedule(delay: number) {
    if (!this.#started || this.#stop.signal.aborted) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      const began = Date.now();
      void this.poll().then(online => {
        const next = online ? CONTACT_INTERVAL : this.#delay;
        this.#delay = online ? CONTACT_INTERVAL : Math.min(next * 2, MAX_BACKOFF);
        this.#schedule(Math.max(0, next - (Date.now() - began)));
      });
    }, delay).unref();
  }

  get pairing() { return this.#paired; }

  async pair(code: string, name: string, expected?: string): Promise<void> {
    if (this.#paired) throw new PairingBusy();
    const target = invitation.parse(JSON.parse(Buffer.from(code, "base64url").toString("utf8")));
    const choices = this.#store.read();
    requireRevision(choices, expected);
    const reserved = (peer: Peer) => !peer.revoked || (peer.key === target.key && (peer.notify || peer.acknowledge));
    if (choices.peers.some(reserved) || choices.peers.length >= PEER_LIMIT) {
      throw new SharingConflict("Revoke the previous machine relationship before pairing. Retry its pending revocation on contact.");
    }
    this.#paired = true;
    const dispatch = { attempted: false };
    try {
      const relationship = randomUUID();
      const destination = { key: target.key, origin: target.origin, relationship };
      let answer: Answer;
      try {
        answer = await this.#exchange(destination, { kind: "pair" }, { action: "pair", secret: target.secret, label: name, relationship },
          () => { requireRevision(this.#store.read(), expected); return true; }, undefined, () => { dispatch.attempted = true; });
      } catch (error) {
        if (!dispatch.attempted) throw error;
        // A lost pairing response is recoverable only with the relationship just authenticated in the invite.
        answer = await this.#exchange(destination, { kind: "peer", relationship }, { action: "check" }).catch(() => { throw error; });
      }
      if (answer.status !== "paired" || answer.label === name || answer.relationship !== relationship) throw new Error("The receiver did not confirm this pairing. Check the invitation and machine names.");
      const remoteLabel = answer.label;
      this.#store.change(state => {
        // The peer has accepted. Unrelated local acknowledgements may have advanced the revision.
        // Recheck the active relationship and capacity here before saving the same pairing.
        if (state.peers.some(reserved) || state.peers.length >= PEER_LIMIT) throw new Error("The local sharing role changed while pairing.");
        const peer: Peer = { ...destination, label: remoteLabel, role: "send", revoked: false, notify: false };
        state.peers = state.peers.filter(one => one.key !== peer.key);
        state.peers.push(peer);
        state.label = name;
        state.mode = "send";
      });
      this.#schedule(0);
    } catch (error) {
      if (dispatch.attempted) throw new PairingUncertain(error);
      if (error instanceof PeerProofRefused || error instanceof SharingConflict) throw error;
      throw new PairingUnavailable(error);
    } finally { this.#paired = false; }
  }

  offer(id: string, project: string, fingerprint: string, expected?: string): string {
    const grant = this.#store.change(state => {
      requireRevision(state, expected);
      const peer = state.peers.find(one => one.role === "send" && !one.revoked && peerId(one.key) === id);
      if (!peer) throw new Error("The receiver changed. Review the destination and approve sharing again.");
      const selection = registeredProject(this.#store.home, project, true);
      if (selection.fingerprint !== fingerprint) throw new Error("The origin changed. Review the new fingerprint before approving sharing.");
      const owned = state.grants.filter(grant => grant.peer === peer.key);
      const active = owned.filter(grant => !grant.revoked);
      if (active.some(grant => grant.sender.id === selection.id)) throw new Error("Revoke the existing grant before requesting another for this project.");
      if (active.length >= GRANT_LIMIT || owned.length >= GRANT_RECORD_LIMIT) throw new Error("The project grant limit is full. Revoke an active project or deliver pending revocations.");
      const grant = newGrant(peer, selection);
      grant.consentVersion = REPORT_CONSENT;
      state.grants.push(grant);
      return grant.id;
    });
    this.#schedule(0);
    return grant;
  }

  revoke(id: string, expected?: string, code = "command"): void {
    this.#store.revoke(id, expected, code);
    for (const grant of this.#store.read().grants) {
      if (!grant.revoked) continue;
      this.#work.get(grant.id)?.controller.abort();
      this.#summaryWork.get(grant.id)?.abort();
      this.#keys.delete(grant.id);
      this.#grantRetry.delete(grant.id);
      this.#paused.delete(grant.id);
    }
    this.#schedule(0);
  }

  contact(id: string) { return this.#contacts.get(id); }

  summaryStatus(id: string) { return this.#summaryStatus.get(id); }

  summaryConsent(id: string, enabled: boolean, expected?: string): void {
    this.#store.summaryConsent(id, enabled, expected);
    this.details.changed();
    this.#summaryWork.get(id)?.abort();
    this.#summaryStatus.delete(id);
    this.#scheduleSummaries(0);
  }

  #scheduleSummaries(delay: number) {
    if (!this.#readSummary || !this.#started || this.#stop.signal.aborted) return;
    clearTimeout(this.#summaryTimer);
    this.#summaryTimer = setTimeout(() => {
      const began = performance.now();
      void this.pollSummaries().finally(() => this.#scheduleSummaries(Math.max(0, CONTACT_INTERVAL - (performance.now() - began))));
    }, delay).unref();
  }

  /** Each grant negotiates and publishes independently, including when another exchange times out. */
  pollSummaries(): Promise<void> {
    return this.#summaryRunning ??= this.#pollSummaries().catch(() => undefined).finally(() => { this.#summaryRunning = undefined; });
  }

  async #pollSummaries() {
    if (this.#stop.signal.aborted) return;
    const state = this.#store.read();
    const peer = state.peers.find(one => one.role === "send" && !one.revoked);
    const grants = state.grants.filter(one => one.peer === peer?.key && !one.revoked && one.summaryPermission);
    for (const id of this.#summaryStatus.keys()) if (!grants.some(one => one.id === id)) this.#summaryStatus.delete(id);
    for (const id of this.#checksSent.keys()) if (!grants.some(one => one.id === id)) this.#checksSent.delete(id);
    if (!peer) return;
    await eachGrant(grants.filter(grant => !grant.summaryWithdrawalAcknowledged), async grant => {
      const read = this.#withSummary(grant.id, async () => {
        const current = this.#store.read().grants.find(one => one.id === grant.id && one.peer === peer.key && !one.revoked);
        if (current?.summaryPermission && current.summaryPermission.revision === grant.summaryPermission?.revision
          && !current.summaryWithdrawalAcknowledged) return this.#sendSummary(peer, current);
        return undefined;
      }).catch(() => undefined)
        .finally(() => { this.#shortReads.delete(grant.id); });
      this.#shortReads.set(grant.id, read);
      await read;
    });
  }

  async #sendSummary(peer: Peer, grant: Grant): Promise<SummaryRead | undefined> {
    const { receiver, approval, summaryPermission: permission } = grant;
    if (!permission || this.#stop.signal.aborted) return;
    if (!receiver || !approval || grant.consentVersion !== REPORT_CONSENT) {
      this.#summaryStatus.set(grant.id, "grant-inactive");
      return;
    }
    if (permission.enabled && permission.consentVersion !== SUMMARY_CONSENT) {
      this.#summaryStatus.set(grant.id, "consent-required");
      return;
    }
    const scope = { kind: "grant", id: grant.id, relationship: peer.relationship } as const;
    const binding = { project: grant.sender, receiver, approval };
    const controller = new AbortController();
    this.#summaryWork.set(grant.id, controller);
    const ready = () => {
      if (controller.signal.aborted) return false;
      const state = this.#store.read();
      const current = state.grants.find(one => one.id === grant.id && one.peer === peer.key && !one.revoked);
      return current?.approval === approval && current.consentVersion === REPORT_CONSENT
        && sameProject(current.sender, grant.sender) && sameProject(current.receiver, receiver)
        && current.summaryPermission?.revision === permission.revision && current.summaryPermission.enabled === permission.enabled
        && current.summaryPermission.consentVersion === permission.consentVersion
        && state.peers.some(one => one.key === peer.key && one.relationship === peer.relationship && one.role === "send" && !one.revoked)
        && (!permission.enabled || checkProject(this.#store.home, grant.sender) === "current");
    };
    try {
      if (permission.enabled) await refreshProject(this.#store.home, grant.sender);
      if (controller.signal.aborted) return;
      if (!ready()) {
        this.#summaryStatus.set(grant.id, "project-unavailable");
        return;
      }
      const exchange = (message: Request) => this.#exchange(peer, scope, message, ready, controller.signal, undefined, true);
      const answer = await exchange({ action: "summary-check", ...binding, permission });
      if (!ready()) return;
      if (!permission.enabled && answer.status === "summary-withdrawn" && answer.revision === permission.revision) {
        this.#store.change(state => {
          const current = state.grants.find(one => one.id === grant.id && one.peer === peer.key && !one.revoked);
          if (current?.summaryPermission?.enabled === false && current.summaryPermission.revision === permission.revision) {
            current.summaryWithdrawalAcknowledged = true;
          }
        });
        this.#summaryStatus.set(grant.id, "off");
        return;
      }
      this.#summaryStatus.set(grant.id, summaryStatusOf(answer, permission.enabled));
      if (!permission.enabled || !this.#readSummary || answer.status !== "summary-selection" || !answer.generation) return;
      const started = this.#now();
      const generation = answer.generation;
      this.#queueChecks(peer, grant.id, ready, { ...binding, generation, summaryRevision: permission.revision });
      const parsed = summarySnapshot.safeParse(this.#readSummary(grant.sender.id));
      const message: Extract<Request, { action: "summary-update" }> = {
        action: "summary-update", ...binding, generation: answer.generation, permissionRevision: permission.revision,
        version: 1, sentAt: this.#now(), snapshot: parsed.success ? parsed.data : { coverage: "unavailable", readAt: this.#now() },
      };
      const result = await exchange(Buffer.byteLength(JSON.stringify(message)) <= 35_000 ? message : {
        ...message, snapshot: { coverage: "unavailable", readAt: message.snapshot.readAt },
      });
      if (ready()) {
        this.#summaryStatus.set(grant.id, summaryStatusOf(result, true));
        if (result.status === "accepted") return { generation: answer.generation, started, snapshot: message.snapshot };
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof PeerProofRefused) this.#lostTrust(peer);
      this.#summaryStatus.set(grant.id, error instanceof SummaryEndpointUnavailable ? "update-required" : permission.enabled ? "offline" : "withdrawal-pending");
    } finally {
      this.#summaryWork.delete(grant.id);
    }
    return undefined;
  }

  #queueChecks(peer: Peer, grant: string, ready: () => boolean,
    binding: Pick<Extract<Request, { action: "pull-checks" }>, "approval" | "project" | "receiver" | "generation" | "summaryRevision">) {
    if (this.#checkPeer !== peer.relationship || this.#checksPending.has(grant)) return;
    this.#checksPending.add(grant);
    this.#checksRunning = this.#checksRunning.then(async () => {
      if (this.#stop.signal.aborted) return;
      // An empty registry file records a withdrawal even when the sender has restarted.
      if (!this.#checksSent.has(grant) && !openRegistry(this.#store.home).hasPullRecord(binding.project.id)) return;
      await refreshProject(this.#store.home, binding.project);
      this.#stop.signal.throwIfAborted();
      if (!ready()) return;
      const detail = () => this.#store.read().details?.[binding.project.id] ?? defaultDetail;
      const permission = detail();
      const publication = this.checks.publication({ ...binding, grant, relationship: peer.relationship,
        enabled: permission.enabled, detailRevision: permission.revision });
      const digest = peerId(JSON.stringify({ ...publication, sentAt: 0 }));
      if (digest === this.#checksSent.get(grant)) return;
      const current = () => ready() && this.#checkPeer === peer.relationship && detail().revision === permission.revision
        && this.checks.current(publication);
      if (!current()) return;
      // An acknowledgement may be lost after the receiver committed the change.
      this.#checksSent.delete(grant);
      const result = await this.#exchange(peer, { kind: "checks", relationship: peer.relationship }, publication, current);
      if (result.status === "accepted" && current()) this.#checksSent.set(grant, digest);
    }).catch((error: unknown) => {
      if (error instanceof PeerProofRefused) this.#lostTrust(peer);
    }).finally(() => { this.#checksPending.delete(grant); });
  }

  activity(id: string) {
    const report = this.#reports.get(id);
    return report && report.at + 60_000 > this.#now() ? report.health : "awaiting-report";
  }

  destination(): { origin: string; expiresAt: number } | null | undefined {
    const peer = this.#store.read().peers.find(one => one.role === "send" && !one.revoked);
    if (!peer) return undefined;
    const contact = this.contact(peerId(peer.key));
    if (contact?.status !== "paired" || contact.at === null || contact.at + 60_000 <= this.#now()) return null;
    return { origin: peer.origin, expiresAt: contact.at + 60_000 };
  }

  correlation(id: string): string | undefined {
    const grant = this.#store.read().grants.find(one => one.id === id);
    if (!grant || grant.revoked || checkProject(this.#store.home, grant.sender) !== "current") return undefined;
    return this.#keys.get(id)?.correlation;
  }

  /** A caller supplies one current snapshot. Failure drops it and a later call must take a new snapshot. */
  async sendReport(id: string, snapshot: ActivityReport): Promise<boolean> {
    const state = this.#store.read();
    const grant = state.grants.find(one => one.id === id && !one.revoked);
    const peer = state.peers.find(one => one.key === grant?.peer && !one.revoked && one.role === "send");
    if (!peer || !grant?.receiver || !grant.approval || grant.consentVersion !== REPORT_CONSENT || this.#work.has(id)) return false;
    const target = grant.receiver;
    const approval = grant.approval;
    let readHealth: ReturnType<typeof activityHealth> | undefined;
    try {
      const answer = await this.#forGrant(peer, grant, version => {
        if (version === null) throw new Error("Update required on both machines before sharing this feed.");
        const report = activityReportSchema.parse(snapshot);
        if (report.grantId !== id) throw new Error("Report does not match its grant.");
        // Leave room for the authenticated envelope and encoding under its existing wire limit.
        const sized = boundActivityMessage({ action: "report", version, project: grant.sender, receiver: target, approval, sentAt: this.#now(), snapshot: report });
        readHealth = activityHealth(sized.snapshot);
        return sized;
      });
      if (answer?.status !== "accepted" || readHealth === undefined) return false;
      this.#reports.set(id, { at: this.#now(), health: readHealth });
      return true;
    } catch (error) {
      if (error instanceof PeerProofRefused) this.#lostTrust(peer);
      return false;
    }
  }

  poll(): Promise<boolean> {
    if (this.#running) return this.#running;
    return this.#running = this.#poll().catch(() => false).finally(() => { this.#running = undefined; });
  }

  async #poll(): Promise<boolean> {
    if (this.#stop.signal.aborted) return false;
    const saved = this.#store.read();
    const refresh = saved.grants.filter(grant => !grant.revoked && saved.peers.some(peer => peer.role === "send" && peer.key === grant.peer));
    if (refresh.length) {
      for (const grant of refresh) {
        await refreshProject(this.#store.home, grant.sender);
        this.#stop.signal.throwIfAborted();
      }
      this.#store.change(state => {
        for (const grant of state.grants) {
          if (!grant.revoked && state.peers.some(peer => peer.role === "send" && peer.key === grant.peer)) {
            const status = checkProjectStatus(this.#store.home, grant.sender);
            this.#noteProjectHealth(grant.id, status.health);
            if (status.health === "changed") {
              this.#store.endGrant(grant, true, status.reason);
              this.#keys.delete(grant.id);
            }
          }
        }
      });
    }
    const { peers, grants } = this.#store.read();
    const contacts = new Set([...peers.map(peer => peerId(peer.key)), ...grants.map(grant => grant.id)]);
    for (const id of this.#contacts.keys()) if (!contacts.has(id)) this.#contacts.delete(id);
    const currentGrants = new Set(grants.filter(grant => !grant.revoked).map(grant => grant.id));
    for (const id of this.#keys.keys()) if (!currentGrants.has(id)) this.#keys.delete(id);
    for (const id of this.#grantRetry.keys()) if (!currentGrants.has(id)) this.#grantRetry.delete(id);
    for (const id of this.#reports.keys()) if (!currentGrants.has(id)) this.#reports.delete(id);
    for (const id of this.#paused) if (!currentGrants.has(id)) this.#paused.delete(id);
    const active = peers.filter(peer => peer.role === "send" && (!peer.revoked || peer.notify || peer.acknowledge));
    let online = true;
    for (const peer of active) {
      try {
        const action = peer.revoked ? (peer.notify ? "revoke" : "ack") : "check";
        const scope = { kind: "peer", relationship: peer.relationship } as const;
        const answer = await this.#exchange(peer, scope, { action }, () => {
          const current = this.#store.read().peers.find(one => one.key === peer.key && one.relationship === peer.relationship);
          return current?.revoked === peer.revoked;
        });
        const id = peerId(peer.key);
        this.#contacts.set(id, { at: this.#now(), status: answer.status });
        if (answer.status === "revoked") {
          this.#store.change(state => {
            const current = state.peers.find(one => one.key === peer.key && one.relationship === peer.relationship);
            if (current) {
              this.#store.endPeer(state, current, false, "peer-revoked");
              if (action === "revoke") current.notify = false;
              if (action === "check") current.acknowledge = true;
              if (action === "ack") delete current.acknowledge;
            }
          });
          for (const grant of grants) if (grant.peer === peer.key) this.#keys.delete(grant.id);
          if (action === "check") await this.#confirmRevocation(peer, scope);
          continue;
        }
        if (answer.status !== "paired" || answer.relationship !== peer.relationship) throw new Error("The receiver did not confirm the pinned relationship.");
        const eligible = grants.filter(grant => grant.peer === peer.key && (!grant.revoked || grant.notify || grant.acknowledge));
        if (!await this.#pollGrants(peer, eligible)) online = false;
      } catch (error) {
        if (error instanceof PeerProofRefused) this.#lostTrust(peer);
        const id = peerId(peer.key);
        const previous = this.#contacts.get(id);
        this.#contacts.set(id, { at: previous?.at ?? null, status: error instanceof PeerProofRefused ? "pairing required" : "offline",
          failures: (previous?.failures ?? 0) + 1 });
        for (const grant of grants) if (grant.peer === peer.key) this.#keys.delete(grant.id);
        online = false;
      }
    }
    return online;
  }

  async #pollGrants(peer: Peer, grants: readonly Grant[]): Promise<boolean> {
    const controller = new AbortController();
    this.#pollTrust = { relationship: peer.relationship, controller };
    const canPoll = () => !controller.signal.aborted && !this.#stop.signal.aborted;
    try {
      await eachGrant(grants, async grant => {
        if (!canPoll()) return;
        const retry = this.#grantRetry.get(grant.id);
        if (!grant.revoked && retry && retry.skip > 0) {
          retry.skip--;
          return;
        }
        try {
          const answer = await this.#forGrant(peer, grant, () => grant.revoked
            ? { action: grant.notify ? "revoke" : "ack" }
            : { action: "offer", project: grant.sender, consentVersion: grant.consentVersion });
          const key = this.#keys.get(grant.id)?.correlation;
          if (!canPoll()) return;
          if (this.#report && answer?.status === "approved" && key && grant.consentVersion === REPORT_CONSENT) {
            const report = this.#report(grant.sender.id, grant.id, Buffer.from(key, "base64url"));
            if (!await this.sendReport(grant.id, report)) {
              if (canPoll()) this.#recordGrantFailure(grant.id);
              return;
            }
          }
          if (answer !== null) this.#grantRetry.delete(grant.id);
        } catch (error) {
          if (error instanceof PeerProofRefused) this.#lostTrust(peer);
          else if (canPoll() && !grant.revoked) this.#recordGrantFailure(grant.id);
          this.#keys.delete(grant.id);
        }
      });
      return canPoll();
    } finally {
      this.#pollTrust = undefined;
    }
  }

  #recordGrantFailure(id: string) {
    const failures = Math.min((this.#grantRetry.get(id)?.failures ?? 0) + 1, MAX_GRANT_SKIPS + 1);
    // Count polls so the time spent in a failed exchange cannot delay an extra retry.
    this.#grantRetry.set(id, { failures, skip: failures - 1 });
  }

  async #forGrant(peer: Peer, grant: Grant, message: (version: number | null) => Request) {
    if (this.#stop.signal.aborted || this.#work.has(grant.id)) return null;
    const controller = new AbortController();
    this.#work.set(grant.id, { relationship: peer.relationship, controller });
    const scope = { kind: "grant", id: grant.id, relationship: peer.relationship } as const;
    const ready = () => this.#store.change(state => {
      const currentPeer = state.peers.find(one => one.key === peer.key && one.relationship === peer.relationship && !one.revoked);
      const current = state.grants.find(one => one.id === grant.id && one.peer === peer.key);
      if (!currentPeer || current?.revoked !== grant.revoked || !sameProject(current.sender, grant.sender)) return false;
      if (current.revoked) return current.notify || current.acknowledge === true;
      const status = checkProjectStatus(this.#store.home, current.sender);
      this.#noteProjectHealth(current.id, status.health);
      if (status.health === "current") return current.consentVersion === grant.consentVersion;
      if (status.health === "changed") {
        this.#store.endGrant(current, true, status.reason);
        this.#keys.delete(current.id);
      } else {
        this.#contacts.set(current.id, { at: this.#now(), status: "project-unavailable" });
      }
      return false;
    });
    try {
      if (!grant.revoked) await refreshProject(this.#store.home, grant.sender);
      if (controller.signal.aborted || !ready()) return null;
      const answer = await this.#exchange(peer, scope, message, ready, controller.signal);
      controller.signal.throwIfAborted();
      if (!ready()) return null;
      this.#contacts.set(grant.id, { at: this.#now(), status: answer.status });
      const correlation = this.#store.change(state => {
        const current = state.grants.find(one => one.id === grant.id);
        if (current?.revoked !== grant.revoked) return undefined;
        if (answer.status === "revoked") {
          this.#store.endGrant(current, false, "peer-revoked");
          this.#paused.delete(current.id);
          if (!grant.revoked) current.acknowledge = true;
          else {
            current.notify = false;
            delete current.acknowledge;
          }
        }
        if (answer.status === "approved" && !current.revoked) {
          if (answer.project.fingerprint !== current.sender.fingerprint ||
              (current.receiver && (!sameProject(current.receiver, answer.project) || current.approval !== answer.approval))) {
            this.#store.endGrant(current, true, "peer-mismatch");
            this.#paused.delete(current.id);
            return undefined;
          }
          current.receiver = answer.project;
          current.approval = answer.approval;
          return answer.correlation;
        }
        return answer.status === "accepted" || answer.status === "project-unavailable" ? this.#keys.get(grant.id)?.correlation : undefined;
      });
      if (correlation === undefined) this.#keys.delete(grant.id);
      else this.#keys.set(grant.id, { relationship: peer.relationship, correlation });
      if (answer.status === "revoked" && !grant.revoked) await this.#confirmRevocation(peer, scope, controller.signal);
      return answer;
    } finally { this.#work.delete(grant.id); }
  }

  #noteProjectHealth(grantId: string, health: "current" | "changed" | "unavailable"): void {
    if (health === "current") {
      if (this.#paused.delete(grantId)) this.#log("approval-resumed");
    } else if (health === "unavailable") {
      if (!this.#paused.has(grantId)) {
        this.#paused.add(grantId);
        this.#log("approval-paused", { code: "project-unavailable" });
      }
    } else {
      this.#paused.delete(grantId);
    }
  }

  #lostTrust(peer: Peer): void {
    if (this.#pollTrust?.relationship === peer.relationship) this.#pollTrust.controller.abort();
    for (const work of this.#work.values()) {
      if (work.relationship === peer.relationship) work.controller.abort();
    }
    for (const [grant, key] of this.#keys) {
      if (key.relationship === peer.relationship) this.#keys.delete(grant);
    }
    const id = peerId(peer.key);
    this.#checkPeer = undefined;
    this.#checksSent.clear();
    this.details.negotiate(peer, false);
    if (this.#actionPeer === peer.relationship) this.#actionPeer = undefined;
    this.#contacts.set(id, { at: this.#contacts.get(id)?.at ?? null, status: "pairing required" });
    this.#workspacePeer = { relationship: peer.relationship, status: "incompatible" };
  }

  async #confirmRevocation(peer: Peer, scope: Extract<Scope, { kind: "peer" | "grant" }>, signal?: AbortSignal): Promise<void> {
    const confirmed = await this.#exchange(peer, scope, { action: "ack" }, undefined, signal);
    if (confirmed.status !== "revoked") return;
    this.#store.change(state => {
      const current = scope.kind === "peer" ? state.peers.find(one => one.key === peer.key && one.relationship === peer.relationship)
        : state.grants.find(one => one.id === scope.id && one.peer === peer.key);
      if (current?.revoked) delete current.acknowledge;
    });
  }

  async #exchange(peer: Pick<Peer, "origin" | "key">, scope: Scope, message: Request | ((version: number | null, signal: AbortSignal) => Request | Promise<Request>),
    ready = () => true, abort = this.#stop.signal, onDispatch?: () => void, summary = false): Promise<Answer> {
    const signal = AbortSignal.any([this.#stop.signal, abort, AbortSignal.timeout(DEADLINE)]);
    const workspace = scope.kind === "workspace" || scope.kind === "detail" || scope.kind === "checks" || scope.kind === "actions";
    const { opening, finish } = await begin(this.#identity, peer.origin, peer.key, scope, workspace ? WORKSPACE_CHANNEL_VERSIONS : this.#versions, summary ? [1] : undefined);
    const hello = await this.#transport(peer.origin, workspace ? paths.workspaceHello : summary ? paths.summaryHello : paths.hello, opening, signal);
    signal.throwIfAborted();
    const changed = changedProof.safeParse(hello);
    if (changed.success && changedIdentity(peer.origin, opening.hello, changed.data.key, changed.data.signature)) throw new PeerProofRefused();
    const channel = finish(hello);
    if (summary && (channel.summaryVersion !== 1 || channel.version === null)) return { status: "update-required" };
    if ((scope.kind === "detail" || scope.kind === "checks" || scope.kind === "actions") && channel.version !== 4) return { status: "update-required" };
    if (workspace && channel.version === null) return { status: "update-required" };
    if (!ready()) throw new Error("Approval changed before sending.");
    const data = typeof message === "function" ? await message(channel.version, signal) : message;
    signal.throwIfAborted();
    const sealed = await channel.seal("request", 1, data);
    signal.throwIfAborted();
    if (!ready()) throw new Error("Approval changed before sending.");
    onDispatch?.();
    const readable = await this.#transport(peer.origin, workspace ? paths.workspaceExchange : summary ? paths.summaryExchange : paths.exchange, sealed, signal, ready);
    signal.throwIfAborted();
    const answer = response.parse(await channel.open("response", envelope.parse(readable)));
    signal.throwIfAborted();
    return answer;
  }
}

function summaryStatusOf(answer: Answer, enabled: boolean): SummaryStatus {
  switch (answer.status) {
    case "accepted": return enabled ? "selected" : "withdrawal-pending";
    case "summary-selection": return !enabled ? "withdrawal-pending" : answer.generation === null ? "awaiting-selection" : "selected";
    case "revoked": case "pending": return "grant-inactive";
    case "consent-required": case "project-unavailable": case "update-required":
    case "summary-unsupported": case "summary-unavailable": return answer.status;
    case "detail-selection": case "approved": case "paired": case "summary-withdrawn": case "workspace-denied": case "workspace-capacity": case "workspace-decisions": case "action-receipts":
      return enabled ? "offline" : "withdrawal-pending";
  }
}

export function activityHealth(report: ActivityReport) {
  if (report.readHealth === "partial" || report.sampleHealth === "failed" || report.sampleHealth === "unread") return "read-incomplete";
  return report.assignments.some(row => row.kind === "current") || report.samples.some(row => !row.boundOnly) ? "active" : "idle";
}
