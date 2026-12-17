import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir as systemTempDirectory } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(root, 'tools', 'upshot.mjs');
const USAGE = 'learning on | off | inspect | reset | forget <project-id>';

async function fixture(t) {
  const { runLearning } = await import('../tools/routing/learning-cli.mjs');
  const { openLearningStore } = await import('../tools/routing/learning.mjs');
  const home = mkdtempSync(join(systemTempDirectory(), 'upshot-learning-cli-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const seed = (projectId, taskId) => openLearningStore(home).record({
    projectId, taskId, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
    modelRevision: 'p:m', result: 'accepted', attempts: 1, rework: 0,
  });
  const setting = () => JSON.parse(runLearning(['inspect'], home).stdout).setting;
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
  assert.equal(JSON.parse(runLearning(['inspect'], home).stdout).outcomes.length, 3);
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
