import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { privateDirectory, writePrivate } from './registry.mjs';

export const HOOK_HARNESSES = Object.freeze(['claude', 'antigravity', 'codex']);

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

const DEFAULT_PLUGIN_ROOT = fileURLToPath(new URL('../../', import.meta.url));

function defaultHooksConfig() {
  return {
    version: 1,
    claudeActivity: false,
    antigravityActivity: false,
    codexActivity: false,
  };
}

function normalizeHarnessTarget(harness) {
  if (harness === undefined || harness === 'all') return 'all';
  if (typeof harness === 'string' && Object.hasOwn(HOOK_HARNESS_CONFIG, harness)) {
    return harness;
  }
  throw new Error('Invalid --harness value. Expected claude, antigravity, codex, or all.');
}

export function hooksConfigPath(store) {
  return join(store, 'hooks.json');
}

export function isHookScriptAvailable(harness, pluginRoot = DEFAULT_PLUGIN_ROOT) {
  if (typeof harness !== 'string' || !Object.hasOwn(HOOK_HARNESS_CONFIG, harness)) {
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

function readEnvOverride(envVar, env = process.env) {
  const value = env?.[envVar];
  if (value === '0') return '0';
  if (value === '1') return '1';
  return null;
}

function envOverrideNote(meta, envOverride, effective) {
  return `${meta.envVar}="${envOverride}" is set in the current environment and still `
    + `${effective ? 'enables' : 'disables'} the ${meta.label} activity hook for this process.`;
}

function assertSafeHooksTarget(store) {
  const dir = privateDirectory(store, false);
  if (!dir) return;
  const existing = lstatSync(hooksConfigPath(dir), { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || existing.nlink !== 1
    || (process.platform !== 'win32' && (existing.mode & 0o077) !== 0))) {
    throw new Error('Expected a regular private local dashboard file.');
  }
}

/** Fail closed to disabled whenever the store, file, permissions, or schema are absent or unsafe. */
export function readHooksConfig(store) {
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
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.version !== 1) {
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

function buildHarnessStatus(config, harness, env, pluginRoot, { skippedUnavailable = false } = {}) {
  const meta = HOOK_HARNESS_CONFIG[harness];
  const configured = config[meta.key] === true;
  const envOverride = readEnvOverride(meta.envVar, env);
  const scriptAvailable = isHookScriptAvailable(harness, pluginRoot);
  const effective = scriptAvailable && (envOverride === '0' ? false : envOverride === '1' ? true : configured);
  const envOverrideActive = envOverride !== null && effective !== configured;
  const notes = [];
  if (skippedUnavailable) {
    const outcome = configured ? 'left unchanged (already enabled in hooks.json)' : 'left disabled';
    notes.push(`${meta.label} activity hook script (${meta.scriptRelPath}) is not installed in this plugin root; ${outcome}.`);
  }
  if (envOverride === '1' && !scriptAvailable) {
    notes.push(
      `${meta.envVar}="1" is set in the current environment, but ${meta.scriptRelPath} is not installed in this plugin root so it is not effective here.`,
    );
  } else if (envOverrideActive) {
    notes.push(envOverrideNote(meta, envOverride, effective));
  }
  return {
    harness,
    configured,
    envVar: meta.envVar,
    envOverride,
    effective,
    scriptAvailable,
    envOverrideActive,
    ...(skippedUnavailable ? { skipped: true, reason: 'script-unavailable' } : {}),
    ...(notes.length > 0 ? { note: notes.join(' ') } : {}),
  };
}

export function resolveHooksStatus(
  store,
  { harness = 'all', env = process.env, pluginRoot = DEFAULT_PLUGIN_ROOT } = {},
) {
  const target = normalizeHarnessTarget(harness);
  const config = readHooksConfig(store);
  if (target !== 'all') {
    return buildHarnessStatus(config, target, env, pluginRoot);
  }
  const harnesses = {};
  const notes = [];
  for (const name of HOOK_HARNESSES) {
    const entry = buildHarnessStatus(config, name, env, pluginRoot);
    harnesses[name] = entry;
    if (entry.note) notes.push(entry.note);
  }
  return {
    harnesses,
    envOverrideActive: HOOK_HARNESSES.some(name => harnesses[name].envOverrideActive),
    ...(notes.length > 0 ? { note: notes.join(' ') } : {}),
  };
}

export function setActivityHooks(
  store,
  enabled,
  { harness = 'all', env = process.env, pluginRoot = DEFAULT_PLUGIN_ROOT } = {},
) {
  if (typeof enabled !== 'boolean') {
    throw new TypeError('Hook preference must be a boolean.');
  }
  const target = normalizeHarnessTarget(harness);
  assertSafeHooksTarget(store);
  const current = readHooksConfig(store);

  if (target !== 'all') {
    const meta = HOOK_HARNESS_CONFIG[target];
    const scriptAvailable = isHookScriptAvailable(target, pluginRoot);
    if (enabled && !scriptAvailable) {
      throw new Error(
        `Cannot enable ${meta.label} activity hook: ${meta.scriptRelPath} is not installed in this plugin root.`,
      );
    }
    const nextConfig = { ...current, [meta.key]: enabled };
    const dir = privateDirectory(store, true);
    writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + '\n');
    return buildHarnessStatus(nextConfig, target, env, pluginRoot);
  }

  const nextConfig = { ...current };
  const skippedUnavailable = new Set();
  let shouldWrite = !enabled;
  for (const name of HOOK_HARNESSES) {
    const meta = HOOK_HARNESS_CONFIG[name];
    const scriptAvailable = isHookScriptAvailable(name, pluginRoot);
    if (enabled) {
      if (scriptAvailable) {
        nextConfig[meta.key] = true;
        shouldWrite = true;
      } else {
        skippedUnavailable.add(name);
      }
    } else {
      nextConfig[meta.key] = false;
    }
  }
  if (shouldWrite) {
    const dir = privateDirectory(store, true);
    writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + '\n');
  }

  const harnesses = {};
  const notes = [];
  for (const name of HOOK_HARNESSES) {
    const entry = buildHarnessStatus(nextConfig, name, env, pluginRoot, {
      skippedUnavailable: skippedUnavailable.has(name),
    });
    harnesses[name] = entry;
    if (entry.note) notes.push(entry.note);
  }
  return {
    harnesses,
    envOverrideActive: HOOK_HARNESSES.some(name => harnesses[name].envOverrideActive),
    ...(notes.length > 0 ? { note: notes.join(' ') } : {}),
  };
}

export function setClaudeActivityHook(store, enabled, env = process.env, options = {}) {
  return setActivityHooks(store, enabled, { ...options, harness: 'claude', env });
}
