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

/** The section `devices`, which only the PC sees. */
export const devicesSectionSchema = z.object({
  devices: z.array(z.object({
    id: hashSchema,
    name: lineSchema(60),
    kind: z.enum(["phone", "tablet", "computer"]),
    pairedAt: timeSchema,
    seenAt: timeSchema.nullable(),
  })),
});
export type DevicesSection = z.infer<typeof devicesSectionSchema>;
