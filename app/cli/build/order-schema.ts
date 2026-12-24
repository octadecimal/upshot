import { z } from "zod";

import { pathPatternSchema } from "../../shared/path-patterns.ts";
import { planNameSchema, sliceRefSchema } from "../../shared/values.ts";

const ref = sliceRefSchema.refine((value) =>
  planNameSchema.safeParse(`${value.slice(0, value.indexOf("/"))}.md`).success, "Expected a plan name in the slice reference.");
export const buildRecordSchema = z.strictObject({
  inProgress: z.array(ref).default([]),
  touches: z.record(ref, z.array(pathPatternSchema)).default({}),
});
export type BuildRecord = z.infer<typeof buildRecordSchema>;

const paths = z.array(z.tuple([pathPatternSchema, pathPatternSchema])).min(1);
export const buildOrderSchema = z.strictObject({
  version: z.literal(1),
  // Merges confirmed on the host that the plan does not record yet, so that a prompt rechecks the same ones.
  confirmed: z.record(ref, z.string()).optional(),
  slices: z.array(z.strictObject({
    ref,
    id: z.string(),
    heading: z.string(),
    anchor: z.string(),
    path: z.string(),
    state: z.enum(["proposed", "authorized", "in progress", "merged", "not kept", "superseded", "merged, unconfirmed", "reverted"]),
    merge: z.enum(["on green", "after testing"]),
    disposition: z.enum(["scheduled", "running", "excluded"]),
    reasons: z.array(z.string()),
    dependsOn: z.array(z.strictObject({ text: z.string(), target: ref.nullable(), resolved: z.boolean() })),
    touches: z.array(pathPatternSchema).nullable(),
    // What the plan said, so a saved order goes stale when the plan's Touches change.
    planTouches: z.array(pathPatternSchema).nullable().default(null),
  })),
  dependencyWaves: z.array(z.array(ref)),
  waves: z.array(z.array(ref)),
  overlaps: z.array(z.discriminatedUnion("status", [
    z.strictObject({ first: ref, second: ref, status: z.literal("unknown") }),
    z.strictObject({ first: ref, second: ref, status: z.literal("none") }),
    z.strictObject({ first: ref, second: ref, status: z.literal("shared"), paths }),
  ])),
  mergeOrder: z.array(z.strictObject({ before: ref, after: ref, reason: z.enum(["dependency", "shared paths"]) })),
}).refine((order) => {
  const refs = new Set(order.slices.map((slice) => slice.ref));
  return refs.size === order.slices.length &&
    order.overlaps.every(({ first, second }) => refs.has(first) && refs.has(second)) &&
    order.mergeOrder.every(({ before, after }) => refs.has(before) && refs.has(after)) &&
    [...order.dependencyWaves, ...order.waves].every((wave) => wave.every((slice) => refs.has(slice)));
}, "Order rows must have unique slice references, and every wave, overlap and merge edge must refer to its rows.");

export type BuildOrder = z.infer<typeof buildOrderSchema>;
