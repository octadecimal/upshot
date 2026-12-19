import { z } from "zod";

import type { ReaderProvider } from "../../shared/quota.ts";
import { allowanceCost, antigravityGroupFor, antigravityRoutingEvidence, describePoolIdentity } from "../library/index.ts";
import { creditsOf, type ReaderRecord } from "./store.ts";
import { type Capacity, MAX_AGE, type Observation } from "./stored.ts";

const costSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("included") }),
  z.object({ kind: z.literal("metered"), includedExhausted: z.literal(true) }),
]).nullable();
/** What a route on a pool costs, as the selector takes it. Null means that nothing proves it. */
export type Cost = z.infer<typeof costSchema>;

/** Pools and observations as the routing selector takes them, with the cost of each pool. */
export interface Evidence extends Capacity {
  now: number;
  costs: Record<string, Cost>;
}
export interface Route {
  provider: ReaderProvider;
  model: string;
}
export interface RouteEvidence extends Route {
  poolIds: string[];
  cost: Cost;
}

/**
 * Whether what 3.x stored about a window counts beside a collected reading of its pool: only when it is newer, or
 * when the collected one is from before the clock was set back and so has no age.
 */
export function storedCounts(storedAt: number | null, collectedAt: number, now: number): boolean {
  return storedAt !== null && (storedAt > collectedAt || collectedAt > now);
}

/** Joins the stored and the collected readings, so that each window of a pool has the newer one. */
export function evidenceOf(records: readonly ReaderRecord[], stored: Capacity, now: number): Evidence {
  const pools = new Map(stored.pools.map((pool) => [pool.id, pool]));
  let observations: Observation[] = stored.observations;
  for (const { observedAt, pools: collected } of records.flatMap(({ reading }) => reading ?? [])) {
    for (const { id, name, subscription, windows } of collected) {
      const newer = observations.filter((one) => one.poolId === id && storedCounts(one.observedAt, observedAt, now));
      const read = observedAt > now ? [] : windows.filter(({ window }) => !newer.some((one) => one.window === window)).map(({ window, remaining, resetAt }) => ({
        poolId: id, window, source: "telemetry", observedAt, remaining, unit: "%", ...(resetAt === null ? {} : { resetAt }),
      }));
      observations = [...observations.filter(({ poolId }) => poolId !== id), ...newer, ...read];
      pools.set(id, { id, name, subscription, windows: [...new Set([...windows, ...newer].map(({ window }) => window))] });
    }
  }
  const all = [...pools.values()].sort((a, b) => a.id < b.id ? -1 : 1);
  return {
    now, maxAgeMs: MAX_AGE, pools: all, observations,
    costs: Object.fromEntries(all.map((pool) => [pool.id, costOf(pool, { records, observations, now })])),
  };
}

const ownerSchema = z.object({ provider: z.string(), scope: z.string().optional() });

/** Each provider's 3.x rule decides from its own proof whether credits can be spent. */
function costOf(pool: Capacity["pools"][number], { records, observations, now }: { records: readonly ReaderRecord[]; observations: Observation[]; now: number }): Cost {
  const { provider, scope } = isClaudeFamily(pool.id) ? { provider: "claude", scope: pool.id.split(":")[1] } : ownerSchema.parse(describePoolIdentity(pool.id));
  const record = records.find((one) => one.provider === provider && one.scope === scope);
  if (provider === "antigravity") {
    const isOff = record !== undefined && creditsOf(record, now) === false;
    return z.object({ cost: costSchema }).parse(antigravityRoutingEvidence({ version: 1, account: scope, observedAt: now, groups: {}, creditOveragesOff: isOff }, now)).cost;
  }
  if (provider === "other") return null;
  const reading = record?.state === "on" ? record.reading : null;
  const isFresh = reading !== null && reading.observedAt <= now && now - reading.observedAt < MAX_AGE;
  const reported = isFresh ? reading.pools.find(({ id }) => id === pool.id)?.canSpendCredits : null;
  const spendable = provider === "claude" && record !== undefined ? creditsOf(record, now) : reported;
  return costSchema.parse(allowanceCost({ pool, observations, spendable: spendable ?? undefined, now, maxAgeMs: MAX_AGE }));
}

function isClaudeFamily(id: string): boolean {
  return /^claude-subscription:[^:]+:[^:]+$/.test(id);
}

/** The pools that a route uses, and what it costs. A model with a limit of its own uses that one and the main one. */
export function routeOf({ provider, model }: Route, { pools, costs }: Evidence, scope: string | null): RouteEvidence {
  const poolIds = scope === null ? [] : poolsFor({ provider, model }, scope, pools.map(({ id }) => id));
  const all = poolIds.map((id) => costs[id] ?? null);
  const cost = all.length === 0 || all.includes(null) ? null : all.find((one) => one?.kind === "metered") ?? { kind: "included" as const };
  return { provider, model, poolIds, cost };
}

function poolsFor({ provider, model }: Route, scope: string, known: readonly string[]): string[] {
  switch (provider) {
    case "codex": return [`codex-chatgpt:${scope}:codex`];
    case "claude": {
      const main = `claude-subscription:${scope}`;
      const words = model.toLowerCase().split(/[^a-z0-9]+/);
      return [main, ...known.filter((id) => id.startsWith(`${main}:`) && words.includes(id.slice(main.length + 1)))];
    }
    case "antigravity": {
      const group = z.string().nullable().parse(antigravityGroupFor(model));
      return group === null ? [] : [`antigravity:${scope}:${group}`];
    }
  }
}
