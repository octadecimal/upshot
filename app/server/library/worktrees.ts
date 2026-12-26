import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, relative, resolve } from 'node:path';
import {
  COMMIT_OID,
  isLocalPath,
  inspectLocalGitRoot,
  resolveCommit,
  resolveDefaultRef,
  resolveDisabledFilterConfigArgs,
  resolveRemoteCommit,
  revListCounts,
} from './plan-source.ts';
import { runGitText, type GitOptions } from '../programs/index.ts';
import { canonicalPath } from './registry.ts';

export const MAX_WORKTREES = 32;
const DEFAULT_GIT_TIMEOUT_MS = 3_000;
const MAX_LABEL_LENGTH = 80;
const MAX_BRANCH_LENGTH = 120;
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/g;
const ZERO_OID = /^0+$/;
const DRIVE_ROOT = /^[a-zA-Z]:$/;

interface WorktreeStanza {
  path: string;
  headOid: string | null;
  branchRef: string | null;
  detached: boolean;
  bare: boolean;
  locked: boolean;
  prunable: boolean;
}

export interface VerifiedWorktree {
  id: string;
  /** The linked checkout's own HEAD is rewritten on a switch or recreation, not on an ordinary commit. */
  branchSince?: number | undefined;
  branch: string | null;
  path: string;
  headOid: string | null;
  defaultOid: string | null;
  ahead: number | null;
  dirty: boolean | null;
  filterArgs: string[];
}

interface Checkout {
  top: string;
  gitDir: string;
  commonDir: string;
  headOid?: string | null;
}

type CheckoutCheck = { ok: true; timedOut: false; info: Checkout } | { ok: false; timedOut: boolean; info: null };

interface Dependencies {
  canonicalPath: typeof canonicalPath;
  lstatSync: typeof lstatSync;
  runGitText: typeof runGitText;
  resolveDisabledFilterConfigArgs: typeof resolveDisabledFilterConfigArgs;
  resolveCommit: typeof resolveCommit;
  resolveRemoteCommit: typeof resolveRemoteCommit;
  resolveDefaultRef: typeof resolveDefaultRef;
  revListCounts: typeof revListCounts;
}

interface WorktreeOptions extends Partial<Dependencies> {
  maxWorktrees?: number;
  timeoutMs?: number;
  gitRoot?: ReturnType<typeof inspectLocalGitRoot>;
  onWorktree?: ((worktree: VerifiedWorktree) => void) | undefined;
  onCandidates?: ((candidates: Map<string, LinkedCandidate>) => void) | undefined;
}

export interface LinkedCandidate {
  path: string;
  branch: string | null;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const unavailable = (): { worktrees: []; sources: { worktrees: 'unavailable' } } => ({ worktrees: [], sources: { worktrees: 'unavailable' } });

function sanitizeLabel(rawPath: unknown) {
  if (typeof rawPath !== 'string' || !rawPath) return 'worktree';
  const trimmedPath = rawPath.replace(/[\\/]+$/, '');
  const segments = trimmedPath.split(/[\\/]+/).filter(Boolean);
  if (segments.length === 0) return 'worktree';
  if (/^[\\/]{2}/.test(rawPath) && segments.length <= 2) return 'worktree';
  const last = segments[segments.length - 1];
  if (!last || last === '.' || last === '..' || DRIVE_ROOT.test(last)) return 'worktree';
  const cleaned = last.replace(CONTROL_CHARS, '').trim().slice(0, MAX_LABEL_LENGTH).trim();
  if (!cleaned || cleaned === '.' || cleaned === '..' || DRIVE_ROOT.test(cleaned)) return 'worktree';
  return cleaned;
}

function sanitizeBranch(rawRef: unknown, detached: boolean) {
  if (detached || typeof rawRef !== 'string' || !rawRef) return null;
  const stripped = rawRef.startsWith('refs/heads/') ? rawRef.slice('refs/heads/'.length) : rawRef;
  const cleaned = stripped.replace(CONTROL_CHARS, '').trim().slice(0, MAX_BRANCH_LENGTH).trim();
  return cleaned || null;
}

function validHeadOid(rawOid: unknown) {
  if (typeof rawOid !== 'string') return null;
  const oid = rawOid.trim().toLowerCase();
  if (!COMMIT_OID.test(oid) || ZERO_OID.test(oid)) return null;
  return oid;
}

function normalizePathWithoutFs(rawPath: string) {
  if (/^[\\/]{2}/.test(rawPath)) {
    return rawPath.replace(/[\\/]+$/, '');
  }
  return normalize(rawPath).replace(/[\\/]+$/, '');
}

/** Dashboard reads are best effort. Inventory also needs every field and record boundary intact. */
export function parseWorktreePorcelainZ(raw: unknown, strict = false): WorktreeStanza[] {
  if (strict && (typeof raw !== "string" || !raw.endsWith("\0\0") || raw.includes("\ufffd"))) {
    throw new Error("Incomplete worktree list.");
  }
  if (typeof raw !== 'string' || !raw) return [];
  const stanzas = [];
  let current: WorktreeStanza | null = null;
  for (const token of raw.replace(/\0$/, "").split('\0')) {
    if (strict && !current && !token.startsWith("worktree ")) throw new Error("Missing worktree header.");
    if (token === '') {
      if (current) {
        stanzas.push(current);
        current = null;
      }
      continue;
    }
    if (token.startsWith('worktree ')) {
      if (strict && current) throw new Error("Missing worktree separator.");
      if (current) stanzas.push(current);
      current = {
        path: token.slice('worktree '.length),
        headOid: null,
        branchRef: null,
        detached: false,
        bare: false,
        locked: false,
        prunable: false,
      };
      continue;
    }
    if (!current) continue;
    if (token.startsWith('HEAD ')) {
      if (strict && current.headOid !== null) throw new Error("Duplicate HEAD.");
      current.headOid = token.slice('HEAD '.length);
    } else if (token.startsWith('branch ')) {
      if (strict && current.branchRef !== null) throw new Error("Duplicate branch.");
      current.branchRef = token.slice('branch '.length);
    } else if (token === 'detached') {
      if (strict && current.detached) throw new Error("Duplicate detached flag.");
      current.detached = true;
    } else if (token === 'bare') {
      if (strict && current.bare) throw new Error("Duplicate bare flag.");
      current.bare = true;
    } else if (token === 'locked' || token.startsWith('locked ')) {
      if (strict && current.locked) throw new Error("Duplicate lock.");
      current.locked = true;
    } else if (token === 'prunable' || token.startsWith('prunable ')) {
      if (strict && current.prunable) throw new Error("Duplicate prune flag.");
      current.prunable = true;
    } else if (strict) {
      throw new Error("Unknown worktree field.");
    }
  }
  if (current) stanzas.push(current);
  return stanzas;
}

function inspectGitCheckout(dir: string, deps: Pick<Dependencies, "canonicalPath" | "runGitText">, gitOptions: GitOptions): CheckoutCheck {
  if (!isLocalPath(dir)) return { ok: false, timedOut: false, info: null };
  let raw;
  try {
    raw = deps.runGitText(dir, [
      'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir',
    ], [], gitOptions);
  } catch (error) {
    const timedOut = error instanceof Error && (('code' in error && error.code === 'ETIMEDOUT')
      || ('signal' in error && error.signal === 'SIGTERM'));
    return { ok: false, timedOut, info: null };
  }
  const lines = raw.trimEnd().split(/\r?\n/);
  if (lines.length !== 3) return { ok: false, timedOut: false, info: null };
  const [rawTop, rawGitDir, rawCommonDir] = lines;
  if (!isLocalPath(rawTop) || !isLocalPath(rawGitDir) || !isLocalPath(rawCommonDir)) {
    return { ok: false, timedOut: false, info: null };
  }
  try {
    const top = deps.canonicalPath(rawTop);
    const gitDir = deps.canonicalPath(rawGitDir);
    const commonDir = deps.canonicalPath(rawCommonDir);
    if (!isLocalPath(top) || !isLocalPath(gitDir) || !isLocalPath(commonDir)) {
      return { ok: false, timedOut: false, info: null };
    }
    return { ok: true, timedOut: false, info: { top, gitDir, commonDir } };
  } catch {
    return { ok: false, timedOut: false, info: null };
  }
}

function candidatePath(stanza: WorktreeStanza, deps: Pick<Dependencies, "canonicalPath" | "lstatSync">): string | null {
  if (!isLocalPath(stanza.path) || stanza.prunable || stanza.bare) return null;
  try {
    if (!deps.lstatSync(stanza.path, { throwIfNoEntry: false })?.isDirectory()) return null;
    const path = deps.canonicalPath(stanza.path);
    return isLocalPath(path) ? path : null;
  } catch {
    return null;
  }
}

function linkedTo(check: CheckoutCheck, path: string, common: string): check is Extract<CheckoutCheck, { ok: true }> {
  return check.ok && check.info.top === path && check.info.commonDir === common && check.info.gitDir !== common;
}

const identityDeps = { canonicalPath, lstatSync, runGitText };

/** Refresh only the candidate listing. Git identity and display work are separate. */
export function refreshLinkedCandidates(root: string, remaining: () => number): Map<string, LinkedCandidate> | undefined {
  try {
    const timeout = remaining();
    if (timeout <= 0) return undefined;
    const raw = runGitText(root, ['worktree', 'list', '--porcelain', '-z'], [], { timeout });
    const found = new Map<string, LinkedCandidate>();
    for (const stanza of parseWorktreePorcelainZ(raw, true)) {
      if (remaining() <= 0) return undefined;
      const path = candidatePath(stanza, identityDeps);
      if (path !== null) found.set(sha256(path), { path, branch: sanitizeBranch(stanza.branchRef, stanza.detached) });
    }
    return found;
  } catch {
    return undefined;
  }
}

function linkedIdentity({ path }: LinkedCandidate, common: string) {
  try {
    if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory() || canonicalPath(path) !== path) return null;
    const entry = join(path, '.git');
    const pointer = lstatSync(entry, { throwIfNoEntry: false });
    if (!pointer?.isFile() || pointer.size > 16_384) return null;
    const named = /^gitdir: ([^\r\n]+)\r?\n?$/.exec(readFileSync(entry, 'utf8'))?.[1];
    if (!named) return null;
    const gitDir = resolve(path, named);
    const worktrees = join(common, 'worktrees');
    // Check both pointers before Git can follow them, including a copied .git file from a sibling.
    if (relative(worktrees, dirname(gitDir)) !== '' || !lstatSync(worktrees).isDirectory()) return null;
    const admin = lstatSync(gitDir);
    if (!admin.isDirectory()) return null;
    const commondir = join(gitDir, 'commondir');
    const commonFile = lstatSync(commondir);
    if (!commonFile.isFile() || commonFile.size > 16_384 ||
        relative(common, resolve(gitDir, readFileSync(commondir, 'utf8').replace(/\r?\n$/, ''))) !== '') return null;
    const backlink = join(gitDir, 'gitdir');
    const link = lstatSync(backlink, { throwIfNoEntry: false });
    if (!link?.isFile() || link.size > 16_384 ||
        relative(entry, resolve(gitDir, readFileSync(backlink, 'utf8').replace(/\r?\n$/, ''))) !== '') return null;
    const proof = sha256(JSON.stringify([canonicalPath(gitDir), admin.ino, admin.birthtimeMs, pointer.ino, pointer.birthtimeMs, pointer.mtimeMs]));
    return { gitDir, proof };
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT' ? null : undefined;
  }
}

/** Checks whether a previously verified checkout still has the same Git metadata, without starting Git. */
export function linkedCandidateProof(candidate: LinkedCandidate, common: string): string | null | undefined {
  const identity = linkedIdentity(candidate, common);
  return identity ? identity.proof : identity;
}

/** Undefined means no determination within the budget, null means the checkout was rejected. */
export function verifyLinkedCandidate(candidate: LinkedCandidate, common: string, remaining: () => number): string | null | undefined {
  if (remaining() <= 0) return undefined;
  const before = linkedIdentity(candidate, common);
  if (!before) return before;
  const timeout = remaining();
  if (timeout <= 0) return undefined;
  const check = inspectGitCheckout(candidate.path, identityDeps, { timeout });
  if (check.timedOut || remaining() <= 0) return undefined;
  if (!linkedTo(check, candidate.path, common) || relative(before.gitDir, check.info.gitDir) !== '') return null;
  const after = linkedCandidateProof(candidate, common);
  return after === before.proof || after === undefined ? after : null;
}

function resolveProjectDefaultOid(root: string, deps: Dependencies, gitOptions: GitOptions, knownHeadOid?: string | null) {
  const rootHeadOid = knownHeadOid !== undefined
    ? knownHeadOid
    : deps.resolveCommit(root, 'HEAD', gitOptions);
  if (rootHeadOid) {
    const resolved = deps.resolveDefaultRef(root, rootHeadOid, gitOptions);
    if (resolved?.defaultOid) return resolved.defaultOid;
  } else {
    try {
      const originHeadRaw = deps.runGitText(
        root,
        ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'],
        [],
        gitOptions,
      ).replace(/\r?\n$/, '');
      const originHeadOid = deps.resolveRemoteCommit(root, originHeadRaw, gitOptions);
      if (originHeadOid) return originHeadOid;
    } catch {
      // No origin/HEAD symbolic ref.
    }
  }
  for (const remoteRef of ['refs/remotes/origin/main', 'refs/remotes/origin/master']) {
    const oid = deps.resolveRemoteCommit(root, remoteRef, gitOptions);
    if (oid) return oid;
  }
  for (const localRef of ['refs/heads/main', 'refs/heads/master']) {
    const oid = deps.resolveCommit(root, localRef, gitOptions);
    if (oid) return oid;
  }
  return null;
}

/**
 * Inspect linked Git worktrees for a registered repository root using strictly offline,
 * read-only, fail-closed Git plumbing and display-safe output fields. `options.onWorktree` receives what
 * the output leaves out about each verified worktree: its path, full commit and the filter settings to use there.
 */
export function inspectProjectWorktrees(root: unknown, options: WorktreeOptions = {}) {
  const deps = {
    canonicalPath: options.canonicalPath ?? canonicalPath,
    lstatSync: options.lstatSync ?? lstatSync,
    runGitText: options.runGitText ?? runGitText,
    resolveDisabledFilterConfigArgs: options.resolveDisabledFilterConfigArgs ?? resolveDisabledFilterConfigArgs,
    resolveCommit: options.resolveCommit ?? resolveCommit,
    resolveRemoteCommit: options.resolveRemoteCommit ?? resolveRemoteCommit,
    resolveDefaultRef: options.resolveDefaultRef ?? resolveDefaultRef,
    revListCounts: options.revListCounts ?? revListCounts,
  };
  const maxWorktrees = options.maxWorktrees !== undefined && Number.isSafeInteger(options.maxWorktrees) && options.maxWorktrees > 0
    ? options.maxWorktrees
    : MAX_WORKTREES;
  const gitOptions = {
    timeout: options.timeoutMs !== undefined && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_GIT_TIMEOUT_MS,
  };

  // Reject non-local / UNC roots before any canonicalPath() or lstatSync() call.
  if (!isLocalPath(root)) return unavailable();

  let canonicalRoot: string;
  let rootCheck: CheckoutCheck;
  const hasCustomDeps = options.canonicalPath !== undefined || options.lstatSync !== undefined || options.runGitText !== undefined;
  if (options.gitRoot !== undefined && !hasCustomDeps) {
    if (options.gitRoot?.top !== root) return unavailable();
    canonicalRoot = root;
    rootCheck = { ok: true, timedOut: false, info: options.gitRoot };
  } else {
    try {
      canonicalRoot = deps.canonicalPath(root);
    } catch {
      return unavailable();
    }
    if (!isLocalPath(canonicalRoot) || canonicalRoot !== root) return unavailable();
    const rootStat = deps.lstatSync(canonicalRoot, { throwIfNoEntry: false });
    if (!rootStat?.isDirectory()) return unavailable();
    if (!deps.lstatSync(join(canonicalRoot, '.git'), { throwIfNoEntry: false })) return unavailable();

    rootCheck = inspectGitCheckout(canonicalRoot, deps, gitOptions);
    if (!rootCheck.ok || rootCheck.info.top !== canonicalRoot) return unavailable();
  }
  const rootCommonDir = rootCheck.info.commonDir;

  // Fast path: a primary checkout with no <git-common-dir>/worktrees directory has no linked worktrees.
  if (
    !options.runGitText
    && rootCheck.info.gitDir === rootCommonDir
    && !deps.lstatSync(join(rootCommonDir, 'worktrees'), { throwIfNoEntry: false })
  ) {
    options.onCandidates?.(new Map());
    return { worktrees: [], sources: { worktrees: 'available' } };
  }

  let rawPorcelain;
  try {
    rawPorcelain = deps.runGitText(canonicalRoot, ['worktree', 'list', '--porcelain', '-z'], [], gitOptions);
  } catch {
    return unavailable();
  }

  const stanzas = parseWorktreePorcelainZ(rawPorcelain);
  const linkedStanzas = [];
  const cachedChecks = new Map<WorktreeStanza, CheckoutCheck>();
  let checkedFirstNonBare = false;

  function resolveKnownOrInspectCheckout(stanzaPath: string): CheckoutCheck {
    if (!isLocalPath(stanzaPath)) return { ok: false, timedOut: false, info: null };
    try {
      if (deps.canonicalPath(stanzaPath) === canonicalRoot) {
        return rootCheck;
      }
    } catch {
      // Fall through to inspectGitCheckout (or missing check).
    }
    return inspectGitCheckout(stanzaPath, deps, gitOptions);
  }

  for (const stanza of stanzas) {
    if (!stanza.path || stanza.bare) continue;
    if (!checkedFirstNonBare) {
      checkedFirstNonBare = true;
      const isMainSlot = stanza === stanzas[0];
      if (isLocalPath(stanza.path) && !stanza.prunable) {
        const check = resolveKnownOrInspectCheckout(stanza.path);
        if (check.ok && check.info.commonDir === rootCommonDir && check.info.gitDir === rootCommonDir) {
          continue;
        }
        if (isMainSlot && !check.ok) {
          continue;
        }
        cachedChecks.set(stanza, check);
      } else if (isMainSlot) {
        continue;
      }
    }
    linkedStanzas.push(stanza);
  }

  const candidates = linkedStanzas.map(stanza => {
    const local = isLocalPath(stanza.path);
    const canonicalWorktreePath = candidatePath(stanza, deps);
    const idSource = canonicalWorktreePath ?? normalizePathWithoutFs(stanza.path);
    const label = sanitizeLabel(canonicalWorktreePath ?? stanza.path);
    return {
      stanza,
      local,
      canonicalWorktreePath,
      id: sha256(idSource),
      label,
    };
  });
  options.onCandidates?.(new Map(candidates.flatMap(({ id, stanza, canonicalWorktreePath: path }) =>
    path === null ? [] : [[id, { path, branch: sanitizeBranch(stanza.branchRef, stanza.detached) }]])));

  candidates.sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const totalCount = candidates.length;
  const truncated = totalCount > maxWorktrees;
  const selected = truncated ? candidates.slice(0, maxWorktrees) : candidates;
  const defaultOid = selected.length > 0
    ? resolveProjectDefaultOid(canonicalRoot, deps, gitOptions, rootCheck.info.headOid)
    : null;

  const worktrees = selected.map(candidate => {
    const { stanza, local, canonicalWorktreePath, id, label } = candidate;
    const headOid = validHeadOid(stanza.headOid);
    const head = headOid ? headOid.slice(0, 8) : null;
    const detached = stanza.detached;
    const branch = sanitizeBranch(stanza.branchRef, detached);
    const locked = stanza.locked;
    let prunable = stanza.prunable;
    let dirty: boolean | null = null;
    let ahead: number | null = null;
    let behind: number | null = null;

    if (!local) {
      return { id, label, branch, head, detached, locked, prunable, dirty, ahead, behind };
    }

    if (defaultOid && headOid) {
      const counts = deps.revListCounts(canonicalRoot, defaultOid, headOid, gitOptions);
      if (counts) {
        behind = counts.left;
        ahead = counts.right;
      }
    }

    if (prunable) {
      return { id, label, branch, head, detached, locked, prunable, dirty, ahead, behind };
    }

    if (!canonicalWorktreePath) {
      prunable = true;
      return { id, label, branch, head, detached, locked, prunable, dirty, ahead, behind };
    }

    const gitEntryStat = deps.lstatSync(join(canonicalWorktreePath, '.git'), { throwIfNoEntry: false });
    if (!gitEntryStat?.isFile()) {
      prunable = true;
      return { id, label, branch, head, detached, locked, prunable, dirty, ahead, behind };
    }

    const check = cachedChecks.get(stanza) ?? (canonicalWorktreePath === canonicalRoot
      ? rootCheck
      : inspectGitCheckout(canonicalWorktreePath, deps, gitOptions));

    if (!check.ok) {
      return { id, label, branch, head, detached, locked, prunable, dirty, ahead, behind };
    }

    if (!linkedTo(check, canonicalWorktreePath, rootCommonDir)) {
      prunable = true;
      return { id, label, branch, head, detached, locked, prunable, dirty, ahead, behind };
    }

    const filters = deps.resolveDisabledFilterConfigArgs(canonicalWorktreePath, gitOptions);
    if (!filters.ok) {
      return { id, label, branch, head, detached, locked, prunable, dirty, ahead, behind };
    }

    try {
      const status = deps.runGitText(
        canonicalWorktreePath,
        ['status', '--porcelain', '--untracked-files=normal'],
        ['-c', 'diff.external=', ...filters.args],
        gitOptions,
      );
      dirty = status.length > 0;
    } catch {
      dirty = null;
    }

    let branchSince: number | undefined;
    try {
      const headFile = deps.lstatSync(join(check.info.gitDir, 'HEAD'), { throwIfNoEntry: false });
      if (headFile?.isFile() && headFile.mtimeMs > 0) branchSince = headFile.mtimeMs;
    } catch {
      // The branch can still be displayed but is no evidence for a past session.
    }
    options.onWorktree?.({
      id, branch, branchSince, path: canonicalWorktreePath, headOid, defaultOid, ahead, dirty, filterArgs: filters.args,
    });
    return { id, label, branch, head, detached, locked, prunable, dirty, ahead, behind };
  });

  const sources = {
    worktrees: 'available',
    ...(truncated ? { worktreesTruncated: true, worktreesTotal: totalCount } : {}),
  };

  return { worktrees, sources };
}
