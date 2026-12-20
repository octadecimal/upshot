import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { antigravityRoutingEvidence, claudeRoutingEvidence, codexCapacity, type Observation } from '../routing/index.ts';
import { arraySchema, formatValue, recordSchema } from './input.ts';
import { privateDirectory, writePrivate } from './registry.ts';

export const CAPACITY_PROVIDERS = Object.freeze(['codex', 'claude', 'antigravity', 'manual']);
export const CAPACITY_MAX_AGE_MS = 60 * 60_000;
export const CAPACITY_PRUNE_AGE_MS = 7 * 24 * 60 * 60_000;
export const SCOPE_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;

const FILE_PATTERN = /^(codex|claude|antigravity|manual)-([a-f0-9]{64})\.json$/;
const POOL_TOKEN_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const CUSTOM_WINDOW_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,47}$/;
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/;
type CapacityProvider = 'codex' | 'claude' | 'antigravity' | 'manual';
type PoolProvider = Exclude<CapacityProvider, 'manual'> | 'other';

interface PoolIdentity {
  provider: PoolProvider;
  scope?: string;
  name?: string;
  subscription?: string;
}

interface Pool {
  id: string;
  windows?: string[];
  name?: string;
  subscription?: string;
  sharedPoolId?: string;
  parentPoolId?: string;
}

type PoolRecord = Record<string, unknown> & { poolId: string };
interface MergedCapacity {
  pools: Pool[];
  observations: PoolRecord[];
  maxAgeMs: number;
  reservations?: PoolRecord[];
  usage?: PoolRecord[];
}

interface StoredCapacity extends Record<string, unknown> {
  version: 1;
  provider: string;
  scope: string;
  observedAt: number;
  maxAgeMs?: number;
  pools: unknown[];
  observations: unknown[];
}

interface ClearOptions {
  provider?: unknown;
  scope?: unknown;
  all?: boolean;
}

interface Sourced<T> {
  scopeKey: string | null;
  fromPersisted: boolean;
  value: T;
}

const isProvider = (value: unknown): value is CapacityProvider =>
  typeof value === 'string' && CAPACITY_PROVIDERS.includes(value);
const CANONICAL_WINDOWS = {
  codex: new Set(['300 min', '10080 min']),
  claude: new Set(['five_hour', 'seven_day']),
  antigravity: new Set(['five_hour', 'weekly']),
};
const ANTIGRAVITY_GROUPS = new Set(['gemini', 'claude_gpt']);

const isScope = (value: unknown): value is string => typeof value === 'string' && SCOPE_PATTERN.test(value);
const isTime = (value: unknown, now: number): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= now;

function printableLabel(value: unknown, maxLength = 80) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || value.length > maxLength || CONTROL_CHARS.test(value)) return undefined;
  return trimmed;
}

function hashScope(scope: string) {
  return createHash('sha256').update(scope).digest('hex');
}

function fileNameFor(provider: string, scope: string) {
  return `${provider}-${hashScope(scope)}.json`;
}

function assertPrivateCapacityFile(filePath: string, allowMissing = false) {
  const stat = lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat) {
    if (allowMissing) return null;
    throw new Error('Missing dashboard capacity file.');
  }
  if (!stat.isFile() || stat.nlink !== 1) {
    throw new Error('Unsafe dashboard capacity file.');
  }
  if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) {
    throw new Error('Unsafe dashboard capacity file permissions.');
  }
  return stat;
}

/** Normalize only known provider-prefix aliases while preserving opaque account/subscription segments. */
export function normalizePoolId<T>(id: T): T | string {
  if (typeof id !== 'string') return id;
  const parts = id.split(':');
  if (parts.length === 2 && (parts[0] === 'claude' || parts[0] === 'claude-code') && isScope(parts[1])) {
    return `claude-subscription:${parts[1]}`;
  }
  if (parts.length === 3 && parts[0] === 'codex' && isScope(parts[1]) && isScope(parts[2])) {
    return `codex-chatgpt:${parts[1]}:${parts[2]}`;
  }
  return id;
}

/** Derive provider, scope, and human-readable fallback labels from a canonical or aliased pool ID. */
export function describePoolIdentity(poolId: unknown): PoolIdentity {
  const canonical = normalizePoolId(poolId);
  if (typeof canonical !== 'string') return { provider: 'other' };
  const parts = canonical.split(':');
  if (parts.length === 3 && parts[0] === 'codex-chatgpt' && isScope(parts[1]) && isScope(parts[2])) {
    const scope = parts[1];
    const limitId = parts[2];
    return {
      provider: 'codex',
      scope,
      name: limitId === 'codex' ? 'Codex ChatGPT' : `Codex ChatGPT · ${limitId}`,
      subscription: 'Codex ChatGPT',
    };
  }
  if (parts.length === 2 && parts[0] === 'claude-subscription' && isScope(parts[1])) {
    return {
      provider: 'claude',
      scope: parts[1],
      name: 'Claude subscription',
      subscription: 'Claude',
    };
  }
  if (parts.length === 3 && parts[0] === 'antigravity' && isScope(parts[1]) && isScope(parts[2])) {
    const scope = parts[1];
    const group = parts[2];
    const label = group === 'gemini' ? 'Antigravity · Gemini Models'
      : group === 'claude_gpt' ? 'Antigravity · Claude & GPT'
        : `Antigravity · ${group}`;
    return {
      provider: 'antigravity',
      scope,
      name: label,
      subscription: 'Antigravity',
    };
  }
  if (parts.length === 2 && parts[0] === 'manual' && isScope(parts[1])) {
    return { provider: 'other', scope: parts[1] };
  }
  return { provider: 'other' };
}

/** Resolve a pool's display name, upgrading raw Antigravity group names and applying fallback labels. */
export function displayPoolName(poolId: string, explicitName: unknown) {
  const identity = describePoolIdentity(poolId);
  const clean = printableLabel(explicitName);
  if (!clean) return identity.name;
  if (identity.provider === 'antigravity'
    && (clean === 'Antigravity · gemini' || clean === 'Antigravity · claude_gpt')) {
    return identity.name;
  }
  return clean;
}

function sanitizePools(pools: readonly Pool[]): Pool[] {
  return pools.map(pool => {
    const id = normalizePoolId(pool.id);
    const identity = describePoolIdentity(id);
    const out: Pool = {
      id,
      windows: [...new Set((Array.isArray(pool.windows) ? pool.windows : []).filter(w => typeof w === 'string' && w.trim()))],
    };
    const name = displayPoolName(id, pool.name);
    if (name !== undefined) out.name = name;
    const subscription = printableLabel(pool.subscription) ?? identity.subscription;
    if (subscription !== undefined) out.subscription = subscription;
    return out;
  });
}

function sanitizeObservations(observations: readonly Observation[]): Observation[] {
  return observations.map(entry => {
    const out: Observation = {
      poolId: normalizePoolId(entry.poolId),
      window: entry.window,
      source: entry.source,
      observedAt: entry.observedAt,
      remaining: entry.remaining,
      unit: entry.unit,
    };
    if (entry.resetAt !== undefined && entry.resetAt !== null) out.resetAt = entry.resetAt;
    return out;
  });
}

function validateManualPool(value: unknown, topScope: unknown, observedAt: number, source: string) {
  const entry = recordSchema.safeParse(value).data;
  if (!entry) throw new Error('Invalid manual capacity pool entry.');
  let poolId;
  let targetProvider;
  let extractedScope;

  if (entry['poolId'] !== undefined) {
    if (typeof entry['poolId'] !== 'string' || !POOL_TOKEN_PATTERN.test(entry['poolId'])) {
      throw new Error('Invalid manual capacity poolId.');
    }
    poolId = normalizePoolId(entry['poolId']);
    const identity = describePoolIdentity(poolId);
    targetProvider = identity.provider;
    extractedScope = identity.scope;
    if (entry['targetProvider'] !== undefined && entry['targetProvider'] !== targetProvider) {
      throw new Error('Manual capacity targetProvider does not match poolId.');
    }
    if (targetProvider === 'antigravity') {
      const group = poolId.split(':')[2];
      if (group === undefined || !ANTIGRAVITY_GROUPS.has(group)) throw new Error('Invalid Antigravity quota group.');
    }
  } else {
    targetProvider = entry['targetProvider'];
    if (targetProvider !== 'codex' && targetProvider !== 'claude' && targetProvider !== 'antigravity' && targetProvider !== 'other') {
      throw new Error('Invalid manual capacity targetProvider.');
    }
    const localScope = entry['scope'] ?? topScope;
    if (!isScope(localScope)) throw new Error('Invalid manual capacity scope.');
    extractedScope = localScope;
    if (targetProvider === 'codex') {
      const limitId = entry['limitId'] === undefined ? 'codex' : entry['limitId'];
      if (!isScope(limitId)) throw new Error('Invalid Codex limitId.');
      poolId = `codex-chatgpt:${localScope}:${limitId}`;
    } else if (targetProvider === 'claude') {
      poolId = `claude-subscription:${localScope}`;
    } else if (targetProvider === 'antigravity') {
      const group = entry['group'];
      if (typeof group !== 'string' || !ANTIGRAVITY_GROUPS.has(group)) throw new Error('Invalid Antigravity quota group.');
      poolId = `antigravity:${localScope}:${group}`;
    } else {
      poolId = `manual:${localScope}`;
    }
  }

  const rows = arraySchema.safeParse(entry['windows']).data;
  if (!rows || rows.length === 0) {
    throw new Error('Manual capacity requires at least one window reading.');
  }
  const allowedWindows = targetProvider === 'other' ? undefined : CANONICAL_WINDOWS[targetProvider];
  const seenWindows = new Set<string>();
  const observations = [];
  for (const value of rows) {
    const row = recordSchema.safeParse(value).data;
    if (!row) throw new Error('Invalid manual capacity window entry.');
    const win = row['window'];
    if (typeof win !== 'string' || (allowedWindows ? !allowedWindows.has(win) : !CUSTOM_WINDOW_PATTERN.test(win))) {
      throw new Error(`Invalid canonical window name for ${targetProvider}: ${String(win)}`);
    }
    if (seenWindows.has(win)) throw new Error(`Duplicate manual capacity window: ${win}`);
    seenWindows.add(win);
    const { remaining } = row;
    if (typeof remaining !== 'number' || !Number.isFinite(remaining) || remaining < 0 || remaining > 100) {
      throw new Error('Manual capacity remaining must be a number between 0 and 100.');
    }
    const rawReset = row['resetsAt'] !== undefined ? row['resetsAt'] : row['resetAt'];
    let resetAt;
    if (rawReset !== undefined && rawReset !== null) {
      if (typeof rawReset !== 'number' || !Number.isSafeInteger(rawReset) || rawReset <= observedAt || rawReset > 8.64e15) {
        throw new Error('Manual capacity resetsAt must be an integer timestamp after observedAt.');
      }
      resetAt = rawReset;
    }
    observations.push({
      poolId,
      window: win,
      source,
      observedAt,
      ...(resetAt !== undefined ? { resetAt } : {}),
      remaining,
      unit: '%',
    });
  }

  const identity = describePoolIdentity(poolId);
  const pool: Pool = {
    id: poolId,
    windows: [...seenWindows],
  };
  const name = displayPoolName(poolId, entry['name']);
  if (name !== undefined) pool.name = name;
  const subscription = printableLabel(entry['subscription']) ?? identity.subscription;
  if (subscription !== undefined) pool.subscription = subscription;
  return { pool, observations, extractedScope };
}

function validateManualCapacity(value: unknown, now: number) {
  const input = recordSchema.safeParse(value).data;
  if (input?.['version'] !== 1) {
    throw new Error('Invalid manual capacity evidence.');
  }
  const { observedAt } = input;
  if (!isTime(observedAt, now)) {
    throw new Error('Invalid manual capacity observedAt.');
  }
  const source = input['source'] === undefined ? 'user' : input['source'];
  if (source !== 'telemetry' && source !== 'user') {
    throw new Error('Invalid manual capacity source.');
  }
  if (input['scope'] !== undefined && !isScope(input['scope'])) {
    throw new Error('Invalid manual capacity scope.');
  }
  const entries = arraySchema.safeParse(input['pools']).data ?? [{
      poolId: input['poolId'],
      targetProvider: input['targetProvider'],
      scope: input['scope'],
      limitId: input['limitId'],
      group: input['group'],
      name: input['name'],
      subscription: input['subscription'],
      windows: input['windows'],
    }];
  if (entries.length === 0) throw new Error('Manual capacity requires at least one pool.');

  const pools = [];
  const observations = [];
  const extractedScopes = new Set();
  for (const poolEntry of entries) {
    const validated = validateManualPool(poolEntry, input['scope'], observedAt, source);
    pools.push(validated.pool);
    observations.push(...validated.observations);
    if (validated.extractedScope) extractedScopes.add(validated.extractedScope);
  }
  const scope = input['scope'] ?? (extractedScopes.size === 1 ? [...extractedScopes][0] : undefined);
  if (!isScope(scope)) {
    throw new Error('Manual capacity requires a valid scope token.');
  }
  return {
    scope,
    observedAt,
    maxAgeMs: CAPACITY_MAX_AGE_MS,
    pools: sanitizePools(pools),
    observations: sanitizeObservations(observations),
  };
}

function validateProviderInput(provider: unknown, input: unknown, now: number) {
  if (!isProvider(provider)) {
    throw new Error(`Unsupported capacity provider: ${formatValue(provider)}.`);
  }
  if (!Number.isSafeInteger(now) || now < 0) {
    throw new RangeError('Capacity store requires a valid clock.');
  }
  if (provider === 'manual') return validateManualCapacity(input, now);
  const convert = provider === 'codex' ? codexCapacity
    : provider === 'claude' ? claudeRoutingEvidence : antigravityRoutingEvidence;
  const converted = convert(input, now);
  const record = recordSchema.safeParse(input).data;
  const scope = record?.[provider === 'antigravity' ? 'account' : 'subscription'];
  const observedAt = record?.['observedAt'];
  if (!isScope(scope) || !isTime(observedAt, now)) throw new Error('Invalid provider capacity evidence.');
  return {
    scope, observedAt, maxAgeMs: converted.maxAgeMs,
    pools: sanitizePools(converted.pools),
    observations: sanitizeObservations(converted.observations),
  };
}

function readStoredRecord(filePath: string, expectedProvider?: string, expectedHash?: string): StoredCapacity {
  assertPrivateCapacityFile(filePath, false);
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    throw new Error('Invalid persisted dashboard capacity JSON.');
  }
  const parsed = recordSchema.safeParse(value).data;
  const { version, provider, scope, observedAt, maxAgeMs } = parsed ?? {};
  const pools = arraySchema.safeParse(parsed?.['pools']).data;
  const observations = arraySchema.safeParse(parsed?.['observations']).data;
  if (version !== 1 || typeof provider !== 'string' || provider !== expectedProvider
    || !isScope(scope) || hashScope(scope) !== expectedHash
    || typeof observedAt !== 'number' || !Number.isSafeInteger(observedAt) || observedAt < 0
    || !pools || !observations) {
    throw new Error('Invalid persisted dashboard capacity record.');
  }
  return { ...parsed, version, provider, scope, observedAt, pools, observations,
    ...(typeof maxAgeMs === 'number' ? { maxAgeMs } : {}) };
}

function capacityDirectory(store: string, create = false) {
  const root = privateDirectory(store, create);
  return root && privateDirectory(join(root, 'capacity'), create);
}

function pruneExpiredFiles(dir: string, now: number, excludeFileName: string | null = null) {
  let pruned = 0;
  for (const name of readdirSync(dir).sort()) {
    if (name === excludeFileName) continue;
    const match = FILE_PATTERN.exec(name);
    if (!match) continue;
    const fullPath = join(dir, name);
    try {
      const record = readStoredRecord(fullPath, match[1], match[2]);
      if (now - record.observedAt > CAPACITY_PRUNE_AGE_MS) {
        unlinkSync(fullPath);
        pruned += 1;
      }
    } catch {
      // Skip unsafe, unreadable, or corrupt unrelated files without aborting save/clear.
    }
  }
  return pruned;
}

/** Validate, strip secrets, auto-prune >7d files, and atomically save one provider capacity record. */
export function saveCapacity(store: string, provider: string, input: unknown, now = Date.now()) {
  const validated = validateProviderInput(provider, input, now);
  const dir = capacityDirectory(store, true);
  if (!dir) throw new Error('Unsafe dashboard directory.');
  const fileName = fileNameFor(provider, validated.scope);
  const filePath = join(dir, fileName);
  assertPrivateCapacityFile(filePath, true);
  const pruned = pruneExpiredFiles(dir, now, fileName);
  const record = {
    version: 1,
    provider,
    scope: validated.scope,
    observedAt: validated.observedAt,
    maxAgeMs: validated.maxAgeMs,
    pools: validated.pools,
    observations: validated.observations,
  };
  writePrivate(filePath, JSON.stringify(record, null, 2) + '\n');
  return { ...record, pruned };
}

/** List persisted non-expired (<= 7d) capacity records without mutating disk. */
export function listCapacity(store: string, now = Date.now()) {
  const dir = capacityDirectory(store, false);
  if (!dir) return [];
  const records = [];
  for (const name of readdirSync(dir).sort()) {
    const match = FILE_PATTERN.exec(name);
    if (!match) continue;
    const fullPath = join(dir, name);
    assertPrivateCapacityFile(fullPath, false);
    let record;
    try {
      record = readStoredRecord(fullPath, match[1], match[2]);
    } catch {
      continue;
    }
    if (record.observedAt > now || now - record.observedAt > CAPACITY_PRUNE_AGE_MS) continue;
    const maxAgeMs = record.maxAgeMs !== undefined && Number.isFinite(record.maxAgeMs) && record.maxAgeMs > 0
      ? record.maxAgeMs : CAPACITY_MAX_AGE_MS;
    records.push({
      ...record,
      maxAgeMs,
      stale: now - record.observedAt >= maxAgeMs,
    });
  }
  return records.sort((a, b) => a.provider.localeCompare(b.provider) || a.scope.localeCompare(b.scope));
}

/** Read and merge all persisted non-expired (<= 7d) capacity records, or null when none exist. */
export function readPersistedCapacity(store: string, now = Date.now()) {
  const records = listCapacity(store, now);
  if (!records.length) return null;
  const merged = mergeCapacityEvidence(...records.map(record => ({ ...record, persisted: true })));
  return { ...merged, persisted: true };
}

/** Clear matching persisted capacity records and auto-prune files older than 7 days. */
export function clearCapacity(store: string, { provider, scope, all }: ClearOptions = {}, now = Date.now()) {
  if (all) {
    if (provider !== undefined || scope !== undefined) {
      throw new Error('Cannot combine --all with --provider or --scope.');
    }
  } else {
    if (provider === undefined && scope === undefined) {
      throw new Error('Specify --all, --provider, or --scope to clear capacity.');
    }
    if (provider !== undefined && !isProvider(provider)) {
      throw new Error(`Unsupported capacity provider: ${formatValue(provider)}.`);
    }
    if (scope !== undefined && !isScope(scope)) {
      throw new Error('Invalid capacity scope token.');
    }
  }
  const dir = capacityDirectory(store, false);
  if (!dir) return { cleared: 0, pruned: 0 };
  const targetHash = isScope(scope) ? hashScope(scope) : null;
  let cleared = 0;
  let pruned = 0;
  for (const name of readdirSync(dir).sort()) {
    const match = FILE_PATTERN.exec(name);
    if (!match) continue;
    const [, fileProvider, fileHash] = match;
    const fullPath = join(dir, name);
    const stat = lstatSync(fullPath, { throwIfNoEntry: false });
    if (!stat || stat.isDirectory()) continue;
    const matchesTarget = Boolean(all)
      || ((provider === undefined || fileProvider === provider)
        && (targetHash === null || fileHash === targetHash));
    if (matchesTarget) {
      unlinkSync(fullPath);
      cleared += 1;
      continue;
    }
    let record;
    try {
      record = readStoredRecord(fullPath, fileProvider, fileHash);
    } catch {
      continue;
    }
    if (fileProvider === 'manual' && record.pools.length > 0) {
      const remainingPools = record.pools.filter(pool => {
        const identity = describePoolIdentity(recordSchema.safeParse(pool).data?.['id']);
        const providerOk = provider === undefined || identity.provider === provider;
        const scopeOk = scope === undefined || identity.scope === scope;
        return !(providerOk && scopeOk);
      });
      if (remainingPools.length < record.pools.length) {
        if (remainingPools.length === 0 || now - record.observedAt > CAPACITY_PRUNE_AGE_MS) {
          unlinkSync(fullPath);
        } else {
          const keptIds = new Set(remainingPools.map(pool => normalizePoolId(recordSchema.safeParse(pool).data?.['id'])));
          const remainingObservations = record.observations.filter(obs => keptIds.has(normalizePoolId(recordSchema.safeParse(obs).data?.['poolId'])));
          writePrivate(fullPath, JSON.stringify({
            ...record,
            pools: remainingPools,
            observations: remainingObservations,
          }, null, 2) + '\n');
        }
        cleared += 1;
        continue;
      }
    }
    if (now - record.observedAt > CAPACITY_PRUNE_AGE_MS) {
      unlinkSync(fullPath);
      pruned += 1;
    }
  }
  return { cleared, pruned };
}

function scopeKeyFor(poolId: string, source: Record<string, unknown>) {
  const identity = describePoolIdentity(poolId);
  if (identity.provider !== 'other' && identity.scope) {
    return `${identity.provider}:${identity.scope}`;
  }
  if (source['provider'] && source['scope']) {
    return `${formatValue(source['provider'])}:${formatValue(source['scope'])}`;
  }
  return null;
}

/**
 * Deduplicate pools by canonical ID, combining windows and observations so capacity.mjs
 * never throws on duplicates. Later overlay sources replace earlier persisted readings
 * for the same (provider, scope).
 */
export function mergeCapacityEvidence(...sources: unknown[]): MergedCapacity {
  const poolsById = new Map<string, Sourced<Pool>>();
  let observations: Sourced<PoolRecord>[] = [];
  const reservations: PoolRecord[] = [];
  const usage: PoolRecord[] = [];
  let maxAgeMs;

  for (const value of sources) {
    const source = recordSchema.safeParse(value).data;
    if (!source) continue;
    if (typeof source['maxAgeMs'] === 'number' && Number.isFinite(source['maxAgeMs']) && source['maxAgeMs'] > 0) maxAgeMs = source['maxAgeMs'];
    const isPersisted = source['persisted'] === true;
    const isOverlay = source['overlay'] === true;
    const rawPools = (arraySchema.safeParse(source['pools']).data ?? []).map(value => recordSchema.safeParse(value).data);
    const rawObservations = (arraySchema.safeParse(source['observations']).data ?? []).map(value => recordSchema.safeParse(value).data);

    const sourceScopeKeys = new Set();
    if (source['provider'] && source['scope'] && source['provider'] !== 'manual') {
      sourceScopeKeys.add(`${formatValue(source['provider'])}:${formatValue(source['scope'])}`);
    }
    for (const pool of rawPools) {
      if (typeof pool?.['id'] !== 'string' || !pool['id']) continue;
      const key = scopeKeyFor(pool['id'], source);
      if (key) sourceScopeKeys.add(key);
    }
    for (const obs of rawObservations) {
      if (typeof obs?.['poolId'] !== 'string' || !obs['poolId']) continue;
      const key = scopeKeyFor(obs['poolId'], source);
      if (key) sourceScopeKeys.add(key);
    }

    if (sourceScopeKeys.size > 0 && (isOverlay || !isPersisted)) {
      for (const [id, entry] of poolsById.entries()) {
        if (entry.scopeKey && sourceScopeKeys.has(entry.scopeKey) && (isOverlay || entry.fromPersisted)) {
          poolsById.delete(id);
        }
      }
      observations = observations.filter(entry => !(entry.scopeKey
        && sourceScopeKeys.has(entry.scopeKey) && (isOverlay || entry.fromPersisted)));
    }

    for (const rawPool of rawPools) {
      if (typeof rawPool?.['id'] !== 'string' || !rawPool['id'].trim()) continue;
      const id = normalizePoolId(rawPool['id']);
      const identity = describePoolIdentity(id);
      const existing = poolsById.get(id);
      const incomingWindows = (arraySchema.safeParse(rawPool['windows']).data ?? []).filter((w): w is string => typeof w === 'string' && Boolean(w.trim()));
      const mergedWindows = [...new Set([...(existing?.value.windows ?? []), ...incomingWindows])];
      const pool: Pool = {
        ...(existing?.value ?? {}),
        id,
      };
      if (mergedWindows.length > 0) pool.windows = mergedWindows;
      else if (existing?.value.windows) pool.windows = existing.value.windows;
      const resolvedName = displayPoolName(id, rawPool['name']) ?? existing?.value.name ?? identity.name;
      if (resolvedName !== undefined) pool.name = resolvedName;
      const resolvedSub = printableLabel(rawPool['subscription']) ?? existing?.value.subscription ?? identity.subscription;
      if (resolvedSub !== undefined) pool.subscription = resolvedSub;
      if (typeof rawPool['sharedPoolId'] === 'string' && rawPool['sharedPoolId'].trim()) {
        pool.sharedPoolId = normalizePoolId(rawPool['sharedPoolId']);
      }
      if (typeof rawPool['parentPoolId'] === 'string' && rawPool['parentPoolId'].trim()) {
        pool.parentPoolId = normalizePoolId(rawPool['parentPoolId']);
      }
      poolsById.set(id, {
        value: pool,
        scopeKey: scopeKeyFor(id, source),
        fromPersisted: existing ? (existing.fromPersisted && isPersisted) : isPersisted,
      });
    }

    for (const obs of rawObservations) {
      if (typeof obs?.['poolId'] !== 'string' || !obs['poolId'].trim()) continue;
      const normalized = { ...obs, poolId: normalizePoolId(obs['poolId']) };
      observations.push({
        value: normalized,
        scopeKey: scopeKeyFor(normalized.poolId, source),
        fromPersisted: isPersisted,
      });
    }

    for (const [key, target] of Object.entries({ reservations, usage })) {
      for (const value of arraySchema.safeParse(source[key]).data ?? []) {
        const record = recordSchema.safeParse(value).data;
        if (typeof record?.['poolId'] === 'string') {
          target.push({ ...record, poolId: normalizePoolId(record['poolId']) });
        }
      }
    }
  }

  const seenObs = new Set();
  const dedupedObservations = [];
  for (const { value: obs } of observations) {
    const key = JSON.stringify([obs.poolId, obs['window'], obs['source'], obs['observedAt'], obs['remaining'], obs['unit'], obs['resetAt'] ?? null, obs['expiresAt'] ?? null]);
    if (seenObs.has(key)) continue;
    seenObs.add(key);
    dedupedObservations.push(obs);
  }

  const result: MergedCapacity = {
    pools: [...poolsById.values()].map(entry => entry.value),
    observations: dedupedObservations,
    maxAgeMs: maxAgeMs ?? CAPACITY_MAX_AGE_MS,
  };
  if (reservations.length > 0) result.reservations = reservations;
  if (usage.length > 0) result.usage = usage;
  return result;
}
