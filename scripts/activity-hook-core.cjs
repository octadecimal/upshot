'use strict';
// Shared hardened runtime helpers for opt-in dashboard activity lifecycle hooks.
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAX_STDIN_BYTES = 64 * 1024;
const STDIN_TIMEOUT_MS = 500;
const GIT_TIMEOUT_MS = 2000;
const GIT_MAX_BUFFER = 1024 * 1024;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ACTIVE_LOCK_MS = 30_000;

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

function gitEnv() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  env.GIT_NO_LAZY_FETCH = '1';
  env.GIT_OPTIONAL_LOCKS = '0';
  env.GIT_TERMINAL_PROMPT = '0';
  return env;
}

function runGit(dir, args, timeoutMs = GIT_TIMEOUT_MS) {
  const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0
    ? Math.min(GIT_TIMEOUT_MS, Math.ceil(timeoutMs))
    : GIT_TIMEOUT_MS;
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
    timeout: effectiveTimeout,
    maxBuffer: GIT_MAX_BUFFER,
  });
}

function inspectGit(inputDir, timeoutMs = GIT_TIMEOUT_MS) {
  const canonical = safeCanonical(inputDir);
  if (!canonical) return null;
  const stat = fs.lstatSync(canonical, { throwIfNoEntry: false });
  if (!stat || !stat.isDirectory()) return null;
  let output;
  try {
    output = runGit(canonical, [
      'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir',
    ], timeoutMs);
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

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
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

function createProjectResolver(entries, { deadlineAt = null } = {}) {
  const byExactTop = new Map();
  for (const registered of entries) {
    const entryCanonical = safeCanonical(registered.path);
    if (entryCanonical && !byExactTop.has(entryCanonical)) {
      byExactTop.set(entryCanonical, registered);
    }
  }
  let byCommon = null;
  let timedOut = false;

  const remainingMs = () => (deadlineAt === null ? GIT_TIMEOUT_MS : deadlineAt - Date.now());

  const ensureCommonIndex = () => {
    if (byCommon !== null || timedOut) return;
    const index = new Map();
    for (const [entryCanonical, entry] of byExactTop.entries()) {
      const rem = remainingMs();
      if (rem <= 0) {
        timedOut = true;
        return;
      }
      const info = inspectGit(entryCanonical, Math.min(GIT_TIMEOUT_MS, rem));
      if (deadlineAt !== null && Date.now() >= deadlineAt) {
        timedOut = true;
        return;
      }
      if (info && info.top === entryCanonical) {
        const list = index.get(info.common);
        if (list) list.push(entry);
        else index.set(info.common, [entry]);
      }
    }
    byCommon = index;
  };

  return {
    remainingMs,
    resolve(target) {
      const exact = byExactTop.get(target.top);
      if (exact) return { status: 'matched', project: exact };
      ensureCommonIndex();
      if (timedOut) return { status: 'timeout' };
      const matches = byCommon.get(target.common) || [];
      if (matches.length === 1) return { status: 'matched', project: matches[0] };
      if (matches.length > 1) return { status: 'ambiguous' };
      return { status: 'unregistered' };
    },
  };
}

async function openRegisteredStore(homeDir) {
  const canonicalHome = safeCanonical(homeDir);
  if (!canonicalHome) return { ok: false, reason: 'invalid-home' };
  const storePath = path.join(canonicalHome, '.upshot-dashboard');
  const projectsPath = path.join(storePath, 'projects');
  if (!isPrivateDir(fs.lstatSync(storePath, { throwIfNoEntry: false }))
    || !isPrivateDir(fs.lstatSync(projectsPath, { throwIfNoEntry: false }))) {
    return { ok: false, reason: 'unregistered' };
  }
  const { openRegistry, privateDirectory } = await import('../tools/dashboard/registry.mjs');
  const { publishObservation } = await import('../tools/dashboard/observations.mjs');
  return {
    ok: true,
    canonicalHome,
    registry: openRegistry(canonicalHome),
    privateDirectory,
    publishObservation,
  };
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

function nextTurnSequence(priorAttempts) {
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
  return maxTurn + 1;
}

function settleAttempt(prev, nextState, now, fallback = {}) {
  const firstObservedAt = Number.isSafeInteger(prev.firstObservedAt)
    && prev.firstObservedAt >= 0 && prev.firstObservedAt <= now
    ? prev.firstObservedAt
    : now;
  const startedAt = Number.isSafeInteger(prev.startedAt) && prev.startedAt >= 0 && prev.startedAt <= now
    ? prev.startedAt
    : undefined;
  const source = fallback.source ?? prev.source;
  const harness = fallback.harness ?? prev.harness;
  const sessionKey = prev.sessionKey ?? fallback.sessionKey;
  const worktreeKey = prev.worktreeKey ?? fallback.worktreeKey;
  const modelId = prev.modelId ?? fallback.modelId;
  return {
    id: prev.id,
    attemptId: prev.attemptId,
    state: nextState,
    kind: 'session',
    ...(source ? { source } : {}),
    ...(sessionKey ? { sessionKey } : {}),
    ...(worktreeKey ? { worktreeKey } : {}),
    ...(Number.isSafeInteger(prev.sequence) && prev.sequence >= 0 ? { sequence: prev.sequence } : {}),
    ...(harness ? { harness } : {}),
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

function pruneStaleHookRuns(store, projectId, source, now, privateDirectory) {
  if (typeof source !== 'string' || !source) return 0;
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
      const sourceOnly = data.assignments.every(record => (
        record
        && typeof record === 'object'
        && !Array.isArray(record)
        && record.kind === 'session'
        && record.source === source
        && Number.isSafeInteger(record.observedAt)
        && (now - record.observedAt) > SEVEN_DAYS_MS
      ));
      if (!sourceOnly) continue;
      fs.unlinkSync(filePath);
      removed += 1;
    } catch {
      // Leave unreadable or concurrently modified files untouched.
    }
  }
  return removed;
}

module.exports = {
  MAX_STDIN_BYTES,
  STDIN_TIMEOUT_MS,
  GIT_TIMEOUT_MS,
  GIT_MAX_BUFFER,
  SEVEN_DAYS_MS,
  ACTIVE_LOCK_MS,
  ACTIVE_STATES,
  TOKEN_PATTERN,
  CONTROL_CHARS,
  RUN_FILE_PATTERN,
  TURN_SUFFIX_PATTERN,
  isPrivateRegularFile,
  isPrivateDir,
  isUncPath,
  safeCanonical,
  readBoundedStdin,
  gitEnv,
  runGit,
  inspectGit,
  readSafeBranch,
  sha256,
  formatUuid,
  resolveRegisteredProject,
  createProjectResolver,
  openRegisteredStore,
  readExistingRun,
  nextTurnSequence,
  settleAttempt,
  pruneStaleHookRuns,
};
