import { z } from "zod";

import { activityReportSchema } from "../../shared/activity-report.ts";
import { randomTextSchema as secret } from "../../shared/sign-in.ts";
import { countSchema, hashSchema } from "../../shared/values.ts";

export const origin = z.string().max(263).regex(/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net:8443$/);
export const publicKey = z.string().regex(/^[\w-]{40,128}$/);
const hpkeKey = z.string().regex(/^[\w-]{87}$/);
export const signature = z.string().regex(/^[\w-]{86}$/);
export const label = z.string().trim().min(1).max(64).regex(/^[^\p{C}]+$/u);
export const selection = z.strictObject({ id: hashSchema, generation: z.uuid(), fingerprint: hashSchema });
export type Selection = z.infer<typeof selection>;
export function sameProject(a: Selection | null, b: Selection | null): boolean {
  return a !== null && a.id === b?.id && a.generation === b.generation && a.fingerprint === b.fingerprint;
}

export const paths = { hello: "/api/machines/hello", exchange: "/api/machines/exchange" } as const;
export type Path = (typeof paths)[keyof typeof paths];
export const versions = z.array(z.int().min(1).max(255)).max(16);
export const supported = [1];
const scope = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("pair") }),
  z.strictObject({ kind: z.literal("peer"), relationship: z.uuid() }),
  z.strictObject({ kind: z.literal("grant"), id: z.uuid(), relationship: z.uuid() }),
]);
export const hello = z.strictObject({
  client: publicKey, server: publicKey, ephemeral: hpkeKey, nonce: secret, scope,
  feeds: z.strictObject({ activity: versions }),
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
export const REPORT_CONSENT = 1;
export const request = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("pair"), secret, label, relationship: z.uuid() }),
  z.strictObject({ action: z.literal("check") }),
  z.strictObject({ action: z.literal("offer"), project: selection, consentVersion: z.literal(REPORT_CONSENT).optional() }),
  z.strictObject({ action: z.literal("revoke") }),
  z.strictObject({ action: z.literal("ack") }),
  z.strictObject({ action: z.literal("report"), version: z.int().positive(), project: selection, receiver: selection, approval: z.uuid(), sentAt: countSchema, snapshot: activityReportSchema }),
]);
export const response = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("paired"), label, relationship: z.uuid() }),
  z.strictObject({ status: z.enum(["pending", "revoked", "accepted", "update-required", "project-unavailable", "consent-required"]) }),
  z.strictObject({ status: z.literal("approved"), project: selection, approval: z.uuid(), correlation: secret }),
]);

export const consent = "A guessed repository name can be checked against its fingerprint. Upshot shares this machine’s chosen name, the project fingerprint and opaque registration identifiers with the named receiver. Activity includes plan and slice references, roles, states and times, run correlation keys, read health and, if separately enabled, verified local T3 activity. The receiver’s operator, paired browsers and host administrators can see activity. Reports and short-lived completion evidence stay in memory.";
