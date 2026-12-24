import type { ObservedAttempt } from "../../server/library/observations.ts";
import { decode, field, list, numberValue, present, record, textValue } from './assertions.mts';
import { strict as assert } from 'node:assert';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { reconcileAssignment, routeAssignments } from '../../../tools/routing/assignments.mjs';
import { readHooksConfig, resolveHooksStatus, setActivityHooks, setClaudeActivityHook } from '../../../dist/cli.mjs';
import { mergeAttempt, publishObservation, readObservations, sanitizeAttempt } from '../../../dist/cli.mjs';
import { openRegistry } from '../../../dist/cli.mjs';
import { buildDashboardSnapshot } from '../../../dist/cli.mjs';

const cli = fileURLToPath(new URL('../../../tools/upshot.mjs', import.meta.url));

function setup(t: TestContext) {
  const scratch = mkdtempSync(join(temporaryDirectory(), 'upshot-dashboard-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const home = join(scratch, 'home');
  mkdirSync(home);
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home };
  const run = (...args: string[]) => promisify(execFile)(process.execPath, [cli, 'dashboard', ...args], { cwd: scratch, env });
  const command = (...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', ...args], {
      cwd: scratch, env, encoding: 'utf8',
    });
    return { code: status, stdout, stderr };
  };
  const json = (...args: string[]) => {
    const result = command(...args);
    assert.equal(result.code, 0, result.stderr);
    return decode(result.stdout);
  };
  function project(name: string) {
    const root = join(scratch, name);
    cpSync(new URL('../../../tests/fixtures/slice-browser/', import.meta.url), root, { recursive: true });
    execFileSync('git', ['init', '-q', root]);
    return realpathSync.native(root);
  }
  return { command, json, project, scratch, home, run };
}

test('Codex quota enriches persisted work only through an exact subscription and bucket binding', (t) => {
  const { json, project, scratch } = setup(t);
  const now = Date.now();
  const pool = 'codex-chatgpt:demo:codex';
  const publish = (name: string, poolIds: string[]) => {
    const id = textValue(field(json('register', project(name)), "id"));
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
  const snapshot = field(json('snapshot', '--codex-capacity', file), "snapshot");
  const work = snapshot;
  const projectsFor = (row: unknown) => list(field(snapshot, "projects")).filter(project => list(field(project, "poolIds")).includes(field(row, "id")));
  const shared = list(field(work, "pools")).filter(row => field(row, "groupId") === pool);
  assert.deepEqual(shared.map(row => [field(row, "window"), field(row, "remaining"), field(row, "unit")]),
    [['300 min', 0, '%'], ['10080 min', 60, '%']]);
  for (const row of shared) assert.deepEqual(projectsFor(row).map(entry => field(entry, "name")).sort(), ['Alpha', 'Beta']);
  const idle = list(field(work, "pools")).find(row => field(row, "groupId") === 'codex-chatgpt:demo:codex_extra');
  assert.equal(field(idle, "remaining"), null);
  assert.deepEqual(projectsFor(idle), []);
  const task = (name: string) => field(field(list(field(snapshot, "projects")).find(entry => field(entry, "name") === name), "tasks"), 0);
  assert.equal(field(task('Alpha'), "subscription"), 'Codex ChatGPT');
  assert.equal(field(task('Other'), "subscription"), undefined);
  assert.equal(field(task('Unbound'), "subscription"), undefined);
  assert.doesNotMatch(JSON.stringify(snapshot), /private-account-identifier/);
  assert.deepEqual(field(json('snapshot', '--codex-capacity', file), "snapshot", "pools"), field(snapshot, "pools"));
  const override = join(scratch, 'override-capacity.json');
  writeFileSync(override, JSON.stringify({ version: 1, projects: [] }));
  assert.deepEqual(field(json('snapshot', '--observations', override, '--codex-capacity', file), "snapshot", "pools"), []);

  const past = now - 600_000;
  bucket.primary.resetsAt = Math.floor(now / 1000) - 1;
  writeFileSync(file, JSON.stringify({ version: 1, subscription: 'demo', observedAt: past,
    result: { rateLimits: bucket } }));
  const expired = list(field(json('snapshot', '--codex-capacity', file), "snapshot", "pools")).filter(row => field(row, "groupId") === pool);
  assert.deepEqual(expired.map(row => [field(row, "remaining"), field(row, "stale")]), [[null, true], [60, false]]);

  const staleFile = join(scratch, 'stale-capacity.json');
  writeFileSync(staleFile, JSON.stringify({ version: 1, subscription: 'expired', observedAt: past - 3_600_000,
    result: { rateLimits: bucket } }));
  const stale = list(field(json('snapshot', '--codex-capacity', staleFile), "snapshot", "pools"))
    .filter(row => field(row, "groupId") === 'codex-chatgpt:expired:codex');
  assert.deepEqual(stale.map(row => [field(row, "remaining"), field(row, "stale"), field(row, "observedAt")]),
    Array.from({ length: 2 }, () => [null, true, new Date(past - 3_600_000).toISOString()]));
});

test('default refresh merges independent publications without reviving or refreshing unchecked work', async (t) => {
  const { command, json, project, scratch, home, run } = setup(t);
  const id = textValue(field(json('register', project('demo')), "id"));
  const now = Date.now();
  const stale = now - 3_600_000;
  const runA = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const runB = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
  const active = { id: 'task-a', attemptId: 'attempt-a', state: 'started', title: 'Active worker',
    modelId: 'Demo', harness: 'Demo', childHandle: 'raw-child-handle', prompt: 'private prompt' };
  const old = { id: 'task-b', attemptId: 'attempt-b', state: 'started', title: 'Unchecked worker' };
  const publish = (runId: string, observedAt: number, assignments: unknown[], projectId = id) => {
    const file = join(scratch, runId + '.json');
    writeFileSync(file, JSON.stringify({ version: 1, runId, projectId, observedAt, assignments }));
    return file;
  };
  const first = publish(runA, stale, [active, old]);
  const second = publish(runB, now, [{ id: 'task-c', attemptId: 'attempt-c', state: 'pending' }]);
  await Promise.all([run('publish', first), run('publish', second)]);
  assert.deepEqual(field(json('snapshot'), "snapshot", "activeCount"), { coverage: 'incomplete', verified: 1 });
  json('publish', publish(runA, now, [active]));
  let snapshot = field(json('snapshot'), "snapshot");
  assert.deepEqual(field(snapshot, "activeCount"), { coverage: 'incomplete', verified: 2 });
  assert.equal(field(list(field(field(snapshot, "projects"), 0, "tasks")).find(task => field(task, "title") === old.title), "activityEvidence"), 'stale');

  json('publish', publish(runA, now, [{ ...active, state: 'completed' }]));
  json('publish', publish(runA, now + 1, [active]));
  json('publish', publish(runB, now + 1, [active]));
  snapshot = field(json('snapshot'), "snapshot");
  assert.deepEqual(field(snapshot, "activeCount"), { coverage: 'incomplete', verified: 1 });
  assert.deepEqual(list(field(field(snapshot, "projects"), 0, "tasks")).filter(task => field(task, "title") === active.title)
    .map(task => field(task, "status")), ['completed']);
  const stored = readFileSync(join(home, '.upshot-dashboard', 'observations', id, runA + '.json'), 'utf8');
  assert.doesNotMatch(stored, /raw-child-handle|private prompt/);
  assert.equal(command('publish', publish(runA, now, [], 'unregistered')).code, 2);

  const retry = { ...active, attemptId: 'retry-a', title: 'Replacement worker' };
  const newUpdate = publish(runA, now + 2, [retry]);
  const snapshots = await Promise.all([run('publish', newUpdate), ...Array.from({ length: 4 },
    () => run('snapshot'))]);
  for (const result of snapshots.slice(1)) {
    const activeCount = field(decode(result.stdout), "snapshot", "activeCount");
    assert.equal(field(activeCount, "coverage"), 'incomplete');
    assert.ok([1, 2].includes(numberValue(field(activeCount, "verified"))));
  }
  assert.deepEqual(field(json('snapshot'), "snapshot", "activeCount"), { coverage: 'incomplete', verified: 2 });

  const override = join(scratch, 'override.json');
  writeFileSync(override, JSON.stringify({ version: 1, projects: [{ id, observedAt: now, assignments: [] }] }));
  assert.deepEqual(field(json('snapshot', '--observations', override), "snapshot", "activeCount"),
    { coverage: 'complete', verified: 0 });
  json('remove', id);
  assert.deepEqual(field(json('snapshot'), "snapshot", "projects"), []);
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
  assert.deepEqual(present(snapshot.projects[1]).progress, { completed: 2, total: 9, inProgress: 3 });
  assert.equal(present(present(snapshot.projects[3]).tasks[0]).activityEvidence, 'stale');
  assert.equal(present(snapshot.projects[3]).sources.assignmentsObservedAt, '2026-12-15T09:30:00.000Z');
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
  assert.equal(field(entry, "path"), root);
  assert.deepEqual(json('register', root), entry);
  assert.deepEqual(json('list'), [entry]);
  assert.equal(command('remove', unregistered).code, 2);
  assert.deepEqual(json('remove', textValue(field(entry, "id"))), entry);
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
  assert.equal(field(entry, "path"), root);
  assert.deepEqual(json('register', root.toUpperCase()), entry);
  assert.deepEqual(json('list'), [entry]);
  assert.equal(command('snapshot', '--project', unregistered).code, 2);
  assert.equal(field(json('snapshot', '--project', alternate), "snapshot", "projects", 0, "sources", "plans"), 'available');
  assert.deepEqual(json('remove', root.toUpperCase()), entry);

  json('register', alternate);
  renameSync(root, join(scratch, 'Moved Atlas'));
  assert.equal(field(json('snapshot', '--project', root), "snapshot", "projects", 0, "sources", "plans"), 'unavailable');
  assert.equal(field(json('remove', root), "id"), textValue(field(entry, "id")));
  assert.deepEqual(json('list'), []);
});

test('Linux keeps Git roots with distinct path casing separate', { skip: process.platform !== 'linux' }, (t) => {
  const { command, json, project } = setup(t);
  const upper = json('register', project('Atlas'));
  const lower = json('register', project('atlas'));
  assert.notEqual(field(upper, "id"), field(lower, "id"));
  assert.equal(command('snapshot', '--project', textValue(field(upper, "path")).toUpperCase()).code, 2);
  assert.equal(field(field(json('snapshot', '--project', textValue(field(lower, "path"))), "snapshot"), "projectId"), field(lower, "id"));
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
  const attempt = reconcileAssignment(present(assignments[0]), { attemptId: 'one', state: 'started',
    actualModelId: 'observed-model', childHandle: 'private-handle' });
  const evidence = join(scratch, 'evidence.json');
  writeFileSync(evidence, JSON.stringify({
    version: 1,
    projects: [
      { id: field(a, "id"), observedAt: now, assignments: [attempt], candidates,
        tasks: [{ id: 'task', sliceRef: 'saved-workspaces/4', startedAt: now - 60_000 }],
        decisions,
        decision: { title: 'Review the preview', checklist: ['Open a saved workspace'] } },
      { id: field(b, "id"), observedAt: now - 7_200_000, assignments: [{ ...attempt, poolIds: ['shared'] }],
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
  const result = json('snapshot', '--project', textValue(field(a, "id")), '--observations', evidence);
  const snapshot = field(result, "snapshot");
  assert.equal(field(snapshot, "projectId"), field(a, "id"));
  assert.equal(field(snapshot, "projects", "length"), 2);
  assert.equal(field(snapshot, "pools", "length"), 2);
  assert.equal(field(field(snapshot, "pools"), 0, "remaining"), 0);
  assert.equal(field(field(snapshot, "pools"), 1, "remaining"), null);
  assert.equal(field(field(snapshot, "pools"), 1, "stale"), true);
  const selected = list(field(snapshot, "projects")).find(project => field(project, "id") === field(a, "id"));
  assert.equal(field(selected, "name"), label);
  assert.equal(field(field(selected, "tasks"), 0, "model"), 'observed-model');
  assert.equal(field(field(selected, "tasks"), 0, "rationale"), 'only-eligible-route');
  assert.equal(field(field(selected, "tasks"), 0, "sliceRef"), 'saved-workspaces/4');
  assert.equal(field(selected, "decision", "title"), 'Review the preview');
  assert.equal(field(field(list(field(snapshot, "projects")).find(project => field(project, "id") === field(b, "id")), "sources"), "assignments"), 'stale');
  assert.doesNotMatch(JSON.stringify(result), /neighbor-secret|private-handle|javascript:/);
  const browserless = json('snapshot', '--project', textValue(field(a, "id")), '--observations', evidence);
  assert.ok(!field(browserless, "sessionDir"));
  assert.deepEqual({ ...record(field(browserless, "snapshot")), observedAt: field(snapshot, "observedAt") }, snapshot);
  assert.equal(field(json('snapshot'), "snapshot", "projects", 0, "sources", "assignments"), 'unavailable');
  json('remove', textValue(field(b, "id")));
  assert.equal(field(json('snapshot'), "snapshot", "projects", "length"), 1);
});

test('ad-hoc session schema validation, per-record timestamps, sequence ordering, and sticky terminal attempts', (t) => {
  const { home, json, project } = setup(t);
  const projectId = textValue(field(json('register', project('alpha')), "id"));
  const registry = openRegistry(home);
  const now = Date.parse('2026-12-18T12:00:00Z');
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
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
  assert.ok(projectObs);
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
  assert.ok(afterSticky);
  assert.equal(present(afterSticky.assignments.find(a => a.attemptId === 'zzz-turn-1')).state, 'completed');
});

test('concurrent same-run-file publishObservation serializes via lockfile and recovers stale locks', async (t) => {
  const { home, json, project, run, scratch } = setup(t);
  const projectId = textValue(field(json('register', project('lock-demo')), "id"));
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
    const file = join(scratch, `concurrent-${String(idx)}.json`);
    const assignments = [
      {
        id: `session-${String(idx)}`,
        attemptId: `att-${String(idx)}`,
        state: 'started',
        kind: 'session',
        source: 't3',
        sequence: idx,
        title: `Session ${String(idx)}`,
      },
      ...(idx === 3 ? [{ id: 'done-task', attemptId: 'done-att', state: 'started', kind: 'session', source: 't3' }] : []),
    ];
    writeFileSync(file, JSON.stringify({ version: 1, projectId, runId, observedAt: now, assignments }));
    return file;
  });

  await Promise.all(files.map(file => run('publish', file)));

  const registry = openRegistry(home);
  const read = readObservations(registry.store, registry.list(), Date.now());
  const byAttempt = new Map(present(read.projects[0]).assignments.map(a => [a.attemptId, a]));
  assert.equal(byAttempt.get('done-att')?.state, 'completed', 'terminal state must stay sticky');
  for (let idx = 0; idx < 8; idx += 1) {
    assert.equal(byAttempt.get(`att-${String(idx)}`)?.state, 'started', `missing concurrent update att-${String(idx)}`);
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
  assert.ok(present(afterStaleRead.projects[0]).assignments.some(a => a.attemptId === 'att-stale'));
});

test('session-only run files bound historical retention to 200 entries while preserving live turns and Upshot runs', (t) => {
  const { home, json, project } = setup(t);
  const projectId = textValue(field(json('register', project('retention-demo')), "id"));
  const registry = openRegistry(home);
  const now = Date.parse('2026-12-18T12:00:00Z');
  const eightDaysAgo = now - 8 * 24 * 60 * 60 * 1000;
  const sessionRunId = '33333333-3333-4333-8333-333333333333';

  // 120 superseded non-terminal turns for one session + 100 >7d stale non-terminal turns + 20 completed turns
  // + 2 live non-terminal turns observed within 7 days = 240 historical + 2 live.
  const assignments = [];
  for (let i = 0; i < 100; i += 1) {
    assignments.push({
      id: `stale-${String(i)}`,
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
      id: `done-${String(i)}`,
      attemptId: `done-att-${String(i).padStart(3, '0')}`,
      state: 'completed',
      kind: 'session',
      source: 't3',
      observedAt: now - 10_000 + i,
      firstObservedAt: now - 10_000 + i,
    });
  }

  publishObservation(registry, { version: 1, projectId, runId: sessionRunId, observedAt: now, assignments }, now);
  const stored = decode(readFileSync(
    join(home, '.upshot-dashboard', 'observations', projectId, sessionRunId + '.json'), 'utf8',
  ));
  assert.equal(field(stored, "assignments", "length"), 202, 'expected 2 live + 200 most recent historical attempts');
  const ids = new Set(list(field(stored, "assignments")).map(a => field(a, "attemptId")));
  assert.equal(ids.has('sup-att-live'), true);
  assert.equal(ids.has('second-live-att'), true);
  assert.equal(ids.has('done-att-019'), true);
  assert.equal(ids.has('stale-att-000'), false, 'oldest >7d stale non-terminal turn must be pruned');
  assert.equal(ids.has('stale-att-039'), false, 'first 40 oldest historical attempts must be pruned');
  assert.equal(ids.has('stale-att-040'), true, '200th most recent historical attempt must be retained');

  // Non-session Upshot run files are never pruned even beyond 200 entries.
  const upshotRunId = '44444444-4444-4444-8444-444444444444';
  const upshotAssignments = Array.from({ length: 225 }, (_, i) => ({
    id: `slice-${String(i)}`,
    attemptId: `slice-att-${String(i)}`,
    state: 'completed',
    observedAt: now - 100_000 + i,
    firstObservedAt: now - 100_000 + i,
  }));
  publishObservation(registry, {
    version: 1, projectId, runId: upshotRunId, observedAt: now, assignments: upshotAssignments,
  }, now);
  const storedUpshot = decode(readFileSync(
    join(home, '.upshot-dashboard', 'observations', projectId, upshotRunId + '.json'), 'utf8',
  ));
  assert.equal(field(storedUpshot, "assignments", "length"), 225, 'Upshot non-session run files must never be pruned');
});

test('dashboard publish --worktree attaches linked-worktree worktreeKey only for true linked worktrees of projectId', (t) => {
  const { home, json, scratch } = setup(t);
  const mainRepo = join(scratch, 'wt-main');
  const linkedWt = join(scratch, 'wt-linked');
  const otherRepo = join(scratch, 'wt-other');
  const otherWt = join(scratch, 'wt-other-linked');
  mkdirSync(mainRepo, { recursive: true });
  mkdirSync(otherRepo, { recursive: true });

  const runGit = (cwd: string, args: string[]) => execFileSync('git', ['-C', cwd, ...args], {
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
    version: 1, projectId: textValue(field(entry, "id")), runId, observedAt: now,
    assignments: [
      { id: 't1', attemptId: 'a1', state: 'started', title: 'Derived wt' },
      { id: 't2', attemptId: 'a2', state: 'started', title: 'Explicit wt', worktreeKey: explicitKey },
    ],
  }));
  json('publish', file1, '--worktree', linkedWt);

  // Publishing with --worktree pointing to primary checkout, another repo's linked worktree, or UNC omits worktreeKey.
  const file2 = join(scratch, 'pub-primary.json');
  writeFileSync(file2, JSON.stringify({
    version: 1, projectId: textValue(field(entry, "id")), runId, observedAt: now,
    assignments: [{ id: 't3', attemptId: 'a3', state: 'started', title: 'Primary' }],
  }));
  json('publish', file2, '--worktree', mainRepo);

  const file3 = join(scratch, 'pub-other.json');
  writeFileSync(file3, JSON.stringify({
    version: 1, projectId: textValue(field(entry, "id")), runId, observedAt: now,
    assignments: [{ id: 't4', attemptId: 'a4', state: 'started', title: 'Other repo' }],
  }));
  json('publish', file3, '--worktree', otherWt);

  const file4 = join(scratch, 'pub-unc.json');
  writeFileSync(file4, JSON.stringify({
    version: 1, projectId: textValue(field(entry, "id")), runId, observedAt: now,
    assignments: [{ id: 't5', attemptId: 'a5', state: 'started', title: 'UNC' }],
  }));
  json('publish', file4, '--worktree', '\\\\server\\share\\wt');

  const stored = decode(readFileSync(
    join(home, '.upshot-dashboard', 'observations', textValue(field(entry, "id")), runId + '.json'), 'utf8',
  ));
  const byId = new Map(list(field(stored, "assignments")).map(a => [field(a, "id"), a]));
  assert.equal(field(byId.get('t1'), "worktreeKey"), expectedKey);
  assert.equal(field(byId.get('t2'), "worktreeKey"), explicitKey);
  assert.equal(field(byId.get('t3'), "worktreeKey"), undefined);
  assert.equal(field(byId.get('t4'), "worktreeKey"), undefined);
  assert.equal(field(byId.get('t5'), "worktreeKey"), undefined);
});

test('dashboard snapshot includes passive linked worktrees without leaking paths or inflating activeCount', (t) => {
  const { json, project, scratch } = setup(t);
  const root = project('atlas');
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-C', cwd, ...args], {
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
    projects: [{ id: textValue(field(entry, "id")), observedAt: now, assignments: [] }],
  }));

  const result = json('snapshot', '--observations', evidence);
  const proj = present(list(field(result, "snapshot", "projects"))[0]);
  assert.equal(field(proj, "sources", "worktrees"), 'available');
  assert.equal(field(proj, "worktrees", "length"), 1);
  assert.equal(field(field(proj, "worktrees"), 0, "label"), 'atlas-wt-feature');
  assert.equal(field(field(proj, "worktrees"), 0, "branch"), 'feat/worktree-check');
  assert.equal(field(field(proj, "worktrees"), 0, "dirty"), true);
  assert.equal(field(field(proj, "worktrees"), 0, "ahead"), 0);
  assert.equal(field(field(proj, "worktrees"), 0, "behind"), 0);
  assert.deepEqual(field(proj, "activeCount"), { coverage: 'complete', verified: 0 });
  assert.deepEqual(field(result, "snapshot", "activeCount"), { coverage: 'complete', verified: 0 });
  assert.deepEqual(field(result, "snapshot", "pools"), []);

  assert.equal(JSON.stringify(field(result, "snapshot")).includes(root), false);
  assert.equal(JSON.stringify(field(result, "snapshot")).includes(linked), false, 'snapshot JSON must not leak raw worktree path');
});

test('dashboard t3-publish CLI persists unbound sessions concurrently without lost updates or privacy leaks', async (t) => {
  const { command, home, json, project, run, scratch } = setup(t);
  const root = project('t3-cli-demo');
  const entry = json('register', root, '--name', 'T3 Demo');
  const now = Date.now();
  const stamp = (time: number) => new Date(time).toISOString();
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');

  // Launch 6 concurrent `dashboard t3-publish FILE` processes targeting the same registered project.
  const files = Array.from({ length: 6 }, (_, idx) => {
    const file = join(scratch, `t3-input-${String(idx)}.json`);
    const threadId = `cli-thread-${String(idx)}`;
    const runId = `cli-run-${String(idx)}`;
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
          title: `SECRET_CLI_TITLE_${String(idx)}`,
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
        items: [{ text: `SECRET_CLI_PROMPT_${String(idx)}` }],
      }],
    }));
    return file;
  });

  const results = await Promise.all(files.map(file => run('t3-publish', file)));
  for (const res of results) {
    const parsed = decode(res.stdout);
    assert.equal(field(parsed, "version"), 1);
    assert.equal(field(parsed, "projectsUpdated"), 1);
    assert.equal(field(parsed, "sessionsPublished"), 1);
    assert.doesNotMatch(res.stdout, /SECRET_CLI_|cli-thread-|cli-run-/);
  }

  // Every concurrent session survived without lost updates and integrates cleanly into snapshot.
  const snapshot = field(json('snapshot'), "snapshot");
  const proj = list(field(snapshot, "projects")).find(item => field(item, "id") === textValue(field(entry, "id")));
  assert.equal(field(proj, "sources", "assignments"), 'partial');
  assert.deepEqual(field(proj, "activeCount"), { coverage: 'incomplete', verified: 6 });
  const taskIds = new Set(list(field(proj, "tasks")).map(task => field(task, "id")));
  for (let idx = 0; idx < 6; idx += 1) {
    const expectedId = 't3-' + sha(`t3:cli-thread-${String(idx)}`).slice(0, 16);
    assert.equal(taskIds.has(expectedId), true, `missing concurrent t3-publish session ${String(idx)}`);
  }
  for (const task of list(field(proj, "tasks"))) {
    assert.equal(field(task, "kind"), 'session');
    assert.equal(field(task, "role"), 'Session');
    assert.equal(field(task, "source"), 't3');
    assert.equal(field(task, "harness"), 'T3');
    assert.equal(field(task, "sessionKey"), undefined);
    assert.equal(field(task, "worktreeKey"), undefined);
    assert.equal(field(task, "sequence"), undefined);
  }
  const snapshotText = JSON.stringify(snapshot);
  assert.doesNotMatch(snapshotText, /SECRET_CLI_|cli-thread-|cli-run-/);
  assert.equal(snapshotText.includes(root), false, 'snapshot JSON must never contain raw repository root path');

  // Lockfile cleaned up and invalid invocation returns exit code 2.
  const runHex = sha('upshot-t3-sessions-v1:' + textValue(field(entry, "id"))).slice(0, 32);
  const expectedRunId = [
    runHex.slice(0, 8),
    runHex.slice(8, 12),
    '5' + runHex.slice(13, 16),
    ((parseInt(present(runHex[16]), 16) & 0x3) | 0x8).toString(16) + runHex.slice(17, 20),
    runHex.slice(20, 32),
  ].join('-');
  assert.equal(existsSync(join(home, '.upshot-dashboard', 'observations', textValue(field(entry, "id")), expectedRunId + '.lock')), false);
  assert.equal(command('t3-publish').code, 2);
  assert.equal(command('t3-publish', join(scratch, 'missing.json')).code, 2);
});

test('dashboard hooks status, enable, and disable manage multi-harness hooks.json with script gating, env precedence, and unsafe-file protection', (t) => {
  const { home, scratch } = setup(t);
  const runHooks = (args: string[], extraEnv: NodeJS.ProcessEnv = {}) => {
    const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home, ...extraEnv };
    for (const key of ['UPSHOT_CLAUDE_ACTIVITY_HOOK', 'UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK', 'UPSHOT_CODEX_ACTIVITY_HOOK', 'CODEX_HOME']) {
      if (!Object.hasOwn(extraEnv, key)) Reflect.deleteProperty(env, key);
    }
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', 'hooks', ...args], {
      cwd: scratch, env, encoding: 'utf8', windowsHide: true,
    });
    return { code: status, stdout, stderr };
  };
  const jsonHooks = (args: string[], extraEnv: NodeJS.ProcessEnv = {}) => {
    const result = runHooks(args, extraEnv);
    assert.equal(result.code, 0, result.stderr);
    return decode(result.stdout);
  };

  // Default state is all-disabled with claude, antigravity, and codex scripts all available.
  const initialStatus = jsonHooks(['status']);
  assert.equal(field(initialStatus, "envOverrideActive"), false);
  assert.deepEqual(field(initialStatus, "harnesses", "claude"), {
    harness: 'claude',
    configured: false,
    envVar: 'UPSHOT_CLAUDE_ACTIVITY_HOOK',
    envOverride: null,
    effective: false,
    scriptAvailable: true,
    envOverrideActive: false,
  });
  assert.deepEqual(field(initialStatus, "harnesses", "antigravity"), {
    harness: 'antigravity',
    configured: false,
    envVar: 'UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK',
    envOverride: null,
    effective: false,
    scriptAvailable: true,
    envOverrideActive: false,
  });
  assert.equal(field(field(initialStatus, "harnesses"), "codex", "configured"), false);
  assert.equal(field(field(initialStatus, "harnesses"), "codex", "scriptAvailable"), true);
  assert.equal(field(field(initialStatus, "harnesses"), "codex", "registered"), false);
  assert.equal(field(field(initialStatus, "harnesses"), "codex", "targetExists"), false);
  assert.equal(field(field(initialStatus, "harnesses"), "codex", "commandCurrent"), false);
  assert.match(textValue(field(field(initialStatus, "harnesses"), "codex", "trustNote")), /\/hooks/);
  assert.equal(existsSync(join(home, '.codex')), false);
  assert.deepEqual(jsonHooks(['status', '--harness', 'all']), initialStatus);
  assert.deepEqual(jsonHooks(['status', '--harness', 'claude']), field(initialStatus, "harnesses", "claude"));
  assert.deepEqual(jsonHooks(['status', '--harness', 'antigravity']), field(initialStatus, "harnesses", "antigravity"));
  assert.deepEqual(jsonHooks(['status', '--harness', 'codex']), field(initialStatus, "harnesses", "codex"));

  const hooksFile = join(home, '.upshot-dashboard', 'hooks.json');
  assert.equal(existsSync(hooksFile), false);

  // Bare enable enables claude and antigravity, and skips codex when ~/.codex is absent without creating ~/.codex.
  const bareEnabled = jsonHooks(['enable']);
  assert.equal(field(bareEnabled, "envOverrideActive"), false);
  assert.equal(field(field(bareEnabled, "harnesses"), "claude", "configured"), true);
  assert.equal(field(field(bareEnabled, "harnesses"), "claude", "effective"), true);
  assert.equal(field(field(bareEnabled, "harnesses"), "antigravity", "configured"), true);
  assert.equal(field(field(bareEnabled, "harnesses"), "antigravity", "scriptAvailable"), true);
  assert.equal(field(field(bareEnabled, "harnesses"), "antigravity", "effective"), true);
  assert.equal(field(field(bareEnabled, "harnesses"), "codex", "configured"), false);
  assert.equal(field(field(bareEnabled, "harnesses"), "codex", "scriptAvailable"), true);
  assert.equal(field(field(bareEnabled, "harnesses"), "codex", "registered"), false);
  assert.equal(field(field(bareEnabled, "harnesses"), "codex", "skipped"), true);
  assert.equal(field(field(bareEnabled, "harnesses"), "codex", "reason"), 'codex-home-absent');
  assert.match(textValue(field(field(bareEnabled, "harnesses"), "codex", "note")), /--harness codex/i);
  assert.equal(existsSync(join(home, '.codex')), false);
  assert.match(textValue(field(bareEnabled, "note")), /--harness codex/i);
  assert.deepEqual(decode(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: true,
    antigravityActivity: true,
    codexActivity: false,
  });

  // Per-harness env precedence: "0" force-disables over hooks.json: true; "1" enables over hooks.json: false.
  const statusZero = jsonHooks(['status', '--harness', 'claude'], { UPSHOT_CLAUDE_ACTIVITY_HOOK: '0' });
  assert.equal(field(statusZero, "configured"), true);
  assert.equal(field(statusZero, "envOverride"), '0');
  assert.equal(field(statusZero, "effective"), false);
  assert.equal(field(statusZero, "envOverrideActive"), true);
  assert.match(textValue(field(statusZero, "note")), /UPSHOT_CLAUDE_ACTIVITY_HOOK="0"/);

  const statusAgZero = jsonHooks(['status', '--harness', 'antigravity'], { UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '0' });
  assert.equal(field(statusAgZero, "configured"), true);
  assert.equal(field(statusAgZero, "envOverride"), '0');
  assert.equal(field(statusAgZero, "scriptAvailable"), true);
  assert.equal(field(statusAgZero, "effective"), false);
  assert.equal(field(statusAgZero, "envOverrideActive"), true);
  assert.match(textValue(field(statusAgZero, "note")), /UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="0"/);

  const statusCodexOne = jsonHooks(['status', '--harness', 'codex'], { UPSHOT_CODEX_ACTIVITY_HOOK: '1' });
  assert.equal(field(statusCodexOne, "configured"), false);
  assert.equal(field(statusCodexOne, "envOverride"), '1');
  assert.equal(field(statusCodexOne, "scriptAvailable"), true);
  assert.equal(field(statusCodexOne, "effective"), true);
  assert.equal(field(statusCodexOne, "envOverrideActive"), true);
  assert.match(textValue(field(statusCodexOne, "note")), /UPSHOT_CODEX_ACTIVITY_HOOK="1"/);

  const enabledUnderZero = jsonHooks(['enable', '--harness', 'claude'], { UPSHOT_CLAUDE_ACTIVITY_HOOK: '0' });
  assert.equal(field(enabledUnderZero, "configured"), true);
  assert.equal(field(enabledUnderZero, "envOverride"), '0');
  assert.equal(field(enabledUnderZero, "effective"), false);
  assert.equal(field(enabledUnderZero, "envOverrideActive"), true);
  assert.match(textValue(field(enabledUnderZero, "note")), /UPSHOT_CLAUDE_ACTIVITY_HOOK="0"/);

  // Disable under UPSHOT_CLAUDE_ACTIVITY_HOOK="1" persists false for claude while preserving antigravityActivity: true.
  const disabledUnderOne = jsonHooks(['disable', '--harness', 'claude'], { UPSHOT_CLAUDE_ACTIVITY_HOOK: '1' });
  assert.equal(field(disabledUnderOne, "configured"), false);
  assert.equal(field(disabledUnderOne, "envOverride"), '1');
  assert.equal(field(disabledUnderOne, "effective"), true);
  assert.equal(field(disabledUnderOne, "envOverrideActive"), true);
  assert.match(textValue(field(disabledUnderOne, "note")), /UPSHOT_CLAUDE_ACTIVITY_HOOK="1"/);
  assert.deepEqual(decode(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: false,
    antigravityActivity: true,
    codexActivity: false,
  });

  // Disable antigravity under UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="1" persists false and warns explicitly.
  const agDisabledUnderOne = jsonHooks(['disable', '--harness', 'antigravity'], { UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '1' });
  assert.equal(field(agDisabledUnderOne, "configured"), false);
  assert.equal(field(agDisabledUnderOne, "envOverride"), '1');
  assert.equal(field(agDisabledUnderOne, "effective"), true);
  assert.equal(field(agDisabledUnderOne, "envOverrideActive"), true);
  assert.match(textValue(field(agDisabledUnderOne, "note")), /UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="1"/);
  assert.deepEqual(decode(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: false,
    antigravityActivity: false,
    codexActivity: false,
  });

  // Legacy Claude-only hooks.json reads cleanly with omitted harness keys defaulting to false.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true }) + '\n', { mode: 0o600 });
  const legacyStatus = jsonHooks(['status']);
  assert.equal(field(field(legacyStatus, "harnesses"), "claude", "configured"), true);
  assert.equal(field(field(legacyStatus, "harnesses"), "antigravity", "configured"), false);
  assert.equal(field(field(legacyStatus, "harnesses"), "codex", "configured"), false);

  // Non-boolean harness key fails closed to all-false.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, codexActivity: 'yes' }) + '\n', { mode: 0o600 });
  const badTypeStatus = jsonHooks(['status']);
  assert.equal(field(field(badTypeStatus, "harnesses"), "claude", "configured"), false);
  assert.equal(field(field(badTypeStatus, "harnesses"), "antigravity", "configured"), false);
  assert.equal(field(field(badTypeStatus, "harnesses"), "codex", "configured"), false);

  // Unsafe POSIX permissions fail closed on status.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: true, codexActivity: true }) + '\n', { mode: 0o600 });
  const enforcePosixPermissions = process.platform !== 'win32';
  if (enforcePosixPermissions) {
    chmodSync(hooksFile, 0o644);
    const unsafePermStatus = jsonHooks(['status']);
    assert.equal(field(field(unsafePermStatus, "harnesses"), "claude", "configured"), false);
    assert.equal(field(field(unsafePermStatus, "harnesses"), "antigravity", "configured"), false);
    assert.equal(field(field(unsafePermStatus, "harnesses"), "codex", "configured"), false);
    chmodSync(hooksFile, 0o600);
  }

  // Disable cleanly without override.
  const disabledAll = jsonHooks(['disable']);
  assert.equal(field(disabledAll, "envOverrideActive"), false);
  assert.equal(field(field(disabledAll, "harnesses"), "claude", "configured"), false);
  assert.equal(field(field(disabledAll, "harnesses"), "antigravity", "configured"), false);
  assert.equal(field(field(disabledAll, "harnesses"), "codex", "configured"), false);

  // Hardlinked hooks.json fails closed on status and is rejected on write.
  rmSync(hooksFile);
  const external = join(scratch, 'external-hooks.json');
  writeFileSync(external, JSON.stringify({ version: 1, claudeActivity: true }));
  linkSync(external, hooksFile);
  const hardlinkStatus = jsonHooks(['status']);
  assert.equal(field(field(hardlinkStatus, "harnesses"), "claude", "configured"), false);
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
  assert.ok("harnesses" in strippedRes);
  assert.equal(present(strippedRes.harnesses.claude).scriptAvailable, false);
  assert.equal(present(strippedRes.harnesses.antigravity).scriptAvailable, false);
  assert.equal(present(strippedRes.harnesses.codex).scriptAvailable, false);
  assert.equal(existsSync(hooksFile), false);

  // Per-harness enable/disable preserves untouched harness flags, and setClaudeActivityHook stays compatible.
  setActivityHooks(store, true, { harness: 'antigravity', env: {}, pluginRoot: fullPluginRoot });
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: false, antigravityActivity: true, codexActivity: false });
  setActivityHooks(store, true, { harness: 'codex', env: {}, pluginRoot: fullPluginRoot });
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: false, antigravityActivity: true, codexActivity: true });
  const claudeWrap = setClaudeActivityHook(store, true, {}, { pluginRoot: fullPluginRoot });
  assert.ok("configured" in claudeWrap);
  assert.equal(claudeWrap.configured, true);
  assert.equal(claudeWrap.effective, true);
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: true, antigravityActivity: true, codexActivity: true });

  // Running bare enable from a hooks-stripped plugin root preserves already-enabled flags in shared hooks.json.
  const strippedPreserved = setActivityHooks(store, true, { harness: 'all', env: {}, pluginRoot: strippedPluginRoot });
  assert.ok("harnesses" in strippedPreserved);
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: true, antigravityActivity: true, codexActivity: true });
  assert.equal(present(strippedPreserved.harnesses.claude).configured, true);
  assert.equal(present(strippedPreserved.harnesses.claude).scriptAvailable, false);
  assert.equal(present(strippedPreserved.harnesses.claude).effective, false);
  assert.equal(present(strippedPreserved.harnesses.claude).skipped, true);
  assert.match(present(present(strippedPreserved.harnesses.claude).note), /left unchanged \(already enabled in hooks\.json\)/);
  assert.doesNotMatch(present(present(strippedPreserved.harnesses.claude).note), /left disabled/i);

  setActivityHooks(store, false, { harness: 'antigravity', env: {}, pluginRoot: fullPluginRoot });
  assert.deepEqual(readHooksConfig(store), { version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: true });
  const codexEnvStatus = resolveHooksStatus(store, {
    harness: 'codex',
    env: { UPSHOT_CODEX_ACTIVITY_HOOK: '0' },
    pluginRoot: fullPluginRoot,
  });
  assert.ok("configured" in codexEnvStatus);
  assert.equal(codexEnvStatus.configured, true);
  assert.equal(codexEnvStatus.envOverride, '0');
  assert.equal(codexEnvStatus.effective, false);
  assert.equal(codexEnvStatus.envOverrideActive, true);
  const agEnvOneFull = resolveHooksStatus(store, {
    harness: 'antigravity',
    env: { UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '1' },
    pluginRoot: fullPluginRoot,
  });
  assert.ok("configured" in agEnvOneFull);
  assert.equal(agEnvOneFull.configured, false);
  assert.equal(agEnvOneFull.envOverride, '1');
  assert.equal(agEnvOneFull.scriptAvailable, true);
  assert.equal(agEnvOneFull.effective, true);
  assert.equal(agEnvOneFull.envOverrideActive, true);
  assert.match(present(agEnvOneFull.note), /UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="1"/);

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
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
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

  // Concise terminal update carries forward all omitted descriptive/correlation fields while explicit values win.
  const attempts = new Map<string, ObservedAttempt>();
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
  assert.ok(merged);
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
  assert.equal(present(attempts.get('plan-att-1')).state, 'completed');
  assert.equal(present(attempts.get('plan-att-1')).title, 'Draft architecture plan');

  // Snapshot maps kind: "plan" to role: "Planning" and keeps it at Tier 1.
  const snapshot = buildDashboardSnapshot(
    [{ id: 'proj-1', path: root, name: 'Carry' }],
    { projects: [{ id: 'proj-1', observedAt: now, assignments: [merged] }] },
    'proj-1',
    now,
  );
  assert.equal(present(present(snapshot.projects[0]).tasks[0]).role, 'Planning');
  assert.equal(present(present(snapshot.projects[0]).tasks[0]).title, 'Draft architecture plan');
  assert.equal(present(present(snapshot.projects[0]).tasks[0]).startedAt, new Date(now - 30_000).toISOString());
  assert.equal(present(present(snapshot.projects[0]).tasks[0]).endedAt, new Date(now - 1000).toISOString());
});

test('single-line dashboard publish CLI supports Implementation, Planning, and Review with carry-forward, strict validation, and Tier-3 deduplication', (t) => {
  const { command, home, json, scratch } = setup(t);
  const runGit = (cwd: string, args: string[]) => execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
  });
  const initRepo = (name: string) => {
    const dir = join(scratch, name);
    cpSync(new URL('../../../tests/fixtures/slice-browser/', import.meta.url), dir, { recursive: true });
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
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home };
  const publishIn = (cwd: string, ...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', 'publish', ...args], {
      cwd, env, encoding: 'utf8', windowsHide: true,
    });
    return { code: status, stdout, stderr };
  };

  // 1. Implementation slice started via single-line flags with --worktree and repeatable --pool.
  const implStart = json(
    'publish',
    '--project', textValue(field(entry, "id")),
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
  assert.equal(field(implStart, "published"), true);
  assert.equal(field(implStart, "projectId"), textValue(field(entry, "id")));
  assert.equal(field(implStart, "runId"), runId);

  // Heartbeat without --started-at preserves original startedAt and all descriptive metadata.
  const implBeat = json(
    'publish',
    '--project', textValue(field(entry, "id")),
    '--run', runId,
    '--id', 'slice-impl',
    '--attempt', 'slice-impl-att-1',
    '--state', 'started',
    '--observed-at', String(tBeat),
  );
  assert.equal(field(implBeat, "published"), true);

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
  assert.equal(field(planStart, "published"), true);
  assert.equal(field(planStart, "projectId"), textValue(field(entry, "id")));

  // Seed an active Tier-3 claude-hook session in the same linked worktree.
  const hookFile = join(scratch, 'hook-session.json');
  writeFileSync(hookFile, JSON.stringify({
    version: 1,
    projectId: textValue(field(entry, "id")),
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
  const snapActive = field(json('snapshot'), "snapshot");
  const projActive = list(field(snapActive, "projects")).find(p => field(p, "id") === textValue(field(entry, "id")));
  assert.equal(list(field(projActive, "tasks")).some(task => field(task, "kind") === 'session'), false, 'Tier-3 hook bar must be deduplicated');
  const activePlan = list(field(projActive, "tasks")).find(task => field(task, "role") === 'Planning');
  assert.ok(activePlan, 'expected Planning task in snapshot');
  assert.equal(field(activePlan, "title"), 'Author reliability plan');
  assert.equal(field(activePlan, "startedAt"), new Date(tStart).toISOString());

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
  assert.equal(field(reviewStart, "published"), true);

  // Concise terminal updates preserve startedAt, sliceRef, title, modelId, harness, worktreeKey, and poolIds.
  json(
    'publish',
    '--project', textValue(field(entry, "id")),
    '--run', runId,
    '--id', 'slice-impl',
    '--attempt', 'slice-impl-att-1',
    '--state', 'completed',
    '--actual-model', 'model-impl-v2',
    '--observed-at', String(tEnd),
  );
  json(
    'publish',
    '--project', textValue(field(entry, "id")),
    '--run', runId,
    '--id', 'plan-author',
    '--attempt', 'plan-author-att-1',
    '--state', 'completed',
    '--observed-at', String(tEnd),
  );
  json(
    'publish',
    '--project', textValue(field(entry, "id")),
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
  assert.equal(field(decode(cwdPublish.stdout), "published"), true);

  const storedRun = decode(readFileSync(
    join(home, '.upshot-dashboard', 'observations', textValue(field(entry, "id")), runId + '.json'), 'utf8',
  ));
  const storedById = new Map(list(field(storedRun, "assignments")).map(a => [field(a, "id"), a]));
  const storedImpl = storedById.get('slice-impl');
  assert.equal(field(storedImpl, "state"), 'completed');
  assert.equal(field(storedImpl, "startedAt"), tStart);
  assert.equal(field(storedImpl, "endedAt"), tEnd);
  assert.equal(field(storedImpl, "sliceRef"), 'saved-workspaces/4');
  assert.equal(field(storedImpl, "title"), 'Implement single-line publish');
  assert.equal(field(storedImpl, "modelId"), 'model-impl');
  assert.equal(field(storedImpl, "actualModelId"), 'model-impl-v2');
  assert.equal(field(storedImpl, "harness"), 'harness-impl');
  assert.equal(field(storedImpl, "worktreeKey"), expectedLinkedKey);
  assert.deepEqual(field(storedImpl, "poolIds"), ['pool-alpha', 'pool-beta']);

  const storedPlan = storedById.get('plan-author');
  assert.equal(field(storedPlan, "kind"), 'plan');
  assert.equal(field(storedPlan, "state"), 'completed');
  assert.equal(field(storedPlan, "startedAt"), tStart);
  assert.equal(field(storedPlan, "endedAt"), tEnd);
  assert.equal(field(storedPlan, "worktreeKey"), expectedLinkedKey);

  const storedReview = storedById.get('review-slice-4');
  assert.equal(field(storedReview, "kind"), 'review');
  assert.equal(field(storedReview, "state"), 'completed');
  assert.equal(field(storedReview, "worktreeKey"), undefined, 'primary checkout --worktree must not attach worktreeKey');

  const storedCwd = storedById.get('cwd-no-wt');
  assert.equal(field(storedCwd, "worktreeKey"), undefined, 'omitting --worktree must never auto-attach process.cwd()');

  const snapAfter = field(json('snapshot'), "snapshot");
  const projAfter = list(field(snapAfter, "projects")).find(p => field(p, "id") === textValue(field(entry, "id")));
  const roles = new Set(list(field(projAfter, "tasks")).map(t => field(t, "role")));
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
  assert.deepEqual(decode(skipped.stdout), { published: false, skipped: true, reason: 'unregistered' });

  // 5. Fail-loud validation: every malformed flag exits 2 naming the flag and writes nothing.
  const runFilePath = join(home, '.upshot-dashboard', 'observations', textValue(field(entry, "id")), runId + '.json');
  const beforeInvalid = readFileSync(runFilePath, 'utf8');
  const baseValid = ['publish', '--project', textValue(field(entry, "id")), '--run', runId, '--id', 'bad-check', '--attempt', 'bad-att', '--state', 'started'];
  const invalidCases: [string[], RegExp][] = [
    [['publish', '--project', textValue(field(entry, "id")), '--run', 'not-a-uuid', '--id', 't1', '--attempt', 'a1', '--state', 'started'], /--run/],
    [['publish', '--project', textValue(field(entry, "id")), '--run', runId, '--id', 'bad id', '--attempt', 'a1', '--state', 'started'], /--id/],
    [['publish', '--project', textValue(field(entry, "id")), '--run', runId, '--id', 't1', '--attempt', 'bad attempt', '--state', 'started'], /--attempt/],
    [['publish', '--project', textValue(field(entry, "id")), '--run', runId, '--id', 't1', '--attempt', 'a1', '--state', 'bogus'], /--state/],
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
    assert.equal(res.code, 2, `expected exit 2 for ${present(args).join(' ')}`);
    assert.match(res.stderr, present(pattern), `expected ${String(pattern)} in stderr for ${present(args).join(' ')}: ${res.stderr}`);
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
    '--project', textValue(field(entry, "id")),
    '--run', runId,
    '--id', 'impl-only',
    '--attempt', 'impl-only-att-1',
    '--state', 'completed',
    '--title', 'Impl',
    '--observed-at', String(tBase),
  );
  const runFilePath = join(home, '.upshot-dashboard', 'observations', textValue(field(entry, "id")), runId + '.json');
  const beforeConflict = readFileSync(runFilePath, 'utf8');
  const conflictingUpdate = command(
    'publish',
    '--project', textValue(field(entry, "id")),
    '--run', runId,
    '--id', 'impl-only',
    '--attempt', 'impl-only-att-1',
    '--state', 'started',
    '--kind', 'review',
    '--observed-at', String(tBase + 4_000),
  );
  assert.equal(conflictingUpdate.code, 2);
  assert.match(conflictingUpdate.stderr, /Conflicting dashboard assignment identity/);
  assert.equal(readFileSync(runFilePath, 'utf8'), beforeConflict);

  json(
    'publish',
    '--project', textValue(field(entry, "id")),
    '--run', runId,
    '--id', 'impl-only',
    '--attempt', 'impl-only-att-1',
    '--state', 'started',
    '--slice', 'demo/9',
    '--model', 'stale-model',
    '--started-at', String(tBase + 4_000),
    '--observed-at', String(tBase + 4_000),
  );

  const storedAfterLate = decode(readFileSync(runFilePath, 'utf8'));
  const implRecord = list(field(storedAfterLate, "assignments")).find(a => field(a, "attemptId") === 'impl-only-att-1');
  assert.equal(field(implRecord, "state"), 'completed');
  assert.equal(field(implRecord, "kind"), undefined, 'stale started must not turn Implementation into Review');
  assert.equal(field(implRecord, "sliceRef"), undefined, 'stale started must not backfill sliceRef');
  assert.equal(field(implRecord, "modelId"), undefined, 'stale started must not backfill modelId');
  assert.equal(field(implRecord, "startedAt"), undefined, 'stale started must not backfill startedAt');
  assert.equal(field(implRecord, "endedAt"), tBase);

  const snap = field(json('snapshot'), "snapshot");
  const task = list(field(list(field(snap, "projects")).find(p => field(p, "id") === textValue(field(entry, "id"))), "tasks")).find(item => field(item, "title") === 'Impl');
  assert.equal(field(task, "role"), 'Implementation');
  assert.equal(field(task, "sliceRef"), undefined);
  assert.equal(field(task, "model"), undefined);
  assert.equal(field(task, "startedAt"), null);

  // Finding 3: single-line flag mode rejects endedAt earlier than carried-forward startedAt with zero writes.
  json(
    'publish',
    '--project', textValue(field(entry, "id")),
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
    '--project', textValue(field(entry, "id")),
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
    '--project', textValue(field(entry, "id")),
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
  const combinedAttempts = new Map<string, ObservedAttempt>();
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
  assert.ok(combo);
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

test('dashboard hooks manages ~/.codex/hooks.json with strict write ordering, safety guards, and stripped-ZIP handling', (t) => {
  const { home, scratch } = setup(t);
  const hooksFile = join(home, '.upshot-dashboard', 'hooks.json');
  const codexHome = join(home, '.codex');
  const codexHooksFile = join(codexHome, 'hooks.json');
  const runHooks = (args: string[], extraEnv: NodeJS.ProcessEnv = {}) => {
    const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home, ...extraEnv };
    for (const key of ['UPSHOT_CLAUDE_ACTIVITY_HOOK', 'UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK', 'UPSHOT_CODEX_ACTIVITY_HOOK', 'CODEX_HOME']) {
      if (!Object.hasOwn(extraEnv, key)) Reflect.deleteProperty(env, key);
    }
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', 'hooks', ...args], {
      cwd: scratch, env, encoding: 'utf8', windowsHide: true,
    });
    return { code: status, stdout, stderr };
  };
  const jsonHooks = (args: string[], extraEnv: NodeJS.ProcessEnv = {}) => {
    const res = runHooks(args, extraEnv);
    assert.equal(res.code, 0, res.stderr);
    return decode(res.stdout);
  };

  // Disable when ~/.codex is absent clears hooks.json without creating ~/.codex.
  const disableAbsent = jsonHooks(['disable', '--harness', 'codex']);
  assert.equal(field(disableAbsent, "configured"), false);
  assert.equal(field(disableAbsent, "registered"), false);
  assert.equal(existsSync(codexHome), false);
  assert.equal(existsSync(codexHooksFile), false);

  // Explicit --harness codex creates ~/.codex (0o700 on POSIX), registers all 4 events, and returns trustRequired + trustNote.
  const enabledCodex = jsonHooks(['enable', '--harness', 'codex']);
  assert.equal(field(enabledCodex, "configured"), true);
  assert.equal(field(enabledCodex, "effective"), true);
  assert.equal(field(enabledCodex, "registered"), true);
  assert.equal(field(enabledCodex, "targetExists"), true);
  assert.equal(field(enabledCodex, "commandCurrent"), true);
  assert.equal(field(enabledCodex, "trustRequired"), true);
  assert.match(textValue(field(enabledCodex, "trustNote")), /\/hooks/);
  assert.match(textValue(field(enabledCodex, "trustNote")), /\[features\] hooks/);
  assert.match(textValue(field(enabledCodex, "note")), /\/hooks/);
  assert.equal(existsSync(codexHome), true);
  const enforcePosixPerms = process.platform !== 'win32';
  if (enforcePosixPerms) {
    assert.equal(lstatSync(codexHome).mode & 0o777, 0o700);
  }
  const writtenCodexHooks = decode(readFileSync(codexHooksFile, 'utf8'));
  assert.deepEqual(Object.keys(record(field(writtenCodexHooks, "hooks"))).sort(), ['Interrupt', 'SessionEnd', 'Stop', 'UserPromptSubmit']);
  assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), true);

  // Read-only status reports registered, targetExists, commandCurrent, and trustNote cleanly.
  const st = jsonHooks(['status', '--harness', 'codex']);
  assert.equal(field(st, "registered"), true);
  assert.equal(field(st, "scriptAvailable"), true);
  assert.equal(field(st, "targetExists"), true);
  assert.equal(field(st, "commandCurrent"), true);
  assert.match(textValue(field(st, "trustNote")), /\/hooks/);

  // Bare enable when ~/.codex exists registers Codex alongside Claude without disturbing unrelated user hooks.
  writeFileSync(codexHooksFile, JSON.stringify({
    keepKey: 'hello',
    hooks: {
      UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'echo user-only' }] }],
    },
  }, null, 2) + '\n', { mode: 0o600 });
  const bareWithCodexHome = jsonHooks(['enable']);
  assert.equal(field(field(bareWithCodexHome, "harnesses"), "claude", "configured"), true);
  assert.equal(field(field(bareWithCodexHome, "harnesses"), "codex", "configured"), true);
  assert.equal(field(field(bareWithCodexHome, "harnesses"), "codex", "registered"), true);
  assert.equal(field(field(bareWithCodexHome, "harnesses"), "codex", "trustRequired"), true);
  const mergedCodex = decode(readFileSync(codexHooksFile, 'utf8'));
  assert.equal(field(mergedCodex, "keepKey"), 'hello');
  assert.equal(field(field(mergedCodex, "hooks"), "UserPromptSubmit", "length"), 2);
  assert.equal(field(field(mergedCodex, "hooks"), "UserPromptSubmit", 0, "hooks", 0, "command"), 'echo user-only');

  // Clean disable removes only Upshot entries, preserves user hooks & top-level keys, and sets codexActivity: false.
  const cleanDisabled = jsonHooks(['disable', '--harness', 'codex']);
  assert.equal(field(cleanDisabled, "configured"), false);
  assert.equal(field(cleanDisabled, "registered"), false);
  assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false);
  const afterCleanDisable = decode(readFileSync(codexHooksFile, 'utf8'));
  assert.equal(field(afterCleanDisable, "keepKey"), 'hello');
  assert.deepEqual(field(afterCleanDisable, "hooks"), {
    UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'echo user-only' }] }],
  });

  // Enable write-ordering: malformed ~/.codex/hooks.json fails BEFORE persisting codexActivity: true!
  writeFileSync(codexHooksFile, '{not-valid-json', { mode: 0o600 });
  const malformedEnable = runHooks(['enable', '--harness', 'codex']);
  assert.equal(malformedEnable.code, 2);
  assert.match(malformedEnable.stderr, /Malformed JSON/i);
  assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false);

  // Bare enable with malformed ~/.codex/hooks.json still enables other available harnesses (claude and antigravity), leaves codexActivity: false, reports registrationError, and exits 2.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: false, codexActivity: false }) + '\n', { mode: 0o600 });
  const bareEnableMalformedCodex = runHooks(['enable']);
  assert.equal(bareEnableMalformedCodex.code, 2);
  assert.deepEqual(decode(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: true,
    antigravityActivity: true,
    codexActivity: false,
  });
  const bareEnableBody = decode(bareEnableMalformedCodex.stdout);
  assert.equal(field(field(bareEnableBody, "harnesses"), "claude", "configured"), true);
  assert.equal(field(field(bareEnableBody, "harnesses"), "antigravity", "configured"), true);
  assert.equal(field(field(bareEnableBody, "harnesses"), "codex", "configured"), false);
  assert.ok(field(bareEnableBody, "registrationError"));
  assert.ok(field(field(bareEnableBody, "harnesses"), "codex", "registrationError"));
  assert.match(bareEnableMalformedCodex.stderr, /Malformed JSON/i);

  // Disable with CODEX_HOME set and malformed hooks.json clears hooks.json first and references $CODEX_HOME/hooks.json (never raw path).
  const customCodexHome = join(scratch, 'custom-codex-home');
  mkdirSync(customCodexHome, { mode: 0o700 });
  const customCodexHooks = join(customCodexHome, 'hooks.json');
  writeFileSync(customCodexHooks, '{broken-custom-codex', { mode: 0o600 });
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
  const customEnvDisable = runHooks(['disable', '--harness', 'codex'], { CODEX_HOME: customCodexHome });
  assert.equal(customEnvDisable.code, 2);
  assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false);
  const customDisableBody = decode(customEnvDisable.stdout);
  assert.match(textValue(field(customDisableBody, "note")), /\$CODEX_HOME\/hooks\.json/);
  assert.equal(textValue(field(customDisableBody, "note")).includes('~/.codex/hooks.json'), false);
  assert.equal(textValue(field(customDisableBody, "note")).includes(customCodexHome), false);

  // Non-object hooks and non-array event entries fail BEFORE persisting codexActivity: true, and status reports registrationError.
  for (const broken of ['{"hooks":[]}', '{"hooks":{"Stop":"bad"}}']) {
    writeFileSync(codexHooksFile, broken, { mode: 0o600 });
    const failRes = runHooks(['enable', '--harness', 'codex']);
    assert.equal(failRes.code, 2);
    assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false);
    const badStatus = jsonHooks(['status', '--harness', 'codex']);
    assert.equal(field(badStatus, "registered"), false);
    assert.ok(field(badStatus, "registrationError"));
  }

  // Disable write-ordering: ALWAYS clears ~/.upshot-dashboard/hooks.json FIRST before failing on malformed/unsafe ~/.codex/hooks.json, exits 2 with deregistrationError + manual-cleanup note.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
  const rawMalformed = '{corrupted-codex-hooks';
  writeFileSync(codexHooksFile, rawMalformed, { mode: 0o600 });
  const failDisableCodex = runHooks(['disable', '--harness', 'codex']);
  assert.equal(failDisableCodex.code, 2);
  assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false, 'hooks.json must be cleared first');
  assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "claudeActivity"), true, 'untouched harness flag preserved');
  assert.equal(readFileSync(codexHooksFile, 'utf8'), rawMalformed, 'malformed ~/.codex/hooks.json must be left untouched');
  const failDisableBody = decode(failDisableCodex.stdout);
  assert.equal(field(failDisableBody, "configured"), false);
  assert.ok(field(failDisableBody, "deregistrationError"));
  assert.match(textValue(field(failDisableBody, "note")), /manually/i);

  // Same strict disable write-ordering on bare `disable` with a hardlinked ~/.codex/hooks.json.
  writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
  rmSync(codexHooksFile);
  const externalCodex = join(scratch, 'external-codex-hooks.json');
  writeFileSync(externalCodex, '{"hooks":{}}\n', { mode: 0o600 });
  linkSync(externalCodex, codexHooksFile);
  const failDisableAll = runHooks(['disable']);
  assert.equal(failDisableAll.code, 2);
  assert.deepEqual(decode(readFileSync(hooksFile, 'utf8')), {
    version: 1,
    claudeActivity: false,
    antigravityActivity: false,
    codexActivity: false,
  });
  const failDisableAllBody = decode(failDisableAll.stdout);
  assert.ok(field(failDisableAllBody, "deregistrationError"));
  assert.ok(field(field(failDisableAllBody, "harnesses"), "codex", "deregistrationError"));
  assert.match(textValue(field(failDisableAllBody, "note")), /manually/i);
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
    assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false);
    writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
    const symDisable = runHooks(['disable', '--harness', 'codex']);
    assert.equal(symDisable.code, 2);
    assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false);
    rmSync(codexHooksFile);
  }

  if (enforcePosixPerms) {
    writeFileSync(codexHooksFile, '{"hooks":{}}\n', { mode: 0o600 });
    chmodSync(codexHooksFile, 0o664);
    assert.equal(runHooks(['enable', '--harness', 'codex']).code, 2);
    assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false);
    writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: false, codexActivity: true }) + '\n', { mode: 0o600 });
    const permDisable = runHooks(['disable', '--harness', 'codex']);
    assert.equal(permDisable.code, 2);
    assert.equal(field(decode(readFileSync(hooksFile, 'utf8')), "codexActivity"), false);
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
  assert.ok("harnesses" in quoteRes);
  assert.equal(present(quoteRes.harnesses.claude).configured, true);
  assert.equal(present(quoteRes.harnesses.codex).configured, false);
  assert.equal(present(quoteRes.harnesses.codex).skipped, true);
  assert.equal(present(quoteRes.harnesses.codex).reason, 'codex-home-absent');
  assert.equal(existsSync(absentCodexHome), false);
  assert.equal(readHooksConfig(store).claudeActivity, true);
  assert.equal(readHooksConfig(store).codexActivity, false);
});

test('the built dashboard resolves dependencies from a repository\'s own history', (t) => {
  const { scratch } = setup(t);
  const root = join(scratch, 'sample-repo');
  cpSync(new URL('../../../tests/fixtures/sample-repo/', import.meta.url), root, { recursive: true });
  const identity = ['-c', 'user.name=sample', '-c', 'user.email=sample@example.invalid', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=.git/no-hooks'];
  for (const args of [['init', '-q', '-b', 'main'], ['add', 'docs'], [...identity, 'commit', '-q', '-m', 'Add plans']]) {
    execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  }
  const snapshot = JSON.stringify(buildDashboardSnapshot(
    [{ id: 'sample-repo', name: 'sample-repo', path: realpathSync.native(root) }], { version: 1, projects: [] }, undefined));
  assert.match(snapshot, /"resolved":true/);
  assert.match(snapshot, /"ready":true/);
});
