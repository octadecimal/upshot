import { arraySchema, formatValue } from './input.ts';
import { parsePlans, type PlanInfo, type PlanOptions, type PlanSlice } from '../plan-tools/index.ts';
import {
  COMMIT_OID,
  isLocalPath,
  resolveDisabledFilterConfigArgs,
} from './plan-source.ts';
import { runGitBuffer, runGitText, type GitOptions } from '../programs/index.ts';
import { canonicalPath } from './registry.ts';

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
const MONTH_INDEX: Readonly<Record<string, number>> = {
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

export interface SliceHistory {
  authorizedAt: string | null;
  startedAt: string | null;
  mergedByPrSet: Map<string, string>;
}

export interface PlanHistory {
  createdAt: string | null;
  completedAt: string | null;
  anchorState: PlanInfo['state'] | null;
  anchorAllMergedAt: string | null;
  slices: Map<string, SliceHistory>;
}

export interface History {
  plans: Map<string, PlanHistory>;
}

interface LogEntry {
  planName: string;
  status: string;
  oldMode: string;
  newMode: string;
  oldOid: string;
  newOid: string;
}

interface LogCommit {
  oid: string;
  timestamp: string;
  entries: LogEntry[];
}

interface DeletedPlan {
  entry: LogEntry;
  planRec: PlanHistory | null;
  beforeInfo: PlanInfo | null;
  matched: boolean;
}

interface HistoryOptions {
  fields?: unknown;
  bypassCache?: boolean;
  runGitTextImpl?: typeof runGitText;
  runGitBufferImpl?: typeof runGitBuffer;
  timeoutMs?: number;
  maxBuffer?: number;
}

const historyCache = new Map<string, History>();
const historyCacheStats = { hits: 0, misses: 0 };

export function emptyPlanHistory(): History {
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

export function prSetKey(prs: unknown) {
  const values = arraySchema.safeParse(prs).data;
  if (!values || values.length === 0) return '';
  const nums = [...new Set(values.filter((n): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n > 0))].sort((a, b) => a - b);
  return nums.join(',');
}

/** Parse a plan slice's `authorizedOn` date (`"Mon D, YYYY"`) into UTC midnight ISO 8601. */
export function parseAuthorizedOnUtc(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})$/.exec(value.trim());
  if (!match) return null;
  const month = MONTH_INDEX[match[1] ?? ''];
  if (month === undefined) return null;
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

function normalizeCommitTimestamp(raw: unknown) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const ms = Date.parse(raw.trim());
  if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) return null;
  return new Date(ms).toISOString();
}

function latestIso(values: readonly unknown[]) {
  let bestMs = -Infinity;
  let bestIso = null;
  for (const value of values) {
    if (typeof value !== 'string' || !value) continue;
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) continue;
    if (ms > bestMs) {
      bestMs = ms;
      bestIso = new Date(ms).toISOString();
    }
  }
  return bestIso;
}

function extractH1Title(text: unknown) {
  if (typeof text !== 'string' || !text) return '';
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('# ')) return line.slice(2).trim();
  }
  return '';
}

function topLevelPlanName(path: unknown) {
  if (typeof path !== 'string' || !path.startsWith('docs/plans/')) return null;
  const rel = path.slice('docs/plans/'.length);
  if (!rel || rel.includes('/') || !rel.endsWith('.md')) return null;
  return rel;
}

/**
 * Parse NUL-delimited output from:
 * `git log -m --first-parent --format=%x1e%H%x1f%cI%x1f --raw -z --no-abbrev --no-renames ...`
 */
export function parseGitLogRawZ(buffer: unknown): LogCommit[] {
  const text = Buffer.isBuffer(buffer) ? buffer.toString('utf8') : formatValue(buffer ?? '');
  if (!text) return [];
  const tokens = text.split('\0');
  const commits = [];
  let current: LogCommit | null = null;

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
      const [, oldMode, newMode, oldOid, newOid, status] = match;
      if (!oldMode || !newMode || !oldOid || !newOid || !status) continue;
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

function readRegularBlobs(root: string, uniqueOids: string[], extraConfigArgs: string[], gitOptions: GitOptions, runBufferImpl: typeof runGitBuffer): Map<string, string> | null {
  if (uniqueOids.length === 0) return new Map();
  const input = Buffer.from(uniqueOids.join('\n') + '\n', 'utf8');
  const buf = runBufferImpl(root, ['cat-file', '--batch'], input, extraConfigArgs, gitOptions);
  const blobs = new Map<string, string>();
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
    if (match?.[1] !== expectedOid) return null;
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

function normalizeDeclaredFields(fields: unknown): { parseOptions: PlanOptions | undefined; key: string } {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    return { parseOptions: undefined, key: '' };
  }
  const names = Object.keys(fields).sort();
  if (names.length === 0) {
    return { parseOptions: undefined, key: '' };
  }
  // Drop pattern constraints when reading historical blobs so older values still parse cleanly.
  const relaxed = Object.fromEntries(names.map(name => [name, {}]));
  return { parseOptions: { fields: relaxed }, key: JSON.stringify(names) };
}

function getOrCreatePlanRecord(plansMap: Map<string, PlanHistory>, planName: string) {
  let rec = plansMap.get(planName);
  if (!rec) {
    rec = {
      createdAt: null,
      completedAt: null,
      anchorState: null,
      anchorAllMergedAt: null,
      slices: new Map(),
    };
    plansMap.set(planName, rec);
  }
  return rec;
}

function getOrCreateSliceRecord(planRec: PlanHistory, sliceId: string) {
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

function indexSlicesById(planInfo: PlanInfo | null) {
  const map = new Map<string, PlanSlice>();
  if (!planInfo || !Array.isArray(planInfo.slices)) return map;
  for (const slice of planInfo.slices) {
    if (!map.has(slice.id)) {
      map.set(slice.id, slice);
    }
  }
  return map;
}

function invalidateAnchorCompletion(plansMap: Map<string, PlanHistory>, planName: string) {
  const existing = plansMap.get(planName);
  if (!existing) return;
  existing.completedAt = null;
  existing.anchorState = null;
  existing.anchorAllMergedAt = null;
}

function computeAnchorAllMergedAt(afterInfo: PlanInfo, afterSlices: Map<string, PlanSlice>, planRec: PlanHistory) {
  if (afterInfo.state === 'superseded') return null;
  const afterSliceList = [...afterSlices.values()];
  const mergedSlices = afterSliceList.filter(slice => slice.state === 'merged');
  if (mergedSlices.length === 0) return null;
  const activeOrMerged = afterSliceList.filter(
    slice => slice.state !== 'not kept' && slice.state !== 'superseded',
  );
  if (activeOrMerged.length !== mergedSlices.length) return null;
  const mergedTimes = [];
  for (const slice of mergedSlices) {
    const validPrs = Array.isArray(slice.prs)
      ? slice.prs.filter(n => Number.isSafeInteger(n) && n > 0)
      : [];
    const key = prSetKey(validPrs);
    const mergedAt = key ? (planRec.slices.get(slice.id)?.mergedByPrSet.get(key) ?? null) : null;
    if (!mergedAt) return null;
    mergedTimes.push(mergedAt);
  }
  return latestIso(mergedTimes);
}

function slicesOverlapForRename(beforeSlice: PlanSlice, afterSlice: PlanSlice) {
  if (beforeSlice.heading === afterSlice.heading) return true;
  if (beforeSlice.state === 'merged' && afterSlice.state === 'merged'
    && Array.isArray(beforeSlice.prs) && Array.isArray(afterSlice.prs)) {
    const beforePrs = new Set(beforeSlice.prs.filter(n => Number.isSafeInteger(n) && n > 0));
    if (beforePrs.size > 0 && afterSlice.prs.some(n => beforePrs.has(n))) {
      return true;
    }
  }
  return false;
}

function findRenamedSource(addEntry: LogEntry, afterInfo: PlanInfo, deletedInCommit: DeletedPlan[], blobs: Map<string, string>) {
  for (const candidate of deletedInCommit) {
    if (candidate.matched) continue;
    if (candidate.entry.oldOid === addEntry.newOid) {
      candidate.matched = true;
      return candidate;
    }
  }

  const afterSlices = indexSlicesById(afterInfo);
  const afterTitle = extractH1Title(blobs.get(addEntry.newOid));
  let best: DeletedPlan | null = null;
  let bestScore = -1;
  let bestTitleMatch = false;

  for (const candidate of deletedInCommit) {
    if (candidate.matched || !candidate.beforeInfo) continue;
    const beforeSlices = indexSlicesById(candidate.beforeInfo);
    const beforeTitle = extractH1Title(blobs.get(candidate.entry.oldOid));
    const sameH1 = Boolean(beforeTitle && afterTitle && beforeTitle === afterTitle);

    let matchedSlices = 0;
    for (const [sliceId, afterSlice] of afterSlices) {
      const beforeSlice = beforeSlices.get(sliceId);
      if (beforeSlice && slicesOverlapForRename(beforeSlice, afterSlice)) {
        matchedSlices += 1;
      }
    }

    const minSlices = Math.min(beforeSlices.size, afterSlices.size);
    const qualifies = minSlices > 0
      ? matchedSlices > 0 && matchedSlices >= Math.ceil(minSlices / 2)
      : beforeSlices.size === 0 && afterSlices.size === 0 && sameH1;
    if (!qualifies) continue;

    if (matchedSlices > bestScore || (matchedSlices === bestScore && sameH1 && !bestTitleMatch)) {
      best = candidate;
      bestScore = matchedSlices;
      bestTitleMatch = sameH1;
    }
  }

  if (best) {
    best.matched = true;
  }
  return best;
}

function applyPlanTransition(planRec: PlanHistory, beforeInfo: PlanInfo | null, afterInfo: PlanInfo, commitTimestamp: string, isAdded: boolean) {
  if (isAdded && planRec.createdAt === null) {
    planRec.createdAt = commitTimestamp;
  }

  if (afterInfo.state === 'complete') {
    if (beforeInfo?.state !== 'complete') {
      planRec.completedAt = commitTimestamp;
    }
  } else {
    planRec.completedAt = null;
  }
  planRec.anchorState = afterInfo.state ?? null;

  const beforeSlices = indexSlicesById(beforeInfo);
  const afterSlices = indexSlicesById(afterInfo);

  for (const [sliceId, afterSlice] of afterSlices) {
    const beforeSlice = beforeSlices.get(sliceId) ?? null;
    const sliceRec = getOrCreateSliceRecord(planRec, sliceId);

    if (beforeSlice?.state !== 'authorized' && afterSlice.state === 'authorized') {
      sliceRec.authorizedAt ??= commitTimestamp;
    }

    if (beforeSlice?.state !== 'in progress' && afterSlice.state === 'in progress') {
      sliceRec.startedAt ??= commitTimestamp;
    }

    if (afterSlice.state === 'merged' && Array.isArray(afterSlice.prs) && afterSlice.prs.length > 0) {
      const afterKey = prSetKey(afterSlice.prs);
      const beforeKey = beforeSlice?.state === 'merged' ? prSetKey(beforeSlice.prs) : '';
      if (afterKey && afterKey !== beforeKey) {
        // Preserve earlier mergedAt when the same PR set reappears after a malformed/missing parse.
        if (beforeSlice !== null || !sliceRec.mergedByPrSet.has(afterKey)) {
          sliceRec.mergedByPrSet.set(afterKey, commitTimestamp);
        }
      }
    }
  }

  planRec.anchorAllMergedAt = computeAnchorAllMergedAt(afterInfo, afterSlices, planRec);
}

function buildHistoryFromCommits(commits: LogCommit[], blobs: Map<string, string>, parseOptions: PlanOptions | undefined): History {
  const plansMap = new Map<string, PlanHistory>();
  const parsedCache = new Map<string, PlanInfo | null>();

  const parseBlob = (planName: string, oid: string) => {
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
    if (!commit) continue;
    const deleteEntries = [];
    const addEntries = [];
    const otherEntries = [];

    for (const entry of commit.entries) {
      const { status, oldMode, newMode, newOid } = entry;
      if (status === 'D') {
        deleteEntries.push(entry);
      } else if (
        status === 'A'
        && oldMode === ZERO_MODE
        && REGULAR_BLOB_MODES.has(newMode)
        && COMMIT_OID.test(newOid)
        && !ZERO_OID.test(newOid)
      ) {
        addEntries.push(entry);
      } else {
        otherEntries.push(entry);
      }
    }

    const deletedInCommit: DeletedPlan[] = [];
    for (const entry of deleteEntries) {
      const existing = plansMap.get(entry.planName) ?? null;
      plansMap.delete(entry.planName);
      if (
        addEntries.length > 0
        && entry.newMode === ZERO_MODE
        && REGULAR_BLOB_MODES.has(entry.oldMode)
        && COMMIT_OID.test(entry.oldOid)
        && !ZERO_OID.test(entry.oldOid)
      ) {
        deletedInCommit.push({
          entry,
          planRec: existing,
          beforeInfo: parseBlob(entry.planName, entry.oldOid) ?? null,
          matched: false,
        });
      }
    }

    for (const entry of addEntries) {
      const afterInfo = parseBlob(entry.planName, entry.newOid);
      if (!afterInfo) {
        invalidateAnchorCompletion(plansMap, entry.planName);
        continue;
      }
      const renamed = deletedInCommit.length > 0
        ? findRenamedSource(entry, afterInfo, deletedInCommit, blobs)
        : null;
      if (renamed) {
        const planRec = renamed.planRec ?? getOrCreatePlanRecord(plansMap, entry.planName);
        plansMap.set(entry.planName, planRec);
        const beforeInfo = renamed.beforeInfo ?? afterInfo;
        applyPlanTransition(planRec, beforeInfo, afterInfo, commit.timestamp, false);
      } else {
        const planRec = getOrCreatePlanRecord(plansMap, entry.planName);
        applyPlanTransition(planRec, null, afterInfo, commit.timestamp, true);
      }
    }

    for (const entry of otherEntries) {
      const { planName, status, oldMode, newMode, oldOid, newOid } = entry;
      const isModifiedRegular = status === 'M'
        && REGULAR_BLOB_MODES.has(oldMode)
        && REGULAR_BLOB_MODES.has(newMode)
        && COMMIT_OID.test(oldOid)
        && !ZERO_OID.test(oldOid)
        && COMMIT_OID.test(newOid)
        && !ZERO_OID.test(newOid);

      if (!isModifiedRegular) {
        // Refuse symlinks (120000), submodules (160000), type changes, or malformed entries.
        invalidateAnchorCompletion(plansMap, planName);
        continue;
      }

      const afterInfo = parseBlob(planName, newOid);
      const beforeInfo = parseBlob(planName, oldOid);
      if (!afterInfo || !beforeInfo) {
        // Missing blob (e.g., partial clone or size cap): invalidate anchor completion to avoid fabrication.
        invalidateAnchorCompletion(plansMap, planName);
        continue;
      }

      const planRec = getOrCreatePlanRecord(plansMap, planName);
      applyPlanTransition(planRec, beforeInfo, afterInfo, commit.timestamp, false);
    }
  }

  return { plans: plansMap };
}

function storeInCache(key: string, value: History) {
  if (historyCache.has(key)) {
    historyCache.delete(key);
  }
  historyCache.set(key, value);
  while (historyCache.size > MAX_HISTORY_CACHE) {
    const oldestKey = historyCache.keys().next().value;
    if (oldestKey === undefined) break;
    historyCache.delete(oldestKey);
  }
}

/**
 * Derive verified plan and slice lifecycle timestamps from local first-parent Git history
 * anchored at a verified default-branch `commitOid`. Never reads commit messages, author
 * names/emails, or local paths; runs strictly offline with filters and textconv disabled.
 */
export function readPlanHistory(root: unknown, commitOid: unknown, options: HistoryOptions = {}): History {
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

  const hit = useCache ? historyCache.get(cacheKey) : undefined;
  if (hit !== undefined) {
    historyCacheStats.hits += 1;
    historyCache.delete(cacheKey);
    historyCache.set(cacheKey, hit);
    return hit;
  }
  if (useCache) {
    historyCacheStats.misses += 1;
  }

  const runTextImpl = options.runGitTextImpl ?? runGitText;
  const runBufferImpl = options.runGitBufferImpl ?? runGitBuffer;
  const timeout = options.timeoutMs !== undefined && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : HISTORY_TIMEOUT_MS;
  const maxBuffer = options.maxBuffer !== undefined && Number.isFinite(options.maxBuffer) && options.maxBuffer > 0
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
    const extraConfigArgs = [
      '-c', 'diff.external=',
      '-c', 'diff.orderFile=/dev/null',
      '-c', 'log.showSignature=false',
      '-c', 'log.showRoot=true',
      ...filters.args,
    ];

    const logBuffer = runBufferImpl(
      canonicalRoot,
      [
        'log',
        '-m',
        '--first-parent',
        `--max-count=${String(MAX_HISTORY_COMMITS)}`,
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

    const uniqueOids: string[] = [];
    const seenOids = new Set();
    const addBlobOid = (mode: string, oid: string) => {
      if (!REGULAR_BLOB_MODES.has(mode)) return;
      if (!COMMIT_OID.test(oid) || ZERO_OID.test(oid)) return;
      if (seenOids.has(oid) || uniqueOids.length >= MAX_HISTORY_BLOBS) return;
      seenOids.add(oid);
      uniqueOids.push(oid);
    };

    for (const commit of commits) {
      const hasRegularAdd = commit.entries.some(
        entry => entry.status === 'A' && entry.oldMode === ZERO_MODE && REGULAR_BLOB_MODES.has(entry.newMode),
      );
      for (const entry of commit.entries) {
        if (entry.status === 'A' && entry.oldMode === ZERO_MODE) {
          addBlobOid(entry.newMode, entry.newOid);
        } else if (entry.status === 'M' && REGULAR_BLOB_MODES.has(entry.oldMode) && REGULAR_BLOB_MODES.has(entry.newMode)) {
          addBlobOid(entry.newMode, entry.newOid);
          addBlobOid(entry.oldMode, entry.oldOid);
        } else if (hasRegularAdd && entry.status === 'D' && entry.newMode === ZERO_MODE && REGULAR_BLOB_MODES.has(entry.oldMode)) {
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
