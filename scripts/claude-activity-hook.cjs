'use strict';
// Opt-in Claude Code lifecycle hook (UserPromptSubmit, Stop, SessionEnd) for work dashboard activity.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const HOOKS_ENV_VAR = 'UPSHOT_CLAUDE_ACTIVITY_HOOK';
const MAX_STDIN_BYTES = 64 * 1024;
const STDIN_TIMEOUT_MS = 500;
const GIT_TIMEOUT_MS = 2000;
const GIT_MAX_BUFFER = 1024 * 1024;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ACTIVE_LOCK_MS = 30_000;

const SUPPORTED_EVENTS = new Set(['UserPromptSubmit', 'Stop', 'SessionEnd']);
const ACTIVE_STATES = new Set(['reserved', 'pending', 'started']);
const TOKEN_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/;
const RUN_FILE_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/;
const TURN_SUFFIX_PATTERN = /-t(\d+)$/;

function isPrivateRegularFile(stat) {
  return Boolean(
    stat
    && stat.isFile()
    && stat.nlink === 1
    && (process.platform === 'win32' || (stat.mode & 0o077) === 0),
  );
}

function isPrivateDir(stat) {
  return Boolean(
    stat
    && stat.isDirectory()
    && (process.platform === 'win32' || (stat.mode & 0o077) === 0),
  );
}

/**
 * Fast-exit opt-in gate using only node:fs, node:os, and node:path.
 * Precedence: UPSHOT_CLAUDE_ACTIVITY_HOOK="0" > "1" > ~/.upshot-dashboard/hooks.json.
 */
function isClaudeActivityEnabled(homeDir = os.homedir(), env = process.env) {
  const override = env && env[HOOKS_ENV_VAR];
  if (override === '0') return false;
  if (override === '1') return true;
  try {
    const canonicalHome = fs.realpathSync.native(homeDir);
    const store = path.join(canonicalHome, '.upshot-dashboard');
    if (!isPrivateDir(fs.lstatSync(store, { throwIfNoEntry: false }))) return false;
    const hooksFile = path.join(store, 'hooks.json');
    if (!isPrivateRegularFile(fs.lstatSync(hooksFile, { throwIfNoEntry: false }))) return false;
    const parsed = JSON.parse(fs.readFileSync(hooksFile, 'utf8'));
    return Boolean(
      parsed
      && typeof parsed === 'object'
      && !Array.isArray(parsed)
      && parsed.version === 1
      && parsed.claudeActivity === true,
    );
  } catch {
    return false;
  }
}

function isUncPath(value) {
  return typeof value === 'string' && (value.startsWith('\\\\') || /^[\\/]{2}/.test(value));
}

function safeCanonical(target) {
  if (typeof target !== 'string' || !target.trim() || !path.isAbsolute(target) || isUncPath(target)) {
    return null;
  }
  try {
    const resolved = path.resolve(target);
    if (isUncPath(resolved)) return null;
    const canonical = fs.realpathSync.native(resolved);
    if (isUncPath(canonical)) return null;
    return canonical;
  } catch {
    return null;
  }
}

function readBoundedStdin(stream = process.stdin, { maxBytes = MAX_STDIN_BYTES, timeoutMs = STDIN_TIMEOUT_MS } = {}) {
  return new Promise(done => {
    if (!stream || stream.readableEnded) {
      done('');
      return;
    }
    let settled = false;
    let totalBytes = 0;
    const chunks = [];

    const finish = (result, abortStream) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      stream.removeListener('data', onData);
      stream.removeListener('end', onEnd);
      stream.removeListener('error', onError);
      if (typeof stream.pause === 'function') stream.pause();
      if (abortStream && typeof stream.destroy === 'function') {
        try {
          stream.destroy();
        } catch {
          // Ignore stream teardown errors.
        }
      }
      done(result);
    };

    const onData = chunk => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        finish(null, true);
        return;
      }
      chunks.push(buf);
    };

    const onEnd = () => finish(Buffer.concat(chunks).toString('utf8'), false);
    const onError = () => finish(null, true);

    const timer = setTimeout(() => finish(null, true), timeoutMs);
    stream.on('data', onData);
    stream.on('end', onEnd);
    stream.on('error', onError);
    if (typeof stream.resume === 'function') stream.resume();
  });
}

function parseHookPayload(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const eventName = parsed.hook_event_name;
  if (typeof eventName !== 'string' || !SUPPORTED_EVENTS.has(eventName)) return null;
  const sessionId = parsed.session_id;
  if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > 512 || CONTROL_CHARS.test(sessionId)) {
    return null;
  }
  const cwd = parsed.cwd;
  if (typeof cwd !== 'string' || !cwd.trim() || CONTROL_CHARS.test(cwd)) return null;
  const modelId = typeof parsed.model === 'string' && TOKEN_PATTERN.test(parsed.model) ? parsed.model : undefined;
  return { eventName, sessionId, cwd, modelId };
}

function gitEnv() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  env.GIT_NO_LAZY_FETCH = '1';
  env.GIT_OPTIONAL_LOCKS = '0';
  env.GIT_TERMINAL_PROMPT = '0';
  return env;
}

function runGit(dir, args) {
  const { execFileSync } = require('node:child_process');
  return execFileSync('git', [
    '--no-optional-locks',
    '-c', 'core.fsmonitor=false',
    '-c', 'protocol.allow=never',
    '-c', 'core.pager=cat',
    '-C', dir,
    ...args,
  ], {
    env: gitEnv(),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: GIT_MAX_BUFFER,
  });
}

function inspectGit(inputDir) {
  const canonical = safeCanonical(inputDir);
  if (!canonical) return null;
  const stat = fs.lstatSync(canonical, { throwIfNoEntry: false });
  if (!stat || !stat.isDirectory()) return null;
  let output;
  try {
    output = runGit(canonical, [
      'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir',
    ]);
  } catch {
    return null;
  }
  const [rawTop, rawGitDir, rawCommon] = output.trimEnd().split(/\r?\n/);
  if (!rawTop || !rawGitDir || !rawCommon) return null;
  const top = safeCanonical(rawTop);
  const gitDir = safeCanonical(rawGitDir);
  const common = safeCanonical(rawCommon);
  if (!top || !gitDir || !common) return null;
  return { top, gitDir, common, isLinkedWorktree: gitDir !== common };
}

function readSafeBranch(top) {
  try {
    const raw = runGit(top, ['symbolic-ref', '--quiet', '--short', 'HEAD']).replace(/\r?\n$/, '').trim();
    if (!raw || CONTROL_CHARS.test(raw)) return null;
    return raw.slice(0, 80);
  } catch {
    return null;
  }
}

function formatUuid(hex) {
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

function resolveRegisteredProject(entries, target) {
  const exact = entries.find(entry => {
    const entryCanonical = safeCanonical(entry.path);
    return entryCanonical !== null && entryCanonical === target.top;
  });
  if (exact) return exact;
  const matches = entries.filter(entry => {
    const entryCanonical = safeCanonical(entry.path);
    if (!entryCanonical) return false;
    const info = inspectGit(entryCanonical);
    return Boolean(info && info.top === entryCanonical && info.common === target.common);
  });
  return matches.length === 1 ? matches[0] : null;
}

function readExistingRun(runPath, projectId, runId) {
  const stat = fs.lstatSync(runPath, { throwIfNoEntry: false });
  if (!isPrivateRegularFile(stat)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(runPath, 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)
      || data.version !== 1 || data.projectId !== projectId || data.runId !== runId
      || !Array.isArray(data.assignments)) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function settleAttempt(prev, nextState, now, fallback) {
  const firstObservedAt = Number.isSafeInteger(prev.firstObservedAt)
    && prev.firstObservedAt >= 0 && prev.firstObservedAt <= now
    ? prev.firstObservedAt
    : now;
  const startedAt = Number.isSafeInteger(prev.startedAt) && prev.startedAt >= 0 && prev.startedAt <= now
    ? prev.startedAt
    : undefined;
  const worktreeKey = prev.worktreeKey ?? fallback.worktreeKey;
  const modelId = prev.modelId ?? fallback.modelId;
  return {
    id: prev.id,
    attemptId: prev.attemptId,
    state: nextState,
    kind: 'session',
    source: 'claude-hook',
    sessionKey: prev.sessionKey ?? fallback.sessionKey,
    ...(worktreeKey ? { worktreeKey } : {}),
    ...(Number.isSafeInteger(prev.sequence) && prev.sequence >= 0 ? { sequence: prev.sequence } : {}),
    harness: 'claude-code',
    ...(modelId ? { modelId } : {}),
    ...(typeof prev.title === 'string' && prev.title.length <= 160 && !CONTROL_CHARS.test(prev.title)
      ? { title: prev.title }
      : {}),
    ...(startedAt !== undefined ? { startedAt } : {}),
    endedAt: now,
    observedAt: now,
    firstObservedAt,
  };
}

function pruneStaleClaudeHookRuns(store, projectId, now, privateDirectory) {
  let obsDir;
  try {
    obsDir = privateDirectory(path.join(store, 'observations', projectId), false);
  } catch {
    return 0;
  }
  if (!obsDir) return 0;
  let removed = 0;
  let names;
  try {
    names = fs.readdirSync(obsDir).filter(name => RUN_FILE_PATTERN.test(name));
  } catch {
    return 0;
  }
  for (const name of names) {
    const filePath = path.join(obsDir, name);
    try {
      const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
      if (!isPrivateRegularFile(stat)) continue;
      const lockStat = fs.lstatSync(filePath.slice(0, -5) + '.lock', { throwIfNoEntry: false });
      if (lockStat && (now - lockStat.mtimeMs) < ACTIVE_LOCK_MS) continue;
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)
        || data.version !== 1 || data.projectId !== projectId
        || !Number.isSafeInteger(data.observedAt) || (now - data.observedAt) <= SEVEN_DAYS_MS
        || !Array.isArray(data.assignments) || data.assignments.length === 0) {
        continue;
      }
      const claudeHookOnly = data.assignments.every(record => (
        record
        && typeof record === 'object'
        && !Array.isArray(record)
        && record.kind === 'session'
        && record.source === 'claude-hook'
        && Number.isSafeInteger(record.observedAt)
        && (now - record.observedAt) > SEVEN_DAYS_MS
      ));
      if (!claudeHookOnly) continue;
      fs.unlinkSync(filePath);
      removed += 1;
    } catch {
      // Leave unreadable or concurrently modified files untouched.
    }
  }
  return removed;
}

async function handleHookPayload(rawText, { homeDir = os.homedir(), env = process.env, now = Date.now() } = {}) {
  if (!isClaudeActivityEnabled(homeDir, env)) return { handled: false, reason: 'disabled' };
  const payload = parseHookPayload(rawText);
  if (!payload) return { handled: false, reason: 'invalid-payload' };
  const gitInfo = inspectGit(payload.cwd);
  if (!gitInfo) return { handled: false, reason: 'not-git' };

  const canonicalHome = safeCanonical(homeDir);
  if (!canonicalHome) return { handled: false, reason: 'invalid-home' };
  const storePath = path.join(canonicalHome, '.upshot-dashboard');
  const projectsPath = path.join(storePath, 'projects');
  if (!isPrivateDir(fs.lstatSync(storePath, { throwIfNoEntry: false }))
    || !isPrivateDir(fs.lstatSync(projectsPath, { throwIfNoEntry: false }))) {
    return { handled: false, reason: 'unregistered' };
  }

  const { createHash } = require('node:crypto');
  const sha256 = text => createHash('sha256').update(text).digest('hex');
  const { openRegistry, privateDirectory } = await import('../tools/dashboard/registry.mjs');
  const { publishObservation } = await import('../tools/dashboard/observations.mjs');

  const registry = openRegistry(canonicalHome);
  const project = resolveRegisteredProject(registry.list(), gitInfo);
  if (!project) return { handled: false, reason: 'unregistered' };

  const sessionKey = sha256('claude-hook:' + payload.sessionId);
  const sessionHash16 = sessionKey.slice(0, 16);
  const id = 'claude-' + sessionHash16;
  const worktreeKey = gitInfo.isLinkedWorktree ? sha256(gitInfo.top) : undefined;
  const runId = formatUuid(sha256('upshot-claude-hook-v1:' + project.id + ':' + payload.sessionId));
  const runPath = path.join(registry.store, 'observations', project.id, runId + '.json');

  const existing = readExistingRun(runPath, project.id, runId);
  const priorAttempts = existing ? existing.assignments.filter(record => record && record.id === id) : [];
  const openAttempts = priorAttempts.filter(record => ACTIVE_STATES.has(record.state));
  const fallback = { sessionKey, worktreeKey, modelId: payload.modelId };

  if (payload.eventName === 'UserPromptSubmit') {
    let maxTurn = 0;
    for (const record of priorAttempts) {
      if (Number.isSafeInteger(record.sequence) && record.sequence > maxTurn) {
        maxTurn = record.sequence;
      }
      if (typeof record.attemptId === 'string') {
        const match = TURN_SUFFIX_PATTERN.exec(record.attemptId);
        if (match) {
          const parsed = Number(match[1]);
          if (Number.isSafeInteger(parsed) && parsed > maxTurn) maxTurn = parsed;
        }
      }
    }
    const turn = maxTurn + 1;
    const branch = readSafeBranch(gitInfo.top);
    const title = branch ? `Claude Code · ${branch}` : 'Claude Code session';
    const cancelled = openAttempts.map(prev => settleAttempt(prev, 'cancelled', now, { sessionKey, worktreeKey }));
    const nextAttempt = {
      id,
      attemptId: `claude-${sessionHash16}-t${String(turn).padStart(6, '0')}`,
      state: 'started',
      kind: 'session',
      source: 'claude-hook',
      sessionKey,
      ...(worktreeKey ? { worktreeKey } : {}),
      sequence: turn,
      harness: 'claude-code',
      ...(payload.modelId ? { modelId: payload.modelId } : {}),
      title,
      startedAt: now,
      observedAt: now,
      firstObservedAt: now,
    };
    publishObservation(registry, {
      version: 1,
      projectId: project.id,
      runId,
      observedAt: now,
      assignments: [...cancelled, nextAttempt],
    }, now);
    return { handled: true, event: 'UserPromptSubmit', projectId: project.id, runId, attemptId: nextAttempt.attemptId };
  }

  if (payload.eventName === 'Stop') {
    if (openAttempts.length === 0) return { handled: false, reason: 'no-active-turn' };
    const settled = openAttempts.map(prev => settleAttempt(prev, 'completed', now, fallback));
    publishObservation(registry, {
      version: 1,
      projectId: project.id,
      runId,
      observedAt: now,
      assignments: settled,
    }, now);
    return { handled: true, event: 'Stop', projectId: project.id, runId };
  }

  if (payload.eventName === 'SessionEnd') {
    if (openAttempts.length > 0) {
      const settled = openAttempts.map(prev => settleAttempt(prev, 'completed', now, fallback));
      publishObservation(registry, {
        version: 1,
        projectId: project.id,
        runId,
        observedAt: now,
        assignments: settled,
      }, now);
    }
    const pruned = pruneStaleClaudeHookRuns(registry.store, project.id, now, privateDirectory);
    return { handled: true, event: 'SessionEnd', projectId: project.id, runId, pruned };
  }

  return { handled: false, reason: 'ignored' };
}

async function main() {
  if (!isClaudeActivityEnabled()) return;
  const rawText = await readBoundedStdin();
  if (rawText === null) return;
  await handleHookPayload(rawText);
}

if (require.main === module) {
  try {
    if (isClaudeActivityEnabled()) {
      main().catch(() => {});
    }
  } catch {
    // Fail-safe: never break a Claude Code session.
  }
}

module.exports = {
  HOOKS_ENV_VAR,
  MAX_STDIN_BYTES,
  STDIN_TIMEOUT_MS,
  GIT_TIMEOUT_MS,
  SEVEN_DAYS_MS,
  isClaudeActivityEnabled,
  readBoundedStdin,
  parseHookPayload,
  handleHookPayload,
};
