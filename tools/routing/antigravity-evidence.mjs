const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const maxAgeMs = 3_600_000;
const windowNames = ['five_hour', 'weekly'];
const geminiModel = /^gemini(?:$|[-_.])/;
const claudeGptModel = /^(?:claude|gpt)(?:$|[-_.])/;
const antigravityHarness = /^antigravity(?:$|[-_])/;
const questionReasons = new Set(['capacity-unverified', 'cost-unverified']);
const isToken = value => typeof value === 'string' && token.test(value);
const isObject = value => value !== null && typeof value === 'object';

/** Ordered quota group aliases tracked by Antigravity. See references/providers/antigravity.md. */
export const ANTIGRAVITY_GROUPS = Object.freeze(['gemini', 'claude_gpt']);

/** Return the Antigravity quota group alias (`gemini` or `claude_gpt`) for a model ID, or null. See references/providers/antigravity.md. */
export function antigravityGroupFor(modelId) {
  if (typeof modelId !== 'string') return null;
  const id = modelId.toLowerCase();
  if (geminiModel.test(id)) return 'gemini';
  if (claudeGptModel.test(id)) return 'claude_gpt';
  return null;
}

function isAntigravityRoute(candidate) {
  if (!isObject(candidate)) return false;
  if (candidate.host != null) return candidate.host === 'antigravity';
  if (candidate.harness != null) {
    return typeof candidate.harness === 'string' && antigravityHarness.test(candidate.harness.toLowerCase());
  }
  return true;
}

/** Return the Antigravity quota group aliases whose routes are held for unverified capacity or cost. See references/providers/antigravity.md. */
export function antigravityQuestionGroups(selection, candidates) {
  if (selection?.status !== 'held' || !Array.isArray(selection.alternatives) || !Array.isArray(candidates)) {
    return [];
  }
  const byRoute = new Map(candidates.filter(isObject).map(candidate => [candidate.routeId, candidate]));
  const needed = new Set();
  for (const entry of selection.alternatives) {
    if (!questionReasons.has(entry?.decision?.code)) continue;
    const candidate = byRoute.get(entry.routeId);
    if (!isAntigravityRoute(candidate)) continue;
    const group = antigravityGroupFor(candidate.modelId);
    if (group) needed.add(group);
  }
  return ANTIGRAVITY_GROUPS.filter(group => needed.has(group));
}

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
