import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir as tempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { codexCapacity } from '../tools/dashboard/codex-capacity.mjs';
import { codexRoutingEvidence } from '../tools/routing/codex-evidence.mjs';
import { selectAssignment } from '../tools/routing/selector.mjs';

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 15, 12);
const reset = Math.floor(now / 1000) + 3600;
const poolId = 'codex-chatgpt:demo:codex';
const otherId = 'codex-chatgpt:demo:codex_other';

const windows = (primary = 40, secondary = 70, extra = {}) => ({
  primary: { usedPercent: primary, windowDurationMins: 300, resetsAt: reset },
  secondary: { usedPercent: secondary, windowDurationMins: 10080, resetsAt: reset, ...extra },
});
const bucket = (limitId = 'codex', fields = {}) => ({ limitId, ...windows(), ...fields });
const reading = (result, observedAt = now - 1000) =>
  ({ version: 1, subscription: 'demo', observedAt, result });
const costOf = (result, id = poolId, observedAt) =>
  codexRoutingEvidence(reading(result, observedAt), now).costs[id];

test('remaining allowance in every window is included and reuses the capacity output', () => {
  const input = reading({ rateLimits: bucket('codex') });
  const evidence = codexRoutingEvidence(input, now);
  assert.deepEqual(evidence.costs[poolId], { kind: 'included' });
  const capacity = codexCapacity(input, now);
  assert.deepEqual(evidence.pools, capacity.pools);
  assert.deepEqual(evidence.observations, capacity.observations);
  assert.equal(evidence.maxAgeMs, capacity.maxAgeMs);
});

test('an exhausted window is metered only when credits are spendable', () => {
  const exhausted = creditsSpendable => ({
    rateLimits: { ...bucket('codex', { creditsSpendable }), ...windows(40, 100) } });
  assert.deepEqual(costOf(exhausted(true)), { kind: 'metered', includedExhausted: true });
  const evidence = codexRoutingEvidence(reading(exhausted(false)), now);
  assert.deepEqual(evidence.costs[poolId], { kind: 'included' });
  const spent = evidence.observations.find(entry => entry.remaining === 0);
  assert.equal(spent.resetAt, reset * 1000);
});

test('missing, stale or ambiguous evidence is unknown', () => {
  const exhausted = fields => ({ rateLimits: { ...bucket('codex', fields), ...windows(40, 100) } });
  assert.equal(costOf({}), null);
  assert.equal(costOf(exhausted({})), null);
  assert.equal(costOf(exhausted({ creditsSpendable: 'yes' })), null);
  assert.equal(costOf(exhausted({ creditsSpendable: null })), null);
  const partial = bucket('codex');
  delete partial.secondary.usedPercent;
  assert.equal(costOf({ rateLimits: partial }), null);
  assert.equal(costOf({ rateLimits: bucket('codex') }, poolId, now - hour - 1), null);
  const passed = { rateLimits: { ...bucket('codex', { creditsSpendable: true }), ...windows(40, 100),
    secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: Math.floor(now / 1000) - 60 } } };
  assert.equal(costOf(passed, poolId, now - hour / 2), null);
});

test('no balance or credit data reaches the output', () => {
  const credits = { hasCredits: true, unlimited: false, balance: '987.65' };
  const input = reading({ rateLimits: { ...bucket('codex', { credits, creditsSpendable: false }),
    ...windows(40, 100) } });
  const evidence = codexRoutingEvidence(input, now);
  assert.deepEqual(evidence.costs[poolId], { kind: 'included' });
  const text = JSON.stringify(evidence);
  for (const word of ['987.65', 'balance', 'hasCredits', 'credits', 'creditsSpendable']) {
    assert.ok(!text.includes(word), word);
  }
  const raw = reading({ rateLimits: { ...bucket('codex', { credits }), ...windows(40, 100) } });
  assert.equal(codexRoutingEvidence(raw, now).costs[poolId], null);
});

test('each bucket carries its own cost and the multi-bucket entry overrides the legacy one', () => {
  const result = {
    rateLimits: bucket('codex', { creditsSpendable: false, ...windows(40, 100) }),
    rateLimitsByLimitId: {
      codex: bucket('codex', { creditsSpendable: true }),
      codex_other: { ...bucket('codex_other', { creditsSpendable: true }), ...windows(40, 100) },
    },
  };
  const { costs } = codexRoutingEvidence(reading(result), now);
  assert.deepEqual(Object.keys(costs).sort(), [poolId, otherId]);
  assert.deepEqual(costs[poolId], { kind: 'included' });
  assert.deepEqual(costs[otherId], { kind: 'metered', includedExhausted: true });
  const legacy = { rateLimits: bucket('codex', { creditsSpendable: true }),
    rateLimitsByLimitId: { codex: { ...bucket('codex', { creditsSpendable: false }), ...windows(40, 100) } } };
  assert.deepEqual(costOf(legacy), { kind: 'included' });
});

const task = {
  authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
  requiredCapabilities: ['edit'], bounded: true,
};

function candidate(routeId, overrides = {}) {
  return {
    routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host',
    providerInstance: 'instance', subscriptionId: routeId, modelId: routeId,
    discovery: { listed: true, enabled: true, dispatchSupported: true },
    capabilities: { edit: true }, cost: { kind: 'included' },
    profile: { quality: 1, default: false }, poolIds: [routeId],
    estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: 'percent' }],
    ...overrides,
  };
}

function route(t, result, onlyCodex = false) {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-codex-evidence-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  const evidence = codexRoutingEvidence(reading(result), now);
  const codex = candidate('codex', {
    cost: evidence.costs[poolId], profile: { quality: 2, default: false }, poolIds: [poolId],
    estimates: evidence.pools[0].windows.map(window =>
      ({ poolId, window, min: 1, max: 2, unit: '%' })),
  });
  const other = candidate('other');
  const otherBalance = { poolId: 'other', window: 'weekly', source: 'telemetry', remaining: 50,
    observedAt: now - 1000, resetAt: now + 5 * hour, unit: 'percent' };
  return selectAssignment({ task, learningHome, candidates: onlyCodex ? [codex] : [codex, other],
    capacity: { now, maxAgeMs: evidence.maxAgeMs, pools: [...evidence.pools, { id: 'other', windows: ['weekly'] }],
      observations: [...evidence.observations, otherBalance] } });
}

const alternative = (result, routeId) => result.alternatives.find(entry => entry.routeId === routeId);
const exhausted = creditsSpendable => ({
  rateLimits: { ...bucket('codex', { creditsSpendable }), ...windows(40, 100) } });

test('selector holds exhausted-window credit spend for approval', t => {
  const result = route(t, exhausted(true));
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'other');
  assert.equal(alternative(result, 'codex').decision.code, 'credits-need-approval');
});

test('selector reports a capacity shortfall with the exhausted window reset time', t => {
  const secondaryReset = reset + 7200;
  const spent = { rateLimits: { ...bucket('codex', { creditsSpendable: false }), ...windows(40, 100),
    secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: secondaryReset } } };
  const result = route(t, spent);
  assert.equal(result.routeId, 'other');
  const codex = alternative(result, 'codex');
  assert.equal(codex.decision.code, 'capacity-shortfall');
  const short = codex.demand.filter(entry => entry.fit === 'shortfall');
  assert.equal(short.length, 1);
  assert.equal(short[0].window, '10080 min');
  assert.equal(short[0].available, 0);
  assert.equal(short[0].resetAt, secondaryReset * 1000);
  const healthy = codex.demand.find(entry => entry.window === '300 min');
  assert.equal(healthy.fit, 'fits');
  assert.equal(healthy.resetAt, reset * 1000);
  const held = route(t, spent, true);
  assert.equal(held.status, 'held');
  assert.equal(held.decisive.code, 'capacity-shortfall');
});

test('selector assigns the included route when every window has allowance', t => {
  assert.equal(route(t, { rateLimits: bucket('codex') }).routeId, 'codex');
});
