import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { buildDashboardSnapshot, openRegistry, publishObservation, publishT3Sessions, readObservations, reconcileT3Observations } from '../../server/library/index.ts';
import { codexCapacity } from '../../server/routing/index.ts';

interface Thread {
  threadId: string;
  projectId?: string;
  worktreePath?: string | null;
  parentThreadId?: string;
  relationshipToParent?: string;
  activeRunId?: string | null;
  latestRunId?: string;
  status?: string;
  title?: string;
  environmentId?: string;
  delegatedFrom?: { threadId: string; environmentId: string };
  pendingBackgroundTasks?: { kind: string; childThreadId: string }[];
}
interface Run {
  runId: string;
  status: string;
  requestedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  model?: string;
  executedModel?: string;
}
interface Read {
  thread: Thread;
  recentRuns: Run[];
  checkedAt: number;
  items?: { text: string }[];
  environmentId?: string;
}

function present<T>(item: T | undefined): T {
  assert.notEqual(item, undefined);
  if (item === undefined) throw new Error('Expected a fixture row.');
  return item;
}

const now = Date.parse('2026-12-16T08:00:00Z');
const checked = now - 1000;
const stale = now - 3_600_000;
const stamp = (time: number) => new Date(time).toISOString();

function setup(t: TestContext) {
  const dir = mkdtempSync(join(temporaryDirectory(), 'upshot-t3-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (root: string, ...args: string[]) => execFileSync('git', ['-C', root, ...args], { stdio: 'ignore' });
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

function fixture(root: string, linked: string) {
  const binding = { id: 'task-a', attemptId: 'attempt-a', coordinatorThreadId: 'coordinator',
    childThreadId: 'worker', childRunId: 'worker-run', sliceRef: 'demo/1' };
  const coordinator: Thread = { threadId: 'coordinator', projectId: 't3-project', worktreePath: root,
    pendingBackgroundTasks: [{ kind: 'subagent', childThreadId: 'worker' }] };
  const worker: Thread = { threadId: 'worker', projectId: 't3-project', worktreePath: linked,
    parentThreadId: 'coordinator', relationshipToParent: 'subagent', activeRunId: 'worker-run',
    latestRunId: 'worker-run', status: 'running', title: 'Private thread title' };
  const run: Run = { runId: 'worker-run', status: 'running', model: 'Demo', executedModel: 'Demo-worker',
    requestedAt: stamp(now - 4000), startedAt: stamp(now - 3000), completedAt: null };
  const reads: Read[] = [{ thread: coordinator, recentRuns: [], checkedAt: checked },
    { thread: worker, recentRuns: [run], checkedAt: checked, items: [{ text: 'Private prompt' }] }];
  const input = { version: 1, bindings: [binding], projects: [{ id: 't3-project', workspaceRoot: root }],
    reads };
  return { input, binding, worker, coordinator, run };
}

test('a fresh exact child status read supplies proof when the list has omitted the child', t => {
  const { registry, root, linked } = setup(t);
  const { input, coordinator, worker, run } = fixture(root, linked);
  Object.assign(coordinator, { status: 'waiting', latestRunId: 'parent-attempt', activeRunId: 'parent-attempt' });
  const evidence = { ...input, environmentId: 'fixture-machine' };
  const verified = () => reconcileT3Observations(registry, evidence, now).projects[0]?.assignments[0]?.verifiedChild;
  assert.match(verified() ?? '', /^[a-f0-9]{64}$/);
  worker.status = run.status = 'waiting';
  assert.equal(verified(), undefined);
  worker.status = run.status = 'running';
  present(input.reads[1]).checkedAt = now - 60_000;
  assert.equal(verified(), undefined);
  present(input.reads[1]).checkedAt = checked;
  delete worker.relationshipToParent;
  assert.equal(verified(), undefined, 'pending child list does not prove a relationship');
});

test('a linked worker updates the same published attempt without counting its coordinator', t => {
  const { registry, entry, root, linked } = setup(t);
  const { input, worker } = fixture(root, linked);
  worker.worktreePath = null;
  present(input.projects[0]).workspaceRoot = linked;
  publishObservation(registry, {
    version: 1, projectId: entry.id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    observedAt: stale, assignments: [
      { id: 'task-a', attemptId: 'attempt-a', state: 'started', poolIds: ['demo-pool'], title: 'Worker' },
      { id: 'task-b', attemptId: 'unchecked', state: 'started' },
    ],
  }, now);
  const evidence = reconcileT3Observations(registry, input, now);
  const project = present(evidence.projects[0]);
  assert.equal(project.assignmentsComplete, false);
  assert.deepEqual(project.assignments.map(row => [row.attemptId, row.observedAt]),
    [['attempt-a', checked], ['unchecked', stale]]);
  assert.deepEqual(present(project.assignments[0]).poolIds, ['demo-pool']);
  assert.equal(present(project.assignments[0]).actualModelId, 'Demo-worker');
  assert.doesNotMatch(JSON.stringify(evidence), /Private|worker-run|coordinator/);
  const capacity = {
    maxAgeMs: 3_600_000,
    pools: [{ id: 'demo-pool', windows: ['daily'] }],
    observations: [{ poolId: 'demo-pool', window: 'daily', remaining: 37, unit: '%',
      source: 'telemetry', observedAt: now }],
  };
  const snapshot = buildDashboardSnapshot([entry], { ...evidence, capacity }, undefined, now);
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 1 });
  assert.equal(present(snapshot.pools[0]).remaining, 37);
});

test('unregistered Git identity, ambiguous ownership and unbound runs stay unknown', t => {
  const { registry, entry, root, linked, unrelated } = setup(t);
  const valid = fixture(root, linked);
  valid.input.bindings.push({ ...valid.binding });
  assert.equal(present(reconcileT3Observations(registry, valid.input, now).projects[0]).assignments.length, 1);
  const fixtures: ((value: ReturnType<typeof fixture>) => void)[] = [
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
    ({ input }) => { present(input.reads[1]).checkedAt = stale; },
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
  const observed = present(present(evidence.projects[0]).assignments[0]);
  assert.equal(observed.state, 'completed');
  assert.equal(observed.endedAt, checked);
  publishObservation(registry, {
    version: 1, projectId: entry.id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    observedAt: checked, assignments: [observed],
  }, now);
  const replay = reconcileT3Observations(registry, fixture(root, linked).input, now);
  assert.equal(present(present(replay.projects[0]).assignments[0]).state, 'completed');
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
  assert.deepEqual(present(evidence.projects[0]).assignments.map(row => row.attemptId), ['attempt-a', 'retry']);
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
  const snapshot = buildDashboardSnapshot([entry], {
    ...evidence, capacity, workspacePoolIds: capacity.pools.map(item => item.id),
  }, undefined, now);
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 1 });
  assert.equal(present(present(snapshot.projects[0]).tasks[0]).subscription, 'Codex ChatGPT');
  assert.deepEqual(snapshot.pools.map(row => [row.groupId, row.remaining]), [
    [pool, 75],
    ['codex-chatgpt:demo:codex_extra', null],
  ]);
});

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

test('default reconcileT3Observations stays bound-only and read-only while attaching sessionKey and linked worktreeKey', t => {
  const { registry, root, linked } = setup(t);
  const { input } = fixture(root, linked);
  input.reads.push({
    thread: {
      threadId: 'unbound-thread', projectId: 't3-project', worktreePath: root,
      activeRunId: 'unbound-run', latestRunId: 'unbound-run', status: 'running',
      title: 'Secret ad-hoc title',
    },
    recentRuns: [{
      runId: 'unbound-run', status: 'running', model: 'Demo', executedModel: 'Demo-fast',
      requestedAt: stamp(now - 5000), startedAt: stamp(now - 4000), completedAt: null,
    }],
    checkedAt: checked,
  });

  const evidence = reconcileT3Observations(registry, input, now);
  assert.equal(evidence.projects.length, 1);
  assert.equal(present(evidence.projects[0]).assignments.length, 1);
  const bound = present(present(evidence.projects[0]).assignments[0]);
  assert.equal(bound.id, 'task-a');
  assert.equal(bound.sessionKey, sha256('t3:worker'));
  assert.equal(bound.t3AttemptId, 't3-' + sha256('t3:worker:worker-run').slice(0, 24));
  assert.equal(bound.worktreeKey, sha256(realpathSync.native(linked)));
  assert.equal(existsSync(join(registry.store, 'observations')), false, 'default reconcile must write zero files');

  // Bound worker in Git primary checkout gets sessionKey but omits worktreeKey.
  const primary = fixture(root, root);
  const primaryEvidence = reconcileT3Observations(registry, primary.input, now);
  assert.equal(present(present(primaryEvidence.projects[0]).assignments[0]).sessionKey, sha256('t3:worker'));
  assert.equal(present(present(primaryEvidence.projects[0]).assignments[0]).worktreeKey, undefined);
});

test('reconcileT3Observations with includeUnbound emits active and terminal ad-hoc sessions without disk writes or privacy leaks', t => {
  const { registry, entry, root, linked, unrelated } = setup(t);
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const rootBranch = git(root, 'symbolic-ref', '--quiet', '--short', 'HEAD').trim();
  const branchWt = join(root, '..', 'branch-wt');
  git(root, 'worktree', 'add', '-b', 'feat/ad-hoc-ui', branchWt);

  const primaryThread = {
    threadId: 'adhoc-primary', projectId: 't3-project', worktreePath: null,
    activeRunId: 'run-p1', latestRunId: 'run-p1', status: 'running',
    title: 'SENSITIVE_TITLE_PRIMARY with prompt leak',
  };
  const linkedDetachedThread = {
    threadId: 'adhoc-detached-wt', projectId: 't3-project', worktreePath: linked,
    activeRunId: null, latestRunId: 'run-l1', status: 'completed',
    title: 'SENSITIVE_TITLE_LINKED',
  };
  const linkedBranchThread = {
    threadId: 'adhoc-branch-wt', projectId: 't3-project', worktreePath: branchWt,
    activeRunId: 'run-b1', latestRunId: 'run-b1', status: 'preparing',
    title: 'SENSITIVE_TITLE_BRANCH',
  };
  const input = {
    version: 1,
    environmentId: 'env-local',
    bindings: [],
    projects: [{ id: 't3-project', workspaceRoot: root, environmentId: 'env-local' }],
    reads: [
      {
        thread: primaryThread,
        recentRuns: [{
          runId: 'run-p1', status: 'running', model: 'ModelA', executedModel: 'ModelA-exec',
          requestedAt: stamp(now - 9000), startedAt: stamp(now - 8000), completedAt: null,
        }],
        checkedAt: now - 2000,
        items: [{ text: 'SENSITIVE_PROMPT_TEXT' }],
      },
      {
        thread: linkedDetachedThread,
        recentRuns: [{
          runId: 'run-l1', status: 'completed', model: 'ModelB', executedModel: 'ModelB-exec',
          requestedAt: stamp(now - 7000), startedAt: stamp(now - 6000), completedAt: stamp(now - 3000),
        }],
        checkedAt: now - 1500,
      },
      {
        thread: linkedBranchThread,
        recentRuns: [{
          runId: 'run-b1', status: 'preparing', model: 'ModelC',
          requestedAt: stamp(now - 4000), startedAt: null, completedAt: null,
        }],
        checkedAt: now - 1000,
      },
      // Skipped cases: stale, future, remote environment, unregistered repo, UNC path, missing path.
      {
        thread: { threadId: 'stale-t', projectId: 't3-project', worktreePath: root, activeRunId: 'r', latestRunId: 'r', status: 'running' },
        recentRuns: [{ runId: 'r', status: 'running', requestedAt: stamp(stale - 1000), startedAt: stamp(stale - 500), completedAt: null }],
        checkedAt: stale,
      },
      {
        thread: { threadId: 'future-t', projectId: 't3-project', worktreePath: root, activeRunId: 'r', latestRunId: 'r', status: 'running' },
        recentRuns: [{ runId: 'r', status: 'running', requestedAt: stamp(now - 1000), startedAt: stamp(now - 500), completedAt: null }],
        checkedAt: now + 1,
      },
      {
        thread: {
          threadId: 'remote-t', projectId: 't3-project', worktreePath: root,
          environmentId: 'env-remote', activeRunId: 'r', latestRunId: 'r', status: 'running',
        },
        recentRuns: [{ runId: 'r', status: 'running', requestedAt: stamp(now - 1000), startedAt: stamp(now - 500), completedAt: null }],
        checkedAt: checked,
      },
      {
        thread: { threadId: 'unreg-t', projectId: 't3-other', worktreePath: unrelated, activeRunId: 'r', latestRunId: 'r', status: 'running' },
        recentRuns: [{ runId: 'r', status: 'running', requestedAt: stamp(now - 1000), startedAt: stamp(now - 500), completedAt: null }],
        checkedAt: checked,
      },
      {
        thread: { threadId: 'unc-t', projectId: 't3-other', worktreePath: '\\\\server\\share\\repo', activeRunId: 'r', latestRunId: 'r', status: 'running' },
        recentRuns: [{ runId: 'r', status: 'running', requestedAt: stamp(now - 1000), startedAt: stamp(now - 500), completedAt: null }],
        checkedAt: checked,
      },
      {
        thread: { threadId: 'missing-t', projectId: 't3-other', worktreePath: join(root, 'does-not-exist'), activeRunId: 'r', latestRunId: 'r', status: 'running' },
        recentRuns: [{ runId: 'r', status: 'running', requestedAt: stamp(now - 1000), startedAt: stamp(now - 500), completedAt: null }],
        checkedAt: checked,
      },
    ],
  };

  const evidence = reconcileT3Observations(registry, input, now, { includeUnbound: true });
  assert.equal(existsSync(join(registry.store, 'observations')), false, 'includeUnbound overlay must write zero files');
  assert.equal(evidence.projects.length, 1);
  const byId = new Map(present(evidence.projects[0]).assignments.map(a => [a.id, a]));
  assert.equal(byId.size, 3);

  const primaryRec = present(byId.get('t3-' + sha256('t3:adhoc-primary').slice(0, 16)));
  assert.equal(primaryRec.attemptId, 't3-' + sha256('t3:adhoc-primary:run-p1').slice(0, 24));
  assert.equal(primaryRec.kind, 'session');
  assert.equal(primaryRec.source, 't3');
  assert.equal(primaryRec.state, 'started');
  assert.equal(primaryRec.observedAt, now - 2000);
  assert.equal(primaryRec.firstObservedAt, now - 9000);
  assert.equal(primaryRec.sequence, 1);
  assert.equal(primaryRec.sessionKey, sha256('t3:adhoc-primary'));
  assert.equal(primaryRec.worktreeKey, undefined);
  assert.equal(primaryRec.harness, 'T3');
  assert.equal(primaryRec.modelId, 'ModelA');
  assert.equal(primaryRec.actualModelId, 'ModelA-exec');
  assert.equal(primaryRec.startedAt, now - 8000);
  assert.equal(primaryRec.title, `T3 \u00b7 ${rootBranch}`);

  const detachedRec = present(byId.get('t3-' + sha256('t3:adhoc-detached-wt').slice(0, 16)));
  assert.equal(detachedRec.state, 'completed');
  assert.equal(detachedRec.endedAt, now - 3000);
  assert.equal(detachedRec.worktreeKey, sha256(realpathSync.native(linked)));
  assert.equal(detachedRec.title, 'T3 \u00b7 linked');

  const branchRec = present(byId.get('t3-' + sha256('t3:adhoc-branch-wt').slice(0, 16)));
  assert.equal(branchRec.state, 'pending');
  assert.equal(branchRec.worktreeKey, sha256(realpathSync.native(branchWt)));
  assert.equal(branchRec.title, 'T3 \u00b7 feat/ad-hoc-ui');

  // input.includeUnbound === true works identically without options argument.
  const viaFlag = reconcileT3Observations(registry, { ...input, includeUnbound: true }, now);
  assert.deepEqual(viaFlag, evidence);

  // Detached primary checkout falls back strictly to "T3 session".
  git(root, 'checkout', '--detach', 'HEAD');
  const detachedPrimary = reconcileT3Observations(registry, {
    version: 1, bindings: [], projects: [{ id: 't3-project', workspaceRoot: root }],
    reads: [{
      thread: { threadId: 'det-main', projectId: 't3-project', worktreePath: null, activeRunId: 'r1', latestRunId: 'r1', status: 'running', title: 'Hidden' },
      recentRuns: [{ runId: 'r1', status: 'running', requestedAt: stamp(now - 2000), startedAt: stamp(now - 1500), completedAt: null }],
      checkedAt: checked,
    }],
  }, now, { includeUnbound: true });
  assert.equal(present(present(detachedPrimary.projects[0]).assignments[0]).title, 'T3 session');

  // Verify snapshot projection and strict privacy (no raw titles, paths, thread IDs, run IDs, or prompts).
  const snapshot = buildDashboardSnapshot([entry], evidence, undefined, now);
  assert.equal(present(snapshot.projects[0]).sources.assignments, 'partial');
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 2 });
  for (const task of present(snapshot.projects[0]).tasks) {
    assert.equal(task.kind, 'session');
    assert.equal(task.role, 'Session');
    assert.equal(task.source, 't3');
    assert.equal(Object.hasOwn(task, "sessionKey"), false);
    assert.equal(Object.hasOwn(task, "worktreeKey"), false);
    assert.equal(Object.hasOwn(task, "sequence"), false);
  }
  const serialized = JSON.stringify({ evidence, snapshot });
  for (const forbidden of [
    'SENSITIVE_TITLE', 'SENSITIVE_PROMPT', 'adhoc-primary', 'adhoc-detached-wt', 'adhoc-branch-wt',
    'run-p1', 'run-l1', 'run-b1', root, linked, branchWt,
  ]) {
    assert.equal(serialized.includes(forbidden), false, `serialized output leaked: ${forbidden}`);
  }

  const folder = join(registry.store, 'observations', entry.id);
  const rejected = '9ec7897c-ff0a-4786-be4b-cc8a12a5765a.json';
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeFileSync(join(folder, rejected), 'private rejected report', { mode: 0o600 });
  const failedRead = present(reconcileT3Observations(registry, input, now).projects[0]);
  assert.equal(failedRead.observedAt, null);
  assert.equal(failedRead.assignmentsReadFailed, true);
  assert.deepEqual(failedRead.assignments, []);

  const mixed = reconcileT3Observations(registry, input, now, { includeUnbound: true });
  const report = present(buildDashboardSnapshot([entry], mixed, undefined, now).projects[0]);
  assert.equal(report.sources.assignmentsReadFailed, true);
  assert.equal(report.activeCount.verified, 2);
  assert.ok(!JSON.stringify({ mixed, report }).includes(rejected));
  assert.ok(!JSON.stringify({ mixed, report }).includes('private rejected report'));
});

test('unbound discovery excludes bound runs, waiting bound coordinators, and represented subagent parents, while emitting post-bound ad-hoc runs', t => {
  const { registry, entry, root, linked, unrelated } = setup(t);
  registry.register(unrelated, 'Other project');

  // 1. Active bound worker + waiting bound coordinator + unbound waiting parents (same vs different project).
  const { input, coordinator } = fixture(root, linked);
  coordinator.status = 'waiting';
  coordinator.activeRunId = 'coord-run';
  coordinator.latestRunId = 'coord-run';
  present(input.reads[0]).recentRuns = [{
    runId: 'coord-run', status: 'waiting', model: 'Demo',
    requestedAt: stamp(now - 5000), startedAt: stamp(now - 4500), completedAt: null,
  }];
  // Unbound waiting parent whose subagent is represented in the SAME project -> excluded by (c).
  input.reads.push(
    {
      thread: {
        threadId: 'parent-same', projectId: 't3-project', worktreePath: root,
        activeRunId: 'ps-run', latestRunId: 'ps-run', status: 'waiting',
        pendingBackgroundTasks: [{ kind: 'subagent', childThreadId: 'sub-same' }],
      },
      recentRuns: [{ runId: 'ps-run', status: 'waiting', requestedAt: stamp(now - 4000), startedAt: stamp(now - 3500), completedAt: null }],
      checkedAt: checked,
    },
    {
      thread: {
        threadId: 'sub-same', projectId: 't3-project', worktreePath: root,
        parentThreadId: 'parent-same', relationshipToParent: 'subagent',
        activeRunId: 'ss-run', latestRunId: 'ss-run', status: 'running',
      },
      recentRuns: [{ runId: 'ss-run', status: 'running', requestedAt: stamp(now - 3000), startedAt: stamp(now - 2500), completedAt: null }],
      checkedAt: checked,
    },
    // Unbound waiting parent whose subagent is in a DIFFERENT project -> NOT excluded.
    {
      thread: {
        threadId: 'parent-cross', projectId: 't3-project', worktreePath: root,
        activeRunId: 'pc-run', latestRunId: 'pc-run', status: 'waiting',
        pendingBackgroundTasks: [{ kind: 'subagent', childThreadId: 'sub-other-proj' }],
      },
      recentRuns: [{ runId: 'pc-run', status: 'waiting', requestedAt: stamp(now - 3000), startedAt: stamp(now - 2500), completedAt: null }],
      checkedAt: checked,
    },
    {
      thread: {
        threadId: 'sub-other-proj', projectId: 't3-other', worktreePath: unrelated,
        activeRunId: 'so-run', latestRunId: 'so-run', status: 'running',
      },
      recentRuns: [{ runId: 'so-run', status: 'running', requestedAt: stamp(now - 2000), startedAt: stamp(now - 1500), completedAt: null }],
      checkedAt: checked,
    },
  );

  const evidence = reconcileT3Observations(registry, input, now, { includeUnbound: true });
  const rootProject = present(evidence.projects.find(p => p.id === entry.id));
  const rootIds = new Set(rootProject.assignments.map(a => a.id));
  assert.equal(rootIds.has('task-a'), true, 'bound Tier 1 worker must be present');
  assert.equal(rootIds.has('t3-' + sha256('t3:worker').slice(0, 16)), false, 'bound worker excluded by (a)');
  assert.equal(rootIds.has('t3-' + sha256('t3:coordinator').slice(0, 16)), false, 'waiting bound coordinator excluded by (b)');
  assert.equal(rootIds.has('t3-' + sha256('t3:parent-same').slice(0, 16)), false, 'waiting parent of represented subagent excluded by (c)');
  assert.equal(rootIds.has('t3-' + sha256('t3:sub-same').slice(0, 16)), true, 'represented subagent emitted');
  assert.equal(rootIds.has('t3-' + sha256('t3:parent-cross').slice(0, 16)), true, 'parent whose subagent is in another project emitted');

  // 2. Previously bound thread whose bound run completed and moved on to a newer ad-hoc run emits the new run.
  publishObservation(registry, {
    version: 1, projectId: entry.id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    observedAt: now - 10_000,
    assignments: [{
      id: 'task-a', attemptId: 'attempt-a', state: 'completed',
      sessionKey: sha256('t3:worker'), startedAt: now - 20_000, endedAt: now - 10_000,
    }],
  }, now);
  const postBound = fixture(root, linked);
  postBound.worker.activeRunId = 'worker-run-2';
  postBound.worker.latestRunId = 'worker-run-2';
  postBound.worker.status = 'running';
  present(postBound.input.reads[1]).recentRuns = [
    { runId: 'worker-run', status: 'completed', requestedAt: stamp(now - 20_000), startedAt: stamp(now - 20_000), completedAt: stamp(now - 10_000) },
    { runId: 'worker-run-2', status: 'running', model: 'Demo', requestedAt: stamp(now - 5000), startedAt: stamp(now - 4000), completedAt: null },
  ];

  const postEvidence = reconcileT3Observations(registry, postBound.input, now, { includeUnbound: true });
  const postAssignments = present(postEvidence.projects.find(p => p.id === entry.id)).assignments;
  const newAdHocId = 't3-' + sha256('t3:worker').slice(0, 16);
  const adhoc = postAssignments.find(a => a.id === newAdHocId);
  assert.ok(adhoc, 'newer run in previously bound thread must be emitted as ad-hoc session');
  assert.equal(adhoc.attemptId, 't3-' + sha256('t3:worker:worker-run-2').slice(0, 24));
  assert.equal(adhoc.state, 'started');

  const snapshot = buildDashboardSnapshot([entry], postEvidence, undefined, now);
  const adhocTask = present(snapshot.projects[0]).tasks.find(task => task.id === newAdHocId);
  assert.ok(adhocTask, 'snapshot deduplication must keep post-bound ad-hoc run visible');
  assert.equal(adhocTask.active, true);
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 1 });
});

test('publishT3Sessions advances sequence across same-ms turns, clears newly-bound ghosts, ages omitted threads, and handles registered linked worktrees', t => {
  const { registry, entry, root, linked } = setup(t);
  const buildRunId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  publishObservation(registry, {
    version: 1, projectId: entry.id, runId: buildRunId, observedAt: now - 20_000,
    assignments: [{ id: 'upshot-slice', attemptId: 'upshot-att', state: 'completed' }],
  }, now);
  const buildFilePath = join(registry.store, 'observations', entry.id, buildRunId + '.json');
  const buildFileBefore = readFileSync(buildFilePath, 'utf8');

  // Choose two runIds for same thread where turn2's attemptId hash sorts lexicographically BEFORE turn1's.
  const threadId = 'multi-turn-thread';
  let run1Id = 'r-1';
  let run2Id = 'r-2';
  for (let i = 0; i < 100; i += 1) {
    const a = `turn-a-${String(i)}`;
    const b = `turn-b-${String(i)}`;
    if (sha256(`t3:${threadId}:${b}`).slice(0, 24) < sha256(`t3:${threadId}:${a}`).slice(0, 24)) {
      run1Id = a;
      run2Id = b;
      break;
    }
  }
  assert.ok(sha256(`t3:${threadId}:${run2Id}`).slice(0, 24) < sha256(`t3:${threadId}:${run1Id}`).slice(0, 24));

  const sameMs = now - 5000;
  // Turn 1 (completed) + another thread that will be omitted later + a thread that will become bound later.
  const res1 = publishT3Sessions(registry, {
    version: 1, bindings: [], projects: [{ id: 'p', workspaceRoot: root }],
    reads: [
      {
        thread: { threadId, projectId: 'p', worktreePath: root, activeRunId: null, latestRunId: run1Id, status: 'completed', title: 'Private 1' },
        recentRuns: [{ runId: run1Id, status: 'completed', requestedAt: stamp(sameMs), startedAt: stamp(sameMs), completedAt: stamp(sameMs) }],
        checkedAt: sameMs,
      },
      {
        thread: { threadId: 'ephemeral-thread', projectId: 'p', worktreePath: root, activeRunId: 'e-1', latestRunId: 'e-1', status: 'running', title: 'Private 2' },
        recentRuns: [{ runId: 'e-1', status: 'running', requestedAt: stamp(now - 3_500_000), startedAt: stamp(now - 3_500_000), completedAt: null }],
        checkedAt: now - 3_500_000,
      },
      {
        thread: { threadId: 'soon-bound', projectId: 'p', worktreePath: linked, activeRunId: 'sb-1', latestRunId: 'sb-1', status: 'running', title: 'Private 3' },
        recentRuns: [{ runId: 'sb-1', status: 'running', requestedAt: stamp(now - 4000), startedAt: stamp(now - 3000), completedAt: null }],
        checkedAt: now - 2000,
      },
    ],
  }, now);
  assert.equal(res1.projectsUpdated, 1);
  assert.equal(res1.sessionsPublished, 3);
  assert.equal(res1.sessionsCleared, 0);
  assert.doesNotMatch(JSON.stringify(res1), /Private|multi-turn-thread|ephemeral-thread|soon-bound/);
  assert.equal(readFileSync(buildFilePath, 'utf8'), buildFileBefore, 'Upshot Build run file must never be mutated');

  // Turn 2 at the EXACT SAME millisecond as Turn 1, omitting ephemeral-thread, and binding soon-bound!
  const res2 = publishT3Sessions(registry, {
    version: 1,
    bindings: [{
      id: 'slice-bound', attemptId: 'att-bound', coordinatorThreadId: 'coord-1',
      childThreadId: 'soon-bound', childRunId: 'sb-1',
    }],
    projects: [{ id: 'p', workspaceRoot: root }],
    reads: [
      {
        thread: { threadId, projectId: 'p', worktreePath: root, activeRunId: run2Id, latestRunId: run2Id, status: 'running', title: 'Private 1b' },
        recentRuns: [
          { runId: run1Id, status: 'completed', requestedAt: stamp(sameMs), startedAt: stamp(sameMs), completedAt: stamp(sameMs) },
          { runId: run2Id, status: 'running', requestedAt: stamp(sameMs), startedAt: stamp(sameMs), completedAt: null },
        ],
        checkedAt: now - 1000,
      },
      {
        thread: { threadId: 'soon-bound', projectId: 'p', worktreePath: linked, activeRunId: 'sb-1', latestRunId: 'sb-1', status: 'running' },
        recentRuns: [{ runId: 'sb-1', status: 'running', requestedAt: stamp(now - 4000), startedAt: stamp(now - 3000), completedAt: null }],
        checkedAt: now - 1000,
      },
    ],
  }, now);
  assert.equal(res2.projectsUpdated, 1);
  assert.equal(res2.sessionsPublished, 1);
  assert.equal(res2.sessionsCleared, 1);

  const stored = present(readObservations(registry.store, registry.list(), now).projects[0]);
  const multiId = 't3-' + sha256('t3:' + threadId).slice(0, 16);
  const multiTurns = stored.assignments.filter(a => a.id === multiId);
  assert.deepEqual(multiTurns.map(a => [a.sequence, a.state]), [[1, 'completed'], [2, 'started']]);
  assert.equal(stored.assignments.some(a => a.id === 't3-' + sha256('t3:soon-bound').slice(0, 16)), false,
    'newly-bound run must be cleared from T3 sessions run file');

  // Ordinary snapshot sees Turn 2 as active, zero ghost for soon-bound, and ephemeral-thread ages out after 1 hour.
  const later = now + 200_000;
  const snapshotLater = buildDashboardSnapshot([entry], readObservations(registry.store, registry.list(), later), undefined, later);
  const multiTask = present(present(snapshotLater.projects[0]).tasks.find(task => task.id === multiId));
  assert.equal(multiTask.status, 'started');
  assert.equal(multiTask.activityEvidence, 'current');
  const ephemeralTask = present(present(snapshotLater.projects[0]).tasks.find(task => task.id === 't3-' + sha256('t3:ephemeral-thread').slice(0, 16)));
  assert.equal(ephemeralTask.activityEvidence, 'stale', 'omitted thread must retain prior observedAt and age out after 1h');

  // Linked worktree classification uses gitDir !== gitCommonDir even when the linked worktree itself is registered.
  registry.remove(entry.id);
  const linkedEntry = registry.register(linked, 'Registered Linked WT');
  const resLinked = publishT3Sessions(registry, {
    version: 1, bindings: [], projects: [{ id: 'p', workspaceRoot: root }],
    reads: [
      {
        thread: { threadId: 'in-linked', projectId: 'p', worktreePath: linked, activeRunId: 'rl-1', latestRunId: 'rl-1', status: 'running' },
        recentRuns: [{ runId: 'rl-1', status: 'running', requestedAt: stamp(now - 2000), startedAt: stamp(now - 1500), completedAt: null }],
        checkedAt: checked,
      },
      {
        thread: { threadId: 'in-primary', projectId: 'p', worktreePath: root, activeRunId: 'rp-1', latestRunId: 'rp-1', status: 'running' },
        recentRuns: [{ runId: 'rp-1', status: 'running', requestedAt: stamp(now - 2000), startedAt: stamp(now - 1500), completedAt: null }],
        checkedAt: checked,
      },
    ],
  }, now);
  assert.equal(resLinked.sessionsPublished, 2);
  const linkedObs = present(readObservations(registry.store, [linkedEntry], now).projects[0]).assignments;
  const inLinkedRec = present(linkedObs.find(a => a.id === 't3-' + sha256('t3:in-linked').slice(0, 16)));
  const inPrimaryRec = present(linkedObs.find(a => a.id === 't3-' + sha256('t3:in-primary').slice(0, 16)));
  assert.equal(inLinkedRec.worktreeKey, sha256(realpathSync.native(linked)));
  assert.equal(inPrimaryRec.worktreeKey, undefined);
});
