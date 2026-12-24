import { z } from "zod";

const name = z.string().trim().min(1);
const names = z.array(name);
const number = z.number();
const amount = number.nonnegative();
const flag = z.boolean().optional();
const limit = { poolId: name, window: name.nullable() };
const range = z.strictObject({ ...limit, min: amount, max: amount, unit: name });
const poolIds = names.optional();
const estimates = z.array(range).optional();
const candidate = z.strictObject({
  routeId: name, modelId: name.optional(), modelRevision: name.nullish(), modelProvider: name.nullish(),
  host: name.optional(), harness: name.optional(), providerInstance: name.optional(), subscriptionId: name.optional(),
  discovery: z.strictObject({ enabled: flag, attempt: name.optional(), listed: flag, dispatchSupported: flag }).optional(),
  capabilities: z.record(name, z.boolean()).optional(),
  profile: z.strictObject({ quality: amount, default: flag }).nullish(),
  cost: z.strictObject({ kind: name, includedExhausted: flag, upper: amount.optional(), currency: name.optional() }).nullish(),
  poolIds, estimates, handoffMs: amount.optional(),
});
const capacity = z.strictObject({
  now: number, maxAgeMs: number.positive(),
  pools: z.array(z.strictObject({ id: name, windows: names.nullish(), sharedPoolId: name.nullish(), parentPoolId: name.nullish() })),
  observations: z.array(z.strictObject({ ...limit, observedAt: number, source: name, resetAt: number.nullish(),
    expiresAt: number.nullish(), remaining: amount.optional(), unit: name.optional() })).default([]),
  reservations: z.array(z.strictObject({ ...limit, id: name, expiresAt: number, amount: amount.nullable().default(null),
    unit: name.nullable().default(null) })).default([]),
  usage: z.array(z.strictObject({ ...limit, startedAt: number, endedAt: number, amount, unit: name, source: name.optional() })).default([]),
  concurrentJobs: z.array(z.strictObject({ poolIds: names, estimates })).default([]),
});
const routeField = z.enum(["routeId", "modelId", "modelRevision", "modelProvider", "host", "harness", "providerInstance", "subscriptionId"]);
const filter = z.partialRecord(routeField, name).refine(value => Object.keys(value).length > 0);
const session = z.strictObject({
  pin: filter.optional(), allow: z.array(filter).min(1).optional(), prefer: z.array(filter).optional(),
  strategy: z.enum(["balanced", "quality", "conserve", "utilize", "manual"]).optional(),
  limits: z.strictObject({ allowMetered: flag, requireCapacity: flag,
    maxCost: z.strictObject({ amount, currency: z.string().regex(/^[A-Z]{3}$/) }).optional(),
  }).optional(),
});

export const routeInput = z.strictObject({
  candidates: z.array(candidate).default([]), capacity: capacity.optional(), session: session.optional(),
  task: z.strictObject({ bounded: z.boolean().default(false), requiredCapabilities: names.default([]),
    independentOf: names.default([]), taskClass: name.optional(), difficulty: name.optional(),
  }).default({ bounded: false, requiredCapabilities: [], independentOf: [] }),
});
