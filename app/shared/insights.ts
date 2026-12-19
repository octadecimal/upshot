import { z } from "zod";

import { countSchema, providerSchema, timeSchema } from "./values.ts";

const shareSchema = z.number().min(0).max(1);

/** One model's finished tasks in one kind of work. */
export const candidateSchema = z.object({
  /** The provider and the model, as the task reported them. */
  model: z.string(),
  samples: countSchema,
  accepted: countSchema,
  cancelled: countSchema,
  /** Tasks that a broken tool or connection ended, which say nothing about the model. */
  broken: countSchema,
  /** Between which shares the true one lies, with 95% confidence. Null without a finished task. */
  interval: z.object({ lower: shareSchema, upper: shareSchema }).nullable(),
});
export type Candidate = z.infer<typeof candidateSchema>;

export const learningGroupSchema = z.object({
  role: z.string(),
  taskClass: z.string(),
  difficulty: z.string(),
  /** The program that the tasks ran in, or null when they do not say. */
  host: z.string().nullable(),
  reason: z.enum(["disabled", "fewer-than-two-candidates", "insufficient-samples", "overlapping-intervals", "higher-first-pass-acceptance"]),
  preferred: z.string().nullable(),
  candidates: z.array(candidateSchema),
});
export type LearningGroup = z.infer<typeof learningGroupSchema>;

export const learningSchema = z.object({
  enabled: z.boolean(),
  /** Whether the person ever turned it on or off. */
  chosen: z.boolean(),
  total: countSchema,
  /** How many finished tasks a model needs before it is compared. */
  minSamples: countSchema,
  /** The projects that outcomes were recorded for, by the name that the recording agent gave them. */
  projects: z.array(z.object({ id: z.string(), count: countSchema })),
  groups: z.array(learningGroupSchema),
  /** Why the store could not be read. */
  problem: z.string().nullable(),
});
export type Learning = z.infer<typeof learningSchema>;

/** Which routes a rule is about, such as `{ host: "codex" }`. */
export const filterSchema = z.record(z.string(), z.string());
export type Filter = z.infer<typeof filterSchema>;
export const costSchema = z.object({ amount: z.number(), currency: z.string() });
const rules = { strategy: z.string().nullable(), pin: filterSchema.nullable(), allow: z.array(filterSchema), prefer: z.array(filterSchema) };
const limitsSchema = z.object({ allowMetered: z.boolean().nullable(), maxCost: costSchema.nullable() });

/** The routing preferences of one file: the person's own, or a project's. */
export const layerSchema = z.object({
  ...rules,
  limits: limitsSchema,
  /** Rules that go before the others until a moment, which may have passed. */
  override: z.object({ ...rules, expiresAt: timeSchema }).nullable(),
});
export type Layer = z.infer<typeof layerSchema>;
/** `layer` is null without a file, and when `problem` says why the file counts for nothing. */
const fileSchema = z.object({ layer: layerSchema.nullable(), problem: z.string().nullable() });

export const policySchema = z.object({
  personal: fileSchema,
  projects: z.array(z.object({
    id: z.string(),
    name: z.string(),
    ...fileSchema.shape,
    /** What the project's and the person's limits are together. */
    limits: limitsSchema,
    /** Both files name a highest cost, in two currencies. Nothing that costs money is then allowed. */
    hasTwoCurrencies: z.boolean(),
  })),
});
export type Policy = z.infer<typeof policySchema>;

/** A model that Upshot suggests for a role in a host. */
export const profileSchema = z.object({
  host: z.string(),
  provider: providerSchema,
  family: z.string(),
  role: z.string(),
  quality: z.number(),
  isDefault: z.boolean(),
});
export type Profile = z.infer<typeof profileSchema>;

/** `GET /api/insights`, which only the PC may ask. */
export const insightsSchema = z.object({ learning: learningSchema, policy: policySchema, profiles: z.array(profileSchema) });
export type Insights = z.infer<typeof insightsSchema>;
