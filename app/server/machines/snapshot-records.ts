import { randomUUID } from "node:crypto";

import { z } from "zod";

import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { SNAPSHOT_DISCLOSURE, SNAPSHOT_VIEWER_LIMIT, snapshotOffer, snapshotSelection } from "../../shared/snapshot-consent.ts";
import type { SnapshotScope } from "../../shared/receiver-workspace.ts";
import { publicKey, REPORT_CONSENT, sameProject } from "./wire.ts";
import type { State } from "./state.ts";

const approval = z.strictObject({ selection: snapshotSelection, readAfter: z.int().nonnegative() });
export type ConfirmedSnapshot = z.infer<typeof approval>;
// A saved read can still belong to any confirmed generation in a chain of strict audience reductions.
// Every reduction removes at least one viewer, so this chain is bounded by the original audience size.
const retained = z.union([z.array(approval).max(SNAPSHOT_VIEWER_LIMIT - 1), approval, z.null()])
  .transform(value => value === null ? [] : Array.isArray(value) ? value : [value]);
const record = z.strictObject({
  peer: publicKey, offer: snapshotOffer, selection: snapshotSelection.nullable(),
  confirmed: approval.nullable(), retained,
  retired: z.strictObject({ token: z.uuid(), pending: z.boolean() }).nullable(),
});
// Keep retirement records while their pinned relationship still exists.
export const SNAPSHOT_RECORD_LIMIT = 512;
export const snapshotRecords = z.strictObject({ version: z.literal(1), rows: z.array(record).max(SNAPSHOT_RECORD_LIMIT) })
  .refine(({ rows }) => new Set(rows.map(row => row.offer.id)).size === rows.length);
export type SnapshotRecord = z.infer<typeof record>;
export const exact = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

export function retire(record: SnapshotRecord, token: string = randomUUID(), pending = true) {
  record.retired ??= { token, pending };
  record.selection = record.confirmed = null;
  record.retained = [];
}

export function livePeer(state: State, { peer, offer }: SnapshotRecord) {
  return state.peers.find(one => !one.revoked && one.key === peer && one.relationship === offer.relationship);
}

export function liveBinding(state: State, row: SnapshotRecord, scope?: SnapshotScope) {
  const peer = livePeer(state, row);
  if (!peer) return false;
  const target = row.offer.target;
  if (target.feed === "quota") return peer.role === "send" || state.receiverProjects !== undefined;
  const grant = state.grants.find(one => one.id === target.grant && one.peer === peer.key && !one.revoked
    && one.approval && one.consentVersion === REPORT_CONSENT && one.sender.generation === target.senderGeneration
    && one.receiver?.id === target.project && one.receiver.generation === target.receiverGeneration);
  if (!grant) return false;
  if (target.feed === "plans" && !(grant.summaryPermission?.enabled && grant.summaryPermission.consentVersion === SUMMARY_CONSENT
    && grant.summaryPermission.revision === target.summaryRevision)) return false;
  if (peer.role === "send") return true;
  const project = state.receiverProjects?.find(one => sameProject(grant.receiver, one));
  return project !== undefined && (target.feed === "questions" || (project.summarySource?.grant === grant.id
    && project.summarySource.consentVersion === SUMMARY_CONSENT && project.summarySource.permissionRevision === target.summaryRevision
    && (scope?.feed !== "plans" || scope.sourceGeneration === project.summarySource.generation)));
}

export function retireChangedSnapshots(state: State) {
  if (!state.snapshots) return;
  state.snapshots.rows = state.snapshots.rows.filter(row => livePeer(state, row));
  for (const row of state.snapshots.rows) {
    if (row.offer.disclosureVersion !== SNAPSHOT_DISCLOSURE) continue;
    if (!liveBinding(state, row, row.selection?.scope)) retire(row);
    else row.retained = row.retained.filter(approval => liveBinding(state, row, approval.selection.scope));
  }
}
