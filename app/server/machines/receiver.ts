import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import type { ActivityReport } from "../../shared/activity-report.ts";
import { ACTION_FRESH_MS, ACTION_RATE } from "../../shared/human-action.ts";
import type { WorkspaceView } from "../../shared/receiver-workspace.ts";
import { DEFAULT_HISTORY_PERMISSION } from "../../shared/timeline-history.ts";
import { type Identity, randomText } from "../identity/index.ts";
import { type Log, noLog } from "../log/index.ts";
import { accept, authentic, type Channel, refusal } from "./channel.ts";
import { ActionEvidence } from "./action-evidence.ts";
import { historySource, ReceiverHistory } from "./history.ts";
import { Checks } from "./checks.ts";
import { PlanDetails } from "./plan-details.ts";
import { PlanSummaries } from "./plan-summaries.ts";
import { checkProjectStatus, refreshProject, projectFingerprint, type ProjectChangeReason, registeredProject } from "./projects.ts";
import { activeSummaryGrant, GRANT_LIMIT, GRANT_RECORD_LIMIT, type MachineStore, PEER_LIMIT, peerId, requireRevision, SharingConflict, type State } from "./state.ts";
import { envelope, hasHistory, mutualFeatures, invitation, opening, REPORT_CONSENT, request, response, sameProject, type Selection, WORKSPACE_CHANNEL_VERSIONS } from "./wire.ts";
import type { SnapshotApprovals } from "./snapshot-approvals.ts";
import { approvedSnapshot, type LiveSnapshotSource, ReceiverWorkspace, type SnapshotAuthority } from "./workspace.ts";

const INVITE_MS = 120_000;
const SESSION_MS = 15_000;
const REPORT_MS = 60_000;
export const REPORT_CLOCK_TOLERANCE = 5_000;
const SESSIONS_PER_PEER = 6;
const UNVERIFIED_SESSIONS = 12;

type Request = z.infer<typeof request>;
type Response = z.infer<typeof response>;
interface Report {
  grant: string;
  peer: string;
  name: string;
  target: Selection;
  snapshot: ActivityReport;
  seen: number;
  sentAt: number;
  receivedTick: number;
}
interface ExpectedSource {
  grant: string;
  peer: string;
  name: string;
  status: string;
  lastContact: number | null;
  authenticatedAt?: number | null;
  lastRead?: number | null;
}

function evidenceFits(report: ActivityReport, limit: number): boolean {
  return report.assignments.every(row => row.observedAt <= limit)
    && report.samples.every(row => row.observedAt <= limit)
    && report.environments.every(row => row.observedAt <= limit)
    && (report.children?.proofs.every(row => row.observedAt <= limit) ?? true)
    && report.transitions.every(row => row.at <= limit);
}
type Feed = boolean | "workspace";
type ViewerWorkspace = WorkspaceView & { questionRevision: string; questionCopies: readonly (readonly [string, string])[] };
interface Session { lane: "actions" | "checks" | "detail" | "shared"; channel: Channel | null; client: string; scope: string; unverified: boolean; origin: string; until: number; feed: Feed }

export class Refused extends Error {}

function requireSenders(state: State, ids: readonly string[]): void {
  const paired = new Set(state.peers.filter(peer => !peer.revoked && peer.role === "receive").map(peer => peerId(peer.key)));
  if (new Set(ids).size !== ids.length || ids.some(id => !paired.has(id))) {
    throw new Error("Choose distinct identities of paired senders.");
  }
}

type ReceiverProjectStatus =
  | { readonly health: "current" }
  | { readonly health: "unavailable" }
  | { readonly health: "changed"; readonly reason: ProjectChangeReason | "project-removed" | "sender-removed" };

/** Receiver-side sessions and reports never outlive this server. */
export class Receiver {
  #invite: { origin: string; secret: string; until: number; id: string } | null = null;
  readonly #sessions = new Map<string, Session>();
  readonly #rate = new Map<string, { until: number; count: number }>();
  readonly #summaryRate = new Map<string, { until: number; count: number }>();
  readonly details: PlanDetails;
  readonly checks: Checks;
  readonly #checkPeers = new Set<string>();
  readonly #checkRate = new Map<string, { until: number; count: number }>();
  readonly #detailPeers = new Map<string, boolean>();

  planDetailIndex(viewer: string, describe: boolean) {
    return this.details.index(viewer, relationship => this.#detailPeers.get(relationship), describe);
  }

  planDetailIndices(viewers: readonly string[]) {
    return this.details.indices(viewers, relationship => this.#detailPeers.get(relationship));
  }

  planDetailCopy(viewer: string, project: string, revision: string) {
    return this.details.copy(viewer, project, revision, relationship => this.#detailPeers.get(relationship));
  }
  readonly #detailRate = new Map<string, { at: number; part: boolean }[]>();
  readonly #actionPeers = new Set<string>();
  readonly #actionRates = new Map<string, number[]>();
  readonly #actions: ActionEvidence;
  readonly #workspaceRate = new Map<string, { until: number; count: number }>();
  readonly #latest = new Map<string, Report>();
  readonly #seen = new Map<string, number>();
  readonly #reportSeen = new Map<string, number>();
  readonly #readSeen = new Map<string, number>();
  readonly #upgrade = new Set<string>();
  readonly #paused = new Set<string>();
  readonly #store: MachineStore;
  readonly #identity: Identity;
  readonly #now: () => number;
  readonly #versions: number[] | undefined;
  readonly #tick: () => number;
  readonly summaries: PlanSummaries;
  readonly #workspace: ReceiverWorkspace;
  readonly #history: ReceiverHistory;
  readonly #snapshotOwners: SnapshotApprovals | undefined;
  readonly #snapshotAuthority: SnapshotAuthority | undefined;
  readonly #workspacePeers = new Set<string>();
  readonly #log: Log;
  #epoch = 0;

  constructor(store: MachineStore, identity: Identity, now: () => number, versions?: number[], tick = () => performance.now(),
    authority?: SnapshotAuthority, snapshotOwners?: SnapshotApprovals, checks?: Checks, log: Log = noLog) {
    this.#store = store;
    this.#identity = identity;
    this.#now = now;
    this.#versions = versions;
    this.#tick = tick;
    this.#log = log;
    this.summaries = new PlanSummaries(store, now, tick);
    this.#snapshotOwners = snapshotOwners;
    this.#snapshotAuthority = authority;
    this.#workspace = new ReceiverWorkspace(now, tick);
    this.#actions = new ActionEvidence(store.home, now, tick);
    this.checks = checks ?? new Checks(store, now, () => []);
    this.details = new PlanDetails(store, now, tick, state => this.#workspaceAuthority(state));
    this.#history = new ReceiverHistory(now, tick);
  }

  workspaceCompatibility(relationship: string) {
    return this.#workspacePeers.has(relationship) ? "ready" : "unavailable";
  }

  disconnect(): void {
    this.suspend();
    this.#latest.clear();
    this.#reportSeen.clear();
    this.#readSeen.clear();
    this.#seen.clear();
    this.#paused.clear();
    this.#upgrade.clear();
    this.summaries.clear();
    this.details.clear();
    this.#detailPeers.clear();
    this.#actionPeers.clear();
    this.#actions.clear();
    this.#checkPeers.clear();
    this.checks.clear();
    this.#workspace.clear();
    this.#history.clear();
    this.#workspacePeers.clear();
  }

  suspend(): void {
    this.#epoch++;
    this.#invite = null;
    this.#sessions.clear();
  }

  workspace(viewer: string | undefined, details = false, actions = false) {
    const state = this.#store.read();
    const source = this.#snapshotSource(state);
    const authority = this.#workspaceAuthority(state);
    const view = this.#workspace.view(viewer, source, authority, details);
    return details && actions ? this.#actions.view(viewer, view, source, authority) : view;
  }

  companionActionLanes(viewers: ReadonlySet<string>, state: State) {
    const source = this.#snapshotSource(state);
    const authority = this.#workspaceAuthority(state);
    return new Map([...viewers].map(viewer => [viewer, this.#actions.changeLanes(viewer, source, authority)]));
  }

  workspaces(viewers: readonly string[]): ReadonlyMap<string, ViewerWorkspace> {
    if (!viewers.length) return new Map();
    const state = this.#store.read();
    const source = this.#snapshotSource(state);
    const authority = this.#workspaceAuthority(state);
    const views = this.#workspace.views(viewers, source, authority);
    return new Map([...views].map(([viewer, view]) => [viewer, {
      ...this.#actions.view(viewer, view, source, authority),
      questionRevision: view.questionRevision, questionCopies: view.questionCopies,
    }] as const));
  }

  #workspaceAuthority(state: State) {
    return this.#snapshotAuthority ?? this.#snapshotOwners?.forState(state);
  }

  history(details = false) {
    return this.#history.index(this.#store.read(), details);
  }

  historyCopy(scope: string, revision: string) {
    return this.#history.copy(this.#store.read(), scope, revision);
  }

  #snapshotSource(state: State): LiveSnapshotSource {
    return (key, scope) => {
      const peer = state.peers.find(one => one.key === key && one.role === "receive" && !one.revoked && one.relationship === scope.relationship);
      if (!peer || !state.receiverProjects) return undefined;
      if (scope.feed === "quota") return peer.label;
      const project = state.receiverProjects.find(one => one.id === scope.project && one.generation === scope.receiverGeneration);
      const grant = state.grants.find(one => one.id === scope.grant && one.peer === key && !one.revoked && one.approval
        && one.sender.generation === scope.senderGeneration && one.consentVersion === REPORT_CONSENT);
      if (!project?.senders.includes(peerId(key)) || !grant || !sameProject(project, grant.receiver)) return undefined;
      if (scope.feed === "plans" && (project.summarySource?.generation !== scope.sourceGeneration
        || activeSummaryGrant(state, project)?.id !== scope.grant)) return undefined;
      return peer.label;
    };
  }

  addProject(label: string, fingerprint: string, senders: string[], expected?: string): string {
    return this.#store.change(state => {
      requireRevision(state, expected);
      const projects = state.receiverProjects;
      if (!projects) throw new Error("A private receiver is required.");
      if (projects.some(project => project.fingerprint === fingerprint || project.label === label)) {
        throw new Error("A project already uses this fingerprint or label.");
      }
      requireSenders(state, senders);
      const id = randomBytes(32).toString("hex");
      projects.push({ id, generation: randomUUID(), fingerprint, label, senders });
      return id;
    });
  }

  expectSenders(id: string, senders: string[], expected?: string): void {
    this.#store.change(state => {
      requireRevision(state, expected);
      const project = state.receiverProjects?.find(project => project.id === id);
      if (!project) throw new Error("Choose a receiver project from status.");
      requireSenders(state, senders);
      const removed = new Set(project.senders.filter(sender => !senders.includes(sender)));
      for (const grant of state.grants) {
        if (removed.has(peerId(grant.peer)) && grant.sender.fingerprint === project.fingerprint) {
          this.#store.endGrant(grant, true, "sender-removed");
        }
      }
      project.senders = senders;
    });
    this.refresh();
  }

  removeProject(id: string, expected?: string): void {
    this.#store.change(state => {
      requireRevision(state, expected);
      const projects = state.receiverProjects;
      const current = projects?.find(project => project.id === id);
      if (!projects || !current) throw new Error("Choose a receiver project from status.");
      state.receiverProjects = projects.filter(project => project.id !== id);
      state.correlations = state.correlations.filter(one => one.project.id !== id);
      for (const grant of state.grants) {
        if (grant.receiver?.id === id || (!grant.receiver && grant.sender.fingerprint === current.fingerprint)) {
          this.#store.endGrant(grant, true, "project-removed");
        }
      }
    });
    this.refresh();
  }

  invite(address: string, name: string, expected?: string): string {
    this.#store.change(state => {
      requireRevision(state, expected);
      if (state.peers.some(peer => !peer.revoked && peer.role === "send")) throw new Error("Revoke the sending relationship before becoming a receiver.");
      if (state.peers.some(peer => !peer.revoked && peer.label === name)) throw new Error("Choose a different local machine name.");
      state.label = name;
      if (state.receiverProjects === undefined) state.mode = "host";
    });
    const secret = randomText();
    this.#invite = { origin: address, secret, until: this.#now() + INVITE_MS, id: randomUUID() };
    return Buffer.from(JSON.stringify(invitation.parse({ version: 1, origin: address, key: this.#identity.publicKey, secret }))).toString("base64url");
  }

  invitation() {
    const current = this.#invite;
    if (!current || current.until <= this.#now()) {
      this.#invite = null;
      return null;
    }
    return { id: current.id, expiresAt: current.until };
  }

  cancelInvitation(id?: string) {
    if (id !== undefined && this.#invite?.id !== id) throw new SharingConflict();
    this.#invite = null;
  }

  async start(address: string, input: z.infer<typeof opening>, feed: Feed = false) {
    const summary = feed === true;
    const workspace = feed === "workspace";
    const now = this.#now();
    for (const [id, row] of this.#sessions) if (row.until <= now) this.#sessions.delete(id);
    const { client, scope } = input.hello;
    const lane = scope.kind === "detail" || scope.kind === "checks" || scope.kind === "actions" ? scope.kind : "shared";
    const sessions = [...this.#sessions.values()].filter(one => one.feed === feed && one.lane === lane);
    if (sessions.length >= (summary ? PEER_LIMIT * GRANT_LIMIT : PEER_LIMIT * SESSIONS_PER_PEER + UNVERIFIED_SESSIONS)) {
      throw new Refused("Machine requests exceeded their limit.");
    }
    if (summary !== (input.hello.feeds.summary !== undefined) || (summary && scope.kind !== "grant")
      || workspace !== (scope.kind === "workspace" || lane !== "shared")) {
      throw new Refused("Machine feed refused.");
    }
    const state = this.#store.read();
    const peer = state.peers.find(peer => peer.role === "receive" && peer.key === client && peer.origin === address);
    const known = scope.kind !== "pair" && peer?.relationship === scope.relationship;
    if (feed && (!known || peer.revoked)) throw new Refused("Separate machine feeds require a paired source.");
    const rate = workspace ? this.#workspaceRate : summary ? this.#summaryRate : this.#rate;
    const admission = known ? client + "/admission" : "unverified";
    if (lane === "shared" && !this.#budget(admission, known ? 240 : 60, rate)) throw new Refused("Machine requests exceeded their limit.");
    if (!authentic(address, input)) throw new Refused("Machine pairing or proof refused.");
    if (input.hello.server !== this.#identity.publicKey) return refusal(this.#identity, address, input);
    const pairing = scope.kind === "pair" && this.#invite?.origin === address && this.#invite.until > now && (!peer || peer.revoked);
    if (!known && !pairing && scope.kind !== "peer") throw new Refused("Machine pairing or proof refused.");
    const scopeKey = JSON.stringify([scope, feed]);
    const count = sessions.filter(one => known ? one.client === client : one.unverified).length;
    if (scope.kind === "checks") {
      if (!this.#checkPeers.has(scope.relationship)) throw new Refused("Check opening refused.");
      if (count || !this.#budget(client, GRANT_LIMIT * 4, this.#checkRate)) throw new Refused("Check requests exceeded their limit.");
    } else if (scope.kind === "detail") {
      for (const [key, rates] of this.#detailRate) {
        const active = rates.filter(row => row.at > now - 60_000);
        if (active.length) this.#detailRate.set(key, active);
        else this.#detailRate.delete(key);
      }
      const rates = this.#detailRate.get(client) ?? [];
      // A paired sender can abandon a hello on opt-out. Only a proven control opening
      // may supersede that unused slot. A pending hello or exchange still owns it.
      const prior = sessions.find(one => one.client === client);
      if (!this.#detailPeers.get(scope.relationship) || (prior && (scope.part || !prior.channel)) || rates.length >= 192 ||
        (scope.part && rates.filter(row => row.part).length >= 128)) throw new Refused("Detail opening refused.");
      if (prior?.channel) this.#sessions.delete(prior.channel.id);
      rates.push({ at: now, part: scope.part });
      this.#detailRate.set(client, rates);
    } else if (scope.kind === "actions") {
      const tick = this.#tick();
      const recent = (this.#actionRates.get(scope.relationship) ?? []).filter(at => at > tick - ACTION_FRESH_MS);
      const prior = sessions.find(one => one.client === client);
      if (!this.#actionPeers.has(scope.relationship) || (prior && !prior.channel) || recent.length >= ACTION_RATE) throw new Refused("Action opening refused.");
      if (prior?.channel) this.#sessions.delete(prior.channel.id);
      recent.push(tick);
      this.#actionRates.set(scope.relationship, recent);
    } else if (count >= (summary ? GRANT_LIMIT : known ? SESSIONS_PER_PEER : UNVERIFIED_SESSIONS) ||
        sessions.some(one => one.client === client && one.scope === scopeKey) ||
        (known && !this.#budget(client + "/" + scopeKey, 35, rate))) throw new Refused("Machine requests exceeded their limit.");
    if (!summary && known && scope.kind === "grant" && !state.grants.some(grant => grant.id === scope.id && grant.peer === client) &&
        !this.#budget(client + "/new-grant", 40)) throw new Refused("Machine requests exceeded their limit.");
    const id = randomUUID();
    const session: Session = { lane, channel: null, client, scope: scopeKey, unverified: !known, origin: address, until: now + SESSION_MS, feed };
    this.#sessions.set(id, session);
    try {
      const { answer, channel } = await accept(this.#identity, address, input, id, workspace ? WORKSPACE_CHANNEL_VERSIONS : this.#versions);
      if (this.#sessions.get(id) !== session) throw new Refused("Machine session expired.");
      session.channel = channel;
      return answer;
    } catch (error) {
      this.#sessions.delete(id);
      throw error;
    }
  }

  async exchange(address: string, input: z.infer<typeof envelope>, feed: Feed = false) {
    const session = this.#sessions.get(input.id);
    if (session?.origin !== address || session.until <= this.#now() || session.channel === null || session.feed !== feed) {
      throw new Refused("Machine session expired or replayed.");
    }
    const { channel } = session;
    const epoch = this.#epoch;
    // One request and one response per key pair. A new exchange requires fresh mutual proof.
    session.channel = null;
    if (session.lane === "shared") this.#sessions.delete(input.id);
    try {
      return await this.#respond(address, input, feed, channel, session.until, epoch);
    } finally { if (session.lane !== "shared") this.#sessions.delete(input.id); }
  }

  async #respond(address: string, input: z.infer<typeof envelope>, feed: Feed, channel: Channel, until: number, epoch: number) {
    if (input.sequence !== 1) throw new Refused("Machine sequence refused.");
    const message = request.parse(await channel.open("request", input));
    if (epoch !== this.#epoch || until <= this.#now()) throw new Refused("Machine session expired.");
    if (channel.scope.kind === "detail") {
      const { relationship, part } = channel.scope;
      if (channel.version !== 4 || message.action !== "plan-detail" || part !== (message.kind === "part")
        || !this.#detailPeers.get(relationship) || message.relationship !== relationship
        || !this.#store.read().peers.some(peer => peer.key === channel.peer && peer.relationship === relationship
          && peer.origin === address && !peer.revoked && peer.role === "receive")) throw new Refused("Detail feed refused.");
      const result = this.details.accept(channel.peer, message);
      const sealed = await channel.seal("response", input.sequence, result);
      if (epoch !== this.#epoch) throw new Refused("Machine session expired.");
      return sealed;
    }
    if (channel.scope.kind === "actions") {
      const { relationship } = channel.scope;
      const state = this.#store.read();
      if (channel.version !== 4 || message.action !== "human-actions" || !this.#actionPeers.has(relationship)
          || !state.peers.some(peer => peer.key === channel.peer && peer.role === "receive" && !peer.revoked
            && peer.relationship === relationship && peer.origin === address)) throw new Refused("Action feed refused.");
      const source = this.#snapshotSource(state);
      const authority = this.#workspaceAuthority(state);
      const receipts = this.#actions.accept(channel.peer, relationship, message, source, authority, (current, destination) => {
        const candidates = (state.snapshots?.rows ?? []).flatMap(row => {
          const scope = row.confirmed?.selection.scope;
          return scope?.feed === "questions" && scope.relationship === destination && scope.project === current.project
            && scope.receiverGeneration === current.receiverGeneration && source(row.peer, scope)
            && approvedSnapshot(authority, row.peer, scope) ? [row.peer] : [];
        });
        return candidates.length === 1 ? candidates[0] : undefined;
      });
      const sealed = await channel.seal("response", input.sequence, typeof receipts === "string" ? { status: receipts } : { status: "action-receipts", receipts });
      if (epoch !== this.#epoch) throw new Refused("Machine session expired.");
      return sealed;
    }
    if (message.action === "plan-detail" || message.action === "human-actions") throw new Refused("Machine feed refused.");
    const answer = message.action === "pull-checks" || message.action === "workspace-update" || message.action === "workspace-decisions" || message.action === "timeline-history"
      ? this.#applyWorkspace(address, channel, feed, message)
      : this.#store.change(state => {
      if (message.action === "summary-check" || message.action === "summary-update") {
        if (feed !== true || channel.scope.kind !== "grant") throw new Refused("Machine feed refused.");
        const { id, relationship } = channel.scope;
        const peer = state.peers.find(one => one.key === channel.peer && one.origin === address
          && one.relationship === relationship && one.role === "receive" && !one.revoked);
        if (!peer) return { status: "revoked" } as const;
        this.#seen.set(peer.key, this.#now());
        if (channel.version === null || channel.summaryVersion === null) return { status: "update-required" } as const;
        if (!state.receiverProjects) return { status: "summary-unsupported" } as const;
        const grant = state.grants.find(one => one.id === id && one.peer === peer.key && !one.revoked);
        if (!grant) return { status: "revoked" } as const;
        if (!grant.approval || !grant.receiver) return { status: "pending" } as const;
        if (grant.consentVersion !== REPORT_CONSENT) return { status: "consent-required" } as const;
        return this.summaries.apply(state, grant, message, channel.summaryVersion);
      }
      if (feed) throw new Refused("Machine feed refused.");
      return this.#apply(state, channel, address, message);
    });
    const sealed = await channel.seal("response", input.sequence, answer);
    if (epoch !== this.#epoch) throw new Refused("Machine session expired.");
    return sealed;
  }

  #applyWorkspace(address: string, channel: Channel, feed: Feed,
    message: Extract<Request, { action: "workspace-update" | "workspace-decisions" | "timeline-history" | "pull-checks" }>): Response {
    if (feed !== "workspace" || (channel.scope.kind !== "workspace" && channel.scope.kind !== "checks")
      || (channel.scope.kind === "checks") !== (message.action === "pull-checks")) throw new Refused("Machine feed refused.");
    if (channel.version === null) return { status: "update-required" };
    const { relationship } = channel.scope;
    const state = this.#store.read();
    const peer = state.peers.find(one => one.key === channel.peer && one.origin === address && one.role === "receive"
      && one.relationship === relationship && !one.revoked);
    if (!peer) return { status: "revoked" };
    if (message.action === "pull-checks") {
      if (channel.version !== 4 || !this.#checkPeers.has(relationship) || message.relationship !== relationship) return { status: "workspace-denied" };
      return { status: this.checks.accept(peer.key, message) ? "accepted" : "workspace-denied" };
    }
    if (message.action === "timeline-history") {
      if (!hasHistory(channel.version)) return { status: "update-required" };
      this.#workspace.prune(this.#snapshotSource(state), this.#workspaceAuthority(state));
      return { status: this.#history.accept(state, peer.key, relationship, message, this.#workspace.occupied(state).size) };
    }
    if (message.action === "workspace-decisions") {
      const approvals = this.#snapshotOwners;
      if (!approvals || !state.receiverProjects) return { status: "update-required" };
      if (message.decisions.some(({ offer }) => offer.relationship !== relationship)) throw new Refused("Machine feed refused.");
      if (message.features && channel.version !== 4) return { status: "update-required" };
      const features = mutualFeatures(message.features);
      if (channel.version === 4 && features.some(row => row.name === "pull-checks")) this.#checkPeers.add(relationship);
      else this.#checkPeers.delete(relationship);
      this.#detailPeers.set(relationship, channel.version === 4 && features.some(row => row.name === "plan-detail"));
      if (channel.version === 4 && features.some(row => row.name === "human-actions")) this.#actionPeers.add(relationship);
      else this.#actionPeers.delete(relationship);
      if (message.history !== undefined) {
        if (!hasHistory(channel.version)) return { status: "update-required" };
        const settings = message.history;
        const newer = settings.filter(setting => {
          const source = historySource(state, peer.key, relationship, setting);
          return source && setting.permission.revision > (source.grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION).revision;
        });
        if (newer.length) this.#store.change(saved => {
          for (const setting of newer) {
            const source = historySource(saved, peer.key, relationship, setting);
            if (!source) continue;
            const previous = source.grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
            if (setting.permission.revision > previous.revision) source.grant.historyPermission = setting.permission;
          }
        });
        if (newer.length) this.#history.prune(this.#store.read());
        else this.#history.prune(state);
      } else {
        this.#history.prune(state);
      }
      this.#workspacePeers.add(relationship);
      return { status: "workspace-decisions", ...(channel.version === 4 && { features }), decisions: message.decisions.map(decision =>
        approvals.receiveDecision(peer.key, decision, this.#history.size, hasHistory(channel.version))) };
    }
    if (message.scope.relationship !== relationship) throw new Refused("Machine feed refused.");
    this.#seen.set(peer.key, this.#now());
    this.#history.prune(state);
    const status = this.#workspace.accept(peer.key, message, this.#snapshotSource(state), this.#history.size, state, this.#workspaceAuthority(state));
    return { status: !hasHistory(channel.version) && status === "workspace-capacity" ? "workspace-denied" : status };
  }

  #apply(state: State, channel: Channel, address: string, message: Exclude<Request, { action: "human-actions" | "plan-detail" | "summary-check" | "summary-update" | "workspace-update" | "workspace-decisions" | "timeline-history" | "pull-checks" }>): Response {
    const { peer: key, scope } = channel;
    if (scope.kind === "pair" && message.action === "pair") {
      const invite = this.#invite;
      if (invite?.origin !== address || invite.until <= this.#now() ||
          !timingSafeEqual(Buffer.from(invite.secret), Buffer.from(message.secret)) ||
          !state.label || state.label === message.label || state.peers.some(peer => !peer.revoked && (peer.role === "send" || peer.label === message.label))) {
        throw new Refused("Machine invitation refused. Check the invitation and choose distinct machine names.");
      }
      const old = state.peers.findIndex(peer => peer.key === key);
      const previous = state.peers[old];
      if (previous && (!previous.revoked || previous.relationship === message.relationship)) throw new Refused("The old relationship must be revoked before pairing again.");
      if (!previous && state.peers.length >= PEER_LIMIT) throw new Refused("The receiver's machine limit is full.");
      const { relationship } = message;
      const paired = { key, label: message.label, role: "receive", origin: address, revoked: false, notify: false, relationship } as const;
      if (old < 0) state.peers.push(paired);
      else state.peers[old] = paired;
      this.#invite = null;
      return { status: "paired", label: state.label, relationship };
    }
    const peer = state.peers.find(peer => peer.key === key && peer.role === "receive" && peer.origin === address);
    if (!peer || scope.kind === "pair" || scope.relationship !== peer.relationship) {
      if (scope.kind === "peer" && (message.action === "revoke" || message.action === "ack")) return { status: "revoked" };
      throw new Refused("Machine pairing required.");
    }
    if (scope.kind === "peer") {
      if (message.action === "revoke") {
        this.#store.endPeer(state, peer, false, "peer-revoked");
        peer.notify = false;
      } else if (message.action === "ack" && peer.revoked) peer.notify = false;
      else if (message.action !== "check") throw new Refused("Machine request has the wrong scope.");
      if (!peer.revoked) this.#seen.set(key, this.#now());
      if (!state.label) throw new Refused("Machine label is missing.");
      return peer.revoked ? { status: "revoked" } : { status: "paired", label: state.label, relationship: peer.relationship };
    }
    if (scope.kind !== "grant") throw new Refused("Machine request has the wrong scope.");
    if (peer.revoked) return { status: "revoked" };
    let grant = state.grants.find(grant => grant.id === scope.id);
    if (grant && grant.peer !== peer.key) throw new Refused("Project grant refused.");
    if (!grant) {
      if (message.action === "revoke" || message.action === "ack") return { status: "revoked" };
      if (message.action !== "offer") throw new Refused("Project grant refused.");
      const owned = state.grants.filter(grant => grant.peer === peer.key);
      if (state.receiverProjects && owned.some(one => !one.revoked && one.sender.fingerprint === message.project.fingerprint)) {
        throw new Refused("This sender already has a grant for the project fingerprint.");
      }
      if (owned.filter(grant => !grant.revoked).length >= GRANT_LIMIT || owned.length >= GRANT_RECORD_LIMIT) throw new Refused("The sender's project limit is full.");
      grant = { id: scope.id, peer: key, sender: message.project, receiver: null, approval: null, revoked: false, notify: false };
      state.grants.push(grant);
    }
    if (message.action === "offer" && !sameProject(grant.sender, message.project)) throw new Refused("Project selection changed.");
    if (message.action === "revoke") {
      this.#store.endGrant(grant, false, "peer-revoked");
      grant.notify = false;
    }
    if (grant.receiver && !grant.revoked) {
      const status = this.#projectStatus(state, grant.receiver, peerId(peer.key));
      if (status.health === "changed") this.#store.endGrant(grant, true, status.reason);
      else if (status.health === "unavailable") {
        if (!this.#paused.has(grant.id)) this.#log("approval-paused", { code: "project-unavailable" });
        this.#paused.add(grant.id);
        this.#latest.delete(grant.id);
        return { status: "project-unavailable" };
      }
    }
    if (this.#paused.delete(grant.id) && !grant.revoked && grant.receiver) this.#log("approval-resumed");
    if (grant.revoked) {
      if (message.action === "ack") grant.notify = false;
      this.#latest.delete(grant.id);
      return { status: "revoked" };
    }
    if (message.action === "pair" || message.action === "ack") throw new Refused("Machine request has the wrong scope.");
    this.#seen.set(key, this.#now());
    if (!grant.receiver || !grant.approval) {
      if (message.action === "report") throw new Refused("Project grant awaits local approval.");
      return { status: "pending" };
    }
    if (channel.version === null) {
      this.#upgrade.add(grant.id);
      this.#latest.delete(grant.id);
      return { status: "update-required" };
    }
    this.#upgrade.delete(grant.id);
    if (grant.consentVersion !== REPORT_CONSENT || (message.action === "offer" && message.consentVersion !== REPORT_CONSENT)) {
      return { status: "consent-required" };
    }
    if (message.action === "report") {
      if (message.version !== channel.version || message.snapshot.version > channel.version || message.approval !== grant.approval ||
          !sameProject(grant.sender, message.project) || !sameProject(grant.receiver, message.receiver)) {
        throw new Refused("Report did not match the approved project or feed version.");
      }
      const { sentAt, snapshot } = message;
      const seen = this.#now();
      if (snapshot.grantId !== grant.id || Math.abs(sentAt - seen) > REPORT_CLOCK_TOLERANCE
          || !evidenceFits(snapshot, Math.min(seen, sentAt) + REPORT_CLOCK_TOLERANCE)
          || sentAt < (this.#latest.get(grant.id)?.sentAt ?? 0)) {
        throw new Refused("The report clock or grant does not match.");
      }
      this.#latest.set(grant.id, { grant: grant.id, peer: peerId(key), name: peer.label,
        target: grant.receiver, snapshot, seen, sentAt, receivedTick: this.#tick() });
      this.#reportSeen.set(grant.id, seen);
      if (snapshot.readHealth === "ok" && snapshot.sampleHealth !== "failed" && snapshot.sampleHealth !== "unread") {
        this.#readSeen.set(grant.id, Math.min(seen, sentAt));
      }
      return { status: "accepted" };
    }
    const correlation = state.correlations.find(one => sameProject(one.project, grant.receiver));
    if (!correlation) throw new Refused("Project correlation key is unavailable.");
    return { status: "approved", project: grant.receiver, approval: grant.approval, correlation: correlation.key };
  }

  #projectStatus(state: State, selection: Selection, sender?: string): ReceiverProjectStatus {
    if (!state.receiverProjects) return checkProjectStatus(this.#store.home, selection);
    const project = state.receiverProjects.find(project => sameProject(project, selection));
    if (!project) return { health: "changed", reason: "project-removed" };
    if (sender !== undefined && !project.senders.includes(sender)) return { health: "changed", reason: "sender-removed" };
    return { health: "current" };
  }

  approve(id: string, input: string, expected?: string, fingerprint?: string): void {
    this.#store.change(state => {
      requireRevision(state, expected);
      const grant = state.grants.find(one => one.id === id && !one.revoked);
      const peer = state.peers.find(one => one.key === grant?.peer && one.role === "receive" && !one.revoked);
      if (!grant || !peer) throw new Error("Choose a pending project grant from machine sharing status.");
      const explicit = state.receiverProjects?.find(project => project.id === input && project.fingerprint === fingerprint &&
        project.senders.includes(peerId(peer.key)));
      if (state.receiverProjects && !explicit) throw new Error("Choose a receiver project with the matching fingerprint and expected sender.");
      const local = explicit ? { id: explicit.id, generation: explicit.generation, fingerprint: explicit.fingerprint }
        : registeredProject(this.#store.home, input, true);
      if (local.fingerprint !== grant.sender.fingerprint || (fingerprint !== undefined && local.fingerprint !== fingerprint)) {
        throw new Error("The origin fingerprints differ. Compare the selected project's fingerprint and request fresh approval.");
      }
      if (grant.receiver && !sameProject(grant.receiver, local)) throw new Error("Revoke the old grant and request new approval.");
      if (state.grants.some(one => one.id !== grant.id && one.peer === grant.peer && !one.revoked && sameProject(one.receiver, local))) {
        throw new Error("This machine already has an active grant for the registered project.");
      }
      grant.receiver = local;
      grant.approval ??= randomUUID();
      grant.consentVersion = REPORT_CONSENT;
      if (!state.correlations.some(one => sameProject(one.project, local))) state.correlations.push({ project: local, key: randomText() });
    });
  }

  async refreshProjects(signal: AbortSignal): Promise<void> {
    const state = this.#store.read();
    if (state.receiverProjects) return;
    const receive = new Set(state.peers.filter(peer => peer.role === "receive" && !peer.revoked).map(peer => peer.key));
    const projects = new Map(state.correlations.map(({ project }) => [project.generation, project]));
    for (const grant of state.grants) {
      if (!grant.revoked && grant.receiver && receive.has(grant.peer)) {
        projects.set(grant.receiver.generation, grant.receiver);
      }
    }
    for (const project of projects.values()) {
      if (signal.aborted) return;
      await refreshProject(this.#store.home, project);
    }
  }

  /** Local grants only. Called as part of live refresh and also before exposing the latest report. */
  refresh(): State {
    const saved = this.#store.read();
    const hasGrants = saved.correlations.length > 0 || saved.peers.some(peer => peer.role === "receive" && !peer.revoked);
    if (hasGrants) this.#refreshGrants();
    else {
      this.#latest.clear();
      this.#seen.clear();
      this.#reportSeen.clear();
      this.#readSeen.clear();
      this.#paused.clear();
      this.#upgrade.clear();
    }
    const state = hasGrants ? this.#store.read() : saved;
    const relationships = new Set(state.peers.filter(peer => peer.role === "receive" && !peer.revoked).map(peer => peer.relationship));
    for (const relationship of this.#workspacePeers) if (!relationships.has(relationship)) this.#workspacePeers.delete(relationship);
    for (const relationship of this.#actionPeers) if (!relationships.has(relationship)) this.#actionPeers.delete(relationship);
    for (const relationship of this.#actionRates.keys()) if (!relationships.has(relationship)) this.#actionRates.delete(relationship);
    for (const id of this.#checkPeers) if (!relationships.has(id)) this.#checkPeers.delete(id);
    for (const id of this.#detailPeers.keys()) if (!relationships.has(id)) this.#detailPeers.delete(id);
    const authority = this.#workspaceAuthority(state);
    this.details.prune(state, authority);
    this.summaries.prune(state);
    this.#workspace.prune(this.#snapshotSource(state), authority);
    this.#actions.prune(this.#snapshotSource(state), authority);
    this.#history.prune(state);
    this.latest(false);
    return state;
  }

  #refreshGrants(): void {
    this.#store.change(state => {
      const checked = new Map<string, ReceiverProjectStatus>();
      const current = (selection: Selection) => {
        const previous = checked.get(selection.generation);
        if (previous !== undefined) return previous;
        const matches = this.#projectStatus(state, selection);
        checked.set(selection.generation, matches);
        return matches;
      };
      state.correlations = state.correlations.filter(one => current(one.project).health !== "changed");
      const active = new Set<string>();
      for (const grant of state.grants) {
        if (grant.revoked || !grant.receiver || !state.peers.some(peer => peer.key === grant.peer && peer.role === "receive" && !peer.revoked)) continue;
        const status = state.receiverProjects ? this.#projectStatus(state, grant.receiver, peerId(grant.peer)) : current(grant.receiver);
        if (status.health === "unavailable") {
          if (!this.#paused.has(grant.id)) this.#log("approval-paused", { code: "project-unavailable" });
          this.#paused.add(grant.id);
        } else {
          if (this.#paused.delete(grant.id) && status.health === "current") this.#log("approval-resumed");
        }
        if (status.health === "changed") this.#store.endGrant(grant, true, status.reason);
        else if (status.health === "current") active.add(grant.id);
      }
      for (const id of this.#latest.keys()) if (!active.has(id)) this.#latest.delete(id);
      const peers = new Set(state.peers.filter(one => !one.revoked).map(one => one.key));
      for (const key of this.#seen.keys()) if (!peers.has(key)) this.#seen.delete(key);
      const known = new Set(state.grants.filter(one => !one.revoked).map(one => one.id));
      for (const id of this.#reportSeen.keys()) if (!known.has(id)) this.#reportSeen.delete(id);
      for (const id of this.#readSeen.keys()) if (!known.has(id)) this.#readSeen.delete(id);
      for (const id of this.#upgrade) if (!known.has(id)) this.#upgrade.delete(id);
      for (const id of this.#paused) if (!known.has(id)) this.#paused.delete(id);
    });
  }

  latest(refresh = true): readonly Report[] {
    if (refresh) this.refresh();
    const now = this.#now();
    const tick = this.#tick();
    for (const [id, report] of this.#latest) {
      if (reportAge(report, now, tick) >= REPORT_MS) this.#latest.delete(id);
    }
    return [...this.#latest.values()];
  }

  expected(project: string, { peers, grants, receiverProjects }: State = this.refresh()): readonly ExpectedSource[] {
    const explicit = receiverProjects?.find(one => one.id === project);
    let fingerprint: string | null = null;
    if (receiverProjects) fingerprint = explicit?.fingerprint ?? null;
    else if (grants.some(grant => !grant.revoked && grant.receiver === null)) {
      try { fingerprint = projectFingerprint(this.#store.home, project); } catch { /* The local project is unavailable. */ }
    }
    const listed = grants.flatMap(grant => {
      const sender = peers.find(peer => peer.key === grant.peer && peer.role === "receive" && !peer.revoked);
      if (!sender || (explicit && !explicit.senders.includes(peerId(sender.key))) || grant.revoked || (grant.receiver ? grant.receiver.id !== project : grant.sender.fingerprint !== fingerprint)) return [];
      const activity = !grant.receiver ? "pending" : this.#paused.has(grant.id) ? "project unavailable"
        : this.#upgrade.has(grant.id) ? "update required" : grant.consentVersion !== REPORT_CONSENT ? "consent required"
        : this.#latest.has(grant.id) ? "online" : "offline";
      return [{ grant: grant.id, peer: peerId(sender.key), name: sender.label, status: activity, lastContact: this.#reportSeen.get(grant.id) ?? null,
        authenticatedAt: this.lastContact(sender.key), lastRead: this.#readSeen.get(grant.id) ?? null }];
    });
    if (!explicit) return listed;
    const missing = explicit.senders.filter(id => !listed.some(row => row.peer === id)).map(id => {
      const sender = peers.find(peer => peer.role === "receive" && peerId(peer.key) === id);
      const revoked = sender && grants.some(grant => grant.peer === sender.key && grant.revoked &&
        (grant.receiver?.id === project || (grant.receiver === null && grant.sender.fingerprint === explicit.fingerprint)));
      const status = sender === undefined ? "pairing required" : sender.revoked ? "sender revoked"
        : revoked ? "grant revoked" : "grant required";
      return { grant: id, peer: id, name: sender?.label ?? "Expected sender", status, lastContact: null,
        authenticatedAt: null, lastRead: null };
    });
    return [...listed, ...missing];
  }

  activity(project: string, state = this.refresh()) {
    if (!state.receiverProjects && !state.peers.some(peer => peer.role === "receive" && !peer.revoked)) {
      return { localName: state.label ?? "This PC", sources: [], reports: [], key: undefined };
    }
    const latest = this.latest(false);
    const sources = this.expected(project, state);
    const active = new Set(sources.map(row => row.grant));
    const reports = latest.filter(row => row.target.id === project && active.has(row.grant)
      && state.grants.some(grant => grant.id === row.grant && sameProject(grant.receiver, row.target)));
    const key = state.correlations.find(row => row.project.id === project)?.key;
    return {
      localName: state.label ?? "This PC", sources, reports,
      key: key === undefined ? undefined : Buffer.from(key, "base64url"),
    };
  }

  seen(key: string): number | null {
    const seen = this.#seen.get(key);
    return seen !== undefined && seen + REPORT_MS > this.#now() ? seen : null;
  }

  lastContact(key: string): number | null { return this.#seen.get(key) ?? null; }

  needsUpdate(id: string): boolean { return this.#upgrade.has(id); }
  paused(id: string): boolean { return this.#paused.has(id); }

  #budget(key: string, max: number, rate = this.#rate): boolean {
    const now = this.#now();
    for (const [id, entry] of rate) if (entry.until <= now) rate.delete(id);
    const entry = rate.get(key);
    if (!entry) {
      if (rate.size >= PEER_LIMIT * (GRANT_LIMIT + 42)) return false;
      rate.set(key, { until: now + 60_000, count: 1 });
      return true;
    }
    if (entry.count >= max) return false;
    entry.count++;
    return true;
  }
}

/** Age never falls when the receiver clock moves backward. A forward jump expires old work on wake. */
export function reportAge(report: Pick<Report, "sentAt" | "seen" | "receivedTick">, now: number, tick: number): number {
  return Math.max(tick - report.receivedTick, now - report.seen, 0) + Math.max(0, report.seen - report.sentAt + REPORT_CLOCK_TOLERANCE);
}
