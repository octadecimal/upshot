import { present } from "../present.ts";
import { test } from "node:test";
import { selectAssignment, PROJECT_PREFERENCES_FILE, loadRoutingPreferences, mergeRoutingPreferences, parseRoutingPreferences, personalPreferencesPath, projectPreferencesPath, readRoutingPreferences } from "../../../server/routing/index.ts";
import { join } from "node:path";
import { tmpdir as tempDirectory } from "node:os";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 15, 12);
const future = '2026-12-16T12:00:00Z';
const past = '2026-12-14T12:00:00Z';
const task = {
  authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
  requiredCapabilities: ['edit'], bounded: true,
};

function candidate(routeId: string, overrides = {}) {
  return {
    routeId, modelProvider: routeId, modelId: routeId, harness: 'worker-host',
    providerInstance: 'instance', subscriptionId: routeId,
    discovery: { listed: true, enabled: true, dispatchSupported: true },
    capabilities: { edit: true }, cost: { kind: 'included' },
    profile: { quality: 1, default: false }, poolIds: [routeId],
    estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: 'percent' }],
    ...overrides,
  };
}

function capacityFor(ids: string[]) {
  return { now, maxAgeMs: hour, pools: ids.map(id => ({ id, windows: ['weekly'] })),
    observations: ids.map(id => ({ poolId: id, window: 'weekly', source: 'telemetry', remaining: 20,
      observedAt: now - 1000, resetAt: now + 5 * hour, unit: 'percent' })) };
}

function select(t: test.TestContext, loaded: Pick<ReturnType<typeof loadRoutingPreferences>, "preferences"> & Partial<Pick<ReturnType<typeof loadRoutingPreferences>, "limits">>, candidates = [candidate('anthropic'), candidate('google')]) {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-prefs-learning-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  return selectAssignment({ task, candidates, capacity: capacityFor(candidates.map(entry => entry.routeId)),
    learningHome, ...loaded });
}

function folders(t: test.TestContext) {
  const root = mkdtempSync(join(tempDirectory(), 'upshot-prefs-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const project = join(root, 'project');
  mkdirSync(home);
  mkdirSync(project);
  return { home, project };
}

function writePersonal(home: string, value: unknown, prefix = '') {
  mkdirSync(join(home, '.upshot-routing'), { recursive: true });
  writeFileSync(personalPreferencesPath(home), prefix + (typeof value === 'string' ? value : JSON.stringify(value)));
}

const personal = (fields: Record<string, unknown>) => parseRoutingPreferences({ version: 1, ...fields }, 'personal');
const project = (fields: Record<string, unknown>) => parseRoutingPreferences({ version: 1, ...fields }, 'project');
const rejects = (value: unknown, scope: unknown, pattern: RegExp) => assert.throws(() => parseRoutingPreferences(value, scope),
  error => error instanceof TypeError && error.message.startsWith(`${String(scope)} routing preferences: `)
    && pattern.test(error.message));

test('stored files are read, normalized and passed straight to the selector', t => {
  const { home, project: root } = folders(t);
  assert.deepEqual(readRoutingPreferences({ home, projectRoot: root }), { personal: null, project: null });
  writePersonal(home, { version: 1, prefer: [{ modelProvider: 'google' }], strategy: 'quality',
    limits: { allowMetered: true, maxCost: { amount: 5, currency: 'USD' } },
    override: { strategy: 'conserve', expiresAt: future } }, '\uFEFF');
  assert.deepEqual(readRoutingPreferences({ home }), {
    personal: { prefer: [{ modelProvider: 'google' }], strategy: 'quality',
      limits: { allowMetered: true, maxCost: { amount: 5, currency: 'USD' } },
      override: { strategy: 'conserve', expiresAt: Date.parse(future) } },
    project: null });
  writeFileSync(projectPreferencesPath(root), JSON.stringify({ version: 1, allow: [{ harness: 'worker-host' }] }));
  assert.equal(PROJECT_PREFERENCES_FILE, '.upshot-routing.json');
  assert.deepEqual(readRoutingPreferences({ home, projectRoot: root }).project,
    { allow: [{ harness: 'worker-host' }] });
  const loaded = loadRoutingPreferences({ home, projectRoot: root, now });
  const result = select(t, loaded);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'google');
  assert.equal(result.strategy, 'conserve');
});

test('invalid JSON names the scope and other fs errors propagate', t => {
  const { home, project: root } = folders(t);
  writePersonal(home, '{ nope');
  assert.throws(() => readRoutingPreferences({ home }), error => error instanceof TypeError
    && error.message.startsWith('personal routing preferences: ') && error.cause instanceof SyntaxError);
  writePersonal(home, { version: 1 });
  mkdirSync(projectPreferencesPath(root));
  assert.throws(() => readRoutingPreferences({ home, projectRoot: root }), error => error instanceof Error && 'code' in error && error.code === 'EISDIR');
});

test('unknown fields and malformed values are rejected', () => {
  rejects({ version: 1, foo: 1 }, 'personal', /unknown field "foo"/);
  rejects({ version: 1, limits: { x: 1 } }, 'personal', /unknown field "limits\.x"/);
  rejects({ version: 1, limits: { maxCost: { amount: 1, currency: 'USD', x: 1 } } }, 'personal',
    /unknown field "limits\.maxCost\.x"/);
  rejects({ version: 1, override: { strategy: 'quality', expiresAt: future, x: 1 } }, 'project',
    /unknown field "override\.x"/);
  rejects({ version: 1, override: { strategy: 'quality', expiresAt: future, limits: {} } }, 'project',
    /unknown field "override\.limits"/);
  rejects({ version: 1, pin: { color: 'red' } }, 'personal', /color/);
  rejects({ version: 1, pin: { modelId: '' } }, 'personal', /modelId/);
  rejects({ version: 1, pin: {} }, 'personal', /pin/);
  rejects({ version: 1, pin: { routeId: 'r' } }, 'personal', /routeId/);
  rejects({ version: 1, pin: { routeId: 'r' } }, 'project', /routeId/);
  rejects({ version: 1, prefer: [{ routeId: 'r' } ] }, 'personal', /routeId/);
  rejects({ version: 1, pin: { subscriptionId: 's' } }, 'project', /subscriptionId/);
  rejects({ version: 1, allow: [{ providerInstance: 'i' }] }, 'project', /providerInstance/);
  assert.deepEqual(personal({ pin: { subscriptionId: 's' } }), { pin: { subscriptionId: 's' } });
  rejects({}, 'personal', /version/);
  rejects({ version: 2 }, 'personal', /version/);
  rejects([], 'personal', /object/);
  rejects(null, 'project', /object/);
  rejects({ version: 1, strategy: 'fast' }, 'personal', /strategy/);
  rejects({ version: 1, allow: [] }, 'personal', /allow/);
  rejects({ version: 1, allow: {} }, 'personal', /allow/);
  rejects({ version: 1, override: { expiresAt: future } }, 'personal', /override/);
  rejects({ version: 1, override: { strategy: 'quality' } }, 'personal', /expiresAt/);
  rejects({ version: 1, override: { strategy: 'quality', expiresAt: '2026-12-16T12:00:00' } }, 'personal', /expiresAt/);
  rejects({ version: 1, override: { strategy: 'quality', expiresAt: '2026-13-45T99:00:00Z' } }, 'personal', /expiresAt/);
  rejects({ version: 1, override: { strategy: 'quality', expiresAt: 1 } }, 'personal', /expiresAt/);
  rejects({ version: 1, limits: { maxCost: { amount: 1, currency: 'usd' } } }, 'personal', /currency/);
  rejects({ version: 1, limits: { maxCost: { amount: -1, currency: 'USD' } } }, 'personal', /amount/);
  rejects({ version: 1, limits: { allowMetered: 'yes' } }, 'personal', /allowMetered/);
  assert.throws(() => parseRoutingPreferences({ version: 1 }, 'task'), TypeError);
  assert.deepEqual(personal({ prefer: [] }), { prefer: [] });
});

test('an expired override is dropped and an active one wins', t => {
  const expired = personal({ strategy: 'quality', override: { strategy: 'conserve', expiresAt: past } });
  const dropped = mergeRoutingPreferences({ personal: expired, now });
  assert.deepEqual(dropped.notes, [{ code: 'override-expired', scope: 'personal' }]);
  assert.deepEqual(dropped.preferences, { personal: { strategy: 'quality' } });
  assert.equal(select(t, dropped).strategy, 'quality');
  const active = personal({ strategy: 'quality', override: { strategy: 'conserve', expiresAt: future } });
  const kept = mergeRoutingPreferences({ personal: active, now });
  assert.deepEqual(kept.notes, []);
  assert.equal(present(present(kept.preferences.personal).override).expiresAt, Date.parse(future));
  assert.equal(select(t, kept).strategy, 'conserve');
});

test('a session pin replaces a stored pin that would otherwise conflict', t => {
  const stored = personal({ pin: { modelProvider: 'anthropic' } });
  const session = { pin: { modelProvider: 'google' } };
  const direct = select(t, { preferences: { personal: stored, task: session } });
  assert.equal(direct.status, 'held');
  assert.equal(direct.decisive.code, 'conflicting-pins');
  const merged = mergeRoutingPreferences({ personal: stored, session, now });
  assert.deepEqual(merged.notes, [{ code: 'replaced-by-session', scope: 'personal', field: 'pin' }]);
  const result = select(t, merged);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'google');
});

test('a session allow replaces stored allows and override pins', t => {
  const stored = personal({ allow: [{ modelProvider: 'anthropic' }],
    override: { pin: { modelProvider: 'anthropic' }, expiresAt: future } });
  const merged = mergeRoutingPreferences({ project: project({ allow: [{ harness: 'worker-host' }] }),
    personal: stored, session: { allow: [{ modelProvider: 'google' }] }, now });
  assert.deepEqual(merged.notes, [
    { code: 'replaced-by-session', scope: 'project', field: 'allow' },
    { code: 'replaced-by-session', scope: 'personal', field: 'allow' },
  ]);
  assert.deepEqual(present(present(merged.preferences.personal).override).pin, { modelProvider: 'anthropic' });
  const both = mergeRoutingPreferences({ personal: stored,
    session: { pin: { modelProvider: 'google' }, allow: [{ modelProvider: 'google' }] }, now });
  assert.deepEqual(both.notes.map(note => note.field), ['override.pin', 'allow']);
  assert.equal(both.preferences.personal, undefined);
  const result = select(t, both);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'google');
});

test('a session pin also drops the personal allow but never the project allow', t => {
  const session = { pin: { modelProvider: 'google' } };
  const stored = personal({ allow: [{ modelProvider: 'anthropic' }] });
  const dropped = mergeRoutingPreferences({ personal: stored, session, now });
  assert.deepEqual(dropped.notes, [{ code: 'replaced-by-session', scope: 'personal', field: 'allow' }]);
  assert.equal(dropped.preferences.personal, undefined);
  const result = select(t, dropped);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'google');
  const kept = mergeRoutingPreferences({ project: project({ allow: [{ modelProvider: 'anthropic' }] }),
    session, now });
  assert.deepEqual(kept.notes, []);
  assert.deepEqual(kept.preferences.project, { allow: [{ modelProvider: 'anthropic' }] });
  const blocked = select(t, kept);
  assert.equal(blocked.status, 'held');
  const google = blocked.alternatives.find(route => route.routeId === 'google');
  assert.equal(present(present(google).decision).code, 'route-outside-allowlist');
  assert.equal(present(present(google).decision).scope, 'project');
  const temporary = personal({ override: { allow: [{ modelProvider: 'anthropic' }], expiresAt: future } });
  const overridden = mergeRoutingPreferences({ personal: temporary, session, now });
  assert.deepEqual(overridden.notes, [{ code: 'replaced-by-session', scope: 'personal', field: 'override.allow' }]);
  assert.equal(overridden.preferences.personal, undefined);
  const both = mergeRoutingPreferences({ personal: stored,
    session: { ...session, allow: [{ modelProvider: 'google' }] }, now });
  assert.deepEqual(both.notes, [{ code: 'replaced-by-session', scope: 'personal', field: 'allow' }]);
});

test('a project pin that conflicts with a personal pin is kept and reported', t => {
  const loaded = mergeRoutingPreferences({ personal: personal({ pin: { modelProvider: 'anthropic' } }),
    project: project({ pin: { modelProvider: 'google' } }), now });
  assert.deepEqual(loaded.notes, []);
  const result = select(t, loaded);
  assert.equal(result.status, 'held');
  assert.equal(result.decisive.code, 'conflicting-pins');
  assert.deepEqual(result.decisive.fields, ['modelProvider']);
});

test('limits take the strictest stored value unless the member loosens them', t => {
  const merge = (stored: ReturnType<typeof parseRoutingPreferences>, session: Parameters<typeof mergeRoutingPreferences>[0]["session"], scope = 'personal') => mergeRoutingPreferences({
    [scope]: stored, session, now });
  const metered = (value: boolean) => personal({ limits: { allowMetered: value } });
  const projectMetered = (value: boolean) => project({ limits: { allowMetered: value } });
  assert.equal(mergeRoutingPreferences({ personal: metered(true), project: projectMetered(false), now })
    .limits.allowMetered, false);
  assert.equal(mergeRoutingPreferences({ personal: metered(true), project: projectMetered(true), now })
    .limits.allowMetered, true);
  assert.deepEqual(mergeRoutingPreferences({ personal: personal({}), now }).limits, {});
  const cost = (amount: number, currency: string) => ({ maxCost: { amount, currency } });
  assert.deepEqual(mergeRoutingPreferences({ personal: personal({ limits: cost(5, 'USD') }),
    project: project({ limits: cost(2, 'USD') }), now }).limits, cost(2, 'USD'));
  const mixed = mergeRoutingPreferences({ personal: personal({ limits: { ...cost(5, 'USD'), allowMetered: true } }),
    project: project({ limits: cost(2, 'EUR') }), now });
  assert.deepEqual(mixed.limits, { allowMetered: false });
  assert.deepEqual(mixed.notes, [{ code: 'max-cost-currency-mismatch' }]);
  assert.equal(merge(metered(false), { limits: { allowMetered: true } }).limits.allowMetered, false);
  const loosened = merge(metered(false), { limits: { allowMetered: true }, loosenLimits: true });
  assert.equal(loosened.limits.allowMetered, true);
  assert.deepEqual(loosened.notes, [{ code: 'loosened-by-member', scope: 'personal', field: 'allowMetered' }]);
  const raised = merge(personal({ limits: cost(2, 'USD') }), { limits: cost(10, 'USD'), loosenLimits: true });
  assert.deepEqual(raised.limits, cost(10, 'USD'));
  assert.deepEqual(raised.notes, [{ code: 'loosened-by-member', scope: 'personal', field: 'maxCost' }]);
  assert.deepEqual(merge(personal({}), { limits: { requireCapacity: true } }).limits, { requireCapacity: true });
  const lower = merge(personal({ limits: cost(5, 'USD') }), { limits: cost(2, 'USD'), loosenLimits: true });
  assert.deepEqual(lower.limits, cost(2, 'USD'));
  assert.deepEqual(lower.notes, []);
  assert.deepEqual(merge(personal({ limits: cost(5, 'USD') }), { limits: cost(5, 'USD'), loosenLimits: true }).notes, []);
  assert.deepEqual(merge(personal({ limits: cost(5, 'USD') }), { limits: cost(5, 'EUR'), loosenLimits: true }).notes,
    [{ code: 'loosened-by-member', scope: 'personal', field: 'maxCost' }]);
  for (const session of [{ limits: { requireCapacity: 'yes' } }, { limits: { allowMetered: 1 } }]) {
    const field = Object.keys(session.limits)[0];
    // @ts-expect-error An invalid session limit must still be rejected at runtime.
    assert.throws(() => merge(personal({}), session), error => error instanceof TypeError
      && error.message === `session routing preferences: limits.${String(field)} must be a boolean`);
  }
  // @ts-expect-error An invalid limit override must still be rejected at runtime.
  assert.throws(() => merge(personal({}), { loosenLimits: 'yes' }), error => error instanceof TypeError
    && error.message === 'session routing preferences: loosenLimits must be a boolean');
  const priced = [candidate('anthropic', { cost: { kind: 'metered', upper: 1, currency: 'USD' } })];
  const held = select(t, merge(metered(false), { limits: { allowMetered: true } }), priced);
  assert.equal(held.status, 'held');
  assert.equal(held.decisive.code, 'metered-cost-not-authorized');
  const allowed = select(t, loosened, priced);
  assert.equal(allowed.status, 'assigned');
});

test('session strategy and preferences rank before stored ones', t => {
  const stored = personal({ strategy: 'quality', prefer: [{ modelProvider: 'anthropic' }] });
  const loaded = mergeRoutingPreferences({ personal: stored,
    session: { strategy: 'conserve', prefer: [{ modelProvider: 'google' }] }, now });
  const result = select(t, loaded);
  assert.equal(result.strategy, 'conserve');
  assert.equal(result.routeId, 'google');
  assert.equal(result.decisive.code, 'task-preference');
});

test('the first live rule for the role ranks between a file override and its plain preference', t => {
  const { home, project: projectRoot } = folders(t);
  const pick = (modelProvider: string) => [{ modelProvider }];
  const temporary = { role: 'worker.routine', prefer: pick('google'), reason: 'Use this window', expiresAt: future };
  writePersonal(home, { version: 1, rules: [{ role: 'worker', prefer: pick('anthropic'), reason: 'Default worker order' }] });
  const projectFile = projectPreferencesPath(projectRoot);
  const projectRules = [
    { role: 'planner', prefer: pick('anthropic'), reason: 'Planning' },
    temporary,
    { role: 'worker', prefer: pick('anthropic'), reason: 'Other worker order' },
  ];
  const stored = { version: 1, rules: projectRules, prefer: pick('google') };
  writeFileSync(projectFile, JSON.stringify({ ...stored, override: { prefer: pick('anthropic'), expiresAt: future } }));
  const load = (clock = now, session = {}) => loadRoutingPreferences({ home, projectRoot, session, now: clock });
  assert.equal(select(t, load()).routeId, 'anthropic');
  writeFileSync(projectFile, JSON.stringify(stored));
  const rule = select(t, load());
  assert.equal(rule.routeId, 'google');
  assert.equal(rule.decisive.code, 'project-rule');
  assert.equal(select(t, load(now, { prefer: pick('anthropic') })).routeId, 'anthropic');
  const expired = selectAssignment({ task, candidates: [candidate('anthropic'), candidate('google')],
    capacity: { ...capacityFor(['anthropic', 'google']), now: Date.parse(future) }, ...load(Date.parse(future)) });
  assert.equal(expired.routeId, 'anthropic');
  assert.equal(expired.decisive.code, 'project-rule');
});

test('a floor holds a pool for named roles only with a current percentage reading', () => {
  const { preferences } = mergeRoutingPreferences({ now, project: project({
    prefer: [{ modelId: 'anthropic' }], quotaFloors: [{ poolId: 'anthropic', minRemainingPercent: 20, roles: ['reviewer'] }],
  }) });
  const candidates = [candidate('anthropic'), candidate('google')];
  const base = capacityFor(['anthropic', 'google']);
  const below = base.observations.map(entry => ({ ...entry, remaining: 19 }));
  const run = (observations: typeof below, role = 'worker') =>
    selectAssignment({ task: { ...task, role }, candidates, capacity: { ...base, observations }, preferences });
  const result = run(below);
  assert.equal(result.routeId, 'google');
  assert.equal(result.alternatives[0]?.decision?.code, 'quota-floor');
  assert.equal(run(below, 'reviewer').routeId, 'anthropic');
  assert.equal(run(base.observations).routeId, 'anthropic');
  assert.equal(run([]).routeId, 'anthropic');
  assert.equal(run(below.map(entry => ({ ...entry, resetAt: now }))).routeId, 'anthropic');
  assert.equal(run(below.map(entry => ({ ...entry, source: 'estimate' }))).routeId, 'anthropic');
});

test('stored rules cannot change pins, allowlists, or limits', t => {
  const prefer = [{ modelId: 'google' }];
  const rule = { role: 'worker', prefer, reason: 'First choice' };
  for (const field of ['pin', 'allow', 'limits', 'creditApproval']) {
    rejects({ version: 1, rules: [{ ...rule, [field]: true }] }, 'project', new RegExp(field));
  }
  rejects({ version: 1, rules: [{ ...rule, expiresAt: 'tomorrow' }] }, 'project', /rules\.0\.expiresAt/);
  rejects({ version: 1, rules: [{ ...rule, prefer: [{ subscriptionId: 'private' }] }] }, 'project', /subscriptionId/);
  const pins = mergeRoutingPreferences({ personal: personal({ rules: [rule], pin: { modelId: 'anthropic' } }), now });
  const allows = mergeRoutingPreferences({ project: project({ rules: [rule], allow: [{ modelId: 'anthropic' }] }), now });
  assert.equal(select(t, pins).alternatives[1]?.decision?.code, 'pin-mismatch');
  assert.equal(select(t, allows).alternatives[1]?.decision?.code, 'route-outside-allowlist');
});

test('impossible dates are rejected on every expiry field and valid offsets still work', () => {
  for (const expiresAt of ['2026-02-29T12:05Z', '2026-04-31T10:00:00+01:00', '2026-12-24T24:00:00Z']) {
    rejects({ version: 1, override: { strategy: 'quality', expiresAt } }, 'personal', /override\.expiresAt/);
    rejects({ version: 1, rules: [{ role: 'worker', prefer: [], reason: 'Temporary', expiresAt }] }, 'project', /rules\.0\.expiresAt/);
    rejects({ version: 1, creditDeadlines: [{ poolId: 'weekly', expiresAt }] }, 'personal', /creditDeadlines\.0\.expiresAt/);
  }
  assert.equal(personal({ override: { strategy: 'quality', expiresAt: '2028-02-29T12:30+01:00' } }).override?.expiresAt,
    Date.UTC(2028, 1, 29, 11, 30));
});

test('a floor uses the observed upper bound if an unestimated reservation hides the available share', () => {
  const { preferences } = mergeRoutingPreferences({ now, project: project({
    prefer: [{ modelId: 'anthropic' }], quotaFloors: [{ poolId: 'anthropic', minRemainingPercent: 20, roles: ['reviewer'] }],
  }) });
  const candidates = [candidate('anthropic', { estimates: [] }), candidate('google')];
  const base = capacityFor(['anthropic', 'google']);
  const observations = base.observations.map(entry => ({ ...entry, remaining: 19 }));
  const reservations = [{ id: 'unknown', poolId: 'anthropic', window: 'weekly', amount: null, unit: null, expiresAt: now + hour }];
  const run = (readings: typeof observations) =>
    selectAssignment({ task, candidates, capacity: { ...base, observations: readings, reservations }, preferences });
  assert.equal(run(observations).alternatives[0]?.decision?.code, 'quota-floor');
  assert.equal(run(observations).routeId, 'google');
  assert.equal(run([]).routeId, 'anthropic');
  assert.equal(run(observations.map(entry => ({ ...entry, observedAt: now - hour }))).routeId, 'anthropic');
});

test('the quota floor leaves an authorized metered route available', () => {
  const { preferences } = mergeRoutingPreferences({ now, project: project({
    quotaFloors: [{ poolId: 'anthropic', minRemainingPercent: 30, roles: ['reviewer'] }],
  }) });
  const capacity = capacityFor(['anthropic']);
  const metered = candidate('anthropic', { cost: { kind: 'metered', upper: 1, currency: 'USD' } });
  const run = (allowMetered: boolean) => selectAssignment({ task, candidates: [metered], capacity, preferences, limits: { allowMetered } });
  assert.equal(run(true).routeId, 'anthropic');
  assert.equal(run(false).decisive.code, 'metered-cost-not-authorized');
});

test('quota pace compares verified fits and a missing reading leaves the legacy order in place', () => {
  const { preferences } = mergeRoutingPreferences({ now, personal: personal({ quotaPace: true }) });
  const base = capacityFor(['anthropic', 'google']);
  const candidates = [candidate('anthropic'), candidate('google')];
  const readings = base.observations.map(entry => entry.poolId === 'google'
    ? { ...entry, remaining: 15, resetAt: now + hour } : entry);
  const run = (observations: typeof readings, stored = preferences) =>
    selectAssignment({ task, candidates, capacity: { ...base, observations }, preferences: stored });
  assert.equal(run(readings, {}).routeId, 'anthropic');
  assert.equal(run(readings).decisive.code, 'quota-pace');
  assert.equal(run(readings).routeId, 'google');
  const incomplete = readings.filter(entry => entry.poolId === 'anthropic');
  assert.deepEqual(run(incomplete), run(incomplete, {}));
});

test('a credit deadline only ranks a route already approved for the task', () => {
  const { preferences } = mergeRoutingPreferences({ now, personal: personal({
    creditDeadlines: [{ poolId: 'google', expiresAt: future }],
  }) });
  const included = candidate('anthropic');
  const credit = candidate('google', { cost: { kind: 'metered', includedExhausted: true, upper: 5, currency: 'USD' } });
  const base = capacityFor(['anthropic', 'google']);
  const run = (creditApproval: unknown, clock = now, limits = {}) => selectAssignment({
    task: { ...task, creditApproval }, candidates: [included, credit], capacity: { ...base, now: clock }, preferences, limits,
  });
  assert.equal(run(undefined).alternatives[1]?.decision?.code, 'credits-need-approval');
  assert.equal(run({ routeId: 'anthropic' }).alternatives[1]?.decision?.code, 'credits-need-approval');
  assert.equal(run({ routeId: 'google' }).decisive.code, 'credit-deadline');
  assert.equal(run({ routeId: 'google' }).routeId, 'google');
  assert.equal(run({ routeId: 'google' }, Date.parse(future)).routeId, 'anthropic');
  assert.equal(run({ routeId: 'google' }, now, { maxCost: { amount: 4, currency: 'USD' } }).routeId, 'anthropic');
});

test('conserve and utilize apply their leading criteria before quota pace and credit deadlines', () => {
  const base = capacityFor(['anthropic', 'google', 'credits']);
  const observations = base.observations.map(entry => entry.poolId === 'google'
    ? { ...entry, remaining: 50, resetAt: now + hour } : entry);
  const included = [candidate('anthropic', { profile: { quality: 2 } }), candidate('google')];
  const credit = candidate('credits', { cost: { kind: 'metered', includedExhausted: true } });
  for (const [strategy, decisive] of [['conserve', 'capacity-pressure'], ['utilize', 'earliest-verified-reset']] as const) {
    const { preferences: withPace } = mergeRoutingPreferences({ now, personal: personal({ strategy, quotaPace: true }) });
    const { preferences: withCredit } = mergeRoutingPreferences({ now, personal: personal({ strategy,
      creditDeadlines: [{ poolId: 'credits', expiresAt: future }],
    }) });
    const capacity = { ...base, observations };
    const paced = selectAssignment({ task, candidates: included, capacity, preferences: withPace });
    const deadlines = selectAssignment({ task: { ...task, creditApproval: { routeId: 'credits' } },
      candidates: [...included, credit], capacity, preferences: withCredit });
    assert.equal(paced.routeId, 'google', strategy);
    assert.equal(paced.decisive.code, decisive, strategy);
    assert.deepEqual(deadlines.eligibleRouteIds.slice(0, 2), ['google', 'anthropic'], strategy);
  }
});

test('paths and inputs are validated', () => {
  assert.throws(() => personalPreferencesPath('relative'), TypeError);
  assert.throws(() => projectPreferencesPath('relative'), TypeError);
  assert.throws(() => mergeRoutingPreferences({ now: Number.NaN }), RangeError);
  assert.throws(() => mergeRoutingPreferences({}), RangeError);
  assert.throws(() => mergeRoutingPreferences({ session: { override: { strategy: 'quality', expiresAt: now } }, now }),
    error => error instanceof TypeError && error.message.includes('unknown field "override"'));
  // @ts-expect-error Exercise the validation of an unknown session field.
  assert.throws(() => mergeRoutingPreferences({ session: { x: 1 }, now }),
    error => error instanceof TypeError && error.message.startsWith("session routing preferences: unknown field \"x\""));
});

test('host is accepted in personal and project filters and filters candidates without altering harness or providerInstance', t => {
  assert.deepEqual(personal({ pin: { host: 'antigravity' } }), { pin: { host: 'antigravity' } });
  assert.deepEqual(project({
    pin: { host: 'codex' },
    allow: [{ host: 'codex' }],
    prefer: [{ host: 'codex' }],
    override: { prefer: [{ host: 'antigravity' }], expiresAt: future },
  }), {
    pin: { host: 'codex' },
    allow: [{ host: 'codex' }],
    prefer: [{ host: 'codex' }],
    override: { prefer: [{ host: 'antigravity' }], expiresAt: Date.parse(future) },
  });
  rejects({ version: 1, pin: { host: '' } }, 'personal', /host/);
  rejects({ version: 1, pin: { host: '' } }, 'project', /host/);
  rejects({ version: 1, allow: [{ host: 123 }] }, 'project', /host/);
  rejects({ version: 1, pin: { providerInstance: 'i' } }, 'project', /providerInstance/);
  rejects({ version: 1, prefer: [{ subscriptionId: 's' }] }, 'project', /subscriptionId/);

  const { home, project: root } = folders(t);
  writePersonal(home, { version: 1, prefer: [{ host: 'antigravity' }] });
  writeFileSync(projectPreferencesPath(root), JSON.stringify({
    version: 1,
    allow: [{ host: 'antigravity' }],
    override: { pin: { host: 'antigravity' }, expiresAt: future },
  }));
  const loaded = loadRoutingPreferences({ home, projectRoot: root, now });
  const candidates = [
    candidate('claude', { host: 'claude-code', harness: 'claude-code', providerInstance: 'claude' }),
    candidate('gemini', { host: 'antigravity', harness: 't3-antigravity', providerInstance: 'ag' }),
  ];
  const result = select(t, loaded, candidates);
  assert.equal(result.status, 'assigned');
  assert.equal(result.routeId, 'gemini');
  assert.equal(present(present(result.alternatives.find(entry => entry.routeId === 'claude')).decision).code, 'pin-mismatch');

  const merged = mergeRoutingPreferences({
    personal: personal({ pin: { host: 'codex' } }),
    session: { prefer: [{ host: 'codex' }] },
    now,
  });
  const byHost = select(t, merged, [
    candidate('ag', { host: 'antigravity', harness: 'worker-host', providerInstance: 'shared' }),
    candidate('cx', { host: 'codex', harness: 'worker-host', providerInstance: 'shared' }),
  ]);
  assert.equal(byHost.status, 'assigned');
  assert.equal(byHost.routeId, 'cx');
});
