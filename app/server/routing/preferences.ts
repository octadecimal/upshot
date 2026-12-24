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
export interface RouteLimits { allowMetered?: boolean | undefined; maxCost?: { amount: number; currency: string } | undefined; requireCapacity?: boolean | undefined }
export interface SharedPreferences { pin?: RouteFilter | undefined; allow?: RouteFilter[] | undefined; prefer?: RouteFilter[] | undefined; strategy?: Strategy | undefined }
export interface RoutingRule { role: string; prefer: RouteFilter[]; reason: string; expiresAt?: number }
type QuotaFloor = z.infer<typeof floorSchema>;
export interface CreditDeadline { poolId: string; expiresAt: number }
export type ScopedPreferences = SharedPreferences & {
  override?: (SharedPreferences & { expiresAt: number }) | null;
  rules?: RoutingRule[];
  quotaFloors?: QuotaFloor[];
  quotaPace?: boolean;
  creditDeadlines?: CreditDeadline[];
};
export type SelectorPreferences = Partial<Record<'task' | Scope, ScopedPreferences>>;
export const ROUTING_SCOPES = ['task', 'project', 'personal'] as const;
type StoredPreferences = ScopedPreferences & { limits?: RouteLimits };
type Session = ScopedPreferences & { limits?: RouteLimits | undefined; loosenLimits?: boolean };
type StoredLayers = [Scope, StoredPreferences | null][];
export interface MergeNote { code: string; scope?: Scope; field?: string }
interface ReadOptions { home?: string | undefined; projectRoot?: string | undefined }

export const PROJECT_PREFERENCES_FILE = '.upshot-routing.json';
const SHARED_FIELDS = ['modelProvider', 'modelId', 'modelRevision', 'host', 'harness'];
const FILTER_FIELDS = { personal: [...SHARED_FIELDS, 'providerInstance', 'subscriptionId'], project: SHARED_FIELDS };
const SESSION_KEYS = ['pin', 'allow', 'prefer', 'strategy', 'limits', 'loosenLimits'];
const TOP_KEYS = ['version', 'pin', 'allow', 'prefer', 'strategy', 'limits', 'override', 'rules', 'quotaFloors', 'quotaPace', 'creditDeadlines'];
const OVERRIDE_KEYS = ['pin', 'allow', 'prefer', 'strategy', 'expiresAt'];
const EXPIRY = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const expiryDateSchema = z.iso.date();
const nameSchema = z.string().trim().min(1);
const roleSchema = z.string().regex(/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/);
const floorSchema = z.strictObject({ poolId: nameSchema, minRemainingPercent: z.number().min(0).max(100), roles: z.array(roleSchema).min(1) });
const deadlineSchema = z.strictObject({ poolId: nameSchema, expiresAt: z.string() });
const ruleSchema = z.strictObject({ role: roleSchema, prefer: z.unknown(), reason: nameSchema, expiresAt: z.string().optional() });
const CURRENCY = /^[A-Z]{3}$/;
const defined = (value: unknown) => value !== undefined;

function absolute(path: unknown, name: string) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw new TypeError(`Expected an absolute ${name}`);
  return path;
}

/** Where the member's personal routing preferences live. See references/routing-fields.md#stored-preferences. */
export function personalPreferencesPath(home = homedir()) {
  return join(absolute(home, 'home folder'), '.upshot-routing', 'preferences.json');
}

/** Where a repository's committed routing preferences live. See references/routing-fields.md#stored-preferences. */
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
  const expiresAt = parseExpiry(value['expiresAt'], 'override.expiresAt', check);
  if (!['pin', 'allow', 'prefer', 'strategy'].some(key => defined(value[key]))) {
    check.fail('override must set a pin, allow, prefer or strategy');
  }
  const override: SharedPreferences = {};
  parseShared(value, { ...check, filter: (entry, name) => check.filter(entry, `override.${name}`),
    list: (entry, name, empty) => check.list(entry, `override.${name}`, empty),
    strategy: (entry, name) => check.strategy(entry, `override.${name}`) }, override);
  return { ...override, expiresAt };
}

function parseExpiry(raw: unknown, field: string, check: ReturnType<typeof checker>) {
  const expiresAt = typeof raw === 'string' && EXPIRY.test(raw) && expiryDateSchema.safeParse(raw.slice(0, 10)).success
    ? Date.parse(raw) : NaN;
  if (!Number.isFinite(expiresAt)) check.fail(`${field} must be an ISO 8601 date-time with a zone`);
  return expiresAt;
}

function parseField<T>(schema: z.ZodType<T>, raw: unknown, field: string, check: ReturnType<typeof checker>): T {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const path = [field, ...(issue?.path ?? [])].map(String).join('.');
  return check.fail(`${path}: ${issue?.message ?? 'Invalid value'}`);
}

function parseRanking(value: Record<string, unknown>, check: ReturnType<typeof checker>, out: ScopedPreferences) {
  if (defined(value['rules'])) out.rules = parseField(z.array(ruleSchema), value['rules'], 'rules', check)
    .map(({ role, prefer, reason, expiresAt }, index) => {
      const name = `rules.${String(index)}`;
      return { role, prefer: check.list(prefer, `${name}.prefer`, true), reason,
        ...(expiresAt === undefined ? {} : { expiresAt: parseExpiry(expiresAt, `${name}.expiresAt`, check) }) };
    });
  if (defined(value['quotaFloors'])) {
    out.quotaFloors = parseField(z.array(floorSchema), value['quotaFloors'], 'quotaFloors', check);
  }
  if (defined(value['quotaPace'])) out.quotaPace = parseField(z.boolean(), value['quotaPace'], 'quotaPace', check);
  if (defined(value['creditDeadlines'])) {
    out.creditDeadlines = parseField(z.array(deadlineSchema), value['creditDeadlines'], 'creditDeadlines', check)
      .map(({ poolId, expiresAt }, index) => ({ poolId, expiresAt: parseExpiry(expiresAt, `creditDeadlines.${String(index)}.expiresAt`, check) }));
  }
}

export function matchesRoutingRole(role: string, task: { role?: unknown; difficulty?: unknown }) {
  return role === task.role || (typeof task.role === 'string' && typeof task.difficulty === 'string'
    && role === `${task.role}.${task.difficulty}`);
}

export function liveOverride(preferences: ScopedPreferences, now: number) {
  const { override } = preferences;
  return override != null && Number.isFinite(override.expiresAt) && override.expiresAt > now ? override : undefined;
}

export function effectiveRoutePreference(preferences: ScopedPreferences, task: { role?: unknown; difficulty?: unknown }, now: number) {
  const override = liveOverride(preferences, now)?.prefer;
  if (override !== undefined) return { prefer: override, source: 'override' } as const;
  const rule = preferences.rules?.find(entry => matchesRoutingRole(entry.role, task)
    && (entry.expiresAt === undefined || entry.expiresAt > now));
  if (rule) return { prefer: rule.prefer, source: 'rule', rule } as const;
  return { prefer: preferences.prefer ?? [], source: 'preference' } as const;
}

/** Validate one parsed preferences file and normalize it. See references/routing-fields.md#stored-preferences. */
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
  parseRanking(value, check, out);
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

/** Read the stored preference files without writing anything. See references/routing-fields.md#stored-preferences. */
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
    ...(source?.rules == null ? {} : { rules: source.rules }),
    ...(source?.quotaFloors == null ? {} : { quotaFloors: source.quotaFloors }),
    ...(source?.quotaPace == null ? {} : { quotaPace: source.quotaPace }),
    ...(source?.creditDeadlines == null ? {} : { creditDeadlines: source.creditDeadlines }),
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

/** Combine stored and session preferences into selector input. See references/routing-fields.md#stored-preferences. */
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

/** Read the stored files and merge them with the session's instructions. See references/routing-fields.md#stored-preferences. */
export function loadRoutingPreferences({ home, projectRoot, session, now }: ReadOptions & { session?: Session | undefined; now?: number | undefined } = {}) {
  const stored = readRoutingPreferences({ ...(home === undefined ? {} : { home }), projectRoot });
  return mergeRoutingPreferences({ ...stored, session, now });
}
