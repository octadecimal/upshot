const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const isToken = value => typeof value === 'string' && token.test(value);
const capacityAge = 60 * 60_000;
const subscriptionName = 'Codex ChatGPT';
const bucketId = bucket => isToken(bucket?.limitId) ? bucket.limitId : undefined;
const minutes = window => Number.isSafeInteger(window?.windowDurationMins) && window.windowDurationMins > 0
  ? window.windowDurationMins : undefined;

function quotaWindows(bucket) {
  const primary = minutes(bucket.primary);
  const secondary = minutes(bucket.secondary);
  return ['primary', 'secondary'].flatMap(slot => {
    const reading = bucket[slot];
    if (!reading || typeof reading !== 'object') return [];
    const duration = minutes(reading);
    const name = slot === 'primary' ? 'Primary' : 'Secondary';
    const window = duration === undefined ? name
      : primary === secondary ? `${name} · ${duration} min` : `${duration} min`;
    return [{ window, reading }];
  });
}

/** Select the rate-limit bucket for each limit ID in an App Server result. */
export function codexBuckets(result) {
  const buckets = new Map();
  const legacyId = bucketId(result?.rateLimits);
  if (legacyId) buckets.set(legacyId, result.rateLimits);
  for (const [id, bucket] of Object.entries(result?.rateLimitsByLimitId ?? {})) {
    if (id === bucketId(bucket)) buckets.set(id, bucket);
  }
  if (!buckets.size) buckets.set('codex', {});
  return buckets;
}

/** Convert a refresh coordinator's display-safe App Server evidence. */
export function codexCapacity(input, now) {
  const { version, subscription, observedAt, result } = input ?? {};
  if (version !== 1 || !isToken(subscription) || !Number.isSafeInteger(observedAt)
    || observedAt < 0 || observedAt > now) {
    throw new Error('Invalid Codex capacity evidence.');
  }
  const buckets = codexBuckets(result);
  const pools = [];
  const observations = [];
  for (const [id, bucket] of buckets) {
    const poolId = `codex-chatgpt:${subscription}:${id}`;
    const windows = quotaWindows(bucket);
    pools.push({
      id: poolId, name: id === 'codex' ? subscriptionName : `${subscriptionName} · ${id}`,
      subscription: subscriptionName, windows: windows.map(entry => entry.window),
    });
    for (const { window, reading } of windows) {
      const { usedPercent, resetsAt } = reading;
      const resetAt = resetsAt == null ? undefined : resetsAt * 1000;
      if (!Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100
        || (resetsAt != null && (!Number.isSafeInteger(resetsAt) || !Number.isSafeInteger(resetAt)
          || resetAt <= observedAt || resetAt > 8.64e15))) continue;
      observations.push({ poolId, window, source: 'telemetry', observedAt, resetAt,
        remaining: 100 - usedPercent, unit: '%' });
    }
  }
  return { pools, observations, maxAgeMs: capacityAge };
}
