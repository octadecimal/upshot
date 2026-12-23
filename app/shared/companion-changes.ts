import { z } from "zod";

import { activitySliceRef } from "./activity-report.ts";
import { sliceStateSchema } from "./plan.ts";
import { countSchema, hashSchema } from "./values.ts";

export const COMPANION_CHANGES = "/api/receiver/companion-changes/v1";
export const COMPANION_POSITION_PREFIX = "upshot.companion.position.";
export const CHANGE_AGE = 86_400_000;
export const CHANGE_PAGE = 24;
const state = z.enum(["pending", "passed", "failed", "other"]);
export const changeRef = z.string().max(193).regex(activitySliceRef);
export const change = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.enum(["request", "answered", "picked-up", "resumed"]), action: z.uuid(),
    ref: changeRef.nullable(), at: countSchema }),
  z.strictObject({ kind: z.literal("slice"), ref: changeRef,
    from: sliceStateSchema, to: sliceStateSchema, at: countSchema }),
  z.strictObject({ kind: z.literal("checks"), ref: changeRef, state, at: countSchema }),
]);
export type Change = z.infer<typeof change>;
type ActionChange = Extract<Change, { action: string }>;
export type ChangeFact =
  | { kind: "action"; action: string; revision: number; state: ActionChange["kind"] | "ended"; ref: ActionChange["ref"]; at: number; askedAt: number }
  | { kind: "slice"; ref: string; state: Extract<Change, { kind: "slice" }>["to"]; at: number }
  | { kind: "checks"; ref: string; state: Extract<Change, { kind: "checks" }>["state"]; observation: string; at: number };
export interface ChangeLane { scope: string; project: string; complete: boolean; facts: readonly ChangeFact[] }
export const changeRead = z.strictObject({ project: hashSchema, cursor: z.uuid().nullable() });
export const changePage = z.strictObject({
  cursor: z.uuid(), gap: z.boolean(), partial: z.boolean(), more: z.boolean(), rows: z.array(change).max(CHANGE_PAGE),
});
export type ChangePage = z.infer<typeof changePage>;
