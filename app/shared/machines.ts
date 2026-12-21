import { z } from "zod";

import { SUMMARY_CONSENT } from "./plan-summary.ts";
import { countSchema, hashSchema } from "./values.ts";

export const machineSettingsPath = "/api/settings/machines";
export const machineMode = z.enum(["standalone", "host", "send"]);
export const machineLabel = z.string().trim().min(1).max(64).regex(/^[^\p{C}]+$/u);
export const machineOrigin = z.string().max(263).regex(/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net:8443$/);
export const machineCode = z.string().regex(/^[\w-]{1,1024}$/);
export const machineConsent = "A guessed repository name can be checked against its fingerprint. Upshot shares this machine’s chosen name, the project fingerprint and opaque registration identifiers with the named receiver. Activity includes plan and slice references, roles, states and times, run correlation keys, read health and, if separately enabled, verified local T3 activity. The receiver’s operator, paired browsers and host administrators can see activity. Reports and short-lived completion evidence stay in memory.";
export const machineConsentVersion = 1;

const revision = { revision: hashSchema };
const projectConsent = { project: hashSchema, fingerprint: hashSchema, consentVersion: z.literal(machineConsentVersion), ...revision };
export const machineAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("mode"), mode: machineMode, ...revision }),
  z.strictObject({ action: z.literal("invite"), label: machineLabel, ...revision }),
  z.strictObject({ action: z.literal("cancel"), invitation: z.uuid() }),
  z.strictObject({ action: z.literal("inspect-code"), code: machineCode }),
  z.strictObject({ action: z.literal("pair"), code: machineCode, identity: hashSchema, label: machineLabel, ...revision }),
  z.strictObject({ action: z.literal("inspect-project"), project: hashSchema }),
  z.strictObject({ action: z.literal("offer"), receiver: hashSchema, ...projectConsent }),
  z.strictObject({ action: z.literal("approve"), grant: z.uuid(), ...projectConsent }),
  z.strictObject({ action: z.literal("revoke"), id: z.union([hashSchema, z.uuid()]), ...revision }),
  z.strictObject({ action: z.literal("summary-enable"), grant: z.uuid(), consentVersion: z.literal(SUMMARY_CONSENT), ...revision }),
  z.strictObject({ action: z.literal("summary-revoke"), grant: z.uuid(), ...revision }),
]);
export type MachineAction = z.infer<typeof machineAction>;

const invitationInfo = z.strictObject({ id: z.uuid(), expiresAt: countSchema });
export const senderSummaryStatus = z.enum([
  "update-required", "awaiting-selection", "selected", "offline", "off", "consent-required",
  "grant-inactive", "project-unavailable", "summary-unsupported", "summary-unavailable", "withdrawal-pending",
]);
export type SenderSummaryStatus = z.infer<typeof senderSummaryStatus>;
export const machineGrant = z.strictObject({
  id: z.uuid(), project: z.string().nullable(), fingerprint: hashSchema,
  state: z.enum(["awaiting-contact", "approve-here", "receiver-approval", "approved", "renew-approval", "project-unavailable", "update-required", "revoked"]),
  notify: z.boolean(), activity: z.enum(["idle", "active", "read-incomplete", "awaiting-report"]),
  summary: z.strictObject({ allowed: z.boolean(), status: senderSummaryStatus }).optional(),
});
export type MachineGrant = z.infer<typeof machineGrant>;
export const machinePeer = z.strictObject({
  id: hashSchema, label: machineLabel, destination: machineOrigin.nullable(), lastContact: countSchema.nullable(),
  health: z.enum(["first-contact", "since-restart", "connected", "retrying", "offline", "lost-trust", "update-required", "revoked"]),
  notify: z.boolean(), grants: z.array(machineGrant),
});
export type MachinePeer = z.infer<typeof machinePeer>;

export const machineSettings = z.strictObject({
  ...revision, mode: machineMode, label: machineLabel.nullable(), identity: hashSchema,
  canHost: z.boolean(), demo: z.boolean(), invitation: invitationInfo.nullable(),
  otherPendingRemovals: countSchema,
  projects: z.array(z.strictObject({ id: hashSchema, name: z.string() })),
  receiver: machinePeer.nullable(), peers: z.array(machinePeer),
});
export type MachineSettings = z.infer<typeof machineSettings>;

export const machineAnswer = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("ok") }),
  z.strictObject({ kind: z.literal("invitation"), code: machineCode, invitation: invitationInfo }),
  z.strictObject({ kind: z.literal("identity"), identity: hashSchema, origin: machineOrigin }),
  z.strictObject({ kind: z.literal("project"), fingerprint: hashSchema }),
]);
export type MachineAnswer = z.infer<typeof machineAnswer>;
