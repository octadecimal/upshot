import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir as tempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { reconcileAssignment, routeAssignments } from '../tools/routing/assignments.mjs';

const now = Date.UTC(2026, 11, 15, 12);
const expiresAt = now + 60_000;
const worker = { authorized: true, role: 'worker', taskClass: 'implementation',
  difficulty: 'routine', bounded: true, requiredCapabilities: ['edit'] };

function route(routeId, modelProvider, poolId, quality, extra = {}) {
  return { routeId, modelProvider, harness: `host-${routeId}`, modelId: `${modelProvider}-model`,
    providerInstance: `${modelProvider}-instance`, modelRevision: `${modelProvider}:model@1`,
    discovery: { listed: true, enabled: true, dispatchSupported: true },
    cost: { kind: 'included' }, profile: { quality },
    capabilities: { edit: true, 'read-only': true }, poolIds: [poolId],
    estimates: [{ poolId, window: 'weekly', min: 2, max: 3, unit: 'jobs' }], ...extra };
}

function fixture(t) {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-assignments-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  const pools = ['shared', 'beta', 'gamma'].map(id => ({ id, windows: ['weekly'] }));
  const observations = pools.map(({ id: poolId }) => ({ poolId, window: 'weekly',
    source: 'telemetry', observedAt: now, remaining: 6, unit: 'jobs' }));
  return { learningHome, capacity: { now, maxAgeMs: 30_000, observations,
    pools: [...pools, { id: 'alias', sharedPoolId: 'shared' }] }, expiresAt,
    maxConcurrent: 6, candidates: [route('alpha-a', 'alpha', 'shared', 5),
      route('alpha-b', 'alpha', 'alias', 4), route('beta', 'beta', 'beta', 3),
      route('gamma', 'gamma', 'gamma', 2)] };
}

function request(id, extra = {}) {
  return { id, attemptId: `${id}-1`, task: worker, ...extra };
}

function review(id, extra = {}) {
  return request(id, { task: { ...worker, role: 'reviewer', taskClass: 'review', requiredCapabilities: [] },
    review: { approved: true, independentOf: ['alpha'], scopeId: 'fixed-read-only-brief-and-head' }, ...extra });
}

test('six independent assignments use canonical capacity across different harnesses', t => {
  const input = fixture(t);
  const requests = Array.from({ length: 6 }, (_, i) => request(`slice/${i + 1}`));
  requests[1].preferences = { task: { prefer: [{ routeId: 'alpha-b' }] } };
  const expected = ['alpha-a', 'alpha-b', 'beta', 'beta', 'gamma', 'gamma'];
  const preview = routeAssignments({ ...input, requests, mode: 'preview' });
  assert.deepEqual(preview.decisions.map(result => result.routeId), expected);
  assert.ok(preview.decisions.every(result => result.status === 'proposed'));
  assert.deepEqual(preview.assignments, []);
  assert.equal(preview.concurrency, 6);
  assert.deepEqual(preview.impact.limits.map(window => [window.poolId, window.demand.max]),
    [['shared', 6], ['beta', 6], ['gamma', 6]]);

  const result = routeAssignments({ ...input, requests, mode: 'reserve' });
  assert.deepEqual(result.assignments.map(record => record.routeId), expected);
  assert.ok(result.assignments.every(record => record.state === 'reserved' && !record.childHandle));
  assert.deepEqual(result.assignments.slice(0, 2).map(record => record.reservations[0].poolId),
    ['shared', 'shared']);
  assert.deepEqual(result.decisions[2].decision.eligibleRouteIds, ['beta', 'gamma']);
});

test('independent review requires consent, a distinct model provider and read-only capability', t => {
  const input = fixture(t);
  input.candidates[2].discovery.enabled = false;
  input.candidates[3].harness = input.candidates[0].harness;
  input.candidates.push(route('unknown', null, 'beta', 10),
    route('write-only', 'delta', 'beta', 9, { capabilities: { edit: true } }));
  const selected = review('review');
  const refused = { ...selected, review: { ...selected.review, approved: false } };
  const preview = routeAssignments({ ...input, requests: [refused], mode: 'preview' });
  assert.equal(preview.decisions[0].routeId, 'gamma');
  const result = routeAssignments({ ...input, requests: [selected] });
  const decision = result.decisions[0].decision;
  assert.deepEqual(decision.eligibleRouteIds, ['gamma']);
  assert.deepEqual(decision.alternatives.map(route => route.decision?.code),
    ['same-model-provider', 'same-model-provider', 'provider-disabled', undefined,
      'model-provider-unverified', 'capability-unverified']);
  assert.equal(routeAssignments({ ...input, requests: [refused] }).decisions[0].reason.code,
    'review-not-approved');
  const singleHost = { ...input, candidates: [input.candidates[0]] };
  assert.equal(routeAssignments({ ...singleHost, requests: [request('slice')] }).assignments.length, 1);
  assert.equal(routeAssignments({ ...singleHost, requests: [selected] }).assignments.length, 0);
  assert.equal(routeAssignments({ ...input, requests: [review('missing-source', {
    review: { ...selected.review, independentOf: [] },
  })] }).decisions[0].reason.code, 'review-scope-unverified');
});

test('keep an active owner and release holds only after an observed terminal outcome', t => {
  const input = fixture(t);
  const first = request('slice/1', { preferences: { task: { pin: { routeId: 'alpha-a' } } } });
  const record = routeAssignments({ ...input, requests: [first] }).assignments[0];
  assert.throws(() => reconcileAssignment(record, { attemptId: 'stale', state: 'failed' }));
  const pending = reconcileAssignment(record, { attemptId: record.attemptId, state: 'pending', childHandle: 'job' });
  const competing = routeAssignments({ ...input, maxConcurrent: 1, assignments: [pending],
    requests: [first, request('slice/2')] });
  assert.deepEqual(competing.decisions.map(result => result.reason.code), ['assignment-exists', 'concurrency-limit']);
  assert.equal(competing.assignments[0].childHandle, 'job');
  assert.throws(() => reconcileAssignment(pending, { attemptId: record.attemptId, state: 'failed' }));
  const started = reconcileAssignment(pending, { attemptId: record.attemptId, state: 'started', actualModelId: 'resolved' });
  assert.equal(started.actualModelId, 'resolved');
  for (const state of ['completed', 'cancelled', 'failed']) {
    const settled = reconcileAssignment(started, { attemptId: record.attemptId, state, confirmed: true });
    assert.deepEqual(settled.reservations, []);
    assert.equal(routeAssignments({ ...input, maxConcurrent: 1, assignments: [settled],
      requests: [request('slice/2')] }).concurrency, 1);
  }
});

test('replacement is bounded to the approved scope, binding pin and one qualifying failure', t => {
  const input = fixture(t);
  const original = review('review');
  const previous = routeAssignments({ ...input, requests: [original] }).assignments[0];
  const rejected = reconcileAssignment(previous, { attemptId: previous.attemptId, state: 'failed',
    confirmed: true, failure: 'model-quota', substantiveOutput: false });
  const retry = { ...original, attemptId: 'review-2', replacement: { previous: rejected, allowedRouteIds: ['gamma'] } };
  function decision(request) {
    return routeAssignments({ ...input, requests: [request], assignments: [rejected] }).decisions[0];
  }
  assert.equal(decision(retry).routeId, 'gamma');
  assert.equal(decision({ ...retry, preferences: { task: { pin: { modelId: 'beta-model' } } } }).status, 'held');
  assert.equal(decision({ ...retry, replacement: { ...retry.replacement, allowedRouteIds: [] } }).reason.code,
    'review-replacement-not-authorized');
  assert.equal(decision({ ...retry, replacement: undefined }).reason.code, 'review-attempt-settled');
  assert.equal(decision({ ...retry, review: { ...retry.review, scopeId: 'changed-head' } }).status, 'held');
  assert.throws(() => decision({ ...retry, attemptId: rejected.attemptId }));
  const substantive = reconcileAssignment(previous, { attemptId: previous.attemptId, state: 'failed',
    confirmed: true, failure: 'model-quota', substantiveOutput: true });
  assert.equal(routeAssignments({ ...input, assignments: [substantive], requests: [retry] })
    .decisions[0].reason.code, 'review-replacement-not-authorized');
  const second = routeAssignments({ ...input, requests: [retry], assignments: [rejected] }).assignments.at(-1);
  const failedAgain = reconcileAssignment(second, { attemptId: second.attemptId, state: 'failed',
    confirmed: true, failure: 'model-availability', substantiveOutput: false });
  assert.equal(routeAssignments({ ...input, assignments: [rejected, failedAgain], requests: [
    { ...retry, attemptId: 'review-3', replacement: { previous: failedAgain, allowedRouteIds: ['beta'] } },
  ] }).decisions[0].status, 'held');
  const pinned = request('slice', { preferences: { task: { pin: { routeId: 'alpha-a' } } } });
  input.candidates[0].discovery.attempt = 'rejected';
  assert.equal(routeAssignments({ ...input, requests: [pinned] }).decisions[0].reason.code, 'dispatch-rejected');
});

test('unknown demand and unknown pools take slots; expired holds and missing authority cannot multiply launches', t => {
  const input = fixture(t);
  input.candidates[0].estimates = [];
  const result = routeAssignments({ ...input, requests: [request('one'), request('two'),
    request('unapproved', { task: { ...worker, authorized: false } })] });
  assert.deepEqual(result.decisions.map(entry => entry.routeId), ['alpha-a', 'alpha-a', null]);
  assert.equal(result.assignments[0].reservations[0].amount, null);
  const expired = routeAssignments({ ...input, capacity: { ...input.capacity, now: expiresAt },
    expiresAt: expiresAt + 60_000, assignments: result.assignments, requests: [request('third')] });
  assert.equal(expired.decisions[0].reason.code, 'reservation-needs-reconciliation');
  input.candidates[0].poolIds = [];
  const unknownPools = routeAssignments({ ...input, requests: [request('one'), request('two')] });
  assert.deepEqual(unknownPools.decisions.map(entry => entry.routeId), ['alpha-a', 'alpha-a']);
  const single = routeAssignments({ ...input, maxConcurrent: 1, requests: [request('one'), request('two')] });
  assert.equal(single.decisions[1].reason.code, 'concurrency-limit');
});

test('a sized request beside an amount-less hold is not a verified fit', t => {
  const input = fixture(t);
  input.candidates = [{ ...input.candidates[0], estimates: [] }];
  input.capacity.observations[0].remaining = 1;
  const { assignments } = routeAssignments({ ...input, requests: [request('one')] });
  assert.equal(assignments[0].reservations[0].amount, null);
  const next = (candidates, maxConcurrent) => routeAssignments({ ...input, candidates, assignments, maxConcurrent,
    requests: [request('two')] });
  const sized = next([{ ...input.candidates[0], estimates: [{ poolId: 'shared', window: 'weekly',
    min: 1, max: 1, unit: 'jobs' }] }], 2);
  assert.equal(sized.decisions[0].status, 'held');
  assert.equal(sized.decisions[0].decision.alternatives[0].decision.code, 'capacity-unverified');
  const unsized = next(input.candidates, 2);
  assert.equal(unsized.decisions[0].status, 'reserved');
  assert.equal(unsized.concurrency, 2);
});
