import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir as tempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { routeAssignments } from '../tools/routing/assignments.mjs';
import { claudeRoutingEvidence } from '../tools/routing/claude-evidence.mjs';
import { codexRoutingEvidence } from '../tools/routing/codex-evidence.mjs';
import { selectAssignment } from '../tools/routing/selector.mjs';

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 15, 12);
const reset = Math.floor(now / 1000) + 3600;
const weeklyReset = reset + 7200;
const poolId = 'codex-chatgpt:demo:codex';
const claudeId = 'claude-subscription:demo';
const approval = { routeId: 'codex' };

const exhausted = creditsSpendable => ({ rateLimits: { limitId: 'codex', creditsSpendable,
  primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: reset },
  secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: weeklyReset } } });
const reading = result => ({ version: 1, subscription: 'demo', observedAt: now - 1000, result });
const base = {
  authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
  requiredCapabilities: ['edit'], bounded: true,
};

function candidate(routeId, overrides = {}) {
  return {
    routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host',
    providerInstance: 'instance', subscriptionId: routeId, modelId: routeId,
    discovery: { listed: true, enabled: true, dispatchSupported: true },
    capabilities: { edit: true, continue: true }, cost: { kind: 'included' },
    profile: { quality: 1, default: false }, poolIds: [routeId],
    estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: '%' }],
    ...overrides,
  };
}

function fixture(t, { result = exhausted(true), only = true, attempt } = {}) {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-credits-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  const evidence = codexRoutingEvidence(reading(result), now);
  const codex = candidate('codex', {
    cost: evidence.costs[poolId], profile: { quality: 2, default: false }, poolIds: [poolId],
    discovery: { listed: true, enabled: true, dispatchSupported: true, ...(attempt && { attempt }) },
    estimates: evidence.pools[0].windows.map(window => ({ poolId, window, min: 1, max: 2, unit: '%' })),
  });
  const otherBalance = { poolId: 'other', window: 'weekly', source: 'telemetry', remaining: 50,
    observedAt: now - 1000, resetAt: now + 5 * hour, unit: '%' };
  return { learningHome, candidates: only ? [codex] : [codex, candidate('other')],
    capacity: { now, maxAgeMs: evidence.maxAgeMs,
      pools: [...evidence.pools, { id: 'other', windows: ['weekly'] }],
      observations: [...evidence.observations, otherBalance] } };
}

const select = (input, task = base, limits) => selectAssignment({ ...input, task, limits });
const alternative = (result, routeId) => result.alternatives.find(entry => entry.routeId === routeId);

test('an exhausted window with spendable credits holds the route for approval', t => {
  const input = fixture(t);
  assert.deepEqual(input.candidates[0].cost, { kind: 'metered', includedExhausted: true });
  for (const limits of [undefined, { allowMetered: true }]) {
    const result = select(input, base, limits);
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'credits-need-approval');
    assert.equal(result.decisive.resetAt, weeklyReset * 1000);
    const codex = alternative(result, 'codex');
    assert.equal(codex.decision.code, 'credits-need-approval');
    assert.ok(codex.capacity);
    assert.ok(codex.demand);
  }
});

test('a task approval for the route makes it usable with or without allowMetered', t => {
  const input = fixture(t);
  const task = { ...base, creditApproval: approval };
  for (const limits of [undefined, { allowMetered: true }]) {
    const result = select(input, task, limits);
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'codex');
  }
});

test('an approval for another route does not make the route usable', t => {
  const result = select(fixture(t), { ...base, creditApproval: { routeId: 'other' } });
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'credits-need-approval');
});

test('an exhausted window without spendable credits stays a capacity shortfall', t => {
  const result = select(fixture(t, { result: exhausted(false) }), { ...base, creditApproval: approval });
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'capacity-shortfall');
});

test('another included route is assigned and codex awaits approval', t => {
  const result = select(fixture(t, { only: false }));
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'other');
  assert.equal(alternative(result, 'codex').decision.code, 'credits-need-approval');
});

test('approval is per task', t => {
  const input = fixture(t);
  const requests = [
    { id: 'a', attemptId: 'a-1', task: { ...base, creditApproval: approval } },
    { id: 'b', attemptId: 'b-1', task: base },
  ];
  const result = routeAssignments({ ...input, requests, maxConcurrent: 2, expiresAt: now + 60_000,
    mode: 'reserve' });
  assert.equal(result.decisions[0].status, 'reserved');
  assert.equal(result.decisions[0].routeId, 'codex');
  assert.equal(result.decisions[1].status, 'held');
  assert.equal(result.decisions[1].reason.code, 'credits-need-approval');
});

test('a follow-up continues with the approval and holds without it', t => {
  const input = fixture(t, { attempt: 'started' });
  const active = { routeId: 'codex', childHandle: 'child-1' };
  const approved = select(input, { ...base, active, creditApproval: approval });
  assert.equal(approved.status, 'continued');
  assert.equal(approved.childHandle, 'child-1');
  const held = select(input, { ...base, active });
  assert.equal(held.status, 'held');
  assert.equal(held.decisive.code, 'credits-need-approval');
});

test('an approved route without an upper cost estimate fails a cost limit as unverified', t => {
  const limits = { allowMetered: true, maxCost: { amount: 5, currency: 'USD' } };
  const result = select(fixture(t), { ...base, creditApproval: approval }, limits);
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'cost-unverified');
});

test('a malformed approval is rejected', t => {
  const input = fixture(t);
  for (const creditApproval of [{}, { routeId: '' }, { routeId: 3 }, 'codex']) {
    assert.throws(() => select(input, { ...base, creditApproval }), TypeError);
  }
});

test('Claude exhausted seven-day window with spendable credits awaits approval', t => {
  const evidence = claudeRoutingEvidence({ version: 1, subscription: 'demo', source: 'telemetry',
    observedAt: now - 1000, usageCreditsSpendable: true,
    rateLimits: { five_hour: { used_percentage: 40, resets_at: reset },
      seven_day: { used_percentage: 100, resets_at: weeklyReset } } }, now);
  assert.deepEqual(evidence.costs[claudeId], { kind: 'metered', includedExhausted: true });
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-credits-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  const claude = candidate('claude', { cost: evidence.costs[claudeId], poolIds: [claudeId],
    estimates: evidence.pools[0].windows.map(window => ({ poolId: claudeId, window, min: 1, max: 2, unit: '%' })) });
  const result = selectAssignment({ task: base, learningHome, candidates: [claude],
    capacity: { now, maxAgeMs: evidence.maxAgeMs, pools: evidence.pools, observations: evidence.observations } });
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'credits-need-approval');
});

test('plain metered cost still needs allowMetered and no approval', t => {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-credits-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  const input = { task: base, learningHome, candidates: [candidate('paid', { cost: { kind: 'metered' }, poolIds: [] })],
    capacity: { now, maxAgeMs: hour, pools: [], observations: [] } };
  assert.equal(selectAssignment(input).decisive.code, 'metered-cost-not-authorized');
  assert.equal(selectAssignment({ ...input, limits: { allowMetered: true } }).status, 'assigned');
});

const shortFive = creditsSpendable => ({ rateLimits: { limitId: 'codex', creditsSpendable,
  primary: { usedPercent: 99, windowDurationMins: 300, resetsAt: reset },
  secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: weeklyReset } } });

function shortFixture(t, creditsSpendable = true) {
  const input = fixture(t, { result: shortFive(creditsSpendable) });
  const [codex] = input.candidates;
  codex.estimates = codex.estimates.map(entry => ({ ...entry, min: 2, max: 3 }));
  return input;
}
const fiveHour = result => alternative(result, 'codex').demand.find(entry => entry.window === '300 min');

test('an approved credit route is not held for a window that is short but not at zero', t => {
  const input = shortFixture(t);
  const asked = select(input);
  assert.equal(asked.status, 'held');
  assert.equal(asked.decisive.code, 'credits-need-approval');
  assert.equal(fiveHour(asked).fit, 'shortfall');
  const approved = select(input, { ...base, creditApproval: approval });
  assert.equal(approved.status, 'assigned');
  assert.equal(approved.routeId, 'codex');
  assert.equal(fiveHour(approved).fit, 'shortfall');
});

test('without spendable credits a short window stays a capacity shortfall despite approval', t => {
  const result = select(shortFixture(t, false), { ...base, creditApproval: approval });
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'capacity-shortfall');
});

test('an approved credit route ignores a window filled by a concurrent reservation', t => {
  const input = shortFixture(t);
  input.capacity.reservations = [{ id: 'busy', poolId, window: '300 min', amount: 1, unit: '%',
    expiresAt: now + 60_000 }];
  const result = select(input, { ...base, creditApproval: approval });
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'codex');
});
