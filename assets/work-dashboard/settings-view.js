import { DEFAULT_UI_PREFS } from './work-model.js';

export const ready = true;

export const ROUTING_STRATEGIES = Object.freeze(['balanced', 'quality', 'conserve', 'utilize', 'manual']);

export const ALLOW_METERED_OPTIONS = Object.freeze([
  Object.freeze({ value: undefined, key: 'unset', label: 'Unset (inherit)' }),
  Object.freeze({ value: true, key: 'allow', label: 'Allow' }),
  Object.freeze({ value: false, key: 'block', label: 'Block' }),
]);

export const SCOPE_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;

export const REFRESH_OPTIONS = Object.freeze([
  Object.freeze({ value: 0, label: 'Off' }),
  Object.freeze({ value: 30, label: '30s' }),
  Object.freeze({ value: 60, label: '60s' }),
  Object.freeze({ value: 300, label: '5m' }),
]);

export const TIMEZONE_OPTIONS = Object.freeze([
  Object.freeze({ value: 'local', label: 'Local' }),
  Object.freeze({ value: 'utc', label: 'UTC' }),
]);

export const SLICE_SCOPE_OPTIONS = Object.freeze([
  Object.freeze({ value: true, label: 'Open only' }),
  Object.freeze({ value: false, label: 'Include merged' }),
]);

export const DEFAULT_VIEW_OPTIONS = Object.freeze([
  Object.freeze({ value: 'list', label: 'List' }),
  Object.freeze({ value: 'board', label: 'Board' }),
  Object.freeze({ value: 'graph', label: 'Graph' }),
  Object.freeze({ value: 'timeline', label: 'Timeline' }),
]);

export const CANONICAL_PROVIDER_WINDOWS = Object.freeze({
  codex: Object.freeze([
    Object.freeze({ window: '300 min', label: '5h (300 min)' }),
    Object.freeze({ window: '10080 min', label: '7d (10080 min)' }),
  ]),
  claude: Object.freeze([
    Object.freeze({ window: 'five_hour', label: '5h (five_hour)' }),
    Object.freeze({ window: 'seven_day', label: '7d (seven_day)' }),
  ]),
  antigravity: Object.freeze([
    Object.freeze({ window: 'five_hour', label: '5h (five_hour)' }),
    Object.freeze({ window: 'weekly', label: '7d (weekly)' }),
  ]),
});

const ANTIGRAVITY_GROUPS = Object.freeze([
  Object.freeze({ value: 'gemini', label: 'Gemini' }),
  Object.freeze({ value: 'claude_gpt', label: 'Claude & GPT' }),
]);

const CAPACITY_PROVIDER_OPTIONS = Object.freeze([
  Object.freeze({ value: 'codex', label: 'Codex' }),
  Object.freeze({ value: 'claude', label: 'Claude' }),
  Object.freeze({ value: 'antigravity', label: 'Antigravity' }),
]);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function el(doc, tag, className, ...children) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function btn(doc, className, onClick, ...children) {
  const node = el(doc, 'button', className, ...children);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

/** Format a single route filter object as `key=value, key2=value2`. */
export function formatFilterInput(filter) {
  if (!isObject(filter)) return '';
  return Object.entries(filter)
    .map(([key, value]) => `${key}=${value}`)
    .join(', ');
}

/** Format an array of route filter objects as one filter per line. */
export function formatFilterListInput(list) {
  if (!Array.isArray(list) || !list.length) return '';
  return list.map(formatFilterInput).filter(Boolean).join('\n');
}

/**
 * Parse a filter string (`key=value, key2=value2` or JSON object) without
 * duplicating server-side schema field validation.
 */
export function parseFilterInput(text, fieldName = 'filter') {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return { ok: true, value: JSON.parse(trimmed) };
    } catch {
      return { ok: false, error: `${fieldName}: invalid JSON syntax.` };
    }
  }
  const obj = {};
  const parts = trimmed.split(',').map(p => p.trim()).filter(Boolean);
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) {
      obj[part] = '';
    } else {
      const key = part.slice(0, eq).trim();
      const val = part.slice(eq + 1).trim();
      obj[key] = val;
    }
  }
  return { ok: true, value: obj };
}

/**
 * Parse a newline-separated filter list (or JSON array) without duplicating
 * server-side schema field validation.
 */
export function parseFilterListInput(text, fieldName = 'filters') {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.startsWith('[')) {
    try {
      return { ok: true, value: JSON.parse(trimmed) };
    } catch {
      return { ok: false, error: `${fieldName}: invalid JSON array syntax.` };
    }
  }
  const lines = trimmed.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const items = [];
  for (let i = 0; i < lines.length; i += 1) {
    const parsed = parseFilterInput(lines[i], `${fieldName}[${i}]`);
    if (!parsed.ok) return parsed;
    if (parsed.value !== undefined) items.push(parsed.value);
  }
  return { ok: true, value: items };
}

/** Extract editable form values from `insights.routing.personalRaw`. */
export function formValuesFromPersonalRaw(personalRaw) {
  const raw = isObject(personalRaw) ? personalRaw : {};
  const limits = isObject(raw.limits) ? raw.limits : {};
  const maxCost = isObject(limits.maxCost) ? limits.maxCost : null;
  const override = isObject(raw.override) ? raw.override : {};
  return {
    strategy: typeof raw.strategy === 'string' ? raw.strategy : '',
    pinText: formatFilterInput(raw.pin),
    allowText: formatFilterListInput(raw.allow),
    preferText: formatFilterListInput(raw.prefer),
    allowMetered: typeof limits.allowMetered === 'boolean' ? limits.allowMetered : undefined,
    maxCostAmount: maxCost && maxCost.amount !== undefined && maxCost.amount !== null ? String(maxCost.amount) : '',
    maxCostCurrency: maxCost && typeof maxCost.currency === 'string' ? maxCost.currency : 'USD',
    overrideStrategy: typeof override.strategy === 'string' ? override.strategy : '',
    overridePinText: formatFilterInput(override.pin),
    overrideAllowText: formatFilterListInput(override.allow),
    overridePreferText: formatFilterListInput(override.prefer),
    overrideExpiresAt: typeof override.expiresAt === 'string' ? override.expiresAt : '',
  };
}

/**
 * Patch `personalRaw` with edited form fields so newer/unmanaged top-level
 * keys (such as `fallback` from `host-aware-routing/3`) remain intact.
 * Leaves schema validation strictly to `POST /api/settings`.
 */
export function patchPersonalPreferences(personalRaw, formValues = {}) {
  const base = isObject(personalRaw) ? structuredClone(personalRaw) : {};
  base.version = 1;

  if (typeof formValues.strategy === 'string' && formValues.strategy.trim()) {
    base.strategy = formValues.strategy.trim();
  } else {
    delete base.strategy;
  }

  const pinParsed = parseFilterInput(formValues.pinText, 'pin');
  if (!pinParsed.ok) return pinParsed;
  if (pinParsed.value !== undefined) base.pin = pinParsed.value;
  else delete base.pin;

  const allowParsed = parseFilterListInput(formValues.allowText, 'allow');
  if (!allowParsed.ok) return allowParsed;
  if (allowParsed.value !== undefined) base.allow = allowParsed.value;
  else delete base.allow;

  const preferParsed = parseFilterListInput(formValues.preferText, 'prefer');
  if (!preferParsed.ok) return preferParsed;
  if (preferParsed.value !== undefined) base.prefer = preferParsed.value;
  else delete base.prefer;

  // Patch limits while preserving any unmanaged subfields on personalRaw.limits
  const nextLimits = isObject(base.limits) ? { ...base.limits } : {};
  if (typeof formValues.allowMetered === 'boolean') {
    nextLimits.allowMetered = formValues.allowMetered;
  } else {
    delete nextLimits.allowMetered;
  }
  const amountRaw = typeof formValues.maxCostAmount === 'string' ? formValues.maxCostAmount.trim() : '';
  if (amountRaw !== '') {
    const amountNum = Number(amountRaw);
    const currencyRaw = typeof formValues.maxCostCurrency === 'string'
      ? formValues.maxCostCurrency.trim().toUpperCase()
      : '';
    nextLimits.maxCost = {
      amount: Number.isFinite(amountNum) ? amountNum : amountRaw,
      currency: currencyRaw,
    };
  } else {
    delete nextLimits.maxCost;
  }
  if (Object.keys(nextLimits).length > 0) base.limits = nextLimits;
  else delete base.limits;

  // Patch timed override while preserving any unmanaged subfields if still active
  const ovPin = parseFilterInput(formValues.overridePinText, 'override.pin');
  if (!ovPin.ok) return ovPin;
  const ovAllow = parseFilterListInput(formValues.overrideAllowText, 'override.allow');
  if (!ovAllow.ok) return ovAllow;
  const ovPrefer = parseFilterListInput(formValues.overridePreferText, 'override.prefer');
  if (!ovPrefer.ok) return ovPrefer;
  const ovStrategy = typeof formValues.overrideStrategy === 'string' ? formValues.overrideStrategy.trim() : '';
  const ovExpires = typeof formValues.overrideExpiresAt === 'string' ? formValues.overrideExpiresAt.trim() : '';

  const hasAnyOverride = Boolean(ovStrategy || ovPin.value !== undefined
    || ovAllow.value !== undefined || ovPrefer.value !== undefined || ovExpires);
  if (hasAnyOverride) {
    const nextOverride = isObject(base.override) ? { ...base.override } : {};
    if (ovStrategy) nextOverride.strategy = ovStrategy;
    else delete nextOverride.strategy;
    if (ovPin.value !== undefined) nextOverride.pin = ovPin.value;
    else delete nextOverride.pin;
    if (ovAllow.value !== undefined) nextOverride.allow = ovAllow.value;
    else delete nextOverride.allow;
    if (ovPrefer.value !== undefined) nextOverride.prefer = ovPrefer.value;
    else delete nextOverride.prefer;
    if (ovExpires) nextOverride.expiresAt = ovExpires;
    else delete nextOverride.expiresAt;
    base.override = nextOverride;
  } else {
    delete base.override;
  }

  return { ok: true, payload: base };
}

/** Derive the canonical pool ID for a manual capacity target. */
export function canonicalPoolIdFor({ poolId, provider, scope, limitId, group } = {}) {
  if (typeof poolId === 'string' && poolId.trim()) {
    const trimmed = poolId.trim();
    const parts = trimmed.split(':');
    if (parts.length === 2 && (parts[0] === 'claude' || parts[0] === 'claude-code')) {
      return `claude-subscription:${parts[1]}`;
    }
    if (parts.length === 3 && parts[0] === 'codex') {
      return `codex-chatgpt:${parts[1]}:${parts[2]}`;
    }
    return trimmed;
  }
  const cleanScope = typeof scope === 'string' ? scope.trim() : '';
  if (!cleanScope) return '';
  if (provider === 'codex') {
    const lim = typeof limitId === 'string' && limitId.trim() ? limitId.trim() : 'codex';
    return `codex-chatgpt:${cleanScope}:${lim}`;
  }
  if (provider === 'claude') return `claude-subscription:${cleanScope}`;
  if (provider === 'antigravity') {
    const grp = group === 'claude_gpt' ? 'claude_gpt' : 'gemini';
    return `antigravity:${cleanScope}:${grp}`;
  }
  return `manual:${cleanScope}`;
}

/**
 * Deterministic browser-safe per-pool storage scope (`p-<16 hex chars>`) so
 * distinct pools on the same account (e.g. `antigravity:acct-a:gemini` vs
 * `antigravity:acct-a:claude_gpt`, or Codex vs Claude) never overwrite each
 * other's `manual-<hash>.json` file in `capacity-store.mjs`.
 */
export function poolStorageScope(poolId) {
  const normalized = canonicalPoolIdFor({ poolId });
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= BigInt(normalized.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return `p-${hash.toString(16).padStart(16, '0')}`;
}

/** Extract distinct known capacity pools from the current snapshot for the manual capacity selector. */
export function extractKnownCapacityPools(snapshot) {
  const pools = Array.isArray(snapshot?.pools) ? snapshot.pools : [];
  const byGroup = new Map();
  for (const pool of pools) {
    if (!pool || typeof pool !== 'object') continue;
    const poolId = typeof pool.groupId === 'string' && pool.groupId.trim()
      ? pool.groupId.trim()
      : (typeof pool.id === 'string' ? pool.id.trim() : '');
    if (!poolId) continue;

    const parts = poolId.split(':');
    let provider = null;
    let scope = null;
    let limitId = null;
    let group = null;
    if (parts.length === 3 && (parts[0] === 'codex-chatgpt' || parts[0] === 'codex')) {
      provider = 'codex';
      scope = parts[1];
      limitId = parts[2];
    } else if (parts.length === 2 && (parts[0] === 'claude-subscription' || parts[0] === 'claude' || parts[0] === 'claude-code')) {
      provider = 'claude';
      scope = parts[1];
    } else if (parts.length === 3 && parts[0] === 'antigravity') {
      provider = 'antigravity';
      scope = parts[1];
      group = parts[2];
    }
    if (!provider || !scope) continue;

    if (!byGroup.has(poolId)) {
      const displayName = typeof pool.name === 'string' && pool.name.trim() ? pool.name.trim() : poolId;
      const scopeHint = limitId && limitId !== 'codex'
        ? `${scope} · ${limitId}`
        : scope;
      byGroup.set(poolId, {
        key: poolId,
        poolId,
        provider,
        scope,
        limitId,
        group,
        label: `${displayName} (${scopeHint})`,
        windows: {},
      });
    }
    const entry = byGroup.get(poolId);
    if (typeof pool.window === 'string' && pool.window.trim()) {
      entry.windows[pool.window.trim()] = {
        remaining: Number.isFinite(pool.remaining) ? pool.remaining : null,
        resetAt: typeof pool.resetAt === 'string' ? pool.resetAt : '',
        stale: Boolean(pool.stale),
        observedAt: typeof pool.observedAt === 'string' ? pool.observedAt : null,
      };
    }
  }
  return [...byGroup.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Parse an optional reset time string (ISO 8601 timestamp or relative like `+4h`, `+30m`, `+2d`)
 * into UTC epoch milliseconds.
 */
export function parseResetTimeInput(text, now = Date.now()) {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed) return { ok: true, value: undefined };
  const rel = /^\+(\d+(?:\.\d+)?)\s*(m|h|d)$/i.exec(trimmed);
  if (rel) {
    const amount = Number(rel[1]);
    const unit = rel[2].toLowerCase();
    const mult = unit === 'd' ? 24 * 3600_000 : unit === 'h' ? 3600_000 : 60_000;
    return { ok: true, value: Math.round(now + amount * mult) };
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) {
    return { ok: false, error: 'Reset time must be an ISO 8601 timestamp or relative duration (+30m, +4h, +2d).' };
  }
  return { ok: true, value: Math.trunc(parsed) };
}

/**
 * Build a `POST /api/capacity` save payload using canonical provider windows
 * (`300 min` / `10080 min` for Codex, `five_hour` / `seven_day` for Claude,
 * `five_hour` / `weekly` with `gemini` / `claude_gpt` for Antigravity).
 */
export function buildManualCapacityPayload(formValues = {}, now = Date.now()) {
  const provider = formValues.provider || 'codex';
  const windowSpecs = CANONICAL_PROVIDER_WINDOWS[provider];
  if (!windowSpecs) {
    return { ok: false, error: `Unsupported provider: ${String(provider)}.` };
  }

  const windows = [];
  const entries = isObject(formValues.windows) ? formValues.windows : {};
  for (const spec of windowSpecs) {
    const row = isObject(entries[spec.window]) ? entries[spec.window] : null;
    if (!row) continue;
    const remRaw = row.remaining === undefined || row.remaining === null ? '' : String(row.remaining).trim();
    if (remRaw === '') continue;
    const remaining = Number(remRaw);
    if (!Number.isFinite(remaining) || remaining < 0 || remaining > 100) {
      return { ok: false, error: `${spec.label}: remaining percent must be a number between 0 and 100.` };
    }
    const resetParsed = parseResetTimeInput(row.resetAt, now);
    if (!resetParsed.ok) {
      return { ok: false, error: `${spec.label}: ${resetParsed.error}` };
    }
    const winObj = { window: spec.window, remaining };
    if (resetParsed.value !== undefined) winObj.resetsAt = resetParsed.value;
    windows.push(winObj);
  }

  if (windows.length === 0) {
    return { ok: false, error: 'Enter a remaining percentage for at least one window.' };
  }

  let canonicalPoolId;
  if (typeof formValues.poolId === 'string' && formValues.poolId.trim()) {
    canonicalPoolId = canonicalPoolIdFor({ poolId: formValues.poolId });
  } else {
    const scope = typeof formValues.scope === 'string' ? formValues.scope.trim() : '';
    if (!scope || !SCOPE_PATTERN.test(scope)) {
      return { ok: false, error: 'Enter a valid scope token (for example, demo or acct-a).' };
    }
    const limitId = typeof formValues.limitId === 'string' && formValues.limitId.trim()
      ? formValues.limitId.trim()
      : 'codex';
    if (provider === 'codex' && !SCOPE_PATTERN.test(limitId)) {
      return { ok: false, error: 'Enter a valid Codex limit ID (for example, codex).' };
    }
    canonicalPoolId = canonicalPoolIdFor({
      provider,
      scope,
      limitId,
      group: formValues.group === 'claude_gpt' ? 'claude_gpt' : 'gemini',
    });
  }

  const reading = {
    version: 1,
    observedAt: Math.trunc(now),
    source: 'user',
    scope: poolStorageScope(canonicalPoolId),
    pools: [{
      poolId: canonicalPoolId,
      windows,
    }],
  };

  return {
    ok: true,
    payload: {
      action: 'save',
      provider: 'manual',
      reading,
    },
  };
}

/**
 * Build a `POST /api/capacity` clear payload.
 * Refuses blank/invalid scope for non-`all` clears (returns `null`).
 * When `poolId` and `manualOnly` are set, targets only that pool's `manual`
 * storage file (`poolStorageScope(poolId)`) without touching sibling pools.
 */
export function buildClearCapacityPayload({ all = false, provider, scope, poolId, manualOnly = false } = {}) {
  if (all) return { action: 'clear', all: true };
  if (manualOnly) {
    const targetPoolId = canonicalPoolIdFor({ poolId, provider, scope });
    if (!targetPoolId) return null;
    if (!poolId && (!scope || !SCOPE_PATTERN.test(String(scope).trim()))) return null;
    return {
      action: 'clear',
      provider: 'manual',
      scope: poolStorageScope(targetPoolId),
    };
  }
  const cleanScope = typeof scope === 'string' ? scope.trim() : '';
  if (!cleanScope || !SCOPE_PATTERN.test(cleanScope)) return null;
  const payload = { action: 'clear', scope: cleanScope };
  if (typeof provider === 'string' && provider.trim()) payload.provider = provider.trim();
  return payload;
}

/**
 * Return selectable learning project IDs strictly from `insights.learning.projectIds`
 * (never dashboard registry hashes).
 */
export function learningProjectOptions(learning) {
  const list = Array.isArray(learning?.projectIds) ? learning.projectIds : [];
  return list
    .filter(item => item && typeof item.projectId === 'string' && item.projectId.trim())
    .map(item => ({
      projectId: item.projectId.trim(),
      count: Number.isFinite(item.count) ? item.count : 0,
      label: `${item.projectId.trim()} (${Number.isFinite(item.count) ? item.count : 0} outcomes)`,
    }));
}

/** Classify API failure responses so Settings preserves form inputs on 409/503/errors. */
export function classifyApiFailure(result) {
  if (!result || result.ok) return { kind: 'ok', message: '' };
  if (result.status === 409 || result.code === 'REVISION_CONFLICT') {
    return {
      kind: 'conflict',
      message: result.error || 'Settings changed on disk since last load. Your edits are preserved below.',
      currentRevision: result.data?.currentRevision ?? null,
    };
  }
  if (result.status === 503 || result.code === 'READ_ONLY_STORAGE') {
    return {
      kind: 'readonly',
      message: result.error || 'Personal local storage is read-only or unavailable in this environment. Your edits are preserved below.',
    };
  }
  if (result.status === 403) {
    return {
      kind: 'forbidden',
      message: result.error || 'Session expired or unsafe local path refused.',
    };
  }
  if (result.status === 404 || result.disabled) {
    return {
      kind: 'disabled',
      message: result.error || 'Dashboard API is disabled in static or synthetic mode.',
    };
  }
  return {
    kind: 'error',
    message: result.error || 'Request failed.',
  };
}

function defaultCapacityForm(knownPools) {
  if (knownPools.length > 0) {
    const first = knownPools[0];
    return {
      selection: first.key,
      poolId: first.poolId,
      provider: first.provider,
      scope: first.scope,
      limitId: first.limitId || 'codex',
      group: first.group || 'gemini',
      windows: resetCapacityWindows(first.provider),
    };
  }
  return {
    selection: '__new__',
    poolId: '',
    provider: 'codex',
    scope: '',
    limitId: 'codex',
    group: 'gemini',
    windows: resetCapacityWindows('codex'),
  };
}

function resetCapacityWindows(provider) {
  const windows = {};
  for (const spec of CANONICAL_PROVIDER_WINDOWS[provider] ?? []) {
    windows[spec.window] = { remaining: '', resetAt: '' };
  }
  return windows;
}

function isNodeInside(root, node) {
  if (!root || !node) return false;
  if (typeof root.contains === 'function') return root.contains(node);
  let cur = node;
  while (cur) {
    if (cur === root) return true;
    cur = cur.parentNode;
  }
  return false;
}

function isEditableControl(node) {
  const tag = String(node?.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function formatCurrentWindowSummary(info, now) {
  if (!info) return 'No reading';
  const parts = [];
  if (Number.isFinite(info.remaining)) parts.push(`Current: ${info.remaining}%`);
  else parts.push('Current: unknown');
  if (info.stale) parts.push('Stale');
  if (info.resetAt) {
    const resetMs = Date.parse(info.resetAt);
    if (Number.isFinite(resetMs) && resetMs <= now) parts.push('Reset elapsed');
    else parts.push(`Resets ${info.resetAt}`);
  }
  return parts.join(' · ');
}

export function mountPanel(container, initialState, host = {}) {
  const doc = container?.ownerDocument ?? globalThis.document;
  let state = initialState ?? {};

  const initialRouting = state.snapshot?.insights?.routing ?? null;
  let routingForm = formValuesFromPersonalRaw(initialRouting?.personalRaw);
  let routingRevision = initialRouting?.personalRevision ?? null;
  let routingDirty = false;
  let routingStatus = { tone: 'dim', text: 'Validated server-side via POST /api/settings' };
  let routingBanner = null;
  let routingConfirmClear = false;
  let routingBusy = false;
  let overrideOpen = Boolean(
    routingForm.overrideStrategy || routingForm.overridePinText
    || routingForm.overrideAllowText || routingForm.overridePreferText
    || routingForm.overrideExpiresAt,
  );

  let uiForm = { ...DEFAULT_UI_PREFS, ...(state.uiPrefs ?? state.snapshot?.uiPrefs ?? {}) };
  let uiRevision = state.snapshot?.uiPrefsRevision ?? null;
  let uiDirty = false;
  let uiStatus = { tone: 'dim', text: 'Applied immediately without reloading' };
  let uiBanner = null;
  let uiBusy = false;

  let learningSelectedProject = learningProjectOptions(state.snapshot?.insights?.learning)[0]?.projectId ?? '';
  let learningStatus = null;
  let learningConfirmReset = false;
  let learningBusy = false;

  let capacityForm = defaultCapacityForm(extractKnownCapacityPools(state.snapshot));
  let capacityDirty = false;
  let capacityStatus = { tone: 'dim', text: 'Persisted under ~/.upshot-dashboard/capacity/' };
  let capacityBanner = null;
  let capacityConfirmClearAll = false;
  let capacityConfirmClearScope = null;
  let capacityBusy = false;
  let deferredRender = false;
  let destroyed = false;

  function isApiAvailable() {
    if (host?.api && typeof host.api.available === 'boolean') return host.api.available;
    return state.apiAvailable === true;
  }

  function syncFromState(nextState) {
    state = nextState ?? {};
    const nextRouting = state.snapshot?.insights?.routing ?? null;
    if (!routingDirty) {
      routingForm = formValuesFromPersonalRaw(nextRouting?.personalRaw);
      routingRevision = nextRouting?.personalRevision ?? null;
      overrideOpen = Boolean(
        routingForm.overrideStrategy || routingForm.overridePinText
        || routingForm.overrideAllowText || routingForm.overridePreferText
        || routingForm.overrideExpiresAt,
      );
    } else if (nextRouting && nextRouting.personalRevision !== routingRevision && !routingBanner) {
      routingBanner = {
        kind: 'conflict',
        message: 'Personal preferences changed on disk. Reload from disk or reapply your edits.',
        currentRevision: nextRouting.personalRevision ?? null,
      };
    }

    const nextUiPrefs = state.uiPrefs ?? state.snapshot?.uiPrefs ?? DEFAULT_UI_PREFS;
    if (!uiDirty) {
      uiForm = { ...DEFAULT_UI_PREFS, ...nextUiPrefs };
      uiRevision = state.snapshot?.uiPrefsRevision ?? null;
    }

    const projOpts = learningProjectOptions(state.snapshot?.insights?.learning);
    if (!projOpts.some(o => o.projectId === learningSelectedProject)) {
      learningSelectedProject = projOpts[0]?.projectId ?? '';
    }

    if (!capacityDirty) {
      const known = extractKnownCapacityPools(state.snapshot);
      if (capacityForm.selection !== '__new__') {
        const matched = known.find(k => k.key === capacityForm.selection);
        if (matched) {
          capacityForm = {
            ...capacityForm,
            poolId: matched.poolId,
            provider: matched.provider,
            scope: matched.scope,
            limitId: matched.limitId || 'codex',
            group: matched.group || 'gemini',
            windows: resetCapacityWindows(matched.provider),
          };
        } else {
          capacityForm = defaultCapacityForm(known);
        }
      }
    }
  }

  async function validateRouting() {
    if (!isApiAvailable() || routingBusy) return;
    const personalRaw = state.snapshot?.insights?.routing?.personalRaw ?? null;
    const patched = patchPersonalPreferences(personalRaw, routingForm);
    if (!patched.ok) {
      routingStatus = { tone: 'rose', text: patched.error };
      render();
      return;
    }
    routingBusy = true;
    routingBanner = null;
    routingStatus = { tone: 'sub', text: 'Validating…' };
    render();
    try {
      const res = await host.api.post('/api/settings', {
        target: 'routing',
        action: 'validate',
        payload: patched.payload,
      });
      if (res?.ok) {
        routingStatus = { tone: 'mint', text: 'Valid personal routing preferences.' };
      } else {
        const fail = classifyApiFailure(res);
        if (fail.kind === 'readonly' || fail.kind === 'forbidden') {
          routingBanner = fail;
        }
        routingStatus = { tone: 'rose', text: fail.message };
      }
    } finally {
      routingBusy = false;
      render();
    }
  }

  async function saveRouting(overrideRevision) {
    if (!isApiAvailable() || routingBusy) return;
    const personalRaw = state.snapshot?.insights?.routing?.personalRaw ?? null;
    const patched = patchPersonalPreferences(personalRaw, routingForm);
    if (!patched.ok) {
      routingStatus = { tone: 'rose', text: patched.error };
      render();
      return;
    }
    const expectedRevision = overrideRevision !== undefined ? overrideRevision : routingRevision;
    routingBusy = true;
    routingBanner = null;
    routingConfirmClear = false;
    routingStatus = { tone: 'sub', text: 'Saving…' };
    render();
    try {
      const res = await host.api.post('/api/settings', {
        target: 'routing',
        action: 'save',
        payload: patched.payload,
        expectedRevision,
      });
      if (res?.ok) {
        routingRevision = res.data?.revision ?? null;
        routingDirty = false;
        routingBanner = null;
        routingStatus = { tone: 'mint', text: 'Saved ~/.upshot-routing/preferences.json.' };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        // Preserve routingDirty & form values on 409 / 503 / validation errors.
        if (fail.kind === 'conflict' || fail.kind === 'readonly' || fail.kind === 'forbidden') {
          routingBanner = fail;
        }
        routingStatus = { tone: fail.kind === 'conflict' ? 'amber' : 'rose', text: fail.message };
      }
    } finally {
      routingBusy = false;
      render();
    }
  }

  async function clearRouting() {
    if (!isApiAvailable() || routingBusy) return;
    routingBusy = true;
    routingBanner = null;
    routingStatus = { tone: 'sub', text: 'Clearing…' };
    render();
    try {
      const res = await host.api.post('/api/settings', {
        target: 'routing',
        action: 'clear',
        expectedRevision: routingRevision,
      });
      if (res?.ok) {
        routingRevision = null;
        routingDirty = false;
        routingConfirmClear = false;
        routingForm = formValuesFromPersonalRaw(null);
        routingStatus = { tone: 'mint', text: 'Cleared personal routing preferences.' };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        if (fail.kind === 'conflict' || fail.kind === 'readonly' || fail.kind === 'forbidden') {
          routingBanner = fail;
        }
        routingStatus = { tone: fail.kind === 'conflict' ? 'amber' : 'rose', text: fail.message };
      }
    } finally {
      routingBusy = false;
      render();
    }
  }

  async function reloadRoutingFromDisk() {
    if (!isApiAvailable() || routingBusy) return;
    routingDirty = false;
    routingBanner = null;
    routingStatus = { tone: 'sub', text: 'Reloading from disk…' };
    render();
    await host.api.refresh?.({ background: false });
    routingForm = formValuesFromPersonalRaw(state.snapshot?.insights?.routing?.personalRaw);
    routingRevision = state.snapshot?.insights?.routing?.personalRevision ?? null;
    routingStatus = { tone: 'mint', text: 'Reloaded latest personal preferences.' };
    render();
  }

  async function reapplyRoutingOnLatest() {
    if (!isApiAvailable() || routingBusy) return;
    const latestRevFromConflict = routingBanner?.currentRevision;
    await host.api.refresh?.({ background: false });
    const latestRev = state.snapshot?.insights?.routing?.personalRevision ?? latestRevFromConflict ?? null;
    routingRevision = latestRev;
    await saveRouting(latestRev);
  }

  async function saveUiPrefs(overrideRevision) {
    if (!isApiAvailable() || uiBusy) return;
    uiBusy = true;
    uiBanner = null;
    uiStatus = { tone: 'sub', text: 'Saving UI preferences…' };
    render();
    try {
      const expectedRevision = overrideRevision !== undefined ? overrideRevision : uiRevision;
      const res = await host.api.post('/api/settings', {
        target: 'ui-prefs',
        action: 'save',
        payload: {
          refreshIntervalSec: uiForm.refreshIntervalSec,
          timeZoneMode: uiForm.timeZoneMode,
          defaultOpenOnly: uiForm.defaultOpenOnly,
          defaultView: uiForm.defaultView,
        },
        expectedRevision,
      });
      if (res?.ok) {
        uiRevision = res.data?.revision ?? null;
        uiDirty = false;
        uiBanner = null;
        const savedPrefs = res.data?.prefs ?? uiForm;
        uiForm = { ...DEFAULT_UI_PREFS, ...savedPrefs };
        uiStatus = { tone: 'mint', text: 'Saved dashboard UI preferences.' };
        host.shell?.applyUiPrefs?.(savedPrefs);
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        if (fail.kind === 'conflict' || fail.kind === 'readonly' || fail.kind === 'forbidden') {
          uiBanner = fail;
        }
        uiStatus = { tone: fail.kind === 'conflict' ? 'amber' : 'rose', text: fail.message };
      }
    } finally {
      uiBusy = false;
      render();
    }
  }

  async function toggleLearningEnabled() {
    if (!isApiAvailable() || learningBusy) return;
    const currentEnabled = Boolean(state.snapshot?.insights?.learning?.enabled);
    learningBusy = true;
    learningStatus = { tone: 'sub', text: 'Updating learning state…' };
    render();
    try {
      const res = await host.api.post('/api/learning', {
        action: 'set-enabled',
        enabled: !currentEnabled,
      });
      if (res?.ok) {
        learningStatus = {
          tone: 'mint',
          text: res.data?.enabled ? 'Local learning enabled.' : 'Local learning paused.',
        };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        learningStatus = { tone: 'rose', text: fail.message };
      }
    } finally {
      learningBusy = false;
      render();
    }
  }

  async function forgetLearningProject() {
    if (!isApiAvailable() || learningBusy || !learningSelectedProject) return;
    learningBusy = true;
    learningStatus = { tone: 'sub', text: 'Forgetting project outcomes…' };
    render();
    try {
      const res = await host.api.post('/api/learning', {
        action: 'forget-project',
        projectId: learningSelectedProject,
      });
      if (res?.ok) {
        const deleted = Number.isFinite(res.data?.deleted) ? res.data.deleted : 0;
        learningStatus = {
          tone: 'mint',
          text: `Forgot ${deleted} ${deleted === 1 ? 'outcome' : 'outcomes'} for ${learningSelectedProject}.`,
        };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        learningStatus = { tone: 'rose', text: fail.message };
      }
    } finally {
      learningBusy = false;
      render();
    }
  }

  async function resetAllLearning() {
    if (!isApiAvailable() || learningBusy) return;
    learningBusy = true;
    learningStatus = { tone: 'sub', text: 'Resetting local learning store…' };
    render();
    try {
      const res = await host.api.post('/api/learning', {
        action: 'reset',
        confirm: true,
      });
      if (res?.ok) {
        const deleted = Number.isFinite(res.data?.deleted) ? res.data.deleted : 0;
        learningConfirmReset = false;
        learningStatus = {
          tone: 'mint',
          text: `Reset complete: deleted ${deleted} ${deleted === 1 ? 'outcome' : 'outcomes'}.`,
        };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        learningStatus = { tone: 'rose', text: fail.message };
      }
    } finally {
      learningBusy = false;
      render();
    }
  }

  async function saveManualCapacity() {
    if (!isApiAvailable() || capacityBusy) return;
    const built = buildManualCapacityPayload(capacityForm, Date.now());
    if (!built.ok) {
      capacityStatus = { tone: 'rose', text: built.error };
      render();
      return;
    }
    capacityBusy = true;
    capacityBanner = null;
    capacityStatus = { tone: 'sub', text: 'Saving capacity reading…' };
    render();
    try {
      const res = await host.api.post('/api/capacity', built.payload);
      if (res?.ok) {
        capacityDirty = false;
        capacityConfirmClearScope = null;
        capacityForm = {
          ...capacityForm,
          windows: resetCapacityWindows(capacityForm.provider),
        };
        capacityStatus = { tone: 'mint', text: 'Saved manual capacity reading.' };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        if (fail.kind === 'readonly' || fail.kind === 'forbidden') {
          capacityBanner = fail;
        }
        capacityStatus = { tone: 'rose', text: fail.message };
      }
    } finally {
      capacityBusy = false;
      render();
    }
  }

  async function clearSelectedCapacity() {
    if (!isApiAvailable() || capacityBusy) return;
    const scope = typeof capacityForm.scope === 'string' ? capacityForm.scope.trim() : '';
    const provider = capacityForm.provider;
    if (!scope || !SCOPE_PATTERN.test(scope)) {
      capacityStatus = {
        tone: 'rose',
        text: 'Select a pool or enter a scope token to clear, or use Clear all.',
      };
      render();
      return;
    }

    const canonicalPoolId = canonicalPoolIdFor(capacityForm);
    const knownPools = extractKnownCapacityPools(state.snapshot);
    const siblingPools = knownPools.filter(kp => kp.provider === provider && kp.scope === scope);
    const manualPayload = buildClearCapacityPayload({
      poolId: canonicalPoolId,
      provider,
      scope,
      manualOnly: true,
    });
    if (!manualPayload) {
      capacityStatus = {
        tone: 'rose',
        text: 'Select a pool or enter a scope token to clear, or use Clear all.',
      };
      render();
      return;
    }

    capacityBusy = true;
    capacityBanner = null;
    capacityConfirmClearScope = null;
    capacityStatus = { tone: 'sub', text: 'Clearing capacity reading…' };
    render();
    try {
      const manualRes = await host.api.post('/api/capacity', manualPayload);
      if (!manualRes?.ok) {
        const fail = classifyApiFailure(manualRes);
        if (fail.kind === 'readonly' || fail.kind === 'forbidden') {
          capacityBanner = fail;
        }
        capacityStatus = { tone: 'rose', text: fail.message };
        return;
      }

      const manualCleared = Number.isFinite(manualRes.data?.cleared) ? manualRes.data.cleared : 0;
      if (manualCleared > 0) {
        capacityDirty = false;
        capacityStatus = {
          tone: 'mint',
          text: `Cleared ${manualCleared} manual capacity ${manualCleared === 1 ? 'record' : 'records'} for ${canonicalPoolId}.`,
        };
        await host.api.refresh?.({ background: false });
        return;
      }

      // No per-pool manual record existed; if sibling pools share (provider, scope), confirm before clearing the shared scope.
      if (siblingPools.length > 1) {
        capacityConfirmClearScope = {
          provider,
          scope,
          siblingLabels: siblingPools.map(kp => kp.label),
        };
        capacityStatus = {
          tone: 'amber',
          text: `Shared ${provider} scope "${scope}" covers ${siblingPools.length} pools. Confirm below to clear the entire scope.`,
        };
        return;
      }

      const scopePayload = buildClearCapacityPayload({ provider, scope });
      const scopeRes = await host.api.post('/api/capacity', scopePayload);
      if (scopeRes?.ok) {
        const cleared = Number.isFinite(scopeRes.data?.cleared) ? scopeRes.data.cleared : 0;
        capacityDirty = false;
        capacityStatus = {
          tone: 'mint',
          text: `Cleared ${cleared} persisted capacity ${cleared === 1 ? 'record' : 'records'}.`,
        };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(scopeRes);
        if (fail.kind === 'readonly' || fail.kind === 'forbidden') {
          capacityBanner = fail;
        }
        capacityStatus = { tone: 'rose', text: fail.message };
      }
    } finally {
      capacityBusy = false;
      render();
    }
  }

  async function confirmClearCapacityScope() {
    if (!isApiAvailable() || capacityBusy || !capacityConfirmClearScope) return;
    const { provider, scope } = capacityConfirmClearScope;
    const scopePayload = buildClearCapacityPayload({ provider, scope });
    if (!scopePayload) return;
    capacityBusy = true;
    capacityBanner = null;
    capacityStatus = { tone: 'sub', text: `Clearing ${provider} scope "${scope}"…` };
    render();
    try {
      const res = await host.api.post('/api/capacity', scopePayload);
      if (res?.ok) {
        const cleared = Number.isFinite(res.data?.cleared) ? res.data.cleared : 0;
        capacityDirty = false;
        capacityConfirmClearScope = null;
        capacityStatus = {
          tone: 'mint',
          text: `Cleared ${cleared} persisted capacity ${cleared === 1 ? 'record' : 'records'} for scope "${scope}".`,
        };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        if (fail.kind === 'readonly' || fail.kind === 'forbidden') {
          capacityBanner = fail;
        }
        capacityStatus = { tone: 'rose', text: fail.message };
      }
    } finally {
      capacityBusy = false;
      render();
    }
  }

  async function clearAllCapacity() {
    if (!isApiAvailable() || capacityBusy) return;
    capacityBusy = true;
    capacityBanner = null;
    capacityStatus = { tone: 'sub', text: 'Clearing all persisted capacity…' };
    render();
    try {
      const res = await host.api.post('/api/capacity', buildClearCapacityPayload({ all: true }));
      if (res?.ok) {
        const cleared = Number.isFinite(res.data?.cleared) ? res.data.cleared : 0;
        capacityDirty = false;
        capacityConfirmClearAll = false;
        capacityStatus = {
          tone: 'mint',
          text: `Cleared ${cleared} persisted capacity ${cleared === 1 ? 'record' : 'records'}.`,
        };
        await host.api.refresh?.({ background: false });
      } else {
        const fail = classifyApiFailure(res);
        if (fail.kind === 'readonly' || fail.kind === 'forbidden') {
          capacityBanner = fail;
        }
        capacityStatus = { tone: 'rose', text: fail.message };
      }
    } finally {
      capacityBusy = false;
      render();
    }
  }

  function toneVar(tone) {
    if (tone === 'mint') return 'var(--mint)';
    if (tone === 'amber') return 'var(--amber)';
    if (tone === 'rose') return 'var(--rose)';
    if (tone === 'sub') return 'var(--sub)';
    return 'var(--dim)';
  }

  function renderRoutingCard(readOnly) {
    const box = el(doc, 'section', 'box');
    const routingInfo = state.snapshot?.insights?.routing ?? null;
    box.append(
      el(doc, 'div', 'panel-box-head',
        el(doc, 'h3', '', 'Personal routing preferences'),
        el(doc, 'span', 'panel-subhead', '~/.upshot-routing/')),
    );

    if (routingInfo?.personalError) {
      box.append(el(doc, 'div', 'panel-banner error', `Current personal file error: ${routingInfo.personalError}`));
    }

    if (routingBanner) {
      const bannerClass = routingBanner.kind === 'conflict' ? 'panel-banner warn' : 'panel-banner error';
      const banner = el(doc, 'div', bannerClass, el(doc, 'span', '', routingBanner.message));
      if (routingBanner.kind === 'conflict' && !readOnly) {
        const reloadBtn = btn(doc, 'btn-secondary', () => reloadRoutingFromDisk(), 'Reload from disk');
        const reapplyBtn = btn(doc, 'btn-primary', () => reapplyRoutingOnLatest(), 'Reapply my edits');
        reloadBtn.disabled = routingBusy;
        reapplyBtn.disabled = routingBusy;
        banner.append(el(doc, 'div', 'panel-banner-actions', reloadBtn, reapplyBtn));
      }
      box.append(banner);
    }

    // Strategy segmented control
    const stratField = el(doc, 'div', 'field');
    const stratAccent = el(doc, 'span', 'field-accent', routingForm.strategy || 'Default (balanced)');
    stratField.append(el(doc, 'label', '', el(doc, 'span', '', 'Routing strategy'), stratAccent));
    const stratSeg = el(doc, 'div', 'seg full');
    stratSeg.setAttribute('role', 'group');
    stratSeg.setAttribute('aria-label', 'Routing strategy');
    for (const strategy of ROUTING_STRATEGIES) {
      const b = btn(doc, '', () => {
        routingForm = {
          ...routingForm,
          strategy: routingForm.strategy === strategy ? '' : strategy,
        };
        routingDirty = true;
        render();
      }, strategy);
      b.setAttribute('aria-pressed', String(routingForm.strategy === strategy));
      b.disabled = readOnly || routingBusy;
      stratSeg.append(b);
    }
    stratField.append(stratSeg);
    box.append(stratField);

    // Allow metered credits 3-state control (Unset / Allow / Block)
    const meteredField = el(doc, 'div', 'field');
    const meteredLabelState = routingForm.allowMetered === true
      ? 'Allow'
      : routingForm.allowMetered === false
        ? 'Block'
        : 'Unset (inherit)';
    meteredField.append(
      el(doc, 'label', '',
        el(doc, 'span', '', 'Metered credit overages (limits.allowMetered)'),
        el(doc, 'span', 'field-accent', meteredLabelState)),
    );
    const meteredSeg = el(doc, 'div', 'seg full');
    meteredSeg.setAttribute('role', 'group');
    meteredSeg.setAttribute('aria-label', 'Allow metered credits');
    for (const opt of ALLOW_METERED_OPTIONS) {
      const b = btn(doc, '', () => {
        routingForm = { ...routingForm, allowMetered: opt.value };
        routingDirty = true;
        render();
      }, opt.label);
      b.setAttribute('aria-pressed', String(routingForm.allowMetered === opt.value));
      b.disabled = readOnly || routingBusy;
      meteredSeg.append(b);
    }
    meteredField.append(meteredSeg);
    box.append(meteredField);

    // Max cost amount + currency
    const costRow = el(doc, 'div', 'field-row');
    const amountField = el(doc, 'div', 'field');
    const amountInput = el(doc, 'input', 'panel-input');
    amountInput.id = 'set-max-cost-amount';
    amountInput.type = 'text';
    amountInput.setAttribute('inputmode', 'decimal');
    amountInput.placeholder = 'Optional (e.g. 2.50)';
    amountInput.value = routingForm.maxCostAmount;
    amountInput.disabled = readOnly || routingBusy;
    amountInput.addEventListener('input', event => {
      routingForm = { ...routingForm, maxCostAmount: event.target.value };
      routingDirty = true;
    });
    const amountLbl = el(doc, 'label', '', 'Max cost amount');
    amountLbl.setAttribute('for', 'set-max-cost-amount');
    amountField.append(amountLbl, amountInput);

    const currField = el(doc, 'div', 'field');
    const currInput = el(doc, 'input', 'panel-input mono');
    currInput.id = 'set-max-cost-currency';
    currInput.type = 'text';
    currInput.setAttribute('autocapitalize', 'characters');
    currInput.setAttribute('autocorrect', 'off');
    currInput.setAttribute('spellcheck', 'false');
    currInput.placeholder = 'USD';
    currInput.value = routingForm.maxCostCurrency;
    currInput.disabled = readOnly || routingBusy;
    currInput.addEventListener('input', event => {
      routingForm = { ...routingForm, maxCostCurrency: event.target.value };
      routingDirty = true;
    });
    const currLbl = el(doc, 'label', '', 'Currency (ISO 4217)');
    currLbl.setAttribute('for', 'set-max-cost-currency');
    currField.append(currLbl, currInput);
    costRow.append(amountField, currField);
    box.append(costRow);

    // Pin filter
    const pinField = el(doc, 'div', 'field');
    const pinLbl = el(doc, 'label', '',
      el(doc, 'span', '', 'Pin filter'),
      el(doc, 'span', 'field-hint', 'key=value, key2=value2'));
    pinLbl.setAttribute('for', 'set-routing-pin');
    const pinInput = el(doc, 'input', 'panel-input mono');
    pinInput.id = 'set-routing-pin';
    pinInput.type = 'text';
    pinInput.setAttribute('autocapitalize', 'none');
    pinInput.setAttribute('autocorrect', 'off');
    pinInput.setAttribute('spellcheck', 'false');
    pinInput.placeholder = 'modelProvider=anthropic, host=claude-code';
    pinInput.value = routingForm.pinText;
    pinInput.disabled = readOnly || routingBusy;
    pinInput.addEventListener('input', event => {
      routingForm = { ...routingForm, pinText: event.target.value };
      routingDirty = true;
    });
    pinField.append(pinLbl, pinInput);
    box.append(pinField);

    // Allow & Prefer lists
    const filtersRow = el(doc, 'div', 'field-row');
    const allowField = el(doc, 'div', 'field');
    const allowLbl = el(doc, 'label', '',
      el(doc, 'span', '', 'Allow list'),
      el(doc, 'span', 'field-hint', '1 filter/line'));
    allowLbl.setAttribute('for', 'set-routing-allow');
    const allowInput = el(doc, 'textarea', 'panel-textarea mono');
    allowInput.id = 'set-routing-allow';
    allowInput.setAttribute('autocapitalize', 'none');
    allowInput.setAttribute('autocorrect', 'off');
    allowInput.setAttribute('spellcheck', 'false');
    allowInput.placeholder = 'modelProvider=anthropic\nmodelProvider=google';
    allowInput.value = routingForm.allowText;
    allowInput.disabled = readOnly || routingBusy;
    allowInput.addEventListener('input', event => {
      routingForm = { ...routingForm, allowText: event.target.value };
      routingDirty = true;
    });
    allowField.append(allowLbl, allowInput);

    const preferField = el(doc, 'div', 'field');
    const preferLbl = el(doc, 'label', '',
      el(doc, 'span', '', 'Prefer order'),
      el(doc, 'span', 'field-hint', '1 filter/line'));
    preferLbl.setAttribute('for', 'set-routing-prefer');
    const preferInput = el(doc, 'textarea', 'panel-textarea mono');
    preferInput.id = 'set-routing-prefer';
    preferInput.setAttribute('autocapitalize', 'none');
    preferInput.setAttribute('autocorrect', 'off');
    preferInput.setAttribute('spellcheck', 'false');
    preferInput.placeholder = 'modelProvider=anthropic\nmodelProvider=google';
    preferInput.value = routingForm.preferText;
    preferInput.disabled = readOnly || routingBusy;
    preferInput.addEventListener('input', event => {
      routingForm = { ...routingForm, preferText: event.target.value };
      routingDirty = true;
    });
    preferField.append(preferLbl, preferInput);
    filtersRow.append(allowField, preferField);
    box.append(filtersRow);

    // Timed override disclosure
    const ovDetails = el(doc, 'details', 'override-details');
    ovDetails.open = overrideOpen;
    ovDetails.addEventListener('toggle', () => {
      overrideOpen = Boolean(ovDetails.open);
    });
    ovDetails.append(
      el(doc, 'summary', '',
        el(doc, 'span', '', 'Timed override (optional)'),
        el(doc, 'span', 'field-hint', routingForm.overrideExpiresAt ? 'Configured' : 'None')),
    );
    const ovBody = el(doc, 'div', 'override-body');

    const ovRow1 = el(doc, 'div', 'field-row');
    const ovStratField = el(doc, 'div', 'field');
    const ovStratSel = el(doc, 'select', 'panel-select');
    ovStratSel.id = 'set-override-strategy';
    ovStratSel.disabled = readOnly || routingBusy;
    const noneOpt = el(doc, 'option', '', 'None');
    noneOpt.value = '';
    if (!routingForm.overrideStrategy) noneOpt.selected = true;
    ovStratSel.append(noneOpt);
    for (const s of ROUTING_STRATEGIES) {
      const opt = el(doc, 'option', '', s);
      opt.value = s;
      if (routingForm.overrideStrategy === s) opt.selected = true;
      ovStratSel.append(opt);
    }
    ovStratSel.addEventListener('change', event => {
      routingForm = { ...routingForm, overrideStrategy: event.target.value };
      routingDirty = true;
    });
    const ovStratLbl = el(doc, 'label', '', 'Override strategy');
    ovStratLbl.setAttribute('for', 'set-override-strategy');
    ovStratField.append(ovStratLbl, ovStratSel);

    const ovPinField = el(doc, 'div', 'field');
    const ovPinInput = el(doc, 'input', 'panel-input mono');
    ovPinInput.id = 'set-override-pin';
    ovPinInput.type = 'text';
    ovPinInput.setAttribute('autocapitalize', 'none');
    ovPinInput.setAttribute('autocorrect', 'off');
    ovPinInput.setAttribute('spellcheck', 'false');
    ovPinInput.placeholder = 'modelProvider=google';
    ovPinInput.value = routingForm.overridePinText;
    ovPinInput.disabled = readOnly || routingBusy;
    ovPinInput.addEventListener('input', event => {
      routingForm = { ...routingForm, overridePinText: event.target.value };
      routingDirty = true;
    });
    const ovPinLbl = el(doc, 'label', '', 'Override pin');
    ovPinLbl.setAttribute('for', 'set-override-pin');
    ovPinField.append(ovPinLbl, ovPinInput);
    ovRow1.append(ovStratField, ovPinField);
    ovBody.append(ovRow1);

    const ovRow2 = el(doc, 'div', 'field-row');
    const ovAllowField = el(doc, 'div', 'field');
    const ovAllowLbl = el(doc, 'label', '', 'Override allow');
    ovAllowLbl.setAttribute('for', 'set-override-allow');
    const ovAllowInput = el(doc, 'textarea', 'panel-textarea mono');
    ovAllowInput.id = 'set-override-allow';
    ovAllowInput.setAttribute('autocapitalize', 'none');
    ovAllowInput.setAttribute('autocorrect', 'off');
    ovAllowInput.setAttribute('spellcheck', 'false');
    ovAllowInput.placeholder = '1 filter/line';
    ovAllowInput.value = routingForm.overrideAllowText;
    ovAllowInput.disabled = readOnly || routingBusy;
    ovAllowInput.addEventListener('input', event => {
      routingForm = { ...routingForm, overrideAllowText: event.target.value };
      routingDirty = true;
    });
    ovAllowField.append(ovAllowLbl, ovAllowInput);

    const ovPreferField = el(doc, 'div', 'field');
    const ovPreferLbl = el(doc, 'label', '', 'Override prefer');
    ovPreferLbl.setAttribute('for', 'set-override-prefer');
    const ovPreferInput = el(doc, 'textarea', 'panel-textarea mono');
    ovPreferInput.id = 'set-override-prefer';
    ovPreferInput.setAttribute('autocapitalize', 'none');
    ovPreferInput.setAttribute('autocorrect', 'off');
    ovPreferInput.setAttribute('spellcheck', 'false');
    ovPreferInput.placeholder = '1 filter/line';
    ovPreferInput.value = routingForm.overridePreferText;
    ovPreferInput.disabled = readOnly || routingBusy;
    ovPreferInput.addEventListener('input', event => {
      routingForm = { ...routingForm, overridePreferText: event.target.value };
      routingDirty = true;
    });
    ovPreferField.append(ovPreferLbl, ovPreferInput);
    ovRow2.append(ovAllowField, ovPreferField);
    ovBody.append(ovRow2);

    const ovExpField = el(doc, 'div', 'field');
    const ovExpLbl = el(doc, 'label', '', 'Expires at (ISO 8601 with zone)');
    ovExpLbl.setAttribute('for', 'set-override-expires');
    const ovExpInput = el(doc, 'input', 'panel-input mono');
    ovExpInput.id = 'set-override-expires';
    ovExpInput.type = 'text';
    ovExpInput.setAttribute('autocapitalize', 'none');
    ovExpInput.setAttribute('autocorrect', 'off');
    ovExpInput.setAttribute('spellcheck', 'false');
    ovExpInput.placeholder = '2026-12-21T22:00:00Z';
    ovExpInput.value = routingForm.overrideExpiresAt;
    ovExpInput.disabled = readOnly || routingBusy;
    ovExpInput.addEventListener('input', event => {
      routingForm = { ...routingForm, overrideExpiresAt: event.target.value };
      routingDirty = true;
    });
    const presetRow = el(doc, 'div', 'preset-row');
    for (const [label, ms] of [['+1h', 3600_000], ['+6h', 6 * 3600_000], ['+24h', 24 * 3600_000], ['+7d', 7 * 24 * 3600_000]]) {
      const pb = btn(doc, 'btn-secondary', () => {
        const isoStr = new Date(Date.now() + ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
        routingForm = { ...routingForm, overrideExpiresAt: isoStr };
        routingDirty = true;
        render();
      }, label);
      pb.disabled = readOnly || routingBusy;
      presetRow.append(pb);
    }
    ovExpField.append(ovExpLbl, el(doc, 'div', 'field-inline', ovExpInput, presetRow));
    ovBody.append(ovExpField);
    ovDetails.append(ovBody);
    box.append(ovDetails);

    // Tracked project config read-only notice
    box.append(
      el(doc, 'div', 'toggle-row',
        el(doc, 'div', '',
          el(doc, 'b', '', 'Project preferences (.upshot-routing.json)'),
          el(doc, 'div', 'toggle-desc', 'Tracked repository file stays read-only in the browser (edit via PR).')),
        el(doc, 'span', 'tag t-prop', 'Read-only')),
    );

    if (routingConfirmClear && !readOnly) {
      const confirmBtn = btn(doc, 'btn-danger', () => clearRouting(), 'Confirm clear');
      const cancelBtn = btn(doc, 'btn-secondary', () => {
        routingConfirmClear = false;
        render();
      }, 'Cancel');
      confirmBtn.disabled = routingBusy;
      cancelBtn.disabled = routingBusy;
      box.append(
        el(doc, 'div', 'inline-confirm',
          el(doc, 'span', '', 'Remove ~/.upshot-routing/preferences.json?'),
          el(doc, 'div', 'panel-banner-actions', confirmBtn, cancelBtn)),
      );
    }

    // Save bar
    const statusEl = el(doc, 'span', 'save-status', routingStatus.text);
    statusEl.style.setProperty('--c', toneVar(routingStatus.tone));
    const valBtn = btn(doc, 'btn-secondary', () => validateRouting(), 'Validate');
    const clearBtn = btn(doc, 'btn-secondary', () => {
      routingConfirmClear = true;
      render();
    }, 'Clear');
    const saveBtn = btn(doc, 'btn-primary', () => saveRouting(), 'Save local config');
    valBtn.disabled = readOnly || routingBusy;
    clearBtn.disabled = readOnly || routingBusy;
    saveBtn.disabled = readOnly || routingBusy;

    box.append(
      el(doc, 'div', 'save-bar',
        statusEl,
        el(doc, 'div', 'save-actions', valBtn, clearBtn, saveBtn)),
    );
    return box;
  }

  function renderLearningCard(readOnly) {
    const box = el(doc, 'section', 'box');
    const learning = state.snapshot?.insights?.learning ?? null;
    const enabled = Boolean(learning?.enabled);
    const total = Number.isFinite(learning?.totalOutcomes) ? learning.totalOutcomes : 0;
    const projectOpts = learningProjectOptions(learning);

    box.append(
      el(doc, 'div', 'panel-box-head',
        el(doc, 'h3', '', 'Local learning store'),
        el(doc, 'span', `tag ${enabled ? 't-prog' : 't-prop'}`,
          enabled ? 'Collecting' : learning?.chosen ? 'Paused' : 'Not enabled')),
    );

    if (learning?.error) {
      box.append(el(doc, 'div', 'panel-banner error', learning.error));
    }

    const learnSwitch = btn(doc, 'switch-btn', () => toggleLearningEnabled());
    learnSwitch.setAttribute('aria-pressed', String(enabled));
    learnSwitch.setAttribute('aria-label', 'Toggle local learning');
    learnSwitch.disabled = readOnly || learningBusy;
    box.append(
      el(doc, 'div', 'toggle-row',
        el(doc, 'div', '',
          el(doc, 'b', '', 'Record local routing outcomes'),
          el(doc, 'div', 'toggle-desc', `Stores first-pass results in ~/.upshot-learning/ (${total} recorded)`)),
        learnSwitch),
    );

    // Forget project outcomes (strictly from insights.learning.projectIds)
    const forgetField = el(doc, 'div', 'field');
    const forgetLbl = el(doc, 'label', '', 'Forget project outcomes');
    forgetLbl.setAttribute('for', 'set-forget-project');
    const projSel = el(doc, 'select', 'panel-select');
    projSel.id = 'set-forget-project';
    if (!projectOpts.length) {
      const emptyOpt = el(doc, 'option', '', 'No recorded projects in learning store');
      emptyOpt.value = '';
      projSel.append(emptyOpt);
      projSel.disabled = true;
    } else {
      for (const optInfo of projectOpts) {
        const opt = el(doc, 'option', '', optInfo.label);
        opt.value = optInfo.projectId;
        if (optInfo.projectId === learningSelectedProject) opt.selected = true;
        projSel.append(opt);
      }
      projSel.disabled = readOnly || learningBusy;
      projSel.addEventListener('change', event => {
        learningSelectedProject = event.target.value;
      });
    }
    const forgetBtn = btn(doc, 'btn-secondary', () => forgetLearningProject(), 'Forget project');
    forgetBtn.disabled = readOnly || learningBusy || !projectOpts.length || !learningSelectedProject;
    forgetField.append(forgetLbl, el(doc, 'div', 'field-inline', projSel, forgetBtn));
    box.append(forgetField);

    // Two-step inline reset confirmation
    const resetRow = el(doc, 'div', 'toggle-row',
      el(doc, 'div', '',
        el(doc, 'b', '', 'Reset all learning history'),
        el(doc, 'div', 'toggle-desc', 'Permanently deletes all local outcomes in outcomes.sqlite')));
    const resetBtn = btn(doc, 'btn-danger', () => {
      learningConfirmReset = true;
      render();
    }, 'Reset all');
    resetBtn.disabled = readOnly || learningBusy;
    resetRow.append(resetBtn);
    box.append(resetRow);

    if (learningConfirmReset && !readOnly) {
      const confirmBtn = btn(doc, 'btn-danger', () => resetAllLearning(), 'Confirm reset');
      const cancelBtn = btn(doc, 'btn-secondary', () => {
        learningConfirmReset = false;
        render();
      }, 'Cancel');
      confirmBtn.disabled = learningBusy;
      cancelBtn.disabled = learningBusy;
      box.append(
        el(doc, 'div', 'inline-confirm',
          el(doc, 'span', '', 'Delete every recorded local learning outcome?'),
          el(doc, 'div', 'panel-banner-actions', confirmBtn, cancelBtn)),
      );
    }

    if (learningStatus) {
      const st = el(doc, 'div', 'save-bar');
      const stText = el(doc, 'span', 'save-status', learningStatus.text);
      stText.style.setProperty('--c', toneVar(learningStatus.tone));
      st.append(stText);
      box.append(st);
    }
    return box;
  }

  function renderUiPrefsCard(readOnly) {
    const box = el(doc, 'section', 'box');
    box.append(
      el(doc, 'div', 'panel-box-head',
        el(doc, 'h3', '', 'Dashboard & live updates'),
        el(doc, 'span', 'panel-subhead', '~/.upshot-dashboard/ui-prefs.json')),
    );

    if (state.snapshot?.uiPrefsError) {
      box.append(el(doc, 'div', 'panel-banner error', state.snapshot.uiPrefsError));
    }

    if (uiBanner) {
      const bannerClass = uiBanner.kind === 'conflict' ? 'panel-banner warn' : 'panel-banner error';
      const banner = el(doc, 'div', bannerClass, el(doc, 'span', '', uiBanner.message));
      if (uiBanner.kind === 'conflict' && !readOnly) {
        const reloadBtn = btn(doc, 'btn-secondary', async () => {
          uiDirty = false;
          uiBanner = null;
          await host.api.refresh?.({ background: false });
          render();
        }, 'Reload');
        const reapplyBtn = btn(doc, 'btn-primary', async () => {
          const latestRev = uiBanner?.currentRevision;
          await host.api.refresh?.({ background: false });
          const nextRev = state.snapshot?.uiPrefsRevision ?? latestRev ?? null;
          uiRevision = nextRev;
          await saveUiPrefs(nextRev);
        }, 'Reapply');
        banner.append(el(doc, 'div', 'panel-banner-actions', reloadBtn, reapplyBtn));
      }
      box.append(banner);
    }

    // Auto-refresh interval
    const refField = el(doc, 'div', 'field');
    refField.append(el(doc, 'label', '', 'Auto-refresh interval (in-place, no reload)'));
    const refSeg = el(doc, 'div', 'seg full');
    refSeg.setAttribute('role', 'group');
    refSeg.setAttribute('aria-label', 'Auto-refresh interval');
    for (const opt of REFRESH_OPTIONS) {
      const b = btn(doc, '', () => {
        uiForm = { ...uiForm, refreshIntervalSec: opt.value };
        uiDirty = true;
        render();
      }, opt.label);
      b.setAttribute('aria-pressed', String(uiForm.refreshIntervalSec === opt.value));
      b.disabled = readOnly || uiBusy;
      refSeg.append(b);
    }
    refField.append(refSeg);
    box.append(refField);

    // Default timezone
    const tzField = el(doc, 'div', 'field');
    tzField.append(el(doc, 'label', '', 'Default timeline timezone'));
    const tzSeg = el(doc, 'div', 'seg full');
    tzSeg.setAttribute('role', 'group');
    tzSeg.setAttribute('aria-label', 'Default timezone');
    for (const opt of TIMEZONE_OPTIONS) {
      const b = btn(doc, '', () => {
        uiForm = { ...uiForm, timeZoneMode: opt.value };
        uiDirty = true;
        render();
      }, opt.label);
      b.setAttribute('aria-pressed', String(uiForm.timeZoneMode === opt.value));
      b.disabled = readOnly || uiBusy;
      tzSeg.append(b);
    }
    tzField.append(tzSeg);
    box.append(tzField);

    // Default slice scope
    const scopeField = el(doc, 'div', 'field');
    scopeField.append(el(doc, 'label', '', 'Default slice scope'));
    const scopeSeg = el(doc, 'div', 'seg full');
    scopeSeg.setAttribute('role', 'group');
    scopeSeg.setAttribute('aria-label', 'Default slice scope');
    for (const opt of SLICE_SCOPE_OPTIONS) {
      const b = btn(doc, '', () => {
        uiForm = { ...uiForm, defaultOpenOnly: opt.value };
        uiDirty = true;
        render();
      }, opt.label);
      b.setAttribute('aria-pressed', String(uiForm.defaultOpenOnly === opt.value));
      b.disabled = readOnly || uiBusy;
      scopeSeg.append(b);
    }
    scopeField.append(scopeSeg);
    box.append(scopeField);

    // Default workspace view
    const viewField = el(doc, 'div', 'field');
    viewField.append(el(doc, 'label', '', 'Default workspace view'));
    const viewSeg = el(doc, 'div', 'seg full');
    viewSeg.setAttribute('role', 'group');
    viewSeg.setAttribute('aria-label', 'Default view');
    for (const opt of DEFAULT_VIEW_OPTIONS) {
      const b = btn(doc, '', () => {
        uiForm = { ...uiForm, defaultView: opt.value };
        uiDirty = true;
        render();
      }, opt.label);
      b.setAttribute('aria-pressed', String(uiForm.defaultView === opt.value));
      b.disabled = readOnly || uiBusy;
      viewSeg.append(b);
    }
    viewField.append(viewSeg);
    box.append(viewField);

    const statusEl = el(doc, 'span', 'save-status', uiStatus.text);
    statusEl.style.setProperty('--c', toneVar(uiStatus.tone));
    const saveUiBtn = btn(doc, 'btn-primary', () => saveUiPrefs(), 'Save UI defaults');
    saveUiBtn.disabled = readOnly || uiBusy;
    box.append(el(doc, 'div', 'save-bar', statusEl, el(doc, 'div', 'save-actions', saveUiBtn)));
    return box;
  }

  function renderCapacityCard(readOnly) {
    const box = el(doc, 'section', 'box');
    const knownPools = extractKnownCapacityPools(state.snapshot);

    box.append(
      el(doc, 'div', 'panel-box-head',
        el(doc, 'h3', '', 'Manual capacity readings'),
        el(doc, 'span', 'panel-subhead', 'Codex · Claude · Antigravity')),
    );

    if (capacityBanner) {
      box.append(el(doc, 'div', 'panel-banner error', capacityBanner.message));
    }

    // Known pool or new provider/scope selector
    const poolField = el(doc, 'div', 'field');
    const poolLbl = el(doc, 'label', '', 'Target pool / scope');
    poolLbl.setAttribute('for', 'set-cap-pool');
    const poolSel = el(doc, 'select', 'panel-select');
    poolSel.id = 'set-cap-pool';
    poolSel.disabled = readOnly || capacityBusy;
    for (const kp of knownPools) {
      const opt = el(doc, 'option', '', kp.label);
      opt.value = kp.key;
      if (capacityForm.selection === kp.key) opt.selected = true;
      poolSel.append(opt);
    }
    const newOpt = el(doc, 'option', '', 'New provider & scope…');
    newOpt.value = '__new__';
    if (capacityForm.selection === '__new__') newOpt.selected = true;
    poolSel.append(newOpt);
    poolSel.addEventListener('change', event => {
      const val = event.target.value;
      capacityDirty = true;
      capacityConfirmClearScope = null;
      if (val === '__new__') {
        capacityForm = {
          selection: '__new__',
          poolId: '',
          provider: capacityForm.provider || 'codex',
          scope: '',
          limitId: 'codex',
          group: 'gemini',
          windows: resetCapacityWindows(capacityForm.provider || 'codex'),
        };
      } else {
        const matched = knownPools.find(k => k.key === val);
        if (matched) {
          capacityForm = {
            selection: matched.key,
            poolId: matched.poolId,
            provider: matched.provider,
            scope: matched.scope,
            limitId: matched.limitId || 'codex',
            group: matched.group || 'gemini',
            windows: resetCapacityWindows(matched.provider),
          };
        }
      }
      render();
    });
    poolField.append(poolLbl, poolSel);
    box.append(poolField);

    if (capacityForm.selection === '__new__') {
      const provField = el(doc, 'div', 'field');
      provField.append(el(doc, 'label', '', 'Provider'));
      const provSeg = el(doc, 'div', 'seg full');
      provSeg.setAttribute('role', 'group');
      provSeg.setAttribute('aria-label', 'Capacity provider');
      for (const opt of CAPACITY_PROVIDER_OPTIONS) {
        const b = btn(doc, '', () => {
          capacityForm = {
            ...capacityForm,
            provider: opt.value,
            windows: resetCapacityWindows(opt.value),
          };
          capacityDirty = true;
          render();
        }, opt.label);
        b.setAttribute('aria-pressed', String(capacityForm.provider === opt.value));
        b.disabled = readOnly || capacityBusy;
        provSeg.append(b);
      }
      provField.append(provSeg);
      box.append(provField);

      const scopeRow = el(doc, 'div', 'field-row');
      const scopeField = el(doc, 'div', 'field');
      const scopeLbl = el(doc, 'label', '', 'Scope token');
      scopeLbl.setAttribute('for', 'set-cap-scope');
      const scopeInput = el(doc, 'input', 'panel-input mono');
      scopeInput.id = 'set-cap-scope';
      scopeInput.type = 'text';
      scopeInput.setAttribute('autocapitalize', 'none');
      scopeInput.setAttribute('autocorrect', 'off');
      scopeInput.setAttribute('spellcheck', 'false');
      scopeInput.placeholder = 'demo or acct-a';
      scopeInput.value = capacityForm.scope;
      scopeInput.disabled = readOnly || capacityBusy;
      scopeInput.addEventListener('input', event => {
        capacityForm = { ...capacityForm, scope: event.target.value };
        capacityDirty = true;
      });
      scopeField.append(scopeLbl, scopeInput);
      scopeRow.append(scopeField);

      if (capacityForm.provider === 'codex') {
        const limField = el(doc, 'div', 'field');
        const limLbl = el(doc, 'label', '', 'Codex limit ID');
        limLbl.setAttribute('for', 'set-cap-limit');
        const limInput = el(doc, 'input', 'panel-input mono');
        limInput.id = 'set-cap-limit';
        limInput.type = 'text';
        limInput.setAttribute('autocapitalize', 'none');
        limInput.setAttribute('autocorrect', 'off');
        limInput.setAttribute('spellcheck', 'false');
        limInput.placeholder = 'codex';
        limInput.value = capacityForm.limitId;
        limInput.disabled = readOnly || capacityBusy;
        limInput.addEventListener('input', event => {
          capacityForm = { ...capacityForm, limitId: event.target.value };
          capacityDirty = true;
        });
        limField.append(limLbl, limInput);
        scopeRow.append(limField);
      } else if (capacityForm.provider === 'antigravity') {
        const grpField = el(doc, 'div', 'field');
        grpField.append(el(doc, 'label', '', 'Antigravity quota group'));
        const grpSeg = el(doc, 'div', 'seg full');
        for (const opt of ANTIGRAVITY_GROUPS) {
          const b = btn(doc, '', () => {
            capacityForm = { ...capacityForm, group: opt.value };
            capacityDirty = true;
            render();
          }, opt.label);
          b.setAttribute('aria-pressed', String(capacityForm.group === opt.value));
          b.disabled = readOnly || capacityBusy;
          grpSeg.append(b);
        }
        grpField.append(grpSeg);
        scopeRow.append(grpField);
      }
      box.append(scopeRow);
    }

    // Canonical window inputs (leave untouched windows blank so stale/past snapshot values are never silently re-saved)
    const selectedKnownPool = capacityForm.selection !== '__new__'
      ? knownPools.find(kp => kp.key === capacityForm.selection) ?? null
      : null;
    const nowMs = Math.max(Date.now(), Date.parse(state.snapshot?.observedAt) || 0);
    const specs = CANONICAL_PROVIDER_WINDOWS[capacityForm.provider] ?? [];
    for (const spec of specs) {
      const currentWin = capacityForm.windows?.[spec.window] ?? { remaining: '', resetAt: '' };
      const snapshotWin = selectedKnownPool?.windows?.[spec.window] ?? null;
      const grid = el(doc, 'div', 'cap-window-grid');
      const titleRow = el(doc, 'div', 'cap-window-title', el(doc, 'span', '', spec.label));
      if (snapshotWin) {
        titleRow.append(el(doc, 'span', 'field-hint', formatCurrentWindowSummary(snapshotWin, nowMs)));
      }
      grid.append(titleRow);

      const remField = el(doc, 'div', 'field');
      const remId = `set-cap-rem-${spec.window.replace(/\s+/g, '-')}`;
      const remLbl = el(doc, 'label', '', 'Remaining %');
      remLbl.setAttribute('for', remId);
      const remInput = el(doc, 'input', 'panel-input');
      remInput.id = remId;
      remInput.type = 'text';
      remInput.setAttribute('inputmode', 'decimal');
      remInput.placeholder = snapshotWin && Number.isFinite(snapshotWin.remaining)
        ? `Blank keeps unchanged (was ${snapshotWin.remaining}%)`
        : '0–100 (leave blank to skip)';
      remInput.value = currentWin.remaining;
      remInput.disabled = readOnly || capacityBusy;
      remInput.addEventListener('input', event => {
        const prevWin = capacityForm.windows?.[spec.window] ?? { remaining: '', resetAt: '' };
        capacityForm = {
          ...capacityForm,
          windows: {
            ...capacityForm.windows,
            [spec.window]: { ...prevWin, remaining: event.target.value },
          },
        };
        capacityDirty = true;
      });
      remField.append(remLbl, remInput);

      const resetField = el(doc, 'div', 'field');
      const resetId = `set-cap-reset-${spec.window.replace(/\s+/g, '-')}`;
      const resetLbl = el(doc, 'label', '', 'Resets at (optional)');
      resetLbl.setAttribute('for', resetId);
      const resetInput = el(doc, 'input', 'panel-input mono');
      resetInput.id = resetId;
      resetInput.type = 'text';
      resetInput.setAttribute('autocapitalize', 'none');
      resetInput.setAttribute('autocorrect', 'off');
      resetInput.setAttribute('spellcheck', 'false');
      resetInput.placeholder = '+4h or ISO timestamp';
      resetInput.value = currentWin.resetAt;
      resetInput.disabled = readOnly || capacityBusy;
      resetInput.addEventListener('input', event => {
        const prevWin = capacityForm.windows?.[spec.window] ?? { remaining: '', resetAt: '' };
        capacityForm = {
          ...capacityForm,
          windows: {
            ...capacityForm.windows,
            [spec.window]: { ...prevWin, resetAt: event.target.value },
          },
        };
        capacityDirty = true;
      });
      resetField.append(resetLbl, resetInput);

      grid.append(remField, resetField);
      box.append(grid);
    }

    if (capacityConfirmClearScope && !readOnly) {
      const confirmScopeBtn = btn(doc, 'btn-danger', () => confirmClearCapacityScope(), 'Confirm clear scope');
      const cancelScopeBtn = btn(doc, 'btn-secondary', () => {
        capacityConfirmClearScope = null;
        render();
      }, 'Cancel');
      confirmScopeBtn.disabled = capacityBusy;
      cancelScopeBtn.disabled = capacityBusy;
      box.append(
        el(doc, 'div', 'inline-confirm',
          el(doc, 'span', '',
            `Clear all persisted ${capacityConfirmClearScope.provider} telemetry for scope "${capacityConfirmClearScope.scope}" (${capacityConfirmClearScope.siblingLabels.join(', ')})?`),
          el(doc, 'div', 'panel-banner-actions', confirmScopeBtn, cancelScopeBtn)),
      );
    }

    if (capacityConfirmClearAll && !readOnly) {
      const confirmBtn = btn(doc, 'btn-danger', () => clearAllCapacity(), 'Confirm clear all');
      const cancelBtn = btn(doc, 'btn-secondary', () => {
        capacityConfirmClearAll = false;
        render();
      }, 'Cancel');
      confirmBtn.disabled = capacityBusy;
      cancelBtn.disabled = capacityBusy;
      box.append(
        el(doc, 'div', 'inline-confirm',
          el(doc, 'span', '', 'Clear every persisted capacity reading?'),
          el(doc, 'div', 'panel-banner-actions', confirmBtn, cancelBtn)),
      );
    }

    const statusEl = el(doc, 'span', 'save-status', capacityStatus.text);
    statusEl.style.setProperty('--c', toneVar(capacityStatus.tone));
    const clearOneBtn = btn(doc, 'btn-secondary', () => clearSelectedCapacity(), 'Clear pool');
    const clearAllBtn = btn(doc, 'btn-secondary', () => {
      capacityConfirmClearAll = true;
      render();
    }, 'Clear all');
    const saveCapBtn = btn(doc, 'btn-primary', () => saveManualCapacity(), 'Save reading');
    clearOneBtn.disabled = readOnly || capacityBusy;
    clearAllBtn.disabled = readOnly || capacityBusy;
    saveCapBtn.disabled = readOnly || capacityBusy;

    box.append(
      el(doc, 'div', 'save-bar',
        statusEl,
        el(doc, 'div', 'save-actions', clearOneBtn, clearAllBtn, saveCapBtn)),
    );
    return box;
  }

  function captureFocusState() {
    const active = doc?.activeElement;
    if (!active || !active.id || !isNodeInside(container, active)) return null;
    return {
      id: active.id,
      selectionStart: typeof active.selectionStart === 'number' ? active.selectionStart : null,
      selectionEnd: typeof active.selectionEnd === 'number' ? active.selectionEnd : null,
      scrollTop: typeof active.scrollTop === 'number' ? active.scrollTop : 0,
    };
  }

  function restoreFocusState(saved) {
    if (!saved || !saved.id || !container?.querySelector) return;
    const target = container.querySelector(`#${saved.id}`);
    if (!target || target.disabled) return;
    if (typeof target.focus === 'function') target.focus();
    if (saved.selectionStart !== null && saved.selectionEnd !== null) {
      if (typeof target.setSelectionRange === 'function') {
        try {
          target.setSelectionRange(saved.selectionStart, saved.selectionEnd);
        } catch {
          // Non-text inputs ignore setSelectionRange.
        }
      } else {
        target.selectionStart = saved.selectionStart;
        target.selectionEnd = saved.selectionEnd;
      }
    }
    if (typeof target.scrollTop === 'number') target.scrollTop = saved.scrollTop;
  }

  function render() {
    if (destroyed || !container || !doc) return;
    const savedFocus = captureFocusState();
    deferredRender = false;
    const readOnly = !isApiAvailable();
    const nodes = [];

    if (readOnly) {
      nodes.push(
        el(doc, 'div', 'panel-banner warn',
          'Read-only mode: this dashboard is a synthetic or static snapshot without an active loopback API. Write controls are disabled; open a live loopback dashboard to edit personal local settings.'),
      );
    }

    const grid = el(doc, 'div', 'set-grid',
      el(doc, 'div', 'set-stack',
        renderRoutingCard(readOnly),
        renderLearningCard(readOnly)),
      el(doc, 'div', 'set-stack',
        renderUiPrefsCard(readOnly),
        renderCapacityCard(readOnly)));

    nodes.push(grid);
    container.replaceChildren(...nodes);
    restoreFocusState(savedFocus);
  }

  function onContainerFocusOut() {
    if (destroyed || !deferredRender) return;
    const nextActive = doc?.activeElement;
    if (nextActive && isEditableControl(nextActive) && isNodeInside(container, nextActive)) {
      return;
    }
    render();
  }

  if (typeof container?.addEventListener === 'function') {
    container.addEventListener('focusout', onContainerFocusOut);
  }

  render();

  return {
    update(nextState) {
      syncFromState(nextState);
      const active = doc?.activeElement;
      if (active && isEditableControl(active) && isNodeInside(container, active)) {
        deferredRender = true;
        return;
      }
      render();
    },
    destroy() {
      destroyed = true;
      deferredRender = false;
      if (typeof container?.removeEventListener === 'function') {
        container.removeEventListener('focusout', onContainerFocusOut);
      }
      if (container?.replaceChildren) container.replaceChildren();
    },
  };
}
