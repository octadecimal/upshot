import { z } from "zod";

import { machineLabel, machineOrigin } from "./machines.ts";
import { snapshotScope } from "./receiver-workspace.ts";
import { hashSchema, lineSchema } from "./values.ts";

export const SNAPSHOT_DISCLOSURE = 1;
export const SNAPSHOT_VIEWER_LIMIT = 32;
export const sourceConsentPath = "/api/settings/machines/snapshots";
export const receiverConsentPath = "/api/receiver-admin/machines/snapshots";
export const snapshotFeed = z.enum(["plans", "questions", "quota"]);
const questionOverflow = z.enum(["question-limit", "byte-limit"]);
export type QuestionOverflow = z.infer<typeof questionOverflow>;
export const snapshotWindow = z.string().regex(/^[a-zA-Z0-9_.-]{1,48}$/);
export const snapshotDisclosures = {
  plans: { name: "Saved plans", fields: "Plan and slice keys and states. When Plan details is on, this includes titles, short excerpts, dependencies, readiness, gate presence and merge policy", retention: "Up to 72 hours from the source read" },
  questions: { name: "Open questions", fields: "Question identifiers, text, deadlines and explicit action requests with their status", retention: "Up to 24 hours from the source read" },
  quota: { name: "Quota", fields: "Provider, remaining percentage and reset time for one quota window", retention: "Until reset or 24 hours from the source read, whichever comes first" },
};

const quota = { pool: hashSchema, window: snapshotWindow };
const project = { grant: z.uuid(), project: hashSchema, senderGeneration: z.uuid(), receiverGeneration: z.uuid() };
export const snapshotOfferTarget = z.discriminatedUnion("feed", [
  z.strictObject({ feed: z.literal("plans"), ...project, summaryRevision: z.int().positive() }),
  z.strictObject({ feed: z.literal("questions"), ...project }),
  z.strictObject({ feed: z.literal("quota"), ...quota }),
]);
export const snapshotOffer = z.strictObject({
  id: z.uuid(), relationship: z.uuid(), disclosureVersion: z.int().positive(), target: snapshotOfferTarget,
});
export type SnapshotOffer = z.infer<typeof snapshotOffer>;

export function snapshotDestination(target: Pick<Extract<SnapshotOffer["target"], { feed: "plans" }>, "feed" | "project">
  | Pick<Extract<SnapshotOffer["target"], { feed: "questions" }>, "feed" | "project" | "grant">
  | Extract<SnapshotOffer["target"], { feed: "quota" }>) {
  switch (target.feed) {
    case "plans": return JSON.stringify([target.feed, target.project]);
    case "questions": return JSON.stringify([target.feed, target.project, target.grant]);
    case "quota": return JSON.stringify([target.feed, target.pool, target.window]);
  }
}

export function narrowerAudience(previous: readonly string[], next: readonly string[]) {
  return next.length > 0 && next.length < previous.length && next.every(id => previous.includes(id));
}

const viewer = z.strictObject({ id: hashSchema, name: lineSchema(60) });
const unique = (rows: readonly string[]) => new Set(rows).size === rows.length;
const viewerIds = z.array(hashSchema).min(1).max(SNAPSHOT_VIEWER_LIMIT).refine(unique);
export const snapshotSelection = z.strictObject({
  scope: snapshotScope, viewers: z.array(viewer).min(1).max(SNAPSHOT_VIEWER_LIMIT).refine(rows => unique(rows.map(row => row.id))),
});
export type SnapshotSelection = z.infer<typeof snapshotSelection>;
export const snapshotWithdrawal = z.strictObject({ offer: snapshotOffer, token: z.uuid() });

const revision = { revision: hashSchema };
const review = { ...revision, disclosureVersion: z.literal(SNAPSHOT_DISCLOSURE) };
export const snapshotRevoke = z.strictObject({ action: z.literal("withdraw"), id: z.uuid(), ...revision });
export const snapshotOwnerAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("offer-project"), feed: z.enum(["plans", "questions"]), grant: z.uuid(), ...review }),
  z.strictObject({ action: z.literal("offer-quota"), ...quota, ...review }),
  z.strictObject({ action: z.literal("select"), id: z.uuid(), viewers: viewerIds, pool: hashSchema.optional(), previous: z.uuid().nullable(), ...review }),
  z.strictObject({ action: z.literal("confirm"), id: z.uuid(), generation: z.uuid(), ...review }),
  snapshotRevoke,
]);
export type SnapshotOwnerAction = z.infer<typeof snapshotOwnerAction>;
export const snapshotOwnerSettings = z.strictObject({
  ...revision, side: z.enum(["send", "receive"]),
  destination: z.strictObject({ name: machineLabel, origin: machineOrigin }).nullable(),
  compatibility: z.enum(["ready", "incompatible", "unavailable"]),
  projects: z.array(z.strictObject({ grant: z.uuid(), name: z.string(), plans: z.boolean() })),
  quotaChoices: z.array(z.strictObject({ ...quota, label: z.string().min(1).max(160) })).optional(),
  eligibleViewers: z.array(viewer),
  records: z.array(z.strictObject({
    offer: snapshotOffer, peer: machineLabel, source: z.string(), selection: snapshotSelection.nullable(),
    state: z.enum(["pending", "confirmation-required", "active", "incompatible", "withdrawal-pending", "off"]),
    compatibility: z.enum(["ready", "incompatible", "unavailable"]),
    capacity: z.literal(true).optional(),
    questionOverflow: questionOverflow.optional(),
  })),
});
export type SnapshotOwnerSettings = z.infer<typeof snapshotOwnerSettings>;
