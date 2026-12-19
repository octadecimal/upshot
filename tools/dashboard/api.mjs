import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import buildHashHelper from './build-hash.cjs';
import {
  clearCapacity,
  mergeCapacityEvidence,
  readPersistedCapacity,
  saveCapacity,
} from './capacity-store.mjs';
import { compareAttempts, mergeAttempt, readObservations } from './observations.mjs';
import { canonicalPath, openRegistry, privateDirectory } from './registry.mjs';
import { buildDashboardInsights, buildDashboardSnapshot } from './snapshot.mjs';
import { DEFAULT_UI_PREFS, readUiPrefs, uiPrefsPath, validateUiPrefs, writeUiPrefs } from './ui-prefs.mjs';
import { parseRoutingPreferences } from '../routing/preferences.mjs';

const { compareSemver } = buildHashHelper;
const OVERLAY_MAX_AGE_MS = 60 * 60_000;
const REVISION_PATTERN = /^[a-f0-9]{64}$/;
const BUILD_HASH_PATTERN = /^[a-f0-9]{16}$/;
const isPosix = process.platform !== 'win32';
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

const sleepCell = new Int32Array(new SharedArrayBuffer(4));
const writeQueues = new Map();

function pauseMs(ms) {
  Atomics.wait(sleepCell, 0, 0, ms);
}

function serializeWrite(key, fn) {
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(fn);
  writeQueues.set(key, next);
  const cleanup = () => {
    if (writeQueues.get(key) === next) writeQueues.delete(key);
  };
  next.then(cleanup, cleanup);
  return next;
}

function checkAllowedKeys(obj, allowed, label) {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      throw apiError(400, `${label}: unknown or disallowed field "${key}".`, 'INVALID_INPUT');
    }
  }
}

function apiError(status, message, code = 'BAD_REQUEST', extra = {}) {
  const err = new Error(message);
  err.apiStatus = status;
  err.apiCode = code;
  err.apiExtra = extra;
  return err;
}

function isReadOnlyFsError(error) {
  const code = error?.code;
  if (code === 'EACCES' || code === 'EROFS' || code === 'EPERM') return true;
  const msg = String(error?.message ?? '');
  return /SQLITE_READONLY|readonly database|attempt to write a readonly database/i.test(msg);
}

function isUnsafePathError(error) {
  const msg = String(error?.message ?? '');
  return /unsafe|symlink|hardlink|private learning directory|regular private local dashboard file/i.test(msg);
}

const PATH_OR_ERRNO = /[A-Za-z]:\\|\\\\[^\\]+\\|(?:^|[\s'"`(])\/[^\s'"`)]+\/[^\s'"`)]+|\bE(?:NOENT|EXIST|NOTDIR|LOOP|ACCES|PERM|ROFS|ISDIR|BUSY|AGAIN|MFILE|NFILE|NOSPC|IO):/;

function isSystemError(error) {
  return typeof error?.syscall === 'string'
    || /^E[A-Z0-9_]+$/.test(String(error?.code ?? ''));
}

function sanitizeClientMessage(message, fallback) {
  if (typeof message !== 'string') return fallback;
  const trimmed = message.trim();
  if (!trimmed) return fallback;
  // Never leak local filesystem paths, errno strings, or multi-line stack traces.
  const firstLine = trimmed.split(/\r?\n/, 1)[0];
  if (PATH_OR_ERRNO.test(firstLine)) {
    return fallback;
  }
  return firstLine.slice(0, 240);
}

function mapErrorResponse(error) {
  if (error?.apiStatus) {
    return {
      status: error.apiStatus,
      body: {
        error: sanitizeClientMessage(error.message, 'Dashboard API request failed.'),
        ...(error.apiCode ? { code: error.apiCode } : {}),
        ...(error.apiExtra ?? {}),
      },
    };
  }
  if (error?.code === 'REVISION_CONFLICT') {
    return {
      status: 409,
      body: {
        error: 'Settings changed on disk since last load.',
        code: 'REVISION_CONFLICT',
        currentRevision: error.currentRevision ?? null,
      },
    };
  }
  if (isReadOnlyFsError(error)) {
    return {
      status: 503,
      body: {
        error: 'Personal local storage is read-only or unavailable in this environment.',
        code: 'READ_ONLY_STORAGE',
      },
    };
  }
  if (isUnsafePathError(error)) {
    return {
      status: 403,
      body: {
        error: 'Refused unsafe local settings path (symlinks, hardlinks, or shared permissions are not allowed).',
        code: 'UNSAFE_PATH',
      },
    };
  }
  if (isSystemError(error)) {
    return {
      status: 500,
      body: { error: 'Could not access local dashboard storage.' },
    };
  }
  if (error instanceof TypeError || error instanceof RangeError || error instanceof Error) {
    return {
      status: 400,
      body: {
        error: sanitizeClientMessage(error.message, 'Invalid dashboard API request.'),
      },
    };
  }
  return {
    status: 500,
    body: { error: 'Dashboard API request failed.' },
  };
}

function retryWindowsFs(operation) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return operation();
    } catch (error) {
      const transient = process.platform === 'win32' && (error?.code === 'EPERM' || error?.code === 'EBUSY');
      if (!transient || attempt >= 4) throw error;
      pauseMs(10 * (2 ** attempt));
    }
  }
}

function verifyDashboardStore(sessionDir, home = homedir()) {
  if (typeof sessionDir !== 'string' || !sessionDir) {
    throw apiError(403, 'Dashboard session directory is missing.', 'UNSAFE_STORE');
  }
  let canonicalHome;
  let expectedStore;
  let canonicalSession;
  try {
    canonicalHome = canonicalPath(home);
    expectedStore = join(canonicalHome, '.upshot-dashboard');
    const resolvedSession = resolve(sessionDir);
    const parentStat = lstatSync(dirname(resolvedSession), { throwIfNoEntry: false });
    const sessionStat = lstatSync(resolvedSession, { throwIfNoEntry: false });
    if (!parentStat || !parentStat.isDirectory() || !sessionStat || !sessionStat.isDirectory()) {
      throw apiError(403, 'Dashboard store path is not authorized.', 'UNSAFE_STORE');
    }
    const storeDir = privateDirectory(expectedStore, false);
    if (!storeDir) {
      throw apiError(403, 'Dashboard store path is not authorized.', 'UNSAFE_STORE');
    }
    const canonicalStore = canonicalPath(storeDir);
    canonicalSession = canonicalPath(resolvedSession);
    if (dirname(canonicalSession) !== canonicalStore) {
      throw apiError(403, 'Dashboard store path is not authorized.', 'UNSAFE_STORE');
    }
    return { home: canonicalHome, store: canonicalStore, sessionDir: canonicalSession };
  } catch (error) {
    if (error?.apiStatus) throw error;
    throw apiError(403, 'Dashboard store path is not authorized.', 'UNSAFE_STORE');
  }
}

function readStagedMeta(sessionDir) {
  const filePath = join(sessionDir, 'state', 'staged-meta.json');
  const stat = lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) return null;
  if (isPosix && (stat.mode & 0o077) !== 0) return null;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
  if (!isObject(parsed) || parsed.version !== 1) return null;
  const upshotVersion = typeof parsed.upshotVersion === 'string' && parsed.upshotVersion.trim()
    ? parsed.upshotVersion.trim()
    : null;
  const buildHash = typeof parsed.buildHash === 'string' && BUILD_HASH_PATTERN.test(parsed.buildHash)
    ? parsed.buildHash
    : null;
  if (!upshotVersion || !buildHash) return null;
  return { upshotVersion, buildHash };
}

function readOverlayEvidence(sessionDir, now) {
  const filePath = join(sessionDir, 'state', 'overlay-evidence.json');
  const stat = lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat || !stat.isFile() || stat.nlink !== 1) return null;
  if (isPosix && (stat.mode & 0o077) !== 0) return null;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
  if (!isObject(parsed) || parsed.version !== 1) return null;
  if (!Number.isSafeInteger(parsed.observedAt) || parsed.observedAt > now) return null;
  if (now - parsed.observedAt >= OVERLAY_MAX_AGE_MS) return null;
  return parsed;
}

function mergeProjectEvidence(storeProj, overlayProj) {
  if (!storeProj) return overlayProj;
  if (!overlayProj) return storeProj;

  const attempts = new Map();
  const overlayAssignments = Array.isArray(overlayProj.assignments) ? overlayProj.assignments : [];
  for (const record of overlayAssignments) {
    if (!isObject(record) || typeof record.id !== 'string' || !record.id) continue;
    const key = typeof record.attemptId === 'string' && record.attemptId ? record.attemptId : record.id;
    const observedAt = Number.isSafeInteger(record.observedAt) ? record.observedAt : overlayProj.observedAt;
    const firstObservedAt = Number.isSafeInteger(record.firstObservedAt) ? record.firstObservedAt : observedAt;
    attempts.set(key, { ...record, attemptId: key, observedAt, firstObservedAt });
  }

  const storeAssignments = Array.isArray(storeProj.assignments) ? storeProj.assignments : [];
  for (const record of storeAssignments) {
    if (!isObject(record) || typeof record.id !== 'string' || !record.id) continue;
    const key = typeof record.attemptId === 'string' && record.attemptId ? record.attemptId : record.id;
    const existing = attempts.get(key);
    if (existing && existing.id === record.id) {
      mergeAttempt(attempts, { ...record, attemptId: key });
    } else if (!existing) {
      attempts.set(key, { ...record, attemptId: key });
    }
  }

  const assignments = [...attempts.values()].sort(compareAttempts);
  const observedAt = Math.max(overlayProj.observedAt ?? 0, storeProj.observedAt ?? 0);
  const assignmentsComplete = storeProj.assignmentsComplete === false || overlayProj.assignmentsComplete === false
    ? false : overlayProj.assignmentsComplete;

  return {
    ...overlayProj,
    id: storeProj.id,
    observedAt,
    assignments,
    ...(assignmentsComplete !== undefined ? { assignmentsComplete } : {}),
  };
}

function validateExpectedRevision(value) {
  if (value === null) return null;
  if (typeof value === 'string' && REVISION_PATTERN.test(value)) return value;
  throw apiError(400, 'expectedRevision must be a 64-character SHA-256 hex digest or null.');
}

function assertSafeRoutingPaths(home, createDir = false) {
  const dir = join(home, '.upshot-routing');
  let dirStat = lstatSync(dir, { throwIfNoEntry: false });
  if (!dirStat && createDir) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (isPosix) {
      chmodSync(dir, 0o700);
    }
    dirStat = lstatSync(dir, { throwIfNoEntry: false });
  }
  if (dirStat && !dirStat.isDirectory()) {
    throw apiError(403, 'Refused unsafe personal routing directory (symlinks are not allowed).', 'UNSAFE_PATH');
  }
  if (dirStat && createDir && isPosix && (dirStat.mode & 0o077) !== 0) {
    chmodSync(dir, 0o700);
    dirStat = lstatSync(dir, { throwIfNoEntry: false });
    if (!dirStat || !dirStat.isDirectory() || (dirStat.mode & 0o077) !== 0) {
      throw apiError(403, 'Refused unsafe personal routing directory permissions.', 'UNSAFE_PATH');
    }
  }
  const filePath = join(dir, 'preferences.json');
  const fileStat = dirStat ? lstatSync(filePath, { throwIfNoEntry: false }) : null;
  if (fileStat && (!fileStat.isFile() || fileStat.nlink !== 1)) {
    throw apiError(403, 'Refused unsafe personal routing preferences file (symlinks and hardlinks are not allowed).', 'UNSAFE_PATH');
  }
  return { dir, filePath, dirStat, fileStat };
}

function writeAtomicPrivateFile(dir, filePath, content, writeFileImpl = writeFileSync) {
  const pending = `${filePath}.${randomUUID()}.tmp`;
  try {
    writeFileImpl(pending, content, { mode: 0o600, flag: 'wx' });
    if (isPosix) {
      chmodSync(pending, 0o600);
      const pendingStat = lstatSync(pending, { throwIfNoEntry: false });
      if (!pendingStat || !pendingStat.isFile() || pendingStat.nlink !== 1 || (pendingStat.mode & 0o077) !== 0) {
        throw apiError(403, 'Refused unsafe personal routing preferences file permissions.', 'UNSAFE_PATH');
      }
    }
    retryWindowsFs(() => renameSync(pending, filePath));
  } finally {
    rmSync(pending, { force: true });
  }
}

async function handleGetSnapshot({ store, home, sessionDir }, searchParams, now, serverBuildInfo) {
  const registry = openRegistry(home);
  const entries = registry.list();
  let selectedProjectId;
  if (searchParams && searchParams.has('project')) {
    const requested = searchParams.get('project');
    const matched = entries.find(entry => entry.id === requested);
    if (!matched) {
      throw apiError(400, 'Invalid or unregistered project ID.');
    }
    selectedProjectId = matched.id;
  }

  const storeEvidence = readObservations(store, entries, now);
  const overlay = readOverlayEvidence(sessionDir, now);

  const storeById = new Map((storeEvidence.projects ?? []).map(p => [p.id, p]));
  const overlayById = new Map((overlay?.projects ?? []).map(p => [p.id, p]));
  const mergedProjects = entries
    .map(entry => mergeProjectEvidence(storeById.get(entry.id), overlayById.get(entry.id)))
    .filter(Boolean);

  const evidence = { version: 1, projects: mergedProjects };

  let persisted = null;
  try {
    persisted = readPersistedCapacity(store, now);
  } catch {
    persisted = null;
  }
  const overlayCap = overlay?.capacity ? { ...overlay.capacity, overlay: true } : null;
  if (persisted || overlayCap) {
    const mergedCap = mergeCapacityEvidence(persisted, overlayCap);
    evidence.capacity = mergedCap;
    const mergedIds = new Set(mergedCap.pools.map(pool => pool.id));
    const extraPools = [
      ...(persisted ? persisted.pools.map(pool => pool.id).filter(id => mergedIds.has(id)) : []),
      ...(Array.isArray(overlay?.workspacePoolIds)
        ? overlay.workspacePoolIds.filter(id => typeof id === 'string' && mergedIds.has(id))
        : []),
    ];
    if (extraPools.length > 0) {
      evidence.workspacePoolIds = [...new Set(extraPools)];
    }
  }

  const snapshot = buildDashboardSnapshot(entries, evidence, selectedProjectId, now);
  const insights = await buildDashboardInsights(entries, home, now);

  let uiPrefs = { ...DEFAULT_UI_PREFS };
  let uiPrefsRevision = null;
  let uiPrefsError;
  try {
    const read = readUiPrefs(store);
    uiPrefs = read.prefs;
    uiPrefsRevision = read.revision;
  } catch (error) {
    uiPrefsError = sanitizeClientMessage(error?.message, 'Could not read dashboard UI preferences.');
  }

  const serverVersion = typeof serverBuildInfo?.upshotVersion === 'string' && serverBuildInfo.upshotVersion.trim()
    ? serverBuildInfo.upshotVersion.trim()
    : (snapshot.upshotVersion ?? null);
  const serverHash = typeof serverBuildInfo?.buildHash === 'string' && BUILD_HASH_PATTERN.test(serverBuildInfo.buildHash)
    ? serverBuildInfo.buildHash
    : (snapshot.buildHash ?? null);

  let stagedDiff = null;
  let stagedBehindServer = false;
  const staged = readStagedMeta(sessionDir);
  if (staged && serverVersion && serverHash) {
    const cmp = compareSemver(staged.upshotVersion, serverVersion);
    if (cmp !== null && cmp < 0) {
      stagedBehindServer = true;
    } else if (cmp !== null && cmp >= 0 && (staged.upshotVersion !== serverVersion || staged.buildHash !== serverHash)) {
      stagedDiff = staged;
    }
  }

  return {
    status: 200,
    body: {
      ...snapshot,
      ...(serverVersion ? { upshotVersion: serverVersion } : {}),
      ...(serverHash ? { buildHash: serverHash } : {}),
      ...(stagedDiff ? {
        stagedUpshotVersion: stagedDiff.upshotVersion,
        stagedBuildHash: stagedDiff.buildHash,
      } : {}),
      ...(stagedBehindServer ? { stagedBehindServer: true } : {}),
      insights,
      uiPrefs,
      uiPrefsRevision,
      ...(uiPrefsError ? { uiPrefsError } : {}),
    },
  };
}

async function handlePostSettings({ store, home }, body, writeFileImpl) {
  if (!isObject(body)) throw apiError(400, 'Settings payload must be a JSON object.');
  const { target } = body;

  if (target === 'routing') {
    checkAllowedKeys(body, new Set(['target', 'action', 'payload', 'expectedRevision']), 'routing settings');
    const { action, payload } = body;
    if (!['validate', 'save', 'clear'].includes(action)) {
      throw apiError(400, 'Routing settings action must be "validate", "save", or "clear".');
    }

    if (action === 'validate') {
      const parsed = parseRoutingPreferences(payload, 'personal');
      const { filePath, fileStat } = assertSafeRoutingPaths(home, false);
      const revision = fileStat ? sha256(readFileSync(filePath)) : null;
      return { status: 200, body: { ok: true, valid: true, target: 'routing', preferences: parsed, revision } };
    }

    const expectedRevision = validateExpectedRevision(body.expectedRevision);
    const lockKey = `routing:${home}`;

    return serializeWrite(lockKey, () => {
      if (action === 'clear') {
        const { filePath, fileStat } = assertSafeRoutingPaths(home, false);
        const currentRevision = fileStat ? sha256(readFileSync(filePath)) : null;
        if (currentRevision !== expectedRevision) {
          throw apiError(409, 'Personal routing preferences changed on disk since last load.', 'REVISION_CONFLICT', {
            currentRevision,
          });
        }
        if (fileStat) {
          retryWindowsFs(() => unlinkSync(filePath));
        }
        return {
          status: 200,
          body: { ok: true, target: 'routing', action: 'clear', cleared: Boolean(fileStat), revision: null },
        };
      }

      // action === 'save'
      const parsed = parseRoutingPreferences(payload, 'personal');
      const { dir, filePath, fileStat } = assertSafeRoutingPaths(home, true);
      const currentRevision = fileStat ? sha256(readFileSync(filePath)) : null;
      if (currentRevision !== expectedRevision) {
        throw apiError(409, 'Personal routing preferences changed on disk since last load.', 'REVISION_CONFLICT', {
          currentRevision,
        });
      }
      const normalizedRaw = { ...payload, version: 1 };
      const serialized = JSON.stringify(normalizedRaw, null, 2) + '\n';
      // Guarantee round-trip validity with readRoutingPreferences().
      parseRoutingPreferences(JSON.parse(serialized), 'personal');
      writeAtomicPrivateFile(dir, filePath, serialized, writeFileImpl);
      const revision = sha256(Buffer.from(serialized, 'utf8'));
      return {
        status: 200,
        body: {
          ok: true,
          target: 'routing',
          action: 'save',
          preferences: parsed,
          raw: JSON.parse(serialized),
          revision,
        },
      };
    });
  }

  if (target === 'ui-prefs') {
    checkAllowedKeys(body, new Set(['target', 'action', 'payload', 'expectedRevision']), 'ui-prefs settings');
    const action = body.action === undefined ? 'save' : body.action;
    if (action !== 'save' && action !== 'validate') {
      throw apiError(400, 'UI preferences action must be "save" or "validate".');
    }
    if (action === 'validate') {
      const prefs = validateUiPrefs(body.payload);
      return { status: 200, body: { ok: true, valid: true, target: 'ui-prefs', prefs } };
    }
    const expectedRevision = validateExpectedRevision(body.expectedRevision);
    const lockKey = `ui-prefs:${uiPrefsPath(store)}`;
    return serializeWrite(lockKey, () => {
      const result = writeUiPrefs(store, body.payload, expectedRevision);
      return {
        status: 200,
        body: { ok: true, target: 'ui-prefs', prefs: result.prefs, revision: result.revision },
      };
    });
  }

  throw apiError(400, 'Settings target must be "routing" or "ui-prefs".');
}

async function handlePostLearning({ home }, body) {
  if (!isObject(body)) throw apiError(400, 'Learning payload must be a JSON object.');
  const { action } = body;
  const lockKey = `learning:${home}`;

  if (action === 'set-enabled') {
    checkAllowedKeys(body, new Set(['action', 'enabled']), 'learning set-enabled');
    if (typeof body.enabled !== 'boolean') {
      throw apiError(400, 'Learning set-enabled requires a boolean enabled field.');
    }
    return serializeWrite(lockKey, async () => {
      const { openLearningStore } = await import('../routing/learning.mjs');
      openLearningStore(home).setEnabled(body.enabled);
      return { status: 200, body: { ok: true, action: 'set-enabled', enabled: body.enabled } };
    });
  }

  if (action === 'forget-project') {
    checkAllowedKeys(body, new Set(['action', 'projectId']), 'learning forget-project');
    if (typeof body.projectId !== 'string' || !body.projectId) {
      throw apiError(400, 'Learning forget-project requires an opaque projectId.');
    }
    return serializeWrite(lockKey, async () => {
      const { openLearningStore } = await import('../routing/learning.mjs');
      const deleted = openLearningStore(home).forgetProject(body.projectId);
      return { status: 200, body: { ok: true, action: 'forget-project', projectId: body.projectId, deleted } };
    });
  }

  if (action === 'reset') {
    checkAllowedKeys(body, new Set(['action', 'confirm']), 'learning reset');
    if (body.confirm !== true) {
      throw apiError(400, 'Learning reset requires confirm: true.');
    }
    return serializeWrite(lockKey, async () => {
      const { openLearningStore } = await import('../routing/learning.mjs');
      const deleted = openLearningStore(home).reset();
      return { status: 200, body: { ok: true, action: 'reset', deleted } };
    });
  }

  throw apiError(400, 'Learning action must be "set-enabled", "forget-project", or "reset".');
}

async function handlePostCapacity({ store }, body, now) {
  if (!isObject(body)) throw apiError(400, 'Capacity payload must be a JSON object.');
  const { action } = body;
  const lockKey = `capacity:${store}`;

  if (action === 'save') {
    checkAllowedKeys(body, new Set(['action', 'provider', 'reading', 'payload']), 'capacity save');
    if (body.reading !== undefined && body.payload !== undefined) {
      throw apiError(400, 'Specify either reading or payload, not both.');
    }
    const reading = body.reading !== undefined ? body.reading : body.payload;
    if (typeof body.provider !== 'string' || !isObject(reading)) {
      throw apiError(400, 'Capacity save requires provider and reading object.');
    }
    return serializeWrite(lockKey, () => {
      const record = saveCapacity(store, body.provider, reading, now);
      return { status: 200, body: { ok: true, action: 'save', record } };
    });
  }

  if (action === 'clear') {
    checkAllowedKeys(body, new Set(['action', 'provider', 'scope', 'all']), 'capacity clear');
    if (body.all !== undefined && typeof body.all !== 'boolean') {
      throw apiError(400, 'Capacity clear field "all" must be a boolean.');
    }
    if (body.provider !== undefined && typeof body.provider !== 'string') {
      throw apiError(400, 'Capacity clear field "provider" must be a string.');
    }
    if (body.scope !== undefined && typeof body.scope !== 'string') {
      throw apiError(400, 'Capacity clear field "scope" must be a string.');
    }
    return serializeWrite(lockKey, () => {
      const result = clearCapacity(store, {
        provider: body.provider,
        scope: body.scope,
        all: body.all === true,
      }, now);
      return { status: 200, body: { ok: true, action: 'clear', cleared: result.cleared, pruned: result.pruned } };
    });
  }

  throw apiError(400, 'Capacity action must be "save" or "clear".');
}

/**
 * Handle one authenticated loopback dashboard API request without owning any socket or HTTP server.
 * Returns `{ status, body, headers? }` with sanitized JSON payloads only.
 */
export async function handleDashboardApiRequest({
  method,
  pathname,
  searchParams,
  body,
  sessionDir,
  home = homedir(),
  now = Date.now(),
  writeFileImpl,
  serverBuildInfo,
}) {
  try {
    const context = verifyDashboardStore(sessionDir, home);
    if (pathname === '/api/snapshot') {
      if (method !== 'GET') {
        return { status: 405, headers: { Allow: 'GET' }, body: { error: 'Method not allowed.' } };
      }
      return await handleGetSnapshot(context, searchParams, now, serverBuildInfo);
    }
    if (pathname === '/api/settings') {
      if (method !== 'POST') {
        return { status: 405, headers: { Allow: 'POST' }, body: { error: 'Method not allowed.' } };
      }
      return await handlePostSettings(context, body, writeFileImpl);
    }
    if (pathname === '/api/learning') {
      if (method !== 'POST') {
        return { status: 405, headers: { Allow: 'POST' }, body: { error: 'Method not allowed.' } };
      }
      return await handlePostLearning(context, body);
    }
    if (pathname === '/api/capacity') {
      if (method !== 'POST') {
        return { status: 405, headers: { Allow: 'POST' }, body: { error: 'Method not allowed.' } };
      }
      return await handlePostCapacity(context, body, now);
    }
    return { status: 404, body: { error: 'Not found.' } };
  } catch (error) {
    return mapErrorResponse(error);
  }
}
