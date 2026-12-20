import { z } from "zod";

import { generalSchema } from "./settings.ts";
import { hashSchema, lineSchema, timeSchema } from "./values.ts";

/** The section `server`: which run of which build answers. */
export const serverSectionSchema = z.object({
  runId: z.uuid(),
  version: z.string().min(1),
  build: z.string().regex(/^[0-9a-f]{12}$/),
  ready: z.boolean(),
  startedAt: timeSchema,
  settings: z.object({
    general: generalSchema,
    /** Rises when a setting, a preference file or a learning result changed, in whatever program. A page then asks for them again. */
    changes: z.int().nonnegative(),
  }).optional(),
});
export type ServerSection = z.infer<typeof serverSectionSchema>;

export const pairingSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("active"), code: z.string().length(6), expires: timeSchema }),
  z.object({ kind: z.literal("paired"), name: lineSchema(60) }),
  z.object({ kind: z.enum(["idle", "expired", "cancelled"]) }),
]);
export const pairRequest = z.strictObject({ name: lineSchema(60), code: z.string().max(64) });
export const phoneStatus = z.object({
  enabled: z.boolean(), online: z.boolean(), address: z.string().nullable(), problem: z.string().nullable(),
  change: z.string().nullable(),
});

/** The section `devices`, which only the PC sees. */
export const devicesSectionSchema = z.object({
  phone: phoneStatus.optional(),
  pairing: pairingSchema.optional(),
  devices: z.array(z.object({
    id: hashSchema,
    name: lineSchema(60),
    kind: z.enum(["phone", "tablet", "computer"]),
    pairedAt: timeSchema,
    seenAt: timeSchema.nullable(),
  })),
});
export type DevicesSection = z.infer<typeof devicesSectionSchema>;
