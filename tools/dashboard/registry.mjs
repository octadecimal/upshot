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

  function remove(input) {
    const entry = find(input);
    unlinkSync(join(directory, entry.id + '.json'));
    return entry;
  }

  return { store, list, find, register, remove };
}
