import { lstatSync, readdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { loadPlans, readDefaultPlanHistory, type DefaultPlanHistory, type PlanDocument } from '../plan-tools/index.ts';
import { runGitBuffer, runGitText, type GitOptions } from '../programs/index.ts';
import { canonicalPath } from './registry.ts';

const DEFAULT_BRANCH_NAMES = new Set(['main', 'master']);
export const COMMIT_OID = /^[0-9a-f]{40,64}$/;
const REGULAR_BLOB_MODES = new Set(['100644', '100755']);
const DISALLOWED_MODES = new Set(['120000', '160000']);

export const isLocalPath = (value: unknown): value is string => typeof value === 'string' && value.length > 0
  && isAbsolute(value) && !/^[\\/]{2}/.test(value);

export interface LoadedPlans {
  indexText: string;
  plans: PlanDocument[];
  readDeliveryHistory?: () => DefaultPlanHistory | null;
}

export interface HistoryAnchor {
  commitOid: string;
  source: string;
}

export interface PlanSources {
  plansRef?: string;
  plansBehindRef?: string;
  plansCheckoutBehind?: number;
}

export interface ProjectPlans {
  loaded: LoadedPlans | null;
  sources: PlanSources;
  historyAnchor: HistoryAnchor | null;
}

export type VerifiedHubPlans =
  | { status: 'ok'; branch: string; commitOid: string; loaded: LoadedPlans }
  | { status: 'empty'; branch: string; commitOid: string }
  | { status: 'unavailable'; reason: 'no-default-branch' | 'unreadable' };

type RemotePlans = { status: 'error' | 'missing' | 'missing-index' | 'refused' } | { status: 'ok'; loaded: LoadedPlans };

function isValidRemoteRef(ref: unknown): ref is string {
  if (typeof ref !== 'string' || !ref.startsWith('refs/remotes/')) return false;
  if (ref.includes('..') || ref.includes('@{') || /[\s\x00-\x1f\x7f-\x9f~^:?*[\\]/.test(ref)) return false;
  const rest = ref.slice('refs/remotes/'.length);
  if (!rest || rest.startsWith('/') || rest.endsWith('/') || rest.includes('//')) return false;
  const parts = rest.split('/');
  if (parts.length < 2) return false;
  return !parts.some(part => !part || part === '.' || part.startsWith('.') || part.endsWith('.') || part.endsWith('.lock'));
}

function shortRemoteRef(ref: string) {
  return ref.slice('refs/remotes/'.length);
}

function remoteBranchName(ref: string) {
  const rest = shortRemoteRef(ref);
  const slash = rest.indexOf('/');
  return slash > 0 ? rest.slice(slash + 1) : '';
}

export function resolveCommit(root: string, rev: string, options: GitOptions = {}) {
  try {
    const oid = runGitText(root, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`], [], options).replace(/\r?\n$/, '');
    return COMMIT_OID.test(oid) ? oid : null;
  } catch {
    return null;
  }
}

export function resolveRemoteCommit(root: string, ref: unknown, options: GitOptions = {}) {
  if (!isValidRemoteRef(ref)) return null;
  return resolveCommit(root, ref, options);
}

export function revListCounts(root: string, left: string, right: string, options: GitOptions = {}) {
  try {
    const out = runGitText(root, ['rev-list', '--left-right', '--count', `${left}...${right}`], [], options).trim();
    const match = /^(\d+)\s+(\d+)$/.exec(out);
    if (!match) return null;
    const leftCount = Number(match[1]);
    const rightCount = Number(match[2]);
    if (!Number.isSafeInteger(leftCount) || !Number.isSafeInteger(rightCount)) return null;
    return { left: leftCount, right: rightCount };
  } catch {
    return null;
  }
}

export function inspectLocalGitRoot(root: unknown, options: GitOptions = {}) {
  if (!isLocalPath(root)) return null;
  try {
    if (canonicalPath(root) !== root) return null;
    const rootStat = lstatSync(root, { throwIfNoEntry: false });
    if (!rootStat?.isDirectory()) return null;
    if (!lstatSync(join(root, '.git'), { throwIfNoEntry: false })) return null;
    const raw = runGitText(root, [
      'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir',
      '--revs-only', 'HEAD^{commit}',
    ], [], options);
    const lines = raw.trimEnd().split(/\r?\n/);
    if (lines.length !== 3 && lines.length !== 4) return null;
    const [rawTop, rawGitDir, rawCommonDir, rawHead] = lines;
    if (!isLocalPath(rawTop) || !isLocalPath(rawGitDir) || !isLocalPath(rawCommonDir)) return null;
    const top = canonicalPath(rawTop);
    const gitDir = canonicalPath(rawGitDir);
    const commonDir = canonicalPath(rawCommonDir);
    if (!isLocalPath(top) || !isLocalPath(gitDir) || !isLocalPath(commonDir) || top !== root) return null;
    const headOid = rawHead && COMMIT_OID.test(rawHead) ? rawHead : null;
    return { top, gitDir, commonDir, headOid };
  } catch {
    return null;
  }
}

function verifyRootAndHead(root: string) {
  return inspectLocalGitRoot(root)?.headOid ?? null;
}

function readOptionalGitLine(root: string, args: string[], options: GitOptions = {}) {
  try {
    return runGitText(root, args, [], options).replace(/\r?\n$/, '');
  } catch {
    return '';
  }
}

export function resolveDefaultRef(root: string, headOid: string, options: GitOptions = {}) {
  const originHeadRaw = readOptionalGitLine(root, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'], options);
  const originHeadOid = resolveRemoteCommit(root, originHeadRaw, options);
  const validOriginHead = originHeadOid ? originHeadRaw : null;

  const currentBranch = readOptionalGitLine(root, ['symbolic-ref', '--quiet', '--short', 'HEAD'], options);
  if (!validOriginHead && !DEFAULT_BRANCH_NAMES.has(currentBranch)) return null;
  const upstreamRaw = currentBranch
    ? readOptionalGitLine(root, ['rev-parse', '--symbolic-full-name', '@{u}'], options)
    : '';
  const upstreamOid = resolveRemoteCommit(root, upstreamRaw, options);
  const validUpstream = upstreamOid ? upstreamRaw : null;

  let defaultRef = null;
  let defaultOid = null;

  if (validOriginHead && originHeadOid) {
    defaultRef = validOriginHead;
    defaultOid = originHeadOid;
    const expectedOriginRef = DEFAULT_BRANCH_NAMES.has(currentBranch) ? `refs/remotes/origin/${currentBranch}` : null;
    if (expectedOriginRef && upstreamOid && validUpstream === expectedOriginRef && validUpstream !== validOriginHead) {
      const vsUpstream = revListCounts(root, headOid, upstreamOid, options);
      const vsOriginHead = revListCounts(root, headOid, originHeadOid, options);
      const originHeadBranch = remoteBranchName(validOriginHead);
      const originVsUpstream = DEFAULT_BRANCH_NAMES.has(originHeadBranch)
        ? revListCounts(root, originHeadOid, upstreamOid, options)
        : null;
      const headCleanlyOnUpstream = vsUpstream?.left === 0
        && vsOriginHead?.right === 0;
      const originHeadIsOlderRenamed = originHeadBranch !== currentBranch
        && originVsUpstream?.left === 0
        && originVsUpstream.right >= 0;
      if (headCleanlyOnUpstream || originHeadIsOlderRenamed) {
        defaultRef = validUpstream;
        defaultOid = upstreamOid;
      }
    }
  } else if (DEFAULT_BRANCH_NAMES.has(currentBranch)) {
    const expectedOriginRef = `refs/remotes/origin/${currentBranch}`;
    if (validUpstream === expectedOriginRef) {
      defaultRef = validUpstream;
      defaultOid = upstreamOid;
    } else {
      const fallbackOid = resolveRemoteCommit(root, expectedOriginRef, options);
      if (fallbackOid) {
        defaultRef = expectedOriginRef;
        defaultOid = fallbackOid;
      }
    }
  }

  if (!defaultRef || !defaultOid) return null;

  const defaultBranchName = remoteBranchName(defaultRef);
  const onDefaultBranch = currentBranch !== '' && currentBranch === defaultBranchName;

  return {
    headOid,
    defaultRef,
    defaultOid,
    shortRef: shortRemoteRef(defaultRef),
    onDefaultBranch,
  };
}

export function resolveDisabledFilterConfigArgs(root: string, options: GitOptions = {}) {
  let raw;
  try {
    raw = runGitText(root, [
      'config', '--name-only', '--get-regexp', '^filter\\..*\\.(clean|process|smudge|required)$',
    ], [], options);
  } catch (error) {
    if (error instanceof Error && 'status' in error && error.status === 1
      && (!('signal' in error) || !error.signal) && (!('code' in error) || !error.code)) {
      return { ok: true, args: [] };
    }
    return { ok: false, args: [] };
  }
  const lines = raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const keys = [];
  const seen = new Set();
  for (const line of lines) {
    if (!/^filter\..+\.(?:clean|process|smudge|required)$/i.test(line)) continue;
    if (line.includes('=')) return { ok: false, args: [] };
    if (!seen.has(line)) {
      seen.add(line);
      keys.push(line);
    }
  }
  const args = [];
  for (const key of keys) {
    args.push('-c', key.toLowerCase().endsWith('.required') ? `${key}=false` : `${key}=`);
  }
  return { ok: true, args };
}

function isPlansTreeClean(root: string) {
  try {
    const filters = resolveDisabledFilterConfigArgs(root);
    if (!filters.ok) return false;
    const statusConfig = ['-c', 'diff.external=', ...filters.args];
    const status = runGitText(root, [
      'status', '--porcelain', '--untracked-files=all', '--ignored=matching', '--', 'docs/plans.md', 'docs/plans',
    ], statusConfig);
    if (status.length > 0) return false;
    const trackedFlags = runGitText(root, ['ls-files', '-v', '--', 'docs/plans.md', 'docs/plans']);
    if (trackedFlags.split(/\r?\n/).some(line => /^[Ssh]\s/.test(line))) return false;
    return true;
  } catch {
    return false;
  }
}

function parseLsTree(buffer: Buffer) {
  const text = buffer.toString('utf8');
  if (!text) return [];
  const trimmed = text.endsWith('\0') ? text.slice(0, -1) : text;
  if (!trimmed) return [];
  const entries = [];
  for (const record of trimmed.split('\0')) {
    if (!record) continue;
    const tab = record.indexOf('\t');
    if (tab < 0) return null;
    const meta = record.slice(0, tab);
    const path = record.slice(tab + 1);
    const match = /^([0-7]{6}) (blob|tree|commit) ([0-9a-f]{40,64})$/.exec(meta);
    const [, mode, type, oid] = match ?? [];
    if (!mode || !type || !oid || !path) return null;
    entries.push({ mode, type, oid, path });
  }
  return entries;
}

function inspectPathEntry(root: string, commitOid: string, targetPath: string, options: GitOptions = {}) {
  const entries = parseLsTree(runGitBuffer(root, ['ls-tree', '-z', commitOid, '--', targetPath], undefined, [], options));
  if (entries === null) return { error: true };
  const exact = entries.find(entry => entry.path === targetPath);
  return { error: false, entry: exact ?? null };
}

function readBlobs(root: string, uniqueOids: string[], options: GitOptions = {}): Map<string, string> | null {
  if (uniqueOids.length === 0) return new Map();
  const input = Buffer.from(uniqueOids.join('\n') + '\n', 'utf8');
  const buf = runGitBuffer(root, ['cat-file', '--batch'], input, [], options);
  const blobs = new Map();
  let offset = 0;
  for (const expectedOid of uniqueOids) {
    const nl = buf.indexOf(0x0a, offset);
    if (nl < 0) return null;
    const header = buf.subarray(offset, nl).toString('utf8');
    const match = /^([0-9a-f]{40,64}) blob (\d+)$/.exec(header);
    if (match?.[1] !== expectedOid) return null;
    const size = Number(match[2]);
    if (!Number.isSafeInteger(size) || size < 0) return null;
    const contentStart = nl + 1;
    const contentEnd = contentStart + size;
    if (contentEnd >= buf.length || buf[contentEnd] !== 0x0a) return null;
    blobs.set(expectedOid, buf.subarray(contentStart, contentEnd).toString('utf8'));
    offset = contentEnd + 1;
  }
  if (offset !== buf.length) return null;
  return blobs;
}

export function readDefaultPlanTexts(root: string, historyAnchor: HistoryAnchor | null): LoadedPlans | null {
  let commitOid = historyAnchor?.commitOid ?? null;
  if (!commitOid && readOptionalGitLine(root, ['remote']) === '') {
    commitOid = resolveCommit(root, 'refs/heads/main') ?? resolveCommit(root, 'refs/heads/master');
  }
  if (!commitOid) return null;
  const remote = readRemoteRefPlans(root, commitOid);
  return remote.status === 'ok' ? remote.loaded : null;
}

/** A shareable plan set always comes from the verified default branch commit. */
export function readSummaryPlanTexts(root: string): LoadedPlans | null {
  const head = verifyRootAndHead(root);
  const source = head ? resolveDefaultRef(root, head) : null;
  if (!source?.defaultRef.startsWith('refs/remotes/origin/')) return null;
  const remote = readRemoteRefPlans(root, source.defaultOid, true);
  return remote.status === 'ok'
    ? { ...remote.loaded, readDeliveryHistory: () => readDefaultPlanHistory(root, source.defaultOid) }
    : null;
}

function readRemoteRefPlans(root: string, commitOid: string, allowEmpty = false, options: GitOptions = {}): RemotePlans {
  let entries;
  try {
    entries = parseLsTree(runGitBuffer(root, ['ls-tree', '-z', commitOid, '--', 'docs/plans.md', 'docs/plans/'], undefined, [], options));
  } catch {
    return { status: 'error' };
  }
  if (entries === null) return { status: 'error' };

  let indexEntry = null;
  let hasPlansDir = false;
  const planEntries = [];

  for (const item of entries) {
    if (item.path === 'docs/plans.md') {
      if (DISALLOWED_MODES.has(item.mode) || item.type !== 'blob' || !REGULAR_BLOB_MODES.has(item.mode)) {
        return { status: 'refused' };
      }
      indexEntry = item;
      continue;
    }
    if (item.path.startsWith('docs/plans/')) {
      hasPlansDir = true;
      const relName = item.path.slice('docs/plans/'.length);
      if (relName.includes('/') || !relName.endsWith('.md')) continue;
      if (DISALLOWED_MODES.has(item.mode) || item.type !== 'blob' || !REGULAR_BLOB_MODES.has(item.mode)) {
        return { status: 'refused' };
      }
      planEntries.push({ name: relName, oid: item.oid });
    }
  }

  if (!indexEntry || !hasPlansDir) {
    try {
      const docsCheck = inspectPathEntry(root, commitOid, 'docs', options);
      if (docsCheck.error) return { status: 'error' };
      if (docsCheck.entry && (DISALLOWED_MODES.has(docsCheck.entry.mode) || docsCheck.entry.type !== 'tree')) {
        return { status: 'refused' };
      }
      const plansDirCheck = inspectPathEntry(root, commitOid, 'docs/plans', options);
      if (plansDirCheck.error) return { status: 'error' };
      if (plansDirCheck.entry && (DISALLOWED_MODES.has(plansDirCheck.entry.mode) || plansDirCheck.entry.type !== 'tree')) {
        return { status: 'refused' };
      }
      if (!hasPlansDir && plansDirCheck.entry?.type === 'tree') {
        hasPlansDir = true;
      }
    } catch {
      return { status: 'error' };
    }
    if (!indexEntry) {
      return planEntries.length > 0 ? { status: 'missing-index' } : { status: 'missing' };
    }
    if (!hasPlansDir && !allowEmpty) {
      return { status: 'missing' };
    }
  }

  planEntries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const uniqueOids = [...new Set([indexEntry.oid, ...planEntries.map(entry => entry.oid)])];
  let blobs;
  try {
    blobs = readBlobs(root, uniqueOids, options);
  } catch {
    return { status: 'error' };
  }
  if (!blobs) return { status: 'error' };

  const indexText = blobs.get(indexEntry.oid);
  if (typeof indexText !== 'string') return { status: 'error' };
  const plans = [];
  for (const entry of planEntries) {
    const text = blobs.get(entry.oid);
    if (typeof text !== 'string') return { status: 'error' };
    plans.push({ name: entry.name, text });
  }
  return { status: 'ok', loaded: { indexText, plans } };
}

export function safePlanSource(path: unknown) {
  if (!isLocalPath(path) || canonicalPath(path) !== path) return false;
  for (const components of [['docs'], ['docs', 'plans']]) {
    if (!lstatSync(join(path, ...components)).isDirectory()) return false;
  }
  const files = [join(path, 'docs', 'plans.md'), ...readdirSync(join(path, 'docs', 'plans'))
    .filter(name => name.endsWith('.md')).map(name => join(path, 'docs', 'plans', name))];
  return files.every(file => {
    const stat = lstatSync(file);
    return stat.isFile() && stat.nlink === 1;
  });
}

function loadWorkingTreePlans(root: string): LoadedPlans | null {
  try {
    if (!safePlanSource(root)) return null;
    const loaded = loadPlans(root);
    if ('error' in loaded) return null;
    return loaded;
  } catch {
    return null;
  }
}

function workingTreePlansAbsent(root: string) {
  try {
    const docs = join(root, 'docs');
    const docStat = lstatSync(docs, { throwIfNoEntry: false });
    if (!docStat) return true;
    if (!docStat.isDirectory() || lstatSync(join(docs, 'plans.md'), { throwIfNoEntry: false })) return false;

    const plansDir = join(docs, 'plans');
    const plansStat = lstatSync(plansDir, { throwIfNoEntry: false });
    return !plansStat || (plansStat.isDirectory() && readdirSync(plansDir).every(name => !name.endsWith('.md')));
  } catch {
    return false;
  }
}

function localPlanHistoryUntouched(root: string, defaultOid: string, headOid: string) {
  try {
    if (runGitText(root, ['rev-parse', '--is-shallow-repository']).trim() !== 'false') return false;

    // A merge can discard plans from one parent without changing them relative to the other.
    const base = runGitText(root, ['merge-base', '--all', defaultOid, headOid], [], { maxBuffer: 1024 }).trim();
    if (!COMMIT_OID.test(base)) return false;
    const entries = parseLsTree(runGitBuffer(root, ['ls-tree', '-z', base, '--', 'docs/plans.md', 'docs/plans/']));
    if (entries === null || entries.some(({ path }) => path === 'docs/plans.md'
      || (path.startsWith('docs/plans/') && path.split('/').length === 3 && path.endsWith('.md')))) {
      return false;
    }

    return runGitText(root, [
      'rev-list', '--full-history', '--max-count=1', `${defaultOid}..${headOid}`, '--',
      'docs/plans.md', ':(top,glob)docs/plans/*.md',
    ]) === '';
  } catch {
    return false;
  }
}

function resolveLocalHistoryAnchor(root: string, headOid: string): HistoryAnchor | null {
  const hasRemoteRef = readOptionalGitLine(
    root,
    ['for-each-ref', '--count=1', '--format=%(refname)', 'refs/remotes'],
  ).length > 0;
  if (hasRemoteRef) return null;
  const currentBranch = readOptionalGitLine(root, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (!DEFAULT_BRANCH_NAMES.has(currentBranch)) return null;
  if (!isPlansTreeClean(root)) return null;
  return { commitOid: headOid, source: currentBranch };
}

/**
 * Load plans for a registered project root. Read from a verified local remote-tracking default
 * branch when the default checkout is cleanly behind or diverged without local or merge-base
 * plans and without local-only plan changes.
 * Git reads use no network access or repository writes. Also returns a verified `historyAnchor`
 * for passive Git plan-history inspection, or `null` when no verified default-branch commit exists.
 */
export function loadProjectPlans(root: unknown, { gitRoot }: { gitRoot?: ReturnType<typeof inspectLocalGitRoot> } = {}): ProjectPlans {
  if (!isLocalPath(root)) return { loaded: null, sources: {}, historyAnchor: null };
  try {
    if (canonicalPath(root) !== root) return { loaded: null, sources: {}, historyAnchor: null };
  } catch {
    return { loaded: null, sources: {}, historyAnchor: null };
  }

  const headOid = gitRoot !== undefined
    ? (gitRoot?.top === root ? gitRoot.headOid : null)
    : verifyRootAndHead(root);
  if (!headOid) {
    return { loaded: loadWorkingTreePlans(root), sources: {}, historyAnchor: null };
  }

  const resolved = resolveDefaultRef(root, headOid);
  if (!resolved) {
    return {
      loaded: loadWorkingTreePlans(root),
      sources: {},
      historyAnchor: resolveLocalHistoryAnchor(root, headOid),
    };
  }

  const remoteHistoryAnchor = { commitOid: resolved.defaultOid, source: resolved.shortRef };
  const counts = revListCounts(root, resolved.headOid, resolved.defaultOid);
  if (!counts || counts.right === 0) {
    return { loaded: loadWorkingTreePlans(root), sources: {}, historyAnchor: remoteHistoryAnchor };
  }

  const behind = counts.right;
  const isDiverged = counts.left > 0;
  const canReadRemote = resolved.onDefaultBranch && (!isDiverged || workingTreePlansAbsent(root))
    && isPlansTreeClean(root)
    && (!isDiverged || localPlanHistoryUntouched(root, resolved.defaultOid, resolved.headOid));

  if (canReadRemote) {
    const remote = readRemoteRefPlans(root, resolved.defaultOid);
    if (remote.status === 'refused') {
      return { loaded: null, sources: {}, historyAnchor: null };
    }
    if (remote.status === 'ok' || ((remote.status === 'missing' || remote.status === 'missing-index') && !isDiverged)) {
      return {
        loaded: remote.status === 'ok' ? remote.loaded : null,
        sources: { plansRef: resolved.shortRef, plansCheckoutBehind: behind },
        historyAnchor: remoteHistoryAnchor,
      };
    }
  }

  return {
    loaded: loadWorkingTreePlans(root),
    sources: { plansCheckoutBehind: behind, plansBehindRef: resolved.shortRef },
    historyAnchor: remoteHistoryAnchor,
  };
}

/**
 * Load plans for the Hub from a single verified default-branch commit: the verified remote-tracking
 * default branch as last fetched, or local `main` / `master` when the repository has no remote.
 * Never falls back to the working tree.
 */
export function loadVerifiedHubPlans(
  root: unknown,
  { gitRoot, options }: { gitRoot?: ReturnType<typeof inspectLocalGitRoot> | undefined; options?: GitOptions | undefined } = {},
): VerifiedHubPlans {
  if (!isLocalPath(root)) return { status: 'unavailable', reason: 'no-default-branch' };
  try {
    if (canonicalPath(root) !== root) return { status: 'unavailable', reason: 'no-default-branch' };
  } catch {
    return { status: 'unavailable', reason: 'no-default-branch' };
  }

  const verifiedRoot = gitRoot !== undefined
    ? (gitRoot?.top === root ? gitRoot : null)
    : inspectLocalGitRoot(root, options);
  if (!verifiedRoot) return { status: 'unavailable', reason: 'no-default-branch' };

  let hasRemote = false;
  try {
    const remotes = runGitText(root, ['remote'], [], options).trim();
    const remoteRefs = runGitText(root, ['for-each-ref', '--count=1', '--format=%(refname)', 'refs/remotes'], [], options).trim();
    hasRemote = remotes.length > 0 || remoteRefs.length > 0;
  } catch {
    return { status: 'unavailable', reason: 'unreadable' };
  }

  let branch: string | null = null;
  let commitOid: string | null = null;

  if (hasRemote) {
    const originHeadRaw = readOptionalGitLine(root, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'], options);
    const originHeadOid = originHeadRaw.startsWith('refs/remotes/origin/') && originHeadRaw !== 'refs/remotes/origin/HEAD'
      ? resolveRemoteCommit(root, originHeadRaw, options)
      : null;
    if (originHeadOid) {
      branch = shortRemoteRef(originHeadRaw);
      commitOid = originHeadOid;
    }
  } else {
    const mainOid = resolveCommit(root, 'refs/heads/main', options);
    if (mainOid) {
      branch = 'main';
      commitOid = mainOid;
    } else {
      const masterOid = resolveCommit(root, 'refs/heads/master', options);
      if (masterOid) {
        branch = 'master';
        commitOid = masterOid;
      }
    }
  }

  if (!branch || !commitOid) return { status: 'unavailable', reason: 'no-default-branch' };

  const remote = readRemoteRefPlans(root, commitOid, true, options);
  if (remote.status === 'ok') {
    const tip = commitOid;
    const loaded = { ...remote.loaded, readDeliveryHistory: () => readDefaultPlanHistory(root, tip) };
    return { status: 'ok', branch, commitOid: tip, loaded };
  }
  if (remote.status === 'missing') return { status: 'empty', branch, commitOid };
  return { status: 'unavailable', reason: 'unreadable' };
}
