'use strict';
// Opt-in Codex lifecycle hook (UserPromptSubmit, Stop, Interrupt, SessionEnd) for work dashboard activity.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const HOOKS_ENV_VAR = 'UPSHOT_CODEX_ACTIVITY_HOOK';
const MAX_STDIN_BYTES = 64 * 1024;
const STDIN_TIMEOUT_MS = 500;
const GIT_TIMEOUT_MS = 2000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const KNOWN_HOOK_KEYS = ['claudeActivity', 'antigravityActivity', 'codexActivity'];
const SUPPORTED_EVENTS = new Set(['UserPromptSubmit', 'Stop', 'Interrupt', 'SessionEnd']);
const TOKEN_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/;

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
 * Precedence: UPSHOT_CODEX_ACTIVITY_HOOK="0" > "1" > ~/.upshot-dashboard/hooks.json.
 */
function isCodexActivityEnabled(homeDir = os.homedir(), env = process.env) {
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
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.version !== 1) {
      return false;
    }
    for (const key of KNOWN_HOOK_KEYS) {
      if (Object.prototype.hasOwnProperty.call(parsed, key) && typeof parsed[key] !== 'boolean') {
        return false;
      }
    }
    return parsed.codexActivity === true;
  } catch {
    return false;
  }
}

function readBoundedStdin(stream, options) {
  return require('./activity-hook-core.cjs').readBoundedStdin(stream, options);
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

async function handleHookPayload(rawText, { homeDir = os.homedir(), env = process.env, now = Date.now() } = {}) {
  if (!isCodexActivityEnabled(homeDir, env)) return { handled: false, reason: 'disabled' };
  const payload = parseHookPayload(rawText);
  if (!payload) return { handled: false, reason: 'invalid-payload' };

  const core = require('./activity-hook-core.cjs');
  const gitInfo = core.inspectGit(payload.cwd);
  if (!gitInfo) return { handled: false, reason: 'not-git' };

  const opened = await core.openRegisteredStore(homeDir);
  if (!opened.ok) return { handled: false, reason: opened.reason };
  const { registry, privateDirectory, publishObservation } = opened;

  const project = core.resolveRegisteredProject(registry.list(), gitInfo);
  if (!project) return { handled: false, reason: 'unregistered' };

  const sessionKey = core.sha256('codex-hook:' + payload.sessionId);
  const sessionHash16 = sessionKey.slice(0, 16);
  const id = 'codex-' + sessionHash16;
  const worktreeKey = gitInfo.isLinkedWorktree ? core.sha256(gitInfo.top) : undefined;
  const runId = core.formatUuid(core.sha256('upshot-codex-hook-v1:' + project.id + ':' + payload.sessionId));
  const runPath = path.join(registry.store, 'observations', project.id, runId + '.json');

  const existing = core.readExistingRun(runPath, project.id, runId);
  const priorAttempts = existing ? existing.assignments.filter(record => record && record.id === id) : [];
  const openAttempts = priorAttempts.filter(record => core.ACTIVE_STATES.has(record.state));
  const baseFallback = { source: 'codex-hook', harness: 'codex', sessionKey, worktreeKey };
  const settleFallback = { ...baseFallback, modelId: payload.modelId };

  if (payload.eventName === 'UserPromptSubmit') {
    const turn = core.nextTurnSequence(priorAttempts);
    const branch = core.readSafeBranch(gitInfo.top);
    const title = branch ? `Codex · ${branch}` : 'Codex session';
    const cancelled = openAttempts.map(prev => core.settleAttempt(prev, 'cancelled', now, baseFallback));
    const nextAttempt = {
      id,
      attemptId: `codex-${sessionHash16}-t${String(turn).padStart(6, '0')}`,
      state: 'started',
      kind: 'session',
      source: 'codex-hook',
      sessionKey,
      ...(worktreeKey ? { worktreeKey } : {}),
      sequence: turn,
      harness: 'codex',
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
    const settled = openAttempts.map(prev => core.settleAttempt(prev, 'completed', now, settleFallback));
    publishObservation(registry, {
      version: 1,
      projectId: project.id,
      runId,
      observedAt: now,
      assignments: settled,
    }, now);
    const pruned = core.pruneStaleHookRuns(registry.store, project.id, 'codex-hook', now, privateDirectory);
    return { handled: true, event: 'Stop', projectId: project.id, runId, pruned };
  }

  if (payload.eventName === 'Interrupt') {
    if (openAttempts.length === 0) return { handled: false, reason: 'no-active-turn' };
    const settled = openAttempts.map(prev => core.settleAttempt(prev, 'cancelled', now, settleFallback));
    publishObservation(registry, {
      version: 1,
      projectId: project.id,
      runId,
      observedAt: now,
      assignments: settled,
    }, now);
    return { handled: true, event: 'Interrupt', projectId: project.id, runId };
  }

  if (payload.eventName === 'SessionEnd') {
    if (openAttempts.length > 0) {
      const settled = openAttempts.map(prev => core.settleAttempt(prev, 'completed', now, settleFallback));
      publishObservation(registry, {
        version: 1,
        projectId: project.id,
        runId,
        observedAt: now,
        assignments: settled,
      }, now);
    }
    const pruned = core.pruneStaleHookRuns(registry.store, project.id, 'codex-hook', now, privateDirectory);
    return { handled: true, event: 'SessionEnd', projectId: project.id, runId, pruned };
  }

  return { handled: false, reason: 'ignored' };
}

async function main() {
  if (!isCodexActivityEnabled()) return;
  const core = require('./activity-hook-core.cjs');
  const rawText = await core.readBoundedStdin();
  if (rawText === null) return;
  await handleHookPayload(rawText);
}

if (require.main === module) {
  try {
    if (isCodexActivityEnabled()) {
      main().catch(() => {});
    }
  } catch {
    // Fail-safe: never break a Codex session.
  }
}

module.exports = {
  HOOKS_ENV_VAR,
  MAX_STDIN_BYTES,
  STDIN_TIMEOUT_MS,
  GIT_TIMEOUT_MS,
  SEVEN_DAYS_MS,
  isCodexActivityEnabled,
  readBoundedStdin,
  parseHookPayload,
  handleHookPayload,
};
