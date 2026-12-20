import { z } from 'zod';

import type { Observation } from './capacity.ts';

const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const isToken = (value: unknown): value is string => typeof value === 'string' && token.test(value);
const capacityAge = 60 * 60_000;
const subscriptionName = 'Codex ChatGPT';
const recordSchema = z.custom<Record<string, unknown>>(value => value !== null && typeof value === 'object');
function bucketId(bucket: Record<string, unknown> | undefined) {
  const id = bucket?.['limitId'];
  return isToken(id) ? id : undefined;
}
function minutes(window: unknown) {
  const duration = recordSchema.safeParse(window).data?.['windowDurationMins'];
  return typeof duration === 'number' && Number.isSafeInteger(duration) && duration > 0 ? duration : undefined;
}

function quotaWindows(bucket: Record<string, unknown>) {
  const primary = minutes(bucket['primary']);
  const secondary = minutes(bucket['secondary']);
  return ['primary', 'secondary'].flatMap(slot => {
    const reading = recordSchema.safeParse(bucket[slot]).data;
    if (!reading) return [];
    const duration = minutes(reading);
    const name = slot === 'primary' ? 'Primary' : 'Secondary';
    const window = duration === undefined ? name
      : primary === secondary ? `${name} · ${String(duration)} min` : `${String(duration)} min`;
    return [{ window, reading }];
  });
}

/** Select the rate-limit bucket for each limit ID in an App Server result. */
export function codexBuckets(result: unknown) {
  const buckets = new Map<string, Record<string, unknown>>();
  const { rateLimits, rateLimitsByLimitId } = recordSchema.safeParse(result).data ?? {};
  const legacy = recordSchema.safeParse(rateLimits).data;
  const legacyId = bucketId(legacy);
  if (legacyId && legacy) buckets.set(legacyId, legacy);
  for (const [id, value] of Object.entries(recordSchema.safeParse(rateLimitsByLimitId).data ?? {})) {
    const bucket = recordSchema.safeParse(value).data;
    if (bucket && id === bucketId(bucket)) buckets.set(id, bucket);
  }
  if (!buckets.size) buckets.set('codex', {});
  return buckets;
}

/** Convert a refresh coordinator's display-safe App Server evidence. */
export function codexCapacity(input: unknown, now: number) {
  const { version, subscription, observedAt, result } = recordSchema.safeParse(input).data ?? {};
  if (version !== 1 || !isToken(subscription) || typeof observedAt !== 'number' || !Number.isSafeInteger(observedAt)
    || observedAt < 0 || observedAt > now) {
    throw new Error('Invalid Codex capacity evidence.');
  }
  const buckets = codexBuckets(result);
  const pools = [];
  const observations: Observation[] = [];
  for (const [id, bucket] of buckets) {
    const poolId = `codex-chatgpt:${subscription}:${id}`;
    const windows = quotaWindows(bucket);
    pools.push({
      id: poolId, name: id === 'codex' ? subscriptionName : `${subscriptionName} · ${id}`,
      subscription: subscriptionName, windows: windows.map(entry => entry.window),
    });
    for (const { window, reading } of windows) {
      const { usedPercent, resetsAt } = reading;
      const resetAt = typeof resetsAt === 'number' ? resetsAt * 1000 : undefined;
      if (typeof usedPercent !== 'number' || !Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100
        || (resetsAt != null && (resetAt === undefined || !Number.isSafeInteger(resetsAt) || !Number.isSafeInteger(resetAt)
          || resetAt <= observedAt || resetAt > 8.64e15))) continue;
      observations.push({ poolId, window, source: 'telemetry', observedAt, resetAt,
        remaining: 100 - usedPercent, unit: '%' });
    }
  }
  return { pools, observations, maxAgeMs: capacityAge };
}
