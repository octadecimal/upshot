import { z } from "zod";

import { sliceReportSchema } from "./project.ts";
import { countSchema, hashSchema } from "./values.ts";

export const activityPlanSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
export const legacyActivitySliceRef = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*$/;
export const activitySliceRef = /^[a-z0-9][a-z0-9-]*\/(?:[a-z0-9][a-z0-9.-]*|[A-Z][a-z]?)$/;
const slice = z.string().regex(activitySliceRef);
const grant = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/);
const reference = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("project") }),
  z.strictObject({ kind: z.literal("plan"), key: activityPlanSchema }),
  z.strictObject({ kind: z.literal("slice"), key: slice }),
]);
const execution = z.discriminatedUnion("source", [
  z.strictObject({ source: z.literal("unknown") }),
  z.strictObject({ source: z.literal("reporter") }),
  z.strictObject({ source: z.literal("environment"), key: hashSchema }),
]);
const match = { assignmentKey: hashSchema, runKey: hashSchema, t3Key: hashSchema.optional(), execution, observedAt: countSchema };
const role = z.enum(["implementation", "planning", "review", "session"]);
const currentState = z.enum(["reserved", "pending", "started"]);
const assignments = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("current"), ...match, reference, role, state: currentState,
    firstObservedAt: countSchema, startedAt: countSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal("binding"), ...match, t3Key: hashSchema, firstObservedAt: countSchema,
    reference: z.union([reference.options[1], reference.options[2]]), role,
  }),
  z.strictObject({ kind: z.literal("suppression"), ...match }),
]);
const sample = z.strictObject({
  t3Key: hashSchema, observedAt: countSchema, boundOnly: z.literal(true).optional(), state: currentState.exclude(["reserved"]),
  execution: z.union([execution.options[1], execution.options[2]]),
});
const transition = z.strictObject({
  runKey: hashSchema, sliceRef: slice, state: sliceReportSchema.shape.state, at: countSchema, lastResetAt: countSchema.optional(),
});
export const sampleHealthSchema = z.enum(["disabled", "unread", "ok", "failed"]);

export function legacyAssignment(row: ActivityAssignment): boolean {
  return row.kind === "suppression" || (row.role !== "session"
    && (row.reference.kind !== "slice" || legacyActivitySliceRef.test(row.reference.key)));
}

/** A grant-scoped snapshot of local evidence. Every nested object is a closed wire shape. */
export const activityReportSchema = z.strictObject({
  version: z.union([z.literal(1), z.literal(2)]), grantId: grant, readHealth: z.enum(["ok", "partial"]),
  sampleHealth: sampleHealthSchema,
  correlationIncomplete: z.literal(true).optional(),
  environments: z.array(z.strictObject({ key: hashSchema, observedAt: countSchema })),
  assignments: z.array(assignments), samples: z.array(sample), transitions: z.array(transition),
}).refine(report => report.version === 2 || (report.correlationIncomplete === undefined && report.assignments.every(legacyAssignment)
  && report.transitions.every(row => legacyActivitySliceRef.test(row.sliceRef))), "Activity requires feed version 2")
  .refine(report => report.assignments.every(row => row.kind === "suppression" || (row.firstObservedAt <= row.observedAt
  && (row.kind !== "current" || row.startedAt === undefined || row.startedAt <= row.observedAt)))
  && report.transitions.every(row => row.lastResetAt === undefined || row.lastResetAt <= row.at), "Invalid activity evidence time")
  .refine(report => report.sampleHealth === "ok" || report.sampleHealth === "failed" || (report.samples.length === 0 && report.environments.length === 0),
    "Sampling must run before a report can include samples");

export type ActivityReport = z.infer<typeof activityReportSchema>;
export type ActivityAssignment = z.infer<typeof assignments>;
export type ActivitySample = ActivityReport["samples"][number];
export type ActivityTransition = ActivityReport["transitions"][number];
