import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir as tempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { interpretCapacity } from '../tools/routing/capacity.mjs';
import { allowanceCost, codexRoutingEvidence } from '../tools/routing/codex-evidence.mjs';
import { antigravityRoutingEvidence } from '../tools/routing/antigravity-evidence.mjs';
import { claudeRoutingEvidence } from '../tools/routing/claude-evidence.mjs';
import { selectAssignment } from '../tools/routing/selector.mjs';

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 15, 12);
const reset = Math.floor(now / 1000) + 3600;
const claudeId = 'claude-subscription:demo';

const claudeReading = (fields = {}) => ({
  version: 1, subscription: 'demo', source: 'telemetry', observedAt: now - 1000,
  rateLimits: { five_hour: { used_percentage: 40, resets_at: reset },
    seven_day: { used_percentage: 70.5, resets_at: reset + 7200 } },
  ...fields,
});
const claudeLimits = (five, seven) => ({
  five_hour: { used_percentage: five, resets_at: reset },
  seven_day: { used_percentage: seven, resets_at: reset + 7200 },
});
const claudeCost = fields => claudeRoutingEvidence(claudeReading(fields), now).costs[claudeId];
const poolStatus = (evidence, poolId) => interpretCapacity({
  poolIds: [poolId], now, maxAgeMs: evidence.maxAgeMs, pools: evidence.pools,
  observations: evidence.observations }).status;

test('Claude reading with both windows is included and keeps percent and reset in ms', () => {
  const evidence = claudeRoutingEvidence(claudeReading(), now);
  assert.deepEqual(evidence.pools, [{ id: claudeId, name: 'Claude subscription',
    subscription: 'Claude', windows: ['five_hour', 'seven_day'] }]);
  assert.equal(evidence.maxAgeMs, hour);
  assert.deepEqual(evidence.costs, { [claudeId]: { kind: 'included' } });
  assert.deepEqual(evidence.observations, [
    { poolId: claudeId, window: 'five_hour', source: 'telemetry', observedAt: now - 1000,
      resetAt: reset * 1000, remaining: 60, unit: '%' },
    { poolId: claudeId, window: 'seven_day', source: 'telemetry', observedAt: now - 1000,
      resetAt: (reset + 7200) * 1000, remaining: 29.5, unit: '%' },
  ]);
  assert.equal(poolStatus(evidence, claudeId), 'available');
});

test('a member reading keeps the user source', () => {
  const evidence = claudeRoutingEvidence(claudeReading({ source: 'user' }), now);
  assert.ok(evidence.observations.every(entry => entry.source === 'user'));
  assert.equal(evidence.observations.length, 2);
});

test('a missing window is an unknown limit', () => {
  const evidence = claudeRoutingEvidence(claudeReading({
    rateLimits: { five_hour: { used_percentage: 10, resets_at: reset } } }), now);
  assert.equal(evidence.costs[claudeId], null);
  assert.deepEqual(evidence.pools[0].windows, ['five_hour', 'seven_day']);
  assert.equal(poolStatus(evidence, claudeId), 'unknown');
});

test('old readings and passed resets are unknown', () => {
  assert.equal(claudeCost({ observedAt: now - hour - 1 }), null);
  assert.deepEqual(claudeCost({ observedAt: now - hour + 1 }), { kind: 'included' });
  const passed = { five_hour: { used_percentage: 10, resets_at: reset },
    seven_day: { used_percentage: 10, resets_at: Math.floor(now / 1000) - 60 } };
  assert.equal(claudeCost({ observedAt: now - hour / 2, rateLimits: passed }), null);
  const none = { five_hour: { used_percentage: 10 }, seven_day: { used_percentage: 10, resets_at: null } };
  const open = claudeRoutingEvidence(claudeReading({ rateLimits: none }), now);
  assert.deepEqual(open.costs[claudeId], { kind: 'included' });
  assert.equal(open.observations[0].resetAt, undefined);
});

test('an exhausted window is metered only when credits are spendable', () => {
  const rateLimits = claudeLimits(40, 100);
  assert.deepEqual(claudeCost({ rateLimits, usageCreditsSpendable: true }), { kind: 'metered', includedExhausted: true });
  assert.deepEqual(claudeCost({ rateLimits, usageCreditsSpendable: false }), { kind: 'included' });
  assert.equal(claudeCost({ rateLimits }), null);
  for (const value of ['yes', 1, null, 'true']) {
    assert.equal(claudeCost({ rateLimits, usageCreditsSpendable: value }), null);
  }
});

test('out-of-range or non-numeric percentages are dropped', () => {
  for (const bad of [-1, 101, '40', NaN, null, Infinity]) {
    const evidence = claudeRoutingEvidence(claudeReading({ rateLimits: claudeLimits(bad, 10) }), now);
    assert.deepEqual(evidence.observations.map(entry => entry.window), ['seven_day']);
    assert.equal(evidence.costs[claudeId], null);
  }
  const fractional = claudeRoutingEvidence(claudeReading({
    rateLimits: { ...claudeLimits(10, 10), seven_day: { used_percentage: 10, resets_at: reset + 0.5 } } }), now);
  assert.deepEqual(fractional.observations.map(entry => entry.window), ['five_hour']);
  const early = claudeRoutingEvidence(claudeReading({
    rateLimits: { ...claudeLimits(10, 10), five_hour: { used_percentage: 10, resets_at: 1 } } }), now);
  assert.deepEqual(early.observations.map(entry => entry.window), ['seven_day']);
});

test('spend data and extra fields never reach the output', () => {
  const evidence = claudeRoutingEvidence(claudeReading({
    account: 'someone@example.test', extra: 'leak-me', usageCreditsSpendable: false,
    rateLimits: { ...claudeLimits(10, 10), spend_limit: { used: 123.45, limit: 4242.5 },
      five_hour: { used_percentage: 10, resets_at: reset, secret: 'leak-me' } } }), now);
  const text = JSON.stringify(evidence);
  for (const word of ['leak-me', 'someone', 'spend', '123.45', '4242.5', 'usageCredits']) {
    assert.ok(!text.includes(word), word);
  }
  assert.deepEqual(Object.keys(evidence).sort(), ['costs', 'maxAgeMs', 'observations', 'pools']);
});

test('invalid Claude input throws', () => {
  const bad = [{ version: 2 }, { version: undefined }, { subscription: 'a b' }, { subscription: '' },
    { subscription: 5 }, { source: 'estimate' }, { source: undefined }, { observedAt: now + 1 },
    { observedAt: -1 }, { observedAt: 1.5 }, { observedAt: '1' }, { observedAt: undefined }];
  for (const fields of bad) {
    assert.throws(() => claudeRoutingEvidence(claudeReading(fields), now),
      /^Error: Invalid Claude capacity evidence\.$/, JSON.stringify(fields));
  }
  assert.throws(() => claudeRoutingEvidence(undefined, now), /Invalid Claude capacity evidence/);
  assert.doesNotThrow(() => claudeRoutingEvidence(claudeReading({ observedAt: now }), now));
});

const agId = 'antigravity:demo:pro';
const agReading = (fields = {}) => ({
  version: 1, account: 'demo', observedAt: now - 1000,
  groups: {
    pro: { five_hour: { remainingPercent: 80, resetsAt: reset }, weekly: { remainingPercent: 55, resetsAt: reset + 7200 } },
    flash: { five_hour: { remainingPercent: 20, resetsAt: reset }, weekly: { remainingPercent: 10, resetsAt: reset + 7200 } },
  },
  ...fields,
});
const agEvidence = fields => antigravityRoutingEvidence(agReading(fields), now);

test('Antigravity groups become pools and user observations', () => {
  const evidence = agEvidence();
  assert.deepEqual(evidence.pools, [
    { id: agId, name: 'Antigravity · pro', subscription: 'Antigravity', windows: ['five_hour', 'weekly'] },
    { id: 'antigravity:demo:flash', name: 'Antigravity · flash', subscription: 'Antigravity',
      windows: ['five_hour', 'weekly'] },
  ]);
  assert.equal(evidence.maxAgeMs, hour);
  assert.equal(evidence.observations.length, 4);
  assert.deepEqual(evidence.observations[0], { poolId: agId, window: 'five_hour', source: 'user',
    observedAt: now - 1000, resetAt: reset * 1000, remaining: 80, unit: '%' });
  assert.ok(evidence.observations.every(entry => entry.source === 'user'));
  assert.equal(poolStatus(evidence, agId), 'available');
});

test('a weekly-only group has one window and non-token groups are ignored', () => {
  const evidence = agEvidence({ groups: { pro: { weekly: { remainingPercent: 5, resetsAt: reset } },
    'bad group': { weekly: { remainingPercent: 5, resetsAt: reset } }, odd: 'text' } });
  assert.deepEqual(evidence.pools.map(pool => [pool.id, pool.windows]), [[agId, ['weekly']]]);
  assert.deepEqual(evidence.observations.map(entry => entry.window), ['weekly']);
});

test('overage evidence decides the Antigravity cost', () => {
  assert.deepEqual(agEvidence({ creditOveragesOff: true }).cost, { kind: 'included' });
  for (const value of [false, undefined, 'yes', 1, null]) {
    assert.equal(agEvidence({ creditOveragesOff: value }).cost, null, String(value));
  }
});

test('stale reports and invalid windows are unknown', () => {
  const stale = agEvidence({ observedAt: now - hour - 1 });
  assert.equal(poolStatus(stale, agId), 'unknown');
  const bad = agEvidence({ groups: { pro: { five_hour: { remainingPercent: 101, resetsAt: reset },
    weekly: { remainingPercent: 'x', resetsAt: reset } } } });
  assert.deepEqual(bad.observations, []);
  assert.equal(poolStatus(bad, agId), 'unknown');
});

test('no groups gives empty pools and the overage cost', () => {
  const evidence = antigravityRoutingEvidence({ version: 1, account: 'demo', observedAt: now,
    creditOveragesOff: true }, now);
  assert.deepEqual(evidence, { pools: [], observations: [], maxAgeMs: hour, cost: { kind: 'included' } });
});

test('invalid Antigravity input throws', () => {
  for (const fields of [{ version: 2 }, { account: 'a b' }, { account: 3 }, { observedAt: now + 1 },
    { observedAt: -1 }, { observedAt: 1.5 }]) {
    assert.throws(() => antigravityRoutingEvidence(agReading(fields), now),
      /^Error: Invalid Antigravity capacity evidence\.$/, JSON.stringify(fields));
  }
});

test('allowanceCost matches the Codex rule', () => {
  const pool = { id: 'p', windows: ['a'] };
  const usable = remaining => [{ poolId: 'p', window: 'a', observedAt: now - 1, remaining }];
  const args = { pool, spendable: undefined, now, maxAgeMs: hour };
  assert.deepEqual(allowanceCost({ ...args, observations: usable(5) }), { kind: 'included' });
  assert.equal(allowanceCost({ ...args, observations: usable(0) }), null);
  assert.deepEqual(allowanceCost({ ...args, observations: usable(0), spendable: true }), { kind: 'metered', includedExhausted: true });
  assert.equal(allowanceCost({ ...args, observations: [] }), null);
  assert.equal(typeof codexRoutingEvidence, 'function');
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
    estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: '%' }],
    ...overrides,
  };
}

function route(t, { routeId, poolId, evidence, cost, limits, only = false }) {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-provider-evidence-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  const pool = evidence.pools.find(entry => entry.id === poolId);
  const mine = candidate(routeId, { cost, profile: { quality: 2, default: false }, poolIds: [poolId],
    estimates: pool.windows.map(window => ({ poolId, window, min: 1, max: 2, unit: '%' })) });
  const other = candidate('other');
  const otherBalance = { poolId: 'other', window: 'weekly', source: 'telemetry', remaining: 50,
    observedAt: now - 1000, resetAt: now + 5 * hour, unit: '%' };
  return selectAssignment({ task, learningHome, limits, candidates: only ? [mine] : [mine, other],
    capacity: { now, maxAgeMs: evidence.maxAgeMs, pools: [...evidence.pools, { id: 'other', windows: ['weekly'] }],
      observations: [...evidence.observations, otherBalance] } });
}

const alternative = (result, routeId) => result.alternatives.find(entry => entry.routeId === routeId);
const claudeRoute = (t, fields, extra = {}) => {
  const evidence = claudeRoutingEvidence(claudeReading(fields), now);
  return route(t, { routeId: 'claude', poolId: claudeId, evidence, cost: evidence.costs[claudeId], ...extra });
};

test('selector reports a Claude capacity shortfall with the window reset', t => {
  const rateLimits = claudeLimits(40, 100);
  const result = claudeRoute(t, { rateLimits, usageCreditsSpendable: false });
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'other');
  const claude = alternative(result, 'claude');
  assert.equal(claude.decision.code, 'capacity-shortfall');
  const short = claude.demand.filter(entry => entry.fit === 'shortfall');
  assert.equal(short.length, 1);
  assert.equal(short[0].window, 'seven_day');
  assert.equal(short[0].resetAt, (reset + 7200) * 1000);
});

test('selector holds Claude credit spend for approval and holds unverified cost', t => {
  const rateLimits = claudeLimits(40, 100);
  const metered = claudeRoute(t, { rateLimits, usageCreditsSpendable: true });
  assert.equal(metered.routeId, 'other');
  assert.equal(alternative(metered, 'claude').decision.code, 'credits-need-approval');
  const unknown = claudeRoute(t, { rateLimits }, { only: true });
  assert.equal(unknown.status, 'held');
  assert.equal(unknown.decisive.code, 'cost-unverified');
  assert.equal(claudeRoute(t, { rateLimits: claudeLimits(40, 50) }).routeId, 'claude');
});

const agRoute = (t, fields, extra = {}) => {
  const evidence = agEvidence(fields);
  return route(t, { routeId: 'antigravity', poolId: agId, evidence, cost: evidence.cost, ...extra });
};

test('selector assigns Antigravity with overages off and allowance', t => {
  assert.equal(agRoute(t, { creditOveragesOff: true }).routeId, 'antigravity');
});

test('selector reports an Antigravity shortfall and holds without overage evidence', t => {
  const groups = { pro: { five_hour: { remainingPercent: 80, resetsAt: reset },
    weekly: { remainingPercent: 0, resetsAt: reset + 7200 } } };
  const result = agRoute(t, { creditOveragesOff: true, groups });
  assert.equal(result.routeId, 'other');
  const short = alternative(result, 'antigravity');
  assert.equal(short.decision.code, 'capacity-shortfall');
  assert.equal(short.demand.find(entry => entry.fit === 'shortfall').resetAt, (reset + 7200) * 1000);
  const held = agRoute(t, {}, { only: true });
  assert.equal(held.status, 'held');
  assert.equal(held.decisive.code, 'cost-unverified');
});
