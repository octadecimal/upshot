import type { ReceiverMachines } from "../../shared/receiver-admin.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { activityHealth, type MachineStore, peerId, type Receiver, REPORT_CONSENT, revisionOf, summaryEligible } from "../machines/index.ts";
import type { ExternalAccess } from "./access.ts";

export function machineSettings(store: MachineStore, receiver: Receiver, access: ExternalAccess, identity: string, now: number): ReceiverMachines {
  const state = store.read();
  const projects = state.receiverProjects ?? [];
  const reports = new Map(receiver.latest(false).map(report => [report.grant, report.snapshot]));
  const { enabled, address, problem, cleanup } = access.status;
  return {
    revision: revisionOf(state), label: state.label, identity, invitation: receiver.invitation(),
    access: { enabled, address, problem, cleanup },
    peers: state.peers.filter(peer => peer.role === "receive").map(peer => {
      const lastContact = receiver.lastContact(peer.key);
      return {
        id: peerId(peer.key), label: peer.label, revoked: peer.revoked, notify: peer.notify, lastContact,
        health: peer.revoked ? "removed" : lastContact === null ? "waiting" : now - lastContact >= 60_000 ? "offline" : "connected",
        grants: state.grants.filter(grant => grant.peer === peer.key).map(grant => {
          const report = reports.get(grant.id);
          return {
            id: grant.id, project: projects.find(project => project.id === grant.receiver?.id)?.label ?? null,
            fingerprint: grant.sender.fingerprint, notify: grant.notify,
            state: grant.revoked ? "revoked" : receiver.needsUpdate(grant.id) ? "update-required"
              : receiver.paused(grant.id) ? "project-unavailable" : !grant.receiver ? "approve-here"
                : grant.consentVersion === REPORT_CONSENT ? "approved" : "renew-approval",
            activity: report ? activityHealth(report) : "awaiting-report",
            summaryConsent: grant.summaryPermission?.enabled === true && grant.summaryPermission.consentVersion === SUMMARY_CONSENT,
          };
        }),
      };
    }),
    projects: projects.map(project => {
      const { coverage, source, lastRead, expiresAt } = receiver.summaries.view(state, project);
      return {
        id: project.id, label: project.label, fingerprint: project.fingerprint, senders: project.senders,
        eligible: state.grants.filter(grant => summaryEligible(state, project, grant)
          && grant.summaryPermission?.consentVersion === SUMMARY_CONSENT).map(grant => grant.id),
        source: project.summarySource ? { generation: project.summarySource.generation, grant: project.summarySource.grant } : null,
        summary: { coverage, source, lastRead, expiresAt },
      };
    }),
  };
}
