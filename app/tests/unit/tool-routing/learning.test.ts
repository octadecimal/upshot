import { z } from "zod";
import { present } from "../present.ts";
import { describe, test } from "node:test";
import { selectAssignment, EFFORT_SUFFIXES, modelRevision, openLearningStore, sameDispatchedModel } from "../../../server/routing/index.ts";
import { join, resolve } from "node:path";
import { tmpdir as systemTempDirectory } from "node:os";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";

void describe("routing learning", () => {
  const work = { role: 'worker', taskClass: 'implementation', difficulty: 'routine' };
  const selection = { ...work, modelRevisions: ['model-a@1', 'model-b@1'] };

  function fixture(t: test.TestContext) {
    const home = mkdtempSync(join(systemTempDirectory(), 'upshot-learning-'));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    return { home, store: openLearningStore(home) };
  }

  function outcome(taskId: string, modelRevision: string, result = 'accepted', fields = {}) {
    return {
      ...work, projectId: 'project-1', taskId, modelRevision, result,
      attempts: 1, rework: 0, ...fields,
    };
  }

  function recordSeries(store: ReturnType<typeof openLearningStore>, prefix: string, model: string, count: number, result: string, fields?: Record<string, unknown>) {
    for (let index = 0; index < count; index += 1) {
      assert.equal(store.record(outcome(`${prefix}-${String(index)}`, model, result, fields)), 'recorded');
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
    assert.deepEqual(present(saved).usage, { amount: 125, unit: 'tokens', confidence: 'high' });
    assert.equal(present(saved).elapsedMs, 8000);
    assert.equal(present(saved).attempts, 3);
    assert.equal(present(saved).rework, 2);
    assert.equal(Object.hasOwn(present(saved), 'prompt'), false);
    const database = readFileSync(join(home, '.upshot-learning', 'outcomes.sqlite'));
    assert.equal(database.includes('private-prompt-canary'), false);
    assert.deepEqual(store.compare(selection).candidates.map(({ samples, firstPassAccepted }) =>
      [samples, firstPassAccepted]), [[1, 0], [0, 0]]);
    assert.equal(store.correct(corrected), true);
    assert.equal(store.correct(outcome('missing', 'model-a@1')), false);
    assert.equal(store.record(first), 'duplicate');
    assert.deepEqual(store.inspect().outcomes, [{ ...corrected, firstPassAccepted: false }]);
  });

  test('correction reports the original errors for null or missing outcomes and usage', (t) => {
    const { store } = fixture(t);
    for (const input of [null, undefined]) {
      assert.throws(() => store.correct(input), {
        name: 'TypeError',
        message: `Cannot destructure property 'result' of 'input' as it is ${String(input)}.`,
      });
    }
    assert.throws(() => store.correct(outcome('one', 'model-a@1', 'accepted', { usage: null })), {
      name: 'TypeError',
      message: "Cannot destructure property 'amount' of 'object null' as it is null.",
    });
  });

  test('ranks only statistically distinguishable, comparable terminal work', (t) => {
    const { store } = fixture(t);
    store.setEnabled(true);
    recordSeries(store, 'a', 'model-a@1', 10, 'accepted');
    recordSeries(store, 'b', 'model-b@1', 9, 'rejected');
    const unrelated: [string, Record<string, unknown>][] = [
      ['hard', { difficulty: 'difficult' }],
      ['review', { role: 'reviewer' }],
      ['design', { taskClass: 'design' }],
      ['next-model', { modelRevision: 'model-b@2' }],
    ];
    for (const [prefix, fields] of unrelated) {
      recordSeries(store, present(prefix), 'model-b@1', 20, 'accepted', fields);
    }
    recordSeries(store, 'infra', 'model-b@1', 2, 'infrastructure-failure');
    recordSeries(store, 'cancel', 'model-b@1', 3, 'cancelled', { attempts: 0 });
    assert.equal(store.compare(selection).reason, 'insufficient-samples');
    store.record(outcome('last-b', 'model-b@1', 'rejected'));
    const ranking = store.compare(selection);
    assert.equal(ranking.preferredModelRevision, 'model-a@1');
    assert.equal(ranking.reason, 'higher-first-pass-acceptance');
    const [a, b] = ranking.candidates;
    assert.deepEqual([present(a).samples, present(b).samples, present(b).infrastructureFailures, present(b).cancellations], [10, 10, 2, 3]);
    assert.ok(present(present(a).interval).lower > present(present(b).interval).upper);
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
  function attempt(id: string, attemptId: string, state: string, fields = {}) {
    return {
      id, attemptId, state, modelProvider: provider, modelId: 'gpt-x', actualModelId: 'gpt-x', ...fields,
    };
  }
  function task(taskId: string, ledger: unknown, fields = {}) {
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
    assert.equal(present(outcomes[0]).attempts, 2);
    assert.equal(present(outcomes[0]).firstPassAccepted, false);
    assert.equal(present(outcomes[0]).modelRevision, 'prov:gpt-x');
    assert.equal(present(outcomes[0]).elapsedMs, 5);
    assert.deepEqual(store.settle(task('t1', ledger)), { status: 'duplicate' });
    assert.throws(() => store.settle(task('t2', [attempt('t2', 'b1', 'started')])), /only after its attempts settle/);
    assert.throws(() => store.settle(task('t3', [attempt('t3', 'c1', 'failed')])), /completed/);
    assert.throws(() => store.settle(task('t3', 'nope')), TypeError);
    assert.deepEqual(store.settle(task('none', [], { result: 'cancelled', attempts: 0 })),
      { status: 'skipped', reason: 'no-attempt' });
  });

  test('settlement retains the error for null entries and skips unrelated primitive entries', (t) => {
    const { store } = fixture(t);
    assert.throws(() => store.settle(task('t1', [null])), {
      name: 'TypeError',
      message: "Cannot read properties of null (reading 'id')",
    });
    for (const value of [false, 37, 'wrong']) {
      assert.deepEqual(store.settle(task('t1', [value, attempt('t1', 'a1', 'completed')])), { status: 'disabled' });
    }
  });

  test('settle skips outcomes it cannot attribute', (t) => {
    const { store } = fixture(t);
    store.setEnabled(true);
    const skip = (fields: Record<string, unknown>) => store.settle(task('t1', [attempt('t1', 'a1', 'completed', fields)]));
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
      const histories: [typeof good, string][] = [[good, 'accepted'], [bad, 'rejected']];
      for (const [model, result] of histories) {
        const id = `${present(model).modelId}-${String(index)}`;
        const ledger = [{ ...attempt(id, `${id}-1`, 'completed', { ...model, actualModelId: present(model).modelId }) }];
        assert.equal(store.settle(task(id, ledger, { result })).status, 'recorded');
      }
    }
    const revisions = [modelRevision(good), modelRevision(bad)];
    const comparison = store.compare({ ...work, modelRevisions: revisions });
    assert.equal(comparison.preferredModelRevision, revisions[0]);
    assert.equal(comparison.reason, 'higher-first-pass-acceptance');

    const hour = 3_600_000;
    const now = Date.UTC(2026, 11, 15, 12);
    const route = (routeId: string, model: typeof good) => ({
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
      candidates: [route(present(ids[0]), good), route(present(ids[1]), bad)],
      capacity: { now, maxAgeMs: hour, pools: ids.map((id) => ({ id, windows: ['weekly'] })),
        observations: ids.map((poolId) => ({ poolId, window: 'weekly', source: 'telemetry', remaining: 20,
          observedAt: now - 1000, resetAt: now + 5 * hour, unit: 'percent' })) },
      learningHome: home,
    });
    assert.equal(result.routeId, 'z-good');
    assert.equal(result.decisive.code, 'comparable-history');
  });
});

void describe("learning cli", () => {
  const root = resolve(import.meta.dirname, '../../../..');
  const bin = join(root, 'tools', 'upshot.mjs');
  const USAGE = 'learning on | off | inspect | reset | forget <project-id>';

  async function fixture(t: test.TestContext) {
    const { runLearning } = await import('../../../server/routing/index.ts');
    const { openLearningStore } = await import('../../../server/routing/index.ts');
    const home = mkdtempSync(join(systemTempDirectory(), 'upshot-learning-cli-'));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    const seed = (projectId: string, taskId: string) => openLearningStore(home).record({
      projectId, taskId, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
      modelRevision: 'p:m', result: 'accepted', attempts: 1, rework: 0,
    });
    const setting = () => z.object({ setting: z.string() }).parse(JSON.parse(runLearning(['inspect'], home).stdout)).setting;
    return { home, runLearning, seed, setting };
  }

  test('the setting moves between not-chosen, off and on', async (t) => {
    const { home, runLearning, setting } = await fixture(t);
    assert.equal(setting(), 'not-chosen');
    assert.deepEqual(runLearning(['off'], home), {
      code: 0, stderr: '',
      stdout: 'Local routing learning is off. Saved outcomes are kept until you run: learning reset',
    });
    assert.equal(setting(), 'off');
    assert.deepEqual(runLearning(['on'], home),
      { code: 0, stderr: '', stdout: 'Local routing learning is on.' });
    assert.equal(setting(), 'on');
  });

  test('reset and forget report counts', async (t) => {
    const { home, runLearning, seed } = await fixture(t);
    runLearning(['on'], home);
    seed('proj-a', 't1');
    seed('proj-a', 't2');
    seed('proj-b', 't3');
    assert.equal(z.object({ outcomes: z.array(z.unknown()) }).parse(JSON.parse(runLearning(['inspect'], home).stdout)).outcomes.length, 3);
    assert.equal(runLearning(['forget', 'proj-a'], home).stdout, 'Deleted 2 saved outcomes for that project.');
    assert.equal(runLearning(['forget', 'proj-b'], home).stdout, 'Deleted 1 saved outcome for that project.');
    seed('proj-c', 't4');
    assert.equal(runLearning(['reset'], home).stdout, 'Deleted 1 saved outcome.');
    assert.equal(runLearning(['reset'], home).stdout, 'Deleted 0 saved outcomes.');
  });

  test('usage mistakes return code 2 and store errors return code 1', async (t) => {
    const { home, runLearning } = await fixture(t);
    for (const args of [[], ['bogus'], ['on', 'extra'], ['forget'], ['reset', 'x'], ['inspect', 'x']]) {
      const result = runLearning(args, home);
      assert.equal(result.code, 2);
      assert.equal(result.stdout, '');
      assert.ok(result.stderr.includes(USAGE), result.stderr);
    }
    const failure = runLearning(['forget', '../bad'], home);
    assert.equal(failure.code, 1);
    assert.match(failure.stderr, /identifier/);
  });

  test('the command is wired into upshot.mjs without loading sqlite for other commands', () => {
    const usage = spawnSync(process.execPath, [bin, 'learning'], { cwd: root, encoding: 'utf8' });
    assert.equal(usage.status, 2);
    assert.ok(usage.stderr.includes(USAGE), usage.stderr);
    const plans = spawnSync(process.execPath, [bin, 'plans', 'check'], { cwd: root, encoding: 'utf8' });
    assert.equal(plans.status, 0, plans.stderr);
    assert.doesNotMatch(plans.stderr, /ExperimentalWarning|SQLite/);
  });
});
