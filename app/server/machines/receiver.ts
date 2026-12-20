import { randomUUID, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { type Identity, randomText } from "../identity/index.ts";
import { accept, type Channel } from "./channel.ts";
import { projectFingerprint, registeredProject } from "./projects.ts";
import { type MachineStore, peerId, revokeGrant, revokePeer, type State } from "./state.ts";
import { envelope, type FixtureReport, opening, request, response, sameProject, type Selection } from "./wire.ts";

const INVITE_MS = 120_000;
const SESSION_MS = 15_000;
const REPORT_MS = 90_000;
const SESSIONS = 128;

type Request = z.infer<typeof request>;
type Response = z.infer<typeof response>;
interface Report { grant: string; peer: string; target: Selection; snapshot: FixtureReport; seen: number }

export function stillRegistered(home: string, saved: Selection): boolean {
  try { return sameProject(registeredProject(home, saved.id), saved); }
  catch { return false; }
}

export class Refused extends Error {}

/** Receiver-side sessions and reports never outlive this server. */
export class Receiver {
  #invite: { origin: string; secret: string; until: number } | null = null;
  readonly #sessions = new Map<string, { channel: Channel; origin: string; until: number }>();
  readonly #rate = new Map<string, { until: number; count: number }>();
  readonly #latest = new Map<string, Report>();
  readonly #seen = new Map<string, number>();
  readonly #upgrade = new Set<string>();
  readonly #store: MachineStore;
  readonly #identity: Identity;
  readonly #now: () => number;
  readonly #versions: number[] | undefined;

  constructor(store: MachineStore, identity: Identity, now: () => number, versions?: number[]) {
    this.#store = store;
    this.#identity = identity;
    this.#now = now;
    this.#versions = versions;
  }

  invite(address: string, name: string): string {
    this.#store.change(state => {
      if (state.peers.some(peer => !peer.revoked && peer.role === "send")) throw new Error("Revoke the sending relationship before becoming a receiver.");
      if (state.peers.some(peer => !peer.revoked && peer.label === name)) throw new Error("Choose a different local machine name.");
      state.label = name;
    });
    const secret = randomText();
    this.#invite = { origin: address, secret, until: this.#now() + INVITE_MS };
    return Buffer.from(JSON.stringify({ version: 1, origin: address, key: this.#identity.publicKey, secret })).toString("base64url");
  }

  start(address: string, input: z.infer<typeof opening>) {
    const now = this.#now();
    for (const [id, row] of this.#sessions) if (row.until <= now) this.#sessions.delete(id);
    if (this.#sessions.size >= SESSIONS || !this.#budget("hello", 120)) throw new Refused("Machine requests exceeded their limit.");
    const { client, scope } = input.hello;
    const state = this.#store.read();
    const peer = state.peers.find(peer => peer.role === "receive" && peer.key === client && peer.origin === address);
    const pairing = scope.kind === "pair" && this.#invite?.origin === address && this.#invite.until > now && (!peer || (peer.revoked && !peer.notify));
    if (!pairing && (scope.kind === "pair" || peer?.relationship !== scope.relationship)) throw new Refused("Machine pairing or proof refused.");
    const { answer, channel } = accept(this.#identity, address, input, randomUUID(), this.#versions);
    const budgetKey = pairing ? "pair" : JSON.stringify([client, scope]);
    if (!this.#budget(budgetKey, pairing ? 12 : 35)) throw new Refused("Machine requests exceeded their limit.");
    this.#sessions.set(channel.id, { channel, origin: address, until: now + SESSION_MS });
    return answer;
  }

  exchange(address: string, input: z.infer<typeof envelope>) {
    const session = this.#sessions.get(input.id);
    if (session?.origin !== address || session.until <= this.#now() || input.sequence !== 1) throw new Refused("Machine session expired or replayed.");
    const { channel } = session;
    const message = request.parse(channel.open("request", input));
    // One request and one response per key pair. A new exchange requires fresh mutual proof.
    this.#sessions.delete(input.id);
    const answer = this.#store.change(state => this.#apply(state, channel, address, message));
    return channel.seal("response", input.sequence, answer);
  }

  #apply(state: State, channel: Channel, address: string, message: Request): Response {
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
      if (previous && (!previous.revoked || previous.notify)) throw new Refused("The old relationship must be revoked before pairing again.");
      const { relationship } = message;
      const paired = { key, label: message.label, role: "receive", origin: address, revoked: false, notify: false, relationship } as const;
      if (old < 0) state.peers.push(paired);
      else state.peers[old] = paired;
      this.#invite = null;
      return { status: "paired", label: state.label, relationship };
    }
    const peer = state.peers.find(peer => peer.key === key && peer.role === "receive" && peer.origin === address);
    if (!peer || scope.kind === "pair" || scope.relationship !== peer.relationship) throw new Refused("Machine pairing required.");
    if (scope.kind === "peer") {
      if (message.action === "revoke") {
        revokePeer(state, peer, false);
        peer.notify = false;
      }
      else if (message.action === "ack" && peer.revoked) peer.notify = false;
      else if (message.action !== "check") throw new Refused("Machine request has the wrong scope.");
      if (!peer.revoked) this.#seen.set(key, this.#now());
      if (!state.label) throw new Refused("Machine label is missing.");
      return peer.revoked ? { status: "revoked" } : { status: "paired", label: state.label, relationship: peer.relationship };
    }
    if (peer.revoked) return { status: "revoked" };
    let grant = state.grants.find(grant => grant.id === scope.id);
    if (grant && grant.peer !== peer.key) throw new Refused("Project grant refused.");
    if (!grant) {
      if (message.action === "revoke") return { status: "revoked" };
      if (message.action !== "offer") throw new Refused("Project grant refused.");
      grant = { id: scope.id, peer: key, sender: message.project, receiver: null, revoked: false, notify: false };
      state.grants.push(grant);
    }
    if (message.action === "offer" && !sameProject(grant.sender, message.project)) throw new Refused("Project selection changed.");
    if (message.action === "revoke") {
      revokeGrant(grant, false);
      grant.notify = false;
    }
    if (grant.receiver && !grant.revoked && !stillRegistered(this.#store.home, grant.receiver)) revokeGrant(grant, true);
    if (grant.revoked) {
      if (message.action === "ack") grant.notify = false;
      this.#latest.delete(grant.id);
      return { status: "revoked" };
    }
    if (message.action === "pair" || message.action === "ack") throw new Refused("Machine request has the wrong scope.");
    this.#seen.set(key, this.#now());
    if (!grant.receiver) {
      if (message.action === "report") throw new Refused("Project grant awaits local approval.");
      return { status: "pending" };
    }
    if (channel.version === null) {
      this.#upgrade.add(grant.id);
      this.#latest.delete(grant.id);
      return { status: "update-required" };
    }
    this.#upgrade.delete(grant.id);
    if (message.action === "report") {
      if (message.version !== channel.version || !sameProject(grant.sender, message.project) || !sameProject(grant.receiver, message.receiver)) {
        throw new Refused("Report did not match the approved project or feed version.");
      }
      this.#latest.set(grant.id, { grant: grant.id, peer: peerId(key), target: grant.receiver, snapshot: message.snapshot, seen: this.#now() });
      return { status: "accepted" };
    }
    const correlation = state.correlations.find(one => sameProject(one.project, grant.receiver));
    if (!correlation) throw new Refused("Project correlation key is unavailable.");
    return { status: "approved", project: grant.receiver, correlation: correlation.key };
  }

  approve(id: string, input: string): void {
    this.#store.change(state => {
      const grant = state.grants.find(one => one.id === id && !one.revoked);
      const peer = state.peers.find(one => one.key === grant?.peer && one.role === "receive" && !one.revoked);
      if (!grant || !peer) throw new Error("Choose a pending project grant from machine sharing status.");
      const local = registeredProject(this.#store.home, input, true);
      if (local.fingerprint !== grant.sender.fingerprint) throw new Error("The origin fingerprints differ. Match the origin URLs on both PCs and request fresh approval.");
      if (grant.receiver && !sameProject(grant.receiver, local)) throw new Error("Revoke the old grant and request new approval.");
      if (state.grants.some(one => one.id !== grant.id && one.peer === grant.peer && !one.revoked && sameProject(one.receiver, local))) {
        throw new Error("This machine already has an active grant for the registered project.");
      }
      grant.receiver = local;
      if (!state.correlations.some(one => sameProject(one.project, local))) state.correlations.push({ project: local, key: randomText() });
    });
  }

  /** Local grants only. Called as part of live refresh and also before exposing the latest report. */
  refresh(): void {
    const saved = this.#store.read();
    if (!saved.correlations.length && !saved.peers.some(peer => peer.role === "receive" && !peer.revoked)) return;
    this.#store.change(state => {
      const checked = new Map<string, boolean>();
      const current = (selection: Selection) => {
        const previous = checked.get(selection.generation);
        if (previous !== undefined) return previous;
        const matches = stillRegistered(this.#store.home, selection);
        checked.set(selection.generation, matches);
        return matches;
      };
      state.correlations = state.correlations.filter(one => current(one.project));
      for (const grant of state.grants) {
        if (!grant.revoked && grant.receiver && !current(grant.receiver) &&
            state.peers.some(peer => peer.key === grant.peer && peer.role === "receive")) revokeGrant(grant, true);
        if (grant.revoked) this.#latest.delete(grant.id);
      }
    });
  }

  latest(): readonly Report[] {
    this.refresh();
    const now = this.#now();
    for (const [id, report] of this.#latest) if (report.seen + REPORT_MS <= now) this.#latest.delete(id);
    return [...this.#latest.values()];
  }

  expected(project: string): readonly { grant: string; peer: string; name: string; status: string }[] {
    this.refresh();
    const { peers, grants } = this.#store.read();
    let fingerprint: string | null = null;
    try { fingerprint = projectFingerprint(this.#store.home, project); } catch { /* The local project is unavailable. */ }
    return grants.flatMap(grant => {
      const sender = peers.find(peer => peer.key === grant.peer && peer.role === "receive" && !peer.revoked);
      if (!sender || grant.revoked || (grant.receiver ? grant.receiver.id !== project : grant.sender.fingerprint !== fingerprint)) return [];
      const activity = !grant.receiver ? "pending" : this.#upgrade.has(grant.id) ? "update required" : this.seen(sender.key) === null ? "offline" : "online";
      return [{ grant: grant.id, peer: peerId(sender.key), name: sender.label, status: activity }];
    });
  }

  seen(key: string): number | null {
    const seen = this.#seen.get(key);
    return seen !== undefined && seen + REPORT_MS > this.#now() ? seen : null;
  }

  needsUpdate(id: string): boolean { return this.#upgrade.has(id); }

  #budget(key: string, max: number): boolean {
    const now = this.#now();
    for (const [id, entry] of this.#rate) if (entry.until <= now) this.#rate.delete(id);
    const entry = this.#rate.get(key);
    if (!entry) {
      if (this.#rate.size >= 512) return false;
      this.#rate.set(key, { until: now + 60_000, count: 1 });
      return true;
    }
    if (entry.count >= max) return false;
    entry.count++;
    return true;
  }
}
