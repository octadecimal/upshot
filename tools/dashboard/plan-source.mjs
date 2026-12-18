import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { loadPlans } from '../plans/cli.mjs';
import { canonicalPath } from './registry.mjs';

const DEFAULT_BRANCH_NAMES = new Set(['main', 'master']);
const MAX_GIT_BUFFER = 32 * 1024 * 1024;
const COMMIT_OID = /^[0-9a-f]{40,64}$/;
const REGULAR_BLOB_MODES = new Set(['100644', '100755']);
const DISALLOWED_MODES = new Set(['120000', '160000']);

const isLocalPath = value => typeof value === 'string' && value.length > 0
  && isAbsolute(value) && !/^[\\/]{2}/.test(value);

function sanitizedGitEnv() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  env.GIT_NO_LAZY_FETCH = '1';
  env.GIT_OPTIONAL_LOCKS = '0';
  env.GIT_TERMINAL_PROMPT = '0';
  return env;
}

function runGitText(root, args) {
  return execFileSync('git', ['--no-optional-locks', '-C', root, ...args], {
    env: sanitizedGitEnv(),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
    maxBuffer: MAX_GIT_BUFFER,
  });
}

function runGitBuffer(root, args, input) {
  return execFileSync('git', ['--no-optional-locks', '-C', root, ...args], {
    env: sanitizedGitEnv(),
    input,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'ignore'],
    windowsHide: true,
    maxBuffer: MAX_GIT_BUFFER,
  });
}

function isValidRemoteRef(ref) {
  if (typeof ref !== 'string' || !ref.startsWith('refs/remotes/')) return false;
  if (ref.includes('..') || ref.includes('@{') || /[\s\x00-\x1f\x7f-\x9f~^:?*[\\]/.test(ref)) return false;
  const rest = ref.slice('refs/remotes/'.length);
  if (!rest || rest.startsWith('/') || rest.endsWith('/') || rest.includes('//')) return false;
  const parts = rest.split('/');
  if (parts.length < 2) return false;
  return !parts.some(part => !part || part === '.' || part.startsWith('.') || part.endsWith('.') || part.endsWith('.lock'));
}

function shortRemoteRef(ref) {
  return ref.slice('refs/remotes/'.length);
}

function remoteBranchName(ref) {
  const rest = shortRemoteRef(ref);
  const slash = rest.indexOf('/');
  return slash > 0 ? rest.slice(slash + 1) : '';
}

function resolveCommit(root, rev) {
  try {
    const oid = runGitText(root, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`]).replace(/\r?\n$/, '');
    return COMMIT_OID.test(oid) ? oid : null;
  } catch {
    return null;
  }
}

function resolveRemoteCommit(root, ref) {
  if (!isValidRemoteRef(ref)) return null;
  return resolveCommit(root, ref);
}

function revListCounts(root, left, right) {
  try {
    const out = runGitText(root, ['rev-list', '--left-right', '--count', `${left}...${right}`]).trim();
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

function verifiedGitRoot(root) {
  if (!isLocalPath(root)) return false;
  try {
    if (canonicalPath(root) !== root) return false;
    const top = runGitText(root, ['rev-parse', '--path-format=absolute', '--show-toplevel']).replace(/\r?\n$/, '');
    return isLocalPath(top) && canonicalPath(top) === root;
  } catch {
    return false;
  }
}

function readOptionalGitLine(root, args) {
  try {
    return runGitText(root, args).replace(/\r?\n$/, '');
  } catch {
    return '';
  }
}

function resolveDefaultRef(root) {
  const headOid = resolveCommit(root, 'HEAD');
  if (!headOid) return null;

  const originHeadRaw = readOptionalGitLine(root, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']);
  const originHeadOid = resolveRemoteCommit(root, originHeadRaw);
  const validOriginHead = originHeadOid ? originHeadRaw : null;

  const currentBranch = readOptionalGitLine(root, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  const upstreamRaw = currentBranch ? readOptionalGitLine(root, ['rev-parse', '--symbolic-full-name', '@{u}']) : '';
  const upstreamOid = resolveRemoteCommit(root, upstreamRaw);
  const validUpstream = upstreamOid ? upstreamRaw : null;

  let defaultRef = null;
  let defaultOid = null;

  if (validOriginHead) {
    defaultRef = validOriginHead;
    defaultOid = originHeadOid;
    const expectedOriginRef = DEFAULT_BRANCH_NAMES.has(currentBranch) ? `refs/remotes/origin/${currentBranch}` : null;
    if (expectedOriginRef && validUpstream === expectedOriginRef && validUpstream !== validOriginHead) {
      const vsUpstream = revListCounts(root, headOid, upstreamOid);
      const vsOriginHead = revListCounts(root, headOid, originHeadOid);
      const originHeadBranch = remoteBranchName(validOriginHead);
      const originVsUpstream = DEFAULT_BRANCH_NAMES.has(originHeadBranch)
        ? revListCounts(root, originHeadOid, upstreamOid)
        : null;
      const headCleanlyOnUpstream = vsUpstream !== null && vsUpstream.left === 0
        && vsOriginHead !== null && vsOriginHead.right === 0;
      const originHeadIsOlderRenamed = originVsUpstream !== null
        && originVsUpstream.left === 0 && originVsUpstream.right > 0;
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
    } else if (!upstreamRaw) {
      const fallbackOid = resolveRemoteCommit(root, expectedOriginRef);
      if (fallbackOid) {
        defaultRef = expectedOriginRef;
        defaultOid = fallbackOid;
      }
    }
  }

  if (!defaultRef || !defaultOid) return null;

  const defaultBranchName = remoteBranchName(defaultRef);
  const onDefaultBranch = currentBranch !== ''
    && currentBranch === defaultBranchName
    && (!upstreamRaw || validUpstream === defaultRef);

  return {
    headOid,
    defaultRef,
    defaultOid,
    shortRef: shortRemoteRef(defaultRef),
    onDefaultBranch,
  };
}

function isPlansTreeClean(root) {
  try {
    const status = runGitText(root, [
      'status', '--porcelain', '--untracked-files=all', '--', 'docs/plans.md', 'docs/plans',
    ]);
    return status.length === 0;
  } catch {
    return false;
  }
}

function parseLsTree(buffer) {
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
    if (!match || !path) return null;
    entries.push({ mode: match[1], type: match[2], oid: match[3], path });
  }
  return entries;
}

function inspectPathEntry(root, commitOid, targetPath) {
  const entries = parseLsTree(runGitBuffer(root, ['ls-tree', '-z', '-d', commitOid, '--', targetPath]));
  if (entries === null) return { error: true };
  const exact = entries.find(entry => entry.path === targetPath);
  return { error: false, entry: exact ?? null };
}

function readBlobs(root, uniqueOids) {
  if (uniqueOids.length === 0) return new Map();
  const input = Buffer.from(uniqueOids.join('\n') + '\n', 'utf8');
  const buf = runGitBuffer(root, ['cat-file', '--batch'], input);
  const blobs = new Map();
  let offset = 0;
  for (const expectedOid of uniqueOids) {
    const nl = buf.indexOf(0x0a, offset);
    if (nl < 0) return null;
    const header = buf.subarray(offset, nl).toString('utf8');
    const match = /^([0-9a-f]{40,64}) blob (\d+)$/.exec(header);
    if (!match || match[1] !== expectedOid) return null;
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

function readRemoteRefPlans(root, commitOid) {
  let entries;
  try {
    entries = parseLsTree(runGitBuffer(root, ['ls-tree', '-z', commitOid, '--', 'docs/plans.md', 'docs/plans/']));
  } catch {
    return { status: 'error' };
  }
  if (entries === null) return { status: 'error' };

  let indexEntry = null;
  let hasPlansDir = false;
  const planEntries = [];

  for (const entry of entries) {
    if (entry.path === 'docs/plans.md') {
      if (DISALLOWED_MODES.has(entry.mode) || entry.type !== 'blob' || !REGULAR_BLOB_MODES.has(entry.mode)) {
        return { status: 'refused' };
      }
      indexEntry = entry;
      continue;
    }
    if (entry.path.startsWith('docs/plans/')) {
      hasPlansDir = true;
      const relName = entry.path.slice('docs/plans/'.length);
      if (relName.includes('/') || !relName.endsWith('.md')) continue;
      if (DISALLOWED_MODES.has(entry.mode) || entry.type !== 'blob' || !REGULAR_BLOB_MODES.has(entry.mode)) {
        return { status: 'refused' };
      }
      planEntries.push({ name: relName, oid: entry.oid });
    }
  }

  if (!indexEntry || !hasPlansDir) {
    try {
      const docsCheck = inspectPathEntry(root, commitOid, 'docs');
      if (docsCheck.error) return { status: 'error' };
      if (docsCheck.entry && (DISALLOWED_MODES.has(docsCheck.entry.mode) || docsCheck.entry.type !== 'tree')) {
        return { status: 'refused' };
      }
      const plansDirCheck = inspectPathEntry(root, commitOid, 'docs/plans');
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
    if (!indexEntry || !hasPlansDir) {
      return { status: 'missing' };
    }
  }

  planEntries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const uniqueOids = [...new Set([indexEntry.oid, ...planEntries.map(entry => entry.oid)])];
  let blobs;
  try {
    blobs = readBlobs(root, uniqueOids);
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

export function safePlanSource(path) {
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

function loadWorkingTreePlans(root) {
  try {
    if (!safePlanSource(root)) return null;
    const loaded = loadPlans(root);
    if (loaded.error) return null;
    return loaded;
  } catch {
    return null;
  }
}

/**
 * Load plans for a registered project root. When the root is a verified Git repository cleanly
 * behind its local remote-tracking default branch, read plans from that local Git ref without
 * network access or repository writes.
 */
export function loadProjectPlans(root) {
  if (!isLocalPath(root)) return { loaded: null, sources: {} };
  try {
    if (canonicalPath(root) !== root) return { loaded: null, sources: {} };
  } catch {
    return { loaded: null, sources: {} };
  }

  if (!verifiedGitRoot(root)) {
    return { loaded: loadWorkingTreePlans(root), sources: {} };
  }

  const resolved = resolveDefaultRef(root);
  if (!resolved) {
    return { loaded: loadWorkingTreePlans(root), sources: {} };
  }

  const counts = revListCounts(root, resolved.headOid, resolved.defaultOid);
  if (!counts || counts.right === 0) {
    return { loaded: loadWorkingTreePlans(root), sources: {} };
  }

  const ahead = counts.left;
  const behind = counts.right;

  if (!resolved.onDefaultBranch || ahead > 0 || !isPlansTreeClean(root)) {
    return {
      loaded: loadWorkingTreePlans(root),
      sources: { plansCheckoutBehind: behind, plansBehindRef: resolved.shortRef },
    };
  }

  const remote = readRemoteRefPlans(root, resolved.defaultOid);
  if (remote.status === 'ok') {
    return {
      loaded: remote.loaded,
      sources: { plansRef: resolved.shortRef, plansCheckoutBehind: behind },
    };
  }
  if (remote.status === 'refused') {
    return { loaded: null, sources: {} };
  }
  if (remote.status === 'missing') {
    return {
      loaded: null,
      sources: { plansRef: resolved.shortRef, plansCheckoutBehind: behind },
    };
  }

  return {
    loaded: loadWorkingTreePlans(root),
    sources: { plansCheckoutBehind: behind, plansBehindRef: resolved.shortRef },
  };
}
