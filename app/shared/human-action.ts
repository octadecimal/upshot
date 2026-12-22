import { z } from "zod";

import { lineSchema, sliceRefSchema, textSchema, timeSchema } from "./values.ts";

export const ACTION_FRESH_MS = 60_000;
export const ACTION_SAVED_MS = 86_400_000;
export const ACTION_MAX_AGE_MS = 30 * ACTION_SAVED_MS;
export const ACTION_LIMIT = 32;
export const ACTION_RATE = 120;
export const ACTION_BYTES = 24 * 1024;

const plain = (length: number) => textSchema(length).refine(text => !/\p{Bidi_Control}/u.test(text));
export const actionRequest = z.strictObject({
  actor: z.enum(["member", "reviewer", "other"]),
  kind: z.enum(["decision", "test", "approval"]),
  reason: plain(240),
  unlocks: plain(240),
  slices: z.array(sliceRefSchema.refine(text => !/\p{Bidi_Control}/u.test(text))).max(16)
    .refine(rows => new Set(rows).size === rows.length),
  revision: lineSchema(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/),
  blocks: z.boolean(),
});
export const actionIdentity = z.strictObject({
  handle: z.uuid(), epoch: z.int().positive().max(0xffff), askedAt: timeSchema, revision: z.int().positive(),
});
export const actionHandoff = actionIdentity.extend({ offer: z.uuid() });
export const actionState = z.enum(["open", "answered", "picked-up", "resumed", "withdrawn", "dismissed"]);
export const localAction = z.strictObject({
  request: actionRequest, identity: actionIdentity.omit({ revision: true }),
  event: z.enum(["answered", "picked-up", "resumed"]).optional(),
  transfer: z.uuid().nullable().optional(),
  offer: z.uuid().optional(),
  adoption: z.uuid().optional(),
  adopted: z.literal(true).optional(),
});
export const transferReceipt = actionIdentity.pick({ handle: true, epoch: true, revision: true }).extend({
  result: z.enum(["moved", "cancelled", "adopted"]),
  target: z.uuid().nullable().optional(),
  offer: z.uuid().optional(),
});
export type TransferReceipt = z.infer<typeof transferReceipt>;
export type ActionRequest = z.infer<typeof actionRequest>;

export function isCurrentMemberBlocker(
  row: { state: z.infer<typeof actionState>; request: ActionRequest; confirmedUntil: number },
  now: number,
) {
  return row.state === "open" && row.request.actor === "member" && row.request.blocks && row.confirmedUntil > now;
}

export function actionLabel(state: z.infer<typeof actionState>, blocked: boolean, fresh: boolean) {
  switch (state) {
    case "open": return blocked ? "Blocked on you" : fresh ? "Open request" : "Open at last report";
    case "answered": return "Answered · Awaiting pickup";
    case "picked-up": return "Picked up";
    case "resumed": return "Resumed";
    case "withdrawn": return "Withdrawn";
    case "dismissed": return "Dismissed";
  }
}
