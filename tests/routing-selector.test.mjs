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
