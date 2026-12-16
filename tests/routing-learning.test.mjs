import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir as systemTempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openLearningStore } from '../tools/routing/learning.mjs';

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
  assert.deepEqual(other.inspect(), { enabled: true, outcomes: [saved] });
  other.setEnabled(false);
  assert.equal(store.record(outcome('two', 'model-a@1')), 'disabled');
  assert.deepEqual(store.compare(selection), {
    preferredModelRevision: null, reason: 'disabled', candidates: [],
  });
  assert.deepEqual(store.inspect(), { enabled: false, outcomes: [saved] });
  assert.equal(store.reset(), 1);
  assert.deepEqual(other.inspect(), { enabled: false, outcomes: [] });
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
  assert.deepEqual(store.inspect(), { enabled: true, outcomes: [] });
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
