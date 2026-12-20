import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const entryName = /^[a-f0-9]{64}\.json$/;
const idFor = path => createHash('sha256').update(path).digest('hex');
export const canonicalPath = realpathSync.native;

function statIfPresent(path) {
  return lstatSync(path, { throwIfNoEntry: false });
}

export function privateDirectory(path, create = false) {
  if (create && !statIfPresent(path)) mkdirSync(path, { mode: 0o700, recursive: true });
  const status = statIfPresent(path);
  if (!status) return null;
  if (!status.isDirectory() || (process.platform !== 'win32' && (status.mode & 0o077) !== 0)) {
    throw new Error('Unsafe dashboard directory.');
  }
  return path;
}

export function readLocalJson(path) {
  const status = lstatSync(path);
  if (!status.isFile() || status.nlink !== 1) throw new Error('Expected a regular local dashboard file.');
  const contents = readFileSync(path, 'utf8');
  try {
    return JSON.parse(contents);
  } catch {
    throw new Error('Invalid local dashboard JSON.');
  }
}

const sleepCell = new Int32Array(new SharedArrayBuffer(4));

function pauseMs(ms) {
  Atomics.wait(sleepCell, 0, 0, ms);
}

export function writePrivate(path, content) {
  const existing = statIfPresent(path);
  if (existing && (!existing.isFile() || existing.nlink !== 1
    || (process.platform !== 'win32' && (existing.mode & 0o077) !== 0))) {
    throw new Error('Expected a regular private local dashboard file.');
  }
  const pending = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(pending, content, { mode: 0o600, flag: 'wx' });
    for (let attempt = 0; ; attempt += 1) {
      try {
        renameSync(pending, path);
        break;
      } catch (error) {
        const transient = process.platform === 'win32' && (error?.code === 'EPERM' || error?.code === 'EBUSY');
        if (!transient || attempt >= 4) throw error;
        pauseMs(10 * (2 ** attempt));
      }
    }
  } finally {
    rmSync(pending, { force: true });
  }
}

function gitEnv() {
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name))),
    GIT_OPTIONAL_LOCKS: '0',
    GIT_NO_LAZY_FETCH: '1',
    GIT_TERMINAL_PROMPT: '0',
  };
}

function isUncPath(path) {
  return path.startsWith('\\\\') || /^[\\/]{2}/.test(path);
}

function gitPaths(input) {
  if (typeof input !== 'string' || !input.trim()) return null;
  if (isUncPath(input)) throw new Error('Expected a local path.');
  const requested = resolve(input);
  if (isUncPath(requested)) throw new Error('Expected a local path.');
  let path;
  try {
    path = canonicalPath(requested);
  } catch {
    return null;
  }
  if (isUncPath(path)) throw new Error('Expected a local path.');
  const status = statIfPresent(path);
  if (!status || !status.isDirectory()) return null;
  let output;
  try {
    output = execFileSync('git', [
      '--no-optional-locks',
      '-c', 'core.fsmonitor=false',
      '-c', 'protocol.allow=never',
      '-c', 'core.pager=cat',
      '-C', path,
      'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir',
    ], { env: gitEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  } catch {
    return null;
  }
  const [rawTop, rawGitDir, rawCommon] = output.trimEnd().split(/\r?\n/);
  if (!rawTop || !rawGitDir || !rawCommon) return null;
  if (isUncPath(rawTop) || isUncPath(rawGitDir) || isUncPath(rawCommon)) return null;
  try {
    const top = canonicalPath(rawTop);
    const gitDir = canonicalPath(rawGitDir);
    const common = canonicalPath(rawCommon);
    if (isUncPath(top) || isUncPath(gitDir) || isUncPath(common)) return null;
    return { top, gitDir, common, isLinkedWorktree: gitDir !== common };
  } catch {
    return null;
  }
}

function repositoryRoot(input) {
  const requested = resolve(input);
  if (requested.startsWith('\\\\')) throw new Error('Expected a local Git repository root.');
  const path = canonicalPath(requested);
  if (path.startsWith('\\\\') || !lstatSync(path).isDirectory() || !statIfPresent(join(path, '.git'))) {
    throw new Error('Expected a local Git repository root.');
  }
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  let top;
  try {
    top = execFileSync('git', ['-C', path, 'rev-parse', '--show-toplevel'], {
      env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    }).replace(/\r?\n$/, '');
  } catch {
    throw new Error('Could not verify the local Git repository root.');
  }
  if (canonicalPath(top) !== path) throw new Error('Expected a local Git repository root.');
  return path;
}

export function openRegistry(home = homedir()) {
  const store = join(canonicalPath(home), '.upshot-dashboard');
  const directory = join(store, 'projects');

  function list() {
    if (!privateDirectory(store) || !privateDirectory(directory)) return [];
    return readdirSync(directory).filter(name => entryName.test(name)).sort().map(name => {
      const { version, id, path, name: label } = readLocalJson(join(directory, name));
      if (version !== 1 || typeof path !== 'string' || resolve(path) !== path
        || id !== idFor(path) || name !== id + '.json' || typeof label !== 'string') {
        throw new Error('Invalid dashboard registration.');
      }
      return { id, path, name: label };
    });
  }

  function find(input, entries = list()) {
    // Match the stored path first so a missing root can still be removed.
    const requested = resolve(input);
    const entry = entries.find(({ id, path }) => id === input || path === requested);
    if (entry) return entry;
    if (process.platform === 'win32' && entries.length && !requested.startsWith('\\\\')) {
      // Resolve only the explicitly requested alias before matching it to the registry.
      let canonical;
      try {
        canonical = canonicalPath(requested);
      } catch {
        // An unavailable alias has no match.
      }
      const alias = entries.find(({ path }) => path === canonical);
      if (alias) return alias;
    }
    throw new Error('Project is not registered. Use a registered ID or path.');
  }

  function register(input, name) {
    const path = repositoryRoot(input);
    const existing = list().find(entry => entry.path === path);
    if (existing) return existing;
    const entry = { id: idFor(path), path, name: name?.trim() || basename(path) };
    privateDirectory(store, true);
    privateDirectory(directory, true);
    writePrivate(join(directory, entry.id + '.json'), JSON.stringify({ version: 1, ...entry }));
    return entry;
  }

  function resolveProject(input = process.cwd()) {
    const target = gitPaths(input);
    if (!target) return { registered: false, ambiguous: false, project: null };
    const entries = list();
    const exact = entries.find(entry => {
      try {
        return canonicalPath(entry.path) === target.top;
      } catch {
        return entry.path === target.top;
      }
    });
    if (exact) return { registered: true, ambiguous: false, project: exact };
    const matches = entries.filter(entry => {
      try {
        const entryCanonical = canonicalPath(entry.path);
        const info = gitPaths(entryCanonical);
        return Boolean(info && info.top === entryCanonical && info.common === target.common);
      } catch {
        return false;
      }
    });
    if (matches.length === 1) return { registered: true, ambiguous: false, project: matches[0] };
    if (matches.length > 1) return { registered: false, ambiguous: true, project: null, matches };
    return { registered: false, ambiguous: false, project: null };
  }

  function inspectWorktree(input, expectedProjectId) {
    if (typeof input !== 'string' || !input.trim()) {
      return { ok: false, reason: 'invalid' };
    }
    if (isUncPath(input)) return { ok: false, reason: 'unc' };
    const requested = resolve(input);
    if (isUncPath(requested)) return { ok: false, reason: 'unc' };
    let target;
    try {
      target = gitPaths(requested);
    } catch {
      return { ok: false, reason: 'unc' };
    }
    if (!target) return { ok: false, reason: 'not-git' };
    if (expectedProjectId !== undefined) {
      if (typeof expectedProjectId !== 'string' || !expectedProjectId) {
        return { ok: false, reason: 'different-repo' };
      }
      const entry = list().find(item => item.id === expectedProjectId);
      if (!entry || isUncPath(entry.path)) return { ok: false, reason: 'different-repo' };
      let entryCanonical;
      let entryInfo;
      try {
        entryCanonical = canonicalPath(entry.path);
        entryInfo = gitPaths(entryCanonical);
      } catch {
        return { ok: false, reason: 'different-repo' };
      }
      if (!entryInfo || entryInfo.top !== entryCanonical || entryInfo.common !== target.common) {
        return { ok: false, reason: 'different-repo' };
      }
      return {
        ok: true,
        isLinkedWorktree: target.isLinkedWorktree,
        worktreeKey: target.isLinkedWorktree ? idFor(target.top) : undefined,
      };
    }
    return { ok: true, isLinkedWorktree: target.isLinkedWorktree, worktreeKey: undefined };
  }

  function linkedWorktreeKey(input, expectedProjectId) {
    if (typeof expectedProjectId !== 'string' || !expectedProjectId) return undefined;
    const result = inspectWorktree(input, expectedProjectId);
    return result.ok ? result.worktreeKey : undefined;
  }

  function remove(input) {
    const entry = find(input);
    unlinkSync(join(directory, entry.id + '.json'));
    return entry;
  }

  return { store, list, find, resolve: resolveProject, inspectWorktree, linkedWorktreeKey, register, remove };
}

export function linkedWorktreeKey(input, expectedProjectId, registryOrHome = homedir()) {
  if (typeof input !== 'string' || !input.trim() || isUncPath(input)) return undefined;
  const registry = registryOrHome && typeof registryOrHome.linkedWorktreeKey === 'function'
    ? registryOrHome
    : openRegistry(registryOrHome);
  return registry.linkedWorktreeKey(input, expectedProjectId);
}
