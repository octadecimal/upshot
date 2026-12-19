import { lstatSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import buildHashHelper from './build-hash.cjs';
import { mergeCapacityEvidence, normalizePoolId } from './capacity-store.mjs';
import { sanitizeMilestones, sanitizeOptionalEpochMs } from './observations.mjs';
import { privateDirectory, writePrivate } from './registry.mjs';

const { readDashboardBuildInfo } = buildHashHelper;
const BUILD_HASH_PATTERN = /^[a-f0-9]{16}$/;

const DEFAULT_ASSETS_DIR = fileURLToPath(new URL('../../assets/work-dashboard/', import.meta.url));
const STAGEABLE_ASSET = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(js|css)$/;
export const REQUIRED_CORE_ASSETS = Object.freeze([
  'work-boot.js',
  'work-view.js',
  'work-model.js',
  'work-view.css',
]);
const serialize = value => JSON.stringify(value).replaceAll('<', '\\u003c');

function isRegularSingleLinkInDir(realDir, fullPath) {
  const stat = lstatSync(fullPath, { throwIfNoEntry: false });
  if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) return false;
  return realpathSync(fullPath).startsWith(realDir + sep);
}

/** List regular single-link .js and .css files directly inside the dashboard asset directory. */
export function listStageableAssets(assetsDir = DEFAULT_ASSETS_DIR) {
  const realDir = realpathSync(assetsDir);
  const files = [];
  for (const name of readdirSync(assetsDir).sort()) {
    if (!STAGEABLE_ASSET.test(name)) continue;
    const fullPath = join(assetsDir, name);
    if (!isRegularSingleLinkInDir(realDir, fullPath)) continue;
    files.push(name);
  }
  return files;
}

const TOKEN = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const SLICE_REF = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*$/;
const SHA256_HEX = /^[a-f0-9]{64}$/;
const SESSION_SOURCES = new Set(['t3', 'claude-hook', 'antigravity-hook', 'codex-hook']);
const GITHUB_REPO = /^[\w-]+\/[\w.-]+$/;
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/;
const STATES = new Set(['reserved', 'pending', 'started', 'completed', 'cancelled', 'failed']);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTime = (value, now) => Number.isSafeInteger(value) && value >= 0 && value <= now;
const safeToken = value => (typeof value === 'string' && TOKEN.test(value) ? value : undefined);

function printable(value, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength || CONTROL_CHARS.test(value)) {
    return undefined;
  }
  return value;
}

function sanitizeLearning(value) {
  if (!isObject(value)) return undefined;
  const summary = printable(value.summary, 160);
  if (summary === undefined) return undefined;
  const detail = printable(value.detail, 400);
  return detail !== undefined ? { summary, detail } : { summary };
}

function sanitizeReservation(hold) {
  if (!isObject(hold) || !safeToken(hold.id) || !safeToken(hold.poolId)) return null;
  const out = { id: hold.id, poolId: normalizePoolId(hold.poolId) };
  if (typeof hold.window === 'string' && hold.window.trim() && hold.window.length <= 64 && !CONTROL_CHARS.test(hold.window)) {
    out.window = hold.window;
  }
  if (hold.amount === null || (typeof hold.amount === 'number' && Number.isFinite(hold.amount) && hold.amount >= 0)) {
    out.amount = hold.amount;
  }
  if (typeof hold.unit === 'string' && hold.unit.trim() && hold.unit.length <= 32 && !CONTROL_CHARS.test(hold.unit)) {
    out.unit = hold.unit;
  }
  if (Number.isSafeInteger(hold.expiresAt) && hold.expiresAt >= 0) out.expiresAt = hold.expiresAt;
  return out;
}

function sanitizeOverlayAssignment(record, now) {
  if (!isObject(record) || !safeToken(record.id) || !STATES.has(record.state)) return null;
  const out = { id: record.id, state: record.state };
  if (safeToken(record.attemptId)) out.attemptId = record.attemptId;
  if (record.kind === 'plan' || record.kind === 'review' || record.kind === 'session') out.kind = record.kind;
  if (out.kind === 'session' && typeof record.source === 'string' && SESSION_SOURCES.has(record.source)) {
    out.source = record.source;
  }
  if (typeof record.sessionKey === 'string' && SHA256_HEX.test(record.sessionKey)) {
    out.sessionKey = record.sessionKey;
  }
  if (typeof record.worktreeKey === 'string' && SHA256_HEX.test(record.worktreeKey)) {
    out.worktreeKey = record.worktreeKey;
  }
  if (Number.isSafeInteger(record.sequence) && record.sequence >= 0) {
    out.sequence = record.sequence;
  }
  for (const field of ['routeId', 'modelId', 'actualModelId', 'harness']) {
    if (safeToken(record[field])) out[field] = record[field];
  }
  if (typeof record.sliceRef === 'string' && SLICE_REF.test(record.sliceRef)) out.sliceRef = record.sliceRef;
  if (typeof record.title === 'string' && record.title.length <= 160 && !/[\x00-\x1f\x7f]/.test(record.title)) {
    out.title = record.title;
  }
  const subscription = printable(record.subscription, 80);
  if (subscription !== undefined) out.subscription = subscription;
  const rationale = printable(record.rationale, 400);
  if (rationale !== undefined) out.rationale = rationale;
  const learning = sanitizeLearning(record.learning);
  if (learning !== undefined) out.learning = learning;
  for (const field of ['startedAt', 'endedAt', 'prOpenedAt', 'ciGreenAt', 'observedAt', 'firstObservedAt']) {
    const ts = sanitizeOptionalEpochMs(record[field], now);
    if (ts !== undefined) out[field] = ts;
  }
  if (Array.isArray(record.poolIds)) {
    out.poolIds = record.poolIds.filter(id => safeToken(id)).map(normalizePoolId);
  }
  if (Array.isArray(record.reservations)) {
    const holds = record.reservations.map(sanitizeReservation).filter(Boolean);
    if (holds.length > 0) out.reservations = holds;
  }
  return out;
}

function sanitizeOverlayProject(project, registeredIds, now) {
  if (!isObject(project) || typeof project.id !== 'string' || !project.id) return null;
  if (registeredIds && !registeredIds.has(project.id)) return null;
  const out = { id: project.id };
  if (isTime(project.observedAt, now)) out.observedAt = project.observedAt;
  if (typeof project.assignmentsComplete === 'boolean') out.assignmentsComplete = project.assignmentsComplete;
  if (typeof project.githubRepo === 'string' && GITHUB_REPO.test(project.githubRepo)) out.githubRepo = project.githubRepo;
  if (Array.isArray(project.poolIds)) {
    out.poolIds = project.poolIds.filter(id => safeToken(id)).map(normalizePoolId);
  }
  if (isObject(project.decision)) {
    const title = printable(project.decision.title, 200);
    if (title !== undefined) {
      const detail = printable(project.decision.detail, 400);
      const checklist = Array.isArray(project.decision.checklist)
        ? project.decision.checklist.map(item => printable(item, 240)).filter(Boolean)
        : [];
      out.decision = { title, ...(detail !== undefined ? { detail } : {}), checklist };
    }
  }
  if (Array.isArray(project.assignments)) {
    out.assignments = project.assignments.map(record => sanitizeOverlayAssignment(record, now)).filter(Boolean);
  }
  if (Array.isArray(project.tasks)) {
    const tasks = [];
    for (const task of project.tasks) {
      if (!isObject(task) || !safeToken(task.id)) continue;
      const clean = { id: task.id };
      const title = printable(task.title, 160);
      if (title !== undefined) clean.title = title;
      if (typeof task.sliceRef === 'string' && SLICE_REF.test(task.sliceRef)) clean.sliceRef = task.sliceRef;
      for (const field of ['startedAt', 'endedAt', 'prOpenedAt', 'ciGreenAt']) {
        const ts = sanitizeOptionalEpochMs(task[field], now);
        if (ts !== undefined) clean[field] = ts;
      }
      const subscription = printable(task.subscription, 80);
      if (subscription !== undefined) clean.subscription = subscription;
      const rationale = printable(task.rationale, 400);
      if (rationale !== undefined) clean.rationale = rationale;
      const learning = sanitizeLearning(task.learning);
      if (learning !== undefined) clean.learning = learning;
      tasks.push(clean);
    }
    if (tasks.length > 0) out.tasks = tasks;
  }
  if (Array.isArray(project.candidates)) {
    const candidates = project.candidates
      .filter(c => isObject(c) && safeToken(c.routeId))
      .map(c => ({ routeId: c.routeId, ...(safeToken(c.harness) ? { harness: c.harness } : {}) }));
    if (candidates.length > 0) out.candidates = candidates;
  }
  if (Array.isArray(project.decisions)) {
    const decisions = project.decisions
      .filter(d => isObject(d) && safeToken(d.id))
      .map(d => {
        const clean = { id: d.id };
        if (safeToken(d.routeId)) clean.routeId = d.routeId;
        if (isObject(d.reason) && safeToken(d.reason.code)) clean.reason = { code: d.reason.code };
        return clean;
      });
    if (decisions.length > 0) out.decisions = decisions;
  }
  if (Array.isArray(project.milestones)) {
    const milestones = sanitizeMilestones(project.milestones, now);
    if (milestones.length > 0) out.milestones = milestones;
  }
  return out;
}

function sanitizeOverlayCapacity(capacity, now) {
  if (!isObject(capacity)) return undefined;
  const merged = mergeCapacityEvidence(capacity);
  const pools = merged.pools.map(pool => {
    const clean = { id: pool.id };
    if (Array.isArray(pool.windows) && pool.windows.length > 0) clean.windows = pool.windows;
    if (pool.name !== undefined) clean.name = pool.name;
    if (pool.subscription !== undefined) clean.subscription = pool.subscription;
    if (pool.sharedPoolId !== undefined) clean.sharedPoolId = pool.sharedPoolId;
    if (pool.parentPoolId !== undefined) clean.parentPoolId = pool.parentPoolId;
    return clean;
  });
  const observations = merged.observations
    .filter(obs => isObject(obs) && safeToken(obs.poolId) && typeof obs.window === 'string' && obs.window.trim())
    .map(obs => {
      const clean = {
        poolId: normalizePoolId(obs.poolId),
        window: obs.window,
        source: obs.source,
        observedAt: obs.observedAt,
        remaining: obs.remaining,
        unit: obs.unit,
      };
      if (Number.isSafeInteger(obs.resetAt)) clean.resetAt = obs.resetAt;
      if (Number.isSafeInteger(obs.expiresAt)) clean.expiresAt = obs.expiresAt;
      return clean;
    })
    .filter(obs => isTime(obs.observedAt, now));
  const out = { pools, observations, maxAgeMs: merged.maxAgeMs };
  if (Array.isArray(merged.reservations)) {
    const holds = merged.reservations.map(sanitizeReservation).filter(Boolean);
    if (holds.length > 0) out.reservations = holds;
  }
  return out;
}

export function sanitizeOverlayEvidence(overlay, entries, now = Date.now()) {
  if (!isObject(overlay)) return null;
  const registeredIds = Array.isArray(entries) ? new Set(entries.map(entry => entry.id)) : null;
  const observedAt = isTime(overlay.observedAt, now) ? overlay.observedAt : now;
  const result = { version: 1, observedAt };
  if (Array.isArray(overlay.projects)) {
    result.projects = overlay.projects
      .map(project => sanitizeOverlayProject(project, registeredIds, now))
      .filter(Boolean);
  }
  if (overlay.capacity) {
    const capacity = sanitizeOverlayCapacity(overlay.capacity, now);
    if (capacity) result.capacity = capacity;
  }
  if (Array.isArray(overlay.workspacePoolIds)) {
    const ids = [...new Set(overlay.workspacePoolIds.filter(id => safeToken(id)).map(normalizePoolId))];
    if (ids.length > 0) result.workspacePoolIds = ids;
  }
  return result;
}

export function stageDashboard(
  store,
  snapshot,
  { synthetic = false, overlay = null, entries, now = Date.now(), assetsDir = DEFAULT_ASSETS_DIR } = {},
) {
  privateDirectory(store, true);
  const session = privateDirectory(join(store, 'preview'), true);
  const content = privateDirectory(join(session, 'content'), true);
  const state = privateDirectory(join(session, 'state'), true);
  writePrivate(join(state, 'dashboard-read-only'), '1');

  const apiFlag = join(state, 'dashboard-api');
  const overlayFile = join(state, 'overlay-evidence.json');
  const stagedMetaFile = join(state, 'staged-meta.json');
  if (synthetic) {
    rmSync(apiFlag, { force: true });
    rmSync(overlayFile, { force: true });
    rmSync(stagedMetaFile, { force: true });
  } else {
    writePrivate(apiFlag, '1');
    const activeBuild = readDashboardBuildInfo();
    const stagedUpshotVersion = typeof snapshot?.upshotVersion === 'string' && snapshot.upshotVersion.trim()
      ? snapshot.upshotVersion.trim()
      : activeBuild.upshotVersion;
    const stagedBuildHash = typeof snapshot?.buildHash === 'string' && BUILD_HASH_PATTERN.test(snapshot.buildHash)
      ? snapshot.buildHash
      : activeBuild.buildHash;
    writePrivate(
      stagedMetaFile,
      JSON.stringify({ version: 1, upshotVersion: stagedUpshotVersion, buildHash: stagedBuildHash }, null, 2) + '\n',
    );
    const cleanOverlay = overlay ? sanitizeOverlayEvidence(overlay, entries, now) : null;
    if (cleanOverlay) {
      writePrivate(overlayFile, JSON.stringify(cleanOverlay, null, 2) + '\n');
    } else {
      rmSync(overlayFile, { force: true });
    }
  }

  const stageable = listStageableAssets(assetsDir);
  const stageableSet = new Set(stageable);
  for (const required of REQUIRED_CORE_ASSETS) {
    if (!stageableSet.has(required)) {
      throw new Error(`Missing or unsafe required dashboard asset: ${required}`);
    }
  }
  const realDir = realpathSync(assetsDir);
  const htmlPath = join(assetsDir, 'work.html');
  if (!isRegularSingleLinkInDir(realDir, htmlPath)) {
    throw new Error('Missing or unsafe required dashboard asset: work.html');
  }

  for (const name of stageable) {
    writePrivate(join(content, name), readFileSync(join(assetsDir, name), 'utf8'));
  }
  const page = readFileSync(htmlPath, 'utf8')
    .replace('{"projects":[],"pools":[]}', () => serialize(snapshot));
  writePrivate(join(content, 'dashboard.html'), page);
  return session;
}
