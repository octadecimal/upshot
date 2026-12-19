const assert = require('node:assert/strict');
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const pluginRoot = path.resolve(__dirname, '..');
const hookScript = path.join(pluginRoot, 'scripts', 'antigravity-activity-hook.cjs');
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
  const scratch = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'upshot-antigravity-hook-')));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const home = path.join(scratch, 'home');
  fs.mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK;
  delete env.UPSHOT_CLAUDE_ACTIVITY_HOOK;
  delete env.UPSHOT_CODEX_ACTIVITY_HOOK;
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

test('default-off fast exit runs in <5ms in-process, emits {}\\n, executes zero Git calls, and skips core load', (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  const repo = initRepo(path.join(scratch, 'repo'));
  const entry = dashboard('register', repo, '--name', 'Demo');

  // Warm up V8 JIT once, then measure the in-process fast-exit gate.
  assert.equal(hook.isAntigravityActivityEnabled(home, env), false);
  const start = process.hrtime.bigint();
  const enabled = hook.isAntigravityActivityEnabled(home, env);
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  assert.equal(enabled, false);
  assert.ok(elapsedMs < 5, `expected <5ms fast-exit gate, measured ${elapsedMs.toFixed(3)}ms`);

  // Spawning the hook with default-off config and a PATH with no git exits 0 with "{}\n" stdout and zero writes.
  const emptyPathDir = path.join(scratch, 'no-git-bin');
  fs.mkdirSync(emptyPathDir);
  const noGitEnv = { ...env, PATH: emptyPathDir };
  const payload = JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-default-off',
    cwd: repo,
    invocationNum: 0,
    lastUserInput: 'SECRET_USER_INPUT_NEVER_READ',
  });
  const res = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env: noGitEnv,
    input: payload,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(res.status, 0);
  assert.equal(res.stdout, '{}\n');
  assert.equal(res.stderr, '');
  const obsDir = path.join(home, '.upshot-dashboard', 'observations', entry.id);
  assert.equal(fs.existsSync(obsDir), false);

  // Disabled fast-exit must not load scripts/activity-hook-core.cjs.
  const coreProbe = spawnSync(
    process.execPath,
    [
      '-e',
      'const hook = require(process.argv[1]); '
      + 'const enabled = hook.isAntigravityActivityEnabled(process.argv[2], process.env); '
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
  assert.equal(hook.isAntigravityActivityEnabled(home, env), false);

  // Wrong version fails closed.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 2, antigravityActivity: true }), { mode: 0o600 });
  assert.equal(hook.isAntigravityActivityEnabled(home, env), false);

  // Legacy Claude-only hooks.json defaults antigravityActivity to false; non-boolean key fails closed.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: true }), { mode: 0o600 });
  assert.equal(hook.isAntigravityActivityEnabled(home, env), false);
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, antigravityActivity: true, codexActivity: 'yes' }), { mode: 0o600 });
  assert.equal(hook.isAntigravityActivityEnabled(home, env), false);
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: true, codexActivity: false }), { mode: 0o600 });
  assert.equal(hook.isAntigravityActivityEnabled(home, env), true);

  // Hardlinked file fails closed.
  fs.unlinkSync(hooksFile);
  const external = path.join(scratch, 'external-hooks.json');
  fs.writeFileSync(external, JSON.stringify({ version: 1, antigravityActivity: true }), { mode: 0o600 });
  fs.linkSync(external, hooksFile);
  assert.equal(hook.isAntigravityActivityEnabled(home, env), false);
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
    assert.equal(hook.isAntigravityActivityEnabled(home, env), false);
    fs.unlinkSync(hooksFile);
  }

  // Unsafe POSIX permissions fail closed.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, antigravityActivity: true }), { mode: 0o600 });
  assert.equal(hook.isAntigravityActivityEnabled(home, env), true);
  const enforcePosixMode = process.platform !== 'win32';
  if (enforcePosixMode) {
    fs.chmodSync(hooksFile, 0o644);
    assert.equal(hook.isAntigravityActivityEnabled(home, env), false);
    fs.chmodSync(hooksFile, 0o600);
  }

  // Precedence: "0" force-disables over hooks.json: true; "1" enables over hooks.json: false.
  assert.equal(hook.isAntigravityActivityEnabled(home, { ...env, UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '0' }), false);
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, antigravityActivity: false }), { mode: 0o600 });
  assert.equal(hook.isAntigravityActivityEnabled(home, { ...env, UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '1' }), true);
  assert.equal(hook.isAntigravityActivityEnabled(home, { ...env, UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: 'maybe' }), false);
});

test('unregistered, non-Git, ambiguous, UNC paths, and workspacePaths fallback/ambiguity behave strictly', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'antigravity');

  const regA = initRepo(path.join(scratch, 'reg-a'), 'feat/a');
  const regB = initRepo(path.join(scratch, 'reg-b'), 'feat/b');
  const unregisteredRepo = initRepo(path.join(scratch, 'unregistered'));
  const plainDir = path.join(scratch, 'plain');
  fs.mkdirSync(plainDir);

  // Ambiguous registration for regA: register primary + linked1, then test linked2.
  const linked1 = path.join(scratch, 'reg-a-wt-1');
  const linked2 = path.join(scratch, 'reg-a-wt-2');
  runGit(regA, ['worktree', 'add', '-b', 'wt-1', linked1]);
  runGit(regA, ['worktree', 'add', '-b', 'wt-2', linked2]);
  const entryA = dashboard('register', regA, '--name', 'RegA');
  dashboard('register', linked1, '--name', 'RegALinked1');
  const entryB = dashboard('register', regB, '--name', 'RegB');

  const now = Date.parse('2026-12-18T12:00:00Z');

  // Direct skips: unregistered repo, plain dir, ambiguous linked worktree, UNC paths, snake_case payload.
  const skipPayloads = [
    { hookEventName: 'PreInvocation', conversationId: 'conv-skip', cwd: unregisteredRepo, invocationNum: 0 },
    { hookEventName: 'PreInvocation', conversationId: 'conv-skip', cwd: plainDir, invocationNum: 0 },
    { hookEventName: 'PreInvocation', conversationId: 'conv-skip', cwd: linked2, invocationNum: 0 },
    { hookEventName: 'PreInvocation', conversationId: 'conv-skip', cwd: '\\\\server\\share\\repo', invocationNum: 0 },
    { hookEventName: 'PreInvocation', conversationId: 'conv-skip', cwd: '//server/share/repo', invocationNum: 0 },
    { hookEventName: 'PreInvocation', conversationId: 'conv-skip', cwd: '\\\\server\\share\\repo', workspacePaths: [regB], invocationNum: 0 },
    { hook_event_name: 'PreInvocation', conversation_id: 'conv-snake', cwd: regB, invocation_num: 0 },
  ];
  for (const payload of skipPayloads) {
    const res = await hook.handleHookPayload(JSON.stringify(payload), { homeDir: home, env, now });
    assert.equal(res.handled, false, `expected skip for ${JSON.stringify(payload)}`);
  }

  // workspacePaths containing two distinct registered projects skips with zero writes.
  const multiProject = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-multi-ws',
    cwd: plainDir,
    workspacePaths: [regA, regB],
    invocationNum: 0,
  }), { homeDir: home, env, now });
  assert.equal(multiProject.handled, false);
  assert.equal(multiProject.reason, 'ambiguous-workspace');

  // workspacePaths bounded to 16 local non-UNC paths: 16 plain dirs before regB ignores the 17th path.
  const sixteenPlain = Array.from({ length: 16 }, (_, i) => {
    const dir = path.join(scratch, `plain-${i}`);
    fs.mkdirSync(dir);
    return dir;
  });
  const boundedOut = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-bounded',
    cwd: plainDir,
    workspacePaths: [...sixteenPlain, regB],
    invocationNum: 0,
  }), { homeDir: home, env, now });
  assert.equal(boundedOut.handled, false);
  assert.equal(fs.existsSync(path.join(home, '.upshot-dashboard', 'observations')), false);

  // cwd takes precedence over multi-project workspacePaths.
  const cwdWins = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-cwd-wins',
    cwd: regA,
    workspacePaths: [regA, regB],
    invocationNum: 0,
  }), { homeDir: home, env, now });
  assert.equal(cwdWins.handled, true);
  assert.equal(cwdWins.projectId, entryA.id);

  // workspacePaths fallback succeeds when cwd is non-Git/omitted and workspacePaths resolves unambiguously to one project
  // (ignoring UNC paths and unregistered folders alongside the one registered project).
  const fallbackOk = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-ws-fallback',
    cwd: plainDir,
    workspacePaths: ['\\\\server\\share\\ignored', unregisteredRepo, regB],
    invocationNum: 0,
  }), { homeDir: home, env, now: now + 1000 });
  assert.equal(fallbackOk.handled, true);
  assert.equal(fallbackOk.projectId, entryB.id);

  // Fallback also works when cwd is omitted entirely (protojson zero value).
  const omittedCwd = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-no-cwd',
    workspacePaths: [regB],
  }), { homeDir: home, env, now: now + 2000 });
  assert.equal(omittedCwd.handled, true);
  assert.equal(omittedCwd.projectId, entryB.id);
});

test('oversized, malformed, and stalled stdin exit 0 cleanly with {}\\n within bounded timeout', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'antigravity');
  const repo = initRepo(path.join(scratch, 'repo'));
  dashboard('register', repo, '--name', 'Repo');

  // Oversized payload (>64 KiB) exits 0 with "{}\n" and zero writes.
  const oversized = JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-huge',
    cwd: repo,
    lastUserInput: 'x'.repeat(70 * 1024),
  });
  const resHuge = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env,
    input: oversized,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(resHuge.status, 0);
  assert.equal(resHuge.stdout, '{}\n');
  assert.equal(resHuge.stderr, '');

  // Malformed JSON exits 0 with "{}\n" and zero writes.
  const resBad = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env,
    input: '{bad-json',
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(resBad.status, 0);
  assert.equal(resBad.stdout, '{}\n');
  assert.equal(resBad.stderr, '');

  // Stalled stdin pipe exits 0 with "{}\n" within bounded deadline (500ms hook read timeout).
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
    child.stdin.write('{"hookEventName":"PreInvocation"');
  });
  assert.equal(stalledExit.code, 0);
  assert.equal(stalledExit.stdout, '{}\n');
  assert.equal(stalledExit.stderr, '');
  assert.ok(stalledExit.elapsed < 5000, `stalled stdin took too long: ${stalledExit.elapsed}ms`);
  assert.equal(fs.existsSync(path.join(home, '.upshot-dashboard', 'observations')), false);
});

test('multi-turn PreInvocation throttle, model backfill, >1h heartbeat preservation, mid-turn enable, Stop mapping, privacy, and 7-day pruning', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'antigravity');
  const mainRepo = initRepo(path.join(scratch, 'main-repo'), 'feature/hooks');
  const linkedWt = path.join(scratch, 'linked-wt');
  runGit(mainRepo, ['worktree', 'add', '-b', 'wt/agy-task', linkedWt]);
  const linkedCanonical = fs.realpathSync.native(linkedWt);
  const detachedWt = path.join(scratch, 'detached-wt');
  runGit(mainRepo, ['worktree', 'add', '--detach', detachedWt]);
  const entry = dashboard('register', mainRepo, '--name', 'Main');

  const { readObservations } = await import('../tools/dashboard/observations.mjs');
  const { openRegistry } = await import('../tools/dashboard/registry.mjs');
  const { buildDashboardSnapshot } = await import('../tools/dashboard/snapshot.mjs');
  const { sanitizeOverlayEvidence } = await import('../tools/dashboard/stage.mjs');

  const t0 = Date.parse('2026-12-18T12:00:00Z');
  const convA = 'raw-antigravity-conv-id-alpha';
  const convMid = 'raw-antigravity-conv-id-midturn';
  const hashA = sha256('antigravity-hook:' + convA).slice(0, 16);
  const hashMid = sha256('antigravity-hook:' + convMid).slice(0, 16);
  const expectedSessionKeyA = sha256('antigravity-hook:' + convA);
  const expectedWorktreeKey = sha256(linkedCanonical);

  // Turn 1: invocationNum 0 in linked worktree with omitted modelName (for backfill test) and sensitive fields.
  const turn1 = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convA,
    cwd: linkedWt,
    invocationNum: 0,
    lastUserInput: 'TOP_SECRET_USER_INPUT',
    transcriptPath: '/Users/secret/antigravity/transcript.jsonl',
    artifactDirectoryPath: '/Users/secret/antigravity/artifacts',
    error: 'RAW_SECRET_ERROR_TEXT',
  }), { homeDir: home, env, now: t0 });
  assert.equal(turn1.handled, true);
  assert.equal(turn1.action, 'started');
  assert.equal(turn1.attemptId, `antigravity-${hashA}-t000001`);

  const runFileA = path.join(home, '.upshot-dashboard', 'observations', entry.id, turn1.runId + '.json');
  const rawAfterTurn1 = fs.readFileSync(runFileA, 'utf8');

  // Throttled follow-up (invocationNum: 1 at +60s, no modelName) performs zero disk writes.
  const throttled1 = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convA,
    cwd: linkedWt,
    invocationNum: 1,
  }), { homeDir: home, env, now: t0 + 60_000 });
  assert.equal(throttled1.handled, false);
  assert.equal(throttled1.reason, 'throttled');
  assert.equal(fs.readFileSync(runFileA, 'utf8'), rawAfterTurn1);

  // One-time modelId backfill (invocationNum: 2 at +90s, modelName now present) writes once and preserves metadata.
  const backfill = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convA,
    cwd: linkedWt,
    invocationNum: 2,
    modelName: 'gemini-4-neon',
  }), { homeDir: home, env, now: t0 + 90_000 });
  assert.equal(backfill.handled, true);
  assert.equal(backfill.action, 'backfill');
  assert.equal(backfill.attemptId, `antigravity-${hashA}-t000001`);

  const rawAfterBackfill = fs.readFileSync(runFileA, 'utf8');

  // Subsequent invocation within 5 min after backfill is throttled even if another modelName is sent.
  const throttled2 = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convA,
    cwd: linkedWt,
    invocationNum: 3,
    modelName: 'gemini-4-hydrogen',
  }), { homeDir: home, env, now: t0 + 180_000 });
  assert.equal(throttled2.handled, false);
  assert.equal(throttled2.reason, 'throttled');
  assert.equal(fs.readFileSync(runFileA, 'utf8'), rawAfterBackfill);

  // >5 min heartbeat (at +65 min) advances observedAt while resending full sanitized record,
  // keeping a >1-hour turn "current" with all metadata intact in both stored run file and snapshot!
  const tHeartbeat = t0 + 65 * 60_000;
  const heartbeat = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convA,
    cwd: linkedWt,
    invocationNum: 4,
    // Omit modelName to prove heartbeat preserves previously recorded modelId.
  }), { homeDir: home, env, now: tHeartbeat });
  assert.equal(heartbeat.handled, true);
  assert.equal(heartbeat.action, 'heartbeat');
  assert.equal(heartbeat.attemptId, `antigravity-${hashA}-t000001`);

  const storedAfterHeartbeat = JSON.parse(fs.readFileSync(runFileA, 'utf8'));
  assert.equal(storedAfterHeartbeat.assignments.length, 1);
  const hbRecord = storedAfterHeartbeat.assignments[0];
  assert.equal(hbRecord.id, `antigravity-${hashA}`);
  assert.equal(hbRecord.attemptId, `antigravity-${hashA}-t000001`);
  assert.equal(hbRecord.state, 'started');
  assert.equal(hbRecord.kind, 'session');
  assert.equal(hbRecord.source, 'antigravity-hook');
  assert.equal(hbRecord.harness, 'antigravity');
  assert.equal(hbRecord.modelId, 'gemini-4-neon');
  assert.equal(hbRecord.title, 'Antigravity · wt/agy-task');
  assert.equal(hbRecord.sessionKey, expectedSessionKeyA);
  assert.equal(hbRecord.worktreeKey, expectedWorktreeKey);
  assert.equal(hbRecord.sequence, 1);
  assert.equal(hbRecord.startedAt, t0);
  assert.equal(hbRecord.firstObservedAt, t0);
  assert.equal(hbRecord.observedAt, tHeartbeat);

  const registry = openRegistry(home);
  const snapAt66Min = buildDashboardSnapshot(
    registry.list(),
    readObservations(registry.store, registry.list(), tHeartbeat + 60_000),
    undefined,
    tHeartbeat + 60_000,
  );
  const projAt66Min = snapAt66Min.projects[0];
  assert.equal(projAt66Min.activeCount.coverage, 'incomplete');
  assert.equal(projAt66Min.activeCount.verified, 1);
  const taskA66 = projAt66Min.tasks.find(task => task.id === `antigravity-${hashA}`);
  assert.equal(taskA66.activityEvidence, 'current');
  assert.equal(taskA66.startedAt, new Date(t0).toISOString());
  assert.equal(taskA66.title, 'Antigravity · wt/agy-task');
  assert.equal(taskA66.model, 'gemini-4-neon');
  assert.equal(taskA66.harness, 'antigravity');
  assert.equal(taskA66.source, 'antigravity-hook');
  assert.equal(taskA66.kind, 'session');
  assert.equal(taskA66.role, 'Session');
  assert.equal(taskA66.sessionKey, undefined);
  assert.equal(taskA66.worktreeKey, undefined);
  assert.equal(taskA66.sequence, undefined);

  // Stop with NO_TOOL_CALL settles Turn 1 to completed.
  const stop1 = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'Stop',
    conversationId: convA,
    cwd: linkedWt,
    terminationReason: 'NO_TOOL_CALL',
  }), { homeDir: home, env, now: tHeartbeat + 120_000 });
  assert.equal(stop1.handled, true);
  assert.equal(stop1.state, 'completed');

  // Turn 2: missed Stop -> Turn 3 (protojson omitted invocationNum = 0) settles Turn 2 to cancelled!
  const turn2 = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convA,
    cwd: mainRepo,
    invocationNum: 0,
    modelName: 'invalid model with spaces',
  }), { homeDir: home, env, now: tHeartbeat + 130_000 });
  assert.equal(turn2.attemptId, `antigravity-${hashA}-t000002`);

  const turn3 = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convA,
    cwd: mainRepo,
    // invocationNum omitted (protojson default 0)
    modelName: 'gemini-4-hydrogen',
  }), { homeDir: home, env, now: tHeartbeat + 140_000 });
  assert.equal(turn3.attemptId, `antigravity-${hashA}-t000003`);

  // Stop with USER_CANCELED settles Turn 3 to cancelled.
  const stop3 = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'Stop',
    conversationId: convA,
    cwd: mainRepo,
    terminationReason: 'USER_CANCELED',
  }), { homeDir: home, env, now: tHeartbeat + 150_000 });
  assert.equal(stop3.state, 'cancelled');

  // Verify every failed terminationReason and remaining completed terminationReasons.
  const reasonCases = [
    ['ERROR', 'failed'],
    ['MAX_INVOCATIONS', 'failed'],
    ['MAX_FORCED_INVOCATIONS', 'failed'],
    ['MAX_TOKEN_BUDGET_EXCEEDED', 'failed'],
    ['TERMINAL_CUSTOM_HOOK', 'failed'],
    ['TERMINAL_STEP_TYPE', 'completed'],
    ['INJECTED_RESPONSE', 'completed'],
    ['UNKNOWN_FUTURE_REASON', 'completed'],
    [undefined, 'completed'],
  ];
  let cursor = tHeartbeat + 160_000;
  for (const [reason, expectedState] of reasonCases) {
    assert.equal(hook.mapTerminationReason(reason), expectedState);
    const startTurn = await hook.handleHookPayload(JSON.stringify({
      hookEventName: 'PreInvocation',
      conversationId: convA,
      cwd: mainRepo,
      invocationNum: 0,
    }), { homeDir: home, env, now: cursor });
    assert.equal(startTurn.handled, true);
    cursor += 1000;
    const stopPayload = {
      hookEventName: 'Stop',
      conversationId: convA,
      cwd: mainRepo,
      error: 'SENSITIVE_ERROR_STACK_TRACE',
      ...(reason !== undefined ? { terminationReason: reason } : {}),
    };
    const stopRes = await hook.handleHookPayload(JSON.stringify(stopPayload), { homeDir: home, env, now: cursor });
    assert.equal(stopRes.state, expectedState);
    cursor += 1000;
  }

  // Mid-turn enable: invocationNum > 0 with no open attempt starts a new started turn + detached HEAD title fallback.
  const midTurn = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convMid,
    cwd: detachedWt,
    invocationNum: 5,
    modelName: 'gemini-4-neon',
  }), { homeDir: home, env, now: cursor });
  assert.equal(midTurn.handled, true);
  assert.equal(midTurn.action, 'started');
  assert.equal(midTurn.attemptId, `antigravity-${hashMid}-t000001`);

  // Verify stored files contain zero sensitive fields, raw IDs, or raw filesystem paths.
  const obsDir = path.join(home, '.upshot-dashboard', 'observations', entry.id);
  const storedRaw = fs.readdirSync(obsDir)
    .filter(name => name.endsWith('.json'))
    .map(name => fs.readFileSync(path.join(obsDir, name), 'utf8'))
    .join('\n');
  for (const forbidden of [
    'TOP_SECRET_USER_INPUT',
    'transcript.jsonl',
    'artifacts',
    'RAW_SECRET_ERROR_TEXT',
    'SENSITIVE_ERROR_STACK_TRACE',
    convA,
    convMid,
    mainRepo,
    linkedCanonical,
  ]) {
    assert.equal(storedRaw.includes(forbidden), false, `stored observation leaked ${forbidden}`);
  }

  // Verify readObservations + stage.mjs overlay sanitization parity.
  const obs = readObservations(registry.store, registry.list(), cursor + 1000);
  const projectObs = obs.projects[0];
  const byAttempt = new Map(projectObs.assignments.map(a => [a.attemptId, a]));
  assert.equal(byAttempt.get(`antigravity-${hashA}-t000001`).state, 'completed');
  assert.equal(byAttempt.get(`antigravity-${hashA}-t000002`).state, 'cancelled');
  assert.equal(byAttempt.get(`antigravity-${hashA}-t000002`).modelId, undefined);
  assert.equal(byAttempt.get(`antigravity-${hashA}-t000003`).state, 'cancelled');
  assert.equal(byAttempt.get(`antigravity-${hashA}-t000004`).state, 'failed');
  assert.equal(byAttempt.get(`antigravity-${hashA}-t000008`).state, 'failed');
  assert.equal(byAttempt.get(`antigravity-${hashA}-t000009`).state, 'completed');
  assert.equal(byAttempt.get(`antigravity-${hashMid}-t000001`).title, 'Antigravity session');
  assert.equal(byAttempt.get(`antigravity-${hashMid}-t000001`).harness, 'antigravity');

  const stagedOverlay = sanitizeOverlayEvidence({ observedAt: cursor + 1000, projects: obs.projects }, registry.list(), cursor + 1000);
  assert.equal(
    stagedOverlay.projects[0].assignments.find(a => a.attemptId === `antigravity-${hashMid}-t000001`).harness,
    'antigravity',
  );

  // Seed >7-day-old antigravity-hook, Upshot non-session, T3, claude-hook, and codex-hook run files before Stop.
  const eightDaysAgo = cursor - 8 * 24 * 60 * 60 * 1000;
  const oldAntigravityFile = path.join(obsDir, '11111111-1111-4111-8111-111111111111.json');
  const oldUpshotFile = path.join(obsDir, '22222222-2222-4222-8222-222222222222.json');
  const oldT3File = path.join(obsDir, '33333333-3333-4333-8333-333333333333.json');
  const oldClaudeFile = path.join(obsDir, '44444444-4444-4444-8444-444444444444.json');
  const oldCodexFile = path.join(obsDir, '55555555-5555-4555-8555-555555555555.json');
  fs.writeFileSync(oldAntigravityFile, JSON.stringify({
    version: 1, projectId: entry.id, runId: '11111111-1111-4111-8111-111111111111', observedAt: eightDaysAgo,
    assignments: [{ id: 'antigravity-old', attemptId: 'antigravity-old-t000001', state: 'completed', kind: 'session', source: 'antigravity-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldUpshotFile, JSON.stringify({
    version: 1, projectId: entry.id, runId: '22222222-2222-4222-8222-222222222222', observedAt: eightDaysAgo,
    assignments: [{ id: 'slice-1', attemptId: 'slice-att-1', state: 'completed', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldT3File, JSON.stringify({
    version: 1, projectId: entry.id, runId: '33333333-3333-4333-8333-333333333333', observedAt: eightDaysAgo,
    assignments: [{ id: 't3-old', attemptId: 't3-old-1', state: 'completed', kind: 'session', source: 't3', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldClaudeFile, JSON.stringify({
    version: 1, projectId: entry.id, runId: '44444444-4444-4444-8444-444444444444', observedAt: eightDaysAgo,
    assignments: [{ id: 'claude-old', attemptId: 'claude-old-t000001', state: 'completed', kind: 'session', source: 'claude-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldCodexFile, JSON.stringify({
    version: 1, projectId: entry.id, runId: '55555555-5555-4555-8555-555555555555', observedAt: eightDaysAgo,
    assignments: [{ id: 'codex-old', attemptId: 'codex-old-t000001', state: 'completed', kind: 'session', source: 'codex-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });

  const stopMid = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'Stop',
    conversationId: convMid,
    cwd: detachedWt,
    terminationReason: 'NO_TOOL_CALL',
  }), { homeDir: home, env, now: cursor + 2000 });
  assert.equal(stopMid.handled, true);
  assert.equal(stopMid.pruned, 1);
  assert.equal(fs.existsSync(oldAntigravityFile), false, '>7-day antigravity-hook-only file must be pruned');
  assert.equal(fs.existsSync(oldUpshotFile), true, 'Upshot run file must never be pruned');
  assert.equal(fs.existsSync(oldT3File), true, 'T3 run file must never be pruned');
  assert.equal(fs.existsSync(oldClaudeFile), true, 'claude-hook run file must never be pruned by antigravity-hook');
  assert.equal(fs.existsSync(oldCodexFile), true, 'codex-hook run file must never be pruned by antigravity-hook');

  // Repeating Stop is idempotent and preserves endedAt.
  const stopMid2 = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'Stop',
    conversationId: convMid,
    cwd: detachedWt,
    terminationReason: 'ERROR',
  }), { homeDir: home, env, now: cursor + 5000 });
  assert.equal(stopMid2.handled, true);
  assert.equal(stopMid2.settled, 0);
  const afterRepeat = readObservations(registry.store, registry.list(), cursor + 6000).projects[0];
  const midAfter = afterRepeat.assignments.find(a => a.attemptId === `antigravity-${hashMid}-t000001`);
  assert.equal(midAfter.state, 'completed');
  assert.equal(midAfter.endedAt, cursor + 2000);
});

test('spawned hook process publishes via stdin under env override, emits {}\\n, and deduplicates under active Tier 1 worktreeKey', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  const mainRepo = initRepo(path.join(scratch, 'spawn-main'), 'main');
  const linkedWt = path.join(scratch, 'spawn-wt');
  runGit(mainRepo, ['worktree', 'add', '-b', 'wt-spawn', linkedWt]);
  const entry = dashboard('register', mainRepo, '--name', 'SpawnDemo');

  // Enable purely via UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="1" (no hooks.json file).
  const enabledEnv = { ...env, UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: '1' };
  const submit = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env: enabledEnv,
    input: JSON.stringify({
      hookEventName: 'PreInvocation',
      conversationId: 'spawned-agy-conv-1',
      cwd: linkedWt,
      invocationNum: 0,
      modelName: 'gemini-4-neon',
      lastUserInput: 'NEVER_PERSIST_THIS_INPUT',
      transcriptPath: '/tmp/secret-transcript.jsonl',
      artifactDirectoryPath: '/tmp/secret-artifacts',
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(submit.status, 0);
  assert.equal(submit.stdout, '{}\n');
  assert.equal(submit.stderr, '');

  // Snapshot shows the active antigravity-hook session with harness "antigravity".
  const snapBefore = dashboard('snapshot').snapshot;
  assert.equal(snapBefore.projects[0].activeCount.verified, 1);
  assert.equal(snapBefore.projects[0].tasks[0].source, 'antigravity-hook');
  assert.equal(snapBefore.projects[0].tasks[0].harness, 'antigravity');
  assert.equal(snapBefore.projects[0].tasks[0].model, 'gemini-4-neon');
  assert.doesNotMatch(JSON.stringify(snapBefore), /NEVER_PERSIST_THIS_INPUT|spawned-agy-conv-1|secret-transcript|secret-artifacts/);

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

  // Stop settles the spawned hook session cleanly via stdin and still emits "{}\n".
  const stop = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env: enabledEnv,
    input: JSON.stringify({
      hookEventName: 'Stop',
      conversationId: 'spawned-agy-conv-1',
      cwd: linkedWt,
      terminationReason: 'NO_TOOL_CALL',
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(stop.status, 0);
  assert.equal(stop.stdout, '{}\n');
  assert.equal(stop.stderr, '');
});

test('fresh run lock bounds wait well under hooks.json 10s timeout and still emits {}\\n', (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'antigravity');
  const repo = initRepo(path.join(scratch, 'locked-repo'));
  const entry = dashboard('register', repo, '--name', 'Locked');

  const core = require(path.join(pluginRoot, 'scripts', 'activity-hook-core.cjs'));
  const convId = 'conv-fresh-lock';
  const runId = core.formatUuid(core.sha256('upshot-antigravity-hook-v1:' + entry.id + ':' + convId));
  const obsDir = path.join(home, '.upshot-dashboard', 'observations', entry.id);
  fs.mkdirSync(obsDir, { recursive: true, mode: 0o700 });
  const lockPath = path.join(obsDir, runId + '.lock');
  fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, token: 'active-holder' }), { mode: 0o600 });

  const start = Date.now();
  const res = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env,
    input: JSON.stringify({
      hookEventName: 'PreInvocation',
      conversationId: convId,
      cwd: repo,
      invocationNum: 0,
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  const elapsed = Date.now() - start;

  assert.equal(res.status, 0);
  assert.equal(res.stdout, '{}\n');
  assert.equal(res.stderr, '');
  assert.ok(elapsed < 5500, `expected bounded lock wait well under 10s timeout, measured ${elapsed}ms`);
  assert.equal(fs.existsSync(lockPath), true, 'fresh lock owned by another holder must stay intact');
  assert.equal(fs.existsSync(path.join(obsDir, runId + '.json')), false);
});

test('workspacePaths resolution caches registered gitCommonDirs once and enforces a bounded wall-clock deadline', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'antigravity');

  const initEmptyRepo = (dir) => {
    fs.mkdirSync(dir, { recursive: true });
    runGit(dir, ['init', '-b', 'main']);
    return fs.realpathSync.native(dir);
  };

  // Register 16 repositories (15 lightweight + 1 with a commit & linked worktree).
  for (let i = 0; i < 15; i += 1) {
    const dir = initEmptyRepo(path.join(scratch, `reg-${i}`));
    dashboard('register', dir, '--name', `Reg${i}`);
  }
  const regLast = initRepo(path.join(scratch, 'reg-15'));
  const entryLast = dashboard('register', regLast, '--name', 'Reg15');
  const linkedLast = path.join(scratch, 'reg-15-linked');
  runGit(regLast, ['worktree', 'add', '-b', 'wt-cached', linkedLast]);

  // Create 16 unregistered Git repos and one plain non-Git directory.
  const unregistered = Array.from({ length: 16 }, (_, i) => initEmptyRepo(path.join(scratch, `unreg-${i}`)));
  const plainDir = path.join(scratch, 'plain-cwd');
  fs.mkdirSync(plainDir);

  // 16 unregistered Git workspacePaths across 16 registered projects completes cleanly well under 10s with "{}\n".
  const start = Date.now();
  const res = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env,
    input: JSON.stringify({
      hookEventName: 'PreInvocation',
      conversationId: 'conv-many-ws',
      cwd: plainDir,
      workspacePaths: unregistered,
      invocationNum: 0,
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  const elapsed = Date.now() - start;

  assert.equal(res.status, 0);
  assert.equal(res.stdout, '{}\n');
  assert.equal(res.stderr, '');
  assert.ok(elapsed < 7000, `expected cached workspacePaths resolution well under 10s, measured ${elapsed}ms`);
  assert.equal(fs.existsSync(path.join(home, '.upshot-dashboard', 'observations')), false);

  // Cached gitCommonDir index still resolves a linked worktree at the 16th workspacePath cleanly.
  const now = Date.parse('2026-12-18T12:00:00Z');
  const resolved = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-ws-16-linked',
    cwd: plainDir,
    workspacePaths: [...unregistered.slice(0, 15), linkedLast],
    invocationNum: 0,
  }), { homeDir: home, env, now, resolutionDeadlineMs: 15000 });
  assert.equal(resolved.handled, true);
  assert.equal(resolved.projectId, entryLast.id);

  // Exceeding the resolution wall-clock deadline fails closed with zero writes.
  const timedOut = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: 'conv-ws-timeout',
    cwd: plainDir,
    workspacePaths: [...unregistered.slice(0, 15), linkedLast],
    invocationNum: 0,
  }), { homeDir: home, env, now: now + 1000, resolutionDeadlineMs: 1 });
  assert.equal(timedOut.handled, false);
  assert.equal(timedOut.reason, 'resolution-timeout');
});

test('present-but-invalid invocationNum is rejected without cancelling an open turn', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'antigravity');
  const repo = initRepo(path.join(scratch, 'inv-repo'), 'feat/strict');
  const entry = dashboard('register', repo, '--name', 'StrictInv');

  const t0 = Date.parse('2026-12-18T12:00:00Z');
  const convId = 'conv-invalid-invocation-num';
  const hash = sha256('antigravity-hook:' + convId).slice(0, 16);

  const started = await hook.handleHookPayload(JSON.stringify({
    hookEventName: 'PreInvocation',
    conversationId: convId,
    cwd: repo,
    invocationNum: 0,
    modelName: 'gemini-4-neon',
  }), { homeDir: home, env, now: t0 });
  assert.equal(started.handled, true);
  assert.equal(started.attemptId, `antigravity-${hash}-t000001`);

  const runFile = path.join(home, '.upshot-dashboard', 'observations', entry.id, started.runId + '.json');
  const rawAfterStart = fs.readFileSync(runFile, 'utf8');

  for (const badValue of ['1', 1.5, -1, true, {}, []]) {
    const rawPayload = JSON.stringify({
      hookEventName: 'PreInvocation',
      conversationId: convId,
      cwd: repo,
      invocationNum: badValue,
    });
    assert.equal(hook.parseHookPayload(rawPayload), null, `expected null for invocationNum=${JSON.stringify(badValue)}`);
    const res = await hook.handleHookPayload(rawPayload, { homeDir: home, env, now: t0 + 5000 });
    assert.equal(res.handled, false);
    assert.equal(res.reason, 'invalid-payload');
  }

  // Spawned hook process with malformed invocationNum emits "{}\n", exits 0, and leaves the open turn untouched.
  const spawned = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env,
    input: JSON.stringify({
      hookEventName: 'PreInvocation',
      conversationId: convId,
      cwd: repo,
      invocationNum: '1',
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(spawned.status, 0);
  assert.equal(spawned.stdout, '{}\n');
  assert.equal(spawned.stderr, '');

  assert.equal(fs.readFileSync(runFile, 'utf8'), rawAfterStart);
  const stored = JSON.parse(rawAfterStart);
  assert.equal(stored.assignments.length, 1);
  assert.equal(stored.assignments[0].attemptId, `antigravity-${hash}-t000001`);
  assert.equal(stored.assignments[0].state, 'started');
});
