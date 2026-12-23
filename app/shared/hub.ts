import { z } from "zod";

import { planSchema, sliceSchema } from "./project.ts";
import { countSchema, hashSchema, timeSchema } from "./values.ts";

/** One default-branch plan in the Hub section, with its first appearance and unreadable slice count. */
export const hubPlanSchema = z.object({
  ...planSchema.shape,
  firstSeenAt: timeSchema.nullable(),
  unreadableSlices: countSchema,
});
export type HubPlan = z.infer<typeof hubPlanSchema>;

export const hubHistoryStatusSchema = z.enum(["available", "shallow", "limit", "unavailable"]);
export type HubHistoryStatus = z.infer<typeof hubHistoryStatusSchema>;

export const hubUnavailableReasonSchema = z.enum(["no-default-branch", "unreadable", "invalid-data", "no-answer"]);
export type HubUnavailableReason = z.infer<typeof hubUnavailableReasonSchema>;

const identity = { id: hashSchema, name: z.string() };

/** One PC-only Hub snapshot for a project, read from a single verified default-branch commit. */
export const hubSectionSchema = z.discriminatedUnion("status", [
  z.object({
    ...identity,
    status: z.literal("available"),
    branch: z.string().min(1),
    commit: z.string().regex(/^[0-9a-f]{40,64}$/),
    noPlans: z.boolean(),
    history: hubHistoryStatusSchema,
    plans: z.array(hubPlanSchema),
    slices: z.array(sliceSchema),
    problems: z.array(z.string()),
  }),
  z.object({
    ...identity,
    status: z.literal("unavailable"),
    reason: hubUnavailableReasonSchema,
  }),
]);
export type HubSection = z.infer<typeof hubSectionSchema>;
export type AvailableHub = Extract<HubSection, { status: "available" }>;
