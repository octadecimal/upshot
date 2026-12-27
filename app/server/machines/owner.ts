import { z } from "zod";

import { machineAction, type MachineAnswer, type MachineGrant, type MachinePeer, type MachineSettings, machineSettingsPath } from "../../shared/machines.ts";
import { DETAIL_SETTINGS_PATH, defaultDetail, detailChange, detailSettings } from "../../shared/plan-detail.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { sourceConsentPath } from "../../shared/snapshot-consent.ts";
import { DEFAULT_HISTORY_PERMISSION, HISTORY_SETTINGS_PATH, historySettingChange, historySettings } from "../../shared/timeline-history.ts";
import { noBody, Problem, route } from "../http/index.ts";
import { openRegistry } from "../library/index.ts";
import { PeerProofRefused } from "./channel.ts";
import { historyBinding } from "./history.ts";
import { projectFingerprint } from "./projects.ts";
import type { Receiver } from "./receiver.ts";
import { activityHealth, PairingBusy, PairingUnavailable, type Sender } from "./sender.ts";
import { SnapshotApprovals } from "./snapshot-approvals.ts";
import { snapshotOwnerRoutes } from "./snapshot-owner.ts";
import { type Grant, type MachineStore, modeOf, type Peer, peerId, requireRevision, revisionOf, SharingBusy, SharingConflict, SharingUnavailable } from "./state.ts";
import { invitation, REPORT_CONSENT } from "./wire.ts";

interface Services {
  store: MachineStore; receiver: Receiver; sender: Sender; identity: string;
  online: () => string | null; now: () => number; demo: boolean; approvals?: SnapshotApprovals;
  snapshotChanged?: () => void;
}

function inspectCode(code: string) {
  try {
    const parsed = invitation.parse(JSON.parse(Buffer.from(code, "base64url").toString("utf8")));
    return { identity: peerId(parsed.key), origin: parsed.origin };
  } catch {
    throw new Problem(400, "code-invalid", "That machine code is invalid. Generate a new code on the receiver.");
  }
}

export function ownerRoutes(services: Services) {
  const { store, receiver, sender, online, identity, demo } = services;
  let previousRelationships: ReadonlySet<string>;
  try { previousRelationships = new Set(store.read().peers.map(peer => peer.relationship)); }
  catch (error) {
    if (!(error instanceof SharingUnavailable)) throw error;
    previousRelationships = new Set();
  }
  return [
    ...snapshotOwnerRoutes(sourceConsentPath, services.approvals ?? new SnapshotApprovals(store, "send", { now: services.now }), undefined, services.snapshotChanged),
    route({
      method: "GET", path: DETAIL_SETTINGS_PATH, body: noBody,
      handle: () => {
        const state = store.read();
        const peer = state.peers.find(one => one.role === "send" && !one.revoked);
        const projects = state.grants.flatMap(grant => {
          if (grant.peer !== peer?.key || !historyBinding(grant)) return [];
          const { enabled } = state.details?.[grant.sender.id] ?? defaultDetail;
          return [{ grant: grant.id, enabled, status: sender.details.status(grant.id) }];
        });
        return detailSettings.parse({ revision: revisionOf(state), projects });
      },
    }),
    route({
      method: "POST", path: DETAIL_SETTINGS_PATH, body: detailChange,
      handle: ({ body }) => {
        try {
          store.setDetail(body.grant, body.enabled, body.revision);
          sender.details.changed();
          return {};
        } catch (error) {
          if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
          if (error instanceof SharingConflict || error instanceof SharingBusy) throw new Problem(409, "machine-sharing-changed", error.message);
          throw new Problem(409, "machine-sharing-refused", "Choose an approved grant on the source PC.");
        }
      },
    }),
    route({
      method: "GET", path: HISTORY_SETTINGS_PATH, body: noBody,
      handle: () => {
        const state = store.read();
        const peer = state.peers.find(one => one.role === "send" && !one.revoked);
        const projects = peer ? state.grants.flatMap(grant => {
          if (grant.peer !== peer.key || !historyBinding(grant)) return [];
          const { enabled } = grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
          return [{ grant: grant.id, enabled, ...(enabled && sender.workspaceAtCapacity(grant.id) && { capacity: true }) }];
        }) : [];
        return historySettings.parse({ revision: revisionOf(state),
          compatibility: peer ? sender.historyCompatibility(peer.relationship) : "unavailable", projects });
      },
    }),
    route({
      method: "POST", path: HISTORY_SETTINGS_PATH, body: historySettingChange,
      handle: ({ body }) => {
        try {
          store.setHistory(body.grant, body.enabled, body.revision);
          services.snapshotChanged?.();
          return {};
        } catch (error) {
          if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
          if (error instanceof SharingConflict || error instanceof SharingBusy) throw new Problem(409, "machine-sharing-changed", error.message);
          throw new Problem(409, "machine-sharing-refused", "Choose an approved grant on the source PC.");
        }
      },
    }),
    route({
      method: "GET", path: machineSettingsPath, body: noBody,
      handle: () => {
        try { return readSettings(services, previousRelationships); }
        catch (error) {
          if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
          throw error;
        }
      },
    }),
    route({
      method: "POST", path: machineSettingsPath, body: machineAction,
      async handle({ body }): Promise<MachineAnswer> {
        try {
          switch (body.action) {
            case "mode": {
              if (sender.pairing || receiver.invitation()) throw new Error("Finish pairing or cancel the active code before switching modes.");
              store.change(state => {
                requireRevision(state, body.revision);
                if (modeOf(state) === body.mode) return;
                if (state.peers.some(peer => !peer.revoked)) throw new Error("Remove the active machine relationships before switching modes.");
                state.mode = body.mode;
              });
              break;
            }
            case "invite": {
              if (sender.pairing || receiver.invitation()) throw new SharingConflict();
              const address = online();
              if (!address) throw new Error("Turn on verified, owner-only phone access in Devices before issuing a machine code.");
              const code = receiver.invite(address, body.label, body.revision);
              const info = receiver.invitation();
              if (!info) throw new Error("The code expired. Generate another when both machines are ready.");
              return { kind: "invitation", code, invitation: info };
            }
            case "cancel":
              receiver.cancelInvitation(body.invitation);
              break;
            case "inspect-code":
              return { kind: "identity", ...inspectCode(body.code) };
            case "pair": {
              if (demo) throw new Error("This demo can display sample codes. Pair two installations from their local dashboards.");
              if (receiver.invitation()) throw new Error("Cancel the receiver code on this PC before pairing as a sender.");
              if (inspectCode(body.code).identity !== body.identity || body.identity === identity) {
                throw new Error("The code and confirmed receiver identity do not match. Check the code on the receiver.");
              }
              try { await sender.pair(body.code, body.label, body.revision); }
              catch (error) {
                if (error instanceof PeerProofRefused) throw new Error("The receiver's identity could not be verified. Compare the identities and request a new code.");
                throw error;
              }
              break;
            }
            case "inspect-project":
              return { kind: "project", fingerprint: projectFingerprint(store.home, body.project) };
            case "offer":
              sender.offer(body.receiver, body.project, body.fingerprint, body.revision);
              break;
            case "approve":
              receiver.approve(body.grant, body.project, body.revision, body.fingerprint);
              break;
            case "revoke":
              sender.revoke(body.id, body.revision, "page");
              receiver.refresh();
              services.snapshotChanged?.();
              break;
            case "summary-enable":
            case "summary-revoke":
              if (demo) throw new Error("This demo does not send plan summaries.");
              sender.summaryConsent(body.grant, body.action === "summary-enable", body.revision);
              break;
          }
          return { kind: "ok" };
        } catch (error) {
          if (error instanceof Problem) throw error;
          if (error instanceof PairingBusy) throw new Problem(409, "machine-pairing-active", error.message);
          if (error instanceof PairingUnavailable) throw new Problem(409, "machine-receiver-unreachable", error.message);
          if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
          if (error instanceof SharingConflict) throw new Problem(409, "machine-sharing-changed", error.message);
          const message = error instanceof Error && !(error instanceof z.ZodError) && !("code" in error)
            ? error.message : "Machine sharing could not confirm this change.";
          throw new Problem(409, "machine-sharing-refused", message);
        }
      },
    }),
  ];
}

function readSettings({ store, receiver, sender, online, identity, now, demo }: Services, previousRelationships: ReadonlySet<string>): MachineSettings {
  try { receiver.refresh(); }
  catch (error) {
    if (!(error instanceof SharingBusy)) throw error;
    // The atomic saved state remains readable while another local writer holds the lock.
  }
  const state = store.read();
  const mode = modeOf(state);
  const projects = openRegistry(store.home).list().map(({ id, name }) => ({ id, name }));
  const names = new Map(projects.map(({ id, name }) => [id, name]));
  const reports = new Map(receiver.latest(false).map(report => [report.grant, report.snapshot]));

  function grantView(grant: Grant, peer: Peer): MachineGrant {
    const outbound = peer.role === "send";
    const contact = sender.contact(grant.id);
    const report = reports.get(grant.id);
    const project = outbound ? grant.sender : grant.receiver;
    const permission = grant.summaryPermission;
    const allowed = permission?.enabled === true;
    const summary: MachineGrant["summary"] = outbound && !grant.revoked
      && (permission || (grant.receiver && grant.consentVersion === REPORT_CONSENT)) ? {
      allowed,
      status: allowed ? (permission.consentVersion !== SUMMARY_CONSENT ? "consent-required"
        : sender.summaryStatus(grant.id) ?? "awaiting-selection")
        : permission && !grant.summaryWithdrawalAcknowledged ? "withdrawal-pending" : "off",
    } : undefined;
    return {
      id: grant.id, project: project ? names.get(project.id) ?? "Unregistered project" : null,
      fingerprint: grant.sender.fingerprint, notify: grant.notify,
      state: grant.revoked ? "revoked"
        : contact?.status === "update-required" || receiver.needsUpdate(grant.id) ? "update-required"
          : contact?.status === "project-unavailable" || receiver.paused(grant.id) ? "project-unavailable"
            : contact?.status === "consent-required" || ((outbound || grant.receiver !== null) && grant.consentVersion !== REPORT_CONSENT) ? "renew-approval"
              : grant.receiver ? "approved"
                : !outbound ? "approve-here" : contact ? "receiver-approval" : "awaiting-contact",
      activity: outbound ? sender.activity(grant.id) : report ? activityHealth(report) : "awaiting-report",
      ...(summary && { summary }),
    };
  }

  function peerView(peer: Peer): MachinePeer {
    const id = peerId(peer.key);
    const outbound = peer.role === "send";
    const contact = sender.contact(id);
    const lastContact = outbound ? contact?.at ?? null : receiver.lastContact(peer.key);
    const grants = state.grants.filter(grant => grant.peer === peer.key).map(grant => grantView(grant, peer));
    const offline = lastContact !== null && lastContact + 60_000 <= now();
    let health: MachinePeer["health"] = lastContact === null
      ? (previousRelationships.has(peer.relationship) ? "since-restart" : "first-contact")
      : offline ? "offline" : "connected";
    if (grants.some(grant => grant.state === "update-required")) health = "update-required";
    if (contact?.status === "offline") health = (contact.failures ?? 0) > 1 || offline ? "offline" : "retrying";
    if (contact?.status === "pairing required") health = "lost-trust";
    if (peer.revoked) health = "revoked";
    return { id, label: peer.label, destination: outbound ? peer.origin : null, lastContact, grants, health, notify: peer.notify };
  }

  const target = state.peers.find(peer => peer.role === "send" && !peer.revoked) ??
    state.peers.find(peer => peer.role === "send" && peer.notify);
  const listed = state.peers.filter(peer => (peer.role === "receive" && mode === "host") || peer === target);
  const otherPendingRemovals = state.peers.filter(peer =>
    !listed.includes(peer) && (peer.notify || state.grants.some(grant => grant.peer === peer.key && grant.notify))).length;
  return {
    mode, label: state.label, identity, revision: revisionOf(state), canHost: online() !== null, demo, projects,
    invitation: receiver.invitation(), receiver: target ? peerView(target) : null, otherPendingRemovals,
    peers: listed.filter(peer => peer.role === "receive").map(peerView),
  };
}
