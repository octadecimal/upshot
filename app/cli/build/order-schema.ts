import { z } from "zod";

import { pathPatternSchema } from "../../shared/path-patterns.ts";

const ref = z.string().regex(/^[a-z0-9][a-z0-9-]*\/(?:[0-9]+|[A-Z])[a-z]?$/);
export const buildRecordSchema = z.strictObject({
  inProgress: z.array(ref).default([]),
  touches: z.record(ref, z.array(pathPatternSchema)).default({}),
});
export type BuildRecord = z.infer<typeof buildRecordSchema>;

const paths = z.array(z.tuple([pathPatternSchema, pathPatternSchema]));
export const buildOrderSchema = z.strictObject({
  version: z.literal(1),
  slices: z.array(z.strictObject({
    ref,
    id: z.string(),
    heading: z.string(),
    anchor: z.string(),
    path: z.string(),
    state: z.enum(["proposed", "authorized", "in progress", "merged", "not kept", "superseded"]),
    merge: z.enum(["on green", "after testing"]),
    disposition: z.enum(["scheduled", "running", "excluded"]),
    reasons: z.array(z.string()),
    dependsOn: z.array(z.strictObject({ text: z.string(), target: ref.nullable(), resolved: z.boolean() })),
    touches: z.array(pathPatternSchema).nullable(),
  })),
  dependencyWaves: z.array(z.array(ref)),
  waves: z.array(z.array(ref)),
  overlaps: z.array(z.discriminatedUnion("status", [
    z.strictObject({ first: ref, second: ref, status: z.literal("unknown") }),
    z.strictObject({ first: ref, second: ref, status: z.literal("none") }),
    z.strictObject({ first: ref, second: ref, status: z.literal("shared"), paths }),
  ])),
  mergeOrder: z.array(z.strictObject({ before: ref, after: ref, reason: z.enum(["dependency", "shared paths"]) })),
});

export type BuildOrder = z.infer<typeof buildOrderSchema>;
