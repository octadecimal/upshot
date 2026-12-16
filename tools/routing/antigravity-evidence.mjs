const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const maxAgeMs = 3_600_000;
const windowNames = ['five_hour', 'weekly'];
const isToken = value => typeof value === 'string' && token.test(value);
const isObject = value => value !== null && typeof value === 'object';

/** Convert a member's Antigravity quota report and overage evidence into selector capacity and cost evidence. See references/providers/antigravity.md. */
export function antigravityRoutingEvidence(input, now) {
  const { version, account, observedAt, groups, creditOveragesOff } = input ?? {};
  if (version !== 1 || !isToken(account) || !Number.isSafeInteger(observedAt)
    || observedAt < 0 || observedAt > now) {
    throw new Error('Invalid Antigravity capacity evidence.');
  }
  const pools = [];
  const observations = [];
  for (const [group, report] of Object.entries(isObject(groups) ? groups : {})) {
    if (!isToken(group) || !isObject(report)) continue;
    const poolId = `antigravity:${account}:${group}`;
    const present = windowNames.filter(window => isObject(report[window]));
    pools.push({ id: poolId, name: `Antigravity · ${group}`, subscription: 'Antigravity', windows: present });
    for (const window of present) {
      const { remainingPercent: remaining, resetsAt: resets } = report[window];
      const resetAt = resets == null ? undefined : resets * 1000;
      if (typeof remaining !== 'number' || !Number.isFinite(remaining) || remaining < 0 || remaining > 100
        || (resets != null && (!Number.isSafeInteger(resets) || !Number.isSafeInteger(resetAt)
          || resetAt <= observedAt || resetAt > 8.64e15))) continue;
      observations.push({ poolId, window, source: 'user', observedAt, resetAt, remaining, unit: '%' });
    }
  }
  return { pools, observations, maxAgeMs, cost: creditOveragesOff === true ? { kind: 'included' } : null };
}
