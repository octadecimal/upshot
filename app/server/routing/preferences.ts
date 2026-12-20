import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

import { z } from 'zod';

const objectSchema = z.custom<Record<string, unknown>>(value =>
  value !== null && typeof value === 'object' && !Array.isArray(value));
const filterSchema = z.record(z.string(), z.string());
const strategySchema = z.enum(['balanced', 'quality', 'conserve', 'utilize', 'manual']);
type Scope = 'personal' | 'project';
type Strategy = z.infer<typeof strategySchema>;
export type RouteFilter = z.infer<typeof filterSchema>;
export interface RouteLimits { allowMetered?: boolean; maxCost?: { amount: number; currency: string }; requireCapacity?: boolean }
export interface SharedPreferences { pin?: RouteFilter; allow?: RouteFilter[]; prefer?: RouteFilter[]; strategy?: Strategy }
export type ScopedPreferences = SharedPreferences & { override?: (SharedPreferences & { expiresAt: number }) | null };
export type SelectorPreferences = Partial<Record<'task' | Scope, ScopedPreferences>>;
type StoredPreferences = ScopedPreferences & { limits?: RouteLimits };
type Session = StoredPreferences & { loosenLimits?: boolean };
type StoredLayers = [Scope, StoredPreferences | null][];
export interface MergeNote { code: string; scope?: Scope; field?: string }
interface ReadOptions { home?: string | undefined; projectRoot?: string | undefined }

export const PROJECT_PREFERENCES_FILE = '.upshot-routing.json';
const SHARED_FIELDS = ['modelProvider', 'modelId', 'modelRevision', 'host', 'harness'];
const FILTER_FIELDS = { personal: [...SHARED_FIELDS, 'providerInstance', 'subscriptionId'], project: SHARED_FIELDS };
const SESSION_KEYS = ['pin', 'allow', 'prefer', 'strategy', 'limits', 'loosenLimits'];
const TOP_KEYS = ['version', 'pin', 'allow', 'prefer', 'strategy', 'limits', 'override'];
const OVERRIDE_KEYS = ['pin', 'allow', 'prefer', 'strategy', 'expiresAt'];
const EXPIRY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const CURRENCY = /^[A-Z]{3}$/;
const defined = (value: unknown) => value !== undefined;

function absolute(path: unknown, name: string) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw new TypeError(`Expected an absolute ${name}`);
  return path;
}

/** Where the member's personal routing preferences live. See references/routing-preferences.md. */
export function personalPreferencesPath(home = homedir()) {
  return join(absolute(home, 'home folder'), '.upshot-routing', 'preferences.json');
}

/** Where a repository's committed routing preferences live. See references/routing-preferences.md. */
export function projectPreferencesPath(projectRoot: unknown) {
  return join(absolute(projectRoot, 'project root'), PROJECT_PREFERENCES_FILE);
}

function checker(scope: Scope) {
  const fail = (message: string): never => { throw new TypeError(`${scope} routing preferences: ${message}`); };
  const object = (value: unknown, name: string) => {
    const result = objectSchema.safeParse(value);
    if (!result.success) return fail(`${name} must be an object`);
    return result.data;
  };
  const only = (value: Record<string, unknown>, keys: readonly string[], prefix: string) => {
    for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`unknown field "${prefix}${key}"`);
  };
  const filter = (raw: unknown, name: string) => {
    const value = object(raw, name);
    if (!Object.keys(value).length) fail(`${name} must name at least one route field`);
    for (const [key, field] of Object.entries(value)) {
      if (!FILTER_FIELDS[scope].includes(key)) fail(`unknown field "${name}.${key}"`);
      if (typeof field !== 'string' || !field) fail(`${name}.${key} must be a nonempty string`);
    }
    return filterSchema.parse(value);
  };
  const list = (value: unknown, name: string, empty: boolean) => {
    if (!Array.isArray(value) || (!empty && !value.length)) {
      return fail(`${name} must be ${empty ? 'an array' : 'a nonempty array'} of filters`);
    }
    const items: unknown[] = value;
    return items.map((entry, index) => filter(entry, `${name}[${String(index)}]`));
  };
  const strategy = (value: unknown, name: string) => {
    const result = strategySchema.safeParse(value);
    if (!result.success) return fail(`${name} must be one of ${strategySchema.options.join(', ')}`);
    return result.data;
  };
  return { fail, object, only, filter, list, strategy };
}

function parseLimits(raw: unknown, check: ReturnType<typeof checker>): RouteLimits {
  const value = check.object(raw, 'limits');
  check.only(value, ['allowMetered', 'maxCost'], 'limits.');
  const limits: RouteLimits = {};
  if (defined(value['allowMetered'])) {
    if (typeof value['allowMetered'] !== 'boolean') return check.fail('limits.allowMetered must be a boolean');
    limits.allowMetered = value['allowMetered'];
  }
  if (defined(value['maxCost'])) {
    const maxCost = check.object(value['maxCost'], 'limits.maxCost');
    check.only(maxCost, ['amount', 'currency'], 'limits.maxCost.');
    if (typeof maxCost['amount'] !== 'number' || !Number.isFinite(maxCost['amount']) || maxCost['amount'] < 0) {
      return check.fail('limits.maxCost.amount must be a nonnegative number');
    }
    if (typeof maxCost['currency'] !== 'string' || !CURRENCY.test(maxCost['currency'])) {
      return check.fail('limits.maxCost.currency must be a three-letter uppercase code');
    }
    limits.maxCost = { amount: maxCost['amount'], currency: maxCost['currency'] };
  }
  return limits;
}

function parseShared(value: Record<string, unknown>, check: ReturnType<typeof checker>, out: SharedPreferences): void {
  if (defined(value['pin'])) out.pin = check.filter(value['pin'], 'pin');
  if (defined(value['allow'])) out.allow = check.list(value['allow'], 'allow', false);
  if (defined(value['prefer'])) out.prefer = check.list(value['prefer'], 'prefer', true);
  if (defined(value['strategy'])) out.strategy = check.strategy(value['strategy'], 'strategy');
}

function parseOverride(raw: unknown, check: ReturnType<typeof checker>) {
  const value = check.object(raw, 'override');
  check.only(value, OVERRIDE_KEYS, 'override.');
  const expiresAt = typeof value['expiresAt'] === 'string' && EXPIRY.test(value['expiresAt'])
    ? Date.parse(value['expiresAt']) : NaN;
  if (!Number.isFinite(expiresAt)) check.fail('override.expiresAt must be an ISO 8601 date-time with a zone');
  if (!['pin', 'allow', 'prefer', 'strategy'].some(key => defined(value[key]))) {
    check.fail('override must set a pin, allow, prefer or strategy');
  }
  const override: SharedPreferences = {};
  parseShared(value, { ...check, filter: (entry, name) => check.filter(entry, `override.${name}`),
    list: (entry, name, empty) => check.list(entry, `override.${name}`, empty),
    strategy: (entry, name) => check.strategy(entry, `override.${name}`) }, override);
  return { ...override, expiresAt };
}

/** Validate one parsed preferences file and normalize it. See references/routing-preferences.md. */
export function parseRoutingPreferences(raw: unknown, scope: unknown) {
  if (scope !== 'personal' && scope !== 'project') throw new TypeError('Expected a personal or project scope');
  const check = checker(scope);
  const value = check.object(raw, 'file');
  check.only(value, TOP_KEYS, '');
  if (value['version'] !== 1) check.fail('version must be 1');
  const out: StoredPreferences = {};
  parseShared(value, check, out);
  if (defined(value['limits'])) out.limits = parseLimits(value['limits'], check);
  if (defined(value['override'])) out.override = parseOverride(value['override'], check);
  return out;
}

function readScope(path: string, scope: Scope) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new TypeError(`${scope} routing preferences: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  return parseRoutingPreferences(value, scope);
}

/** Read the stored preference files without writing anything. See references/routing-preferences.md. */
export function readRoutingPreferences({ home = homedir(), projectRoot }: ReadOptions = {}) {
  return {
    personal: readScope(personalPreferencesPath(home), 'personal'),
    project: projectRoot === undefined ? null : readScope(projectPreferencesPath(projectRoot), 'project'),
  };
}

function checkSession(raw: unknown) {
  const fail = (message: string): never => { throw new TypeError(`session routing preferences: ${message}`); };
  const checked = objectSchema.safeParse(raw);
  if (!checked.success) return fail('session must be an object');
  const session = checked.data;
  for (const key of Object.keys(session)) if (!SESSION_KEYS.includes(key)) fail(`unknown field "${key}"`);
  if (defined(session['loosenLimits']) && typeof session['loosenLimits'] !== 'boolean') {
    fail('loosenLimits must be a boolean');
  }
  const rawLimits = session['limits'];
  if (rawLimits == null) return;
  const checkedLimits = objectSchema.safeParse(rawLimits);
  if (!checkedLimits.success) return fail('limits must be an object');
  const limits = checkedLimits.data;
  for (const key of Object.keys(limits)) {
    if (!['allowMetered', 'maxCost', 'requireCapacity'].includes(key)) fail(`unknown field "limits.${key}"`);
  }
  for (const key of ['allowMetered', 'requireCapacity']) {
    if (defined(limits[key]) && typeof limits[key] !== 'boolean') fail(`limits.${key} must be a boolean`);
  }
  if (limits['maxCost'] !== undefined) {
    const cost = objectSchema.safeParse(limits['maxCost']);
    if (!cost.success) return fail('limits.maxCost must hold a nonnegative amount and a three-letter uppercase currency');
    const { amount, currency } = cost.data;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0
      || typeof currency !== 'string' || !CURRENCY.test(currency)) {
      fail('limits.maxCost must hold a nonnegative amount and a three-letter uppercase currency');
    }
  }
}

function scopeRecord(source: ScopedPreferences | null) {
  const record: ScopedPreferences = {
    ...(source?.pin == null ? {} : { pin: source.pin }),
    ...(source?.allow == null ? {} : { allow: source.allow }),
    ...(source?.prefer == null ? {} : { prefer: source.prefer }),
    ...(source?.strategy == null ? {} : { strategy: source.strategy }),
    ...(source?.override == null ? {} : { override: source.override }),
  };
  return Object.keys(record).length ? record : undefined;
}

function mergeMetered(stored: StoredLayers, session: Session, loosen: boolean, notes: MergeNote[]) {
  const wanted = session.limits?.allowMetered;
  if (loosen && typeof wanted === 'boolean') {
    if (wanted) {
      for (const [scope, entry] of stored) {
        if (entry?.limits?.allowMetered === false) notes.push({ code: 'loosened-by-member', scope, field: 'allowMetered' });
      }
    }
    return wanted;
  }
  const values = [...stored.map(([, entry]) => entry?.limits?.allowMetered), wanted].filter(defined);
  if (values.includes(false)) return false;
  return values.includes(true) ? true : undefined;
}

function mergeMaxCost(stored: StoredLayers, session: Session, loosen: boolean, notes: MergeNote[]) {
  const wanted = session.limits?.maxCost;
  if (loosen && wanted != null) {
    for (const [scope, entry] of stored) {
      const own = entry?.limits?.maxCost;
      if (own && (own.currency !== wanted.currency || wanted.amount > own.amount)) {
        notes.push({ code: 'loosened-by-member', scope, field: 'maxCost' });
      }
    }
    return { maxCost: { amount: wanted.amount, currency: wanted.currency } };
  }
  const costs = [...stored.map(([, entry]) => entry?.limits?.maxCost), wanted].filter(cost => cost != null);
  if (!costs.length) return {};
  if (new Set(costs.map(cost => cost.currency)).size > 1) {
    notes.push({ code: 'max-cost-currency-mismatch' });
    return { mismatch: true };
  }
  const lowest = costs.reduce((best, cost) => (cost.amount < best.amount ? cost : best));
  return { maxCost: { amount: lowest.amount, currency: lowest.currency } };
}

/** Combine stored and session preferences into selector input. See references/routing-preferences.md. */
export function mergeRoutingPreferences({ personal = null, project = null, session = {}, now }: { personal?: StoredPreferences | null; project?: StoredPreferences | null; session?: Session | undefined; now?: number | undefined }) {
  if (now === undefined || !Number.isFinite(now)) throw new RangeError('Merging preferences requires a clock');
  checkSession(session);
  const notes: MergeNote[] = [];
  const stored: StoredLayers = [['project', project ? structuredClone(project) : null], ['personal', personal ? structuredClone(personal) : null]];
  for (const [scope, entry] of stored) {
    if (entry?.override && entry.override.expiresAt <= now) {
      delete entry.override;
      notes.push({ code: 'override-expired', scope });
    }
  }
  const replaceable: readonly ('pin' | 'allow')[] = ['pin', 'allow'];
  for (const field of replaceable) {
    for (const [scope, entry] of stored) {
      // A session pin also ends the personal allowlist, never the project's.
      const replaced = session[field] != null || (field === 'allow' && scope === 'personal' && session.pin != null);
      if (!entry || !replaced) continue;
      if (entry[field] != null) {
        if (field === 'pin') delete entry.pin;
        else delete entry.allow;
        notes.push({ code: 'replaced-by-session', scope, field });
      }
      if (entry.override?.[field] != null) {
        if (field === 'pin') delete entry.override.pin;
        else delete entry.override.allow;
        notes.push({ code: 'replaced-by-session', scope, field: `override.${field}` });
        if (Object.keys(entry.override).length === 1) delete entry.override;
      }
    }
  }
  const preferences: SelectorPreferences = {};
  const task = scopeRecord(session);
  if (task) preferences.task = task;
  for (const [scope, entry] of stored) {
    const record = scopeRecord(entry);
    if (record) preferences[scope] = record;
  }
  const loosen = session.loosenLimits === true;
  const metered = mergeMetered(stored, session, loosen, notes);
  const cost = mergeMaxCost(stored, session, loosen, notes);
  const limits: RouteLimits = {};
  const allowMetered = cost.mismatch ? false : metered;
  if (allowMetered !== undefined) limits.allowMetered = allowMetered;
  if (cost.maxCost) limits.maxCost = cost.maxCost;
  if (typeof session.limits?.requireCapacity === 'boolean') limits.requireCapacity = session.limits.requireCapacity;
  return { preferences, limits, notes };
}

/** Read the stored files and merge them with the session's instructions. See references/routing-preferences.md. */
export function loadRoutingPreferences({ home, projectRoot, session, now }: ReadOptions & { session?: Session | undefined; now?: number | undefined } = {}) {
  const stored = readRoutingPreferences({ ...(home === undefined ? {} : { home }), projectRoot });
  return mergeRoutingPreferences({ ...stored, session, now });
}
