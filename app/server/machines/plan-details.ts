import { randomUUID } from "node:crypto";

import { defaultDetail, detailPlans, type DetailCopy, type DetailEntry, type DetailPlans } from "../../shared/plan-detail.ts";
import { SUMMARY_LIFETIME } from "../../shared/plan-summary.ts";
import { SNAPSHOT_BYTES, SNAPSHOT_SCOPES, SNAPSHOT_SKEW } from "../../shared/receiver-workspace.ts";
import { encodeDetail, MAX_DETAIL_BYTES } from "./detail-source.ts";
import { historySource } from "./history.ts";
import { activeSummaryGrant, type MachineStore, type State } from "./state.ts";
import { type DetailMessage, type DetailRead } from "./wire.ts";
import { approvedSnapshot, type SnapshotAuthority, visibleSnapshot } from "./workspace.ts";

interface Copy {
  plans: DetailPlans;
  revision: string;
  token: string;
  readAt: number;
  current: number;
  retained: number;
  saved: DetailRead["saved"];
  viewers: Set<string>;
}

interface Entry {
  binding: DetailRead;
  observed: number;
  refresh: DetailEntry["refresh"];
  pending?: { key: string; parts: string[]; bytes: number; deadline: number };
  copy?: Copy;
}

function source(state: State, peer: string, message: DetailMessage) {
  const found = historySource(state, peer, message.relationship, message);
  const project = state.receiverProjects?.find(row => row.id === message.receiver.id);
  if (!project || !found || activeSummaryGrant(state, project)?.id !== message.grant
    || project.summarySource?.permissionRevision !== message.summaryRevision) return;
  const permission = found.grant.detailPermission ?? defaultDetail;
  if (!permission.enabled || !message.permission.enabled || permission.revision !== message.permission.revision
    || (message.kind !== "check" && message.generation !== project.summarySource.generation)) return;
  return { generation: project.summarySource.generation, label: found.label };
}

function sameSaved(a: DetailRead["saved"], b: DetailRead["saved"]) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** A single high-water mark and one staging buffer per selected receiver project. */
export class PlanDetails {
  readonly #entries = new Map<string, Entry>();
  readonly #started: number;
  readonly #store: MachineStore;
  readonly #authorityFor: (state: State) => SnapshotAuthority | undefined;
  readonly #wall: () => number;
  readonly #tick: () => number;
  #clock: number;
  #last: number;

  constructor(store: MachineStore, wall: () => number, tick: () => number, authorityFor: (state: State) => SnapshotAuthority | undefined) {
    this.#store = store;
    this.#authorityFor = authorityFor;
    this.#wall = wall;
    this.#tick = tick;
    this.#started = this.#clock = wall();
    this.#last = tick();
  }

  clear() { this.#entries.clear(); }

  #now() {
    const tick = this.#tick();
    this.#clock = Math.max(this.#wall(), this.#clock + Math.max(0, tick - this.#last));
    this.#last = tick;
    return Math.floor(this.#clock);
  }

  #approval(authority: SnapshotAuthority | undefined, peer: string, message: DetailRead) {
    const { saved } = message;
    if (saved?.grant !== message.grant || saved.relationship !== message.relationship
      || saved.project !== message.receiver.id || saved.receiverGeneration !== message.receiver.generation
      || saved.senderGeneration !== message.project.generation || saved.sourceGeneration !== message.generation) return;
    return approvedSnapshot(authority, peer, saved);
  }

  prune(state: State, authority: SnapshotAuthority | undefined) {
    const now = this.#now();
    for (const [id, entry] of this.#entries) {
      const message = entry.binding;
      const peer = state.grants.find(row => row.id === message.grant)?.peer;
      if (!peer || !source(state, peer, message)) {
        this.#entries.delete(id);
        continue;
      }
      if (entry.pending && (entry.pending.deadline <= now || (message.saved && !this.#approval(authority, peer, message)))) {
        delete entry.pending;
        entry.refresh = "failed";
      }
      const copy = entry.copy;
      if (!copy) {
        if (!entry.pending && entry.observed + SUMMARY_LIFETIME <= now) this.#entries.delete(id);
        continue;
      }
      if (copy.saved) {
        const approval = visibleSnapshot(authority, peer, copy.saved);
        for (const viewer of copy.viewers) if (!approval?.viewers.has(viewer)) copy.viewers.delete(viewer);
        if (!copy.viewers.size) copy.retained = copy.current;
      }
      if (copy.retained <= now) {
        delete entry.copy;
        if (!entry.pending && entry.observed + SUMMARY_LIFETIME <= now) this.#entries.delete(id);
      }
    }
  }

  accept(peer: string, message: DetailMessage) {
    const denied = { status: "workspace-denied" } as const;
    const accepted = { status: "accepted" } as const;
    const bytes = Buffer.byteLength(JSON.stringify(message));
    if (bytes > SNAPSHOT_BYTES) return denied;
    let state = this.#store.read();
    const { permission } = message;
    if (message.kind === "check") {
      const grant = historySource(state, peer, message.relationship, message)?.grant;
      if (!grant) return denied;
      if (permission.revision > (grant.detailPermission ?? defaultDetail).revision) {
        this.#store.change(current => {
          const live = historySource(current, peer, message.relationship, message)?.grant;
          if (live && permission.revision > (live.detailPermission ?? defaultDetail).revision) live.detailPermission = permission;
        });
        state = this.#store.read();
      }
    }
    const authority = this.#authorityFor(state);
    this.prune(state, authority);
    const active = source(state, peer, message);
    const id = message.receiver.id;
    const previous = this.#entries.get(id);
    const now = this.#now();
    if (message.kind === "check") {
      return { status: "detail-selection", generation: active?.generation ?? null,
        revision: active && previous?.copy ? previous.copy.revision : null } as const;
    }
    const { readAt, sentAt, saved } = message;
    const received = this.#wall();
    const start = readAt + Math.min(0, received - sentAt);
    const current = start + SUMMARY_LIFETIME;
    const approval = this.#approval(authority, peer, message);
    if (!active || readAt < this.#started || readAt > sentAt || Math.abs(sentAt - received) > SNAPSHOT_SKEW
      || current <= now || (saved && (!approval || readAt < approval.readAfter))) return denied;
    if (!previous && this.#entries.size >= SNAPSHOT_SCOPES) return { status: "workspace-capacity" } as const;
    const entry: Entry = previous ?? { binding: message, observed: -1, refresh: "delayed" };
    const newer = readAt > entry.observed;
    if (!newer && (message.kind !== "part" || !entry.pending || readAt !== entry.observed)) return denied;
    if (newer) {
      if (message.kind === "part" && message.ordinal !== 0) return denied;
      delete entry.pending;
      entry.observed = readAt;
      entry.binding = message.kind === "part" ? { ...message, data: "" } : message;
      entry.refresh = "delayed";
      this.#entries.set(id, entry);
    }
    if (message.kind === "failed") {
      entry.refresh = message.reason;
      return accepted;
    }
    const { revision } = message;
    const viewers = new Set(approval?.viewers);
    let plans: DetailPlans;
    let token: string;
    let deadline = current;
    if (message.kind === "renew") {
      const copy = entry.copy;
      if (copy?.revision !== revision || !sameSaved(copy.saved, saved) || copy.viewers.size !== viewers.size
        || [...viewers].some(one => !copy.viewers.has(one))) return denied;
      plans = copy.plans;
      token = copy.token;
    } else {
      token = randomUUID();
      const { ordinal, count, data } = message;
      const key = JSON.stringify([revision, count, saved]);
      const pending = entry.pending ??= { key, parts: [], bytes: 0, deadline: current };
      if (key !== pending.key || ordinal >= count || ordinal !== pending.parts.length || (pending.bytes += bytes) > MAX_DETAIL_BYTES) {
        delete entry.pending;
        entry.refresh = "failed";
        return denied;
      }
      pending.parts.push(data);
      pending.deadline = Math.min(current, pending.deadline);
      if (pending.parts.length < count) return accepted;
      deadline = pending.deadline;
      delete entry.pending;
      entry.refresh = "failed";
      try {
        const raw = Buffer.concat(pending.parts.map(part => Buffer.from(part, "base64url")));
        plans = detailPlans.parse(JSON.parse(raw.toString("utf8")));
        if (!raw.equals(Buffer.from(JSON.stringify(plans))) || encodeDetail(plans).revision !== revision) return denied;
      } catch { return denied; }
    }
    entry.copy = { plans, revision, token, readAt, current: deadline, viewers, saved,
      retained: saved ? deadline - SUMMARY_LIFETIME + 72 * 3_600_000 : deadline };
    entry.refresh = "ok";
    return accepted;
  }

  index(viewer: string, supportsDetail?: (relationship: string) => boolean | undefined, describe = false) {
    const state = this.#store.read();
    this.prune(state, this.#authorityFor(state));
    const now = this.#now();
    return this.#index(viewer, state, now, supportsDetail, describe);
  }

  indices(viewers: readonly string[], supportsDetail: (relationship: string) => boolean | undefined) {
    const state = this.#store.read();
    this.prune(state, this.#authorityFor(state));
    const now = this.#now();
    return new Map(viewers.map(viewer => [viewer, this.#index(viewer, state, now, supportsDetail, true)]));
  }

  #index(viewer: string, state: State, now: number, supportsDetail: ((relationship: string) => boolean | undefined) | undefined, describe: boolean) {
    const projects: DetailEntry[] = [];
    for (const [project, entry] of this.#entries) {
      const peer = state.grants.find(row => row.id === entry.binding.grant)?.peer;
      const active = peer && source(state, peer, entry.binding);
      if (!active || supportsDetail?.(entry.binding.relationship) === false) continue;
      const copy = entry.copy;
      const visible = copy && (copy.current > now || (copy.retained > now && copy.viewers.has(viewer)));
      const common = { project, source: active.label, refresh: entry.refresh };
      if (visible) projects.push({ ...common, readAt: copy.readAt, revision: copy.token,
        coverage: copy.current > now ? "current" : "last-known", expiresAt: copy.current > now ? copy.current : copy.retained });
      else projects.push({ ...common, revision: null, readAt: null, expiresAt: null, coverage: "unavailable",
        ...(describe && copy && copy.retained > now ? { reason: "permission" as const } : {}) });
    }
    // Report only the selected source, even when it cannot serve a copy.
    if (describe) for (const project of state.receiverProjects ?? []) {
      if (projects.some(row => row.project === project.id)) continue;
      const grant = activeSummaryGrant(state, project);
      const peer = state.peers.find(row => row.key === grant?.peer && row.role === "receive" && !row.revoked);
      if (!peer || !grant) continue;
      const reason = !(grant.detailPermission ?? defaultDetail).enabled ? "off"
        : supportsDetail?.(peer.relationship) === false ? "incompatible" : "unavailable";
      projects.push({ project: project.id, source: peer.label, coverage: "unavailable", refresh: "ok",
        revision: null, readAt: null, expiresAt: null, reason });
    }
    return { projects, now };
  }

  copy(viewer: string, id: string, revision: string, supportsDetail?: (relationship: string) => boolean | undefined): DetailCopy | null {
    const { projects, now } = this.index(viewer, supportsDetail);
    const project = projects.find(row => row.project === id && row.revision === revision);
    const copy = this.#entries.get(id)?.copy;
    return project && copy ? { project, now, plans: copy.plans } : null;
  }
}
