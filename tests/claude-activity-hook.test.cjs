const assert = require('node:assert/strict');
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const pluginRoot = path.resolve(__dirname, '..');
const hookScript = path.join(pluginRoot, 'scripts', 'claude-activity-hook.cjs');
const cliScript = path.join(pluginRoot, 'tools', 'upshot.mjs');
const hook = require(hookScript);

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

function runGit(cwd, args) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
  });
}

function initRepo(dir, branch = 'main') {
  fs.mkdirSync(dir, { recursive: true });
  runGit(dir, ['init', '-b', branch]);
  runGit(dir, ['config', 'user.email', 'test@example.com']);
  runGit(dir, ['config', 'user.name', 'Test User']);
  fs.writeFileSync(path.join(dir, 'README.md'), '# test\n');
  runGit(dir, ['add', '.']);
  runGit(dir, ['commit', '-m', 'init']);
  return fs.realpathSync.native(dir);
}

function setupEnv(t) {
  const scratch = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'upshot-claude-hook-')));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const home = path.join(scratch, 'home');
  fs.mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.UPSHOT_CLAUDE_ACTIVITY_HOOK;
  delete env.CODEX_HOME;

  const dashboard = (...args) => {
    const res = spawnSync(process.execPath, [cliScript, 'dashboard', ...args], {
      cwd: scratch,
      env,
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(res.status, 0, res.stderr);
    return JSON.parse(res.stdout);
  };

  return { scratch, home, env, dashboard };
}

test('default-off fast exit runs in <5ms in-process with zero writes and zero Git calls', (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  const repo = initRepo(path.join(scratch, 'repo'));
  const entry = dashboard('register', repo, '--name', 'Demo');

  // Warm up V8 JIT once, then measure the in-process fast-exit gate.
  assert.equal(hook.isClaudeActivityEnabled(home, env), false);
  const start = process.hrtime.bigint();
  const enabled = hook.isClaudeActivityEnabled(home, env);
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  assert.equal(enabled, false);
  assert.ok(elapsedMs < 5, `expected <5ms fast-exit gate, measured ${elapsedMs.toFixed(3)}ms`);

  // Spawning the hook with default-off config and a PATH with no git exits 0 with empty stdout and zero writes.
  const emptyPathDir = path.join(scratch, 'no-git-bin');
  fs.mkdirSync(emptyPathDir);
  const noGitEnv = { ...env, PATH: emptyPathDir };
  const payload = JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: 'sess-default-off',
    cwd: repo,
    prompt: 'secret prompt must never be read',
  });
  const res = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env: noGitEnv,
    input: payload,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(res.status, 0);
  assert.equal(res.stdout, '');
  assert.equal(res.stderr, '');
  const obsDir = path.join(home, '.upshot-dashboard', 'observations', entry.id);
  assert.equal(fs.existsSync(obsDir), false);

  // Disabled fast-exit must not load scripts/activity-hook-core.cjs.
  const coreProbe = spawnSync(
    process.execPath,
    [
      '-e',
      'const hook = require(process.argv[1]); '
      + 'const enabled = hook.isClaudeActivityEnabled(process.argv[2], process.env); '
      + 'const loadedCore = Object.keys(require.cache).some(k => k.endsWith("activity-hook-core.cjs")); '
      + 'process.stdout.write(JSON.stringify({ enabled, loadedCore }));',
      hookScript,
      home,
    ],
    { cwd: scratch, env, encoding: 'utf8', windowsHide: true },
  );
  assert.equal(coreProbe.status, 0, coreProbe.stderr);
  assert.deepEqual(JSON.parse(coreProbe.stdout), { enabled: false, loadedCore: false });
});

test('hooks.json symlink, hardlink, malformed JSON, and unsafe permissions fail closed; env precedence applies', (t) => {
  const { scratch, home, env } = setupEnv(t);
  const store = path.join(home, '.upshot-dashboard');
  fs.mkdirSync(store, { recursive: true, mode: 0o700 });
  const hooksFile = path.join(store, 'hooks.json');

  // Malformed JSON fails closed.
  fs.writeFileSync(hooksFile, '{not valid json', { mode: 0o600 });
  assert.equal(hook.isClaudeActivityEnabled(home, env), false);

  // Wrong version fails closed.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 2, claudeActivity: true }), { mode: 0o600 });
  assert.equal(hook.isClaudeActivityEnabled(home, env), false);

  // Non-boolean harness key in multi-harness hooks.json fails closed; valid multi-harness schema enables cleanly.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, codexActivity: 'yes' }), { mode: 0o600 });
  assert.equal(hook.isClaudeActivityEnabled(home, env), false);
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true, antigravityActivity: false, codexActivity: false }), { mode: 0o600 });
  assert.equal(hook.isClaudeActivityEnabled(home, env), true);

  // Hardlinked file fails closed.
  fs.unlinkSync(hooksFile);
  const external = path.join(scratch, 'external-hooks.json');
  fs.writeFileSync(external, JSON.stringify({ version: 1, claudeActivity: true }), { mode: 0o600 });
  fs.linkSync(external, hooksFile);
  assert.equal(hook.isClaudeActivityEnabled(home, env), false);
  fs.unlinkSync(hooksFile);

  // Symlinked file fails closed (where OS supports file symlinks).
  let symlinked = false;
  try {
    fs.symlinkSync(external, hooksFile);
    symlinked = true;
  } catch {
    // Platform without file symlink privilege.
  }
  if (symlinked) {
    assert.equal(hook.isClaudeActivityEnabled(home, env), false);
    fs.unlinkSync(hooksFile);
  }

  // Unsafe POSIX permissions fail closed.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true }), { mode: 0o600 });
  assert.equal(hook.isClaudeActivityEnabled(home, env), true);
  const enforcePosixMode = process.platform !== 'win32';
  if (enforcePosixMode) {
    fs.chmodSync(hooksFile, 0o644);
    assert.equal(hook.isClaudeActivityEnabled(home, env), false);
    fs.chmodSync(hooksFile, 0o600);
  }

  // Precedence: "0" force-disables over hooks.json: true; "1" enables over hooks.json: false.
  assert.equal(hook.isClaudeActivityEnabled(home, { ...env, UPSHOT_CLAUDE_ACTIVITY_HOOK: '0' }), false);
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false }), { mode: 0o600 });
  assert.equal(hook.isClaudeActivityEnabled(home, { ...env, UPSHOT_CLAUDE_ACTIVITY_HOOK: '1' }), true);
  assert.equal(hook.isClaudeActivityEnabled(home, { ...env, UPSHOT_CLAUDE_ACTIVITY_HOOK: 'maybe' }), false);
});

test('unregistered, non-Git, ambiguous, and UNC directories exit 0 with zero writes', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable');

  const registeredRepo = initRepo(path.join(scratch, 'registered'));
  const unregisteredRepo = initRepo(path.join(scratch, 'unregistered'));
  const plainDir = path.join(scratch, 'plain');
  fs.mkdirSync(plainDir);

  // Ambiguous setup: register BOTH primary checkout and linked worktree 1, then run hook in unregistered linked worktree 2.
  const linked1 = path.join(scratch, 'wt-1');
  const linked2 = path.join(scratch, 'wt-2');
  runGit(registeredRepo, ['worktree', 'add', '-b', 'wt-branch-1', linked1]);
  runGit(registeredRepo, ['worktree', 'add', '-b', 'wt-branch-2', linked2]);
  dashboard('register', registeredRepo, '--name', 'RegMain');
  dashboard('register', linked1, '--name', 'RegLinked1');

  const now = Date.parse('2026-12-18T12:00:00Z');
  for (const cwd of [unregisteredRepo, plainDir, linked2, '\\\\server\\share\\repo', '//server/share/repo']) {
    const res = await hook.handleHookPayload(JSON.stringify({
      hook_event_name: 'UserPromptSubmit',
      session_id: 'sess-skip',
      cwd,
    }), { homeDir: home, env, now });
    assert.equal(res.handled, false, `expected skip for ${cwd}`);
  }
  assert.equal(fs.existsSync(path.join(home, '.upshot-dashboard', 'observations')), false);
});

test('oversized, malformed, and stalled stdin exit 0 cleanly within bounded timeout', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable');
  const repo = initRepo(path.join(scratch, 'repo'));
  dashboard('register', repo, '--name', 'Repo');

  // Oversized payload (>64 KiB) exits 0 with zero writes.
  const oversized = JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: 'sess-huge',
    cwd: repo,
    prompt: 'x'.repeat(70 * 1024),
  });
  const resHuge = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env,
    input: oversized,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(resHuge.status, 0);
  assert.equal(resHuge.stdout, '');
  assert.equal(resHuge.stderr, '');

  // Malformed JSON exits 0 with zero writes.
  const resBad = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env,
    input: '{bad-json',
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(resBad.status, 0);
  assert.equal(resBad.stdout, '');
  assert.equal(resBad.stderr, '');

  // Stalled stdin pipe exits 0 within bounded deadline (500ms hook read timeout).
  const start = Date.now();
  const stalledExit = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [hookScript], {
      cwd: scratch,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, stdout, stderr, elapsed: Date.now() - start }));
    // Deliberately write partial data and keep stdin open without ending it.
    child.stdin.write('{"hook_event_name":"UserPromptSubmit"');
  });
  assert.equal(stalledExit.code, 0);
  assert.equal(stalledExit.stdout, '');
  assert.equal(stalledExit.stderr, '');
  assert.ok(stalledExit.elapsed < 5000, `stalled stdin took too long: ${stalledExit.elapsed}ms`);
  assert.equal(fs.existsSync(path.join(home, '.upshot-dashboard', 'observations')), false);
});

test('multi-turn lifecycle, missed-Stop cancellation, concurrent sessions, privacy, worktreeKey, and 7-day pruning', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable');
  const mainRepo = initRepo(path.join(scratch, 'main-repo'), 'feature/auth');
  const linkedWt = path.join(scratch, 'linked-wt');
  runGit(mainRepo, ['worktree', 'add', '-b', 'wt/fix-bug', linkedWt]);
  const linkedCanonical = fs.realpathSync.native(linkedWt);
  const detachedWt = path.join(scratch, 'detached-wt');
  runGit(mainRepo, ['worktree', 'add', '--detach', detachedWt]);
  const entry = dashboard('register', mainRepo, '--name', 'Main');

  const { readObservations } = await import('../tools/dashboard/observations.mjs');
  const { openRegistry } = await import('../tools/dashboard/registry.mjs');
  const { buildDashboardSnapshot } = await import('../tools/dashboard/snapshot.mjs');
  const { sanitizeOverlayEvidence } = await import('../tools/dashboard/stage.mjs');

  const t0 = Date.parse('2026-12-18T12:00:00Z');
  const sessionA = 'raw-claude-session-id-alpha';
  const sessionB = 'raw-claude-session-id-beta';
  const hashA = sha256('claude-hook:' + sessionA).slice(0, 16);
  const hashB = sha256('claude-hook:' + sessionB).slice(0, 16);

  // Stop before any UserPromptSubmit is a no-op.
  const noopStop = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'Stop',
    session_id: sessionA,
    cwd: mainRepo,
  }), { homeDir: home, env, now: t0 });
  assert.equal(noopStop.handled, false);

  // Turn 1: UserPromptSubmit in primary checkout (no worktreeKey).
  const turn1 = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionA,
    cwd: mainRepo,
    model: 'claude-sonnet-4-6',
    prompt: 'TOP_SECRET_PROMPT_TEXT',
    transcript_path: '/Users/secret/transcript.jsonl',
    tool_input: { secret: 'nope' },
  }), { homeDir: home, env, now: t0 + 1000 });
  assert.equal(turn1.handled, true);
  assert.equal(turn1.attemptId, `claude-${hashA}-t000001`);

  // Turn 1 Stop settles to completed.
  const stop1 = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'Stop',
    session_id: sessionA,
    cwd: mainRepo,
  }), { homeDir: home, env, now: t0 + 2000 });
  assert.equal(stop1.handled, true);

  // Turn 2: UserPromptSubmit -> missed Stop -> Turn 3 UserPromptSubmit (settles Turn 2 to cancelled!).
  const turn2 = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionA,
    cwd: mainRepo,
    model: 'invalid model with spaces',
  }), { homeDir: home, env, now: t0 + 3000 });
  assert.equal(turn2.attemptId, `claude-${hashA}-t000002`);

  const turn3 = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionA,
    cwd: mainRepo,
    model: 'claude-opus-4-6',
  }), { homeDir: home, env, now: t0 + 4000 });
  assert.equal(turn3.attemptId, `claude-${hashA}-t000003`);

  // Concurrent Session B inside linked worktree (populates worktreeKey) + detached HEAD fallback title check.
  const turnB = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionB,
    cwd: linkedWt,
    model: 'claude-sonnet-4-6',
    prompt: 'ANOTHER_SECRET_PROMPT',
  }), { homeDir: home, env, now: t0 + 4500 });
  assert.equal(turnB.handled, true);
  assert.equal(turnB.attemptId, `claude-${hashB}-t000001`);

  const turnDetached = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: 'raw-detached-session',
    cwd: detachedWt,
  }), { homeDir: home, env, now: t0 + 4600 });
  assert.equal(turnDetached.handled, true);

  // Verify stored files contain zero prompt text, transcript paths, raw session IDs, or raw filesystem paths.
  const obsDir = path.join(home, '.upshot-dashboard', 'observations', entry.id);
  const storedRaw = fs.readdirSync(obsDir)
    .filter(name => name.endsWith('.json'))
    .map(name => fs.readFileSync(path.join(obsDir, name), 'utf8'))
    .join('\n');
  for (const forbidden of [
    'TOP_SECRET_PROMPT_TEXT',
    'ANOTHER_SECRET_PROMPT',
    'transcript.jsonl',
    sessionA,
    sessionB,
    mainRepo,
    linkedCanonical,
  ]) {
    assert.equal(storedRaw.includes(forbidden), false, `stored observation leaked ${forbidden}`);
  }

  // Verify readObservations + snapshot + stage parity.
  const registry = openRegistry(home);
  const obs = readObservations(registry.store, registry.list(), t0 + 5000);
  const projectObs = obs.projects[0];
  const byAttempt = new Map(projectObs.assignments.map(a => [a.attemptId, a]));

  assert.equal(byAttempt.get(`claude-${hashA}-t000001`).state, 'completed');
  assert.equal(byAttempt.get(`claude-${hashA}-t000001`).modelId, 'claude-sonnet-4-6');
  assert.equal(byAttempt.get(`claude-${hashA}-t000001`).worktreeKey, undefined);
  assert.equal(byAttempt.get(`claude-${hashA}-t000002`).state, 'cancelled');
  assert.equal(byAttempt.get(`claude-${hashA}-t000002`).endedAt, t0 + 4000);
  assert.equal(byAttempt.get(`claude-${hashA}-t000002`).modelId, undefined);
  assert.equal(byAttempt.get(`claude-${hashA}-t000003`).state, 'started');
  assert.equal(byAttempt.get(`claude-${hashA}-t000003`).sequence, 3);
  assert.equal(byAttempt.get(`claude-${hashA}-t000003`).harness, 'claude-code');
  assert.equal(byAttempt.get(`claude-${hashA}-t000003`).title, 'Claude Code · feature/auth');

  const attemptB = byAttempt.get(`claude-${hashB}-t000001`);
  assert.equal(attemptB.state, 'started');
  assert.equal(attemptB.worktreeKey, sha256(linkedCanonical));
  assert.equal(attemptB.title, 'Claude Code · wt/fix-bug');
  assert.equal(attemptB.harness, 'claude-code');

  const detachedAttempt = projectObs.assignments.find(a => a.title === 'Claude Code session');
  assert.ok(detachedAttempt, 'detached HEAD should fall back to "Claude Code session"');

  // Verify harness: "claude-code" survives stage.mjs overlay sanitization cleanly.
  const stagedOverlay = sanitizeOverlayEvidence({ observedAt: t0 + 5000, projects: obs.projects }, registry.list(), t0 + 5000);
  assert.equal(
    stagedOverlay.projects[0].assignments.find(a => a.attemptId === `claude-${hashA}-t000003`).harness,
    'claude-code',
  );

  // Snapshot projects all 3 concurrent sessions cleanly and keeps coverage incomplete.
  const snap = buildDashboardSnapshot(registry.list(), obs, undefined, t0 + 5000);
  const projSnap = snap.projects[0];
  assert.equal(projSnap.activeCount.coverage, 'incomplete');
  assert.equal(projSnap.activeCount.verified, 3);
  const taskA = projSnap.tasks.find(task => task.id === `claude-${hashA}`);
  assert.equal(taskA.kind, 'session');
  assert.equal(taskA.role, 'Session');
  assert.equal(taskA.source, 'claude-hook');
  assert.equal(taskA.harness, 'claude-code');
  assert.equal(taskA.model, 'claude-opus-4-6');
  assert.equal(taskA.sessionKey, undefined);
  assert.equal(taskA.worktreeKey, undefined);
  assert.equal(taskA.sequence, undefined);

  // Seed >7-day-old claude-hook-only, Upshot non-session, T3, antigravity-hook, and codex-hook run files before SessionEnd.
  const eightDaysAgo = t0 - 8 * 24 * 60 * 60 * 1000;
  const oldClaudeFile = path.join(obsDir, '11111111-1111-4111-8111-111111111111.json');
  const oldUpshotFile = path.join(obsDir, '22222222-2222-4222-8222-222222222222.json');
  const oldT3File = path.join(obsDir, '33333333-3333-4333-8333-333333333333.json');
  const oldAntigravityFile = path.join(obsDir, '44444444-4444-4444-8444-444444444444.json');
  const oldCodexFile = path.join(obsDir, '55555555-5555-4555-8555-555555555555.json');
  fs.writeFileSync(oldClaudeFile, JSON.stringify({
    version: 1, projectId: entry.id, runId: '11111111-1111-4111-8111-111111111111', observedAt: eightDaysAgo,
    assignments: [{ id: 'claude-old', attemptId: 'claude-old-t000001', state: 'completed', kind: 'session', source: 'claude-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldUpshotFile, JSON.stringify({
    version: 1, projectId: entry.id, runId: '22222222-2222-4222-8222-222222222222', observedAt: eightDaysAgo,
    assignments: [{ id: 'slice-1', attemptId: 'slice-att-1', state: 'completed', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldT3File, JSON.stringify({
    version: 1, projectId: entry.id, runId: '33333333-3333-4333-8333-333333333333', observedAt: eightDaysAgo,
    assignments: [{ id: 't3-old', attemptId: 't3-old-1', state: 'completed', kind: 'session', source: 't3', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldAntigravityFile, JSON.stringify({
    version: 1, projectId: entry.id, runId: '44444444-4444-4444-8444-444444444444', observedAt: eightDaysAgo,
    assignments: [{ id: 'antigravity-old', attemptId: 'antigravity-old-t000001', state: 'completed', kind: 'session', source: 'antigravity-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldCodexFile, JSON.stringify({
    version: 1, projectId: entry.id, runId: '55555555-5555-4555-8555-555555555555', observedAt: eightDaysAgo,
    assignments: [{ id: 'codex-old', attemptId: 'codex-old-t000001', state: 'completed', kind: 'session', source: 'codex-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });

  // SessionEnd settles turn 3 to completed and prunes ONLY oldClaudeFile.
  const endA = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'SessionEnd',
    session_id: sessionA,
    cwd: mainRepo,
  }), { homeDir: home, env, now: t0 + 6000 });
  assert.equal(endA.handled, true);
  assert.equal(endA.pruned, 1);
  assert.equal(fs.existsSync(oldClaudeFile), false, '>7-day claude-hook-only file must be pruned');
  assert.equal(fs.existsSync(oldUpshotFile), true, 'Upshot run file must never be pruned');
  assert.equal(fs.existsSync(oldT3File), true, 'T3 run file must never be pruned');
  assert.equal(fs.existsSync(oldAntigravityFile), true, 'antigravity-hook run file must never be pruned by claude-hook');
  assert.equal(fs.existsSync(oldCodexFile), true, 'codex-hook run file must never be pruned by claude-hook');

  // Repeating SessionEnd after turn 3 is already settled is idempotent (preserves endedAt).
  const endA2 = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'SessionEnd',
    session_id: sessionA,
    cwd: mainRepo,
  }), { homeDir: home, env, now: t0 + 9000 });
  assert.equal(endA2.handled, true);
  const afterEnd = readObservations(registry.store, registry.list(), t0 + 10_000).projects[0];
  const turn3After = afterEnd.assignments.find(a => a.attemptId === `claude-${hashA}-t000003`);
  assert.equal(turn3After.state, 'completed');
  assert.equal(turn3After.endedAt, t0 + 6000);
});

test('linked worktree registered directly still populates worktreeKey via gitDir !== gitCommonDir', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable');
  const mainRepo = initRepo(path.join(scratch, 'primary'));
  const linkedWt = path.join(scratch, 'registered-wt');
  runGit(mainRepo, ['worktree', 'add', '-b', 'wt-direct', linkedWt]);
  const linkedCanonical = fs.realpathSync.native(linkedWt);
  dashboard('register', linkedWt, '--name', 'LinkedDirect');

  const now = Date.parse('2026-12-18T12:00:00Z');
  const res = await hook.handleHookPayload(JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: 'sess-linked-direct',
    cwd: linkedWt,
  }), { homeDir: home, env, now });
  assert.equal(res.handled, true);

  const { readObservations } = await import('../tools/dashboard/observations.mjs');
  const { openRegistry } = await import('../tools/dashboard/registry.mjs');
  const registry = openRegistry(home);
  const obs = readObservations(registry.store, registry.list(), now);
  assert.equal(obs.projects[0].assignments[0].worktreeKey, sha256(linkedCanonical));
});

test('spawned hook process publishes via stdin under env override and deduplicates under active Tier 1 worktreeKey', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  const mainRepo = initRepo(path.join(scratch, 'spawn-main'), 'main');
  const linkedWt = path.join(scratch, 'spawn-wt');
  runGit(mainRepo, ['worktree', 'add', '-b', 'wt-spawn', linkedWt]);
  const entry = dashboard('register', mainRepo, '--name', 'SpawnDemo');

  // Enable purely via UPSHOT_CLAUDE_ACTIVITY_HOOK="1" (no hooks.json file).
  const enabledEnv = { ...env, UPSHOT_CLAUDE_ACTIVITY_HOOK: '1' };
  const submit = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env: enabledEnv,
    input: JSON.stringify({
      hook_event_name: 'UserPromptSubmit',
      session_id: 'spawned-sess-1',
      cwd: linkedWt,
      model: 'claude-sonnet-4-6',
      prompt: 'NEVER_PERSIST_THIS_PROMPT',
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(submit.status, 0);
  assert.equal(submit.stdout, '');
  assert.equal(submit.stderr, '');

  // Snapshot shows the active claude-hook session with harness "claude-code".
  const snapBefore = dashboard('snapshot').snapshot;
  assert.equal(snapBefore.projects[0].activeCount.verified, 1);
  assert.equal(snapBefore.projects[0].tasks[0].source, 'claude-hook');
  assert.equal(snapBefore.projects[0].tasks[0].harness, 'claude-code');
  assert.doesNotMatch(JSON.stringify(snapBefore), /NEVER_PERSIST_THIS_PROMPT|spawned-sess-1/);

  // Publish an active Tier 1 Upshot assignment in the same linked worktree via --worktree: Tier 3 is suppressed.
  const pubFile = path.join(scratch, 'upshot-pub.json');
  fs.writeFileSync(pubFile, JSON.stringify({
    version: 1,
    projectId: entry.id,
    runId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    observedAt: Date.now(),
    assignments: [{ id: 'slice-task', attemptId: 'slice-att-1', state: 'started', title: 'Slice work' }],
  }));
  dashboard('publish', pubFile, '--worktree', linkedWt);

  const snapDedup = dashboard('snapshot').snapshot;
  assert.equal(snapDedup.projects[0].activeCount.verified, 1);
  assert.deepEqual(snapDedup.projects[0].tasks.map(task => task.title), ['Slice work']);

  // Stop settles the spawned hook session cleanly via stdin.
  const stop = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env: enabledEnv,
    input: JSON.stringify({
      hook_event_name: 'Stop',
      session_id: 'spawned-sess-1',
      cwd: linkedWt,
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(stop.status, 0);
  assert.equal(stop.stdout, '');
  assert.equal(stop.stderr, '');
});
