import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { privateDirectory, writePrivate } from './registry.mjs';

export const HOOKS_ENV_VAR = 'UPSHOT_CLAUDE_ACTIVITY_HOOK';

export function hooksConfigPath(store) {
  return join(store, 'hooks.json');
}

function readEnvOverride(env = process.env) {
  const value = env?.[HOOKS_ENV_VAR];
  if (value === '0') return '0';
  if (value === '1') return '1';
  return null;
}

/** Fail closed to disabled whenever the store, file, permissions, or schema are absent or unsafe. */
export function readHooksConfig(store) {
  try {
    const dir = privateDirectory(store, false);
    if (!dir) return { version: 1, claudeActivity: false };
    const filePath = hooksConfigPath(dir);
    const stat = lstatSync(filePath, { throwIfNoEntry: false });
    if (!stat || !stat.isFile() || stat.nlink !== 1) {
      return { version: 1, claudeActivity: false };
    }
    if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) {
      return { version: 1, claudeActivity: false };
    }
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
      || parsed.version !== 1 || typeof parsed.claudeActivity !== 'boolean') {
      return { version: 1, claudeActivity: false };
    }
    return { version: 1, claudeActivity: parsed.claudeActivity };
  } catch {
    return { version: 1, claudeActivity: false };
  }
}

export function resolveHooksStatus(store, env = process.env) {
  const configured = readHooksConfig(store).claudeActivity === true;
  const envOverride = readEnvOverride(env);
  const effective = envOverride === '0' ? false : envOverride === '1' ? true : configured;
  return { configured, envOverride, effective };
}

export function setClaudeActivityHook(store, enabled, env = process.env) {
  if (typeof enabled !== 'boolean') {
    throw new TypeError('Hook preference must be a boolean.');
  }
  const dir = privateDirectory(store, true);
  const filePath = hooksConfigPath(dir);
  writePrivate(filePath, JSON.stringify({ version: 1, claudeActivity: enabled }, null, 2) + '\n');
  const status = resolveHooksStatus(store, env);
  const envOverrideActive = status.envOverride !== null && status.effective !== enabled;
  if (!envOverrideActive) {
    return { ...status, envOverrideActive: false };
  }
  const note = status.envOverride === '1'
    ? `${HOOKS_ENV_VAR}="1" is set in the current environment and still enables the activity hook for this process.`
    : `${HOOKS_ENV_VAR}="0" is set in the current environment and still disables the activity hook for this process.`;
  return { ...status, envOverrideActive: true, note };
}
