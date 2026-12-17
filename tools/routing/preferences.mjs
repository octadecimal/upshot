import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

export const PROJECT_PREFERENCES_FILE = '.upshot-routing.json';
const STRATEGIES = ['balanced', 'quality', 'conserve', 'utilize', 'manual'];
const SHARED_FIELDS = ['modelProvider', 'modelId', 'modelRevision', 'host', 'harness'];
const FILTER_FIELDS = { personal: [...SHARED_FIELDS, 'providerInstance', 'subscriptionId'], project: SHARED_FIELDS };
const SESSION_KEYS = ['pin', 'allow', 'prefer', 'strategy', 'limits', 'loosenLimits'];
const TOP_KEYS = ['version', 'pin', 'allow', 'prefer', 'strategy', 'limits', 'override'];
const OVERRIDE_KEYS = ['pin', 'allow', 'prefer', 'strategy', 'expiresAt'];
const STORED = ['pin', 'allow', 'prefer', 'strategy', 'override'];
const EXPIRY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const CURRENCY = /^[A-Z]{3}$/;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const defined = value => value !== undefined;

function absolute(path, name) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw new TypeError(`Expected an absolute ${name}`);
  return path;
}

/** Where the member's personal routing preferences live. See references/routing-preferences.md. */
export function personalPreferencesPath(home = homedir()) {
  return join(absolute(home, 'home folder'), '.upshot-routing', 'preferences.json');
}

/** Where a repository's committed routing preferences live. See references/routing-preferences.md. */
export function projectPreferencesPath(projectRoot) {
  return join(absolute(projectRoot, 'project root'), PROJECT_PREFERENCES_FILE);
}

function checker(scope) {
  const fail = message => { throw new TypeError(`${scope} routing preferences: ${message}`); };
  const object = (value, name) => { if (!isObject(value)) fail(`${name} must be an object`); };
  const only = (value, keys, prefix) => {
    for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`unknown field "${prefix}${key}"`);
  };
  const filter = (value, name) => {
    object(value, name);
    if (!Object.keys(value).length) fail(`${name} must name at least one route field`);
    for (const [key, field] of Object.entries(value)) {
      if (!FILTER_FIELDS[scope].includes(key)) fail(`unknown field "${name}.${key}"`);
      if (typeof field !== 'string' || !field) fail(`${name}.${key} must be a nonempty string`);
    }
    return { ...value };
  };
  const list = (value, name, empty) => {
    if (!Array.isArray(value) || (!empty && !value.length)) {
      fail(`${name} must be ${empty ? 'an array' : 'a nonempty array'} of filters`);
    }
    return value.map((entry, index) => filter(entry, `${name}[${index}]`));
  };
  const strategy = (value, name) => {
    if (!STRATEGIES.includes(value)) fail(`${name} must be one of ${STRATEGIES.join(', ')}`);
    return value;
  };
  return { fail, object, only, filter, list, strategy };
}

function parseLimits(value, check) {
  check.object(value, 'limits');
  check.only(value, ['allowMetered', 'maxCost'], 'limits.');
  const limits = {};
  if (defined(value.allowMetered)) {
    if (typeof value.allowMetered !== 'boolean') check.fail('limits.allowMetered must be a boolean');
    limits.allowMetered = value.allowMetered;
  }
  if (defined(value.maxCost)) {
    const { maxCost } = value;
    check.object(maxCost, 'limits.maxCost');
    check.only(maxCost, ['amount', 'currency'], 'limits.maxCost.');
    if (!Number.isFinite(maxCost.amount) || maxCost.amount < 0) {
      check.fail('limits.maxCost.amount must be a nonnegative number');
    }
    if (typeof maxCost.currency !== 'string' || !CURRENCY.test(maxCost.currency)) {
      check.fail('limits.maxCost.currency must be a three-letter uppercase code');
    }
    limits.maxCost = { amount: maxCost.amount, currency: maxCost.currency };
  }
  return limits;
}

function parseShared(value, check, out) {
  if (defined(value.pin)) out.pin = check.filter(value.pin, 'pin');
  if (defined(value.allow)) out.allow = check.list(value.allow, 'allow', false);
  if (defined(value.prefer)) out.prefer = check.list(value.prefer, 'prefer', true);
  if (defined(value.strategy)) out.strategy = check.strategy(value.strategy, 'strategy');
}

function parseOverride(value, check) {
  check.object(value, 'override');
  check.only(value, OVERRIDE_KEYS, 'override.');
  const expiresAt = typeof value.expiresAt === 'string' && EXPIRY.test(value.expiresAt)
    ? Date.parse(value.expiresAt) : NaN;
  if (!Number.isFinite(expiresAt)) check.fail('override.expiresAt must be an ISO 8601 date-time with a zone');
  if (!['pin', 'allow', 'prefer', 'strategy'].some(key => defined(value[key]))) {
    check.fail('override must set a pin, allow, prefer or strategy');
  }
  const override = {};
  parseShared(value, { ...check, filter: (entry, name) => check.filter(entry, `override.${name}`),
    list: (entry, name, empty) => check.list(entry, `override.${name}`, empty),
    strategy: (entry, name) => check.strategy(entry, `override.${name}`) }, override);
  return { ...override, expiresAt };
}

/** Validate one parsed preferences file and normalize it. See references/routing-preferences.md. */
export function parseRoutingPreferences(value, scope) {
  if (!Object.hasOwn(FILTER_FIELDS, scope)) throw new TypeError('Expected a personal or project scope');
  const check = checker(scope);
  check.object(value, 'file');
  check.only(value, TOP_KEYS, '');
  if (value.version !== 1) check.fail('version must be 1');
  const out = {};
  parseShared(value, check, out);
  if (defined(value.limits)) out.limits = parseLimits(value.limits, check);
  if (defined(value.override)) out.override = parseOverride(value.override, check);
  return out;
}

function readScope(path, scope) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
  let value;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new TypeError(`${scope} routing preferences: ${error.message}`, { cause: error });
  }
  return parseRoutingPreferences(value, scope);
}

/** Read the stored preference files without writing anything. See references/routing-preferences.md. */
export function readRoutingPreferences({ home = homedir(), projectRoot } = {}) {
  return {
    personal: readScope(personalPreferencesPath(home), 'personal'),
    project: projectRoot === undefined ? null : readScope(projectPreferencesPath(projectRoot), 'project'),
  };
}

function checkSession(session) {
  const fail = message => { throw new TypeError(`session routing preferences: ${message}`); };
  if (!isObject(session)) fail('session must be an object');
  for (const key of Object.keys(session)) if (!SESSION_KEYS.includes(key)) fail(`unknown field "${key}"`);
  if (defined(session.loosenLimits) && typeof session.loosenLimits !== 'boolean') {
    fail('loosenLimits must be a boolean');
  }
  const { limits } = session;
  if (limits == null) return;
  if (!isObject(limits)) fail('limits must be an object');
  for (const key of Object.keys(limits)) {
    if (!['allowMetered', 'maxCost', 'requireCapacity'].includes(key)) fail(`unknown field "limits.${key}"`);
  }
  for (const key of ['allowMetered', 'requireCapacity']) {
    if (defined(limits[key]) && typeof limits[key] !== 'boolean') fail(`limits.${key} must be a boolean`);
  }
  const { maxCost } = limits;
  if (defined(maxCost) && (!isObject(maxCost) || !Number.isFinite(maxCost.amount) || maxCost.amount < 0
    || typeof maxCost.currency !== 'string' || !CURRENCY.test(maxCost.currency))) {
    fail('limits.maxCost must hold a nonnegative amount and a three-letter uppercase currency');
  }
}

function scopeRecord(source) {
  const record = {};
  for (const key of STORED) if (source?.[key] != null) record[key] = source[key];
  return Object.keys(record).length ? record : undefined;
}

function mergeMetered(stored, session, loosen, notes) {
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

function mergeMaxCost(stored, session, loosen, notes) {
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
export function mergeRoutingPreferences({ personal = null, project = null, session = {}, now }) {
  if (!Number.isFinite(now)) throw new RangeError('Merging preferences requires a clock');
  checkSession(session);
  const notes = [];
  const stored = [['project', project], ['personal', personal]].map(([scope, entry]) =>
    [scope, entry ? structuredClone(entry) : null]);
  for (const [scope, entry] of stored) {
    if (entry?.override && entry.override.expiresAt <= now) {
      delete entry.override;
      notes.push({ code: 'override-expired', scope });
    }
  }
  for (const field of ['pin', 'allow']) {
    for (const [scope, entry] of stored) {
      // A session pin also ends the personal allowlist, never the project's.
      const replaced = session[field] != null || (field === 'allow' && scope === 'personal' && session.pin != null);
      if (!entry || !replaced) continue;
      if (entry[field] != null) {
        delete entry[field];
        notes.push({ code: 'replaced-by-session', scope, field });
      }
      if (entry.override?.[field] != null) {
        delete entry.override[field];
        notes.push({ code: 'replaced-by-session', scope, field: `override.${field}` });
        if (Object.keys(entry.override).length === 1) delete entry.override;
      }
    }
  }
  const preferences = {};
  const task = scopeRecord(session);
  if (task) preferences.task = task;
  for (const [scope, entry] of stored) {
    const record = scopeRecord(entry);
    if (record) preferences[scope] = record;
  }
  const loosen = session.loosenLimits === true;
  const metered = mergeMetered(stored, session, loosen, notes);
  const cost = mergeMaxCost(stored, session, loosen, notes);
  const limits = {};
  const allowMetered = cost.mismatch ? false : metered;
  if (defined(allowMetered)) limits.allowMetered = allowMetered;
  if (cost.maxCost) limits.maxCost = cost.maxCost;
  if (typeof session.limits?.requireCapacity === 'boolean') limits.requireCapacity = session.limits.requireCapacity;
  return { preferences, limits, notes };
}

/** Read the stored files and merge them with the session's instructions. See references/routing-preferences.md. */
export function loadRoutingPreferences({ home, projectRoot, session, now } = {}) {
  const stored = readRoutingPreferences({ ...(home === undefined ? {} : { home }), projectRoot });
  return mergeRoutingPreferences({ ...stored, session, now });
}
