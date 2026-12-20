import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, sep } from 'node:path';
import {
  CODEX_TRUST_NOTE,
  type CodexStatus,
  deregisterCodexHooks,
  inspectCodexHooks,
  registerCodexHooks,
} from './codex-hooks.ts';
import { errorMessage, recordSchema } from './input.ts';
import { pluginRoot } from './layout.ts';
import { privateDirectory, writePrivate } from './registry.ts';

type Harness = 'claude' | 'antigravity' | 'codex';
interface HookOptions {
  harness?: unknown;
  env?: NodeJS.ProcessEnv;
  pluginRoot?: string;
  homeDir?: string;
}

type HarnessMeta = typeof HOOK_HARNESS_CONFIG[Harness];
type HookConfig = ReturnType<typeof defaultHooksConfig>;
type HookState = CodexStatus & { skippedCodexHomeAbsent?: boolean };

export const HOOK_HARNESSES: readonly Harness[] = Object.freeze(['claude', 'antigravity', 'codex']);

export const HOOK_HARNESS_CONFIG = Object.freeze({
  claude: Object.freeze({
    key: 'claudeActivity',
    envVar: 'UPSHOT_CLAUDE_ACTIVITY_HOOK',
    scriptRelPath: 'scripts/claude-activity-hook.cjs',
    label: 'Claude Code',
  }),
  antigravity: Object.freeze({
    key: 'antigravityActivity',
    envVar: 'UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK',
    scriptRelPath: 'scripts/antigravity-activity-hook.cjs',
    label: 'Antigravity',
  }),
  codex: Object.freeze({
    key: 'codexActivity',
    envVar: 'UPSHOT_CODEX_ACTIVITY_HOOK',
    scriptRelPath: 'scripts/codex-activity-hook.cjs',
    label: 'Codex',
  }),
});

export const HOOKS_ENV_VAR = HOOK_HARNESS_CONFIG.claude.envVar;
export const HOOKS_ENV_VARS = Object.freeze({
  claude: HOOK_HARNESS_CONFIG.claude.envVar,
  antigravity: HOOK_HARNESS_CONFIG.antigravity.envVar,
  codex: HOOK_HARNESS_CONFIG.codex.envVar,
});

const DEFAULT_PLUGIN_ROOT = pluginRoot;

const isHarness = (value: unknown): value is Harness =>
  typeof value === 'string' && Object.hasOwn(HOOK_HARNESS_CONFIG, value);

function defaultHooksConfig() {
  return {
    version: 1,
    claudeActivity: false,
    antigravityActivity: false,
    codexActivity: false,
  };
}

function normalizeHarnessTarget(harness: unknown) {
  if (harness === undefined || harness === 'all') return 'all';
  if (isHarness(harness)) {
    return harness;
  }
  throw new Error('Invalid --harness value. Expected claude, antigravity, codex, or all.');
}

export function hooksConfigPath(store: string) {
  return join(store, 'hooks.json');
}

export function isHookScriptAvailable(harness: unknown, pluginRoot = DEFAULT_PLUGIN_ROOT) {
  if (!isHarness(harness)) {
    return false;
  }
  if (typeof pluginRoot !== 'string' || !pluginRoot.trim()) {
    return false;
  }
  try {
    const realRoot = realpathSync.native(pluginRoot);
    const scriptPath = join(realRoot, HOOK_HARNESS_CONFIG[harness].scriptRelPath);
    const stat = lstatSync(scriptPath, { throwIfNoEntry: false });
    if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) {
      return false;
    }
    const prefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
    return realpathSync.native(scriptPath).startsWith(prefix);
  } catch {
    return false;
  }
}

function readEnvOverride(envVar: string, env = process.env) {
  const value = env[envVar];
  if (value === '0') return '0';
  if (value === '1') return '1';
  return null;
}

function envOverrideNote(meta: HarnessMeta, envOverride: string, effective: boolean) {
  return `${meta.envVar}="${envOverride}" is set in the current environment and still `
    + `${effective ? 'enables' : 'disables'} the ${meta.label} activity hook for this process.`;
}

function assertSafeHooksTarget(store: string) {
  const dir = privateDirectory(store, false);
  if (!dir) return;
  const existing = lstatSync(hooksConfigPath(dir), { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || existing.nlink !== 1
    || (process.platform !== 'win32' && (existing.mode & 0o077) !== 0))) {
    throw new Error('Expected a regular private local dashboard file.');
  }
}

/** Fail closed to disabled whenever the store, file, permissions, or schema are absent or unsafe. */
export function readHooksConfig(store: string) {
  try {
    const dir = privateDirectory(store, false);
    if (!dir) return defaultHooksConfig();
    const filePath = hooksConfigPath(dir);
    const stat = lstatSync(filePath, { throwIfNoEntry: false });
    if (!stat || !stat.isFile() || stat.nlink !== 1) {
      return defaultHooksConfig();
    }
    if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) {
      return defaultHooksConfig();
    }
    const value: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    const parsed = recordSchema.safeParse(value).data;
    if (parsed?.['version'] !== 1) {
      return defaultHooksConfig();
    }
    const config = defaultHooksConfig();
    for (const harness of HOOK_HARNESSES) {
      const { key } = HOOK_HARNESS_CONFIG[harness];
      if (Object.hasOwn(parsed, key)) {
        if (typeof parsed[key] !== 'boolean') {
          return defaultHooksConfig();
        }
        config[key] = parsed[key];
      }
    }
    return config;
  } catch {
    return defaultHooksConfig();
  }
}

function resolveEffectiveHomeDir(store: string, homeDir: unknown) {
  if (typeof homeDir === 'string' && homeDir.trim()) return homeDir;
  if (typeof store === 'string' && basename(store) === '.upshot-dashboard') {
    return dirname(store);
  }
  return homedir();
}

function buildHarnessStatus(
  config: HookConfig,
  harness: Harness,
  env: NodeJS.ProcessEnv,
  pluginRoot: string,
  { skippedUnavailable = false, codexState = null }: { skippedUnavailable?: boolean; codexState?: HookState | null } = {},
) {
  const meta = HOOK_HARNESS_CONFIG[harness];
  const configured = config[meta.key];
  const envOverride = readEnvOverride(meta.envVar, env);
  const scriptAvailable = isHookScriptAvailable(harness, pluginRoot);
  const effective = scriptAvailable && (envOverride === '0' ? false : envOverride === '1' ? true : configured);
  const envOverrideActive = envOverride !== null && effective !== configured;
  const notes = [];
  if (skippedUnavailable) {
    const outcome = configured ? 'left unchanged (already enabled in hooks.json)' : 'left disabled';
    notes.push(`${meta.label} activity hook script (${meta.scriptRelPath}) is not installed in this plugin root; ${outcome}.`);
  } else if (codexState?.skippedCodexHomeAbsent) {
    const outcome = configured ? 'left unchanged (already enabled in hooks.json)' : 'left disabled';
    notes.push(
      `Codex home directory does not exist; skipped Codex hook registration (${outcome}). Run upshot dashboard hooks enable --harness codex to create it explicitly.`,
    );
  }
  if (codexState?.trustRequired && codexState.trustNote) {
    notes.push(codexState.trustNote);
  }
  if (codexState?.registrationError) {
    notes.push(`Codex hooks.json inspection error: ${codexState.registrationError}`);
  }
  if (codexState?.manualCleanupNote) {
    notes.push(codexState.manualCleanupNote);
  }
  if (envOverride === '1' && !scriptAvailable) {
    notes.push(
      `${meta.envVar}="1" is set in the current environment, but ${meta.scriptRelPath} is not installed in this plugin root so it is not effective here.`,
    );
  } else if (envOverrideActive) {
    notes.push(envOverrideNote(meta, envOverride, effective));
  }
  const skipped = skippedUnavailable
    ? { skipped: true, reason: 'script-unavailable' }
    : codexState?.skippedCodexHomeAbsent
      ? { skipped: true, reason: 'codex-home-absent' }
      : {};
  const codexFields = harness === 'codex' && codexState
    ? {
        registered: codexState.registered,
        targetExists: codexState.targetExists,
        commandCurrent: codexState.commandCurrent,
        trustNote: codexState.trustNote,
        ...(codexState.trustRequired ? { trustRequired: true } : {}),
        ...(codexState.registrationError ? { registrationError: codexState.registrationError } : {}),
        ...(codexState.deregistrationError ? { deregistrationError: codexState.deregistrationError } : {}),
      }
    : {};
  return {
    harness,
    configured,
    envVar: meta.envVar,
    envOverride,
    effective,
    scriptAvailable,
    envOverrideActive,
    ...codexFields,
    ...skipped,
    ...(notes.length > 0 ? { note: notes.join(' ') } : {}),
  };
}

export function resolveHooksStatus(
  store: string,
  { harness = 'all', env = process.env, pluginRoot = DEFAULT_PLUGIN_ROOT, homeDir }: HookOptions = {},
) {
  const target = normalizeHarnessTarget(harness);
  const config = readHooksConfig(store);
  const effectiveHomeDir = resolveEffectiveHomeDir(store, homeDir);
  if (target !== 'all') {
    const codexState = target === 'codex'
      ? inspectCodexHooks({ homeDir: effectiveHomeDir, env, pluginRoot })
      : null;
    return buildHarnessStatus(config, target, env, pluginRoot, { codexState });
  }
  const codexState = inspectCodexHooks({ homeDir: effectiveHomeDir, env, pluginRoot });
  const harnesses: Partial<Record<Harness, ReturnType<typeof buildHarnessStatus>>> = {};
  const notes = [];
  for (const name of HOOK_HARNESSES) {
    const entry = buildHarnessStatus(config, name, env, pluginRoot, {
      codexState: name === 'codex' ? codexState : null,
    });
    harnesses[name] = entry;
    if (entry.note) notes.push(entry.note);
  }
  return {
    harnesses,
    envOverrideActive: HOOK_HARNESSES.some(name => harnesses[name]?.envOverrideActive),
    ...(notes.length > 0 ? { note: notes.join(' ') } : {}),
  };
}

export function setActivityHooks(
  store: string,
  enabled: unknown,
  { harness = 'all', env = process.env, pluginRoot = DEFAULT_PLUGIN_ROOT, homeDir }: HookOptions = {},
) {
  if (typeof enabled !== 'boolean') {
    throw new TypeError('Hook preference must be a boolean.');
  }
  const target = normalizeHarnessTarget(harness);
  assertSafeHooksTarget(store);
  const current = readHooksConfig(store);
  const effectiveHomeDir = resolveEffectiveHomeDir(store, homeDir);

  if (target !== 'all') {
    const meta = HOOK_HARNESS_CONFIG[target];
    if (enabled) {
      let codexState: HookState | null = null;
      if (target === 'codex') {
        codexState = registerCodexHooks({
          homeDir: effectiveHomeDir,
          env,
          pluginRoot,
          createCodexHome: true,
        });
      } else if (!isHookScriptAvailable(target, pluginRoot)) {
        throw new Error(
          `Cannot enable ${meta.label} activity hook: ${meta.scriptRelPath} is not installed in this plugin root.`,
        );
      }
      const nextConfig = { ...current, [meta.key]: true };
      const dir = privateDirectory(store, true);
      writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + '\n');
      return buildHarnessStatus(nextConfig, target, env, pluginRoot, { codexState });
    }

    // Always clear ~/.upshot-dashboard/hooks.json first so consent revocation takes effect immediately.
    const nextConfig = { ...current, [meta.key]: false };
    const dir = privateDirectory(store, true);
    writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + '\n');
    const codexState = target === 'codex'
      ? deregisterCodexHooks({ homeDir: effectiveHomeDir, env })
      : null;
    return buildHarnessStatus(nextConfig, target, env, pluginRoot, { codexState });
  }

  const nextConfig = { ...current };
  const skippedUnavailable = new Set();
  let codexState: HookState | null = null;
  let shouldWrite = !enabled;

  if (enabled) {
    for (const name of HOOK_HARNESSES) {
      const meta = HOOK_HARNESS_CONFIG[name];
      const scriptAvailable = isHookScriptAvailable(name, pluginRoot);
      if (!scriptAvailable) {
        skippedUnavailable.add(name);
        if (name === 'codex') {
          codexState = inspectCodexHooks({ homeDir: effectiveHomeDir, env, pluginRoot });
        }
        continue;
      }
      if (name === 'codex') {
        try {
          const codexReg = registerCodexHooks({
            homeDir: effectiveHomeDir,
            env,
            pluginRoot,
            createCodexHome: false,
          });
          if (codexReg.skipped) {
            codexState = { ...codexReg, skippedCodexHomeAbsent: true };
          } else {
            codexState = codexReg;
            nextConfig[meta.key] = true;
            shouldWrite = true;
          }
        } catch (error) {
          codexState = {
            registered: false,
            targetExists: false,
            commandCurrent: false,
            trustNote: CODEX_TRUST_NOTE,
            registrationError: errorMessage(error),
          };
        }
      } else {
        nextConfig[meta.key] = true;
        shouldWrite = true;
      }
    }
    if (shouldWrite) {
      const dir = privateDirectory(store, true);
      writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + '\n');
    }
  } else {
    for (const name of HOOK_HARNESSES) {
      nextConfig[HOOK_HARNESS_CONFIG[name].key] = false;
    }
    // Always clear ~/.upshot-dashboard/hooks.json first before touching ~/.codex/hooks.json.
    const dir = privateDirectory(store, true);
    writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + '\n');
    codexState = deregisterCodexHooks({ homeDir: effectiveHomeDir, env });
  }

  const harnesses: Partial<Record<Harness, ReturnType<typeof buildHarnessStatus>>> = {};
  const notes = [];
  for (const name of HOOK_HARNESSES) {
    const entry = buildHarnessStatus(nextConfig, name, env, pluginRoot, {
      skippedUnavailable: skippedUnavailable.has(name),
      codexState: name === 'codex' ? codexState : null,
    });
    harnesses[name] = entry;
    if (entry.note) notes.push(entry.note);
  }
  return {
    harnesses,
    envOverrideActive: HOOK_HARNESSES.some(name => harnesses[name]?.envOverrideActive),
    ...(codexState?.registrationError ? { registrationError: codexState.registrationError } : {}),
    ...(codexState?.deregistrationError ? { deregistrationError: codexState.deregistrationError } : {}),
    ...(notes.length > 0 ? { note: notes.join(' ') } : {}),
  };
}

export function setClaudeActivityHook(store: string, enabled: unknown, env = process.env, options: HookOptions = {}) {
  return setActivityHooks(store, enabled, { ...options, harness: 'claude', env });
}
