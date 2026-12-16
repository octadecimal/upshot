import { strict as assert } from 'node:assert';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { reconcileAssignment, routeAssignments } from '../tools/routing/assignments.mjs';
import { buildDashboardSnapshot } from '../tools/dashboard/snapshot.mjs';
import { describeWork } from '../assets/work-dashboard/work-model.js';

const cli = fileURLToPath(new URL('../tools/upshot.mjs', import.meta.url));

function setup(t) {
  const scratch = mkdtempSync(join(temporaryDirectory(), 'upshot-dashboard-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const home = join(scratch, 'home');
  mkdirSync(home);
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const run = (...args) => promisify(execFile)(process.execPath, [cli, 'dashboard', ...args], { cwd: scratch, env });
  const command = (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', ...args], {
      cwd: scratch, env, encoding: 'utf8',
    });
    return { code: status, stdout, stderr };
  };
  const json = (...args) => {
    const result = command(...args);
    assert.equal(result.code, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  function project(name) {
    const root = join(scratch, name);
    cpSync(new URL('./fixtures/slice-browser/', import.meta.url), root, { recursive: true });
    execFileSync('git', ['init', '-q', root]);
    return realpathSync.native(root);
  }
  return { command, json, project, scratch, home, run };
}

test('default refresh merges independent publications without reviving or refreshing unchecked work', async (t) => {
  const { command, json, project, scratch, home, run } = setup(t);
  const { id } = json('register', project('demo'));
  const now = Date.now();
  const stale = now - 3_600_000;
  const runA = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const runB = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
  const active = { id: 'task-a', attemptId: 'attempt-a', state: 'started', title: 'Active worker',
    modelId: 'Demo', harness: 'Demo', childHandle: 'raw-child-handle', prompt: 'private prompt' };
  const old = { id: 'task-b', attemptId: 'attempt-b', state: 'started', title: 'Unchecked worker' };
  const publish = (runId, observedAt, assignments, projectId = id) => {
    const file = join(scratch, runId + '.json');
    writeFileSync(file, JSON.stringify({ version: 1, runId, projectId, observedAt, assignments }));
    return file;
  };
  const first = publish(runA, stale, [active, old]);
  const second = publish(runB, now, [{ id: 'task-c', attemptId: 'attempt-c', state: 'pending' }]);
  await Promise.all([run('publish', first), run('publish', second)]);
  assert.deepEqual(json('snapshot').snapshot.activeCount, { coverage: 'incomplete', verified: 1 });
  json('publish', publish(runA, now, [active]));
  let snapshot = json('snapshot').snapshot;
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 2 });
  assert.equal(snapshot.projects[0].tasks.find(task => task.title === old.title).activityEvidence, 'stale');

  json('publish', publish(runA, now, [{ ...active, state: 'completed' }]));
  json('publish', publish(runA, now + 1, [active]));
  json('publish', publish(runB, now + 1, [active]));
  snapshot = json('snapshot').snapshot;
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 1 });
  assert.deepEqual(snapshot.projects[0].tasks.filter(task => task.title === active.title)
    .map(task => task.status), ['completed']);
  const stored = readFileSync(join(home, '.upshot-dashboard', 'observations', id, runA + '.json'), 'utf8');
  assert.doesNotMatch(stored, /raw-child-handle|private prompt/);
  assert.equal(command('publish', publish(runA, now, [], 'unregistered')).code, 2);

  const retry = { ...active, attemptId: 'retry-a', title: 'Replacement worker' };
  const newUpdate = publish(runA, now + 2, [retry]);
  const snapshots = await Promise.all([run('publish', newUpdate), ...Array.from({ length: 4 },
    () => run('snapshot'))]);
  for (const result of snapshots.slice(1)) {
    const { activeCount } = JSON.parse(result.stdout).snapshot;
    assert.equal(activeCount.coverage, 'incomplete');
    assert.ok([1, 2].includes(activeCount.verified));
  }
  assert.deepEqual(json('snapshot').snapshot.activeCount, { coverage: 'incomplete', verified: 2 });

  const override = join(scratch, 'override.json');
  writeFileSync(override, JSON.stringify({ version: 1, projects: [{ id, observedAt: now, assignments: [] }] }));
  assert.deepEqual(json('snapshot', '--observations', override).snapshot.activeCount,
    { coverage: 'complete', verified: 0 });
  json('remove', id);
  assert.deepEqual(json('snapshot').snapshot.projects, []);
});

test('reports complete, missing, partial and stale active-count coverage in one refresh', (t) => {
  const { project } = setup(t);
  const now = Date.parse('2026-12-15T10:30:00Z');
  const entries = ['idle', 'missing', 'partial', 'stale', 'undated', 'future', 'malformed']
    .map(id => ({ id, name: id, path: project(id) }));
  const attempt = { id: 'one', state: 'started', modelId: 'First' };
  const evidence = { projects: [
    { id: 'idle', observedAt: now, assignments: [] },
    { id: 'partial', observedAt: now, assignmentsComplete: false, assignments: [
      attempt, { id: 'two', state: 'pending', modelId: 'Second' },
    ] },
    { id: 'stale', observedAt: now - 3_600_000, assignments: [attempt] },
    { id: 'undated', assignments: [attempt] },
    { id: 'future', observedAt: now + 1, assignments: [attempt] },
    { id: 'malformed', observedAt: now, assignments: [null, attempt] },
  ] };
  const snapshot = buildDashboardSnapshot(entries, evidence, undefined, now);
  assert.deepEqual(snapshot.activeCount, { coverage: 'incomplete', verified: 3 });
  assert.deepEqual(snapshot.projects.map(project => project.activeCount), [
    { coverage: 'complete', verified: 0 },
    { coverage: 'incomplete', verified: 0 },
    { coverage: 'incomplete', verified: 2 },
    { coverage: 'incomplete', verified: 0 },
    { coverage: 'incomplete', verified: 0 },
    { coverage: 'incomplete', verified: 0 },
    { coverage: 'incomplete', verified: 1 },
  ]);
  assert.deepEqual(snapshot.projects[1].progress, { completed: 2, total: 9, inProgress: 3 });
  assert.equal(snapshot.projects[3].tasks[0].activityEvidence, 'stale');
  assert.equal(snapshot.projects[3].sources.assignmentsObservedAt, '2026-12-15T09:30:00.000Z');
  const work = describeWork(snapshot);
  assert.deepEqual(work.active.map(project => project.id), ['partial', 'malformed']);
  assert.deepEqual(work.byModel, [['First', 2], ['Second', 1]]);

  const idle = buildDashboardSnapshot(entries.slice(0, 1), evidence, undefined, now);
  assert.deepEqual(idle.activeCount, { coverage: 'complete', verified: 0 });
});

test('registers a canonical Git root once and removes only its registration', (t) => {
  const { command, json, project } = setup(t);
  const root = project('atlas');
  const unregistered = project('neighbor');
  const plan = join(root, 'docs', 'plans.md');
  const before = readFileSync(plan);
  assert.equal(command('register', join(root, 'docs')).code, 2);
  const entry = json('register', root, '--name', 'Atlas');
  assert.equal(entry.path, root);
  assert.deepEqual(json('register', root), entry);
  assert.deepEqual(json('list'), [entry]);
  assert.equal(command('remove', unregistered).code, 2);
  assert.deepEqual(json('remove', entry.id), entry);
  assert.deepEqual(json('list'), []);
  assert.deepEqual(readFileSync(plan), before);
});

test('Windows path aliases find one registered root and refresh its plans', { skip: process.platform !== 'win32' }, (t) => {
  const { command, json, project, scratch } = setup(t);
  const root = project('Mixed Case Atlas');
  const alternate = root.toLowerCase();
  const unregistered = project('Mixed Case Neighbor').toLowerCase();
  assert.notEqual(alternate, root);

  const entry = json('register', alternate, '--name', 'Atlas');
  assert.equal(entry.path, root);
  assert.deepEqual(json('register', root.toUpperCase()), entry);
  assert.deepEqual(json('list'), [entry]);
  assert.equal(command('snapshot', '--project', unregistered).code, 2);
  assert.equal(json('snapshot', '--project', alternate).snapshot.projects[0].sources.plans, 'available');
  assert.deepEqual(json('remove', root.toUpperCase()), entry);

  json('register', alternate);
  renameSync(root, join(scratch, 'Moved Atlas'));
  assert.equal(json('snapshot', '--project', root).snapshot.projects[0].sources.plans, 'unavailable');
  assert.equal(json('remove', root).id, entry.id);
  assert.deepEqual(json('list'), []);
});

test('Linux keeps Git roots with distinct path casing separate', { skip: process.platform !== 'linux' }, (t) => {
  const { command, json, project } = setup(t);
  const upper = json('register', project('Atlas'));
  const lower = json('register', project('atlas'));
  assert.notEqual(upper.id, lower.id);
  assert.equal(command('snapshot', '--project', upper.path.toUpperCase()).code, 2);
  assert.equal(json('snapshot', '--project', lower.path).snapshot.projectId, lower.id);
});

test('refreshes registered projects into the same snapshot with or without a browser', (t) => {
  const { command, json, project, scratch } = setup(t);
  const atlas = project('atlas');
  const beacon = project('beacon');
  const neighbor = project('neighbor');
  const label = '</script><script>globalThis.dashboardInjected = true</script>';
  const a = json('register', atlas, '--name', label);
  const b = json('register', beacon, '--name', 'Beacon');
  const now = Date.now();
  const candidates = [{ routeId: 'route', harness: 'Example', modelId: 'proposed-model', modelProvider: 'example',
    discovery: { listed: true, enabled: true, dispatchSupported: true }, cost: { kind: 'included' },
    profile: { quality: 5 }, capabilities: { edit: true }, poolIds: ['alias'],
    estimates: [{ poolId: 'alias', window: 'daily', min: 1, max: 2, unit: '%' }] }];
  const capacity = { now, maxAgeMs: 3_600_000, pools: [{ id: 'alias', windows: ['daily'] }],
    observations: [{ poolId: 'alias', window: 'daily', remaining: 10, unit: '%', source: 'telemetry', observedAt: now }] };
  const { assignments, decisions } = routeAssignments({ candidates, capacity, maxConcurrent: 1,
    expiresAt: now + 600_000, learningHome: join(scratch, 'home'),
    requests: [{ id: 'task', attemptId: 'one', task: { authorized: true, role: 'worker', bounded: true,
      requiredCapabilities: ['edit'] } }],
  });
  const attempt = reconcileAssignment(assignments[0], { attemptId: 'one', state: 'started',
    actualModelId: 'observed-model', childHandle: 'private-handle' });
  const evidence = join(scratch, 'evidence.json');
  writeFileSync(evidence, JSON.stringify({
    version: 1,
    projects: [
      { id: a.id, observedAt: now, assignments: [attempt], candidates,
        tasks: [{ id: 'task', sliceRef: 'saved-workspaces/4', startedAt: now - 60_000 }],
        decisions,
        decision: { title: 'Review the preview', checklist: ['Open a saved workspace'] } },
      { id: b.id, observedAt: now - 7_200_000, assignments: [{ ...attempt, poolIds: ['shared'] }],
        githubRepo: 'javascript:alert(1)' },
      { id: neighbor, assignments: [{ ...attempt, actualModelId: 'neighbor-secret' }] },
    ],
    capacity: {
      maxAgeMs: 3_600_000,
      pools: [{ id: 'shared', name: 'Shared demo', windows: ['daily', 'weekly'] },
        { id: 'alias', sharedPoolId: 'shared' }, { id: 'unrelated', name: 'neighbor-secret' }],
      observations: [
        { poolId: 'alias', window: 'daily', remaining: 0, unit: '%', source: 'telemetry', observedAt: now },
        { poolId: 'shared', window: 'weekly', remaining: 25, unit: '%', source: 'telemetry', observedAt: now - 7_200_000 },
      ],
    },
  }));
  assert.equal(command('snapshot', '--project', neighbor).code, 2);
  const result = json('snapshot', '--project', a.id, '--observations', evidence, '--stage');
  const { snapshot } = result;
  assert.equal(snapshot.projectId, a.id);
  assert.equal(snapshot.projects.length, 2);
  assert.equal(snapshot.pools.length, 2);
  assert.equal(snapshot.pools[0].remaining, 0);
  assert.equal(snapshot.pools[1].remaining, null);
  assert.equal(snapshot.pools[1].stale, true);
  const selected = snapshot.projects.find(({ id }) => id === a.id);
  assert.equal(selected.name, label);
  assert.equal(selected.tasks[0].model, 'observed-model');
  assert.equal(selected.tasks[0].rationale, 'only-eligible-route');
  assert.equal(selected.tasks[0].sliceRef, 'saved-workspaces/4');
  assert.equal(selected.decision.title, 'Review the preview');
  assert.equal(snapshot.projects.find(({ id }) => id === b.id).sources.assignments, 'stale');
  assert.doesNotMatch(JSON.stringify(result), /neighbor-secret|private-handle|javascript:/);
  const html = readFileSync(join(result.sessionDir, 'content', 'dashboard.html'), 'utf8');
  const embedded = html.match(/id="work-snapshot" type="application\/json">([\s\S]*?)<\/script>/)[1];
  assert.deepEqual(JSON.parse(embedded), snapshot);
  assert.deepEqual([...html.matchAll(/<script[^>]+type="application\/json"/g)].map(([tag]) => tag),
    ['<script id="work-snapshot" type="application/json"']);
  assert.ok(readFileSync(join(result.sessionDir, 'content', 'slice-view.js'), 'utf8').length > 0);
  assert.doesNotMatch(html, /<script>globalThis\.dashboardInjected/);
  const browserless = json('snapshot', '--project', a.id, '--observations', evidence);
  assert.ok(!browserless.sessionDir);
  assert.deepEqual({ ...browserless.snapshot, observedAt: snapshot.observedAt }, snapshot);
  assert.equal(json('snapshot').snapshot.projects[0].sources.assignments, 'unavailable');
  json('remove', b.id);
  assert.equal(json('snapshot').snapshot.projects.length, 1);
});
