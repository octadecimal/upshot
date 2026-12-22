import { z } from "zod";

import { activityReportSchema } from "../../shared/activity-report.ts";
import { machineConsent as consent, machineConsentVersion as REPORT_CONSENT, machineLabel as label, machineOrigin as origin } from "../../shared/machines.ts";
import { summarySnapshot } from "../../shared/plan-summary.ts";
import { snapshotPublication } from "../../shared/receiver-workspace.ts";
import { randomTextSchema as secret } from "../../shared/sign-in.ts";
import { snapshotOffer, snapshotSelection } from "../../shared/snapshot-consent.ts";
import { HISTORY_CHANNEL_VERSION, historyPermission, historyResult } from "../../shared/timeline-history.ts";
import { countSchema, hashSchema } from "../../shared/values.ts";

export const publicKey = z.string().regex(/^[\w-]{40,128}$/);
const hpkeKey = z.string().regex(/^[\w-]{87}$/);
export const signature = z.string().regex(/^[\w-]{86}$/);
export const selection = z.strictObject({ id: hashSchema, generation: z.uuid(), fingerprint: hashSchema });
export type Selection = z.infer<typeof selection>;
export function sameProject(a: Selection | null, b: Selection | null): boolean {
  return a !== null && a.id === b?.id && a.generation === b.generation && a.fingerprint === b.fingerprint;
}

export const paths = {
  hello: "/api/machines/hello", exchange: "/api/machines/exchange",
  summaryHello: "/api/machines/summary/hello", summaryExchange: "/api/machines/summary/exchange",
  workspaceHello: "/api/machines/workspace/hello", workspaceExchange: "/api/machines/workspace/exchange",
} as const;
export type Path = (typeof paths)[keyof typeof paths];
export const versions = z.array(z.int().min(1).max(255)).max(16);
export const supported = [1];
// Version 2 requires the durable, two-owner decision exchange before publication.
export const WORKSPACE_CHANNEL_VERSIONS = [HISTORY_CHANNEL_VERSION, 2];
const DECISIONS_PER_REQUEST = 2;
const decision = z.strictObject({
  offer: snapshotOffer, confirmation: z.uuid().nullable(), withdrawal: z.uuid().nullable(),
});
const decisionAnswer = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("ignored"), id: z.uuid() }),
  z.strictObject({ kind: z.literal("capacity"), id: z.uuid() }),
  z.strictObject({ kind: z.literal("selection"), id: z.uuid(), selection: snapshotSelection.nullable() }),
  z.strictObject({ kind: z.enum(["withdraw", "ack"]), id: z.uuid(), token: z.uuid() }),
]);
const scope = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("pair") }),
  z.strictObject({ kind: z.literal("peer"), relationship: z.uuid() }),
  z.strictObject({ kind: z.literal("grant"), id: z.uuid(), relationship: z.uuid() }),
  z.strictObject({ kind: z.literal("workspace"), relationship: z.uuid() }),
]);
export const hello = z.strictObject({
  client: publicKey, server: publicKey, ephemeral: hpkeKey, nonce: secret, scope,
  feeds: z.strictObject({ activity: versions, summary: versions.optional() }),
});
export const opening = z.strictObject({ hello, signature });
export const reply = z.strictObject({
  id: z.uuid(), ephemeral: hpkeKey, feeds: hello.shape.feeds, key: publicKey, signature,
});
export const changedProof = z.strictObject({ key: publicKey, signature });
export const envelope = z.strictObject({
  id: z.uuid(), sequence: z.int().positive().max(0xffff_ffff), ciphertext: z.string().max(48_000).regex(/^[\w-]+$/),
  enc: hpkeKey,
});
export const invitation = z.strictObject({ version: z.literal(1), origin, key: publicKey, secret });
export const summaryConsentVersion = z.int().positive();
export const summaryPermission = z.strictObject({
  revision: z.int().positive(), enabled: z.boolean(), consentVersion: summaryConsentVersion.optional(),
});
const grantBinding = { project: selection, receiver: selection, approval: z.uuid() };
export const historyBinding = z.strictObject({ grant: z.uuid(), ...grantBinding });
export type HistoryBinding = z.infer<typeof historyBinding>;
const historySetting = historyBinding.extend({ permission: historyPermission });
export type HistorySetting = z.infer<typeof historySetting>;
export const historyPublication = historySetting.extend({
  action: z.literal("timeline-history"), version: z.literal(1), sentAt: countSchema, result: historyResult,
}).refine(({ result, sentAt }) => result.readAt <= sentAt && (result.kind === "failed" ||
  result.records.groups.every(row => row[6].every(item => (item[0] === "sample" ? item[2] : item[1]) <= result.readAt))));
export type HistoryPublication = z.infer<typeof historyPublication>;
export const request = z.union([z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("pair"), secret, label, relationship: z.uuid() }),
  z.strictObject({ action: z.literal("check") }),
  z.strictObject({ action: z.literal("offer"), project: selection, consentVersion: z.literal(REPORT_CONSENT).optional() }),
  z.strictObject({ action: z.literal("revoke") }),
  z.strictObject({ action: z.literal("ack") }),
  z.strictObject({ action: z.literal("report"), version: z.int().positive(), project: selection, receiver: selection, approval: z.uuid(), sentAt: countSchema, snapshot: activityReportSchema }),
  z.strictObject({ action: z.literal("summary-check"), ...grantBinding, permission: summaryPermission }),
  z.strictObject({ action: z.literal("summary-update"), ...grantBinding, generation: z.uuid(), permissionRevision: countSchema,
    version: z.literal(1), sentAt: countSchema, snapshot: summarySnapshot }),
  z.strictObject({ action: z.literal("workspace-decisions"), decisions: z.array(decision).max(DECISIONS_PER_REQUEST),
    history: z.array(historySetting).max(16).refine(rows => new Set(rows.map(row => row.grant)).size === rows.length).optional() }),
]), snapshotPublication, historyPublication]);
export const response = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("paired"), label, relationship: z.uuid() }),
  z.strictObject({ status: z.enum(["pending", "revoked", "accepted", "update-required", "project-unavailable", "consent-required", "summary-unsupported", "summary-unavailable", "workspace-denied", "workspace-capacity"]) }),
  z.strictObject({ status: z.literal("approved"), project: selection, approval: z.uuid(), correlation: secret }),
  z.strictObject({ status: z.literal("summary-selection"), generation: z.uuid().nullable() }),
  z.strictObject({ status: z.literal("summary-withdrawn"), revision: z.int().positive() }),
  z.strictObject({ status: z.literal("workspace-decisions"), decisions: z.array(decisionAnswer).max(DECISIONS_PER_REQUEST) }),
]);

export type WorkspaceDecision = z.infer<typeof decision>;
export type WorkspaceDecisionAnswer = z.infer<typeof decisionAnswer>;
export { DECISIONS_PER_REQUEST };

export { consent, REPORT_CONSENT, label, origin };
