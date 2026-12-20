import { allowanceCost } from './codex-evidence.mjs';

const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const maxAgeMs = 3_600_000;
const windows = ['five_hour', 'seven_day'];

/** Convert a Claude Code status line or member reading into selector capacity and cost evidence. See references/providers/claude-code.md. */
export function claudeRoutingEvidence(input, now) {
  const { version, subscription, source, observedAt, rateLimits, usageCreditsSpendable } = input ?? {};
  if (version !== 1 || typeof subscription !== 'string' || !token.test(subscription)
    || (source !== 'telemetry' && source !== 'user') || !Number.isSafeInteger(observedAt)
    || observedAt < 0 || observedAt > now) {
    throw new Error('Invalid Claude capacity evidence.');
  }
  const poolId = `claude-subscription:${subscription}`;
  const pool = { id: poolId, name: 'Claude subscription', subscription: 'Claude', windows: [...windows] };
  const observations = [];
  for (const window of windows) {
    const reading = rateLimits?.[window];
    if (!reading || typeof reading !== 'object') continue;
    const { used_percentage: used, resets_at: resets } = reading;
    const resetAt = resets == null ? undefined : resets * 1000;
    if (typeof used !== 'number' || !Number.isFinite(used) || used < 0 || used > 100
      || (resets != null && (!Number.isSafeInteger(resets) || !Number.isSafeInteger(resetAt)
        || resetAt <= observedAt || resetAt > 8.64e15))) continue;
    observations.push({ poolId, window, source, observedAt, resetAt, remaining: 100 - used, unit: '%' });
  }
  const spendable = typeof usageCreditsSpendable === 'boolean' ? usageCreditsSpendable : undefined;
  return { pools: [pool], observations, maxAgeMs,
    costs: { [poolId]: allowanceCost({ pool, observations, spendable, now, maxAgeMs }) } };
}
