import { randomUUID } from 'node:crypto';
import {
  lstatSync,
  type Stats,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';

export const CODEX_HOOK_EVENTS = Object.freeze([
  'UserPromptSubmit',
  'Stop',
  'Interrupt',
  'SessionEnd',
]);

// Anchored matcher recognizing only Upshot-owned command entries for scripts/codex-activity-hook.cjs.
export const UPSHOT_CODEX_COMMAND_PATTERN = /^\s*node\s+(?:"([^"\r\n]*[\\/]scripts[\\/]codex-activity-hook\.cjs)"|([^\s"'`;&|]*[\\/]scripts[\\/]codex-activity-hook\.cjs))\s*$/;

export const CODEX_TRUST_NOTE = 'Approve (or re-approve after path updates) Upshot hooks once via /hooks in Codex and confirm [features] hooks is not disabled.';

import { arraySchema, errorCode, errorMessage, recordSchema } from './input.ts';

interface CodexHomeOptions {
  homeDir?: string;
  env?: NodeJS.ProcessEnv;
}

interface CodexHookOptions extends CodexHomeOptions {
  pluginRoot?: string;
  createCodexHome?: boolean;
}

export interface CodexStatus {
  registered: boolean;
  targetExists: boolean;
  commandCurrent: boolean;
  trustNote: string;
  trustRequired?: boolean;
  registrationError?: string;
  deregistrationError?: string;
  manualCleanupNote?: string;
  skipped?: boolean;
  reason?: string;
  ok?: boolean;
  changed?: boolean;
}

type HookCommand =
  | { available: true; pathInvalid: false; scriptPath: string; posixScriptPath: string; command: string }
  | { available: boolean; pathInvalid: boolean; error: string };

const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/;
const UNSAFE_COMMAND_PATH_CHARS = /[\x00-\x1f\x7f-\x9f"'`$;&|<>]/;
const sleepCell = new Int32Array(new SharedArrayBuffer(4));

function pauseMs(ms: number) {
  Atomics.wait(sleepCell, 0, 0, ms);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return recordSchema.safeParse(value).success;
}

function isUncPath(value: unknown) {
  return typeof value === 'string' && (value.startsWith('\\\\') || /^[\\/]{2}/.test(value));
}

export function isUpshotCodexHookEntry(entry: unknown): entry is Record<string, unknown> & { command: string } {
  return (
    isPlainObject(entry)
    && entry['type'] === 'command'
    && typeof entry['command'] === 'string'
    && UPSHOT_CODEX_COMMAND_PATTERN.test(entry['command'])
  );
}

export function extractUpshotScriptPath(command: unknown) {
  if (typeof command !== 'string') return null;
  const match = UPSHOT_CODEX_COMMAND_PATTERN.exec(command);
  return match ? (match[1] ?? match[2] ?? null) : null;
}

export function resolveCodexHome({ homeDir = homedir(), env = process.env }: CodexHomeOptions = {}) {
  const envCodexHome = env['CODEX_HOME'];
  if (typeof envCodexHome === 'string' && envCodexHome.trim().length > 0) {
    if (CONTROL_CHARS.test(envCodexHome)) {
      throw new Error('Unsafe CODEX_HOME: control characters are not allowed.');
    }
    if (isUncPath(envCodexHome)) {
      throw new Error('Unsafe CODEX_HOME: UNC paths are not allowed.');
    }
    const resolved = resolve(envCodexHome);
    if (isUncPath(resolved)) {
      throw new Error('Unsafe CODEX_HOME: UNC paths are not allowed.');
    }
    return resolved;
  }

  if (typeof homeDir !== 'string' || !homeDir.trim() || CONTROL_CHARS.test(homeDir) || isUncPath(homeDir)) {
    throw new Error('Unsafe home directory for Codex hooks.');
  }
  let resolvedHome = resolve(homeDir);
  if (isUncPath(resolvedHome)) {
    throw new Error('Unsafe home directory for Codex hooks.');
  }
  try {
    resolvedHome = realpathSync.native(resolvedHome);
  } catch {
    // Keep resolved path when homeDir is not yet canonicalizable.
  }
  if (isUncPath(resolvedHome)) {
    throw new Error('Unsafe home directory for Codex hooks.');
  }
  return join(resolvedHome, '.codex');
}

function validateCodexHomeDir(codexHome: string, { create = false } = {}) {
  let stat = lstatSync(codexHome, { throwIfNoEntry: false });
  if (!stat) {
    if (!create) return { exists: false, dir: codexHome };
    mkdirSync(codexHome, { recursive: true, mode: 0o700 });
    stat = lstatSync(codexHome, { throwIfNoEntry: false });
  }
  if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error('Unsafe Codex home directory: expected a regular directory, not a symlink or file.');
  }
  if (process.platform !== 'win32' && (stat.mode & 0o022) !== 0) {
    throw new Error('Unsafe Codex home directory: directory must not be group- or world-writable.');
  }
  const canonical = realpathSync.native(codexHome);
  if (isUncPath(canonical)) {
    throw new Error('Unsafe Codex home directory: UNC paths are not allowed.');
  }
  return { exists: true, dir: codexHome };
}

function assertSafeCodexHooksStat(stat: Stats) {
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error('Unsafe Codex hooks.json: expected a regular file, not a symlink or directory.');
  }
  if (stat.nlink !== 1) {
    throw new Error('Unsafe Codex hooks.json: hardlinked files are not allowed.');
  }
  if (process.platform !== 'win32' && (stat.mode & 0o022) !== 0) {
    throw new Error('Unsafe Codex hooks.json: file must not be group- or world-writable.');
  }
}

function readAndValidateCodexHooksFile(hooksFile: string): { exists: true; data: Record<string, unknown> } | { exists: false; data: null } {
  const stat = lstatSync(hooksFile, { throwIfNoEntry: false });
  if (!stat) return { exists: false, data: null };
  assertSafeCodexHooksStat(stat);

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(hooksFile, 'utf8'));
  } catch {
    throw new Error('Malformed JSON in Codex hooks.json.');
  }
  if (!isPlainObject(parsed)) {
    throw new Error('Malformed Codex hooks.json: expected a top-level JSON object.');
  }
  if (Object.hasOwn(parsed, 'hooks')) {
    if (!isPlainObject(parsed['hooks'])) {
      throw new Error('Malformed Codex hooks.json: expected "hooks" to be a JSON object.');
    }
    for (const [eventName, groups] of Object.entries(parsed['hooks'])) {
      const values = arraySchema.safeParse(groups).data;
      if (!values) {
        throw new Error(`Malformed Codex hooks.json: expected "hooks.${eventName}" to be an array.`);
      }
      if (CODEX_HOOK_EVENTS.includes(eventName)) {
        for (const group of values) {
          if (!isPlainObject(group)) {
            throw new Error(`Malformed Codex hooks.json: expected each entry in "hooks.${eventName}" to be an object.`);
          }
          if (Object.hasOwn(group, 'hooks') && !Array.isArray(group['hooks'])) {
            throw new Error(`Malformed Codex hooks.json: expected "hooks" array inside "hooks.${eventName}" group.`);
          }
        }
      }
    }
  }
  return { exists: true, data: parsed };
}

function writeCodexHooksFile(hooksFile: string, content: string) {
  const existing = lstatSync(hooksFile, { throwIfNoEntry: false });
  if (existing) assertSafeCodexHooksStat(existing);
  const pending = hooksFile + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(pending, content, { mode: 0o600, flag: 'wx' });
    for (let attempt = 0; ; attempt += 1) {
      try {
        renameSync(pending, hooksFile);
        break;
      } catch (error) {
        const transient = process.platform === 'win32' && (errorCode(error) === 'EPERM' || errorCode(error) === 'EBUSY');
        if (!transient || attempt >= 4) throw error;
        pauseMs(10 * (2 ** attempt));
      }
    }
  } finally {
    rmSync(pending, { force: true });
  }
}

export function resolveCodexHookCommand(pluginRoot: unknown): HookCommand {
  if (typeof pluginRoot !== 'string' || !pluginRoot.trim() || isUncPath(pluginRoot)) {
    return {
      available: false,
      pathInvalid: false,
      error: 'Cannot enable Codex activity hook: scripts/codex-activity-hook.cjs is not installed in this plugin root.',
    };
  }
  let realRoot;
  let realScript;
  try {
    realRoot = realpathSync.native(pluginRoot);
    if (isUncPath(realRoot)) {
      return {
        available: false,
        pathInvalid: false,
        error: 'Cannot enable Codex activity hook: plugin root must be a local non-UNC path.',
      };
    }
    const scriptPath = join(realRoot, 'scripts', 'codex-activity-hook.cjs');
    const stat = lstatSync(scriptPath, { throwIfNoEntry: false });
    if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) {
      return {
        available: false,
        pathInvalid: false,
        error: 'Cannot enable Codex activity hook: scripts/codex-activity-hook.cjs is not installed in this plugin root.',
      };
    }
    realScript = realpathSync.native(scriptPath);
    const prefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
    if (!realScript.startsWith(prefix) || isUncPath(realScript)) {
      return {
        available: false,
        pathInvalid: false,
        error: 'Cannot enable Codex activity hook: scripts/codex-activity-hook.cjs resolves outside the plugin root.',
      };
    }
  } catch {
    return {
      available: false,
      pathInvalid: false,
      error: 'Cannot enable Codex activity hook: scripts/codex-activity-hook.cjs is not installed in this plugin root.',
    };
  }

  const posixScriptPath = process.platform === 'win32' ? realScript.replace(/\\/g, '/') : realScript;
  if (
    UNSAFE_COMMAND_PATH_CHARS.test(realRoot)
    || UNSAFE_COMMAND_PATH_CHARS.test(posixScriptPath)
    || (process.platform !== 'win32' && realScript.includes('\\'))
  ) {
    return {
      available: true,
      pathInvalid: true,
      error: 'Cannot register Codex activity hook: plugin root path contains unsupported control characters or shell metacharacters.',
    };
  }

  const command = `node "${posixScriptPath}"`;
  if (!UPSHOT_CODEX_COMMAND_PATTERN.test(command)) {
    return {
      available: true,
      pathInvalid: true,
      error: 'Cannot register Codex activity hook: formatted hook command failed validation.',
    };
  }

  return {
    available: true,
    pathInvalid: false,
    scriptPath: realScript,
    posixScriptPath,
    command,
  };
}

function isRegularSingleLinkTarget(scriptPath: unknown) {
  if (typeof scriptPath !== 'string' || !scriptPath.trim() || CONTROL_CHARS.test(scriptPath) || isUncPath(scriptPath)) {
    return false;
  }
  try {
    const stat = lstatSync(scriptPath, { throwIfNoEntry: false });
    return Boolean(stat && stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1);
  } catch {
    return false;
  }
}

function codexHooksDisplayPath(env: NodeJS.ProcessEnv) {
  return typeof env['CODEX_HOME'] === 'string' && env['CODEX_HOME'].trim().length > 0
    ? '$CODEX_HOME/hooks.json'
    : '~/.codex/hooks.json';
}

function updateUpshotEntriesInPlace(groups: unknown[], expectedCommand: string) {
  let replacedFirst = false;
  let changed = false;
  const nextGroups = [];

  for (const group of groups) {
    const hooks = isPlainObject(group) ? arraySchema.safeParse(group['hooks']).data : undefined;
    if (hooks) {
      let groupRemovedDuplicate = false;
      let groupChanged = false;
      const nextHooks = [];
      for (const entry of hooks) {
        if (isUpshotCodexHookEntry(entry)) {
          if (!replacedFirst) {
            replacedFirst = true;
            if (entry.command === expectedCommand) {
              nextHooks.push(entry);
            } else {
              nextHooks.push({ ...entry, command: expectedCommand });
              groupChanged = true;
              changed = true;
            }
          } else {
            groupRemovedDuplicate = true;
            groupChanged = true;
            changed = true;
          }
        } else {
          nextHooks.push(entry);
        }
      }
      if (groupRemovedDuplicate && nextHooks.length === 0) {
        continue;
      }
      nextGroups.push(groupChanged ? { ...(isPlainObject(group) ? group : {}), hooks: nextHooks } : group);
    } else {
      nextGroups.push(group);
    }
  }

  if (!replacedFirst) {
    nextGroups.push({
      hooks: [
        {
          type: 'command',
          command: expectedCommand,
        },
      ],
    });
    changed = true;
  }

  return { groups: nextGroups, changed };
}

export function inspectCodexHooks({ homeDir = homedir(), env = process.env, pluginRoot }: CodexHookOptions = {}): CodexStatus {
  try {
    const codexHome = resolveCodexHome({ homeDir, env });
    const dirState = validateCodexHomeDir(codexHome, { create: false });
    if (!dirState.exists) {
      return {
        registered: false,
        targetExists: false,
        commandCurrent: false,
        trustNote: CODEX_TRUST_NOTE,
      };
    }

    const hooksFile = join(codexHome, 'hooks.json');
    const fileState = readAndValidateCodexHooksFile(hooksFile);
    if (!fileState.exists) {
      return {
        registered: false,
        targetExists: false,
        commandCurrent: false,
        trustNote: CODEX_TRUST_NOTE,
      };
    }

    const hooksObj = isPlainObject(fileState.data['hooks']) ? fileState.data['hooks'] : {};
    const matchesByEvent = new Map<string, (Record<string, unknown> & { command: string })[]>();
    for (const event of CODEX_HOOK_EVENTS) {
      const groups = arraySchema.safeParse(hooksObj[event]).data ?? [];
      const found = [];
      for (const group of groups) {
        const hooks = isPlainObject(group) ? arraySchema.safeParse(group['hooks']).data : undefined;
        for (const entry of hooks ?? []) {
          if (isUpshotCodexHookEntry(entry)) found.push(entry);
        }
      }
      matchesByEvent.set(event, found);
    }

    const registered = CODEX_HOOK_EVENTS.every(event => (matchesByEvent.get(event)?.length ?? 0) > 0);
    const allMatches = CODEX_HOOK_EVENTS.flatMap(event => matchesByEvent.get(event) ?? []);
    const allPaths = allMatches.map(entry => extractUpshotScriptPath(entry.command));
    const targetExists = allPaths.length > 0 && allPaths.every(scriptPath => isRegularSingleLinkTarget(scriptPath));

    let expectedCommand = null;
    if (pluginRoot !== undefined) {
      const resolved = resolveCodexHookCommand(pluginRoot);
      if ('command' in resolved) {
        expectedCommand = resolved.command;
      }
    }
    const commandCurrent = (registered
      && expectedCommand !== null
      && allMatches.every(entry => entry.command === expectedCommand));

    return {
      registered,
      targetExists,
      commandCurrent,
      trustNote: CODEX_TRUST_NOTE,
    };
  } catch (error) {
    return {
      registered: false,
      targetExists: false,
      commandCurrent: false,
      trustNote: CODEX_TRUST_NOTE,
      registrationError: errorMessage(error),
    };
  }
}

function stripUpshotEntriesFromGroups(groups: unknown[]) {
  let removed = false;
  const keptGroups = [];
  for (const group of groups) {
    const hooks = isPlainObject(group) ? arraySchema.safeParse(group['hooks']).data : undefined;
    if (hooks) {
      const keptHooks = hooks.filter(entry => !isUpshotCodexHookEntry(entry));
      if (keptHooks.length !== hooks.length) {
        removed = true;
        if (keptHooks.length > 0) {
          keptGroups.push({ ...(isPlainObject(group) ? group : {}), hooks: keptHooks });
        }
      } else {
        keptGroups.push(group);
      }
    } else {
      keptGroups.push(group);
    }
  }
  return { groups: keptGroups, removed };
}

export function registerCodexHooks({
  homeDir = homedir(),
  env = process.env,
  pluginRoot,
  createCodexHome = false,
}: CodexHookOptions = {}): CodexStatus {
  const codexHome = resolveCodexHome({ homeDir, env });
  if (!createCodexHome) {
    const dirState = validateCodexHomeDir(codexHome, { create: false });
    if (!dirState.exists) {
      return {
        skipped: true,
        reason: 'codex-home-absent',
        registered: false,
        targetExists: false,
        commandCurrent: false,
        trustNote: CODEX_TRUST_NOTE,
      };
    }
  }

  const resolved = resolveCodexHookCommand(pluginRoot);
  if ('error' in resolved) {
    throw new Error(resolved.error);
  }

  if (createCodexHome) {
    validateCodexHomeDir(codexHome, { create: true });
  }

  const hooksFile = join(codexHome, 'hooks.json');
  const { exists, data } = readAndValidateCodexHooksFile(hooksFile);
  const rootObj: Record<string, unknown> = exists ? { ...data } : {};
  const hooks = recordSchema.safeParse(rootObj['hooks']).data;
  const nextHooks = { ...hooks };
  let changed = !exists || !hooks;

  for (const event of CODEX_HOOK_EVENTS) {
    const existingGroups = arraySchema.safeParse(nextHooks[event]).data;
    const updated = updateUpshotEntriesInPlace(existingGroups ?? [], resolved.command);
    if (!existingGroups || updated.changed) {
      nextHooks[event] = updated.groups;
      changed = true;
    }
  }

  if (changed) {
    rootObj['hooks'] = nextHooks;
    writeCodexHooksFile(hooksFile, JSON.stringify(rootObj, null, 2) + '\n');
  }

  return {
    skipped: false,
    registered: true,
    targetExists: true,
    commandCurrent: true,
    trustRequired: true,
    trustNote: CODEX_TRUST_NOTE,
  };
}

export function deregisterCodexHooks({ homeDir = homedir(), env = process.env }: CodexHomeOptions = {}): CodexStatus {
  try {
    const codexHome = resolveCodexHome({ homeDir, env });
    const dirState = validateCodexHomeDir(codexHome, { create: false });
    if (!dirState.exists) {
      return {
        ok: true,
        changed: false,
        registered: false,
        targetExists: false,
        commandCurrent: false,
        trustNote: CODEX_TRUST_NOTE,
      };
    }

    const hooksFile = join(codexHome, 'hooks.json');
    const { exists, data } = readAndValidateCodexHooksFile(hooksFile);
    if (!exists || !isPlainObject(data['hooks'])) {
      return {
        ok: true,
        changed: false,
        registered: false,
        targetExists: false,
        commandCurrent: false,
        trustNote: CODEX_TRUST_NOTE,
      };
    }

    const nextHooks = new Map(Object.entries(data['hooks']));
    let changed = false;
    for (const event of CODEX_HOOK_EVENTS) {
      if (!nextHooks.has(event)) continue;
      const { groups, removed } = stripUpshotEntriesFromGroups(arraySchema.safeParse(nextHooks.get(event)).data ?? []);
      if (removed) {
        changed = true;
        if (groups.length > 0) {
          nextHooks.set(event, groups);
        } else {
          nextHooks.delete(event);
        }
      }
    }

    if (changed) {
      writeCodexHooksFile(hooksFile, JSON.stringify({ ...data, hooks: Object.fromEntries(nextHooks) }, null, 2) + '\n');
    }

    return {
      ok: true,
      changed,
      registered: false,
      targetExists: false,
      commandCurrent: false,
      trustNote: CODEX_TRUST_NOTE,
    };
  } catch (error) {
    const targetLabel = codexHooksDisplayPath(env);
    return {
      ok: false,
      deregistrationError: errorMessage(error),
      manualCleanupNote: `Updated ~/.upshot-dashboard/hooks.json to disable Codex activity hooks, but left ${targetLabel} untouched because it could not be safely parsed or validated. Inspect ${targetLabel} and remove any Upshot codex-activity-hook.cjs entries manually.`,
      registered: false,
      targetExists: false,
      commandCurrent: false,
      trustNote: CODEX_TRUST_NOTE,
    };
  }
}
