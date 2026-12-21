import { z } from "zod";

import { machineCode, machineConsentVersion, machineGrant, machineLabel } from "./machines.ts";
import { SUMMARY_CONSENT, summaryView } from "./plan-summary.ts";
import { devicesSectionSchema } from "./server.ts";
import { randomTextSchema, signInSchema } from "./sign-in.ts";
import { countSchema, hashSchema } from "./values.ts";

export const receiverMachinesPath = "/api/receiver-admin/machines";
export const receiverViewersPath = "/api/receiver-admin/viewers";
export const receiverTicketPath = "/api/receiver-admin/sign-in";
export const receiverSessionPath = "/api/receiver-admin/session";
export const receiverSignIn = signInSchema.extend({ run: z.uuid() }).strict();
export const receiverTicket = z.strictObject({ ticket: randomTextSchema });
export const receiverHeartbeat = 3_000;
const revision = { revision: hashSchema };
const senders = z.array(hashSchema).min(1).max(32);
const project = { project: hashSchema };

export const receiverMachineAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("invite"), label: machineLabel, ...revision }),
  z.strictObject({ action: z.literal("invite-cancel"), invitation: z.uuid() }),
  z.strictObject({ action: z.literal("revoke"), id: z.union([hashSchema, z.uuid()]), ...revision }),
  z.strictObject({ action: z.literal("project-add"), label: machineLabel, fingerprint: hashSchema, senders, ...revision }),
  z.strictObject({ action: z.literal("project-expect"), id: hashSchema, senders, ...revision }),
  z.strictObject({ action: z.literal("project-remove"), id: hashSchema, ...revision }),
  z.strictObject({ action: z.literal("approve"), grant: z.uuid(), ...project, fingerprint: hashSchema,
    consentVersion: z.literal(machineConsentVersion), ...revision }),
  z.strictObject({ action: z.literal("summary-select"), grant: z.uuid(), ...project, previous: z.uuid().nullable(),
    consentVersion: z.literal(SUMMARY_CONSENT), ...revision }),
  z.strictObject({ action: z.literal("summary-revoke"), ...project, previous: z.uuid(), ...revision }),
]);
export const receiverViewerAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("viewer-code"), revision: countSchema }),
  z.strictObject({ action: z.literal("viewer-cancel"), revision: countSchema }),
  z.strictObject({ action: z.literal("viewer-revoke"), id: hashSchema }),
]);
const invitation = z.strictObject({ id: z.uuid(), expiresAt: countSchema });
export const receiverMachines = z.strictObject({
  ...revision, label: machineLabel.nullable(), identity: hashSchema, invitation: invitation.nullable(),
  access: z.strictObject({ enabled: z.boolean(), address: z.string().nullable(), problem: z.string().nullable(), cleanup: z.string().nullable() }),
  peers: z.array(z.strictObject({
    id: hashSchema, label: machineLabel, revoked: z.boolean(), notify: z.boolean(), lastContact: countSchema.nullable(),
    health: z.enum(["waiting", "connected", "offline", "removed"]),
    grants: z.array(machineGrant.extend({ summaryConsent: z.boolean() })),
  })),
  projects: z.array(z.strictObject({
    id: hashSchema, label: machineLabel, fingerprint: hashSchema, senders,
    eligible: z.array(z.uuid()),
    source: z.strictObject({ grant: z.uuid(), generation: z.uuid() }).nullable(),
    summary: summaryView.omit({ plans: true }),
  })),
});
export const receiverViewers = z.strictObject({
  address: z.string().nullable(), revision: countSchema, expiresAt: countSchema.nullable(),
  viewers: devicesSectionSchema.shape.devices,
});
export const receiverMachineResult = z.strictObject({
  code: machineCode.optional(), invitation: invitation.optional(),
});
export const receiverViewerResult = z.strictObject({
  code: z.string().optional(), revision: countSchema.optional(), expiresAt: countSchema.optional(),
});
export type ReceiverMachines = z.infer<typeof receiverMachines>;
export type ReceiverMachineAction = z.infer<typeof receiverMachineAction>;
export type ReceiverViewerAction = z.infer<typeof receiverViewerAction>;
