import { z } from "zod";

import { ACTION_LIMIT, actionIdentity, actionRequest, actionState, transferReceipt } from "./human-action.ts";
import { machineLabel } from "./machines.ts";
import { summaryPlans } from "./plan-summary.ts";
import { countSchema, hashSchema, providerSchema, textSchema } from "./values.ts";

export const WORKSPACE_VERSION = 1;
export const WORKSPACE_PATH = "/api/receiver/workspace";
export const QUESTION_COVERAGE = "application/vnd.upshot.question-coverage+json";
export const QUESTION_ACTIONS = "application/vnd.upshot.question-actions+json";
export const SNAPSHOT_BYTES = 24 * 1024;
export const SNAPSHOT_SCOPES = 32;
export const SNAPSHOT_SKEW = 5_000;
const DAY = 86_400_000;
const approval = {
  disclosureVersion: z.literal(1), approvalRevision: z.int().positive(),
  generation: z.uuid(), relationship: z.uuid(), audience: z.uuid(),
};
const project = { grant: z.uuid(), project: hashSchema, senderGeneration: z.uuid(), receiverGeneration: z.uuid() };
const quota = { pool: hashSchema, window: z.string().regex(/^[a-zA-Z0-9_.-]{1,48}$/) };
export const snapshotScope = z.discriminatedUnion("feed", [
  z.strictObject({ ...approval, ...project, feed: z.literal("plans"), sourceGeneration: z.uuid() }),
  z.strictObject({ ...approval, ...project, feed: z.literal("questions") }),
  z.strictObject({ ...approval, ...quota, feed: z.literal("quota") }),
]);
export type SnapshotScope = z.infer<typeof snapshotScope>;

export const WORKSPACE_QUESTION_LIMIT = 32;
export const WORKSPACE_QUESTION_TEXT_LIMIT = 512;
const plainText = textSchema(WORKSPACE_QUESTION_TEXT_LIMIT).refine(text => !/\p{Bidi_Control}/u.test(text));
export const workspaceQuestion = z.strictObject({
  id: hashSchema, text: plainText, deadline: countSchema.nullable(),
  detail: plainText.optional(), askedAt: countSchema.optional(), revision: z.int().positive().optional(),
  plan: summaryPlans.element.shape.key.optional(), slice: summaryPlans.element.shape.slices.element.shape.id.optional(),
}).refine(row => row.slice === undefined || row.plan !== undefined);
const questions = z.array(workspaceQuestion).max(WORKSPACE_QUESTION_LIMIT)
  .refine(rows => new Set(rows.map(row => row.id)).size === rows.length);
export const questionScope = snapshotScope.options[1];
export const reportedAction = actionIdentity.extend({
  request: actionRequest, state: actionState, text: plainText, legacyId: hashSchema,
  replyIn: z.enum(["chat", "dashboard"]), transfer: z.uuid().nullable().optional(),
  offer: z.uuid().optional(), adoption: z.uuid().optional(), adopted: z.literal(true).optional(),
}).refine(row => (row.transfer === undefined && row.offer === undefined) ||
  (row.state === "open" && row.transfer !== undefined && row.offer !== undefined))
  .refine(row => row.epoch === 1 ? row.adoption === undefined : row.adoption !== undefined);
const actionCopy = z.strictObject({
  id: z.uuid(), revision: z.int().positive(), request: actionRequest, state: actionState, text: plainText,
  legacyId: hashSchema, replyIn: z.enum(["chat", "dashboard"]), project: hashSchema,
  source: machineLabel, askedAt: countSchema, confirmedUntil: countSchema, expiresAt: countSchema,
});
export type ActionCopy = z.infer<typeof actionCopy>;
export const actionObservation = z.strictObject({
  scope: questionScope, readAt: countSchema,
  result: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("full"), rows: z.array(reportedAction).max(ACTION_LIMIT), gap: z.boolean() }),
    z.strictObject({ kind: z.literal("renew"), digest: hashSchema }),
    z.strictObject({ kind: z.literal("failed") }),
  ]),
});
export const actionPublication = z.strictObject({
  action: z.literal("human-actions"), version: z.literal(1), sentAt: countSchema,
  observations: z.array(actionObservation).min(1).max(SNAPSHOT_SCOPES),
}).refine(({ observations, sentAt }) => observations.every(row => row.readAt <= sentAt)
  && new Set(observations.map(row => row.scope.grant)).size === observations.length);
export type ActionPublication = z.infer<typeof actionPublication>;
export type ActionObservation = z.infer<typeof actionObservation>;
export type ReportedAction = z.infer<typeof reportedAction>;
export const actionReceipt = z.strictObject({
  generation: z.uuid(), result: z.enum(["accepted", "denied", "copy-missing"]),
  transfers: z.array(transferReceipt).max(ACTION_LIMIT).optional(),
});
export type ActionReceipt = z.infer<typeof actionReceipt>;
const reading = z.strictObject({
  provider: providerSchema, remainingPercent: z.number().min(0).max(100),
  resetAt: countSchema.max(Date.UTC(9999, 0)).nullable(),
});
const result = { readAt: countSchema };
const snapshot = z.discriminatedUnion("kind", [
  z.strictObject({ ...result, kind: z.literal("plans"), plans: summaryPlans }),
  z.strictObject({ ...result, kind: z.literal("questions"), questions }),
  z.strictObject({ ...result, kind: z.literal("quota"), reading }),
]);
export const snapshotPublication = z.strictObject({
  action: z.literal("workspace-update"), version: z.literal(WORKSPACE_VERSION), scope: snapshotScope, sentAt: countSchema,
  result: z.union([snapshot, z.strictObject({ ...result, kind: z.literal("failed") })]),
}).refine(({ scope, result }) => result.kind === "failed" || scope.feed === result.kind)
  .refine(({ result }) => result.kind !== "quota" || result.reading.resetAt === null || result.reading.resetAt > result.readAt);
export type SnapshotPublication = z.infer<typeof snapshotPublication>;
export type SuccessfulSnapshot = z.infer<typeof snapshot>;

export function snapshotDeadline(data: SuccessfulSnapshot, sentAt: number, receivedAt: number): number {
  const start = data.readAt + Math.min(0, receivedAt - sentAt);
  const maximum = start + (data.kind === "plans" ? 3 * DAY : DAY);
  const reset = data.kind === "quota" ? data.reading.resetAt : null;
  return reset === null ? maximum : Math.min(maximum, reset + Math.min(0, receivedAt - sentAt));
}

const view = { source: machineLabel, lastRead: countSchema, expiresAt: countSchema, refresh: z.enum(["ok", "unknown"]) };
const saved = z.discriminatedUnion("kind", [
  z.strictObject({ ...view, kind: z.literal("plans"), project: hashSchema, plans: summaryPlans }),
  z.strictObject({ ...view, kind: z.literal("questions"), project: hashSchema, questions }),
  z.strictObject({ ...view, kind: z.literal("quota"), ...quota, reading }),
]);
export type SavedSnapshot = z.infer<typeof saved>;

/** Retention keeps a report visible after its normal refresh window. */
export function reportIsRecent(report: SavedSnapshot, now: number): boolean {
  const age = now - report.lastRead;
  return report.refresh === "ok" && now < report.expiresAt && age >= -SNAPSHOT_SKEW && age < (report.kind === "quota" ? 3_600_000 : 60_000);
}

const availability = z.enum(["off", "unknown", "last-known"]);
export const workspaceView = z.strictObject({
  now: countSchema,
  availability: z.strictObject({ plans: availability, questions: availability, quota: availability }),
  snapshots: z.array(saved).max(SNAPSHOT_SCOPES),
});
const questionSource = z.strictObject({
  project: hashSchema, source: machineLabel, status: z.enum(["missing", "failed", "expired", "empty", "available"]),
});
export type QuestionSource = z.infer<typeof questionSource>;
// A viewer can request coverage and still read a legacy receiver's strict response.
export const workspaceViewerView = workspaceView.extend({
  questionSources: z.array(questionSource).max(SNAPSHOT_SCOPES).optional(),
  actions: z.array(actionCopy).max(SNAPSHOT_SCOPES * 2 * ACTION_LIMIT).optional(),
  actionAliases: z.array(hashSchema).max(SNAPSHOT_SCOPES * 2 * ACTION_LIMIT).optional(),
  actionGaps: z.array(hashSchema).max(SNAPSHOT_SCOPES).optional(),
});
export type WorkspaceView = z.infer<typeof workspaceViewerView>;

export function questionSourceKey({ project, source }: Pick<QuestionSource, "project" | "source">): string {
  return JSON.stringify(["questions", project, source]);
}

export function withoutActionCopies(workspace: WorkspaceView | null) {
  const visibleActions = new Set([...(workspace?.actionAliases ?? []), ...(workspace?.actions?.map(action => action.legacyId) ?? [])]);
  return workspace?.snapshots.map(row => row.kind === "questions" ?
    { ...row, questions: row.questions.filter(question => !visibleActions.has(question.id)) } : row) ?? [];
}

export function snapshotViewKey(row: WorkspaceView["snapshots"][number]) {
  return JSON.stringify(row.kind === "quota"
    ? [row.kind, row.pool, row.window, row.source]
    : [row.kind, row.project, row.source]);
}

export function currentSnapshots(rows: readonly SavedSnapshot[], now: number): SavedSnapshot[] {
  return rows.flatMap<SavedSnapshot>(row => row.expiresAt <= now ? [] : row.kind === "questions" ? [{
    ...row, questions: row.questions.filter(question => question.deadline === null || question.deadline > now),
  }] : [row]);
}
