import { z } from "zod";

import { scopeSchema } from "./quota.ts";
import { countSchema, hashSchema, providerSchema, timeSchema } from "./values.ts";

/** How every screen shows things. 3.x has the same three choices, without `plan` as a view. */
export const generalSchema = z.strictObject({
  timeZone: z.enum(["local", "utc"]),
  /** Whether a list of slices starts without the merged ones. */
  openOnly: z.boolean(),
  /** The view that a project opens in. */
  view: z.enum(["plan", "list", "board", "graph", "timeline"]),
});
export type General = z.infer<typeof generalSchema>;
/** What counts while nobody chose anything. */
export const DEFAULT_GENERAL: General = { timeZone: "local", openOnly: true, view: "timeline" };

/** Names one state of a setting. A change that was based on another state is refused, so that nobody's change is lost unseen. */
const revisionSchema = hashSchema.nullable();

/** `GET /api/settings/general`, and what a change of it answers. `problem` says why the stored choices cannot be used. */
export const generalAnswerSchema = z.object({ general: generalSchema, revision: revisionSchema, problem: z.string().nullable() });
export const generalChangeSchema = z.strictObject({ general: generalSchema, revision: revisionSchema });

/** The server's own check of the preferences explains what is wrong with a rule, so anything may be sent as one. */
const rules = { strategy: z.string().nullable(), pin: z.json(), allow: z.json(), prefer: z.json() };

/** The person's own routing preferences as their file has them. Null means that the file says nothing about it. */
export const routingValuesSchema = z.strictObject({
  ...rules,
  allowMetered: z.boolean().nullable(),
  maxCost: z.strictObject({ amount: z.union([z.number(), z.string()]), currency: z.string() }).nullable(),
  override: z.strictObject({ ...rules, expiresAt: z.string().nullable() }).nullable(),
});
export type RoutingValues = z.infer<typeof routingValuesSchema>;

/** `GET /api/settings/routing`, and what a change of it answers. `problem` says why routing does not use the file. */
export const routingAnswerSchema = z.object({ values: routingValuesSchema, exists: z.boolean(), revision: revisionSchema, problem: z.string().nullable() });
export type RoutingAnswer = z.infer<typeof routingAnswerSchema>;
export const routingCheckSchema = z.strictObject({ values: routingValuesSchema });
export const routingChangeSchema = z.strictObject({ values: routingValuesSchema, revision: revisionSchema });
export const routingClearSchema = z.strictObject({ revision: revisionSchema });

export const learningChangeSchema = z.strictObject({ enabled: z.boolean() });
export const learningForgetSchema = z.strictObject({ project: z.string().min(1).max(128) });
/** Deletes every outcome, so the request must say that the person confirmed it. */
export const learningResetSchema = z.strictObject({ confirm: z.literal(true) });
export const deletedSchema = z.object({ deleted: countSchema });

/** The limits that each provider counts, by the names that readings use for them. */
export const LIMITS = {
  codex: [{ window: "300 min", name: "5-hour limit" }, { window: "10080 min", name: "Weekly limit" }],
  claude: [{ window: "five_hour", name: "5-hour limit" }, { window: "seven_day", name: "Weekly limit" }],
  antigravity: [{ window: "five_hour", name: "5-hour limit" }, { window: "weekly", name: "Weekly limit" }],
} as const;

/** The allowance that a reading is about: one that is known by its ID, or a new one. */
export const allowanceSchema = z.discriminatedUnion("provider", [
  z.strictObject({ provider: z.literal("codex"), scope: scopeSchema, limit: scopeSchema }),
  z.strictObject({ provider: z.literal("claude"), scope: scopeSchema }),
  z.strictObject({ provider: z.literal("antigravity"), scope: scopeSchema, group: z.enum(["gemini", "claude_gpt"]) }),
]);
export type Allowance = z.infer<typeof allowanceSchema>;

/** `POST /api/settings/readings`: what the person read in their provider's own page. */
export const readingChangeSchema = z.strictObject({
  allowance: allowanceSchema,
  windows: z.array(z.strictObject({ window: z.string(), remaining: z.number().min(0).max(100), resetAt: timeSchema.nullable() })).min(1).max(2),
});
export type ReadingChange = z.infer<typeof readingChangeSchema>;

/** `GET /api/settings/readings`: the readings in files, which a person or a command saved. A reader's own are not among them. */
export const readingsSchema = z.object({
  readings: z.array(z.object({
    /** Names the file. */
    source: z.enum(["codex", "claude", "antigravity", "manual"]),
    scope: scopeSchema,
    observedAt: timeSchema,
    isStale: z.boolean(),
    pools: z.array(z.object({
      id: z.string(),
      provider: providerSchema,
      name: z.string().nullable(),
      windows: z.array(z.object({ window: z.string(), remaining: z.number(), resetAt: timeSchema.nullable() })),
    })),
  })),
  problem: z.string().nullable(),
});
export type Readings = z.infer<typeof readingsSchema>;
export const readingRemovalSchema = z.union([
  z.strictObject({ source: readingsSchema.shape.readings.element.shape.source, scope: scopeSchema }),
  z.strictObject({ all: z.literal(true) }),
]);
