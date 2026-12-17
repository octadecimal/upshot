import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir as tempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openLearningStore } from '../tools/routing/learning.mjs';
import { selectAssignment } from '../tools/routing/selector.mjs';

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 15, 12);
const task = {
  authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
  requiredCapabilities: ['edit', 'continue'], bounded: true,
};
const pick = routeId => ({ routeId });

function candidate(routeId, overrides = {}) {
  return {
    routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host',
    providerInstance: 'instance', subscriptionId: routeId, modelId: routeId,
    discovery: { listed: true, enabled: true, dispatchSupported: true },
    capabilities: { edit: true, continue: true }, cost: { kind: 'included' },
    profile: { quality: 1, default: false }, poolIds: [routeId],
    estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: 'percent' }],
    ...overrides,
  };
}

function balance(poolId, remaining = 20, resetAt = now + 5 * hour) {
  return { poolId, window: 'weekly', source: 'telemetry', remaining,
    observedAt: now - 1000, resetAt, unit: 'percent' };
}

function fixture(t) {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-selector-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  return { task, candidates: [candidate('a'), candidate('b')], learningHome,
    capacity: { now, maxAgeMs: hour, pools: ['a', 'b'].map(id => ({ id, windows: ['weekly'] })),
      observations: [balance('a'), balance('b')] } };
}

function assessment(result, routeId) {
  return result.alternatives.find(route => route.routeId === routeId);
}

test('comparable history overrides a curated profile only while learning is enabled', t => {
  const input = fixture(t);
  input.candidates[0].profile.quality = 2;
  let result = selectAssignment(input);
  assert.equal(result.routeId, 'a');
  assert.equal(result.history.reason, 'disabled');
  assert.equal(result.decisive.code, 'curated-profile');
  const store = openLearningStore(input.learningHome);
  store.setEnabled(true);
  for (const [routeId, outcome] of [['a', 'rejected'], ['b', 'accepted']]) {
    for (let index = 0; index < 10; index += 1) {
      store.record({ ...task, taskId: `${routeId}-${index}`, projectId: 'demo',
        modelRevision: `provider:${routeId}@1`, result: outcome, attempts: 1, rework: 0 });
    }
  }
  result = selectAssignment(input);
  assert.equal(result.routeId, 'b');
  assert.equal(result.decisive.code, 'comparable-history');
  assert.deepEqual(result.history.candidates.map(entry => entry.samples), [10, 10]);
  assert.equal(assessment(result, 'a').decision.code, 'comparable-history');
  store.setEnabled(false);
  assert.equal(selectAssignment(input).routeId, 'a');
});

test('a missing history does not rank a candidate without a revision ahead of one with a revision', t => {
  const input = fixture(t);
  delete input.candidates[0].modelRevision;
  const result = selectAssignment(input);
  assert.equal(result.history, null);
  assert.notEqual(result.decisive.code, 'comparable-history');
  assert.equal(result.routeId, 'a');
  input.candidates.reverse();
  assert.equal(selectAssignment(input).routeId, 'a');
});

test('task, project and personal preferences cascade but conflicting hard pins hold', t => {
  const input = fixture(t);
  input.preferences = { task: { prefer: [pick('b')] }, project: { prefer: [pick('a')] },
    personal: { prefer: [pick('b')] } };
  assert.equal(selectAssignment(input).decisive.code, 'task-preference');
  delete input.preferences.task;
  assert.equal(selectAssignment(input).decisive.code, 'project-preference');
  delete input.preferences.project;
  assert.equal(selectAssignment(input).decisive.code, 'personal-preference');
  input.preferences.task = { pin: { modelId: 'a' } };
  input.preferences.project = { pin: { modelId: 'b' } };
  const result = selectAssignment(input);
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'conflicting-pins');
  assert.equal(result.routeId, null);
});

test('expired overrides restore the saved preferences and reserved capacity is released at expiry', t => {
  const input = fixture(t);
  input.preferences = { project: { prefer: [pick('a')],
    override: { expiresAt: now + 1000, prefer: [pick('b')] } } };
  input.capacity.reservations = [
    { id: 'later-work', poolId: 'b', window: 'weekly', amount: 20, unit: 'percent', expiresAt: now + 500 },
  ];
  let result = selectAssignment(input);
  assert.equal(result.routeId, 'a');
  assert.equal(assessment(result, 'b').decision.code, 'capacity-shortfall');
  input.capacity.now = now + 500;
  assert.equal(selectAssignment(input).routeId, 'b');
  input.capacity.now = now + 1000;
  assert.equal(selectAssignment(input).routeId, 'a');
});

test('reset timing changes measured capacity pressure but the default does not wait for a reset', t => {
  const input = fixture(t);
  input.capacity.usage = [{ poolId: 'a', window: 'weekly', unit: 'percent', amount: 2,
    startedAt: now - hour / 2, endedAt: now, source: 'telemetry' }];
  input.capacity.observations = [balance('a', 6, now + hour / 10), balance('b', 5)];
  assert.equal(selectAssignment(input).routeId, 'a');
  input.capacity.observations[0].resetAt = now + 5 * hour;
  assert.equal(selectAssignment(input).routeId, 'b');
  input.capacity.observations[0].remaining = 0;
  input.preferences = { task: { prefer: [pick('a')] } };
  const result = selectAssignment(input);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'b');
  assert.equal(result.resume, null);
});

test('the red and green cycle stays with the active child or holds if continuation is unverified', t => {
  const input = fixture(t);
  input.task = { ...task, active: { routeId: 'a', childHandle: 'child-008' } };
  input.candidates[0].discovery.attempt = 'started';
  input.preferences = { task: { prefer: [pick('b')], strategy: 'manual' } };
  let result = selectAssignment(input);
  assert.equal(result.status, 'continued');
  assert.equal(result.routeId, 'a');
  assert.equal(result.childHandle, 'child-008');
  assert.equal(assessment(result, 'b').decision.code, 'cycle-owner');
  input.candidates[0].capabilities.continue = undefined;
  result = selectAssignment(input);
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'capability-unverified');
});

test('all five strategies keep the same eligibility gates and make different tradeoffs', t => {
  const input = fixture(t);
  input.candidates[0].profile.quality = 2;
  input.candidates[0].cost = { kind: 'metered', upper: 2, currency: 'USD' };
  input.candidates[0].handoffMs = 60_000;
  input.candidates[1].profile.quality = 2;
  input.candidates[1].handoffMs = 0;
  input.capacity.observations = [balance('a', 30, now + hour), balance('b', 10)];
  input.limits = { allowMetered: true, maxCost: { amount: 2, currency: 'USD' } };
  input.preferences = { personal: {} };
  for (const [strategy, routeId, code] of [
    ['balanced', 'a', 'capacity-pressure'],
    ['quality', 'b', 'handoff-cost'],
    ['conserve', 'b', 'included-allowance'],
    ['utilize', 'a', 'earliest-verified-reset'],
  ]) {
    input.preferences.personal.strategy = strategy;
    const result = selectAssignment(input);
    assert.equal(result.routeId, routeId, strategy);
    assert.equal(result.decisive.code, code, strategy);
    assert.equal(assessment(result, routeId === 'a' ? 'b' : 'a').decision.code, code, strategy);
  }
  input.preferences.personal.strategy = 'manual';
  assert.equal(selectAssignment(input).decisive.code, 'manual-selection-required');
  input.preferences.task = { pin: pick('a') };
  assert.equal(selectAssignment(input).decisive.code, 'manual-pin');
  input.limits.maxCost.amount = 1;
  const held = selectAssignment(input);
  assert.equal(held.status, 'held');
  assert.equal(held.decisive.code, 'cost-limit-exceeded');
});

test('scheduling is an opt-in recheck of a higher-ranked route within the supplied scope', t => {
  const input = fixture(t);
  const at = now + hour;
  input.capacity.observations[0] = balance('a', 0, at);
  input.preferences = { task: { prefer: [pick('a')] } };
  input.optimization = { routeId: 'a', latestAt: now + 2 * hour };
  assert.equal(selectAssignment(input).routeId, 'b');
  input.optimization.enabled = true;
  let result = selectAssignment(input);
  assert.equal(result.status, 'deferred');
  assert.equal(result.routeId, null);
  assert.deepEqual(result.resume, { routeId: 'a', at, mode: 'live-session' });
  input.optimization.scheduler = { supported: true, authorized: true, through: now + hour };
  assert.equal(selectAssignment(input).resume.mode, 'scheduler');
  input.optimization.scheduler.through -= 1;
  assert.equal(selectAssignment(input).resume.mode, 'live-session');
  input.optimization.latestAt = at - 1;
  assert.equal(selectAssignment(input).routeId, 'b');

  input.capacity.now = at;
  input.capacity.maxAgeMs = 2 * hour;
  input.limits = { requireCapacity: true };
  result = selectAssignment(input);
  assert.equal(result.routeId, 'b');
  assert.equal(assessment(result, 'a').decision.code, 'capacity-unverified');
  assert.equal(assessment(result, 'a').capacity.limits[0].available, null);
});

test('permissions, incomplete discovery and metering failures hold before ranking or reading history', t => {
  const input = fixture(t);
  input.learningHome = 'should-not-be-opened';
  input.task = { ...task, authorized: false };
  assert.equal(selectAssignment(input).decisive.code, 'assignment-not-authorized');
  input.task = { ...task, foreground: true };
  assert.equal(selectAssignment(input).decisive.code, 'foreground-model-unchanged');
  input.task = task;
  input.preferences = { task: { pin: { modelId: 'unresolved' } } };
  assert.equal(selectAssignment(input).decisive.code, 'pinned-route-unresolved');
  input.preferences = { project: { allow: [pick('a')] }, personal: { prefer: [pick('b')] } };
  const [a] = input.candidates;
  a.discovery.enabled = false;
  let result = selectAssignment(input);
  assert.equal(result.status, 'held');
  assert.equal(assessment(result, 'a').decision.code, 'provider-disabled');
  assert.equal(assessment(result, 'b').decision.code, 'route-outside-allowlist');
  a.discovery.enabled = true;
  a.discovery.attempt = 'pending';
  assert.equal(assessment(selectAssignment(input), 'a').decision.code, 'dispatch-pending');
  a.discovery.attempt = 'rejected';
  assert.equal(assessment(selectAssignment(input), 'a').decision.code, 'dispatch-rejected');
  delete a.discovery.attempt;
  a.cost = { kind: 'metered' };
  assert.equal(assessment(selectAssignment(input), 'a').decision.code, 'metered-cost-not-authorized');
  input.limits = { allowMetered: true, maxCost: { currency: 'USD', amount: 1 } };
  assert.equal(assessment(selectAssignment(input), 'a').decision.code, 'cost-unverified');
  a.cost = { kind: 'included' };
  a.profile = undefined;
  assert.equal(selectAssignment(input).routeId, 'a');
  input.task = { ...task, bounded: false };
  assert.equal(assessment(selectAssignment(input), 'a').decision.code, 'unprofiled-unbounded-work');
});

test('different harnesses for the same model keep independent permissions and quota evidence', t => {
  const input = fixture(t);
  const [a, b] = input.candidates;
  a.modelRevision = b.modelRevision;
  a.modelId = b.modelId;
  b.harness = 'other-host';
  a.discovery.attempt = 'rejected';
  input.preferences = { task: { pin: { modelId: a.modelId } } };
  assert.equal(selectAssignment(input).routeId, 'b');
  input.preferences.project = { allow: [{ subscriptionId: 'a' }] };
  assert.equal(selectAssignment(input).status, 'held');
});

test('concurrent demand and reservations on shared pools protect hard limits', t => {
  const input = fixture(t);
  input.preferences = { task: { pin: pick('a') } };
  input.capacity.pools.push({ id: 'alias', sharedPoolId: 'a' });
  input.capacity.concurrentJobs = [{ poolIds: ['alias'],
    estimates: [{ poolId: 'alias', window: 'weekly', min: 19, max: 20, unit: 'percent' }] }];
  let result = selectAssignment(input);
  assert.equal(result.decisive.code, 'capacity-shortfall');
  assert.deepEqual(assessment(result, 'a').demand[0].demand, { min: 21, max: 23, unit: 'percent' });
  delete input.capacity.concurrentJobs;
  input.capacity.reservations = [
    { id: 'priority-work', poolId: 'alias', window: 'weekly', amount: 19, unit: 'percent', expiresAt: now + hour },
  ];
  input.candidates[0].estimates = [];
  result = selectAssignment(input);
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'capacity-unverified');
  assert.equal(assessment(result, 'a').capacity.limits[0].available, 1);
  assert.equal(assessment(result, 'a').demand[0].demand, null);
});

test('selectAssignment accepts host in pin, allow and prefer filters and rejects empty host', t => {
  const input = fixture(t);
  const [a, b] = input.candidates;
  a.host = 'claude-code';
  b.host = 'antigravity';
  a.harness = 'shared-harness';
  b.harness = 'shared-harness';
  a.providerInstance = 'shared-instance';
  b.providerInstance = 'shared-instance';

  input.preferences = { task: { pin: { host: 'antigravity' } } };
  let result = selectAssignment(input);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'b');
  assert.equal(assessment(result, 'a').decision.code, 'pin-mismatch');

  input.preferences = { project: { allow: [{ host: 'antigravity' }] } };
  result = selectAssignment(input);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'b');
  assert.equal(assessment(result, 'a').decision.code, 'route-outside-allowlist');

  input.preferences = { personal: { prefer: [{ host: 'antigravity' }] } };
  result = selectAssignment(input);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'b');
  assert.equal(result.decisive.code, 'personal-preference');

  input.preferences = { task: { pin: { host: '' } } };
  assert.throws(() => selectAssignment(input), TypeError);
});
