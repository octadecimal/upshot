import { parsePlans } from '../plans/plan-status.mjs';
import {
  COMMIT_OID,
  isLocalPath,
  resolveDisabledFilterConfigArgs,
  runGitBuffer,
  runGitText,
} from './plan-source.mjs';
import { canonicalPath } from './registry.mjs';

export const MAX_HISTORY_CACHE = 32;
export const MAX_HISTORY_COMMITS = 500;
export const MAX_HISTORY_BLOBS = 2000;
export const MAX_BLOB_BYTES = 1 * 1024 * 1024;
export const MAX_TOTAL_BLOB_BYTES = 16 * 1024 * 1024;
export const HISTORY_TIMEOUT_MS = 3000;
export const HISTORY_MAX_BUFFER = 16 * 1024 * 1024;

const REGULAR_BLOB_MODES = new Set(['100644', '100755']);
const ZERO_MODE = '000000';
const ZERO_OID = /^0{40,64}$/;
const RAW_ENTRY_PATTERN = /^:([0-7]{6}) ([0-7]{6}) ([0-9a-f]{40,64}) ([0-9a-f]{40,64}) ([A-Z])(\d*)$/;
const MONTH_INDEX = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

const historyCache = new Map();
const historyCacheStats = { hits: 0, misses: 0 };

export function emptyPlanHistory() {
  return { plans: new Map() };
}

export function clearPlanHistoryCache() {
  historyCache.clear();
  historyCacheStats.hits = 0;
  historyCacheStats.misses = 0;
}

export function getPlanHistoryCacheStats() {
  return {
    hits: historyCacheStats.hits,
    misses: historyCacheStats.misses,
    size: historyCache.size,
  };
}

export function prSetKey(prs) {
  if (!Array.isArray(prs) || prs.length === 0) return '';
  const nums = [...new Set(prs.filter(n => Number.isSafeInteger(n) && n > 0))].sort((a, b) => a - b);
  return nums.join(',');
}

/** Parse a plan slice's `authorizedOn` date (`"Mon D, YYYY"`) into UTC midnight ISO 8601. */
export function parseAuthorizedOnUtc(value) {
  if (typeof value !== 'string') return null;
  const match = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})$/.exec(value.trim());
  if (!match) return null;
  const month = MONTH_INDEX[match[1]];
  const day = Number(match[2]);
  const year = Number(match[3]);
  if (!Number.isInteger(day) || day < 1 || day > 31 || !Number.isInteger(year)) return null;
  const ms = Date.UTC(year, month, day, 0, 0, 0, 0);
  const date = new Date(ms);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) {
    return null;
  }
  return date.toISOString();
}

function normalizeCommitTimestamp(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const ms = Date.parse(raw.trim());
  if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) return null;
  return new Date(ms).toISOString();
}

function topLevelPlanName(path) {
  if (typeof path !== 'string' || !path.startsWith('docs/plans/')) return null;
  const rel = path.slice('docs/plans/'.length);
  if (!rel || rel.includes('/') || !rel.endsWith('.md')) return null;
  return rel;
}

/**
 * Parse NUL-delimited output from:
 * `git log -m --first-parent --format=%x1e%H%x1f%cI%x1f --raw -z --no-abbrev --no-renames ...`
 */
export function parseGitLogRawZ(buffer) {
  const text = Buffer.isBuffer(buffer) ? buffer.toString('utf8') : String(buffer ?? '');
  if (!text) return [];
  const tokens = text.split('\0');
  const commits = [];
  let current = null;

  for (let i = 0; i < tokens.length; i += 1) {
    const raw = tokens[i];
    if (!raw) continue;
    const trimmed = raw.replace(/^[\r\n]+/, '');
    if (!trimmed) continue;

    if (trimmed.startsWith('\x1e')) {
      const parts = trimmed.slice(1).split('\x1f');
      const oid = parts[0] ?? '';
      const timestamp = normalizeCommitTimestamp(parts[1] ?? '');
      if (COMMIT_OID.test(oid) && timestamp !== null) {
        current = { oid, timestamp, entries: [] };
        commits.push(current);
      } else {
        current = null;
      }
      continue;
    }

    if (trimmed.startsWith(':') && current) {
      const match = RAW_ENTRY_PATTERN.exec(trimmed);
      if (!match) continue;
      const oldMode = match[1];
      const newMode = match[2];
      const oldOid = match[3];
      const newOid = match[4];
      const status = match[5];
      const pathToken = tokens[i + 1];
      if (pathToken === undefined) break;
      i += 1;
      let targetPath = pathToken;
      if (status === 'R' || status === 'C') {
        const destToken = tokens[i + 1];
        if (destToken === undefined) break;
        i += 1;
        targetPath = destToken;
      }
      const planName = topLevelPlanName(targetPath);
      if (!planName) continue;
      current.entries.push({
        planName,
        status,
        oldMode,
        newMode,
        oldOid,
        newOid,
      });
    }
  }

  return commits;
}

function readRegularBlobs(root, uniqueOids, extraConfigArgs, gitOptions, runBufferImpl) {
  if (uniqueOids.length === 0) return new Map();
  const input = Buffer.from(uniqueOids.join('\n') + '\n', 'utf8');
  const buf = runBufferImpl(root, ['cat-file', '--batch'], input, extraConfigArgs, gitOptions);
  const blobs = new Map();
  let offset = 0;
  let totalBytes = 0;

  for (const expectedOid of uniqueOids) {
    const nl = buf.indexOf(0x0a, offset);
    if (nl < 0) return null;
    const header = buf.subarray(offset, nl).toString('utf8');
    if (header === `${expectedOid} missing` || header === `${expectedOid} ambiguous`) {
      offset = nl + 1;
      continue;
    }
    const match = /^([0-9a-f]{40,64}) (blob|tree|commit|tag) (\d+)$/.exec(header);
    if (!match || match[1] !== expectedOid) return null;
    const size = Number(match[3]);
    if (!Number.isSafeInteger(size) || size < 0) return null;
    const contentStart = nl + 1;
    const contentEnd = contentStart + size;
    if (contentEnd >= buf.length || buf[contentEnd] !== 0x0a) return null;
    if (match[2] === 'blob' && size <= MAX_BLOB_BYTES && totalBytes + size <= MAX_TOTAL_BLOB_BYTES) {
      totalBytes += size;
      blobs.set(expectedOid, buf.subarray(contentStart, contentEnd).toString('utf8'));
    }
    offset = contentEnd + 1;
  }

  if (offset !== buf.length) return null;
  return blobs;
}

function normalizeDeclaredFields(fields) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    return { parseOptions: undefined, key: '' };
  }
  const names = Object.keys(fields).sort();
  if (names.length === 0) {
    return { parseOptions: undefined, key: '' };
  }
  // Drop pattern constraints when reading historical blobs so older values still parse cleanly.
  const relaxed = Object.create(null);
  for (const name of names) {
    relaxed[name] = {};
  }
  return { parseOptions: { fields: relaxed }, key: JSON.stringify(names) };
}

function getOrCreatePlanRecord(plansMap, planName) {
  let rec = plansMap.get(planName);
  if (!rec) {
    rec = {
      createdAt: null,
      completedAt: null,
      slices: new Map(),
    };
    plansMap.set(planName, rec);
  }
  return rec;
}

function getOrCreateSliceRecord(planRec, sliceId) {
  let rec = planRec.slices.get(sliceId);
  if (!rec) {
    rec = {
      authorizedAt: null,
      startedAt: null,
      mergedByPrSet: new Map(),
    };
    planRec.slices.set(sliceId, rec);
  }
  return rec;
}

function indexSlicesById(planInfo) {
  const map = new Map();
  if (!planInfo || !Array.isArray(planInfo.slices)) return map;
  for (const slice of planInfo.slices) {
    if (!map.has(slice.id)) {
      map.set(slice.id, slice);
    }
  }
  return map;
}

function buildHistoryFromCommits(commits, blobs, parseOptions) {
  const plansMap = new Map();
  const parsedCache = new Map();

  const parseBlob = (planName, oid) => {
    const cacheKey = `${planName}\0${oid}`;
    if (parsedCache.has(cacheKey)) return parsedCache.get(cacheKey);
    const text = blobs.get(oid);
    if (typeof text !== 'string') return undefined;
    const [info] = parsePlans([{ name: planName, text }], parseOptions);
    parsedCache.set(cacheKey, info ?? null);
    return info ?? null;
  };

  // Process commits chronologically (oldest -> newest) so earliest/latest transitions are deterministic.
  for (let i = commits.length - 1; i >= 0; i -= 1) {
    const commit = commits[i];
    for (const entry of commit.entries) {
      const { planName, status, oldMode, newMode, oldOid, newOid } = entry;

      if (status === 'D') {
        const existing = plansMap.get(planName);
        if (existing) {
          existing.createdAt = null;
          existing.completedAt = null;
        }
        continue;
      }

      const isAddedRegular = status === 'A'
        && oldMode === ZERO_MODE
        && REGULAR_BLOB_MODES.has(newMode)
        && COMMIT_OID.test(newOid)
        && !ZERO_OID.test(newOid);

      const isModifiedRegular = status === 'M'
        && REGULAR_BLOB_MODES.has(oldMode)
        && REGULAR_BLOB_MODES.has(newMode)
        && COMMIT_OID.test(oldOid)
        && !ZERO_OID.test(oldOid)
        && COMMIT_OID.test(newOid)
        && !ZERO_OID.test(newOid);

      if (!isAddedRegular && !isModifiedRegular) {
        // Refuse symlinks (120000), submodules (160000), type changes, or malformed entries.
        continue;
      }

      const afterInfo = parseBlob(planName, newOid);
      if (!afterInfo) continue;

      let beforeInfo = null;
      if (isModifiedRegular) {
        const parsedBefore = parseBlob(planName, oldOid);
        if (!parsedBefore) {
          // Missing parent blob (e.g., partial clone or size cap): skip transition to avoid fabrication.
          continue;
        }
        beforeInfo = parsedBefore;
      }

      const planRec = getOrCreatePlanRecord(plansMap, planName);

      if (isAddedRegular && planRec.createdAt === null) {
        planRec.createdAt = commit.timestamp;
      }

      if (beforeInfo?.state !== 'complete' && afterInfo.state === 'complete') {
        planRec.completedAt = commit.timestamp;
      }

      const beforeSlices = indexSlicesById(beforeInfo);
      const afterSlices = indexSlicesById(afterInfo);

      for (const [sliceId, afterSlice] of afterSlices) {
        const beforeSlice = beforeSlices.get(sliceId) ?? null;
        const sliceRec = getOrCreateSliceRecord(planRec, sliceId);

        if (beforeSlice?.state !== 'authorized' && afterSlice.state === 'authorized') {
          if (sliceRec.authorizedAt === null) {
            sliceRec.authorizedAt = commit.timestamp;
          }
        }

        if (beforeSlice?.state !== 'in progress' && afterSlice.state === 'in progress') {
          if (sliceRec.startedAt === null) {
            sliceRec.startedAt = commit.timestamp;
          }
        }

        if (afterSlice.state === 'merged' && Array.isArray(afterSlice.prs) && afterSlice.prs.length > 0) {
          const afterKey = prSetKey(afterSlice.prs);
          const beforeKey = beforeSlice?.state === 'merged' ? prSetKey(beforeSlice.prs) : '';
          if (afterKey && afterKey !== beforeKey) {
            sliceRec.mergedByPrSet.set(afterKey, commit.timestamp);
          }
        }
      }
    }
  }

  return { plans: plansMap };
}

function storeInCache(key, value) {
  if (historyCache.has(key)) {
    historyCache.delete(key);
  }
  historyCache.set(key, value);
  while (historyCache.size > MAX_HISTORY_CACHE) {
    const oldestKey = historyCache.keys().next().value;
    historyCache.delete(oldestKey);
  }
}

/**
 * Derive verified plan and slice lifecycle timestamps from local first-parent Git history
 * anchored at a verified default-branch `commitOid`. Never reads commit messages, author
 * names/emails, or local paths; runs strictly offline with filters and textconv disabled.
 */
export function readPlanHistory(root, commitOid, options = {}) {
  if (!isLocalPath(root) || typeof commitOid !== 'string' || !COMMIT_OID.test(commitOid)) {
    return emptyPlanHistory();
  }

  let canonicalRoot;
  try {
    canonicalRoot = canonicalPath(root);
  } catch {
    return emptyPlanHistory();
  }
  if (!isLocalPath(canonicalRoot)) {
    return emptyPlanHistory();
  }

  const { parseOptions, key: fieldsKey } = normalizeDeclaredFields(options.fields);
  const cacheKey = fieldsKey
    ? `${canonicalRoot}::${commitOid}::${fieldsKey}`
    : `${canonicalRoot}::${commitOid}`;

  const useCache = options.bypassCache !== true
    && options.runGitTextImpl === undefined
    && options.runGitBufferImpl === undefined;

  if (useCache && historyCache.has(cacheKey)) {
    historyCacheStats.hits += 1;
    const hit = historyCache.get(cacheKey);
    historyCache.delete(cacheKey);
    historyCache.set(cacheKey, hit);
    return hit;
  }
  if (useCache) {
    historyCacheStats.misses += 1;
  }

  const runTextImpl = options.runGitTextImpl ?? runGitText;
  const runBufferImpl = options.runGitBufferImpl ?? runGitBuffer;
  const timeout = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : HISTORY_TIMEOUT_MS;
  const maxBuffer = Number.isFinite(options.maxBuffer) && options.maxBuffer > 0
    ? options.maxBuffer
    : HISTORY_MAX_BUFFER;
  const gitOptions = { timeout, maxBuffer };

  try {
    const shallow = runTextImpl(
      canonicalRoot,
      ['rev-parse', '--is-shallow-repository'],
      [],
      gitOptions,
    ).trim();
    if (shallow === 'true') {
      return emptyPlanHistory();
    }

    const filters = options.runGitTextImpl
      ? { ok: true, args: [] }
      : resolveDisabledFilterConfigArgs(canonicalRoot, gitOptions);
    if (!filters.ok) {
      return emptyPlanHistory();
    }
    const extraConfigArgs = ['-c', 'diff.external=', ...filters.args];

    const logBuffer = runBufferImpl(
      canonicalRoot,
      [
        'log',
        '-m',
        '--first-parent',
        `--max-count=${MAX_HISTORY_COMMITS}`,
        '--format=%x1e%H%x1f%cI%x1f',
        '--raw',
        '-z',
        '--no-abbrev',
        '--no-renames',
        '--no-textconv',
        '--no-ext-diff',
        commitOid,
        '--',
        ':(glob)docs/plans/*.md',
      ],
      undefined,
      extraConfigArgs,
      gitOptions,
    );

    const commits = parseGitLogRawZ(logBuffer);
    if (commits.length === 0) {
      const empty = emptyPlanHistory();
      if (useCache) storeInCache(cacheKey, empty);
      return empty;
    }

    const uniqueOids = [];
    const seenOids = new Set();
    const addBlobOid = (mode, oid) => {
      if (!REGULAR_BLOB_MODES.has(mode)) return;
      if (!COMMIT_OID.test(oid) || ZERO_OID.test(oid)) return;
      if (seenOids.has(oid) || uniqueOids.length >= MAX_HISTORY_BLOBS) return;
      seenOids.add(oid);
      uniqueOids.push(oid);
    };

    for (const commit of commits) {
      for (const entry of commit.entries) {
        if (entry.status === 'A' && entry.oldMode === ZERO_MODE) {
          addBlobOid(entry.newMode, entry.newOid);
        } else if (entry.status === 'M' && REGULAR_BLOB_MODES.has(entry.oldMode) && REGULAR_BLOB_MODES.has(entry.newMode)) {
          addBlobOid(entry.newMode, entry.newOid);
          addBlobOid(entry.oldMode, entry.oldOid);
        }
      }
    }

    const blobs = readRegularBlobs(canonicalRoot, uniqueOids, extraConfigArgs, gitOptions, runBufferImpl);
    if (!blobs) {
      return emptyPlanHistory();
    }

    const history = buildHistoryFromCommits(commits, blobs, parseOptions);
    if (useCache) storeInCache(cacheKey, history);
    return history;
  } catch {
    return emptyPlanHistory();
  }
}
