import { strict as assert } from 'node:assert';
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import { chmodSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { reconcileAssignment, routeAssignments } from '../tools/routing/assignments.mjs';
import { readHooksConfig, resolveHooksStatus, setActivityHooks, setClaudeActivityHook } from '../tools/dashboard/hooks-config.mjs';
import { mergeAttempt, publishObservation, readObservations, sanitizeAttempt } from '../tools/dashboard/observations.mjs';
import { openRegistry } from '../tools/dashboard/registry.mjs';
import { dashboardServe, dashboardStatus, dashboardStop } from '../tools/dashboard/launcher.mjs';
import { buildDashboardSnapshot } from '../tools/dashboard/snapshot.mjs';
import { sanitizeOverlayEvidence, stageDashboard } from '../tools/dashboard/stage.mjs';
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

test('Codex quota enriches persisted work only through an exact subscription and bucket binding', (t) => {
  const { json, project, scratch } = setup(t);
  const now = Date.now();
  const pool = 'codex-chatgpt:demo:codex';
  const publish = (name, poolIds) => {
    const { id } = json('register', project(name));
    const file = join(scratch, name + '.json');
    writeFileSync(file, JSON.stringify({
      version: 1, projectId: id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', observedAt: now,
      assignments: [{ id: 'task', attemptId: 'attempt', state: 'started', modelId: 'Same model', poolIds }],
    }));
    json('publish', file);
  };
  publish('Alpha', [pool, pool]);
  publish('Beta', [pool]);
  publish('Other', ['codex-chatgpt:other:codex']);
  publish('Unbound', []);
  const file = join(scratch, 'capacity.json');
  const reset = Math.floor(now / 1000) + 7200;
  const bucket = { limitId: 'codex',
    primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: reset },
    secondary: { usedPercent: 40, windowDurationMins: 10080, resetsAt: reset } };
  writeFileSync(file, JSON.stringify({ version: 1, subscription: 'demo', observedAt: now, result: {
    rateLimits: { ...bucket, primary: { ...bucket.primary, usedPercent: 0 } },
    rateLimitsByLimitId: { codex: bucket, codex_extra: { limitId: 'codex_extra' } },
    privateAccount: 'private-account-identifier',
  } }));
  const { snapshot, sessionDir } = json('snapshot', '--codex-capacity', file, '--stage');
  const work = describeWork(snapshot);
  const shared = work.pools.filter(row => row.groupId === pool);
  assert.deepEqual(shared.map(row => [row.window, row.remaining, row.unit]),
    [['300 min', 0, '%'], ['10080 min', 60, '%']]);
  for (const row of shared) assert.deepEqual(row.projects.map(entry => entry.name).sort(), ['Alpha', 'Beta']);
  const idle = work.pools.find(row => row.groupId === 'codex-chatgpt:demo:codex_extra');
  assert.equal(idle.remaining, null);
  assert.deepEqual(idle.projects, []);
  const task = name => snapshot.projects.find(entry => entry.name === name).tasks[0];
  assert.equal(task('Alpha').subscription, 'Codex ChatGPT');
  assert.equal(task('Other').subscription, undefined);
  assert.equal(task('Unbound').subscription, undefined);
  const staged = readFileSync(join(sessionDir, 'content', 'dashboard.html'), 'utf8');
  assert.ok(staged.includes(JSON.stringify(snapshot)));
  assert.doesNotMatch(staged, /private-account-identifier/);
  assert.deepEqual(json('snapshot', '--codex-capacity', file).snapshot.pools, snapshot.pools);
  const override = join(scratch, 'override-capacity.json');
  writeFileSync(override, JSON.stringify({ version: 1, projects: [] }));
  assert.deepEqual(json('snapshot', '--observations', override, '--codex-capacity', file).snapshot.pools, []);

  const past = now - 600_000;
  bucket.primary.resetsAt = Math.floor(now / 1000) - 1;
  writeFileSync(file, JSON.stringify({ version: 1, subscription: 'demo', observedAt: past,
    result: { rateLimits: bucket } }));
  const expired = json('snapshot', '--codex-capacity', file).snapshot.pools.filter(row => row.groupId === pool);
  assert.deepEqual(expired.map(row => [row.remaining, row.stale]), [[null, true], [60, false]]);

  const staleFile = join(scratch, 'stale-capacity.json');
  writeFileSync(staleFile, JSON.stringify({ version: 1, subscription: 'expired', observedAt: past - 3_600_000,
    result: { rateLimits: bucket } }));
  const stale = json('snapshot', '--codex-capacity', staleFile).snapshot.pools
    .filter(row => row.groupId === 'codex-chatgpt:expired:codex');
  assert.deepEqual(stale.map(row => [row.remaining, row.stale, row.observedAt]),
    Array.from({ length: 2 }, () => [null, true, new Date(past - 3_600_000).toISOString()]));
});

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

test('dynamic dashboard staging copies regular single-link JS/CSS assets and skips symlinks, hardlinks, and other files', (t) => {
  const { scratch, home } = setup(t);
  const store = join(home, '.upshot-dashboard');
  const snapshot = { version: 1, observedAt: new Date().toISOString(), projects: [], pools: [] };

  // Default staging copies all Command Center assets and skips README.md.
  const session = stageDashboard(store, snapshot);
  const contentDir = join(session, 'content');
  for (const expected of [
    'dashboard.html',
    'work-boot.js',
    'work-view.js',
    'work-model.js',
    'work-icons.js',
    'slice-view.js',
    'timeline-view.js',
    'insights-view.js',
    'settings-view.js',
    'work-view.css',
    'slice-view.css',
    'timeline-view.css',
    'panels-view.css',
  ]) {
    assert.equal(existsSync(join(contentDir, expected)), true, `expected staged asset: ${expected}`);
  }
  assert.equal(existsSync(join(contentDir, 'README.md')), false, 'non-JS/CSS README.md must not be staged');

  // Custom asset directory verifying symlink, hardlink, subdirectory, and non-JS/CSS skipping.
  const customAssets = join(scratch, 'custom-assets');
  const externalFile = join(scratch, 'outside.js');
  const hardlinkTarget = join(scratch, 'hardlink-source.js');
  mkdirSync(customAssets);
  mkdirSync(join(customAssets, 'subdir.js'));
  writeFileSync(join(customAssets, 'work.html'), '<!doctype html><script id="work-snapshot" type="application/json">{"projects":[],"pools":[]}</script>');
  for (const core of ['work-boot.js', 'work-view.js', 'work-model.js', 'work-view.css']) {
    writeFileSync(join(customAssets, core), `/* ${core} */\n`);
  }
  writeFileSync(join(customAssets, 'regular.js'), 'export const ok = 1;\n');
  writeFileSync(join(customAssets, 'regular.css'), 'body {}\n');
  writeFileSync(join(customAssets, 'notes.txt'), 'ignore me\n');
  writeFileSync(externalFile, 'export const secret = true;\n');
  writeFileSync(hardlinkTarget, 'export const linked = true;\n');
  linkSync(hardlinkTarget, join(customAssets, 'hardlinked.js'));
  let symlinkCreated = false;
  try {
    symlinkSync(externalFile, join(customAssets, 'symlinked.js'));
    symlinkCreated = true;
  } catch {
    // Platform without file symlink privilege
  }

  const customStore = join(scratch, 'custom-store');
  const customSession = stageDashboard(customStore, snapshot, { assetsDir: customAssets });
  const customContent = join(customSession, 'content');
  assert.equal(existsSync(join(customContent, 'regular.js')), true);
  assert.equal(existsSync(join(customContent, 'regular.css')), true);
  assert.equal(existsSync(join(customContent, 'notes.txt')), false);
  assert.equal(existsSync(join(customContent, 'subdir.js')), false);
  assert.equal(existsSync(join(customContent, 'hardlinked.js')), false, 'hardlinked JS file must be skipped');
  if (symlinkCreated) {
    assert.equal(existsSync(join(customContent, 'symlinked.js')), false, 'symlinked JS file must be skipped');
  }

  // Missing or hardlinked required core asset fails fast without writing dashboard.html.
  const brokenAssets = join(scratch, 'broken-assets');
  mkdirSync(brokenAssets);
  writeFileSync(join(brokenAssets, 'work.html'), '<!doctype html><script id="work-snapshot" type="application/json">{"projects":[],"pools":[]}</script>');
  for (const core of ['work-view.js', 'work-model.js', 'work-view.css']) {
    writeFileSync(join(brokenAssets, core), `/* ${core} */\n`);
  }
  linkSync(hardlinkTarget, join(brokenAssets, 'work-boot.js'));
  const brokenStore = join(scratch, 'broken-store');
  assert.throws(
    () => stageDashboard(brokenStore, snapshot, { assetsDir: brokenAssets }),
    /Missing or unsafe required dashboard asset: work-boot\.js/,
  );
  assert.equal(existsSync(join(brokenStore, 'preview', 'content', 'dashboard.html')), false);
});

test('ad-hoc session schema validation, per-record timestamps, sequence ordering, and sticky terminal attempts', (t) => {
  const { home, json, project } = setup(t);
  const { id: projectId } = json('register', project('alpha'));
  const registry = openRegistry(home);
  const now = Date.parse('2026-12-18T12:00:00Z');
  const sha = text => createHash('sha256').update(text).digest('hex');
  const validSessionKey = sha('t3:thread-1');
  const validWorktreeKey = sha('/tmp/wt-1');

  // sanitizeAttempt keeps valid session fields and rejects/omits invalid ones.
  const valid = sanitizeAttempt({
    id: 't3-abc',
    attemptId: 'att-1',
    state: 'started',
    kind: 'session',
    source: 't3',
    sessionKey: validSessionKey,
    worktreeKey: validWorktreeKey,
    sequence: 3,
    title: 'T3 · main',
    harness: 'T3',
  }, now - 1000, now);
  assert.equal(valid.kind, 'session');
  assert.equal(valid.source, 't3');
  assert.equal(valid.sessionKey, validSessionKey);
  assert.equal(valid.worktreeKey, validWorktreeKey);
  assert.equal(valid.sequence, 3);

  const claudeHook = sanitizeAttempt({
    id: 'claude-abc',
    attemptId: 'att-2',
    state: 'started',
    kind: 'session',
    source: 'claude-hook',
    sequence: 0,
  }, now - 1000, now);
  assert.equal(claudeHook.source, 'claude-hook');
  assert.equal(claudeHook.sequence, 0);

  const antigravityHook = sanitizeAttempt({
    id: 'antigravity-abc',
    attemptId: 'att-ag-1',
    state: 'started',
    kind: 'session',
    source: 'antigravity-hook',
    harness: 'antigravity',
    sessionKey: validSessionKey,
    worktreeKey: validWorktreeKey,
    sequence: 1,
  }, now - 1000, now);
  assert.equal(antigravityHook.source, 'antigravity-hook');
  assert.equal(antigravityHook.harness, 'antigravity');

  const codexHook = sanitizeAttempt({
    id: 'codex-abc',
    attemptId: 'att-cx-1',
    state: 'started',
    kind: 'session',
    source: 'codex-hook',
    harness: 'codex',
    sessionKey: validSessionKey,
    worktreeKey: validWorktreeKey,
    sequence: 2,
  }, now - 1000, now);
  assert.equal(codexHook.source, 'codex-hook');
  assert.equal(codexHook.harness, 'codex');

  const overlayClean = sanitizeOverlayEvidence({
    observedAt: now,
    projects: [{
      id: projectId,
      observedAt: now,
      assignments: [antigravityHook, codexHook, {
        id: 'bad-src',
        attemptId: 'att-bad-src',
        state: 'started',
        kind: 'session',
        source: 'unknown-hook',
      }],
    }],
  }, registry.list(), now);
  assert.deepEqual(
    overlayClean.projects[0].assignments.map(a => a.source),
    ['antigravity-hook', 'codex-hook', undefined],
  );

  const rejected = sanitizeAttempt({
    id: 't3-bad',
    attemptId: 'att-bad',
    state: 'started',
    kind: 'session',
    source: 'untrusted-source',
    sessionKey: 'raw-thread-id',
    worktreeKey: 'C:\\Users\\demo\\wt',
    sequence: -1,
  }, now - 1000, now);
  assert.equal(rejected.kind, 'session');
  assert.equal(rejected.source, undefined);
  assert.equal(rejected.sessionKey, undefined);
  assert.equal(rejected.worktreeKey, undefined);
  assert.equal(rejected.sequence, undefined);

  // source is omitted on non-session records, while valid SHA-256 correlation keys are retained.
  const bound = sanitizeAttempt({
    id: 'slice-1',
    attemptId: 'att-bound',
    state: 'started',
    kind: 'review',
    source: 't3',
    sessionKey: validSessionKey,
    worktreeKey: validWorktreeKey,
    sequence: 1.5,
  }, now - 1000, now);
  assert.equal(bound.kind, 'review');
  assert.equal(bound.source, undefined);
  assert.equal(bound.sessionKey, validSessionKey);
  assert.equal(bound.worktreeKey, validWorktreeKey);
  assert.equal(bound.sequence, undefined);

  // Per-record observedAt / firstObservedAt validation and preservation.
  const runId = '11111111-1111-4111-8111-111111111111';
  assert.throws(() => publishObservation(registry, {
    version: 1, projectId, runId, observedAt: now - 5000,
    assignments: [{ id: 's1', attemptId: 'a1', state: 'started', kind: 'session', observedAt: now - 4000 }],
  }, now), /Invalid dashboard assignment time/);
  assert.throws(() => publishObservation(registry, {
    version: 1, projectId, runId, observedAt: now - 5000,
    assignments: [{
      id: 's1', attemptId: 'a1', state: 'started', kind: 'session',
      observedAt: now - 6000, firstObservedAt: now - 5500,
    }],
  }, now), /Invalid dashboard assignment time/);

  // Same-millisecond sequence tie-breaking overrides reverse lexicographical attemptId hash order.
  const sameTs = now - 2000;
  publishObservation(registry, {
    version: 1,
    projectId,
    runId,
    observedAt: now,
    assignments: [
      {
        id: 'multi-turn',
        attemptId: 'zzz-turn-1',
        state: 'completed',
        kind: 'session',
        source: 't3',
        observedAt: sameTs,
        firstObservedAt: sameTs,
        sequence: 1,
        title: 'Turn 1',
      },
      {
        id: 'multi-turn',
        attemptId: 'aaa-turn-2',
        state: 'started',
        kind: 'session',
        source: 't3',
        observedAt: sameTs,
        firstObservedAt: sameTs,
        sequence: 2,
        title: 'Turn 2',
      },
      {
        id: 'other-thread',
        attemptId: 'other-1',
        state: 'started',
        kind: 'session',
        source: 't3',
        observedAt: now - 4000,
        firstObservedAt: now - 9000,
        title: 'Earlier thread',
      },
    ],
  }, now);

  const read = readObservations(registry.store, registry.list(), now);
  const projectObs = read.projects[0];
  assert.equal(projectObs.observedAt, now);
  assert.deepEqual(
    projectObs.assignments.map(a => [a.attemptId, a.firstObservedAt, a.observedAt, a.sequence]),
    [
      ['other-1', now - 9000, now - 4000, undefined],
      ['zzz-turn-1', sameTs, sameTs, 1],
      ['aaa-turn-2', sameTs, sameTs, 2],
    ],
  );

  // Sticky terminal state per attemptId still holds when a delayed started update arrives.
  publishObservation(registry, {
    version: 1,
    projectId,
    runId,
    observedAt: now,
    assignments: [{
      id: 'multi-turn',
      attemptId: 'zzz-turn-1',
      state: 'started',
      kind: 'session',
      source: 't3',
      observedAt: now,
      sequence: 1,
    }],
  }, now);
  const afterSticky = readObservations(registry.store, registry.list(), now).projects[0];
  assert.equal(afterSticky.assignments.find(a => a.attemptId === 'zzz-turn-1').state, 'completed');
});

test('concurrent same-run-file publishObservation serializes via lockfile and recovers stale locks', async (t) => {
  const { home, json, project, run, scratch } = setup(t);
  const { id: projectId } = json('register', project('lock-demo'));
  const runId = '22222222-2222-4222-8222-222222222222';
  const now = Date.now();

  // Seed one terminal attempt that must never be revived under concurrent writes.
  const seedFile = join(scratch, 'seed.json');
  writeFileSync(seedFile, JSON.stringify({
    version: 1, projectId, runId, observedAt: now - 1000,
    assignments: [{ id: 'done-task', attemptId: 'done-att', state: 'completed', kind: 'session', source: 't3' }],
  }));
  json('publish', seedFile);

  // Launch 8 concurrent publishers targeting the exact same runId file (including one stale revival attempt).
  const files = Array.from({ length: 8 }, (_, idx) => {
    const file = join(scratch, `concurrent-${idx}.json`);
    const assignments = [
      {
        id: `session-${idx}`,
        attemptId: `att-${idx}`,
        state: 'started',
        kind: 'session',
        source: 't3',
        sequence: idx,
        title: `Session ${idx}`,
      },
      ...(idx === 3 ? [{ id: 'done-task', attemptId: 'done-att', state: 'started', kind: 'session', source: 't3' }] : []),
    ];
    writeFileSync(file, JSON.stringify({ version: 1, projectId, runId, observedAt: now, assignments }));
    return file;
  });

  await Promise.all(files.map(file => run('publish', file)));

  const registry = openRegistry(home);
  const read = readObservations(registry.store, registry.list(), Date.now());
  const byAttempt = new Map(read.projects[0].assignments.map(a => [a.attemptId, a]));
  assert.equal(byAttempt.get('done-att')?.state, 'completed', 'terminal state must stay sticky');
  for (let idx = 0; idx < 8; idx += 1) {
    assert.equal(byAttempt.get(`att-${idx}`)?.state, 'started', `missing concurrent update att-${idx}`);
  }
  const lockPath = join(home, '.upshot-dashboard', 'observations', projectId, runId + '.lock');
  assert.equal(existsSync(lockPath), false, 'lockfile must be cleaned up after release');

  // Stale lockfile (>30s old) is recovered automatically.
  writeFileSync(lockPath, JSON.stringify({ pid: 999999, token: 'stale-lock' }), { mode: 0o600 });
  const staleTime = new Date(Date.now() - 35_000);
  utimesSync(lockPath, staleTime, staleTime);
  const afterStaleFile = join(scratch, 'after-stale.json');
  writeFileSync(afterStaleFile, JSON.stringify({
    version: 1, projectId, runId, observedAt: Date.now(),
    assignments: [{ id: 'after-stale', attemptId: 'att-stale', state: 'started', kind: 'session', source: 't3' }],
  }));
  json('publish', afterStaleFile);
  assert.equal(existsSync(lockPath), false);
  const afterStaleRead = readObservations(registry.store, registry.list(), Date.now());
  assert.ok(afterStaleRead.projects[0].assignments.some(a => a.attemptId === 'att-stale'));
});

test('session-only run files bound historical retention to 200 entries while preserving live turns and Upshot runs', (t) => {
  const { home, json, project } = setup(t);
  const { id: projectId } = json('register', project('retention-demo'));
  const registry = openRegistry(home);
  const now = Date.parse('2026-12-18T12:00:00Z');
  const eightDaysAgo = now - 8 * 24 * 60 * 60 * 1000;
  const sessionRunId = '33333333-3333-4333-8333-333333333333';

  // 120 superseded non-terminal turns for one session + 100 >7d stale non-terminal turns + 20 completed turns
  // + 2 live non-terminal turns observed within 7 days = 240 historical + 2 live.
  const assignments = [];
  for (let i = 0; i < 100; i += 1) {
    assignments.push({
      id: `stale-${i}`,
      attemptId: `stale-att-${String(i).padStart(3, '0')}`,
      state: 'started',
      kind: 'session',
      source: 'claude-hook',
      observedAt: eightDaysAgo + i,
      firstObservedAt: eightDaysAgo + i,
    });
  }
  for (let i = 0; i < 120; i += 1) {
    assignments.push({
      id: 'superseded-session',
      attemptId: `sup-att-${String(i).padStart(3, '0')}`,
      state: 'started',
      kind: 'session',
      source: 't3',
      observedAt: now - 500_000 + i,
      firstObservedAt: now - 500_000 + i,
      sequence: i,
    });
  }
  // Latest live turn for superseded-session (supersedes all 120 earlier turns).
  assignments.push({
    id: 'superseded-session',
    attemptId: 'sup-att-live',
    state: 'started',
    kind: 'session',
    source: 't3',
    observedAt: now - 1000,
    firstObservedAt: now - 1000,
    sequence: 120,
  });
  // A second live session within 7 days.
  assignments.push({
    id: 'second-live',
    attemptId: 'second-live-att',
    state: 'started',
    kind: 'session',
    source: 'claude-hook',
    observedAt: now - 2000,
    firstObservedAt: now - 2000,
  });
  for (let i = 0; i < 20; i += 1) {
    assignments.push({
      id: `done-${i}`,
      attemptId: `done-att-${String(i).padStart(3, '0')}`,
      state: 'completed',
      kind: 'session',
      source: 't3',
      observedAt: now - 10_000 + i,
      firstObservedAt: now - 10_000 + i,
    });
  }

  publishObservation(registry, { version: 1, projectId, runId: sessionRunId, observedAt: now, assignments }, now);
  const stored = JSON.parse(readFileSync(
    join(home, '.upshot-dashboard', 'observations', projectId, sessionRunId + '.json'), 'utf8',
  ));
  assert.equal(stored.assignments.length, 202, 'expected 2 live + 200 most recent historical attempts');
  const ids = new Set(stored.assignments.map(a => a.attemptId));
  assert.equal(ids.has('sup-att-live'), true);
  assert.equal(ids.has('second-live-att'), true);
  assert.equal(ids.has('done-att-019'), true);
  assert.equal(ids.has('stale-att-000'), false, 'oldest >7d stale non-terminal turn must be pruned');
  assert.equal(ids.has('stale-att-039'), false, 'first 40 oldest historical attempts must be pruned');
  assert.equal(ids.has('stale-att-040'), true, '200th most recent historical attempt must be retained');

  // Non-session Upshot run files are never pruned even beyond 200 entries.
  const upshotRunId = '44444444-4444-4444-8444-444444444444';
  const upshotAssignments = Array.from({ length: 225 }, (_, i) => ({
    id: `slice-${i}`,
    attemptId: `slice-att-${i}`,
    state: 'completed',
    observedAt: now - 100_000 + i,
    firstObservedAt: now - 100_000 + i,
  }));
  publishObservation(registry, {
    version: 1, projectId, runId: upshotRunId, observedAt: now, assignments: upshotAssignments,
  }, now);
  const storedUpshot = JSON.parse(readFileSync(
    join(home, '.upshot-dashboard', 'observations', projectId, upshotRunId + '.json'), 'utf8',
  ));
  assert.equal(storedUpshot.assignments.length, 225, 'Upshot non-session run files must never be pruned');
});

test('dashboard publish --worktree attaches linked-worktree worktreeKey only for true linked worktrees of projectId', (t) => {
  const { home, json, scratch } = setup(t);
  const mainRepo = join(scratch, 'wt-main');
  const linkedWt = join(scratch, 'wt-linked');
  const otherRepo = join(scratch, 'wt-other');
  const otherWt = join(scratch, 'wt-other-linked');
  mkdirSync(mainRepo, { recursive: true });
  mkdirSync(otherRepo, { recursive: true });

  const runGit = (cwd, args) => execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
  });
  for (const dir of [mainRepo, otherRepo]) {
    runGit(dir, ['init', '-b', 'main']);
    runGit(dir, ['config', 'user.email', 'test@example.com']);
    runGit(dir, ['config', 'user.name', 'Test User']);
    writeFileSync(join(dir, 'README.md'), '# test\n');
    runGit(dir, ['add', '.']);
    runGit(dir, ['commit', '-m', 'init']);
  }
  runGit(mainRepo, ['worktree', 'add', '-b', 'feat-1', linkedWt]);
  runGit(otherRepo, ['worktree', 'add', '-b', 'other-1', otherWt]);

  const entry = json('register', mainRepo, '--name', 'Main');
  const expectedKey = createHash('sha256').update(realpathSync.native(linkedWt)).digest('hex');
  const explicitKey = createHash('sha256').update('explicit-wt').digest('hex');
  const now = Date.now();
  const runId = '55555555-5555-4555-8555-555555555555';

  // Publishing with --worktree pointing to linkedWt attaches worktreeKey while preserving explicit worktreeKey.
  const file1 = join(scratch, 'pub-linked.json');
  writeFileSync(file1, JSON.stringify({
    version: 1, projectId: entry.id, runId, observedAt: now,
    assignments: [
      { id: 't1', attemptId: 'a1', state: 'started', title: 'Derived wt' },
      { id: 't2', attemptId: 'a2', state: 'started', title: 'Explicit wt', worktreeKey: explicitKey },
    ],
  }));
  json('publish', file1, '--worktree', linkedWt);

  // Publishing with --worktree pointing to primary checkout, another repo's linked worktree, or UNC omits worktreeKey.
  const file2 = join(scratch, 'pub-primary.json');
  writeFileSync(file2, JSON.stringify({
    version: 1, projectId: entry.id, runId, observedAt: now,
    assignments: [{ id: 't3', attemptId: 'a3', state: 'started', title: 'Primary' }],
  }));
  json('publish', file2, '--worktree', mainRepo);

  const file3 = join(scratch, 'pub-other.json');
  writeFileSync(file3, JSON.stringify({
    version: 1, projectId: entry.id, runId, observedAt: now,
    assignments: [{ id: 't4', attemptId: 'a4', state: 'started', title: 'Other repo' }],
  }));
  json('publish', file3, '--worktree', otherWt);

  const file4 = join(scratch, 'pub-unc.json');
  writeFileSync(file4, JSON.stringify({
    version: 1, projectId: entry.id, runId, observedAt: now,
    assignments: [{ id: 't5', attemptId: 'a5', state: 'started', title: 'UNC' }],
  }));
  json('publish', file4, '--worktree', '\\\\server\\share\\wt');

  const stored = JSON.parse(readFileSync(
    join(home, '.upshot-dashboard', 'observations', entry.id, runId + '.json'), 'utf8',
  ));
  const byId = new Map(stored.assignments.map(a => [a.id, a]));
  assert.equal(byId.get('t1').worktreeKey, expectedKey);
  assert.equal(byId.get('t2').worktreeKey, explicitKey);
  assert.equal(byId.get('t3').worktreeKey, undefined);
  assert.equal(byId.get('t4').worktreeKey, undefined);
  assert.equal(byId.get('t5').worktreeKey, undefined);
});

test('staged dashboard snapshot includes passive linked worktrees without leaking paths or inflating activeCount', (t) => {
  const { json, project, scratch } = setup(t);
  const root = project('atlas');
  const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], {
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test User',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test User',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
    stdio: 'ignore',
  });
  git(root, 'checkout', '-B', 'main');
  git(root, 'add', '.');
  git(root, 'commit', '-m', 'chore: initial');
  const linked = join(scratch, 'atlas-wt-feature');
  git(root, 'worktree', 'add', '-b', 'feat/worktree-check', linked);
  writeFileSync(join(linked, 'scratch-edit.txt'), 'dirty\n', 'utf8');

  const entry = json('register', root, '--name', 'Atlas');
  const now = Date.now();
  const evidence = join(scratch, 'empty-evidence.json');
  writeFileSync(evidence, JSON.stringify({
    version: 1,
    projects: [{ id: entry.id, observedAt: now, assignments: [] }],
  }));

  const result = json('snapshot', '--observations', evidence, '--stage');
  const [proj] = result.snapshot.projects;
  assert.equal(proj.sources.worktrees, 'available');
  assert.equal(proj.worktrees.length, 1);
  assert.equal(proj.worktrees[0].label, 'atlas-wt-feature');
  assert.equal(proj.worktrees[0].branch, 'feat/worktree-check');
  assert.equal(proj.worktrees[0].dirty, true);
  assert.equal(proj.worktrees[0].ahead, 0);
  assert.equal(proj.worktrees[0].behind, 0);
  assert.deepEqual(proj.activeCount, { coverage: 'complete', verified: 0 });
  assert.deepEqual(result.snapshot.activeCount, { coverage: 'complete', verified: 0 });
  assert.deepEqual(result.snapshot.pools, []);

  const html = readFileSync(join(result.sessionDir, 'content', 'dashboard.html'), 'utf8');
  assert.equal(html.includes(linked), false, 'staged HTML must not leak raw linked worktree path');
  assert.equal(html.includes(root), false, 'staged HTML must not leak raw repository path');
  assert.equal(JSON.stringify(result.snapshot).includes(linked), false, 'snapshot JSON must not leak raw worktree path');
});

test('dashboard t3-publish CLI persists unbound sessions concurrently without lost updates or privacy leaks', async (t) => {
  const { command, home, json, project, run, scratch } = setup(t);
  const root = project('t3-cli-demo');
  const entry = json('register', root, '--name', 'T3 Demo');
  const now = Date.now();
  const stamp = time => new Date(time).toISOString();
  const sha = text => createHash('sha256').update(text).digest('hex');

  // Launch 6 concurrent `dashboard t3-publish FILE` processes targeting the same registered project.
  const files = Array.from({ length: 6 }, (_, idx) => {
    const file = join(scratch, `t3-input-${idx}.json`);
    const threadId = `cli-thread-${idx}`;
    const runId = `cli-run-${idx}`;
    writeFileSync(file, JSON.stringify({
      version: 1,
      bindings: [],
      projects: [{ id: 't3-proj', workspaceRoot: root }],
      reads: [{
        thread: {
          threadId,
          projectId: 't3-proj',
          worktreePath: null,
          activeRunId: runId,
          latestRunId: runId,
          status: 'running',
          title: `SECRET_CLI_TITLE_${idx}`,
        },
        recentRuns: [{
          runId,
          status: 'running',
          model: 'DemoModel',
          executedModel: 'DemoModel-v2',
          requestedAt: stamp(now - 5000 + idx),
          startedAt: stamp(now - 4000 + idx),
          completedAt: null,
        }],
        checkedAt: now - 1000,
        items: [{ text: `SECRET_CLI_PROMPT_${idx}` }],
      }],
    }));
    return file;
  });

  const results = await Promise.all(files.map(file => run('t3-publish', file)));
  for (const res of results) {
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.version, 1);
    assert.equal(parsed.projectsUpdated, 1);
    assert.equal(parsed.sessionsPublished, 1);
    assert.doesNotMatch(res.stdout, /SECRET_CLI_|cli-thread-|cli-run-/);
  }

  // Every concurrent session survived without lost updates and integrates cleanly into snapshot + staged HTML.
  const { snapshot, sessionDir } = json('snapshot', '--stage');
  const proj = snapshot.projects.find(item => item.id === entry.id);
  assert.equal(proj.sources.assignments, 'partial');
  assert.deepEqual(proj.activeCount, { coverage: 'incomplete', verified: 6 });
  const taskIds = new Set(proj.tasks.map(task => task.id));
  for (let idx = 0; idx < 6; idx += 1) {
    const expectedId = 't3-' + sha(`t3:cli-thread-${idx}`).slice(0, 16);
    assert.equal(taskIds.has(expectedId), true, `missing concurrent t3-publish session ${idx}`);
  }
  for (const task of proj.tasks) {
    assert.equal(task.kind, 'session');
    assert.equal(task.role, 'Session');
    assert.equal(task.source, 't3');
    assert.equal(task.harness, 'T3');
    assert.equal(task.sessionKey, undefined);
    assert.equal(task.worktreeKey, undefined);
    assert.equal(task.sequence, undefined);
  }
  const stagedHtml = readFileSync(join(sessionDir, 'content', 'dashboard.html'), 'utf8');
  assert.doesNotMatch(stagedHtml, /SECRET_CLI_|cli-thread-|cli-run-/);
  assert.equal(stagedHtml.includes(root), false, 'staged HTML must never contain raw repository root path');

  // Lockfile cleaned up and invalid invocation returns exit code 2.
  const runHex = sha('upshot-t3-sessions-v1:' + entry.id).slice(0, 32);
  const expectedRunId = [
    runHex.slice(0, 8),
    runHex.slice(8, 12),
    '5' + runHex.slice(13, 16),
    ((parseInt(runHex[16], 16) & 0x3) | 0x8).toString(16) + runHex.slice(17, 20),
    runHex.slice(20, 32),
  ].join('-');
  assert.equal(existsSync(join(home, '.upshot-dashboard', 'observations', entry.id, expectedRunId + '.lock')), false);
  assert.equal(command('t3-publish').code, 2);
  assert.equal(command('t3-publish', join(scratch, 'missing.json')).code, 2);
});

test('dashboard hooks status, enable, and disable manage multi-harness hooks.json with script gating, env precedence, and unsafe-file protection', (t) => {
  const { home, scratch } = setup(t);
  const runHooks = (args, extraEnv = {}) => {
    const env = { ...process.env, HOME: home, USERPROFILE: home, ...extraEnv };
    for (const key of ['UPSHOT_CLAUDE_ACTIVITY_HOOK', 'UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK', 'UPSHOT_CODEX_ACTIVITY_HOOK', 'CODEX_HOME']) {
      if (!Object.hasOwn(extraEnv, key)) delete env[key];
    }
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', 'hooks', ...args], {
      cwd: scratch, env, encoding: 'utf8', windowsHide: true,
    });
    return { code: status, stdout, stderr };
  };
  const jsonHooks = (args, extraEnv = {}) => {
    const result = runHooks(args, extraEnv);
    assert.equal(result.code, 0, result.stderr);
    return JSON.parse(result.stdout);
  };

  // Default state is all-disabled with claude, antigravity, and codex scripts all available.
  const initialStatus = jsonHooks(['status']);
  assert.equal(initialStatus.envOverrideActive, false);
  assert.deepEqual(initialStatus.harnesses.claude, {
    harness: 'claude',
    configured: false,
    envVar: 'UPSHOT_CLAUDE_ACTIVITY_HOOK',
    envOverride: null,
    effective: false,
    scriptAvailable: true,
    envOverrideActive: false,
  });
  assert.deepEqual(initialStatus.harnesses.antigravity, {
    harness: 'antigravity',
    configured: false,
    envVar: 'UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK',
    envOverride: null,
    effective: false,
    scriptAvailable: true,
    envOverrideActive: false,
  });
  assert.equal(initialStatus.harnesses.codex.configured, false);
  assert.equal(initialStatus.harnesses.codex.scriptAvailable, true);
  assert.equal(initialStatus.harnesses.codex.registered, false);
  assert.equal(initialStatus.harnesses.codex.targetExists, false);
  assert.equal(initialStatus.harnesses.codex.commandCurrent, false);
  assert.match(initialStatus.harnesses.codex.trustNote, /\/hooks/);
  assert.equal(existsSync(join(home, '.codex')), false);
  assert.deepEqual(jsonHooks(['status', '--harness', 'all']), initialStatus);
  assert.deepEqual(jsonHooks(['status', '--harness', 'claude']), initialStatus.harnesses.claude);
  assert.deepEqual(jsonHooks(['status', '--harness', 'antigravity']), initialStatus.harnesses.antigravity);
  assert.deepEqual(jsonHooks(['status', '--harness', 'codex']), initialStatus.harnesses.codex);

  const hooksFile = join(home, '.upshot-dashboard', 'hooks.json');
  assert.equal(existsSync(hooksFile), false);

  // Bare enable enables claude and antigravity, and skips codex when ~/.codex is absent without creating ~/.codex.
  const bareEnabled = jsonHooks(['enable']);
  assert.equal(bareEnabled.envOverrideActive, false);
  assert.equal(bareEnabled.harnesses.claude.configured, true);
  assert.equal(bareEnabled.harnesses.claude.effective, true);
  assert.equal(bareEnabled.harnesses.antigravity.configured, true);
  assert.equal(bareEnabled.harnesses.antigravity.scriptAvailable, true);
  assert.equal(bareEnabled.harnesses.antigravity.effective, true);
  assert.equal(bareEnabled.harnesses.codex.configured, false);
  assert.equal(bareEnabled.harnesses.codex.scriptAvailable, true);
  assert.equal(bareEnabled.harnesses.codex.registered, false);
  assert.equal(bareEnabled.harnesses.codex.skipped, true);
  assert.equal(bareEnabled.harnesses.codex.reason, 'codex-home-absent');
  assert.match(bareEnabled.harnesses.codex.note, /--harness codex/i);
  assert.equal(existsSync(join(home, '.codex')), false);
  assert.match(bareEnabled.note, /--harness codex/i);
  assert.deepEqual(JSON.parse(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: true,
    antigravityActivity: true,
    codexActivity: false,
  });

  // Per-harness env precedence: "0" force-disables over hooks.json: true; "1" enables over hooks.json: false.
  const statusZero = jsonHooks(['status', '--harness', 'claude'], { UPSHOT_CLAUDE_ACTIVITY_HOOK: '0' });
  assert.equal(statusZero.configured, true);
  assert.equal(statusZero.envOverride, '0');
  assert.equal(statusZero.effective, false);
  assert.equal(statusZero.envOverrideActive, true);
  assert.match(statusZero.note, /UPSHOT_CLAUDE_ACTIVITY_HOOK="0"/);

  const statusAgZero = jsonHooks(['status', '--harness', 'antigravity'], { UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '0' });
  assert.equal(statusAgZero.configured, true);
  assert.equal(statusAgZero.envOverride, '0');
  assert.equal(statusAgZero.scriptAvailable, true);
  assert.equal(statusAgZero.effective, false);
  assert.equal(statusAgZero.envOverrideActive, true);
  assert.match(statusAgZero.note, /UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="0"/);

  const statusCodexOne = jsonHooks(['status', '--harness', 'codex'], { UPSHOT_CODEX_ACTIVITY_HOOK: '1' });
  assert.equal(statusCodexOne.configured, false);
  assert.equal(statusCodexOne.envOverride, '1');
  assert.equal(statusCodexOne.scriptAvailable, true);
  assert.equal(statusCodexOne.effective, true);
  assert.equal(statusCodexOne.envOverrideActive, true);
  assert.match(statusCodexOne.note, /UPSHOT_CODEX_ACTIVITY_HOOK="1"/);

  const enabledUnderZero = jsonHooks(['enable', '--harness', 'claude'], { UPSHOT_CLAUDE_ACTIVITY_HOOK: '0' });
  assert.equal(enabledUnderZero.configured, true);
  assert.equal(enabledUnderZero.envOverride, '0');
  assert.equal(enabledUnderZero.effective, false);
  assert.equal(enabledUnderZero.envOverrideActive, true);
  assert.match(enabledUnderZero.note, /UPSHOT_CLAUDE_ACTIVITY_HOOK="0"/);

  // Disable under UPSHOT_CLAUDE_ACTIVITY_HOOK="1" persists false for claude while preserving antigravityActivity: true.
  const disabledUnderOne = jsonHooks(['disable', '--harness', 'claude'], { UPSHOT_CLAUDE_ACTIVITY_HOOK: '1' });
  assert.equal(disabledUnderOne.configured, false);
  assert.equal(disabledUnderOne.envOverride, '1');
  assert.equal(disabledUnderOne.effective, true);
  assert.equal(disabledUnderOne.envOverrideActive, true);
  assert.match(disabledUnderOne.note, /UPSHOT_CLAUDE_ACTIVITY_HOOK="1"/);
  assert.deepEqual(JSON.parse(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: false,
    antigravityActivity: true,
    codexActivity: false,
  });

  // Disable antigravity under UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="1" persists false and warns explicitly.
  const agDisabledUnderOne = jsonHooks(['disable', '--harness', 'antigravity'], { UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '1' });
  assert.equal(agDisabledUnderOne.configured, false);
  assert.equal(agDisabledUnderOne.envOverride, '1');
  assert.equal(agDisabledUnderOne.effective, true);
  assert.equal(agDisabledUnderOne.envOverrideActive, true);
  assert.match(agDisabledUnderOne.note, /UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="1"/);
  assert.deepEqual(JSON.parse(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: false,
    antigravityActivity: false,
    codexActivity: false,
  });

  // Legacy Claude-only hooks.json reads cleanly with omitted harness keys defaulting to false.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true }) + '\n', { mode: 0o600 });
  const legacyStatus = jsonHooks(['status']);
  assert.equal(legacyStatus.harnesses.claude.configured, true);
  assert.equal(legacyStatus.harnesses.antigravity.configured, false);
  assert.equal(legacyStatus.harnesses.codex.configured, false);

  // Non-boolean harness key fails closed to all-false.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, codexActivity: 'yes' }) + '\n', { mode: 0o600 });
  const badTypeStatus = jsonHooks(['status']);
  assert.equal(badTypeStatus.harnesses.claude.configured, false);
  assert.equal(badTypeStatus.harnesses.antigravity.configured, false);
  assert.equal(badTypeStatus.harnesses.codex.configured, false);

  // Unsafe POSIX permissions fail closed on status.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: true, codexActivity: true }) + '\n', { mode: 0o600 });
  const enforcePosixPermissions = process.platform !== 'win32';
  if (enforcePosixPermissions) {
    chmodSync(hooksFile, 0o644);
    const unsafePermStatus = jsonHooks(['status']);
    assert.equal(unsafePermStatus.harnesses.claude.configured, false);
    assert.equal(unsafePermStatus.harnesses.antigravity.configured, false);
    assert.equal(unsafePermStatus.harnesses.codex.configured, false);
    chmodSync(hooksFile, 0o600);
  }

  // Disable cleanly without override.
  const disabledAll = jsonHooks(['disable']);
  assert.equal(disabledAll.envOverrideActive, false);
  assert.equal(disabledAll.harnesses.claude.configured, false);
  assert.equal(disabledAll.harnesses.antigravity.configured, false);
  assert.equal(disabledAll.harnesses.codex.configured, false);

  // Hardlinked hooks.json fails closed on status and is rejected on write.
  rmSync(hooksFile);
  const external = join(scratch, 'external-hooks.json');
  writeFileSync(external, JSON.stringify({ version: 1, claudeActivity: true }));
  linkSync(external, hooksFile);
  const hardlinkStatus = jsonHooks(['status']);
  assert.equal(hardlinkStatus.harnesses.claude.configured, false);
  assert.equal(runHooks(['enable']).code, 2);
  assert.equal(runHooks(['disable']).code, 2);
  rmSync(hooksFile);

  // Simulated full plugin root & hooks-stripped ZIP via hooks-config.mjs API.
  const store = join(realpathSync.native(home), '.upshot-dashboard');
  const fullPluginRoot = join(scratch, 'full-plugin');
  mkdirSync(join(fullPluginRoot, 'scripts'), { recursive: true });
  for (const file of ['claude-activity-hook.cjs', 'antigravity-activity-hook.cjs', 'codex-activity-hook.cjs']) {
    writeFileSync(join(fullPluginRoot, 'scripts', file), '// stub\n');
  }
  const strippedPluginRoot = join(scratch, 'stripped-plugin');
  mkdirSync(strippedPluginRoot, { recursive: true });

  // Hooks-stripped ZIP refuses explicit enable and persists no true flags on bare enable.
  assert.throws(() => setActivityHooks(store, true, { harness: 'claude', env: {}, pluginRoot: strippedPluginRoot }), /not installed/i);
  const strippedRes = setActivityHooks(store, true, { harness: 'all', env: {}, pluginRoot: strippedPluginRoot });
  assert.equal(strippedRes.harnesses.claude.scriptAvailable, false);
  assert.equal(strippedRes.harnesses.antigravity.scriptAvailable, false);
  assert.equal(strippedRes.harnesses.codex.scriptAvailable, false);
  assert.equal(existsSync(hooksFile), false);

  // Per-harness enable/disable preserves untouched harness flags, and setClaudeActivityHook stays compatible.
  setActivityHooks(store, true, { harness: 'antigravity', env: {}, pluginRoot: fullPluginRoot });
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: false, antigravityActivity: true, codexActivity: false });
  setActivityHooks(store, true, { harness: 'codex', env: {}, pluginRoot: fullPluginRoot });
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: false, antigravityActivity: true, codexActivity: true });
  const claudeWrap = setClaudeActivityHook(store, true, {}, { pluginRoot: fullPluginRoot });
  assert.equal(claudeWrap.configured, true);
  assert.equal(claudeWrap.effective, true);
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: true, antigravityActivity: true, codexActivity: true });

  // Running bare enable from a hooks-stripped plugin root preserves already-enabled flags in shared hooks.json.
  const strippedPreserved = setActivityHooks(store, true, { harness: 'all', env: {}, pluginRoot: strippedPluginRoot });
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: true, antigravityActivity: true, codexActivity: true });
  assert.equal(strippedPreserved.harnesses.claude.configured, true);
  assert.equal(strippedPreserved.harnesses.claude.scriptAvailable, false);
  assert.equal(strippedPreserved.harnesses.claude.effective, false);
  assert.equal(strippedPreserved.harnesses.claude.skipped, true);
  assert.match(strippedPreserved.harnesses.claude.note, /left unchanged \(already enabled in hooks\.json\)/);
  assert.doesNotMatch(strippedPreserved.harnesses.claude.note, /left disabled/i);

  setActivityHooks(store, false, { harness: 'antigravity', env: {}, pluginRoot: fullPluginRoot });
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: true });
  const codexEnvStatus = resolveHooksStatus(store, {
    harness: 'codex',
    env: { UPSHOT_CODEX_ACTIVITY_HOOK: '0' },
    pluginRoot: fullPluginRoot,
  });
  assert.equal(codexEnvStatus.configured, true);
  assert.equal(codexEnvStatus.envOverride, '0');
  assert.equal(codexEnvStatus.effective, false);
  assert.equal(codexEnvStatus.envOverrideActive, true);
  const agEnvOneFull = resolveHooksStatus(store, {
    harness: 'antigravity',
    env: { UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '1' },
    pluginRoot: fullPluginRoot,
  });
  assert.equal(agEnvOneFull.configured, false);
  assert.equal(agEnvOneFull.envOverride, '1');
  assert.equal(agEnvOneFull.scriptAvailable, true);
  assert.equal(agEnvOneFull.effective, true);
  assert.equal(agEnvOneFull.envOverrideActive, true);
  assert.match(agEnvOneFull.note, /UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="1"/);

  // Invalid subcommand, invalid --harness value, or extra argument fails with code 2.
  assert.equal(runHooks(['unknown']).code, 2);
  assert.equal(runHooks(['status', '--harness', 'other']).code, 2);
  assert.equal(runHooks(['enable', '--harness', 'other']).code, 2);
  assert.equal(runHooks(['status', 'extra']).code, 2);
});

test('mergeAttempt carries forward omitted descriptive and correlation fields while keeping explicit values and sticky terminals', (t) => {
  const { project } = setup(t);
  const root = project('carry-demo');
  const now = Date.parse('2026-12-19T00:00:00Z');
  const sha = text => createHash('sha256').update(text).digest('hex');
  const sessionKey = sha('session-1');
  const worktreeKey = sha('worktree-1');

  // sanitizeAttempt and sanitizeOverlayEvidence accept kind: "plan" and snapshot maps it to role: "Planning" at Tier 1.
  const planAttempt = sanitizeAttempt({
    id: 'plan-task',
    attemptId: 'plan-att-1',
    state: 'started',
    kind: 'plan',
    source: 'claude-hook',
    sessionKey,
    worktreeKey,
    sequence: 2,
    sliceRef: 'demo/1',
    title: 'Draft architecture plan',
    modelId: 'model-a',
    actualModelId: 'model-a-high',
    harness: 'harness-a',
    subscription: 'Sub A',
    rationale: 'Frontier planner',
    learning: { summary: 'Clear structure', detail: 'Scoped cleanly' },
    startedAt: now - 30_000,
    poolIds: ['pool-a', 'pool-b'],
  }, now - 30_000, now);
  assert.equal(planAttempt.kind, 'plan');
  assert.equal(planAttempt.source, undefined, 'source is only allowed on kind: "session"');

  const overlay = sanitizeOverlayEvidence({
    version: 1,
    observedAt: now,
    projects: [{
      id: 'proj-1',
      observedAt: now,
      assignments: [{ id: 'plan-task', attemptId: 'plan-att-1', state: 'started', kind: 'plan', title: 'Overlay plan' }],
    }],
  }, [{ id: 'proj-1', path: root, name: 'Carry' }], now);
  assert.equal(overlay.projects[0].assignments[0].kind, 'plan');

  // Concise terminal update carries forward all omitted descriptive/correlation fields while explicit values win.
  const attempts = new Map();
  mergeAttempt(attempts, { ...planAttempt, firstObservedAt: now - 30_000 });
  const conciseComplete = sanitizeAttempt({
    id: 'plan-task',
    attemptId: 'plan-att-1',
    state: 'completed',
    actualModelId: 'model-a-final',
    endedAt: now - 1000,
  }, now - 1000, now);
  mergeAttempt(attempts, { ...conciseComplete, firstObservedAt: now - 1000 });

  const merged = attempts.get('plan-att-1');
  assert.equal(merged.state, 'completed');
  assert.equal(merged.startedAt, now - 30_000);
  assert.equal(merged.endedAt, now - 1000);
  assert.equal(merged.firstObservedAt, now - 30_000);
  assert.equal(merged.kind, 'plan');
  assert.equal(merged.sessionKey, sessionKey);
  assert.equal(merged.worktreeKey, worktreeKey);
  assert.equal(merged.sequence, 2);
  assert.equal(merged.sliceRef, 'demo/1');
  assert.equal(merged.title, 'Draft architecture plan');
  assert.equal(merged.modelId, 'model-a');
  assert.equal(merged.actualModelId, 'model-a-final');
  assert.equal(merged.harness, 'harness-a');
  assert.equal(merged.subscription, 'Sub A');
  assert.equal(merged.rationale, 'Frontier planner');
  assert.deepEqual(merged.learning, { summary: 'Clear structure', detail: 'Scoped cleanly' });
  assert.deepEqual(merged.poolIds, ['pool-a', 'pool-b']);

  // Delayed non-terminal update cannot revive terminal state or overwrite explicit fields.
  const delayed = sanitizeAttempt({
    id: 'plan-task',
    attemptId: 'plan-att-1',
    state: 'started',
    title: 'Stale title',
  }, now, now);
  mergeAttempt(attempts, { ...delayed, firstObservedAt: now });
  assert.equal(attempts.get('plan-att-1').state, 'completed');
  assert.equal(attempts.get('plan-att-1').title, 'Draft architecture plan');

  // Snapshot maps kind: "plan" to role: "Planning" and keeps it at Tier 1.
  const snapshot = buildDashboardSnapshot(
    [{ id: 'proj-1', path: root, name: 'Carry' }],
    { projects: [{ id: 'proj-1', observedAt: now, assignments: [merged] }] },
    'proj-1',
    now,
  );
  assert.equal(snapshot.projects[0].tasks[0].role, 'Planning');
  assert.equal(snapshot.projects[0].tasks[0].title, 'Draft architecture plan');
  assert.equal(snapshot.projects[0].tasks[0].startedAt, new Date(now - 30_000).toISOString());
  assert.equal(snapshot.projects[0].tasks[0].endedAt, new Date(now - 1000).toISOString());
});

test('single-line dashboard publish CLI supports Implementation, Planning, and Review with carry-forward, strict validation, and Tier-3 deduplication', (t) => {
  const { command, home, json, scratch } = setup(t);
  const runGit = (cwd, args) => execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
  });
  const initRepo = (name) => {
    const dir = join(scratch, name);
    cpSync(new URL('./fixtures/slice-browser/', import.meta.url), dir, { recursive: true });
    runGit(dir, ['init', '-b', 'main']);
    runGit(dir, ['config', 'user.email', 'test@example.com']);
    runGit(dir, ['config', 'user.name', 'Test User']);
    runGit(dir, ['add', '.']);
    runGit(dir, ['commit', '-m', 'init']);
    return realpathSync.native(dir);
  };

  const mainRepo = initRepo('cli-pub-main');
  const linkedWt = join(scratch, 'cli-pub-linked');
  const secondLinkedWt = join(scratch, 'cli-pub-linked-2');
  runGit(mainRepo, ['worktree', 'add', '-b', 'feat-slice-4', linkedWt]);
  runGit(mainRepo, ['worktree', 'add', '-b', 'feat-slice-4b', secondLinkedWt]);
  const canonicalLinked = realpathSync.native(linkedWt);
  const expectedLinkedKey = createHash('sha256').update(canonicalLinked).digest('hex');

  const otherRepo = initRepo('cli-pub-other');
  const unregRepo = initRepo('cli-pub-unregistered');

  const entry = json('register', mainRepo, '--name', 'Main');
  const runId = '66666666-6666-4666-8666-666666666666';
  const hookRunId = '77777777-7777-4777-8777-777777777777';
  const now = Date.now();
  const tStart = now - 20_000;
  const tBeat = now - 10_000;
  const tEnd = now - 2_000;

  // Helper to run publish with a specific cwd.
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const publishIn = (cwd, ...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', 'publish', ...args], {
      cwd, env, encoding: 'utf8', windowsHide: true,
    });
    return { code: status, stdout, stderr };
  };

  // 1. Implementation slice started via single-line flags with --worktree and repeatable --pool.
  const implStart = json(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'slice-impl',
    '--attempt', 'slice-impl-att-1',
    '--state', 'started',
    '--slice', 'saved-workspaces/4',
    '--title', 'Implement single-line publish',
    '--model', 'model-impl',
    '--harness', 'harness-impl',
    '--worktree', linkedWt,
    '--observed-at', String(tStart),
    '--rationale', 'Fastest eligible worker',
    '--subscription', 'Included plan',
    '--pool', 'pool-alpha',
    '--pool', 'pool-beta',
  );
  assert.equal(implStart.published, true);
  assert.equal(implStart.projectId, entry.id);
  assert.equal(implStart.runId, runId);

  // Heartbeat without --started-at preserves original startedAt and all descriptive metadata.
  const implBeat = json(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'slice-impl',
    '--attempt', 'slice-impl-att-1',
    '--state', 'started',
    '--observed-at', String(tBeat),
  );
  assert.equal(implBeat.published, true);

  // 2. Planning attempt (--kind plan) resolving project from --worktree (linked) and deduplicating Tier-3 hook bar.
  const planStart = json(
    'publish',
    '--run', runId,
    '--id', 'plan-author',
    '--attempt', 'plan-author-att-1',
    '--kind', 'plan',
    '--state', 'started',
    '--title', 'Author reliability plan',
    '--model', 'model-planner',
    '--harness', 'harness-planner',
    '--worktree', linkedWt,
    '--observed-at', String(tStart),
  );
  assert.equal(planStart.published, true);
  assert.equal(planStart.projectId, entry.id);

  // Seed an active Tier-3 claude-hook session in the same linked worktree.
  const hookFile = join(scratch, 'hook-session.json');
  writeFileSync(hookFile, JSON.stringify({
    version: 1,
    projectId: entry.id,
    runId: hookRunId,
    observedAt: tBeat,
    assignments: [{
      id: 'claude-hook-wt',
      attemptId: 'claude-hook-wt-t1',
      state: 'started',
      kind: 'session',
      source: 'claude-hook',
      worktreeKey: expectedLinkedKey,
      title: 'Claude Code · feat-slice-4',
      harness: 'claude-code',
      startedAt: tStart,
    }],
  }));
  json('publish', hookFile);

  // Active Tier-1 assignments suppress the Tier-3 hook session in the same linked worktree.
  const snapActive = json('snapshot').snapshot;
  const projActive = snapActive.projects.find(p => p.id === entry.id);
  assert.equal(projActive.tasks.some(task => task.kind === 'session'), false, 'Tier-3 hook bar must be deduplicated');
  const activePlan = projActive.tasks.find(task => task.role === 'Planning');
  assert.ok(activePlan, 'expected Planning task in snapshot');
  assert.equal(activePlan.title, 'Author reliability plan');
  assert.equal(activePlan.startedAt, new Date(tStart).toISOString());

  // 3. Review attempt (--kind review) with same-repo primary checkout --worktree (accepted without worktreeKey).
  const reviewStart = json(
    'publish',
    '--project-path', mainRepo,
    '--run', runId,
    '--id', 'review-slice-4',
    '--attempt', 'review-slice-4-att-1',
    '--kind', 'review',
    '--state', 'started',
    '--slice', 'saved-workspaces/4',
    '--title', 'Review slice 4',
    '--model', 'model-reviewer',
    '--harness', 'harness-reviewer',
    '--worktree', mainRepo,
    '--observed-at', String(tStart),
  );
  assert.equal(reviewStart.published, true);

  // Concise terminal updates preserve startedAt, sliceRef, title, modelId, harness, worktreeKey, and poolIds.
  json(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'slice-impl',
    '--attempt', 'slice-impl-att-1',
    '--state', 'completed',
    '--actual-model', 'model-impl-v2',
    '--observed-at', String(tEnd),
  );
  json(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'plan-author',
    '--attempt', 'plan-author-att-1',
    '--state', 'completed',
    '--observed-at', String(tEnd),
  );
  json(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'review-slice-4',
    '--attempt', 'review-slice-4-att-1',
    '--state', 'completed',
    '--observed-at', String(tEnd),
  );

  // Running inside a linked worktree WITHOUT --worktree must resolve the project from cwd but NOT auto-attach worktreeKey.
  const cwdPublish = publishIn(
    linkedWt,
    '--run', runId,
    '--id', 'cwd-no-wt',
    '--attempt', 'cwd-no-wt-att-1',
    '--state', 'started',
    '--title', 'Coordinator in linked worktree',
    '--observed-at', String(tBeat),
  );
  assert.equal(cwdPublish.code, 0, cwdPublish.stderr);
  assert.equal(JSON.parse(cwdPublish.stdout).published, true);

  const storedRun = JSON.parse(readFileSync(
    join(home, '.upshot-dashboard', 'observations', entry.id, runId + '.json'), 'utf8',
  ));
  const storedById = new Map(storedRun.assignments.map(a => [a.id, a]));
  const storedImpl = storedById.get('slice-impl');
  assert.equal(storedImpl.state, 'completed');
  assert.equal(storedImpl.startedAt, tStart);
  assert.equal(storedImpl.endedAt, tEnd);
  assert.equal(storedImpl.sliceRef, 'saved-workspaces/4');
  assert.equal(storedImpl.title, 'Implement single-line publish');
  assert.equal(storedImpl.modelId, 'model-impl');
  assert.equal(storedImpl.actualModelId, 'model-impl-v2');
  assert.equal(storedImpl.harness, 'harness-impl');
  assert.equal(storedImpl.worktreeKey, expectedLinkedKey);
  assert.deepEqual(storedImpl.poolIds, ['pool-alpha', 'pool-beta']);

  const storedPlan = storedById.get('plan-author');
  assert.equal(storedPlan.kind, 'plan');
  assert.equal(storedPlan.state, 'completed');
  assert.equal(storedPlan.startedAt, tStart);
  assert.equal(storedPlan.endedAt, tEnd);
  assert.equal(storedPlan.worktreeKey, expectedLinkedKey);

  const storedReview = storedById.get('review-slice-4');
  assert.equal(storedReview.kind, 'review');
  assert.equal(storedReview.state, 'completed');
  assert.equal(storedReview.worktreeKey, undefined, 'primary checkout --worktree must not attach worktreeKey');

  const storedCwd = storedById.get('cwd-no-wt');
  assert.equal(storedCwd.worktreeKey, undefined, 'omitting --worktree must never auto-attach process.cwd()');

  const snapAfter = json('snapshot').snapshot;
  const projAfter = snapAfter.projects.find(p => p.id === entry.id);
  const roles = new Set(projAfter.tasks.map(t => t.role));
  assert.equal(roles.has('Implementation'), true);
  assert.equal(roles.has('Planning'), true);
  assert.equal(roles.has('Review'), true);

  // 4. Unregistered repository skips cleanly (exit 0) when --project is omitted, with zero observation writes.
  const skipped = publishIn(
    unregRepo,
    '--run', runId,
    '--id', 'skip-task',
    '--attempt', 'skip-att-1',
    '--state', 'started',
  );
  assert.equal(skipped.code, 0, skipped.stderr);
  assert.deepEqual(JSON.parse(skipped.stdout), { published: false, skipped: true, reason: 'unregistered' });

  // 5. Fail-loud validation: every malformed flag exits 2 naming the flag and writes nothing.
  const runFilePath = join(home, '.upshot-dashboard', 'observations', entry.id, runId + '.json');
  const beforeInvalid = readFileSync(runFilePath, 'utf8');
  const baseValid = ['publish', '--project', entry.id, '--run', runId, '--id', 'bad-check', '--attempt', 'bad-att', '--state', 'started'];
  const invalidCases = [
    [['publish', '--project', entry.id, '--run', 'not-a-uuid', '--id', 't1', '--attempt', 'a1', '--state', 'started'], /--run/],
    [['publish', '--project', entry.id, '--run', runId, '--id', 'bad id', '--attempt', 'a1', '--state', 'started'], /--id/],
    [['publish', '--project', entry.id, '--run', runId, '--id', 't1', '--attempt', 'bad attempt', '--state', 'started'], /--attempt/],
    [['publish', '--project', entry.id, '--run', runId, '--id', 't1', '--attempt', 'a1', '--state', 'bogus'], /--state/],
    [[...baseValid, '--kind', 'session'], /--kind/],
    [[...baseValid, '--kind', 'unknown'], /--kind/],
    [[...baseValid, '--slice', 'NOT_A_SLICE'], /--slice/],
    [[...baseValid, '--model', 'bad model'], /--model/],
    [[...baseValid, '--actual-model', 'bad actual'], /--actual-model/],
    [[...baseValid, '--harness', 'bad harness'], /--harness/],
    [[...baseValid, '--title', '   '], /--title/],
    [[...baseValid, '--title', 'x'.repeat(161)], /--title/],
    [[...baseValid, '--title', 'bad\x07title'], /--title/],
    [[...baseValid, '--subscription', 'x'.repeat(81)], /--subscription/],
    [[...baseValid, '--rationale', 'x'.repeat(401)], /--rationale/],
    [[...baseValid, '--pool', 'good-pool', '--pool', 'bad pool'], /--pool/],
    [[...baseValid, '--observed-at', 'abc'], /--observed-at/],
    [[...baseValid, '--observed-at', String(Date.now() + 60_000)], /--observed-at/],
    [[...baseValid, '--started-at', '12.5'], /--started-at/],
    [[...baseValid, '--ended-at', String(tStart - 1), '--started-at', String(tStart)], /--ended-at/],
    [[...baseValid, '--worktree', '\\\\server\\share\\wt'], /--worktree/],
    [[...baseValid, '--worktree', join(scratch, 'does-not-exist')], /--worktree/],
    [[...baseValid, '--worktree', scratch], /--worktree/],
    [[...baseValid, '--worktree', otherRepo], /--worktree/],
    [['publish', '--project', 'unregistered-id', '--run', runId, '--id', 't1', '--attempt', 'a1', '--state', 'started'], /--project/],
    [['publish', hookFile, '--run', runId, '--id', 't1', '--attempt', 'a1', '--state', 'started'], /Cannot combine/],
  ];
  for (const [args, pattern] of invalidCases) {
    const res = command(...args);
    assert.equal(res.code, 2, `expected exit 2 for ${args.join(' ')}`);
    assert.match(res.stderr, pattern, `expected ${pattern} in stderr for ${args.join(' ')}: ${res.stderr}`);
  }
  assert.equal(readFileSync(runFilePath, 'utf8'), beforeInvalid, 'malformed publish flags must produce zero writes');

  // 6. Ambiguous project registration without --project exits 2 with zero writes.
  json('register', linkedWt, '--name', 'Main Linked');
  const ambiguousRes = publishIn(
    secondLinkedWt,
    '--run', runId,
    '--id', 'ambig-task',
    '--attempt', 'ambig-att',
    '--state', 'started',
  );
  assert.equal(ambiguousRes.code, 2);
  assert.match(ambiguousRes.stderr, /Ambiguous/);
  assert.equal(readFileSync(runFilePath, 'utf8'), beforeInvalid);
});

test('mergeAttempt never backfills from losing stale updates and single-line publish rejects endedAt earlier than carried-forward startedAt', (t) => {
  const { command, home, json, project } = setup(t);
  const root = project('review-regression');
  const entry = json('register', root, '--name', 'Regression');
  const runId = '88888888-8888-4888-8888-888888888888';
  const now = Date.now();
  const tBase = now - 10_000;

  // Finding 2: a late started update after completed Implementation must not pollute omitted fields.
  json(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'impl-only',
    '--attempt', 'impl-only-att-1',
    '--state', 'completed',
    '--title', 'Impl',
    '--observed-at', String(tBase),
  );
  json(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'impl-only',
    '--attempt', 'impl-only-att-1',
    '--state', 'started',
    '--kind', 'review',
    '--slice', 'demo/9',
    '--model', 'stale-model',
    '--started-at', String(tBase + 4_000),
    '--observed-at', String(tBase + 4_000),
  );

  const runFilePath = join(home, '.upshot-dashboard', 'observations', entry.id, runId + '.json');
  const storedAfterLate = JSON.parse(readFileSync(runFilePath, 'utf8'));
  const implRecord = storedAfterLate.assignments.find(a => a.attemptId === 'impl-only-att-1');
  assert.equal(implRecord.state, 'completed');
  assert.equal(implRecord.kind, undefined, 'stale started must not turn Implementation into Review');
  assert.equal(implRecord.sliceRef, undefined, 'stale started must not backfill sliceRef');
  assert.equal(implRecord.modelId, undefined, 'stale started must not backfill modelId');
  assert.equal(implRecord.startedAt, undefined, 'stale started must not backfill startedAt');
  assert.equal(implRecord.endedAt, tBase);

  const snap = json('snapshot').snapshot;
  const task = snap.projects.find(p => p.id === entry.id).tasks.find(item => item.title === 'Impl');
  assert.equal(task.role, 'Implementation');
  assert.equal(task.sliceRef, undefined);
  assert.equal(task.model, undefined);
  assert.equal(task.startedAt, null);

  // Finding 3: single-line flag mode rejects endedAt earlier than carried-forward startedAt with zero writes.
  json(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'bounded-task',
    '--attempt', 'bounded-att-1',
    '--state', 'started',
    '--title', 'Bounded work',
    '--observed-at', String(tBase),
  );
  const beforeBadEnd = readFileSync(runFilePath, 'utf8');

  const explicitBadEnd = command(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'bounded-task',
    '--attempt', 'bounded-att-1',
    '--state', 'completed',
    '--ended-at', String(tBase - 50_000),
    '--observed-at', String(tBase),
  );
  assert.equal(explicitBadEnd.code, 2);
  assert.match(explicitBadEnd.stderr, /--ended-at/);
  assert.equal(readFileSync(runFilePath, 'utf8'), beforeBadEnd, 'explicit inverted --ended-at must not mutate run file');

  const implicitBadEnd = command(
    'publish',
    '--project', entry.id,
    '--run', runId,
    '--id', 'bounded-task',
    '--attempt', 'bounded-att-1',
    '--state', 'completed',
    '--observed-at', String(tBase - 50_000),
  );
  assert.equal(implicitBadEnd.code, 2);
  assert.match(implicitBadEnd.stderr, /--ended-at/);
  assert.equal(readFileSync(runFilePath, 'utf8'), beforeBadEnd, 'defaulted inverted endedAt must not mutate run file');

  // Combined timeline-v2 + carry-forward regression: post-terminal ciGreenAt preserves carried-forward metadata
  // while terminal state stays sticky and stale non-terminal fields are not backfilled.
  const combinedAttempts = new Map();
  mergeAttempt(combinedAttempts, {
    id: 'combo-task',
    attemptId: 'combo-att-1',
    state: 'started',
    sliceRef: 'demo/1',
    title: 'Combo slice',
    modelId: 'model-a',
    harness: 'harness-a',
    startedAt: tBase - 20_000,
    observedAt: tBase - 20_000,
    firstObservedAt: tBase - 20_000,
  });
  mergeAttempt(combinedAttempts, {
    id: 'combo-task',
    attemptId: 'combo-att-1',
    state: 'completed',
    endedAt: tBase - 5_000,
    observedAt: tBase - 5_000,
    firstObservedAt: tBase - 5_000,
  });
  mergeAttempt(combinedAttempts, {
    id: 'combo-task',
    attemptId: 'combo-att-1',
    state: 'started',
    kind: 'review',
    ciGreenAt: tBase - 1_000,
    observedAt: tBase - 1_000,
    firstObservedAt: tBase - 1_000,
  });
  const combo = combinedAttempts.get('combo-att-1');
  assert.equal(combo.state, 'completed');
  assert.equal(combo.kind, undefined, 'post-terminal stale started must not overwrite omitted Implementation kind');
  assert.equal(combo.startedAt, tBase - 20_000);
  assert.equal(combo.endedAt, tBase - 5_000);
  assert.equal(combo.ciGreenAt, tBase - 1_000);
  assert.equal(combo.sliceRef, 'demo/1');
  assert.equal(combo.title, 'Combo slice');
  assert.equal(combo.modelId, 'model-a');
  assert.equal(combo.harness, 'harness-a');
});

async function startMockDashboardServer(sessionDir, { version, buildHash, ignoreStop = false, hangHealth = false } = {}) {
  const key = randomBytes(32).toString('hex');
  const stateDir = join(sessionDir, 'state');
  const contentDir = join(sessionDir, 'content');
  for (const dir of [sessionDir, stateDir, contentDir]) mkdirSync(dir, { recursive: true, mode: 0o700 });
  let stopCalls = 0;
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, 'http://localhost');
    if (reqUrl.searchParams.get('key') !== key) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (req.method === 'GET' && reqUrl.pathname === '/__health') {
      if (hangHealth) return;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', port: server.address().port, upshot_version: version, build_hash: buildHash }));
      return;
    }
    if (req.method === 'POST' && reqUrl.pathname === '/__stop') {
      stopCalls += 1;
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'stopping' }));
      if (!ignoreStop) {
        res.on('finish', () => {
          rmSync(join(stateDir, 'server-info'), { force: true });
          server.close();
          server.closeAllConnections();
        });
      }
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  writeFileSync(join(stateDir, 'port'), `${port}\n`, { mode: 0o600 });
  writeFileSync(join(stateDir, 'token'), `${key}\n`, { mode: 0o600 });
  const info = {
    type: 'server-started',
    port,
    host: '127.0.0.1',
    url_host: 'localhost',
    url: `http://localhost:${port}/?key=${key}`,
    screen_dir: contentDir,
    state_dir: stateDir,
    session_dir: sessionDir,
    idle_timeout_ms: 60000,
    upshot_version: version,
    build_hash: buildHash,
  };
  writeFileSync(join(stateDir, 'server-info'), `${JSON.stringify(info)}\n`, { mode: 0o600 });
  return {
    port,
    key,
    info,
    get stopCalls() { return stopCalls; },
    close: () => new Promise(resolve => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
}

test('dashboard serve, status, and stop enforce pre-stage ordering, upgrade drifted servers, protect downgrades, and reject npx caches', { timeout: 25000 }, async (t) => {
  const { command, json, project, scratch, home } = setup(t);
  const canonicalHome = realpathSync.native(home);
  const store = join(canonicalHome, '.upshot-dashboard');
  const sessionDir = join(store, 'preview');
  json('register', project('atlas'), '--name', 'Atlas');

  // 1. Non-blocking status when server is not running.
  const coldStatus = json('status');
  assert.equal(coldStatus.running, false);
  assert.equal(coldStatus.sessionDir, sessionDir);
  assert.match(coldStatus.activeBuildHash, /^[a-f0-9]{16}$/);
  assert.equal(coldStatus.runningVersion, null);
  assert.equal(coldStatus.runningBuildHash, null);
  assert.equal(coldStatus.stagedVersion, null);
  assert.equal(coldStatus.stagedBuildHash, null);
  assert.equal(coldStatus.versionDrift, false);
  assert.equal(coldStatus.driftDirection, 'none');
  assert.equal(Object.hasOwn(coldStatus, 'url'), false);

  // 2. Missing start-server.cjs (simulating repo-pinned npx cache) exits with actionable error.
  const npxRoot = join(scratch, 'npx-cache');
  mkdirSync(npxRoot, { recursive: true });
  await assert.rejects(() => dashboardStatus(store, { pluginRoot: npxRoot }), /active installed Upshot plugin root/i);
  await assert.rejects(() => dashboardStop(store, { pluginRoot: npxRoot }), /active installed Upshot plugin root/i);
  await assert.rejects(() => dashboardServe(store, { pluginRoot: npxRoot }), /active installed Upshot plugin root/i);

  // 3. Refused non-loopback record leaves content/ and state/staged-meta.json untouched.
  for (const dir of [sessionDir, join(sessionDir, 'state'), join(sessionDir, 'content')]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const sentinelHtml = '<!doctype html><body>SENTINEL</body>';
  const sentinelMeta = JSON.stringify({ version: 1, upshotVersion: '9.9.9', buildHash: 'ffffffffffffffff' });
  writeFileSync(join(sessionDir, 'content', 'dashboard.html'), sentinelHtml, { mode: 0o600 });
  writeFileSync(join(sessionDir, 'state', 'staged-meta.json'), sentinelMeta, { mode: 0o600 });
  writeFileSync(
    join(sessionDir, 'state', 'server-info'),
    JSON.stringify({ host: '203.0.113.7', port: 4321, url: 'http://203.0.113.7:4321/?key=abc' }),
    { mode: 0o600 },
  );
  const refusedServe = command('serve');
  assert.equal(refusedServe.code, 1);
  assert.equal(JSON.parse(refusedServe.stdout).status, 'refused');
  assert.equal(readFileSync(join(sessionDir, 'content', 'dashboard.html'), 'utf8'), sentinelHtml);
  assert.equal(readFileSync(join(sessionDir, 'state', 'staged-meta.json'), 'utf8'), sentinelMeta);
  rmSync(join(sessionDir, 'state', 'server-info'), { force: true });

  // 4. Downgrade protection: newer running server skips staging, preserves files, emits downgrade_prevented: true.
  const newerMock = await startMockDashboardServer(sessionDir, { version: '9.9.9', buildHash: 'eeeeeeeeeeeeeeee' });
  t.after(() => newerMock.close());
  const downgradeRes = await dashboardServe(store, {
    stage: () => { throw new Error('stage must not run on downgrade'); },
  });
  assert.equal(downgradeRes.code, 0);
  assert.equal(downgradeRes.output.downgrade_prevented, true);
  assert.equal(newerMock.stopCalls, 0);
  assert.equal(readFileSync(join(sessionDir, 'content', 'dashboard.html'), 'utf8'), sentinelHtml);
  assert.equal(readFileSync(join(sessionDir, 'state', 'staged-meta.json'), 'utf8'), sentinelMeta);
  await newerMock.close();
  rmSync(join(sessionDir, 'state', 'server-info'), { force: true });

  // 4b. Busy newer (99.0.0) server holding start.lock that hangs /__health -> returns busy without clobbering staged files.
  const busyMock = await startMockDashboardServer(sessionDir, {
    version: '99.0.0',
    buildHash: '9999999999999999',
    hangHealth: true,
  });
  t.after(() => busyMock.close());
  const lockPath = join(sessionDir, 'state', 'start.lock');
  writeFileSync(lockPath, JSON.stringify({ pid: process.pid, instance_id: 'busy-test-lock' }) + '\n', { mode: 0o600 });
  const busyRes = await dashboardServe(store, {
    stage: () => { throw new Error('stage must not run when start.lock is active after /__health timeout'); },
  });
  assert.equal(busyRes.code, 1);
  assert.equal(busyRes.output.status, 'busy');
  assert.equal(readFileSync(join(sessionDir, 'content', 'dashboard.html'), 'utf8'), sentinelHtml);
  assert.equal(readFileSync(join(sessionDir, 'state', 'staged-meta.json'), 'utf8'), sentinelMeta);
  rmSync(lockPath, { force: true });
  await busyMock.close();
  rmSync(join(sessionDir, 'state', 'server-info'), { force: true });

  // 5. restart_timeout leaves content/ and state/staged-meta.json untouched.
  const stuckMock = await startMockDashboardServer(sessionDir, {
    version: '3.0.0',
    buildHash: '1111111111111111',
    ignoreStop: true,
  });
  t.after(() => stuckMock.close());
  const timeoutRes = await dashboardServe(store, {
    restartTimeoutMs: 250,
    stage: () => { throw new Error('stage must not run on restart_timeout'); },
  });
  assert.equal(timeoutRes.code, 1);
  assert.equal(timeoutRes.output.status, 'restart_timeout');
  assert.equal(stuckMock.stopCalls, 1);
  assert.equal(readFileSync(join(sessionDir, 'content', 'dashboard.html'), 'utf8'), sentinelHtml);
  assert.equal(readFileSync(join(sessionDir, 'state', 'staged-meta.json'), 'utf8'), sentinelMeta);
  await stuckMock.close();
  rmSync(join(sessionDir, 'state', 'server-info'), { force: true });

  // 6. Live CLI `dashboard serve` upgrades a same-SemVer-drifted server preserving port/key, updates staged-meta, status reports aligned, stop shuts down cleanly.
  const driftedMock = await startMockDashboardServer(sessionDir, {
    version: coldStatus.activeVersion,
    buildHash: '0000000000000000',
  });
  t.after(() => driftedMock.close());

  const serveChild = spawn(process.execPath, [cli, 'dashboard', 'serve'], {
    cwd: scratch,
    env: { ...process.env, HOME: canonicalHome, USERPROFILE: canonicalHome },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let serveOut = '';
  let serveErr = '';
  serveChild.stdout.on('data', chunk => { serveOut += chunk.toString('utf8'); });
  serveChild.stderr.on('data', chunk => { serveErr += chunk.toString('utf8'); });
  const serveClosed = new Promise(resolve => serveChild.once('close', resolve));
  t.after(async () => {
    if (serveChild.exitCode === null) {
      command('stop');
      await Promise.race([serveClosed, new Promise(r => setTimeout(r, 2000))]);
      if (serveChild.exitCode === null) serveChild.kill('SIGTERM');
    }
  });

  const startedInfo = await new Promise((resolve, reject) => {
    const deadline = Date.now() + 8000;
    const poll = () => {
      if (serveChild.exitCode !== null) {
        reject(new Error(`dashboard serve exited ${serveChild.exitCode}: ${serveErr || serveOut}`));
        return;
      }
      for (const line of serveOut.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line);
          if (parsed.type === 'server-started') {
            resolve(parsed);
            return;
          }
        } catch {
          // ignore partial lines
        }
      }
      if (Date.now() >= deadline) {
        reject(new Error(`timed out waiting for dashboard serve: ${serveErr || serveOut}`));
        return;
      }
      setTimeout(poll, 30);
    };
    poll();
  });

  assert.equal(driftedMock.stopCalls, 1);
  assert.equal(startedInfo.port, driftedMock.port);
  assert.equal(new URL(startedInfo.url).searchParams.get('key'), driftedMock.key);
  assert.equal(startedInfo.upshot_version, coldStatus.activeVersion);
  assert.equal(startedInfo.build_hash, coldStatus.activeBuildHash);

  const liveStatus = json('status');
  assert.equal(liveStatus.running, true);
  assert.equal(liveStatus.versionDrift, false);
  assert.equal(liveStatus.driftDirection, 'none');
  assert.equal(liveStatus.runningVersion, coldStatus.activeVersion);
  assert.equal(liveStatus.runningBuildHash, coldStatus.activeBuildHash);
  assert.equal(liveStatus.stagedVersion, coldStatus.activeVersion);
  assert.equal(liveStatus.stagedBuildHash, coldStatus.activeBuildHash);
  assert.equal(liveStatus.url, startedInfo.url);

  const stopped = json('stop');
  assert.equal(stopped.status, 'stopping');
  await serveClosed;

  const afterStop = json('status');
  assert.equal(afterStop.running, false);
});

test('dashboard hooks manages ~/.codex/hooks.json with strict write ordering, safety guards, and stripped-ZIP handling', (t) => {
  const { home, scratch } = setup(t);
  const hooksFile = join(home, '.upshot-dashboard', 'hooks.json');
  const codexHome = join(home, '.codex');
  const codexHooksFile = join(codexHome, 'hooks.json');
  const runHooks = (args, extraEnv = {}) => {
    const env = { ...process.env, HOME: home, USERPROFILE: home, ...extraEnv };
    for (const key of ['UPSHOT_CLAUDE_ACTIVITY_HOOK', 'UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK', 'UPSHOT_CODEX_ACTIVITY_HOOK', 'CODEX_HOME']) {
      if (!Object.hasOwn(extraEnv, key)) delete env[key];
    }
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', 'hooks', ...args], {
      cwd: scratch, env, encoding: 'utf8', windowsHide: true,
    });
    return { code: status, stdout, stderr };
  };
  const jsonHooks = (args, extraEnv = {}) => {
    const res = runHooks(args, extraEnv);
    assert.equal(res.code, 0, res.stderr);
    return JSON.parse(res.stdout);
  };

  // Disable when ~/.codex is absent clears hooks.json without creating ~/.codex.
  const disableAbsent = jsonHooks(['disable', '--harness', 'codex']);
  assert.equal(disableAbsent.configured, false);
  assert.equal(disableAbsent.registered, false);
  assert.equal(existsSync(codexHome), false);
  assert.equal(existsSync(codexHooksFile), false);

  // Explicit --harness codex creates ~/.codex (0o700 on POSIX), registers all 4 events, and returns trustRequired + trustNote.
  const enabledCodex = jsonHooks(['enable', '--harness', 'codex']);
  assert.equal(enabledCodex.configured, true);
  assert.equal(enabledCodex.effective, true);
  assert.equal(enabledCodex.registered, true);
  assert.equal(enabledCodex.targetExists, true);
  assert.equal(enabledCodex.commandCurrent, true);
  assert.equal(enabledCodex.trustRequired, true);
  assert.match(enabledCodex.trustNote, /\/hooks/);
  assert.match(enabledCodex.trustNote, /\[features\] hooks/);
  assert.match(enabledCodex.note, /\/hooks/);
  assert.equal(existsSync(codexHome), true);
  const enforcePosixPerms = process.platform !== 'win32';
  if (enforcePosixPerms) {
    assert.equal(lstatSync(codexHome).mode & 0o777, 0o700);
  }
  const writtenCodexHooks = JSON.parse(readFileSync(codexHooksFile, 'utf8'));
  assert.deepEqual(Object.keys(writtenCodexHooks.hooks).sort(), ['Interrupt', 'SessionEnd', 'Stop', 'UserPromptSubmit']);
  assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, true);

  // Read-only status reports registered, targetExists, commandCurrent, and trustNote cleanly.
  const st = jsonHooks(['status', '--harness', 'codex']);
  assert.equal(st.registered, true);
  assert.equal(st.scriptAvailable, true);
  assert.equal(st.targetExists, true);
  assert.equal(st.commandCurrent, true);
  assert.match(st.trustNote, /\/hooks/);

  // Bare enable when ~/.codex exists registers Codex alongside Claude without disturbing unrelated user hooks.
  writeFileSync(codexHooksFile, JSON.stringify({
    keepKey: 'hello',
    hooks: {
      UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'echo user-only' }] }],
    },
  }, null, 2) + '\n', { mode: 0o600 });
  const bareWithCodexHome = jsonHooks(['enable']);
  assert.equal(bareWithCodexHome.harnesses.claude.configured, true);
  assert.equal(bareWithCodexHome.harnesses.codex.configured, true);
  assert.equal(bareWithCodexHome.harnesses.codex.registered, true);
  assert.equal(bareWithCodexHome.harnesses.codex.trustRequired, true);
  const mergedCodex = JSON.parse(readFileSync(codexHooksFile, 'utf8'));
  assert.equal(mergedCodex.keepKey, 'hello');
  assert.equal(mergedCodex.hooks.UserPromptSubmit.length, 2);
  assert.equal(mergedCodex.hooks.UserPromptSubmit[0].hooks[0].command, 'echo user-only');

  // Clean disable removes only Upshot entries, preserves user hooks & top-level keys, and sets codexActivity: false.
  const cleanDisabled = jsonHooks(['disable', '--harness', 'codex']);
  assert.equal(cleanDisabled.configured, false);
  assert.equal(cleanDisabled.registered, false);
  assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false);
  const afterCleanDisable = JSON.parse(readFileSync(codexHooksFile, 'utf8'));
  assert.equal(afterCleanDisable.keepKey, 'hello');
  assert.deepEqual(afterCleanDisable.hooks, {
    UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'echo user-only' }] }],
  });

  // Enable write-ordering: malformed ~/.codex/hooks.json fails BEFORE persisting codexActivity: true!
  writeFileSync(codexHooksFile, '{not-valid-json', { mode: 0o600 });
  const malformedEnable = runHooks(['enable', '--harness', 'codex']);
  assert.equal(malformedEnable.code, 2);
  assert.match(malformedEnable.stderr, /Malformed JSON/i);
  assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false);

  // Bare enable with malformed ~/.codex/hooks.json still enables other available harnesses (claude and antigravity), leaves codexActivity: false, reports registrationError, and exits 2.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: false, codexActivity: false }) + '\n', { mode: 0o600 });
  const bareEnableMalformedCodex = runHooks(['enable']);
  assert.equal(bareEnableMalformedCodex.code, 2);
  assert.deepEqual(JSON.parse(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: true,
    antigravityActivity: true,
    codexActivity: false,
  });
  const bareEnableBody = JSON.parse(bareEnableMalformedCodex.stdout);
  assert.equal(bareEnableBody.harnesses.claude.configured, true);
  assert.equal(bareEnableBody.harnesses.antigravity.configured, true);
  assert.equal(bareEnableBody.harnesses.codex.configured, false);
  assert.ok(bareEnableBody.registrationError);
  assert.ok(bareEnableBody.harnesses.codex.registrationError);
  assert.match(bareEnableMalformedCodex.stderr, /Malformed JSON/i);

  // Disable with CODEX_HOME set and malformed hooks.json clears hooks.json first and references $CODEX_HOME/hooks.json (never raw path).
  const customCodexHome = join(scratch, 'custom-codex-home');
  mkdirSync(customCodexHome, { mode: 0o700 });
  const customCodexHooks = join(customCodexHome, 'hooks.json');
  writeFileSync(customCodexHooks, '{broken-custom-codex', { mode: 0o600 });
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
  const customEnvDisable = runHooks(['disable', '--harness', 'codex'], { CODEX_HOME: customCodexHome });
  assert.equal(customEnvDisable.code, 2);
  assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false);
  const customDisableBody = JSON.parse(customEnvDisable.stdout);
  assert.match(customDisableBody.note, /\$CODEX_HOME\/hooks\.json/);
  assert.equal(customDisableBody.note.includes('~/.codex/hooks.json'), false);
  assert.equal(customDisableBody.note.includes(customCodexHome), false);

  // Non-object hooks and non-array event entries fail BEFORE persisting codexActivity: true, and status reports registrationError.
  for (const broken of ['{"hooks":[]}', '{"hooks":{"Stop":"bad"}}']) {
    writeFileSync(codexHooksFile, broken, { mode: 0o600 });
    const failRes = runHooks(['enable', '--harness', 'codex']);
    assert.equal(failRes.code, 2);
    assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false);
    const badStatus = jsonHooks(['status', '--harness', 'codex']);
    assert.equal(badStatus.registered, false);
    assert.ok(badStatus.registrationError);
  }

  // Disable write-ordering: ALWAYS clears ~/.upshot-dashboard/hooks.json FIRST before failing on malformed/unsafe ~/.codex/hooks.json, exits 2 with deregistrationError + manual-cleanup note.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
  const rawMalformed = '{corrupted-codex-hooks';
  writeFileSync(codexHooksFile, rawMalformed, { mode: 0o600 });
  const failDisableCodex = runHooks(['disable', '--harness', 'codex']);
  assert.equal(failDisableCodex.code, 2);
  assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false, 'hooks.json must be cleared first');
  assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).claudeActivity, true, 'untouched harness flag preserved');
  assert.equal(readFileSync(codexHooksFile, 'utf8'), rawMalformed, 'malformed ~/.codex/hooks.json must be left untouched');
  const failDisableBody = JSON.parse(failDisableCodex.stdout);
  assert.equal(failDisableBody.configured, false);
  assert.ok(failDisableBody.deregistrationError);
  assert.match(failDisableBody.note, /manually/i);

  // Same strict disable write-ordering on bare `disable` with a hardlinked ~/.codex/hooks.json.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
  rmSync(codexHooksFile);
  const externalCodex = join(scratch, 'external-codex-hooks.json');
  writeFileSync(externalCodex, '{"hooks":{}}\n', { mode: 0o600 });
  linkSync(externalCodex, codexHooksFile);
  const failDisableAll = runHooks(['disable']);
  assert.equal(failDisableAll.code, 2);
  assert.deepEqual(JSON.parse(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: false,
    antigravityActivity: false,
    codexActivity: false,
  });
  const failDisableAllBody = JSON.parse(failDisableAll.stdout);
  assert.ok(failDisableAllBody.deregistrationError);
  assert.ok(failDisableAllBody.harnesses.codex.deregistrationError);
  assert.match(failDisableAllBody.note, /manually/i);
  rmSync(codexHooksFile);

  // Symlinked and POSIX group/world-writable ~/.codex/hooks.json are refused on enable & disable (after clearing hooks.json).
  let symlinked = false;
  try {
    symlinkSync(externalCodex, codexHooksFile);
    symlinked = true;
  } catch {
    // Platform without file symlink privilege.
  }
  if (symlinked) {
    assert.equal(runHooks(['enable', '--harness', 'codex']).code, 2);
    assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false);
    writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
    const symDisable = runHooks(['disable', '--harness', 'codex']);
    assert.equal(symDisable.code, 2);
    assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false);
    rmSync(codexHooksFile);
  }

  if (enforcePosixPerms) {
    writeFileSync(codexHooksFile, '{"hooks":{}}\n', { mode: 0o600 });
    chmodSync(codexHooksFile, 0o664);
    assert.equal(runHooks(['enable', '--harness', 'codex']).code, 2);
    assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false);
    writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
    const permDisable = runHooks(['disable', '--harness', 'codex']);
    assert.equal(permDisable.code, 2);
    assert.equal(JSON.parse(readFileSync(hooksFile, 'utf8')).codexActivity, false);
    chmodSync(codexHooksFile, 0o600);
  }

  // Hooks-stripped ZIP layout refuses explicit --harness codex without touching either file.
  const store = join(realpathSync.native(home), '.upshot-dashboard');
  const strippedRoot = join(scratch, 'stripped-zip-root');
  mkdirSync(strippedRoot, { recursive: true });
  rmSync(codexHooksFile, { force: true });
  assert.throws(
    () => setActivityHooks(store, true, { harness: 'codex', env: {}, pluginRoot: strippedRoot }),
    /codex-activity-hook\.cjs/i,
  );
  assert.equal(existsSync(codexHooksFile), false);
  assert.equal(readHooksConfig(store).codexActivity, false);

  // Bare enable with an apostrophe in pluginRoot and absent CODEX_HOME still enables Claude and skips Codex cleanly.
  const quoteRoot = join(scratch, "team's-plugin");
  mkdirSync(join(quoteRoot, 'scripts'), { recursive: true });
  writeFileSync(join(quoteRoot, 'scripts', 'claude-activity-hook.cjs'), '// stub\n');
  writeFileSync(join(quoteRoot, 'scripts', 'codex-activity-hook.cjs'), '// stub\n');
  const absentCodexHome = join(scratch, 'no-codex-here');
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: false, codexActivity: false }) + '\n', { mode: 0o600 });
  const quoteRes = setActivityHooks(store, true, { harness: 'all', env: { CODEX_HOME: absentCodexHome }, pluginRoot: quoteRoot });
  assert.equal(quoteRes.harnesses.claude.configured, true);
  assert.equal(quoteRes.harnesses.codex.configured, false);
  assert.equal(quoteRes.harnesses.codex.skipped, true);
  assert.equal(quoteRes.harnesses.codex.reason, 'codex-home-absent');
  assert.equal(existsSync(absentCodexHome), false);
  assert.equal(readHooksConfig(store).claudeActivity, true);
  assert.equal(readHooksConfig(store).codexActivity, false);
});
