import { decode, field, invoke, list, present, textValue } from './assertions.mts';
import { strict as assert } from 'node:assert';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const loadModule = createRequire(import.meta.url);
const testFolder = fileURLToPath(new URL('../../../tests/', import.meta.url));

const pluginRoot = path.resolve(testFolder, '..');
const hookScript = path.join(pluginRoot, 'scripts', 'codex-activity-hook.cjs');
const cliScript = path.join(pluginRoot, 'tools', 'upshot.mjs');
const hook: unknown = loadModule(hookScript);

function sha256(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

function runGit(cwd: string, args: string[]) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
  });
}

function initRepo(dir: string, branch = 'main') {
  fs.mkdirSync(dir, { recursive: true });
  runGit(dir, ['init', '-b', branch]);
  runGit(dir, ['config', 'user.email', 'test@example.com']);
  runGit(dir, ['config', 'user.name', 'Test User']);
  fs.writeFileSync(path.join(dir, 'README.md'), '# test\n');
  runGit(dir, ['add', '.']);
  runGit(dir, ['commit', '-m', 'init']);
  return fs.realpathSync.native(dir);
}

function setupEnv(t: TestContext) {
  const scratch = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'upshot-codex-hook-')));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const home = path.join(scratch, 'home');
  fs.mkdirSync(home, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home };
  delete env['UPSHOT_CODEX_ACTIVITY_HOOK'];
  delete env['CODEX_HOME'];

  const dashboard = (...args: string[]) => {
    const res = spawnSync(process.execPath, [cliScript, 'dashboard', ...args], {
      cwd: scratch,
      env,
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(res.status, 0, res.stderr);
    return decode(res.stdout);
  };

  return { scratch, home, env, dashboard };
}

test('default-off fast exit runs in <5ms in-process with zero writes, zero Git calls, and no core load', (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  const repo = initRepo(path.join(scratch, 'repo'));
  const entry = dashboard('register', repo, '--name', 'Demo');

  // Warm up V8 JIT once, then measure the in-process fast-exit gate.
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), false);
  const start = process.hrtime.bigint();
  const enabled = invoke(hook, 'isCodexActivityEnabled', home, env);
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  assert.equal(enabled, false);
  assert.ok(elapsedMs < 5, `expected <5ms fast-exit gate, measured ${elapsedMs.toFixed(3)}ms`);

  // Spawning the hook with default-off config and a PATH with no git exits 0 with empty stdout and zero writes.
  const emptyPathDir = path.join(scratch, 'no-git-bin');
  fs.mkdirSync(emptyPathDir);
  const noGitEnv = { ...env, PATH: emptyPathDir };
  const payload = JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: 'codex-default-off',
    cwd: repo,
    prompt: 'secret codex prompt must never be read',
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
  const obsDir = path.join(home, '.upshot-dashboard', 'observations', textValue(field(entry, 'id')));
  assert.equal(fs.existsSync(obsDir), false);

  // Disabled fast-exit must not load scripts/activity-hook-core.cjs.
  const coreProbe = spawnSync(
    process.execPath,
    [
      '-e',
      'const hook = require(process.argv[1]); '
      + 'const enabled = hook.isCodexActivityEnabled(process.argv[2], process.env); '
      + 'const loadedCore = Object.keys(require.cache).some(k => k.endsWith("activity-hook-core.cjs")); '
      + 'process.stdout.write(JSON.stringify({ enabled, loadedCore }));',
      hookScript,
      home,
    ],
    { cwd: scratch, env, encoding: 'utf8', windowsHide: true },
  );
  assert.equal(coreProbe.status, 0, coreProbe.stderr);
  assert.deepEqual(decode(coreProbe.stdout), { enabled: false, loadedCore: false });
});

test('hooks.json symlink, hardlink, malformed JSON, and unsafe permissions fail closed; env precedence applies', (t) => {
  const { scratch, home, env } = setupEnv(t);
  const store = path.join(home, '.upshot-dashboard');
  fs.mkdirSync(store, { recursive: true, mode: 0o700 });
  const hooksFile = path.join(store, 'hooks.json');

  // Malformed JSON fails closed.
  fs.writeFileSync(hooksFile, '{not valid json', { mode: 0o600 });
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), false);

  // Wrong version fails closed.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 2, codexActivity: true }), { mode: 0o600 });
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), false);

  // Non-boolean harness key in multi-harness hooks.json fails closed; valid multi-harness schema enables cleanly.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, codexActivity: true, claudeActivity: 'yes' }), { mode: 0o600 });
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), false);
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, claudeActivity: false, antigravityActivity: false, codexActivity: true }), { mode: 0o600 });
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), true);

  // Hardlinked file fails closed.
  fs.unlinkSync(hooksFile);
  const external = path.join(scratch, 'external-hooks.json');
  fs.writeFileSync(external, JSON.stringify({ version: 1, codexActivity: true }), { mode: 0o600 });
  fs.linkSync(external, hooksFile);
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), false);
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
    assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), false);
    fs.unlinkSync(hooksFile);
  }

  // Unsafe POSIX permissions fail closed.
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, codexActivity: true }), { mode: 0o600 });
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), true);
  const enforcePosixMode = process.platform !== 'win32';
  if (enforcePosixMode) {
    fs.chmodSync(hooksFile, 0o644);
    assert.equal(invoke(hook, 'isCodexActivityEnabled', home, env), false);
    fs.chmodSync(hooksFile, 0o600);
  }

  // Precedence: "0" force-disables over hooks.json: true; "1" enables over hooks.json: false.
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, { ...env, UPSHOT_CODEX_ACTIVITY_HOOK: '0' }), false);
  fs.writeFileSync(hooksFile, JSON.stringify({ version: 1, codexActivity: false }), { mode: 0o600 });
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, { ...env, UPSHOT_CODEX_ACTIVITY_HOOK: '1' }), true);
  assert.equal(invoke(hook, 'isCodexActivityEnabled', home, { ...env, UPSHOT_CODEX_ACTIVITY_HOOK: 'maybe' }), false);
});

test('unregistered, non-Git, ambiguous, and UNC directories exit 0 with zero writes', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'codex');

  const registeredRepo = initRepo(path.join(scratch, 'registered'));
  const unregisteredRepo = initRepo(path.join(scratch, 'unregistered'));
  const plainDir = path.join(scratch, 'plain');
  fs.mkdirSync(plainDir);

  const linked1 = path.join(scratch, 'wt-1');
  const linked2 = path.join(scratch, 'wt-2');
  runGit(registeredRepo, ['worktree', 'add', '-b', 'wt-branch-1', linked1]);
  runGit(registeredRepo, ['worktree', 'add', '-b', 'wt-branch-2', linked2]);
  dashboard('register', registeredRepo, '--name', 'RegMain');
  dashboard('register', linked1, '--name', 'RegLinked1');

  const now = Date.parse('2026-12-18T12:00:00Z');
  for (const cwd of [unregisteredRepo, plainDir, linked2, '\\\\server\\share\\repo', '//server/share/repo']) {
    const res = await invoke(hook, 'handleHookPayload', JSON.stringify({
      hook_event_name: 'UserPromptSubmit',
      session_id: 'codex-skip',
      cwd,
    }), { homeDir: home, env, now });
    assert.equal(field(res, "handled"), false, `expected skip for ${cwd}`);
  }
  assert.equal(fs.existsSync(path.join(home, '.upshot-dashboard', 'observations')), false);
});

test('oversized, malformed, and stalled stdin exit 0 cleanly within bounded timeout', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'codex');
  const repo = initRepo(path.join(scratch, 'repo'));
  dashboard('register', repo, '--name', 'Repo');

  const oversized = JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: 'codex-huge',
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

  const start = Date.now();
  const stalledExit = await new Promise<{ code: number | null; elapsed: number; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [hookScript], {
      cwd: scratch,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => { stdout += d; });
    child.stderr.setEncoding('utf8').on('data', (d: string) => { stderr += d; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, stdout, stderr, elapsed: Date.now() - start }));
    child.stdin.write('{"hook_event_name":"UserPromptSubmit"');
  });
  assert.equal(stalledExit.code, 0);
  assert.equal(stalledExit.stdout, '');
  assert.equal(stalledExit.stderr, '');
  assert.ok(stalledExit.elapsed < 5000, `stalled stdin took too long: ${String(stalledExit.elapsed)}ms`);
  assert.equal(fs.existsSync(path.join(home, '.upshot-dashboard', 'observations')), false);
});

test('multi-turn lifecycle, Interrupt, missed-Stop cancellation, privacy, worktreeKey, and 7-day codex-only pruning', async (t) => {
  const { scratch, home, env, dashboard } = setupEnv(t);
  dashboard('hooks', 'enable', '--harness', 'codex');
  const mainRepo = initRepo(path.join(scratch, 'main-repo'), 'feature/codex-sync');
  const linkedWt = path.join(scratch, 'linked-wt');
  runGit(mainRepo, ['worktree', 'add', '-b', 'wt/codex-fix', linkedWt]);
  const linkedCanonical = fs.realpathSync.native(linkedWt);
  const detachedWt = path.join(scratch, 'detached-wt');
  runGit(mainRepo, ['worktree', 'add', '--detach', detachedWt]);
  const entry = dashboard('register', mainRepo, '--name', 'Main');

  const { readObservations } = await import('../../../dist/cli.mjs');
  const { openRegistry } = await import('../../../dist/cli.mjs');
  const { buildDashboardSnapshot } = await import('../../../dist/cli.mjs');

  const t0 = Date.parse('2026-12-18T12:00:00Z');
  const sessionA = 'raw-codex-session-id-alpha';
  const sessionB = 'raw-codex-session-id-beta';
  const hashA = sha256('codex-hook:' + sessionA).slice(0, 16);
  const hashB = sha256('codex-hook:' + sessionB).slice(0, 16);

  // Stop and Interrupt before any UserPromptSubmit are no-ops.
  for (const eventName of ['Stop', 'Interrupt']) {
    const noop = await invoke(hook, 'handleHookPayload', JSON.stringify({
      hook_event_name: eventName,
      session_id: sessionA,
      cwd: mainRepo,
    }), { homeDir: home, env, now: t0 });
    assert.equal(field(noop, "handled"), false);
  }

  // Turn 1: UserPromptSubmit in primary checkout (no worktreeKey).
  const turn1 = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionA,
    cwd: mainRepo,
    model: 'gpt-5.4-codex',
    prompt: 'TOP_SECRET_CODEX_PROMPT',
    transcript_path: '/Users/secret/codex-transcript.jsonl',
    last_assistant_message: 'TOP_SECRET_ASSISTANT_REPLY',
    turn_id: 'raw-secret-turn-id-1',
  }), { homeDir: home, env, now: t0 + 1000 });
  assert.equal(field(turn1, "handled"), true);
  assert.equal(field(turn1, "attemptId"), `codex-${hashA}-t000001`);

  // Seed an >7-day codex-hook file and verify Stop settles Turn 1 and prunes it opportunistically.
  const obsDir = path.join(home, '.upshot-dashboard', 'observations', textValue(field(entry, 'id')));
  const eightDaysAgo = t0 - 8 * 24 * 60 * 60 * 1000;
  const oldCodexForStop = path.join(obsDir, '00000000-0000-4000-8000-000000000001.json');
  fs.writeFileSync(oldCodexForStop, JSON.stringify({
    version: 1, projectId: textValue(field(entry, 'id')), runId: '00000000-0000-4000-8000-000000000001', observedAt: eightDaysAgo,
    assignments: [{ id: 'codex-old-stop', attemptId: 'codex-old-stop-t000001', state: 'completed', kind: 'session', source: 'codex-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });

  const stop1 = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'Stop',
    session_id: sessionA,
    cwd: mainRepo,
    last_assistant_message: 'ANOTHER_SECRET_ASSISTANT_REPLY',
  }), { homeDir: home, env, now: t0 + 2000 });
  assert.equal(field(stop1, "handled"), true);
  assert.equal(field(stop1, "pruned"), 1);
  assert.equal(fs.existsSync(oldCodexForStop), false, 'Stop must opportunistically prune >7-day codex-hook-only files');

  // Turn 2: UserPromptSubmit -> Interrupt settles Turn 2 to cancelled!
  const turn2 = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionA,
    cwd: mainRepo,
    model: 'invalid model with spaces',
  }), { homeDir: home, env, now: t0 + 3000 });
  assert.equal(field(turn2, "attemptId"), `codex-${hashA}-t000002`);

  const intr2 = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'Interrupt',
    session_id: sessionA,
    cwd: mainRepo,
  }), { homeDir: home, env, now: t0 + 3500 });
  assert.equal(field(intr2, "handled"), true);
  assert.equal(field(intr2, "event"), 'Interrupt');

  // Turn 3 -> missed Stop -> Turn 4 UserPromptSubmit settles Turn 3 to cancelled!
  const turn3 = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionA,
    cwd: mainRepo,
    model: 'gpt-5.4-codex',
  }), { homeDir: home, env, now: t0 + 4000 });
  assert.equal(field(turn3, "attemptId"), `codex-${hashA}-t000003`);

  const turn4 = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionA,
    cwd: mainRepo,
    model: 'gpt-5.4',
  }), { homeDir: home, env, now: t0 + 4500 });
  assert.equal(field(turn4, "attemptId"), `codex-${hashA}-t000004`);

  // Concurrent Session B inside linked worktree (populates worktreeKey) + detached HEAD fallback title.
  const turnB = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: sessionB,
    cwd: linkedWt,
    model: 'gpt-5.4-codex',
    prompt: 'ANOTHER_SECRET_CODEX_PROMPT',
  }), { homeDir: home, env, now: t0 + 4600 });
  assert.equal(field(turnB, "handled"), true);
  assert.equal(field(turnB, "attemptId"), `codex-${hashB}-t000001`);

  const turnDetached = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'UserPromptSubmit',
    session_id: 'raw-detached-codex-session',
    cwd: detachedWt,
  }), { homeDir: home, env, now: t0 + 4700 });
  assert.equal(field(turnDetached, "handled"), true);

  // Verify stored files contain zero prompt, transcript_path, last_assistant_message, turn_id, raw session IDs, or paths.
  const storedRaw = fs.readdirSync(obsDir)
    .filter(name => name.endsWith('.json'))
    .map(name => fs.readFileSync(path.join(obsDir, name), 'utf8'))
    .join('\n');
  for (const forbidden of [
    'TOP_SECRET_CODEX_PROMPT',
    'ANOTHER_SECRET_CODEX_PROMPT',
    'TOP_SECRET_ASSISTANT_REPLY',
    'ANOTHER_SECRET_ASSISTANT_REPLY',
    'codex-transcript.jsonl',
    'raw-secret-turn-id-1',
    sessionA,
    sessionB,
    mainRepo,
    linkedCanonical,
  ]) {
    assert.equal(storedRaw.includes(forbidden), false, `stored observation leaked ${forbidden}`);
  }

  // Verify readObservations + snapshot parity.
  const registry = openRegistry(home);
  const obs = readObservations(registry.store, registry.list(), t0 + 5000);
  const projectObs = present(obs.projects[0]);
  const byAttempt = new Map(projectObs.assignments.map(a => [a.attemptId, a]));

  assert.equal(present(byAttempt.get(`codex-${hashA}-t000001`)).state, 'completed');
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000001`)).modelId, 'gpt-5.4-codex');
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000001`)).worktreeKey, undefined);
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000002`)).state, 'cancelled');
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000002`)).endedAt, t0 + 3500);
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000002`)).modelId, undefined);
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000003`)).state, 'cancelled');
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000003`)).endedAt, t0 + 4500);
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000004`)).state, 'started');
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000004`)).sequence, 4);
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000004`)).harness, 'codex');
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000004`)).source, 'codex-hook');
  assert.equal(present(byAttempt.get(`codex-${hashA}-t000004`)).title, 'Codex · feature/codex-sync');

  const attemptB = byAttempt.get(`codex-${hashB}-t000001`);
  assert.ok(attemptB);
  assert.equal(attemptB.state, 'started');
  assert.equal(attemptB.worktreeKey, sha256(linkedCanonical));
  assert.equal(attemptB.title, 'Codex · wt/codex-fix');
  assert.equal(attemptB.harness, 'codex');

  const detachedAttempt = projectObs.assignments.find(a => a.title === 'Codex session');
  assert.ok(detachedAttempt, 'detached HEAD should fall back to "Codex session"');


  const snap = buildDashboardSnapshot(registry.list(), obs, undefined, t0 + 5000);
  const projSnap = snap.projects[0];
  assert.ok(projSnap);
  assert.equal(projSnap.activeCount.coverage, 'incomplete');
  assert.equal(projSnap.activeCount.verified, 3);
  const taskA = projSnap.tasks.find(task => task.id === `codex-${hashA}`);
  assert.ok(taskA);
  assert.equal(taskA.kind, 'session');
  assert.equal(taskA.role, 'Session');
  assert.equal(taskA.source, 'codex-hook');
  assert.equal(taskA.harness, 'codex');
  assert.equal(taskA.model, 'gpt-5.4');
  assert.equal(field(taskA, 'sessionKey'), undefined);
  assert.equal(field(taskA, 'worktreeKey'), undefined);
  assert.equal(field(taskA, 'sequence'), undefined);

  // Seed >7-day-old codex-hook-only, Upshot, T3, claude-hook, and antigravity-hook run files before SessionEnd.
  const oldCodexFile = path.join(obsDir, '11111111-1111-4111-8111-111111111111.json');
  const oldUpshotFile = path.join(obsDir, '22222222-2222-4222-8222-222222222222.json');
  const oldT3File = path.join(obsDir, '33333333-3333-4333-8333-333333333333.json');
  const oldClaudeFile = path.join(obsDir, '44444444-4444-4444-8444-444444444444.json');
  const oldAntigravityFile = path.join(obsDir, '55555555-5555-4555-8555-555555555555.json');
  fs.writeFileSync(oldCodexFile, JSON.stringify({
    version: 1, projectId: textValue(field(entry, 'id')), runId: '11111111-1111-4111-8111-111111111111', observedAt: eightDaysAgo,
    assignments: [{ id: 'codex-old', attemptId: 'codex-old-t000001', state: 'completed', kind: 'session', source: 'codex-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldUpshotFile, JSON.stringify({
    version: 1, projectId: textValue(field(entry, 'id')), runId: '22222222-2222-4222-8222-222222222222', observedAt: eightDaysAgo,
    assignments: [{ id: 'slice-1', attemptId: 'slice-att-1', state: 'completed', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldT3File, JSON.stringify({
    version: 1, projectId: textValue(field(entry, 'id')), runId: '33333333-3333-4333-8333-333333333333', observedAt: eightDaysAgo,
    assignments: [{ id: 't3-old', attemptId: 't3-old-1', state: 'completed', kind: 'session', source: 't3', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldClaudeFile, JSON.stringify({
    version: 1, projectId: textValue(field(entry, 'id')), runId: '44444444-4444-4444-8444-444444444444', observedAt: eightDaysAgo,
    assignments: [{ id: 'claude-old', attemptId: 'claude-old-t000001', state: 'completed', kind: 'session', source: 'claude-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });
  fs.writeFileSync(oldAntigravityFile, JSON.stringify({
    version: 1, projectId: textValue(field(entry, 'id')), runId: '55555555-5555-4555-8555-555555555555', observedAt: eightDaysAgo,
    assignments: [{ id: 'antigravity-old', attemptId: 'antigravity-old-t000001', state: 'completed', kind: 'session', source: 'antigravity-hook', observedAt: eightDaysAgo, firstObservedAt: eightDaysAgo }],
  }), { mode: 0o600 });

  // SessionEnd settles turn 4 to completed and prunes ONLY oldCodexFile.
  const endA = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'SessionEnd',
    session_id: sessionA,
    cwd: mainRepo,
  }), { homeDir: home, env, now: t0 + 6000 });
  assert.equal(field(endA, "handled"), true);
  assert.equal(field(endA, "pruned"), 1);
  assert.equal(fs.existsSync(oldCodexFile), false, '>7-day codex-hook-only file must be pruned');
  assert.equal(fs.existsSync(oldUpshotFile), true, 'Upshot run file must never be pruned');
  assert.equal(fs.existsSync(oldT3File), true, 'T3 run file must never be pruned');
  assert.equal(fs.existsSync(oldClaudeFile), true, 'claude-hook run file must never be pruned by codex-hook');
  assert.equal(fs.existsSync(oldAntigravityFile), true, 'antigravity-hook run file must never be pruned by codex-hook');

  // Repeating SessionEnd after turn 4 is already settled preserves endedAt.
  const endA2 = await invoke(hook, 'handleHookPayload', JSON.stringify({
    hook_event_name: 'SessionEnd',
    session_id: sessionA,
    cwd: mainRepo,
  }), { homeDir: home, env, now: t0 + 9000 });
  assert.equal(field(endA2, "handled"), true);
  const afterEnd = readObservations(registry.store, registry.list(), t0 + 10_000).projects[0];
  assert.ok(afterEnd);
  const turn4After = afterEnd.assignments.find(a => a.attemptId === `codex-${hashA}-t000004`);
  assert.ok(turn4After);
  assert.equal(turn4After.state, 'completed');
  assert.equal(turn4After.endedAt, t0 + 6000);
});

test('spawned Codex hook publishes via stdin under env override and deduplicates under active Tier 1 worktreeKey', (t) => {
  const { scratch, env, dashboard } = setupEnv(t);
  const mainRepo = initRepo(path.join(scratch, 'spawn-main'), 'main');
  const linkedWt = path.join(scratch, 'spawn-wt');
  runGit(mainRepo, ['worktree', 'add', '-b', 'wt-spawn-codex', linkedWt]);
  const entry = dashboard('register', mainRepo, '--name', 'SpawnCodex');

  const enabledEnv = { ...env, UPSHOT_CODEX_ACTIVITY_HOOK: '1' };
  const submit = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env: enabledEnv,
    input: JSON.stringify({
      hook_event_name: 'UserPromptSubmit',
      session_id: 'spawned-codex-sess-1',
      cwd: linkedWt,
      model: 'gpt-5.4-codex',
      prompt: 'NEVER_PERSIST_CODEX_PROMPT',
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(submit.status, 0);
  assert.equal(submit.stdout, '');
  assert.equal(submit.stderr, '');

  const snapBefore = field(dashboard('snapshot'), 'snapshot');
  assert.equal(field(field(snapBefore, "projects"), 0, "activeCount", "verified"), 1);
  assert.equal(field(field(snapBefore, "projects"), 0, "tasks", 0, "source"), 'codex-hook');
  assert.equal(field(field(snapBefore, "projects"), 0, "tasks", 0, "harness"), 'codex');
  assert.doesNotMatch(JSON.stringify(snapBefore), /NEVER_PERSIST_CODEX_PROMPT|spawned-codex-sess-1/);

  // Active Tier 1 Upshot assignment in the same linked worktree suppresses the Tier 3 codex-hook bar.
  const pubFile = path.join(scratch, 'upshot-pub.json');
  fs.writeFileSync(pubFile, JSON.stringify({
    version: 1,
    projectId: textValue(field(entry, 'id')),
    runId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    observedAt: Date.now(),
    assignments: [{ id: 'slice-task', attemptId: 'slice-att-1', state: 'started', title: 'Codex Slice work' }],
  }));
  dashboard('publish', pubFile, '--worktree', linkedWt);

  const snapDedup = field(dashboard('snapshot'), 'snapshot');
  assert.equal(field(field(snapDedup, "projects"), 0, "activeCount", "verified"), 1);
  assert.deepEqual(list(field(field(snapDedup, "projects"), 0, "tasks")).map(task => field(task, "title")), ['Codex Slice work']);

  const stop = spawnSync(process.execPath, [hookScript], {
    cwd: scratch,
    env: enabledEnv,
    input: JSON.stringify({
      hook_event_name: 'Stop',
      session_id: 'spawned-codex-sess-1',
      cwd: linkedWt,
    }),
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(stop.status, 0);
  assert.equal(stop.stdout, '');
  assert.equal(stop.stderr, '');
});

test('codex-hooks.mjs enforces ownership matcher, preserves user hooks, replaces stale paths, and rejects unsafe targets', async (t) => {
  const { scratch, home } = setupEnv(t);
  const {
    CODEX_HOOK_EVENTS,
    deregisterCodexHooks,
    inspectCodexHooks,
    isUpshotCodexHookEntry,
    registerCodexHooks,
  } = await import('../../../dist/cli.mjs');

  // Anchored ownership matcher accepts exact Upshot entries and rejects user wrapper scripts.
  assert.equal(isUpshotCodexHookEntry({ type: 'command', command: 'node "/opt/upshot/scripts/codex-activity-hook.cjs"' }), true);
  assert.equal(isUpshotCodexHookEntry({ type: 'command', command: 'node "C:/Users/me/upshot/scripts/codex-activity-hook.cjs"' }), true);
  assert.equal(isUpshotCodexHookEntry({ type: 'command', command: 'node /old/cache/scripts/codex-activity-hook.cjs' }), true);
  assert.equal(isUpshotCodexHookEntry({ type: 'command', command: '  node "C:\\old\\scripts\\codex-activity-hook.cjs"  ' }), true);
  assert.equal(isUpshotCodexHookEntry({ type: 'other', command: 'node "/opt/upshot/scripts/codex-activity-hook.cjs"' }), false);
  assert.equal(isUpshotCodexHookEntry({ type: 'command', command: 'bash -c \'node "/opt/upshot/scripts/codex-activity-hook.cjs"\'' }), false);
  assert.equal(isUpshotCodexHookEntry({ type: 'command', command: 'node "/opt/upshot/scripts/codex-activity-hook.cjs" --flag' }), false);
  assert.equal(isUpshotCodexHookEntry({ type: 'command', command: '/usr/local/bin/wrap.sh /opt/upshot/scripts/codex-activity-hook.cjs' }), false);
  assert.equal(isUpshotCodexHookEntry({ type: 'command', command: 'node "/opt/upshot/scripts/codex-activity-hook.cjs" && echo hi' }), false);

  // Prepare two plugin roots (old and current) and an isolated CODEX_HOME.
  const oldRoot = path.join(scratch, 'plugin-old');
  const curRoot = path.join(scratch, 'plugin-cur');
  for (const root of [oldRoot, curRoot]) {
    fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(root, 'scripts', 'codex-activity-hook.cjs'), '// stub\n');
  }
  const codexHome = path.join(scratch, 'codex-home');
  const env = { CODEX_HOME: codexHome };

  // Absent CODEX_HOME skips when createCodexHome is false and creates 0o700 when true.
  const skipped = registerCodexHooks({ homeDir: home, env, pluginRoot: curRoot, createCodexHome: false });
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.reason, 'codex-home-absent');
  assert.equal(fs.existsSync(codexHome), false);

  fs.mkdirSync(codexHome, { mode: 0o700 });
  const codexHooksFile = path.join(codexHome, 'hooks.json');
  const staleOldPath = path.join(oldRoot, 'scripts', 'codex-activity-hook.cjs').replace(/\\/g, '/');
  // Seed unrelated top-level keys, unrelated event, mixed group, wrapper script, and stale Upshot entries.
  fs.writeFileSync(codexHooksFile, JSON.stringify({
    customTopLevel: { keep: true },
    hooks: {
      PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo pre-tool' }] }],
      UserPromptSubmit: [
        {
          matcher: 'keep-me',
          hooks: [
            { type: 'command', command: 'echo user-hook' },
            { type: 'command', command: `node "${staleOldPath}"` },
          ],
        },
        {
          hooks: [
            { type: 'command', command: `bash -c 'node "${staleOldPath}"'` },
          ],
        },
      ],
      Stop: [
        { hooks: [{ type: 'command', command: `node ${staleOldPath}` }] },
      ],
      Interrupt: [
        { hooks: [{ type: 'command', command: `node "${staleOldPath}"` }] },
      ],
      SessionEnd: [
        { hooks: [{ type: 'command', command: `node "${staleOldPath}"` }] },
      ],
    },
  }, null, 2) + '\n', { mode: 0o600 });

  // Before updating: oldRoot still exists, so registered=true, targetExists=true, commandCurrent=false for curRoot.
  const beforeInspect = inspectCodexHooks({ homeDir: home, env, pluginRoot: curRoot });
  assert.equal(beforeInspect.registered, true);
  assert.equal(beforeInspect.targetExists, true);
  assert.equal(beforeInspect.commandCurrent, false);
  assert.match(beforeInspect.trustNote, /\/hooks/);
  assert.match(beforeInspect.trustNote, /\[features\] hooks/);

  // Delete oldRoot script -> targetExists flips to false while registered stays true.
  fs.rmSync(oldRoot, { recursive: true, force: true });
  const deletedInspect = inspectCodexHooks({ homeDir: home, env, pluginRoot: curRoot });
  assert.equal(deletedInspect.registered, true);
  assert.equal(deletedInspect.targetExists, false);
  assert.equal(deletedInspect.commandCurrent, false);

  // Registering curRoot replaces stale entries across all 4 events while preserving user hooks, wrapper, and top-level keys.
  const reg = registerCodexHooks({ homeDir: home, env, pluginRoot: curRoot, createCodexHome: true });
  assert.equal(reg.skipped, false);
  assert.equal(reg.registered, true);
  assert.equal(reg.targetExists, true);
  assert.equal(reg.commandCurrent, true);
  assert.equal(reg.trustRequired, true);

  const afterReg = decode(fs.readFileSync(codexHooksFile, 'utf8'));
  assert.deepEqual(field(afterReg, "customTopLevel"), { keep: true });
  assert.deepEqual(field(afterReg, "hooks", "PreToolUse"), [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo pre-tool' }] }]);
  const expectedCurCmd = `node "${path.join(fs.realpathSync.native(curRoot), 'scripts', 'codex-activity-hook.cjs').replace(/\\/g, '/')}"`;
  // Stale Upshot entry in Group 0 is replaced IN PLACE without shifting Group 1's index.
  assert.equal(field(field(afterReg, "hooks"), "UserPromptSubmit", "length"), 2);
  assert.deepEqual(field(field(afterReg, "hooks"), "UserPromptSubmit", 0), {
    matcher: 'keep-me',
    hooks: [
      { type: 'command', command: 'echo user-hook' },
      { type: 'command', command: expectedCurCmd },
    ],
  });
  assert.deepEqual(field(field(afterReg, "hooks"), "UserPromptSubmit", 1), {
    hooks: [{ type: 'command', command: `bash -c 'node "${staleOldPath}"'` }],
  });
  for (const ev of ['Stop', 'Interrupt', 'SessionEnd']) {
    assert.deepEqual(field(afterReg, "hooks", ev), [{ hooks: [{ type: 'command', command: expectedCurCmd }] }]);
  }

  // Inspect now reports registered=true, targetExists=true, commandCurrent=true.
  const curInspect = inspectCodexHooks({ homeDir: home, env, pluginRoot: curRoot });
  assert.equal(curInspect.registered, true);
  assert.equal(curInspect.targetExists, true);
  assert.equal(curInspect.commandCurrent, true);

  // Order preservation & no-op re-enable: [upshotOld, userAfter, duplicateUpshot] updates in place to [upshotCur, userAfter],
  // and re-running registerCodexHooks when already current leaves hooks.json untouched on disk.
  const orderSeed = {
    customTopLevel: { keep: true },
    hooks: {
      UserPromptSubmit: [
        { hooks: [{ type: 'command', command: `node "${staleOldPath}"` }] },
        { hooks: [{ type: 'command', command: 'echo user-after' }] },
        { hooks: [{ type: 'command', command: `node ${staleOldPath}` }] },
      ],
      Stop: [
        { hooks: [{ type: 'command', command: `node "${staleOldPath}"` }] },
        { hooks: [{ type: 'command', command: 'echo stop-user-after' }] },
      ],
      Interrupt: [{ hooks: [{ type: 'command', command: `node "${staleOldPath}"` }] }],
      SessionEnd: [{ hooks: [{ type: 'command', command: `node "${staleOldPath}"` }] }],
    },
  };
  fs.writeFileSync(codexHooksFile, JSON.stringify(orderSeed, null, 2) + '\n', { mode: 0o600 });
  registerCodexHooks({ homeDir: home, env, pluginRoot: curRoot, createCodexHome: true });
  const afterInPlace = decode(fs.readFileSync(codexHooksFile, 'utf8'));
  assert.deepEqual(field(afterInPlace, "hooks", "UserPromptSubmit"), [
    { hooks: [{ type: 'command', command: expectedCurCmd }] },
    { hooks: [{ type: 'command', command: 'echo user-after' }] },
  ]);
  assert.deepEqual(field(afterInPlace, "hooks", "Stop"), [
    { hooks: [{ type: 'command', command: expectedCurCmd }] },
    { hooks: [{ type: 'command', command: 'echo stop-user-after' }] },
  ]);
  // Re-enabling when already current must be a no-op on disk (preserving exact bytes and mtime) and keep [upshot, user].
  const pastTime = new Date(Date.now() - 60_000);
  fs.utimesSync(codexHooksFile, pastTime, pastTime);
  const mtimeBefore = fs.lstatSync(codexHooksFile).mtimeMs;
  const rawBefore = fs.readFileSync(codexHooksFile, 'utf8');
  const noopReg = registerCodexHooks({ homeDir: home, env, pluginRoot: curRoot, createCodexHome: true });
  assert.equal(noopReg.registered, true);
  assert.equal(noopReg.commandCurrent, true);
  assert.equal(fs.lstatSync(codexHooksFile).mtimeMs, mtimeBefore, 'current-command re-enable must not rewrite hooks.json');
  assert.equal(fs.readFileSync(codexHooksFile, 'utf8'), rawBefore);

  // Restore mixed-group structure before testing deregistration.
  fs.writeFileSync(codexHooksFile, JSON.stringify(afterReg, null, 2) + '\n', { mode: 0o600 });

  // Deregister removes ONLY Upshot entries and drops empty outer groups / empty event arrays cleanly.
  const dereg = deregisterCodexHooks({ homeDir: home, env });
  assert.equal(dereg.ok, true);
  assert.equal(dereg.changed, true);
  const afterDereg = decode(fs.readFileSync(codexHooksFile, 'utf8'));
  assert.deepEqual(field(afterDereg, "customTopLevel"), { keep: true });
  assert.deepEqual(field(afterDereg, "hooks", "PreToolUse"), [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo pre-tool' }] }]);
  assert.equal(field(field(afterDereg, "hooks"), "UserPromptSubmit", "length"), 2);
  assert.deepEqual(field(field(afterDereg, "hooks"), "UserPromptSubmit", 0), {
    matcher: 'keep-me',
    hooks: [{ type: 'command', command: 'echo user-hook' }],
  });
  assert.equal(Object.prototype.hasOwnProperty.call(field(afterDereg, "hooks"), 'Stop'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(field(afterDereg, "hooks"), 'Interrupt'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(field(afterDereg, "hooks"), 'SessionEnd'), false);
  for (const ev of CODEX_HOOK_EVENTS) {
    const entries = list(field(afterDereg, "hooks", ev) ?? []).flatMap(group => list(field(group, "hooks") ?? []));
    assert.equal(entries.some(isUpshotCodexHookEntry), false);
  }

  // Deregister error note references $CODEX_HOME/hooks.json (no raw path) when CODEX_HOME is set.
  fs.writeFileSync(codexHooksFile, '{corrupted', { mode: 0o600 });
  const badDereg = deregisterCodexHooks({ homeDir: home, env });
  assert.equal(badDereg.ok, false);
  assert.match(present(badDereg.manualCleanupNote), /\$CODEX_HOME\/hooks\.json/);
  assert.equal(present(badDereg.manualCleanupNote).includes('~/.codex/hooks.json'), false);
  assert.equal(present(badDereg.manualCleanupNote).includes(codexHome), false);

  // Absent Codex home skips BEFORE validating plugin-root shell metacharacters (e.g. apostrophe) on createCodexHome: false.
  const quoteRoot = path.join(scratch, "team's-plugin");
  fs.mkdirSync(path.join(quoteRoot, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(quoteRoot, 'scripts', 'codex-activity-hook.cjs'), '// stub\n');
  const absentCodexHome = path.join(scratch, 'missing-codex-home');
  const skippedQuote = registerCodexHooks({
    homeDir: home,
    env: { CODEX_HOME: absentCodexHome },
    pluginRoot: quoteRoot,
    createCodexHome: false,
  });
  assert.equal(skippedQuote.skipped, true);
  assert.equal(skippedQuote.reason, 'codex-home-absent');
  assert.equal(fs.existsSync(absentCodexHome), false);
  // Explicit createCodexHome: true still rejects the apostrophe path without creating the directory.
  assert.throws(
    () => registerCodexHooks({ homeDir: home, env: { CODEX_HOME: absentCodexHome }, pluginRoot: quoteRoot, createCodexHome: true }),
    /metacharacters|control/i,
  );
  assert.equal(fs.existsSync(absentCodexHome), false);

  // Reject UNC CODEX_HOME and plugin roots containing shell metacharacters.
  assert.throws(
    () => registerCodexHooks({ homeDir: home, env: { CODEX_HOME: '\\\\server\\share\\codex' }, pluginRoot: curRoot, createCodexHome: true }),
    /UNC/i,
  );
  const badRoot = path.join(scratch, 'bad;root');
  fs.mkdirSync(path.join(badRoot, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(badRoot, 'scripts', 'codex-activity-hook.cjs'), '// stub\n');
  assert.throws(
    () => registerCodexHooks({ homeDir: home, env, pluginRoot: badRoot, createCodexHome: true }),
    /metacharacters|control/i,
  );
});
