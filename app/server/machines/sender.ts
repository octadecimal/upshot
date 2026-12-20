import { randomUUID } from "node:crypto";

import { z } from "zod";

import type { Identity } from "../identity/index.ts";
import { begin } from "./channel.ts";
import { registeredProject } from "./projects.ts";
import { stillRegistered } from "./receiver.ts";
import { type Grant, type MachineStore, newGrant, type Peer, peerId, revokeGrant, revokePeer } from "./state.ts";
import type { Transport } from "./transport.ts";
import { envelope, fixtureReport, type FixtureReport, hello, invitation, paths, request, response, sameProject } from "./wire.ts";

type Scope = z.infer<typeof hello>["scope"];
type Request = z.infer<typeof request>;
type Answer = z.infer<typeof response>;
const CONTACT_INTERVAL = 15_000;
const DEADLINE = 10_000;

export class Sender {
  readonly #stop = new AbortController();
  readonly #work = new Map<string, AbortController>();
  readonly #contacts = new Map<string, { at: number; status: string }>();
  readonly #keys = new Map<string, string>();
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<boolean> | undefined;
  #paired = false;
  #started = false;
  #delay = CONTACT_INTERVAL;
  readonly #store: MachineStore;
  readonly #identity: Identity;
  readonly #transport: Transport;
  readonly #now: () => number;
  readonly #versions: number[] | undefined;

  constructor(store: MachineStore, identity: Identity, transport: Transport, now: () => number, versions?: number[]) {
    this.#store = store;
    this.#identity = identity;
    this.#transport = transport;
    this.#now = now;
    this.#versions = versions;
  }

  start() {
    if (this.#started) return;
    this.#started = true;
    this.#schedule(0);
  }

  close() {
    clearTimeout(this.#timer);
    this.#stop.abort();
    this.#keys.clear();
    return this.#running;
  }

  #schedule(delay: number) {
    if (!this.#started || this.#stop.signal.aborted) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      void this.poll().then(online => {
        this.#delay = online ? CONTACT_INTERVAL : Math.min(this.#delay * 2, 60_000);
        this.#schedule(this.#delay);
      });
    }, delay).unref();
  }

  async pair(code: string, name: string): Promise<void> {
    if (this.#paired) throw new Error("A machine pairing is already in progress.");
    const target = invitation.parse(JSON.parse(Buffer.from(code, "base64url").toString("utf8")));
    const choices = this.#store.read();
    if (choices.peers.some(peer => !peer.revoked || (peer.key === target.key && peer.notify))) {
      throw new Error("Revoke the previous machine relationship before pairing. Retry its pending revocation on contact.");
    }
    this.#paired = true;
    try {
      const relationship = randomUUID();
      const destination = { key: target.key, origin: target.origin, relationship };
      let answer: Answer;
      try {
        answer = await this.#exchange(destination, { kind: "pair" }, { action: "pair", secret: target.secret, label: name, relationship });
      } catch (error) {
        // A lost pairing response is recoverable only with the relationship just authenticated in the invite.
        answer = await this.#exchange(destination, { kind: "peer", relationship }, { action: "check" }).catch(() => { throw error; });
      }
      if (answer.status !== "paired" || answer.label === name || answer.relationship !== relationship) throw new Error("The receiver did not confirm this pairing. Check the invitation and machine names.");
      const remoteLabel = answer.label;
      this.#store.change(state => {
        if (state.peers.some(peer => !peer.revoked || (peer.key === target.key && peer.notify))) throw new Error("The local sharing role changed while pairing.");
        const peer: Peer = { ...destination, label: remoteLabel, role: "send", revoked: false, notify: false };
        state.peers = state.peers.filter(one => one.key !== peer.key);
        state.peers.push(peer);
        state.label = name;
      });
      this.#schedule(0);
    } finally { this.#paired = false; }
  }

  offer(id: string, project: string, fingerprint: string): string {
    const grant = this.#store.change(state => {
      const peer = state.peers.find(one => one.role === "send" && !one.revoked && peerId(one.key) === id);
      if (!peer) throw new Error("The receiver changed. Review the destination and approve sharing again.");
      const selection = registeredProject(this.#store.home, project, true);
      if (selection.fingerprint !== fingerprint) throw new Error("The origin changed. Review the new fingerprint before approving sharing.");
      const active = state.grants.filter(grant => grant.peer === peer.key && !grant.revoked);
      if (active.some(grant => grant.sender.id === selection.id)) throw new Error("Revoke the existing grant before requesting another for this project.");
      if (active.length >= 16) throw new Error("This receiver already has 16 project grants. Revoke one before adding another.");
      const grant = newGrant(peer, selection);
      state.grants.push(grant);
      return grant.id;
    });
    this.#schedule(0);
    return grant;
  }

  revoke(id: string): void {
    this.#store.revoke(id);
    for (const grant of this.#store.read().grants) {
      if (!grant.revoked) continue;
      this.#work.get(grant.id)?.abort();
      this.#keys.delete(grant.id);
    }
    this.#schedule(0);
  }

  contact(id: string) { return this.#contacts.get(id); }

  correlation(id: string): string | undefined {
    const grant = this.#store.read().grants.find(one => one.id === id);
    if (!grant || grant.revoked || !stillRegistered(this.#store.home, grant.sender)) return undefined;
    return this.#keys.get(id);
  }

  /** A caller supplies one current snapshot. Failure drops it and a later call must take a new snapshot. */
  async sendReport(id: string, snapshot: FixtureReport): Promise<boolean> {
    const state = this.#store.read();
    const grant = state.grants.find(one => one.id === id && !one.revoked);
    const peer = state.peers.find(one => one.key === grant?.peer && !one.revoked && one.role === "send");
    if (!peer || !grant?.receiver || this.#work.has(id)) return false;
    const target = grant.receiver;
    try {
      const answer = await this.#forGrant(peer, grant, version => {
        if (version === null) throw new Error("Update required on both machines before sharing this feed.");
        return { action: "report", version, project: grant.sender, receiver: target, snapshot: fixtureReport.parse(snapshot) };
      });
      return answer?.status === "accepted";
    } catch { return false; }
  }

  poll(): Promise<boolean> {
    if (this.#running) return this.#running;
    return this.#running = this.#poll().catch(() => false).finally(() => { this.#running = undefined; });
  }

  async #poll(): Promise<boolean> {
    if (this.#stop.signal.aborted) return false;
    const saved = this.#store.read();
    if (saved.grants.some(grant => !grant.revoked && saved.peers.some(peer => peer.role === "send" && peer.key === grant.peer))) {
      this.#store.change(state => {
        for (const grant of state.grants) {
          if (!grant.revoked && state.peers.some(peer => peer.role === "send" && peer.key === grant.peer) &&
              !stillRegistered(this.#store.home, grant.sender)) {
            revokeGrant(grant, true);
            this.#keys.delete(grant.id);
          }
        }
      });
    }
    const { peers, grants } = this.#store.read();
    const active = peers.filter(peer => peer.role === "send" && (!peer.revoked || peer.notify || peer.acknowledge));
    let success = true;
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
              revokePeer(state, current, false);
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
        // Sequential checks bound the number of connections, including when a PC has just come back.
        for (const grant of eligible) {
          try {
            await this.#forGrant(peer, grant, () => grant.revoked
              ? { action: grant.notify ? "revoke" : "ack" }
              : { action: "offer", project: grant.sender });
          } catch {
            this.#keys.delete(grant.id);
            success = false;
          }
        }
      } catch {
        this.#contacts.delete(peerId(peer.key));
        for (const grant of grants) if (grant.peer === peer.key) this.#keys.delete(grant.id);
        success = false;
      }
    }
    return success;
  }

  async #forGrant(peer: Peer, grant: Grant, message: (version: number | null) => Request) {
    if (this.#work.has(grant.id)) return null;
    const controller = new AbortController();
    this.#work.set(grant.id, controller);
    const scope = { kind: "grant", id: grant.id, relationship: peer.relationship } as const;
    const ready = () => this.#store.change(state => {
      const currentPeer = state.peers.find(one => one.key === peer.key && one.relationship === peer.relationship && !one.revoked);
      const current = state.grants.find(one => one.id === grant.id && one.peer === peer.key);
      if (!currentPeer || current?.revoked !== grant.revoked || !sameProject(current.sender, grant.sender)) return false;
      if (current.revoked) return current.notify || current.acknowledge === true;
      if (stillRegistered(this.#store.home, current.sender)) return true;
      revokeGrant(current, true);
      this.#keys.delete(current.id);
      return false;
    });
    try {
      if (!ready()) return null;
      const answer = await this.#exchange(peer, scope, message, ready, controller.signal);
      if (!ready()) return null;
      this.#contacts.set(grant.id, { at: this.#now(), status: answer.status });
      const correlation = this.#store.change(state => {
        const current = state.grants.find(one => one.id === grant.id);
        if (current?.revoked !== grant.revoked) return undefined;
        if (answer.status === "revoked") {
          revokeGrant(current, false);
          if (!grant.revoked) current.acknowledge = true;
          else {
            current.notify = false;
            delete current.acknowledge;
          }
        }
        if (answer.status === "approved" && !current.revoked) {
          if (answer.project.fingerprint !== current.sender.fingerprint ||
              (current.receiver && !sameProject(current.receiver, answer.project))) {
            revokeGrant(current, true);
            return undefined;
          }
          current.receiver = answer.project;
          return answer.correlation;
        }
        return answer.status === "accepted" ? this.#keys.get(grant.id) : undefined;
      });
      if (correlation === undefined) this.#keys.delete(grant.id);
      else this.#keys.set(grant.id, correlation);
      if (answer.status === "revoked" && !grant.revoked) await this.#confirmRevocation(peer, scope);
      return answer;
    } finally { this.#work.delete(grant.id); }
  }

  async #confirmRevocation(peer: Peer, scope: Extract<Scope, { kind: "peer" | "grant" }>): Promise<void> {
    const confirmed = await this.#exchange(peer, scope, { action: "ack" });
    if (confirmed.status !== "revoked") return;
    this.#store.change(state => {
      const current = scope.kind === "peer" ? state.peers.find(one => one.key === peer.key && one.relationship === peer.relationship)
        : state.grants.find(one => one.id === scope.id && one.peer === peer.key);
      if (current?.revoked) delete current.acknowledge;
    });
  }

  async #exchange(peer: Pick<Peer, "origin" | "key">, scope: Scope, message: Request | ((version: number | null) => Request), ready = () => true, abort = this.#stop.signal): Promise<Answer> {
    const signal = AbortSignal.any([this.#stop.signal, abort, AbortSignal.timeout(DEADLINE)]);
    const { opening, finish } = begin(this.#identity, peer.origin, peer.key, scope, this.#versions);
    const hello = await this.#transport(peer.origin, paths.hello, opening, signal);
    signal.throwIfAborted();
    const channel = finish(hello);
    if (!ready()) throw new Error("Approval changed before sending.");
    const data = typeof message === "function" ? message(channel.version) : message;
    const sealed = channel.seal("request", 1, data);
    const readable = await this.#transport(peer.origin, paths.exchange, sealed, signal);
    signal.throwIfAborted();
    return response.parse(channel.open("response", envelope.parse(readable)));
  }
}
