import { createHash, randomUUID } from "node:crypto";

import { z } from "zod";

import { pull } from "../../shared/checks.ts";
import { machineMode } from "../../shared/machines.ts";
import { defaultDetail, detailPermission } from "../../shared/plan-detail.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { randomTextSchema } from "../../shared/sign-in.ts";
import { DEFAULT_HISTORY_PERMISSION, historyPermission } from "../../shared/timeline-history.ts";
import { hashSchema } from "../../shared/values.ts";
import { openDatabase } from "../database/index.ts";
import { Identity } from "../identity/index.ts";
import { receiverConfigured } from "../instance/index.ts";
import { openRegistry } from "../library/index.ts";
import { takeLock } from "../lock/index.ts";
import { type Log, noLog, openLog } from "../log/index.ts";
import { openPrivateFolder, type PrivateFolder } from "../private-folder/index.ts";
import { retireChangedSnapshots, snapshotRecords } from "./snapshot-records.ts";
import { label, origin, publicKey, pullScope, REPORT_CONSENT, sameProject, selection, summaryConsentVersion, summaryPermission } from "./wire.ts";

const FILE = "machines.json";
export const PEER_LIMIT = 32;
export const GRANT_LIMIT = 16;
export const GRANT_RECORD_LIMIT = GRANT_LIMIT * 2;
const peer = z.strictObject({
  key: publicKey, label, role: z.enum(["send", "receive"]), origin, relationship: z.uuid(),
  revoked: z.boolean(), notify: z.boolean(), acknowledge: z.boolean().optional(),
});
const grant = z.strictObject({
  id: z.uuid(), peer: publicKey, sender: selection, receiver: selection.nullable(),
  approval: z.uuid().nullable(), consentVersion: z.literal(REPORT_CONSENT).optional(),
  summaryPermission: summaryPermission.optional(),
  historyPermission: historyPermission.optional(),
  detailPermission: detailPermission.optional(),
  summaryWithdrawalAcknowledged: z.literal(true).optional(),
  revoked: z.boolean(), notify: z.boolean(), acknowledge: z.boolean().optional(),
});
export const summarySource = z.strictObject({
  grant: z.uuid(), generation: z.uuid(), permissionRevision: z.int().positive(), consentVersion: summaryConsentVersion.optional(),
});
const receiverProject = selection.extend({ label, senders: z.array(hashSchema).min(1).max(PEER_LIMIT), summarySource: summarySource.optional() });
const savedChecks = pullScope.extend({
  retired: z.array(hashSchema).max(16).optional(),
  rows: z.array(z.strictObject({ item: pull, confirmed: z.int().nonnegative(), viewers: z.array(hashSchema) })).max(16),
});
export type SavedChecks = z.infer<typeof savedChecks>;
const state = z.strictObject({
  checks: z.array(savedChecks).max(GRANT_LIMIT * PEER_LIMIT).optional(),
  version: z.literal(1), resetting: z.boolean(), label: label.nullable(), mode: machineMode.optional(),
  peers: z.array(peer).max(PEER_LIMIT), grants: z.array(grant).max(PEER_LIMIT * GRANT_RECORD_LIMIT),
  receiverProjects: z.array(receiverProject).max(GRANT_LIMIT * PEER_LIMIT).optional(),
  snapshots: snapshotRecords.optional(),
  details: z.record(hashSchema, detailPermission).optional(),
  correlations: z.array(z.strictObject({ project: selection, key: randomTextSchema })).max(512),
}).superRefine((value, context) => {
  const active = value.peers.filter(one => !one.revoked);
  const projects = value.receiverProjects ?? [];
  if (new Set(projects.map(one => one.id)).size !== projects.length ||
      new Set(projects.map(one => one.fingerprint)).size !== projects.length ||
      new Set(projects.map(one => one.generation)).size !== projects.length ||
      projects.some(one => new Set(one.senders).size !== one.senders.length) ||
      (value.receiverProjects !== undefined && active.some(one => one.role === "send")) ||
      (active.some(one => one.role === "send") && active.length !== 1) ||
      new Set(value.peers.map(one => one.key)).size !== value.peers.length ||
      new Set(value.grants.map(one => one.id)).size !== value.grants.length ||
      new Set(value.correlations.map(one => one.project.generation)).size !== value.correlations.length ||
      value.grants.some(one => !value.peers.some(peer => peer.key === one.peer) ||
        ((one.receiver === null) !== (one.approval === null)) ||
        (one.receiver !== null && one.receiver.fingerprint !== one.sender.fingerprint))) {
    context.addIssue({ code: "custom", message: "Inconsistent sharing state." });
  }
});

export type ReceiverProject = z.infer<typeof receiverProject>;
export type State = z.infer<typeof state>;
export type Peer = z.infer<typeof peer>;
export type Grant = z.infer<typeof grant>;
export const peerId = (key: string) => createHash("sha256").update(key).digest("hex");

export function modeOf(state: State): z.infer<typeof machineMode> {
  const active = state.peers.find(one => !one.revoked);
  return active ? (active.role === "send" ? "send" : "host") : state.mode ?? "standalone";
}

export function revisionOf({ label, mode, peers, grants, receiverProjects, snapshots, details }: State): string {
  return peerId(JSON.stringify({ label, mode, peers, grants, receiverProjects, snapshots, details }));
}

export class SharingConflict extends Error {
  constructor(message = "Machine sharing changed on this PC. Review the latest settings and confirm again.") { super(message); }
}

export class SharingBusy extends Error {
  constructor() { super("Machine sharing settings are changing. Try again."); }
}

export class SharingUnavailable extends Error {
  constructor() { super("Machine sharing state is unreadable or its reset is incomplete. Stop the dashboard and use the offline reset."); }
}

export function requireRevision(state: State, expected?: string) {
  if (expected !== undefined && expected !== revisionOf(state)) throw new SharingConflict();
}

export function resetOutstanding(folder: PrivateFolder): boolean {
  try {
    const json = folder.read(FILE);
    return json !== null && z.object({ resetting: z.literal(true) }).safeParse(JSON.parse(json)).success;
  } catch { return false; }
}

function empty(): State {
  return { version: 1, resetting: false, label: null, peers: [], grants: [], correlations: [] };
}

export class MachineStore {
  readonly home: string;
  readonly #log: Log;
  readonly #active = new Set<string>();
  #initialized = false;
  #pendingEnded: { id: string; code: string }[] | undefined;

  constructor(home: string, log: Log = noLog) {
    this.home = home;
    this.#log = log;
  }

  #reconcile(value: State, fromFile: boolean): void {
    if (!fromFile) return;
    const activeNow = new Set(value.grants.filter(grant => !grant.revoked).map(grant => grant.id));
    if (this.#initialized) {
      for (const id of this.#active) {
        if (!activeNow.has(id)) {
          this.#active.delete(id);
          this.#log("approval-ended", { code: "command" });
        }
      }
    }
    for (const id of activeNow) this.#active.add(id);
    this.#initialized = true;
  }

  read(): State {
    try {
      const json = openPrivateFolder(this.home, { create: false })?.read(FILE);
      const value = json == null ? empty() : state.parse(JSON.parse(json));
      if (value.resetting) throw new Error("resetting");
      this.#reconcile(value, json != null);
      return value;
    } catch {
      throw new SharingUnavailable();
    }
  }

  change<Result>(work: (value: State) => Result): Result {
    const folder = openPrivateFolder(this.home, { create: true });
    const release = takeLock(folder, "machines.lock");
    if (!release) throw new SharingBusy();
    try {
      const value = this.read();
      const before = JSON.stringify(value);
      const ended: { id: string; code: string }[] = [];
      this.#pendingEnded = ended;
      const result = work(value);
      reclaim(value);
      const validated = state.parse(value);
      const after = JSON.stringify(validated);
      if (after !== before) folder.write(FILE, after);
      for (const { id } of ended) this.#active.delete(id);
      for (const grant of validated.grants) {
        if (!grant.revoked) this.#active.add(grant.id);
      }
      this.#initialized = true;
      for (const { code } of ended) this.#log("approval-ended", { code });
      return result;
    } finally {
      this.#pendingEnded = undefined;
      release();
    }
  }

  endGrant(grant: Grant, local: boolean, code: string): void {
    if (grant.revoked) return;
    revokeGrant(grant, local);
    if (this.#pendingEnded) this.#pendingEnded.push({ id: grant.id, code });
  }

  endPeer(value: State, peer: Peer, local: boolean, code: string): void {
    if (!peer.revoked) {
      peer.revoked = true;
      peer.notify = local;
    }
    for (const grant of value.grants) {
      if (grant.peer === peer.key) {
        this.endGrant(grant, false, code);
        grant.notify = false;
        delete grant.acknowledge;
      }
    }
  }

  reset(): void {
    const folder = openPrivateFolder(this.home, { create: true });
    const launcher = takeLock(folder, "launcher.lock");
    if (!launcher) throw new Error("Stop the dashboard and its launcher before resetting machine sharing.");
    try {
      const offline = takeLock(folder);
      if (!offline) throw new Error("Stop the dashboard before resetting machine sharing.");
      try { this.#reset(folder); }
      finally { offline(); }
    } finally { launcher(); }
  }

  #reset(folder: PrivateFolder): void {
    const release = takeLock(folder, "machines.lock");
    if (!release) throw new Error("Machine sharing settings are changing. Try again.");
    try {
      let activeCount = 0;
      try {
        const json = folder.read(FILE);
        if (json !== null) {
          const parsed = state.parse(JSON.parse(json));
          activeCount = parsed.grants.filter(grant => !grant.revoked).length;
        }
      } catch { /* An unreadable store cannot tell which grants were active. */ }
      const receiver = receiverConfigured(folder);
      const cleared = receiver ? { ...empty(), receiverProjects: [] } : empty();
      // A crash partway through never leaves the old grants usable.
      folder.write(FILE, JSON.stringify({ ...cleared, resetting: true }));
      folder.write("installation-key.pem", new Identity().toPem());
      if (!receiver) openRegistry(this.home).rotateGenerations();
      const database = openDatabase(folder.path);
      try { database.write("devices", sql => sql.exec("DELETE FROM phones")); }
      finally { database.close(); }
      folder.write(FILE, JSON.stringify(cleared));
      this.#active.clear();
      this.#initialized = true;
      if (activeCount > 0) {
        const log = this.#log === noLog ? openLog(folder) : this.#log;
        for (let i = 0; i < activeCount; i++) log("approval-ended", { code: "reset" });
      }
    } finally { release(); }
  }

  status(value = this.read()) {
    const grouping = value.peers.map(peer => ({
      id: peerId(peer.key), label: peer.label, role: peer.role, origin: peer.origin, revoked: peer.revoked, notify: peer.notify,
      grants: value.grants.filter(grant => grant.peer === peer.key).map(({ id, sender, receiver, revoked, notify, summaryPermission, summaryWithdrawalAcknowledged }) =>
        ({ id, sender, receiver, revoked, notify, ...(summaryPermission && {
          summaryConsent: summaryPermission.enabled && summaryPermission.consentVersion === SUMMARY_CONSENT,
          summaryStatus: summaryPermission.enabled && summaryPermission.consentVersion !== SUMMARY_CONSENT ? "consent-required"
            : !summaryPermission.enabled && !summaryWithdrawalAcknowledged ? "withdrawal-pending" : undefined,
        }) })),
    }));
    return { label: value.label, peers: grouping };
  }

  summaryConsent(id: string, enabled: boolean, expected?: string): void {
    this.change(state => {
      requireRevision(state, expected);
      const grant = state.grants.find(one => one.id === id && !one.revoked);
      if (!grant || !state.peers.some(peer => peer.key === grant.peer && !peer.revoked && peer.role === "send")) {
        throw new Error("Choose an approved grant on the source PC.");
      }
      const permission = grant.summaryPermission;
      if ((enabled || !permission) && (!grant.approval || grant.consentVersion !== REPORT_CONSENT)) {
        throw new Error("Choose an approved grant on the source PC.");
      }
      if ((permission?.enabled ?? false) === enabled && (!enabled || permission?.consentVersion === SUMMARY_CONSENT)) return;
      grant.summaryPermission = { enabled, consentVersion: SUMMARY_CONSENT, revision: (permission?.revision ?? 0) + 1 };
      delete grant.summaryWithdrawalAcknowledged;
    });
  }

  setDetail(id: string, enabled: boolean, expected: string): void {
    this.change(state => {
      requireRevision(state, expected);
      const grant = state.grants.find(one => one.id === id && !one.revoked && one.approval && one.consentVersion === REPORT_CONSENT);
      if (!grant || !state.peers.some(peer => peer.key === grant.peer && !peer.revoked && peer.role === "send")) {
        throw new Error("Choose an approved grant on the source PC.");
      }
      const previous = state.details?.[grant.sender.id] ?? defaultDetail;
      if (previous.enabled !== enabled) {
        state.details ??= {};
        state.details[grant.sender.id] = { revision: previous.revision + 1, enabled };
      }
    });
  }

  setHistory(id: string, enabled: boolean, expected: string): void {
    this.change(state => {
      requireRevision(state, expected);
      const grant = state.grants.find(one => one.id === id && !one.revoked && one.approval && one.consentVersion === REPORT_CONSENT);
      if (!grant || !state.peers.some(peer => peer.key === grant.peer && !peer.revoked && peer.role === "send")) {
        throw new Error("Choose an approved grant on the source PC.");
      }
      const previous = grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
      if (previous.enabled !== enabled) grant.historyPermission = { revision: previous.revision + 1, enabled };
    });
  }

  revoke(id: string, expected?: string, code = "command"): void {
    this.change(value => {
      requireRevision(value, expected);
      const peer = value.peers.find(one => peerId(one.key) === id);
      if (peer) {
        this.endPeer(value, peer, true, code);
        return;
      }
      const grant = value.grants.find(one => one.id === id);
      if (grant) this.endGrant(grant, true, code);
    });
  }
}

function reclaim(state: State): void {
  const keep = (one: { revoked: boolean; notify: boolean; acknowledge?: boolean | undefined }) => !one.revoked || one.notify || one.acknowledge;
  state.peers = state.peers.filter(keep);
  const peers = new Set(state.peers.map(peer => peer.key));
  state.grants = state.grants.filter(grant => peers.has(grant.peer) && keep(grant));
  for (const project of state.receiverProjects ?? []) {
    if (project.summarySource && !ownedSummaryGrant(state, project)) delete project.summarySource;
  }
  if (state.checks) state.checks = state.checks.filter(row => validChecks(state, row));
  retireChangedSnapshots(state);
}

export function validChecks(state: State, scope: z.infer<typeof pullScope>) {
  const project = state.receiverProjects?.find(row => sameProject(row, scope.receiver));
  const grant = project && activeSummaryGrant(state, project);
  const permission = grant?.detailPermission ?? defaultDetail;
  return !!grant && grant.id === scope.grant && grant.approval === scope.approval && sameProject(grant.sender, scope.project)
    && project.summarySource?.generation === scope.generation && project.summarySource.permissionRevision === scope.summaryRevision
    && permission.enabled && permission.revision === scope.detailRevision
    && state.peers.some(row => row.key === grant.peer && row.relationship === scope.relationship && !row.revoked);
}

export function ownedSummaryGrant(state: State, project: ReceiverProject) {
  const source = project.summarySource;
  const grant = state.grants.find(one => one.id === source?.grant);
  return summaryEligible(state, project, grant) && grant.summaryPermission?.revision === source?.permissionRevision ? grant : undefined;
}

export function activeSummaryGrant(state: State, project: ReceiverProject) {
  const grant = ownedSummaryGrant(state, project);
  return project.summarySource?.consentVersion === SUMMARY_CONSENT && grant?.summaryPermission?.consentVersion === SUMMARY_CONSENT ? grant : undefined;
}

export function summaryEligible(state: State, project: ReceiverProject, grant: Grant | undefined): grant is Grant {
  return !!grant && !grant.revoked && !!grant.approval && grant.consentVersion === REPORT_CONSENT
    && grant.summaryPermission?.enabled === true && sameProject(grant.receiver, project)
    && project.senders.includes(peerId(grant.peer))
    && state.peers.some(peer => peer.key === grant.peer && !peer.revoked && peer.role === "receive");
}

export function revokeGrant(grant: Grant, local: boolean) {
  if (grant.revoked) return;
  grant.revoked = true;
  grant.notify = local;
}

export function newGrant(peer: Peer, project: Grant["sender"]): Grant {
  return { id: randomUUID(), peer: peer.key, sender: project, receiver: null, approval: null, revoked: false, notify: false };
}
