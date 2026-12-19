'use strict';
// Opt-in Antigravity lifecycle hook (PreInvocation, Stop) for work dashboard activity.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const HOOKS_ENV_VAR = 'UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK';
const MAX_STDIN_BYTES = 64 * 1024;
const STDIN_TIMEOUT_MS = 500;
const GIT_TIMEOUT_MS = 2000;
const LOCK_TIMEOUT_MS = 2000;
const RESOLUTION_DEADLINE_MS = 4000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;
const MAX_WORKSPACE_PATHS = 16;

const KNOWN_HOOK_KEYS = ['claudeActivity', 'antigravityActivity', 'codexActivity'];
const SUPPORTED_EVENTS = new Set(['PreInvocation', 'Stop']);
const FAILED_TERMINATION_REASONS = new Set([
  'ERROR',
  'MAX_INVOCATIONS',
  'MAX_FORCED_INVOCATIONS',
  'MAX_TOKEN_BUDGET_EXCEEDED',
  'TERMINAL_CUSTOM_HOOK',
]);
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

function isUncPath(value) {
  return typeof value === 'string' && (value.startsWith('\\\\') || /^[\\/]{2}/.test(value));
}

/**
 * Fast-exit opt-in gate using only node:fs, node:os, and node:path.
 * Precedence: UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="0" > "1" > ~/.upshot-dashboard/hooks.json.
 */
function isAntigravityActivityEnabled(homeDir = os.homedir(), env = process.env) {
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
    return parsed.antigravityActivity === true;
  } catch {
    return false;
  }
}

function readBoundedStdin(stream, options) {
  return require('./activity-hook-core.cjs').readBoundedStdin(stream, options);
}

function mapTerminationReason(reason) {
  if (reason === 'USER_CANCELED') return 'cancelled';
  if (typeof reason === 'string' && FAILED_TERMINATION_REASONS.has(reason)) return 'failed';
  return 'completed';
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

  const eventName = parsed.hookEventName;
  if (typeof eventName !== 'string' || !SUPPORTED_EVENTS.has(eventName)) return null;

  const conversationId = parsed.conversationId;
  if (typeof conversationId !== 'string'
    || !conversationId.trim()
    || conversationId.length > 512
    || CONTROL_CHARS.test(conversationId)) {
    return null;
  }

  let cwd;
  if (parsed.cwd !== undefined && parsed.cwd !== null) {
    if (typeof parsed.cwd !== 'string' || isUncPath(parsed.cwd) || CONTROL_CHARS.test(parsed.cwd)) {
      return null;
    }
    if (parsed.cwd.trim() && path.isAbsolute(parsed.cwd)) {
      cwd = parsed.cwd;
    }
  }

  const workspacePaths = [];
  if (Array.isArray(parsed.workspacePaths)) {
    const seen = new Set();
    for (const entry of parsed.workspacePaths) {
      if (workspacePaths.length >= MAX_WORKSPACE_PATHS) break;
      if (typeof entry !== 'string'
        || !entry.trim()
        || CONTROL_CHARS.test(entry)
        || !path.isAbsolute(entry)
        || isUncPath(entry)
        || seen.has(entry)) {
        continue;
      }
      seen.add(entry);
      workspacePaths.push(entry);
    }
  }

  if (!cwd && workspacePaths.length === 0) return null;

  const modelId = typeof parsed.modelName === 'string' && TOKEN_PATTERN.test(parsed.modelName)
    ? parsed.modelName
    : undefined;
  let invocationNum;
  if (parsed.invocationNum !== undefined && parsed.invocationNum !== null) {
    if (typeof parsed.invocationNum !== 'number'
      || !Number.isSafeInteger(parsed.invocationNum)
      || parsed.invocationNum < 0) {
      return null;
    }
    invocationNum = parsed.invocationNum;
  }
  const terminationReason = typeof parsed.terminationReason === 'string' && !CONTROL_CHARS.test(parsed.terminationReason)
    ? parsed.terminationReason
    : undefined;

  return {
    eventName,
    conversationId,
    cwd,
    workspacePaths,
    modelId,
    invocationNum,
    terminationReason,
  };
}

function resolveTargetProject(entries, payload, core, { deadlineMs = RESOLUTION_DEADLINE_MS } = {}) {
  const budget = Number.isFinite(deadlineMs) && deadlineMs > 0 ? deadlineMs : RESOLUTION_DEADLINE_MS;
  const deadlineAt = Date.now() + budget;
  const resolver = core.createProjectResolver(entries, { deadlineAt });
  let sawGit = false;
  let cwdCanonical = null;

  if (payload.cwd) {
    const rem = resolver.remainingMs();
    if (rem <= 0) return { ok: false, reason: 'resolution-timeout' };
    cwdCanonical = core.safeCanonical(payload.cwd);
    const cwdGit = cwdCanonical ? core.inspectGit(cwdCanonical, Math.min(core.GIT_TIMEOUT_MS, rem)) : null;
    if (cwdGit) {
      sawGit = true;
      const cwdResult = resolver.resolve(cwdGit);
      if (cwdResult.status === 'timeout') {
        return { ok: false, reason: 'resolution-timeout' };
      }
      if (cwdResult.status === 'matched') {
        return { ok: true, project: cwdResult.project, gitInfo: cwdGit };
      }
      if (cwdResult.status === 'ambiguous') {
        return { ok: false, reason: 'ambiguous' };
      }
    }
  }

  const resolvedByProject = new Map();
  const seenWorkspaceCanonicals = new Set();
  if (cwdCanonical) seenWorkspaceCanonicals.add(cwdCanonical);
  for (const workspacePath of payload.workspacePaths) {
    const rem = resolver.remainingMs();
    if (rem <= 0) return { ok: false, reason: 'resolution-timeout' };
    const wpCanonical = core.safeCanonical(workspacePath);
    if (!wpCanonical || seenWorkspaceCanonicals.has(wpCanonical)) continue;
    seenWorkspaceCanonicals.add(wpCanonical);
    const wpGit = core.inspectGit(wpCanonical, Math.min(core.GIT_TIMEOUT_MS, rem));
    if (resolver.remainingMs() <= 0) return { ok: false, reason: 'resolution-timeout' };
    if (!wpGit) continue;
    sawGit = true;
    const wpResult = resolver.resolve(wpGit);
    if (wpResult.status === 'timeout') {
      return { ok: false, reason: 'resolution-timeout' };
    }
    if (wpResult.status === 'ambiguous') {
      return { ok: false, reason: 'ambiguous-workspace' };
    }
    if (wpResult.status === 'matched') {
      if (!resolvedByProject.has(wpResult.project.id)) {
        resolvedByProject.set(wpResult.project.id, { project: wpResult.project, gitInfo: wpGit });
        if (resolvedByProject.size > 1) {
          return { ok: false, reason: 'ambiguous-workspace' };
        }
      }
    }
  }

  if (resolvedByProject.size === 1) {
    const only = resolvedByProject.values().next().value;
    return { ok: true, project: only.project, gitInfo: only.gitInfo };
  }
  return { ok: false, reason: sawGit ? 'unregistered' : 'not-git' };
}

async function handleHookPayload(
  rawText,
  {
    homeDir = os.homedir(),
    env = process.env,
    now = Date.now(),
    lockTimeoutMs = LOCK_TIMEOUT_MS,
    resolutionDeadlineMs = RESOLUTION_DEADLINE_MS,
  } = {},
) {
  if (!isAntigravityActivityEnabled(homeDir, env)) return { handled: false, reason: 'disabled' };
  const payload = parseHookPayload(rawText);
  if (!payload) return { handled: false, reason: 'invalid-payload' };

  const core = require('./activity-hook-core.cjs');
  const opened = await core.openRegisteredStore(homeDir);
  if (!opened.ok) return { handled: false, reason: opened.reason };
  const { registry, privateDirectory, publishObservation } = opened;

  const entries = registry.list();
  if (entries.length === 0) return { handled: false, reason: 'unregistered' };

  const target = resolveTargetProject(entries, payload, core, { deadlineMs: resolutionDeadlineMs });
  if (!target.ok) return { handled: false, reason: target.reason };
  const { project, gitInfo } = target;
  const publishOptions = { lockTimeoutMs };

  const sessionKey = core.sha256('antigravity-hook:' + payload.conversationId);
  const sessionHash16 = sessionKey.slice(0, 16);
  const id = 'antigravity-' + sessionHash16;
  const worktreeKey = gitInfo.isLinkedWorktree ? core.sha256(gitInfo.top) : undefined;
  const runId = core.formatUuid(core.sha256('upshot-antigravity-hook-v1:' + project.id + ':' + payload.conversationId));
  const runPath = path.join(registry.store, 'observations', project.id, runId + '.json');

  const existing = core.readExistingRun(runPath, project.id, runId);
  const priorAttempts = existing ? existing.assignments.filter(record => record && record.id === id) : [];
  const openAttempts = priorAttempts.filter(record => core.ACTIVE_STATES.has(record.state));
  const baseFallback = { source: 'antigravity-hook', harness: 'antigravity', sessionKey, worktreeKey };
  const settleFallback = { ...baseFallback, modelId: payload.modelId };

  if (payload.eventName === 'PreInvocation') {
    const isFirstInvocation = payload.invocationNum === 0 || payload.invocationNum === undefined;
    if (isFirstInvocation || openAttempts.length === 0) {
      const turn = core.nextTurnSequence(priorAttempts);
      const branch = core.readSafeBranch(gitInfo.top);
      const title = branch ? `Antigravity · ${branch}` : 'Antigravity session';
      const cancelled = openAttempts.map(prev => core.settleAttempt(prev, 'cancelled', now, baseFallback));
      const nextAttempt = {
        id,
        attemptId: `antigravity-${sessionHash16}-t${String(turn).padStart(6, '0')}`,
        state: 'started',
        kind: 'session',
        source: 'antigravity-hook',
        sessionKey,
        ...(worktreeKey ? { worktreeKey } : {}),
        sequence: turn,
        harness: 'antigravity',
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
      }, now, publishOptions);
      return {
        handled: true,
        event: 'PreInvocation',
        action: 'started',
        projectId: project.id,
        runId,
        attemptId: nextAttempt.attemptId,
      };
    }

    const open = openAttempts[openAttempts.length - 1];
    const hasObservedAt = Number.isSafeInteger(open.observedAt);
    if (hasObservedAt && now < open.observedAt) {
      return { handled: false, reason: 'throttled', projectId: project.id, runId, attemptId: open.attemptId };
    }
    const elapsed = hasObservedAt ? now - open.observedAt : HEARTBEAT_INTERVAL_MS;
    const needsModelBackfill = Boolean(!open.modelId && payload.modelId);
    if (elapsed < HEARTBEAT_INTERVAL_MS && !needsModelBackfill) {
      return { handled: false, reason: 'throttled', projectId: project.id, runId, attemptId: open.attemptId };
    }

    const firstObservedAt = Number.isSafeInteger(open.firstObservedAt)
      && open.firstObservedAt >= 0 && open.firstObservedAt <= now
      ? open.firstObservedAt
      : now;
    const startedAt = Number.isSafeInteger(open.startedAt) && open.startedAt >= 0 && open.startedAt <= now
      ? open.startedAt
      : firstObservedAt;
    const preservedTitle = typeof open.title === 'string' && open.title.length <= 160 && !CONTROL_CHARS.test(open.title)
      ? open.title
      : (() => {
        const branch = core.readSafeBranch(gitInfo.top);
        return branch ? `Antigravity · ${branch}` : 'Antigravity session';
      })();
    const resolvedWorktreeKey = open.worktreeKey ?? worktreeKey;
    const resolvedModelId = open.modelId ?? payload.modelId;
    const heartbeat = {
      id: open.id,
      attemptId: open.attemptId,
      state: 'started',
      kind: 'session',
      source: 'antigravity-hook',
      sessionKey: open.sessionKey ?? sessionKey,
      ...(resolvedWorktreeKey ? { worktreeKey: resolvedWorktreeKey } : {}),
      ...(Number.isSafeInteger(open.sequence) && open.sequence >= 0 ? { sequence: open.sequence } : {}),
      harness: 'antigravity',
      ...(resolvedModelId ? { modelId: resolvedModelId } : {}),
      title: preservedTitle,
      startedAt,
      observedAt: now,
      firstObservedAt,
    };
    const staleOpen = openAttempts.slice(0, -1).map(prev => core.settleAttempt(prev, 'cancelled', now, baseFallback));
    publishObservation(registry, {
      version: 1,
      projectId: project.id,
      runId,
      observedAt: now,
      assignments: [...staleOpen, heartbeat],
    }, now, publishOptions);
    return {
      handled: true,
      event: 'PreInvocation',
      action: needsModelBackfill && elapsed < HEARTBEAT_INTERVAL_MS ? 'backfill' : 'heartbeat',
      projectId: project.id,
      runId,
      attemptId: heartbeat.attemptId,
    };
  }

  if (payload.eventName === 'Stop') {
    const terminalState = mapTerminationReason(payload.terminationReason);
    if (openAttempts.length > 0) {
      const settled = openAttempts.map(prev => core.settleAttempt(prev, terminalState, now, settleFallback));
      publishObservation(registry, {
        version: 1,
        projectId: project.id,
        runId,
        observedAt: now,
        assignments: settled,
      }, now, publishOptions);
    }
    const pruned = core.pruneStaleHookRuns(registry.store, project.id, 'antigravity-hook', now, privateDirectory);
    return {
      handled: true,
      event: 'Stop',
      state: terminalState,
      settled: openAttempts.length,
      pruned,
      projectId: project.id,
      runId,
    };
  }

  return { handled: false, reason: 'ignored' };
}

function writeEmptyResponse() {
  try {
    process.stdout.write('{}\n');
  } catch {
    // Ignore broken pipe errors.
  }
}

async function main() {
  if (!isAntigravityActivityEnabled()) return;
  const core = require('./activity-hook-core.cjs');
  const rawText = await core.readBoundedStdin();
  if (rawText === null) return;
  await handleHookPayload(rawText);
}

if (require.main === module) {
  let delegated = false;
  try {
    if (isAntigravityActivityEnabled()) {
      delegated = true;
      main()
        .catch(() => {})
        .finally(() => writeEmptyResponse());
    }
  } catch {
    // Fail-safe: never break an Antigravity session.
  }
  if (!delegated) {
    writeEmptyResponse();
  }
}

module.exports = {
  HOOKS_ENV_VAR,
  MAX_STDIN_BYTES,
  STDIN_TIMEOUT_MS,
  GIT_TIMEOUT_MS,
  LOCK_TIMEOUT_MS,
  RESOLUTION_DEADLINE_MS,
  SEVEN_DAYS_MS,
  HEARTBEAT_INTERVAL_MS,
  MAX_WORKSPACE_PATHS,
  isAntigravityActivityEnabled,
  readBoundedStdin,
  mapTerminationReason,
  parseHookPayload,
  handleHookPayload,
};
