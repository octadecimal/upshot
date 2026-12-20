import { codexBuckets, codexCapacity } from '../dashboard/codex-capacity.mjs';

/** Decide the cost of one pool from its usable windows and whether credits can be spent. */
export function allowanceCost({ pool, observations, spendable, now, maxAgeMs }) {
  const usable = pool.windows.map(window => observations.find(entry => entry.poolId === pool.id
    && entry.window === window && now - entry.observedAt < maxAgeMs
    && (entry.resetAt === undefined || entry.resetAt > now)));
  if (usable.some(entry => entry && entry.remaining <= 0)) {
    if (spendable === true) return { kind: 'metered', includedExhausted: true };
    return spendable === false ? { kind: 'included' } : null;
  }
  return usable.length && usable.every(entry => entry && entry.remaining > 0)
    ? { kind: 'included' } : null;
}

/** Convert a sanitized Codex App Server reading into selector capacity and cost evidence. See references/providers/codex.md. */
export function codexRoutingEvidence(input, now) {
  const capacity = codexCapacity(input, now);
  const { pools, observations, maxAgeMs } = capacity;
  const buckets = codexBuckets(input.result);
  const costs = {};
  for (const pool of pools) {
    const limitId = pool.id.slice(`codex-chatgpt:${input.subscription}:`.length);
    const spendable = buckets.get(limitId)?.creditsSpendable;
    costs[pool.id] = allowanceCost({ pool, observations, spendable, now, maxAgeMs });
  }
  return { pools, observations, maxAgeMs, costs };
}
