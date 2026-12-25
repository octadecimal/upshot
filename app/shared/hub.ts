import { z } from "zod";

import { planSchema, sliceSchema, taskSchema } from "./project.ts";
import { countSchema, hashSchema, planNameSchema, sliceRefSchema, timeSchema } from "./values.ts";

const targetsSchema = z.array(z.object({ plan: planNameSchema, slice: sliceRefSchema.nullable() }));

/** One default-branch plan in the Hub section, with its first appearance and unreadable slice count. */
export const hubPlanSchema = z.object({
  ...planSchema.shape,
  firstSeenAt: timeSchema.nullable(),
  unreadableSlices: countSchema,
  area: z.string().optional(),
  /** The file name of the plan this one says it follows. */
  follows: z.string().optional(),
  // What the plan's own header states. A `replacedBy` with no target is unclear, and keeps the line's text.
  replacedBy: z.object({ text: z.string(), targets: targetsSchema }).optional(),
  retired: z.string().optional(),
  affects: z.object({ areas: z.array(z.string()), unknown: z.array(z.string()) }).optional(),
});
export type HubPlan = z.infer<typeof hubPlanSchema>;

export const hubHistoryStatusSchema = z.enum(["available", "shallow", "limit", "unavailable"]);
export type HubHistoryStatus = z.infer<typeof hubHistoryStatusSchema>;

export const hubUnavailableReasonSchema = z.enum(["no-default-branch", "unreadable", "invalid-data", "no-answer", "missing-folder"]);
export type HubUnavailableReason = z.infer<typeof hubUnavailableReasonSchema>;

/** Recent work that the Hub's commit has no plan or slice for, from the session records Upshot still holds. */
export const hubActivityItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  role: taskSchema.shape.role,
  startedAt: timeSchema.nullable(),
  /** The plan or slice that the record names and the commit does not have. Null when it names none. */
  notFound: z.string().nullable(),
  /** The hashes of the sessions that did it, which the page compares with its T3 threads. Absent when none is known. */
  sessions: z.array(hashSchema).optional(),
});
export type HubActivityItem = z.infer<typeof hubActivityItemSchema>;

export const hubActivitySchema = z.object({
  /** Whether some session records could not be read. Older activity can be missing either way. */
  partial: z.boolean(),
  items: z.array(hubActivityItemSchema),
});
export type HubActivity = z.infer<typeof hubActivitySchema>;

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
    /** The areas the index declares, in its order. Absent when it declares none. */
    areas: z.array(z.string()).optional(),
    // Each superseded slice, with its text as written and what that names. No target means unclear.
    // The schemas are inline to keep the built server library small.
    replacements: z.array(z.object({
      slice: sliceRefSchema,
      text: z.string(),
      targets: targetsSchema,
    })).optional(),
  }),
  z.object({
    ...identity,
    status: z.literal("unavailable"),
    reason: hubUnavailableReasonSchema,
  }),
]);
export type HubSection = z.infer<typeof hubSectionSchema>;
export type AvailableHub = Extract<HubSection, { status: "available" }>;
export type HubReplacement = NonNullable<AvailableHub["replacements"]>[number];
export type HubReplacementTarget = HubReplacement["targets"][number];

/** The slice that "Build this slice" can ask for: a proposed or authorized one, in a plan that is not superseded. Null for any other. */
export function buildableSlice({ plans, slices }: Pick<AvailableHub, "plans" | "slices">, ref: string): AvailableHub["slices"][number] | null {
  const slice = slices.find((one) => one.ref === ref);
  if (slice === undefined || (slice.state !== "proposed" && slice.state !== "authorized")) return null;
  const plan = plans.find(({ name }) => name === slice.plan);
  return plan === undefined || plan.state === "superseded" ? null : slice;
}
