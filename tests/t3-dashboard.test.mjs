import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { publishObservation } from '../tools/dashboard/observations.mjs';
import { openRegistry } from '../tools/dashboard/registry.mjs';
import { buildDashboardSnapshot } from '../tools/dashboard/snapshot.mjs';
import { codexCapacity } from '../tools/dashboard/codex-capacity.mjs';
import { reconcileT3Observations } from '../tools/dashboard/t3-reconciliation.mjs';

const now = Date.parse('2026-12-16T08:00:00Z');
const checked = now - 1000;
const stale = now - 3_600_000;
const stamp = time => new Date(time).toISOString();

function setup(t) {
  const dir = mkdtempSync(join(temporaryDirectory(), 'upshot-t3-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'ignore' });
  const root = join(dir, 'root');
  const unrelated = join(dir, 'unrelated');
  const linked = join(dir, 'linked');
  for (const path of [root, unrelated]) {
    mkdirSync(path);
    git(path, 'init');
  }
  git(root, '-c', 'user.name=Tests', '-c', 'user.email=tests@example.test',
    'commit', '--allow-empty', '-m', 'Initial');
  git(root, 'worktree', 'add', '--detach', linked);
  const registry = openRegistry(dir);
  const entry = registry.register(root, 'Atlas demo');
  return { registry, entry, root, linked, unrelated };
}

function fixture(root, linked) {
  const binding = { id: 'task-a', attemptId: 'attempt-a', coordinatorThreadId: 'coordinator',
    childThreadId: 'worker', childRunId: 'worker-run', sliceRef: 'demo/1' };
  const coordinator = { threadId: 'coordinator', projectId: 't3-project', worktreePath: root,
    pendingBackgroundTasks: [{ kind: 'subagent', childThreadId: 'worker' }] };
  const worker = { threadId: 'worker', projectId: 't3-project', worktreePath: linked,
    parentThreadId: 'coordinator', relationshipToParent: 'subagent', activeRunId: 'worker-run',
    latestRunId: 'worker-run', status: 'running', title: 'Private thread title' };
  const run = { runId: 'worker-run', status: 'running', model: 'Demo', executedModel: 'Demo-worker',
    requestedAt: stamp(now - 4000), startedAt: stamp(now - 3000), completedAt: null };
  const input = { version: 1, bindings: [binding], projects: [{ id: 't3-project', workspaceRoot: root }],
    reads: [{ thread: coordinator, recentRuns: [], checkedAt: checked },
      { thread: worker, recentRuns: [run], checkedAt: checked, items: [{ text: 'Private prompt' }] }] };
  return { input, binding, worker, coordinator, run };
}

test('a linked worker updates the same published attempt without counting its coordinator', t => {
  const { registry, entry, root, linked } = setup(t);
  const { input, worker } = fixture(root, linked);
  worker.worktreePath = null;
  input.projects[0].workspaceRoot = linked;
  publishObservation(registry, {
    version: 1, projectId: entry.id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    observedAt: stale, assignments: [
      { id: 'task-a', attemptId: 'attempt-a', state: 'started', poolIds: ['demo-pool'], title: 'Worker' },
      { id: 'task-b', attemptId: 'unchecked', state: 'started' },
    ],
  }, now);
  const evidence = reconcileT3Observations(registry, input, now);
  const [project] = evidence.projects;
  assert.equal(project.assignmentsComplete, false);
  assert.deepEqual(project.assignments.map(row => [row.attemptId, row.observedAt]),
    [['attempt-a', checked], ['unchecked', stale]]);
  assert.deepEqual(project.assignments[0].poolIds, ['demo-pool']);
  assert.equal(project.assignments[0].actualModelId, 'Demo-worker');
  assert.doesNotMatch(JSON.stringify(evidence), /Private|worker-run|coordinator/);
  evidence.capacity = {
    maxAgeMs: 3_600_000,
    pools: [{ id: 'demo-pool', windows: ['daily'] }],
    observations: [{ poolId: 'demo-pool', window: 'daily', remaining: 37, unit: '%',
      source: 'telemetry', observedAt: now }],
  };
  const snapshot = buildDashboardSnapshot([entry], evidence, undefined, now);
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 1 });
  assert.equal(snapshot.pools[0].remaining, 37);
});

test('unregistered Git identity, ambiguous ownership and unbound runs stay unknown', t => {
  const { registry, entry, root, linked, unrelated } = setup(t);
  const valid = fixture(root, linked);
  valid.input.bindings.push({ ...valid.binding });
  assert.equal(reconcileT3Observations(registry, valid.input, now).projects[0].assignments.length, 1);
  const fixtures = [
    ({ worker }) => { worker.worktreePath = unrelated; },
    ({ input, binding }) => input.bindings.push({ ...binding, attemptId: 'different-attempt' }),
    ({ input, binding }) => input.bindings.push({ ...binding, coordinatorThreadId: 'other-owner' }),
    ({ worker }) => { worker.activeRunId = 'different-run'; },
    ({ worker }) => { worker.delegatedFrom = { threadId: 'coordinator', environmentId: 'remote' }; },
    ({ input }) => { input.bindings = []; },
    ({ worker, coordinator }) => {
      worker.relationshipToParent = 'fork';
      coordinator.pendingBackgroundTasks = [];
    },
    ({ input }) => { input.reads[1].checkedAt = stale; },
    ({ worker }) => { worker.worktreePath = join(linked, 'missing'); },
  ];
  for (const change of fixtures) {
    const data = fixture(root, linked);
    change(data);
    const evidence = reconcileT3Observations(registry, data.input, now);
    assert.deepEqual(evidence.projects, []);
    assert.deepEqual(buildDashboardSnapshot([entry], evidence, undefined, now).activeCount,
      { coverage: 'incomplete', verified: 0 });
  }
  registry.register(linked, 'Duplicate registration');
  assert.deepEqual(reconcileT3Observations(registry, fixture(root, linked).input, now).projects, []);
});

test('a confirmed terminal run settles only its matching attempt and replay cannot revive it', t => {
  const { registry, entry, root, linked } = setup(t);
  const { input, worker, run } = fixture(root, linked);
  worker.status = run.status = 'completed';
  worker.activeRunId = null;
  run.completedAt = stamp(checked);
  const evidence = reconcileT3Observations(registry, input, now);
  const [observed] = evidence.projects[0].assignments;
  assert.equal(observed.state, 'completed');
  assert.equal(observed.endedAt, checked);
  publishObservation(registry, {
    version: 1, projectId: entry.id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    observedAt: checked, assignments: [observed],
  }, now);
  const replay = reconcileT3Observations(registry, fixture(root, linked).input, now);
  assert.equal(replay.projects[0].assignments[0].state, 'completed');
});

test('attempt IDs are scoped to each registered Git project', t => {
  const { registry, root, linked, unrelated } = setup(t);
  registry.register(unrelated, 'Orchard demo');
  const { input } = fixture(root, linked);
  const second = fixture(unrelated, unrelated);
  second.binding.coordinatorThreadId = second.coordinator.threadId = second.worker.parentThreadId = 'other-owner';
  second.binding.childThreadId = second.worker.threadId = 'other-worker';
  input.bindings.push(...second.input.bindings);
  input.reads.push(...second.input.reads);
  const evidence = reconcileT3Observations(registry, input, now);
  assert.deepEqual(evidence.projects.map(project => project.assignments.length), [1, 1]);
});

test('a late host observation of an older attempt cannot replace a published retry', t => {
  const { registry, entry, root, linked } = setup(t);
  const { input } = fixture(root, linked);
  publishObservation(registry, {
    version: 1, projectId: entry.id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    observedAt: checked - 1, assignments: [{ id: 'task-a', attemptId: 'retry', state: 'completed' }],
  }, now);
  const evidence = reconcileT3Observations(registry, input, now);
  assert.deepEqual(evidence.projects[0].assignments.map(row => row.attemptId), ['attempt-a', 'retry']);
  assert.deepEqual(buildDashboardSnapshot([entry], evidence, undefined, now).activeCount,
    { coverage: 'incomplete', verified: 0 });
});

test('reconciled T3 work combines with Codex capacity in one snapshot', t => {
  const { registry, entry, root, linked } = setup(t);
  const { input } = fixture(root, linked);
  const pool = 'codex-chatgpt:demo:codex';
  publishObservation(registry, {
    version: 1, projectId: entry.id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    observedAt: stale, assignments: [{ id: 'task-a', attemptId: 'attempt-a', state: 'started', poolIds: [pool] }],
  }, now);
  const evidence = reconcileT3Observations(registry, input, now);
  const capacity = codexCapacity({
    version: 1, subscription: 'demo', observedAt: checked,
    result: {
      rateLimitsByLimitId: {
        codex: { limitId: 'codex', primary: { usedPercent: 25, windowDurationMins: 300, resetsAt: Math.floor(now / 1000) + 3600 } },
        codex_extra: { limitId: 'codex_extra' },
      },
    },
  }, now);
  evidence.capacity = capacity;
  evidence.workspacePoolIds = capacity.pools.map(item => item.id);
  const snapshot = buildDashboardSnapshot([entry], evidence, undefined, now);
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 1 });
  assert.equal(snapshot.projects[0].tasks[0].subscription, 'Codex ChatGPT');
  assert.deepEqual(snapshot.pools.map(row => [row.groupId, row.remaining]), [
    [pool, 75],
    ['codex-chatgpt:demo:codex_extra', null],
  ]);
});
