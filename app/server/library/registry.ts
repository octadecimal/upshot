import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { type BigIntStats, closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

import { z } from 'zod';

import { OPEN_FOR, pull, pulls, type Pull } from "../../shared/checks.ts";
import { originParts, withoutCredentials } from "./git-address.ts";
import { errorCode } from "./input.ts";
import { takeLock } from '../lock/index.ts';
import { openPrivateFolder } from '../private-folder/index.ts';
import { gitRegistrationRoot, runGitText, runGitTextAsync } from '../programs/index.ts';

export interface RegistryEntry {
  id: string;
  path: string;
  name: string;
}

export type Registry = ReturnType<typeof openRegistry>;

const registrationSchema = z.object({
  version: z.literal(1), id: z.string(), path: z.string(), name: z.string(), generation: z.uuid().optional(),
});
const entryName = /^[a-f0-9]{64}\.json$/;
/** The ID of a folder. A linked worktree has it, and a project gets that of the folder it is registered in. */
export const folderId = (path: string) => createHash('sha256').update(path).digest('hex');
export const canonicalPath = realpathSync.native;

/**
 * Names the checkout of a run in a project: the project's ID for its main folder, and the folder's ID for a linked worktree,
 * which `folder` holds. A project keeps its ID when it moves, so a worktree in the folder that it left would have the same
 * one. That worktree gets a name of its own here, and only the registered folder is ever the main one.
 */
export function checkoutName({ id, path }: Pick<RegistryEntry, 'id' | 'path'>, folder?: string): string {
  if (folder === undefined || folder === folderId(path)) return id;
  return folder === id ? folderId('worktree in the folder of ' + id) : folder;
}

/** Whether a registration can hold this path. A path on another machine is refused here, so that nothing later looks there. */
export function isRegistrationPath(path: string): boolean {
  return path !== '' && resolve(path) === path && !path.startsWith('\\\\');
}

function statIfPresent(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

/** Nothing is at the path. A file where a folder was gives the second code. Any other error leaves open what is there. */
function isAbsence(error: unknown): boolean {
  return ['ENOENT', 'ENOTDIR'].includes(String(errorCode(error)));
}

function isPresent(path: string): boolean {
  try {
    return statIfPresent(path) !== undefined;
  } catch (error) {
    if (isAbsence(error)) return false;
    throw error;
  }
}

/** Whether a registered folder is known to be gone from its path: nothing is there, or the path leads to a folder of another name. */
export function isMissingFolder(path: string): boolean {
  try {
    return canonicalPath(path) !== path;
  } catch (error) {
    return isAbsence(error);
  }
}

export function privateDirectory(path: string, create: true): string;
export function privateDirectory(path: string, create?: boolean): string | null;
export function privateDirectory(path: string, create = false): string | null {
  if (create && !statIfPresent(path)) mkdirSync(path, { mode: 0o700, recursive: true });
  const status = statIfPresent(path);
  if (!status) {
    if (create) throw new Error('Unsafe dashboard directory.');
    return null;
  }
  if (!status.isDirectory() || (process.platform !== 'win32' && (status.mode & 0o077) !== 0)) {
    throw new Error('Unsafe dashboard directory.');
  }
  return path;
}

export function readLocalJson(path: string): unknown {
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

function pauseMs(ms: number) {
  Atomics.wait(sleepCell, 0, 0, ms);
}

/** With `flush`, the text is on the disk before it takes the place of the old one, so that a power cut leaves one of the two. */
export function writePrivate(path: string, content: string | Buffer, flush = false) {
  const existing = statIfPresent(path);
  if (existing && (!existing.isFile() || existing.nlink !== 1
    || (process.platform !== 'win32' && (existing.mode & 0o077) !== 0))) {
    throw new Error('Expected a regular private local dashboard file.');
  }
  const pending = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(pending, content, { mode: 0o600, flag: 'wx', flush });
    for (let attempt = 0; ; attempt += 1) {
      try {
        renameSync(pending, path);
        break;
      } catch (error) {
        const code = error instanceof Error && 'code' in error ? error.code : undefined;
        const transient = process.platform === 'win32' && (code === 'EPERM' || code === 'EBUSY');
        if (!transient || attempt >= 4) throw error;
        pauseMs(10 * (2 ** attempt));
      }
    }
  } finally {
    rmSync(pending, { force: true });
  }
}

function isUncPath(path: string) {
  return path.startsWith('\\\\') || /^[\\/]{2}/.test(path);
}

const gitPathArgs = ['rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir'];

const sharingConfigArgs = [
  'config', '--includes', '--null', '--show-scope', '--get-regexp', '^(core\\.repositoryformatversion|remote\\.origin\\.url)$',
];
const proofLifetime = 60_000_000_000n;
const refreshAge = 30_000_000_000n;

interface SharingStamp {
  gitDir: string;
  common: string;
  files: string;
}

interface SharingProof {
  path: string;
  generation: string;
  stamp: SharingStamp;
  url: string | null;
  reason?: 'origin-missing' | 'origin-ambiguous' | undefined;
  readAt: bigint;
}

const sharingProofs = new Map<string, SharingProof>();
const sharingRefreshes = new Map<string, { generation: string; refresh: Promise<void> }>();
let sharingRefreshQueue = Promise.resolve();

function proofStat(path: string) {
  return statSync(path, { bigint: true, throwIfNoEntry: false });
}

function fileStamp(stat: BigIntStats | undefined, identityOnly = false): string {
  if (!stat) return '';
  const identity = [stat.dev, stat.ino];
  return (identityOnly ? identity : [...identity, stat.size, stat.mtimeNs, stat.ctimeNs]).join(':');
}

function pointerPath(path: string, prefix: string, relativeTo: string): string | undefined {
  const file = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const buffer = Buffer.alloc(4097);
    const length = readSync(file, buffer, 0, buffer.length, 0);
    const text = buffer.toString('utf8', 0, length).replace(/[\r\n]+$/, '');
    const target = text.slice(prefix.length);
    if (length === buffer.length || !text.startsWith(prefix) || !target || /[\r\n\0]/.test(target) || isUncPath(target)) return;
    return resolve(relativeTo, target);
  } finally { closeSync(file); }
}

function localCanonical(path: string): string {
  if (!isUncPath(path)) {
    const canonical = canonicalPath(path);
    if (!isUncPath(canonical)) return canonical;
  }
  throw new Error('Expected a local path.');
}

const configStampLimit = 64 * 1024;

function configStamp(path: string): string {
  const stat = proofStat(path);
  if (!stat) return '';
  if (!stat.isFile() || stat.size > configStampLimit) throw new Error('Cannot stamp Git config.');
  const file = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const opened = fstatSync(file, { bigint: true });
    if (!opened.isFile() || fileStamp(opened) !== fileStamp(stat)) throw new Error('Git config changed.');
    const buffer = Buffer.alloc(Number(opened.size) + 1);
    let length = 0;
    while (length < buffer.length) {
      const count = readSync(file, buffer, length, buffer.length - length, null);
      if (!count) break;
      length += count;
    }
    if (BigInt(length) !== opened.size || fileStamp(fstatSync(file, { bigint: true })) !== fileStamp(opened)) {
      throw new Error('Cannot stamp changed Git config.');
    }
    return fileStamp(stat) + ':' + createHash('sha256').update(buffer.subarray(0, length)).digest('hex');
  } finally { closeSync(file); }
}

function sharingStamp(path: string): SharingStamp | undefined {
  try {
    const root = proofStat(path);
    const entry = join(path, '.git');
    const marker = proofStat(entry);
    if (!root?.isDirectory() || !marker) return;
    const directory = marker.isDirectory() ? entry : marker.isFile() ? pointerPath(entry, 'gitdir: ', path) : undefined;
    if (!directory) return;
    const gitDir = localCanonical(directory);
    const commondir = join(gitDir, 'commondir');
    const commonFile = proofStat(commondir);
    const commonPath = !commonFile ? gitDir : commonFile.isFile() ? pointerPath(commondir, '', gitDir) : undefined;
    if (!commonPath) return;
    const common = localCanonical(commonPath);
    if (!proofStat(join(gitDir, 'HEAD'))?.isFile()) return;
    const files = [
      fileStamp(root, true), fileStamp(marker, marker.isDirectory()), fileStamp(commonFile),
      configStamp(join(common, 'config')), configStamp(join(gitDir, 'config.worktree')),
    ].join('|');
    return { gitDir, common, files };
  } catch { return undefined; }
}

function sameStamp(before: SharingStamp, after: SharingStamp | undefined) {
  return before.gitDir === after?.gitDir && before.common === after.common && before.files === after.files;
}

function usableProof(proof: SharingProof | undefined, path: string, generation: string, stamp: SharingStamp | undefined,
  age: bigint, now: bigint): proof is SharingProof {
  return proof?.path === path && proof.generation === generation && now - proof.readAt < age
    && sameStamp(proof.stamp, stamp);
}

function rememberSharing(key: string, path: string, generation: string, stamp: SharingStamp | undefined, after: SharingStamp | undefined,
  readAt: bigint, result: { paths: NonNullable<ReturnType<typeof parseGitPaths>>; url: string | null; reason?: 'origin-missing' | 'origin-ambiguous' | undefined }) {
  if (stamp?.gitDir !== result.paths.gitDir || result.paths.common !== stamp.common || !sameStamp(stamp, after)) return;
  for (const [project, proof] of sharingProofs) {
    if (readAt - proof.readAt >= proofLifetime) sharingProofs.delete(project);
  }
  sharingProofs.set(key, {
    path, generation, stamp, readAt, url: result.url,
    ...(result.reason === undefined ? {} : { reason: result.reason }),
  });
}

function gitPaths(input: unknown) {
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
  if (!status?.isDirectory()) return null;
  let output;
  try {
    output = runGitText(path, gitPathArgs, [], { maxBuffer: 1024 * 1024 });
  } catch {
    return null;
  }
  return parseGitPaths(output);
}

function parseGitPaths(output: string) {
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

function canonicalIfPresent(path: string) {
  try {
    return canonicalPath(path);
  } catch {
    return undefined;
  }
}

function commonOf(path: string) {
  try {
    return gitPaths(path)?.common;
  } catch {
    return undefined;
  }
}

/** The folders that a repository names as its checkouts, also one that cannot find the repository since that moved. */
function checkoutsOf(path: string) {
  const listed = runGitText(path, ['worktree', 'list', '--porcelain', '-z'], [], { maxBuffer: 1024 * 1024 }).split('\0');
  return new Set(listed.flatMap(line => {
    if (!line.startsWith('worktree ')) return [];
    const folder = resolve(line.slice('worktree '.length));
    return isUncPath(folder) ? [] : [canonicalIfPresent(folder) ?? folder];
  }));
}

function repositoryRoot(input: string) {
  const requested = resolve(input);
  if (requested.startsWith('\\\\')) throw new Error('Expected a local Git repository root.');
  let path;
  try {
    path = canonicalPath(requested);
  } catch {
    throw new Error('Expected a local Git repository root.');
  }
  if (path.startsWith('\\\\') || !lstatSync(path).isDirectory() || !statIfPresent(join(path, '.git'))) {
    throw new Error('Expected a local Git repository root.');
  }
  let top;
  try {
    top = gitRegistrationRoot(path).replace(/\r?\n$/, '');
  } catch {
    throw new Error('Could not verify the local Git repository root.');
  }
  if (canonicalPath(top) !== path) throw new Error('Expected a local Git repository root.');
  return path;
}

export function openRegistry(home = homedir()) {
  const store = join(canonicalPath(home), '.upshot-dashboard');
  const directory = join(store, 'projects');

  function record(name: string) {
    const input = readLocalJson(join(directory, name));
    if (input === null) throw new TypeError("Cannot destructure property 'version' of 'readLocalJson(...)' as it is null.");
    const entry = registrationSchema.safeParse(input).data;
    if (!entry || !isRegistrationPath(entry.path) || name !== entry.id + '.json') {
      throw new Error('Invalid dashboard registration.');
    }
    return entry;
  }

  function records() {
    if (!privateDirectory(store) || !privateDirectory(directory)) return [];
    return readdirSync(directory).filter(name => entryName.test(name)).sort().map(record);
  }

  function list(): RegistryEntry[] {
    return records().map(({ id, path, name }) => ({ id, path, name }));
  }

  function change<Result>(action: () => Result): Result {
    const release = takeLock(openPrivateFolder(home, { create: true }), 'registrations.lock');
    if (release === null) throw new Error('Registrations are changing. Try again.');
    try { return action(); }
    finally { release(); }
  }

  function find(input: string, entries = list()) {
    // Match the stored path first so a missing root can still be removed.
    const requested = resolve(input);
    const entry = entries.find(({ id, path }) => id === input || path === requested);
    if (entry) return entry;
    if (process.platform === 'win32' && entries.length && !requested.startsWith('\\\\')) {
      // Resolve only the explicitly requested alias before matching it to the registry.
      let canonical: string | undefined;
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

  function register(input: string, name?: string) {
    const path = repositoryRoot(input);
    return change(() => {
      const entries = list();
      const existing = entries.find(entry => entry.path === path);
      if (existing) return existing;
      const label = name?.trim();
      const own = folderId(path);
      // A project that left this folder keeps the ID that it got here.
      const id = entries.some(entry => entry.id === own) ? randomBytes(32).toString('hex') : own;
      const entry = { id, path, name: label === '' || label === undefined ? basename(path) : label };
      privateDirectory(directory, true);
      writePrivate(join(directory, entry.id + '.json'), JSON.stringify({ version: 1, ...entry, generation: randomUUID() }));
      return entry;
    });
  }

  /**
   * Tells where a registered project went, and changes nothing without `confirmed`. The project keeps its ID, and all of its
   * records go by that. A copy is refused, because two folders cannot both be the project.
   */
  function move(input: string, to: string, confirmed = false) {
    const path = repositoryRoot(to);
    const look = () => {
      const entries = records();
      const { id } = find(input, entries);
      const entry = entries.find(one => one.id === id);
      if (!entry) throw new Error('Invalid dashboard registration.');
      if (entry.path === path) throw new Error('This project is already registered in that folder.');
      // Both paths can lead to one folder, as when only the case of its name changed.
      if (canonicalIfPresent(entry.path) !== path && isPresent(join(entry.path, '.git'))) {
        throw new Error('The old folder still holds a Git repository, so the new one is a copy. Remove what is left in ' + entry.path + ' first, or register the copy as a project of its own.');
      }
      const target = gitPaths(path);
      if (target?.top !== path) throw new Error('Could not verify the local Git repository root.');
      if (target.isLinkedWorktree) throw new Error('The new folder is a linked worktree. Give the main folder of the repository.');
      const checkouts = checkoutsOf(path);
      const other = entries.find(one => one.id !== id
        && (checkouts.has(canonicalIfPresent(one.path) ?? one.path) || commonOf(one.path) === target.common));
      if (other) {
        throw new Error('The new folder ' + (other.path === path ? 'is registered already' : 'shares its Git folder with another project') + ', as ' + other.name
          + '. Run upshot dashboard remove ' + other.id + ' first. That project then loses its records.');
      }
      let url: string | null = null;
      try { url = sharingOrigin(path); }
      catch {
        // A healthy repository without a format version or an origin still moves. A folder that is gone doesn't.
        if (gitPaths(path)?.top !== path) throw new Error('Could not verify the local Git repository root.');
      }
      if (confirmed) writePrivate(join(directory, id + '.json'), JSON.stringify({ ...entry, path }), true);
      return { moved: confirmed, project: id, name: entry.name, from: entry.path, to: path, origin: url === null ? null : withoutCredentials(url) };
    };
    return confirmed ? change(look) : look();
  }

  /** Private selection for sharing. Only an explicit approval initializes a legacy generation. */
  function sharingProject(input: string, approve = false) {
    const read = () => {
      const entries = records();
      const { id, path } = find(input, entries);
      const entry = entries.find(one => one.id === id);
      if (!entry) throw new Error('The registered Git repository is unavailable.');
      const url = sharingOrigin(path);
      if (url === null) throw new Error('Choose one fetch URL for origin before approving sharing.');
      const generation = entry.generation ?? (approve ? randomUUID() : undefined);
      if (approve && !entry.generation) writePrivate(join(directory, id + '.json'), JSON.stringify({ ...entry, generation }));
      return { id, generation, url };
    };
    return approve ? change(read) : read();
  }

  /** A missing record or different generation is definitive. A failed read leaves the decision pending. */
  function sharingPath(id: string, generation: string): string | null {
    const name = id + '.json';
    if (!entryName.test(name) || !privateDirectory(store) || !privateDirectory(directory)) throw new Error('Registrations are unavailable.');
    if (!statIfPresent(join(directory, name))) return null;
    const entry = record(name);
    return entry.generation === generation ? entry.path : null;
  }

  function inspectSharing(id: string, generation: string): string | null {
    const path = sharingPath(id, generation);
    return path === null ? null : sharingOrigin(path);
  }

  async function inspectSharingAsync(id: string, generation: string): Promise<string | null> {
    const path = sharingPath(id, generation);
    return path === null ? null : (await readSharingAsync(path)).url;
  }

  function checkedSharingPath(id: string, generation: string): string | null {
    const path = sharingPath(id, generation);
    if (path !== null && localCanonical(path) !== path) throw new Error('The registered Git repository is unavailable.');
    return path;
  }

  function checkSharingStatus(id: string, generation: string): { url: string } | { url: null; reason: 'origin-missing' | 'origin-ambiguous' | 'registration-changed' } {
    const key = join(directory, id + '.json');
    const path = checkedSharingPath(id, generation);
    if (path === null) return { url: null, reason: 'registration-changed' };
    const proof = sharingProofs.get(key);
    const stamp = sharingStamp(path);
    const readAt = process.hrtime.bigint();
    if (usableProof(proof, path, generation, stamp, proofLifetime, readAt)) {
      return proof.url !== null ? { url: proof.url } : { url: null, reason: proof.reason ?? 'origin-missing' };
    }
    sharingProofs.delete(key);
    const result = readSharing(path);
    const after = sharingStamp(path);
    if (stamp === undefined ? after !== undefined : after === undefined || !sameStamp(stamp, after)) {
      throw new Error('Git config changed during read.');
    }
    rememberSharing(key, path, generation, stamp, after, readAt, result);
    return result.url !== null ? { url: result.url } : { url: null, reason: result.reason };
  }

  function checkSharing(id: string, generation: string): string | null {
    return checkSharingStatus(id, generation).url;
  }

  async function refreshSharing(id: string, generation: string): Promise<void> {
    if (checkedSharingPath(id, generation) === null) return;
    const key = join(directory, id + '.json');
    const pending = sharingRefreshes.get(key);
    if (pending?.generation === generation) return pending.refresh;
    const refresh = sharingRefreshQueue.then(async () => {
      const path = checkedSharingPath(id, generation);
      if (path === null) return;
      const previous = sharingProofs.get(key);
      const stamp = sharingStamp(path);
      const readAt = process.hrtime.bigint();
      if (usableProof(previous, path, generation, stamp, refreshAge, readAt)) return;
      const result = await readSharingAsync(path);
      // A synchronous check may have replaced the proof while Git was running.
      if (sharingProofs.get(key) === previous && checkedSharingPath(id, generation) === path) {
        sharingProofs.delete(key);
        rememberSharing(key, path, generation, stamp, sharingStamp(path), readAt, result);
      }
    }).catch(() => undefined).finally(() => {
      if (sharingRefreshes.get(key)?.refresh === refresh) sharingRefreshes.delete(key);
    });
    sharingRefreshes.set(key, { generation, refresh });
    sharingRefreshQueue = refresh;
    return refresh;
  }

  function rotateGenerations() {
    change(() => {
      for (const entry of records()) {
        writePrivate(join(directory, entry.id + '.json'), JSON.stringify({ ...entry, generation: randomUUID() }));
      }
    });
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
        return info?.top === entryCanonical && info.common === target.common;
      } catch {
        return false;
      }
    });
    const [match] = matches;
    if (matches.length === 1 && match) return { registered: true, ambiguous: false, project: match };
    if (matches.length > 1) return { registered: false, ambiguous: true, project: null, matches };
    return { registered: false, ambiguous: false, project: null };
  }

  function inspectWorktree(input: unknown, expectedProjectId?: unknown) {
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
      if (entryInfo?.top !== entryCanonical || entryInfo.common !== target.common) {
        return { ok: false, reason: 'different-repo' };
      }
      return {
        ok: true,
        isLinkedWorktree: target.isLinkedWorktree,
        worktreeKey: target.isLinkedWorktree ? folderId(target.top) : undefined,
      };
    }
    return { ok: true, isLinkedWorktree: target.isLinkedWorktree, worktreeKey: undefined };
  }

  function linkedWorktreeKey(input: unknown, expectedProjectId: unknown) {
    if (typeof expectedProjectId !== 'string' || !expectedProjectId) return undefined;
    const result = inspectWorktree(input, expectedProjectId);
    return result.ok ? result.worktreeKey : undefined;
  }

  /**
   * Removes a registration. `forget` deletes what else is kept of the project. It runs first, and when it fails nothing is
   * removed. It runs again once the project is gone, for what a page added in between, and then its failure is the caller's to tell.
   */
  function remove(input: string, forget: (id: string) => void = () => undefined) {
    return change(() => {
      const entry = find(input);
      forget(entry.id);
      unlinkSync(join(directory, entry.id + '.json'));
      forget(entry.id);
      return entry;
    });
  }

  function associations(id: string) {
    if (!entryName.test(id + ".json")) throw new Error("Invalid project.");
    const file = "pulls-" + id + ".json";
    const folder = openPrivateFolder(home, { create: false });
    const text = folder?.read(file);
    const rows = text ? z.array(pull.extend({ generation: z.uuid(), confirmed: z.int().nonnegative() })).max(16).parse(JSON.parse(text)) : [];
    return { file, rows, recorded: !!text };
  }

  function hasPullRecord(id: string) { return associations(id).recorded; }

  function currentPulls(id: string, now: number) {
    const { rows } = associations(id);
    if (!rows.length) return [];
    const entry = records().find(entry => entry.id === id);
    if (!entry) throw new Error('Project is not registered.');
    const { generation } = entry;
    const url = generation === undefined ? sharingProject(id).url : checkSharing(id, generation);
    if (url === null) throw new Error('Choose one fetch URL for origin before approving sharing.');
    return pulls.parse(rows.flatMap(({ generation: saved, confirmed, ...item }) =>
      generation === saved && matchesOrigin(url, item.repository) && confirmed <= now && confirmed + OPEN_FOR > now ? [item] : []));
  }

  async function refreshPulls(id: string) {
    if (!associations(id).rows.length) return;
    const generation = records().find(entry => entry.id === id)?.generation;
    if (generation) await refreshSharing(id, generation);
  }

  function publishPull(id: string, item: Pull, withdraw: boolean) {
    const { generation, url } = sharingProject(id, true);
    if (!generation || !matchesOrigin(url, item.repository)) throw new Error("Pull request does not match the registered GitHub origin.");
    change(() => {
      if (inspectSharing(id, generation) !== url) throw new Error("Registration changed.");
      const { file, rows } = associations(id);
      const next = rows.filter(row => {
        if (row.generation !== generation || row.confirmed + OPEN_FOR <= item.published) return false;
        if (withdraw) return row.run !== item.run || row.number !== item.number;
        return row.number !== item.number && !row.refs.some(ref => item.refs.includes(ref));
      });
      if (!withdraw) {
        const repository = originName(url);
        if (!repository) throw new Error("Unverified repository.");
        next.push({ ...item, repository, generation, confirmed: item.published });
      }
      if (Buffer.byteLength(JSON.stringify(next)) > 20_000) throw new Error("Too many linked slices.");
      if (next.length > 16) throw new Error("Too many open pull requests.");
      openPrivateFolder(home, { create: true }).write(file, JSON.stringify(next));
    });
  }

  async function confirmPull(id: string, item: Pull, at: number | null, live = () => true): Promise<boolean> {
    const matches = (row: Pull) => row.run === item.run && row.number === item.number && row.published === item.published;
    const { rows } = associations(id);
    const target = rows.find(matches);
    if (!target) return false;
    const path = checkedSharingPath(id, target.generation);
    if (path === null) return false;
    const { url } = await readSharingAsync(path);
    if (url === null || !matchesOrigin(url, item.repository) || !live()) return false;
    return change(() => {
      if (checkedSharingPath(id, target.generation) !== path) return false;
      const { file, rows } = associations(id);
      const row = rows.find(one => matches(one) && one.generation === target.generation);
      if (!row) return false;
      if (at !== null) row.confirmed = at;
      else rows.splice(rows.indexOf(row), 1);
      openPrivateFolder(home, { create: true }).write(file, JSON.stringify(rows));
      return true;
    });
  }

  return { publishPull, currentPulls, refreshPulls, confirmPull, hasPullRecord, store, list, find, resolve: resolveProject, inspectWorktree, linkedWorktreeKey, register, move, remove, sharingProject, inspectSharing, inspectSharingAsync, checkSharing, checkSharingStatus, refreshSharing, rotateGenerations };
}

function originName(url: string) {
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com(?::22)?\/)([\w.-]+\/[\w.-]+)$/i.exec(url);
  return match?.[1]?.replace(/\.git$/, "");
}

function matchesOrigin(url: string, repository: string) {
  return originName(url)?.toLowerCase() === repository.toLowerCase();
}

function sharingOrigin(path: string): string | null {
  return readSharing(path).url;
}

function readSharing(path: string) {
  const paths = gitPaths(path);
  if (paths?.top !== path) throw new Error('The registered Git repository is unavailable.');
  const text = runGitText(path, sharingConfigArgs, [], { maxBuffer: 16_384 });
  return { paths, ...parseSharingConfig(text) };
}

async function readSharingAsync(path: string) {
  if (localCanonical(path) !== path) throw new Error('The registered Git repository is unavailable.');
  const paths = parseGitPaths(await runGitTextAsync(path, gitPathArgs, { maxBuffer: 1024 * 1024 }));
  if (paths?.top !== path) throw new Error('The registered Git repository is unavailable.');
  const text = await runGitTextAsync(path, sharingConfigArgs, { maxBuffer: 16_384 });
  return { paths, ...parseSharingConfig(text) };
}

/** Only the identity of a single fetch origin can count as evidence in the PC's Hub. */
export function hubOrigin(path: string) {
  try {
    const url = sharingOrigin(path);
    const parts = url === null ? undefined : originParts(url);
    if (parts) return { host: parts.host, repository: parts.repository.toLowerCase() };
  } catch {
    // A missing or unreadable origin supplies no evidence. Errors can contain credentials.
  }
  return undefined;
}

function parseSharingConfig(text: string): { url: string; reason?: undefined } | { url: null; reason: 'origin-missing' | 'origin-ambiguous' } {
  if (text === '' || !text.endsWith('\0')) throw new Error('The registered Git repository configuration is unavailable.');
  const parts = text.slice(0, -1).split('\0');
  if (parts.length === 0 || parts.length % 2 !== 0) throw new Error('The registered Git repository configuration is unavailable.');
  let hasRepoProof = false;
  const urls: string[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const scope = parts[i];
    const entry = parts[i + 1];
    if (scope === undefined || entry === undefined) throw new Error('The registered Git repository configuration is unavailable.');
    const newline = entry.indexOf('\n');
    const key = (newline === -1 ? entry : entry.slice(0, newline)).toLowerCase();
    const value = newline === -1 ? undefined : entry.slice(newline + 1);
    const repoScope = scope === 'local' || scope === 'worktree';
    if (key === 'core.repositoryformatversion') {
      if (repoScope) hasRepoProof = true;
    } else if (key === 'remote.origin.url') {
      if (value === undefined || value === '') throw new Error('The registered Git repository configuration is unavailable.');
      if (repoScope) hasRepoProof = true;
      urls.push(value);
    } else {
      throw new Error('Unexpected Git configuration key.');
    }
  }
  if (!hasRepoProof) throw new Error('The registered Git repository configuration is unavailable.');
  if (urls.length === 1 && urls[0] !== undefined && urls[0] !== '') return { url: urls[0] };
  return { url: null, reason: urls.length > 1 ? 'origin-ambiguous' : 'origin-missing' };
}

export function linkedWorktreeKey(input: unknown, expectedProjectId: unknown, registryOrHome: Registry | string = homedir()) {
  if (typeof input !== 'string' || !input.trim() || isUncPath(input)) return undefined;
  const registry = typeof registryOrHome === 'string' ? openRegistry(registryOrHome) : registryOrHome;
  return registry.linkedWorktreeKey(input, expectedProjectId);
}
