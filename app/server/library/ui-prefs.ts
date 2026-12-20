import { z } from 'zod';

import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { privateDirectory, writePrivate } from './registry.ts';

export const DEFAULT_UI_PREFS = Object.freeze({
  refreshIntervalSec: 60,
  timeZoneMode: 'local',
  defaultOpenOnly: true,
  defaultView: 'list',
});

const ALLOWED_KEYS = new Set(['version', 'refreshIntervalSec', 'timeZoneMode', 'defaultOpenOnly', 'defaultView']);
const ALLOWED_REFRESH_INTERVALS = new Set([0, 30, 60, 300]);
const ALLOWED_TIME_ZONE_MODES = new Set(['local', 'utc']);
const ALLOWED_VIEWS = new Set(['list', 'board', 'graph', 'timeline']);

const objectSchema = z.custom<Record<string, unknown>>(value =>
  value !== null && typeof value === 'object' && !Array.isArray(value));

interface UiPrefs {
  refreshIntervalSec: number;
  timeZoneMode: string;
  defaultOpenOnly: boolean;
  defaultView: string;
}
const sha256 = (buffer: Buffer) => createHash('sha256').update(buffer).digest('hex');

export function uiPrefsPath(store: string) {
  return join(store, 'ui-prefs.json');
}

function assertSafeUiPrefsFile(filePath: string) {
  const stat = lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1) {
    throw new Error('Unsafe dashboard UI preferences file.');
  }
  if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) {
    throw new Error('Unsafe dashboard UI preferences file permissions.');
  }
  return stat;
}

/** Validate dashboard UI preferences against the closed allowlist and fill defaults. */
export function validateUiPrefs(value: unknown): UiPrefs {
  const input = objectSchema.safeParse(value).data;
  if (!input) throw new TypeError('UI preferences must be an object.');
  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) throw new TypeError(`UI preferences: unknown field "${key}".`);
  }
  if (input['version'] !== undefined && input['version'] !== 1) {
    throw new TypeError('UI preferences: version must be 1.');
  }
  const prefs: UiPrefs = { ...DEFAULT_UI_PREFS };
  if (input['refreshIntervalSec'] !== undefined) {
    if (typeof input['refreshIntervalSec'] !== 'number' || !ALLOWED_REFRESH_INTERVALS.has(input['refreshIntervalSec'])) {
      throw new TypeError('UI preferences: refreshIntervalSec must be 0, 30, 60, or 300.');
    }
    prefs.refreshIntervalSec = input['refreshIntervalSec'];
  }
  if (input['timeZoneMode'] !== undefined) {
    if (typeof input['timeZoneMode'] !== 'string' || !ALLOWED_TIME_ZONE_MODES.has(input['timeZoneMode'])) {
      throw new TypeError('UI preferences: timeZoneMode must be "local" or "utc".');
    }
    prefs.timeZoneMode = input['timeZoneMode'];
  }
  if (input['defaultOpenOnly'] !== undefined) {
    if (typeof input['defaultOpenOnly'] !== 'boolean') {
      throw new TypeError('UI preferences: defaultOpenOnly must be a boolean.');
    }
    prefs.defaultOpenOnly = input['defaultOpenOnly'];
  }
  if (input['defaultView'] !== undefined) {
    if (typeof input['defaultView'] !== 'string' || !ALLOWED_VIEWS.has(input['defaultView'])) {
      throw new TypeError('UI preferences: defaultView must be list, board, graph, or timeline.');
    }
    prefs.defaultView = input['defaultView'];
  }
  return prefs;
}

/** Read and validate `~/.upshot-dashboard/ui-prefs.json`, returning `{ prefs, revision }`. */
export function readUiPrefs(store: string) {
  const dir = privateDirectory(store, false);
  if (!dir) return { prefs: { ...DEFAULT_UI_PREFS }, revision: null };
  const filePath = uiPrefsPath(dir);
  const stat = assertSafeUiPrefsFile(filePath);
  if (!stat) return { prefs: { ...DEFAULT_UI_PREFS }, revision: null };
  const raw = readFileSync(filePath);
  const revision = sha256(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString('utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new TypeError(`UI preferences: invalid JSON (${error instanceof Error ? error.message : String(error)}).`, { cause: error });
  }
  return { prefs: validateUiPrefs(parsed), revision };
}

/** Validate and atomically write `~/.upshot-dashboard/ui-prefs.json` with optional revision check. */
export function writeUiPrefs(store: string, input: unknown, expectedRevision?: string | null) {
  const prefs = validateUiPrefs(input);
  const dir = privateDirectory(store, true);
  const filePath = uiPrefsPath(dir);
  const stat = assertSafeUiPrefsFile(filePath);
  const currentRevision = stat ? sha256(readFileSync(filePath)) : null;
  if (expectedRevision !== undefined && currentRevision !== expectedRevision) {
    throw Object.assign(new Error('UI preferences changed on disk since last load.'), {
      code: 'REVISION_CONFLICT',
      currentRevision,
    });
  }
  const serialized = JSON.stringify({ version: 1, ...prefs }, null, 2) + '\n';
  writePrivate(filePath, serialized);
  return { prefs, revision: sha256(Buffer.from(serialized, 'utf8')) };
}
