import { join } from "node:path";

import { z } from "zod";

import { type ReaderProvider, readerProviderSchema } from "../../shared/quota.ts";
import { describePoolIdentity, readPersistedCapacity } from "../library/index.ts";

const poolSchema = z.object({ id: z.string(), name: z.string().optional(), subscription: z.string().optional(), windows: z.array(z.string()) });
const observationSchema = z.object({
  poolId: z.string(), window: z.string(), source: z.string(), observedAt: z.number(), resetAt: z.number().optional(), remaining: z.number(), unit: z.string(),
});
const capacitySchema = z.object({ maxAgeMs: z.number(), pools: z.array(poolSchema), observations: z.array(observationSchema) });

/** Readings in the form that 3.x stores and the routing selector takes. */
export type Capacity = z.infer<typeof capacitySchema>;
export type Observation = Capacity["observations"][number];
/** How long 3.x trusts a reading. */
export const MAX_AGE = 60 * 60_000;

const identitySchema = z.object({ provider: readerProviderSchema, scope: z.string() });

/** The readings in the 3.x files, which a person or an agent saved, and the scopes that they use. */
export function readStored(home: string, now: number): { capacity: Capacity; scopes: Record<ReaderProvider, string[]> } {
  const capacity = readCapacity(home, now);
  const identities = capacity.pools.flatMap(({ id }) => identitySchema.safeParse(describePoolIdentity(id)).data ?? []);
  const scopesOf = (provider: ReaderProvider) => [...new Set(identities.filter((one) => one.provider === provider).map(({ scope }) => scope))].sort();
  return { capacity, scopes: { codex: scopesOf("codex"), claude: scopesOf("claude"), antigravity: scopesOf("antigravity") } };
}

function readCapacity(home: string, now: number): Capacity {
  const none = { maxAgeMs: MAX_AGE, pools: [], observations: [] };
  try {
    return capacitySchema.nullable().parse(readPersistedCapacity(join(home, ".upshot-dashboard"), now)) ?? none;
  } catch {
    // Damaged or unsafe files give no reading, as they do in the 3.x dashboard.
    return none;
  }
}
