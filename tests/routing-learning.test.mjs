import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir as systemTempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { EFFORT_SUFFIXES, modelRevision, openLearningStore, sameDispatchedModel } from '../tools/routing/learning.mjs';
import { selectAssignment } from '../tools/routing/selector.mjs';

const work = { role: 'worker', taskClass: 'implementation', difficulty: 'routine' };
const selection = { ...work, modelRevisions: ['model-a@1', 'model-b@1'] };

function fixture(t) {
  const home = mkdtempSync(join(systemTempDirectory(), 'upshot-learning-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  return { home, store: openLearningStore(home) };
}

function outcome(taskId, modelRevision, result = 'accepted', fields = {}) {
  return {
    ...work, projectId: 'project-1', taskId, modelRevision, result,
    attempts: 1, rework: 0, ...fields,
  };
}

function recordSeries(store, prefix, model, count, result, fields) {
  for (let index = 0; index < count; index += 1) {
    assert.equal(store.record(outcome(`${prefix}-${index}`, model, result, fields)), 'recorded');
  }
}

test('opt out blocks collection and ranking across instances while preserving inspection and controls', (t) => {
  const { home, store } = fixture(t);
  const entry = outcome('one', 'model-a@1');
  assert.equal(store.record(entry), 'disabled');
  assert.equal(store.compare(selection).reason, 'disabled');
  assert.deepEqual(readdirSync(home), []);

  store.setEnabled(true);
  assert.equal(store.record(entry), 'recorded');
  const other = openLearningStore(home);
  const saved = { ...entry, firstPassAccepted: true };
  assert.deepEqual(other.inspect(), { enabled: true, chosen: true, outcomes: [saved] });
  other.setEnabled(false);
  assert.equal(store.record(outcome('two', 'model-a@1')), 'disabled');
  assert.deepEqual(store.compare(selection), {
    preferredModelRevision: null, reason: 'disabled', candidates: [],
  });
  assert.deepEqual(store.inspect(), { enabled: false, chosen: true, outcomes: [saved] });
  assert.equal(store.reset(), 1);
  assert.deepEqual(other.inspect(), { enabled: false, chosen: true, outcomes: [] });
});

test('counts a task once, exposes rework and measurements, and requires an explicit correction', (t) => {
  const { home, store } = fixture(t);
  store.setEnabled(true);
  const first = outcome('one', 'model-a@1', 'accepted', {
    attempts: 3, rework: 2, elapsedMs: 8000,
    usage: { amount: 125, unit: 'tokens', confidence: 'high', raw: 'discard' },
    prompt: 'private-prompt-canary',
  });
  assert.equal(store.record(first), 'recorded');
  assert.equal(store.record(first), 'duplicate');
  const corrected = outcome('one', 'model-b@1', 'rejected');
  assert.equal(store.record(corrected), 'duplicate');
  const [saved] = store.inspect().outcomes;
  assert.deepEqual(saved.usage, { amount: 125, unit: 'tokens', confidence: 'high' });
  assert.equal(saved.elapsedMs, 8000);
  assert.equal(saved.attempts, 3);
  assert.equal(saved.rework, 2);
  assert.equal(Object.hasOwn(saved, 'prompt'), false);
  const database = readFileSync(join(home, '.upshot-learning', 'outcomes.sqlite'));
  assert.equal(database.includes('private-prompt-canary'), false);
  assert.deepEqual(store.compare(selection).candidates.map(({ samples, firstPassAccepted }) =>
    [samples, firstPassAccepted]), [[1, 0], [0, 0]]);
  assert.equal(store.correct(corrected), true);
  assert.equal(store.correct(outcome('missing', 'model-a@1')), false);
  assert.equal(store.record(first), 'duplicate');
  assert.deepEqual(store.inspect().outcomes, [{ ...corrected, firstPassAccepted: false }]);
});

test('ranks only statistically distinguishable, comparable terminal work', (t) => {
  const { store } = fixture(t);
  store.setEnabled(true);
  recordSeries(store, 'a', 'model-a@1', 10, 'accepted');
  recordSeries(store, 'b', 'model-b@1', 9, 'rejected');
  for (const [prefix, fields] of [
    ['hard', { difficulty: 'difficult' }],
    ['review', { role: 'reviewer' }],
    ['design', { taskClass: 'design' }],
    ['next-model', { modelRevision: 'model-b@2' }],
  ]) {
    recordSeries(store, prefix, 'model-b@1', 20, 'accepted', fields);
  }
  recordSeries(store, 'infra', 'model-b@1', 2, 'infrastructure-failure');
  recordSeries(store, 'cancel', 'model-b@1', 3, 'cancelled', { attempts: 0 });
  assert.equal(store.compare(selection).reason, 'insufficient-samples');
  store.record(outcome('last-b', 'model-b@1', 'rejected'));
  const ranking = store.compare(selection);
  assert.equal(ranking.preferredModelRevision, 'model-a@1');
  assert.equal(ranking.reason, 'higher-first-pass-acceptance');
  const [a, b] = ranking.candidates;
  assert.deepEqual([a.samples, b.samples, b.infrastructureFailures, b.cancellations], [10, 10, 2, 3]);
  assert.ok(a.interval.lower > b.interval.upper);
  assert.equal(store.compare({ ...selection, modelRevisions: ['model-a@1', 'model-b@3'] }).reason,
    'insufficient-samples');

  recordSeries(store, 'later-b', 'model-b@1', 15, 'accepted');
  const overlap = store.compare(selection);
  assert.equal(overlap.reason, 'overlapping-intervals');
  assert.equal(overlap.preferredModelRevision, null);
});

test('rebuilds comparisons from remaining records when a project is forgotten', (t) => {
  const { store } = fixture(t);
  store.setEnabled(true);
  recordSeries(store, 'same', 'model-a@1', 10, 'accepted');
  recordSeries(store, 'b', 'model-b@1', 10, 'rejected');
  const remaining = store.compare(selection);
  recordSeries(store, 'same', 'model-a@1', 40, 'rejected', { projectId: 'project-2' });
  assert.equal(store.compare(selection).preferredModelRevision, null);
  assert.equal(store.forgetProject('project-2'), 40);
  assert.deepEqual(store.compare(selection), remaining);
  assert.ok(store.inspect().outcomes.every(({ projectId }) => projectId === 'project-1'));
  assert.equal(store.reset(), 20);
  assert.deepEqual(store.inspect(), { enabled: true, chosen: true, outcomes: [] });
});

test('rejects invalid records and does not replace an incompatible store', (t) => {
  const { home, store } = fixture(t);
  store.setEnabled(true);
  assert.throws(() => store.record(outcome('one', 'model-a@1', 'accepted', { attempts: 0 })));
  assert.throws(() => store.record(outcome('one', 'model-a@1', 'accepted', { projectId: '../path' })));
  assert.throws(() => store.record(outcome('one', 'model-a@1', 'accepted', {
    usage: { amount: -1, unit: 'tokens', confidence: 'high' },
  })));
  assert.deepEqual(store.inspect().outcomes, []);

  const alternateHome = join(home, 'alternate');
  const directory = join(alternateHome, '.upshot-learning');
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'outcomes.sqlite'), 'incompatible file');
  assert.throws(() => openLearningStore(alternateHome).setEnabled(true));
});

test('refuses a learning directory redirected to another location', (t) => {
  const { home, store } = fixture(t);
  const target = join(home, 'elsewhere');
  mkdirSync(target);
  symlinkSync(target, join(home, '.upshot-learning'), 'junction');
  assert.throws(() => store.setEnabled(true), /private learning directory/);
  assert.deepEqual(readdirSync(target), []);
});

const provider = 'prov';
function attempt(id, attemptId, state, fields = {}) {
  return {
    id, attemptId, state, modelProvider: provider, modelId: 'gpt-x', actualModelId: 'gpt-x', ...fields,
  };
}
function task(taskId, ledger, fields = {}) {
  return { projectId: 'project-1', taskId, ...work, result: 'accepted', rework: 0, assignments: ledger, ...fields };
}

test('settle stores nothing before opt-in', (t) => {
  const { home, store } = fixture(t);
  assert.deepEqual(store.settle(task('t1', [attempt('t1', 'a1', 'completed')])), { status: 'disabled' });
  assert.deepEqual(readdirSync(home), []);
});

test('an opt-out is persisted and visible from another instance', (t) => {
  const { home, store } = fixture(t);
  assert.deepEqual(store.inspect(), { enabled: false, chosen: false, outcomes: [] });
  store.setEnabled(false);
  const chosen = { enabled: false, chosen: true, outcomes: [] };
  assert.deepEqual(store.inspect(), chosen);
  assert.deepEqual(openLearningStore(home).inspect(), chosen);
  assert.deepEqual(store.settle(task('t1', [attempt('t1', 'a1', 'completed')])), { status: 'disabled' });
  assert.deepEqual(store.inspect(), chosen);
});

test('a retried task settles to one outcome', (t) => {
  const { store } = fixture(t);
  store.setEnabled(true);
  const ledger = [
    attempt('t1', 'a1', 'failed'), attempt('other', 'x1', 'completed'),
    attempt('t1', 'a2', 'completed', { actualModelId: 'gpt-x-high' }),
  ];
  assert.deepEqual(store.settle(task('t1', ledger, { elapsedMs: 5 })), { status: 'recorded' });
  const { outcomes } = store.inspect();
  assert.equal(outcomes.length, 1);
  assert.equal(outcomes[0].attempts, 2);
  assert.equal(outcomes[0].firstPassAccepted, false);
  assert.equal(outcomes[0].modelRevision, 'prov:gpt-x');
  assert.equal(outcomes[0].elapsedMs, 5);
  assert.deepEqual(store.settle(task('t1', ledger)), { status: 'duplicate' });
  assert.throws(() => store.settle(task('t2', [attempt('t2', 'b1', 'started')])), /only after its attempts settle/);
  assert.throws(() => store.settle(task('t3', [attempt('t3', 'c1', 'failed')])), /completed/);
  assert.throws(() => store.settle(task('t3', 'nope')), TypeError);
  assert.deepEqual(store.settle(task('none', [], { result: 'cancelled', attempts: 0 })),
    { status: 'skipped', reason: 'no-attempt' });
});

test('settle skips outcomes it cannot attribute', (t) => {
  const { store } = fixture(t);
  store.setEnabled(true);
  const skip = (fields) => store.settle(task('t1', [attempt('t1', 'a1', 'completed', fields)]));
  assert.deepEqual(skip({ actualModelId: 'gpt-y' }), { status: 'skipped', reason: 'executed-model-differs' });
  assert.deepEqual(skip({ actualModelId: null }), { status: 'skipped', reason: 'executed-model-unknown' });
  assert.deepEqual(skip({ modelProvider: null }), { status: 'skipped', reason: 'model-revision-unknown' });
  assert.deepEqual(store.inspect().outcomes, []);
});

test('derives model revisions and matches dispatched models', () => {
  assert.equal(modelRevision({ modelProvider: 'p', modelId: 'm-1' }), 'p:m-1');
  assert.equal(modelRevision({ modelProvider: 'p', modelId: 'a/b' }), null);
  assert.equal(modelRevision({ modelId: 'm' }), null);
  assert.deepEqual(EFFORT_SUFFIXES, ['minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
  assert.equal(sameDispatchedModel('gpt-x', 'gpt-x-high'), true);
  assert.equal(sameDispatchedModel('gpt-x-low', 'gpt-x'), true);
  assert.equal(sameDispatchedModel('gpt-x', 'gpt-y'), false);
  assert.equal(sameDispatchedModel('gpt-x', null), false);
  assert.equal(sameDispatchedModel('gpt-x', 'gpt-x-turbo'), false);
});

test('settled outcomes drive selection end to end', (t) => {
  const { home, store } = fixture(t);
  store.setEnabled(true);
  const good = { modelProvider: provider, modelId: 'good' };
  const bad = { modelProvider: provider, modelId: 'bad' };
  for (let index = 0; index < 10; index += 1) {
    for (const [model, result] of [[good, 'accepted'], [bad, 'rejected']]) {
      const id = `${model.modelId}-${index}`;
      const ledger = [{ ...attempt(id, `${id}-1`, 'completed', { ...model, actualModelId: model.modelId }) }];
      assert.equal(store.settle(task(id, ledger, { result })).status, 'recorded');
    }
  }
  const revisions = [modelRevision(good), modelRevision(bad)];
  const comparison = store.compare({ ...work, modelRevisions: revisions });
  assert.equal(comparison.preferredModelRevision, revisions[0]);
  assert.equal(comparison.reason, 'higher-first-pass-acceptance');

  const hour = 3_600_000;
  const now = Date.UTC(2026, 11, 15, 12);
  const route = (routeId, model) => ({
    routeId, modelRevision: modelRevision(model), harness: 'worker-host', providerInstance: 'instance',
    subscriptionId: routeId, modelId: model.modelId,
    discovery: { listed: true, enabled: true, dispatchSupported: true },
    capabilities: { edit: true, continue: true }, cost: { kind: 'included' },
    profile: { quality: 1, default: false }, poolIds: [routeId],
    estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: 'percent' }],
  });
  const ids = ['z-good', 'a-bad'];
  const result = selectAssignment({
    task: { authorized: true, ...work, requiredCapabilities: ['edit', 'continue'], bounded: true },
    candidates: [route(ids[0], good), route(ids[1], bad)],
    capacity: { now, maxAgeMs: hour, pools: ids.map((id) => ({ id, windows: ['weekly'] })),
      observations: ids.map((poolId) => ({ poolId, window: 'weekly', source: 'telemetry', remaining: 20,
        observedAt: now - 1000, resetAt: now + 5 * hour, unit: 'percent' })) },
    learningHome: home,
  });
  assert.equal(result.routeId, 'z-good');
  assert.equal(result.decisive.code, 'comparable-history');
});
