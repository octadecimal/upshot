import { z } from "zod";

import { planSchema, sliceSchema, taskSchema } from "./project.ts";
import { countSchema, hashSchema, planNameSchema, sliceRefSchema, timeSchema } from "./values.ts";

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

/** Recent work that the Hub's commit has no plan or slice for, from the session records Upshot still holds. */
export const hubActivityItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  role: taskSchema.shape.role,
  startedAt: timeSchema.nullable(),
  /** The plan or slice that the record names and the commit does not have. Null when it names none. */
  notFound: z.string().nullable(),
});
export type HubActivityItem = z.infer<typeof hubActivityItemSchema>;

export const hubActivitySchema = z.object({
  /** Whether some session records could not be read. Older activity can be missing either way. */
  partial: z.boolean(),
  items: z.array(hubActivityItemSchema),
});
export type HubActivity = z.infer<typeof hubActivitySchema>;

/** A plan or one of its slices that a superseded slice names. `slice` is null when it names the whole plan. */
export const hubReplacementTargetSchema = z.object({ plan: planNameSchema, slice: sliceRefSchema.nullable() });
export type HubReplacementTarget = z.infer<typeof hubReplacementTargetSchema>;

/** One superseded slice, with what it says as written. No target means the replacement is unclear. */
export const hubReplacementSchema = z.object({ slice: sliceRefSchema, text: z.string(), targets: z.array(hubReplacementTargetSchema) });
export type HubReplacement = z.infer<typeof hubReplacementSchema>;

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
    activity: hubActivitySchema.optional(),
    replacements: z.array(hubReplacementSchema).optional(),
  }),
  z.object({
    ...identity,
    status: z.literal("unavailable"),
    reason: hubUnavailableReasonSchema,
  }),
]);
export type HubSection = z.infer<typeof hubSectionSchema>;
export type AvailableHub = Extract<HubSection, { status: "available" }>;
