import { present } from "../present.ts";
import { describe, test } from "node:test";
import * as capacity from "../../../server/routing/index.ts";
import { strict as assert } from "node:assert";
import { selectAssignment, claudeRoutingEvidence, ANTIGRAVITY_GROUPS, antigravityGroupFor, antigravityQuestionGroups, antigravityRoutingEvidence, allowanceCost, codexRoutingEvidence, interpretCapacity, type Candidate, type CapacityInput, type Observation, type RouteLimits } from "../../../server/routing/index.ts";
import { join } from "node:path";
import { tmpdir as tempDirectory } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { codexCapacity } from "../../../../tools/dashboard/codex-capacity.mjs";

void describe("capacity", () => {
  const hour = 3_600_000;
  const now = Date.UTC(2026, 11, 15, 12);
  const pools = [
    { id: 'primary', windows: ['short', 'weekly'] },
    { id: 'secondary', windows: ['weekly'] },
    { id: 'model', parentPoolId: 'secondary', windows: ['model'] },
    { id: 'alias', sharedPoolId: 'primary' },
  ];

  function sample(poolId: string, window: string, remaining: number | undefined, details: Partial<Observation> = {}): Observation {
    return { poolId, window, remaining, unit: 'percent', source: 'telemetry',
      observedAt: now - hour, resetAt: now + hour, ...details };
  }

  function assess(poolIds: string[], observations: Observation[], extra: Partial<CapacityInput> = {}) {
    return capacity.interpretCapacity({ now, maxAgeMs: 2 * hour, pools, poolIds, observations, ...extra });
  }

  function limit<T extends { limits: readonly { poolId: string; window: string | null }[] }>(result: T, poolId: string, window: string | null): T["limits"][number] {
    return present(result.limits.find((entry: T["limits"][number]) => entry.poolId === poolId && entry.window === window));
  }

  test('shared pools are counted once, model exhaustion still applies, and absent windows stay unknown', () => {
    assert.equal(typeof capacity.interpretCapacity, 'function');
    const result = assess(['alias', 'primary', 'model', 'unknown'], [
      sample('primary', 'weekly', 31, { resetAt: now + 143 * hour }),
      sample('secondary', 'weekly', 11),
      sample('model', 'model', 0),
    ]);
    assert.equal(result.status, 'exhausted');
    assert.equal(result.limits.length, 5);
    assert.equal(limit(result, 'secondary', 'weekly').available, 11);
    assert.equal(limit(result, 'primary', 'weekly').timeToResetMs, 143 * hour);
    assert.equal(limit(result, 'primary', 'short').status, 'unknown');
    assert.equal(limit(result, 'unknown', null).available, null);
  });

  test('fresh telemetry wins over estimates and stale screenshots expire', () => {
    const observations = [
      sample('primary', 'short', 20, { source: 'user', observedAt: now - 3 * hour }),
      sample('primary', 'weekly', 45),
      sample('primary', 'weekly', 31, { observedAt: now - 15_000 }),
      sample('primary', 'weekly', 80, { observedAt: now - 10_000, source: 'estimate' }),
    ];
    const result = assess(['primary'], observations.reverse());
    assert.equal(limit(result, 'primary', 'weekly').remaining, 31);
    assert.equal(limit(result, 'primary', 'weekly').source, 'telemetry');
    assert.equal(limit(result, 'primary', 'short').remaining, null);
  });

  test('newer telemetry can correct the reset boundary before the old boundary passes', () => {
    const result = assess(['primary'], [
      sample('primary', 'weekly', 45, { observedAt: now - hour, resetAt: now - 1000 }),
      sample('primary', 'weekly', 31, { observedAt: now - 2000, resetAt: now + hour }),
    ]);
    assert.equal(limit(result, 'primary', 'weekly').remaining, 31);
    assert.equal(limit(result, 'primary', 'weekly').timeToResetMs, hour);
  });

  test('an expired correction does not revive earlier measurements or estimates', () => {
    const result = assess(['primary'], [
      sample('primary', 'weekly', 45),
      sample('primary', 'weekly', 0, { observedAt: now - 2000, expiresAt: now - 1000 }),
      sample('primary', 'weekly', 90, { source: 'estimate' }),
    ]);
    assert.equal(limit(result, 'primary', 'weekly').available, null);
  });

  test('a rejection holds through stale and estimated balances, then expires without promising a refill', () => {
    const rejection = sample('model', 'model', undefined, {
      source: 'rejection', observedAt: now - 3 * hour, resetAt: now + 1000,
    });
    const estimate = sample('model', 'model', 100, { source: 'estimate' });
    const observations = [rejection, estimate];
    assert.equal(limit(assess(['model'], observations), 'model', 'model').status, 'exhausted');
    assert.equal(limit(assess(['model'], observations, { now: now + 1000 }), 'model', 'model').status, 'unknown');
    const confirmation = sample('model', 'model', 10, { observedAt: now - 500 });
    const result = assess(['model'], [...observations, confirmation]);
    assert.equal(limit(result, 'model', 'model').remaining, 10);
  });

  test('reservations on shared pools apply once per ID and expire independently of burn and reset', () => {
    const reservation = { id: 'job-a', poolId: 'alias', window: 'weekly', amount: 8, unit: 'percent', expiresAt: now + hour };
    const result = assess(['primary', 'alias'], [sample('primary', 'weekly', 31)], {
      reservations: [reservation, { ...reservation, poolId: 'primary' },
        { ...reservation, id: 'job-b', amount: 3 },
        { ...reservation, id: 'expired', expiresAt: now }],
      usage: [{ poolId: 'primary', window: 'weekly', unit: 'percent', amount: 4,
        startedAt: now - hour, endedAt: now, source: 'telemetry' }],
    });
    const weekly = limit(result, 'primary', 'weekly');
    assert.equal(weekly.available, 20);
    assert.equal(weekly.reserved, 11);
    assert.equal(weekly.timeToResetMs, hour);
    assert.deepEqual(weekly.burnRate, { perHour: 4, unit: 'percent', source: 'telemetry',
      startedAt: now - hour, endedAt: now });
  });

  test('a build adds concurrent job ranges within each window and reports missing evidence', () => {
    assert.equal(typeof capacity.estimateBuild, 'function');
    const result = capacity.estimateBuild({ now, maxAgeMs: 2 * hour, pools,
      observations: [sample('primary', 'short', 12), sample('primary', 'weekly', 31)],
      jobs: [
        { poolIds: ['primary', 'alias'], estimates: [
          { poolId: 'primary', window: 'weekly', min: 14, max: 20, unit: 'percent' },
          { poolId: 'primary', window: 'short', min: 1, max: 5, unit: 'percent' },
        ] },
        { poolIds: ['alias'], estimates: [
          { poolId: 'alias', window: 'weekly', min: 10, max: 15, unit: 'percent' },
        ] },
      ],
    });
    assert.equal(result.status, 'unknown');
    assert.deepEqual(limit(result, 'primary', 'weekly').demand, { min: 24, max: 35, unit: 'percent' });
    assert.equal(limit(result, 'primary', 'weekly').fit, 'uncertain');
    assert.equal(limit(result, 'primary', 'short').demand, null);
    assert.equal(limit(result, 'primary', 'short').fit, 'unknown');
  });

  test('a hard model limit blocks a build even if the parent fits', () => {
    const result = capacity.estimateBuild({ now, maxAgeMs: 2 * hour, pools,
      observations: [sample('secondary', 'weekly', 11), sample('model', 'model', 0)],
      jobs: [{ poolIds: ['model'], estimates: [
        { poolId: 'secondary', window: 'weekly', min: 3, max: 5, unit: 'percent' },
        { poolId: 'model', window: 'model', min: 1, max: 2, unit: 'percent' },
      ] }],
    });
    assert.equal(result.status, 'shortfall');
    assert.equal(limit(result, 'secondary', 'weekly').fit, 'fits');
    assert.equal(limit(result, 'model', 'model').fit, 'shortfall');
  });
});

void describe("routing provider evidence", () => {
  const hour = 3_600_000;
  const now = Date.UTC(2026, 11, 15, 12);
  const reset = Math.floor(now / 1000) + 3600;
  const claudeId = 'claude-subscription:demo';

  const claudeReading = (fields = {}) => ({
    version: 1, subscription: 'demo', source: 'telemetry', observedAt: now - 1000,
    rateLimits: { five_hour: { used_percentage: 40, resets_at: reset },
      seven_day: { used_percentage: 70.5, resets_at: reset + 7200 } },
    ...fields,
  });
  const claudeLimits = (five: string|number|null, seven: number) => ({
    five_hour: { used_percentage: five, resets_at: reset },
    seven_day: { used_percentage: seven, resets_at: reset + 7200 },
  });
  const claudeCost = (fields: Record<string, unknown>) => claudeRoutingEvidence(claudeReading(fields), now).costs[claudeId];
  const poolStatus = (evidence: Omit<CapacityInput, "now">, poolId: string) => interpretCapacity({
    poolIds: [poolId], now, maxAgeMs: evidence.maxAgeMs, pools: evidence.pools,
    observations: evidence.observations ?? [] }).status;

  test('Claude reading with both windows is included and keeps percent and reset in ms', () => {
    const evidence = claudeRoutingEvidence(claudeReading(), now);
    assert.deepEqual(evidence.pools, [{ id: claudeId, name: 'Claude subscription',
      subscription: 'Claude', windows: ['five_hour', 'seven_day'] }]);
    assert.equal(evidence.maxAgeMs, hour);
    assert.deepEqual(evidence.costs, { [claudeId]: { kind: 'included' } });
    assert.deepEqual(evidence.observations, [
      { poolId: claudeId, window: 'five_hour', source: 'telemetry', observedAt: now - 1000,
        resetAt: reset * 1000, remaining: 60, unit: '%' },
      { poolId: claudeId, window: 'seven_day', source: 'telemetry', observedAt: now - 1000,
        resetAt: (reset + 7200) * 1000, remaining: 29.5, unit: '%' },
    ]);
    assert.equal(poolStatus(evidence, claudeId), 'available');
  });

  test('a member reading keeps the user source', () => {
    const evidence = claudeRoutingEvidence(claudeReading({ source: 'user' }), now);
    assert.ok(evidence.observations.every(entry => entry.source === 'user'));
    assert.equal(evidence.observations.length, 2);
  });

  test('a missing window is an unknown limit', () => {
    const evidence = claudeRoutingEvidence(claudeReading({
      rateLimits: { five_hour: { used_percentage: 10, resets_at: reset } } }), now);
    assert.equal(evidence.costs[claudeId], null);
    assert.deepEqual(present(evidence.pools[0]).windows, ['five_hour', 'seven_day']);
    assert.equal(poolStatus(evidence, claudeId), 'unknown');
  });

  test('old readings and passed resets are unknown', () => {
    assert.equal(claudeCost({ observedAt: now - hour - 1 }), null);
    assert.deepEqual(claudeCost({ observedAt: now - hour + 1 }), { kind: 'included' });
    const passed = { five_hour: { used_percentage: 10, resets_at: reset },
      seven_day: { used_percentage: 10, resets_at: Math.floor(now / 1000) - 60 } };
    assert.equal(claudeCost({ observedAt: now - hour / 2, rateLimits: passed }), null);
    const none = { five_hour: { used_percentage: 10 }, seven_day: { used_percentage: 10, resets_at: null } };
    const open = claudeRoutingEvidence(claudeReading({ rateLimits: none }), now);
    assert.deepEqual(open.costs[claudeId], { kind: 'included' });
    assert.equal(present(open.observations[0]).resetAt, undefined);
  });

  test('an exhausted window is metered only when credits are spendable', () => {
    const rateLimits = claudeLimits(40, 100);
    assert.deepEqual(claudeCost({ rateLimits, usageCreditsSpendable: true }), { kind: 'metered', includedExhausted: true });
    assert.deepEqual(claudeCost({ rateLimits, usageCreditsSpendable: false }), { kind: 'included' });
    assert.equal(claudeCost({ rateLimits }), null);
    for (const value of ['yes', 1, null, 'true']) {
      assert.equal(claudeCost({ rateLimits, usageCreditsSpendable: value }), null);
    }
  });

  test('out-of-range or non-numeric percentages are dropped', () => {
    for (const bad of [-1, 101, '40', NaN, null, Infinity]) {
      const evidence = claudeRoutingEvidence(claudeReading({ rateLimits: claudeLimits(bad, 10) }), now);
      assert.deepEqual(evidence.observations.map(entry => entry.window), ['seven_day']);
      assert.equal(evidence.costs[claudeId], null);
    }
    const fractional = claudeRoutingEvidence(claudeReading({
      rateLimits: { ...claudeLimits(10, 10), seven_day: { used_percentage: 10, resets_at: reset + 0.5 } } }), now);
    assert.deepEqual(fractional.observations.map(entry => entry.window), ['five_hour']);
    const early = claudeRoutingEvidence(claudeReading({
      rateLimits: { ...claudeLimits(10, 10), five_hour: { used_percentage: 10, resets_at: 1 } } }), now);
    assert.deepEqual(early.observations.map(entry => entry.window), ['seven_day']);
  });

  test('spend data and extra fields never reach the output', () => {
    const evidence = claudeRoutingEvidence(claudeReading({
      account: 'someone@example.test', extra: 'leak-me', usageCreditsSpendable: false,
      rateLimits: { ...claudeLimits(10, 10), spend_limit: { used: 123.45, limit: 4242.5 },
        five_hour: { used_percentage: 10, resets_at: reset, secret: 'leak-me' } } }), now);
    const text = JSON.stringify(evidence);
    for (const word of ['leak-me', 'someone', 'spend', '123.45', '4242.5', 'usageCredits']) {
      assert.ok(!text.includes(word), word);
    }
    assert.deepEqual(Object.keys(evidence).sort(), ['costs', 'maxAgeMs', 'observations', 'pools']);
  });

  test('invalid Claude input throws', () => {
    const bad = [{ version: 2 }, { version: undefined }, { subscription: 'a b' }, { subscription: '' },
      { subscription: 5 }, { source: 'estimate' }, { source: undefined }, { observedAt: now + 1 },
      { observedAt: -1 }, { observedAt: 1.5 }, { observedAt: '1' }, { observedAt: undefined }];
    for (const fields of bad) {
      assert.throws(() => claudeRoutingEvidence(claudeReading(fields), now),
        /^Error: Invalid Claude capacity evidence\.$/, JSON.stringify(fields));
    }
    assert.throws(() => claudeRoutingEvidence(undefined, now), /Invalid Claude capacity evidence/);
    assert.doesNotThrow(() => claudeRoutingEvidence(claudeReading({ observedAt: now }), now));
  });

  const agId = 'antigravity:demo:pro';
  const agReading = (fields = {}) => ({
    version: 1, account: 'demo', observedAt: now - 1000,
    groups: {
      pro: { five_hour: { remainingPercent: 80, resetsAt: reset }, weekly: { remainingPercent: 55, resetsAt: reset + 7200 } },
      flash: { five_hour: { remainingPercent: 20, resetsAt: reset }, weekly: { remainingPercent: 10, resetsAt: reset + 7200 } },
    },
    ...fields,
  });
  const agEvidence = (fields: Record<string, unknown> = {}) => antigravityRoutingEvidence(agReading(fields), now);

  test('Antigravity groups become pools and user observations', () => {
    const evidence = agEvidence();
    assert.deepEqual(evidence.pools, [
      { id: agId, name: 'Antigravity · pro', subscription: 'Antigravity', windows: ['five_hour', 'weekly'] },
      { id: 'antigravity:demo:flash', name: 'Antigravity · flash', subscription: 'Antigravity',
        windows: ['five_hour', 'weekly'] },
    ]);
    assert.equal(evidence.maxAgeMs, hour);
    assert.equal(evidence.observations.length, 4);
    assert.deepEqual(evidence.observations[0], { poolId: agId, window: 'five_hour', source: 'user',
      observedAt: now - 1000, resetAt: reset * 1000, remaining: 80, unit: '%' });
    assert.ok(evidence.observations.every(entry => entry.source === 'user'));
    assert.equal(poolStatus(evidence, agId), 'available');
  });

  test('a weekly-only group has one window and non-token groups are ignored', () => {
    const evidence = agEvidence({ groups: { pro: { weekly: { remainingPercent: 5, resetsAt: reset } },
      'bad group': { weekly: { remainingPercent: 5, resetsAt: reset } }, odd: 'text' } });
    assert.deepEqual(evidence.pools.map(pool => [pool.id, pool.windows]), [[agId, ['weekly']]]);
    assert.deepEqual(evidence.observations.map(entry => entry.window), ['weekly']);
  });

  test('overage evidence decides the Antigravity cost', () => {
    assert.deepEqual(agEvidence({ creditOveragesOff: true }).cost, { kind: 'included' });
    for (const value of [false, undefined, 'yes', 1, null]) {
      assert.equal(agEvidence({ creditOveragesOff: value }).cost, null, String(value));
    }
  });

  test('stale reports and invalid windows are unknown', () => {
    const stale = agEvidence({ observedAt: now - hour - 1 });
    assert.equal(poolStatus(stale, agId), 'unknown');
    const bad = agEvidence({ groups: { pro: { five_hour: { remainingPercent: 101, resetsAt: reset },
      weekly: { remainingPercent: 'x', resetsAt: reset } } } });
    assert.deepEqual(bad.observations, []);
    assert.equal(poolStatus(bad, agId), 'unknown');
  });

  test('no groups gives empty pools and the overage cost', () => {
    const evidence = antigravityRoutingEvidence({ version: 1, account: 'demo', observedAt: now,
      creditOveragesOff: true }, now);
    assert.deepEqual(evidence, { pools: [], observations: [], maxAgeMs: hour, cost: { kind: 'included' } });
  });

  test('invalid Antigravity input throws', () => {
    for (const fields of [{ version: 2 }, { account: 'a b' }, { account: 3 }, { observedAt: now + 1 },
      { observedAt: -1 }, { observedAt: 1.5 }]) {
      assert.throws(() => antigravityRoutingEvidence(agReading(fields), now),
        /^Error: Invalid Antigravity capacity evidence\.$/, JSON.stringify(fields));
    }
  });

  test('allowanceCost matches the Codex rule', () => {
    const pool = { id: 'p', windows: ['a'] };
    const usable = (remaining: number) => [{ poolId: 'p', window: 'a', observedAt: now - 1, remaining }];
    const args = { pool, spendable: undefined, now, maxAgeMs: hour };
    assert.deepEqual(allowanceCost({ ...args, observations: usable(5) }), { kind: 'included' });
    assert.equal(allowanceCost({ ...args, observations: usable(0) }), null);
    assert.deepEqual(allowanceCost({ ...args, observations: usable(0), spendable: true }), { kind: 'metered', includedExhausted: true });
    assert.equal(allowanceCost({ ...args, observations: [] }), null);
    assert.equal(typeof codexRoutingEvidence, 'function');
  });

  const task = {
    authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
    requiredCapabilities: ['edit'], bounded: true,
  };

  function candidate(routeId: string, overrides: Partial<Candidate> = {}): Candidate {
    return {
      routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host',
      providerInstance: 'instance', subscriptionId: routeId, modelId: routeId,
      discovery: { listed: true, enabled: true, dispatchSupported: true },
      capabilities: { edit: true }, cost: { kind: 'included' },
      profile: { quality: 1, default: false }, poolIds: [routeId],
      estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: '%' }],
      ...overrides,
    };
  }

  interface RouteFixture {
    routeId: string; poolId: string; evidence: ReturnType<typeof claudeRoutingEvidence> | ReturnType<typeof antigravityRoutingEvidence>;
    cost: Candidate["cost"]; limits?: RouteLimits; only?: boolean;
  }

  function route(t: test.TestContext, { routeId, poolId, evidence, cost, limits, only = false }: RouteFixture) {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-provider-evidence-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const pool = present(evidence.pools.find(entry => entry.id === poolId));
    const mine = candidate(routeId, { cost, profile: { quality: 2, default: false }, poolIds: [poolId],
      estimates: pool.windows.map(window => ({ poolId, window, min: 1, max: 2, unit: '%' })) });
    const other = candidate('other');
    const otherBalance = { poolId: 'other', window: 'weekly', source: 'telemetry', remaining: 50,
      observedAt: now - 1000, resetAt: now + 5 * hour, unit: '%' };
    return selectAssignment({ task, learningHome, limits, candidates: only ? [mine] : [mine, other],
      capacity: { now, maxAgeMs: evidence.maxAgeMs, pools: [...evidence.pools, { id: 'other', windows: ['weekly'] }],
        observations: [...evidence.observations, otherBalance] } });
  }

  const alternative = (result: ReturnType<typeof selectAssignment>, routeId: string) => present(result.alternatives.find(entry => entry.routeId === routeId));
  const claudeRoute = (t: test.TestContext, fields: Record<string, unknown>, extra: Partial<RouteFixture> = {}) => {
    const evidence = claudeRoutingEvidence(claudeReading(fields), now);
    return route(t, { routeId: 'claude', poolId: claudeId, evidence, cost: evidence.costs[claudeId], ...extra });
  };

  test('selector reports a Claude capacity shortfall with the window reset', t => {
    const rateLimits = claudeLimits(40, 100);
    const result = claudeRoute(t, { rateLimits, usageCreditsSpendable: false });
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'other');
    const claude = alternative(result, 'claude');
    assert.equal(present(claude.decision).code, 'capacity-shortfall');
    const short = present(claude.demand).filter(entry => entry.fit === 'shortfall');
    assert.equal(short.length, 1);
    assert.equal(present(short[0]).window, 'seven_day');
    assert.equal(present(short[0]).resetAt, (reset + 7200) * 1000);
  });

  test('selector holds Claude credit spend for approval and holds unverified cost', t => {
    const rateLimits = claudeLimits(40, 100);
    const metered = claudeRoute(t, { rateLimits, usageCreditsSpendable: true });
    assert.equal(metered.routeId, 'other');
    assert.equal(present(alternative(metered, 'claude').decision).code, 'credits-need-approval');
    const unknown = claudeRoute(t, { rateLimits }, { only: true });
    assert.equal(unknown.status, 'held');
    assert.equal(unknown.decisive.code, 'cost-unverified');
    assert.equal(claudeRoute(t, { rateLimits: claudeLimits(40, 50) }).routeId, 'claude');
  });

  const agRoute = (t: test.TestContext, fields: Record<string, unknown>, extra: Partial<RouteFixture> = {}) => {
    const evidence = agEvidence(fields);
    return route(t, { routeId: 'antigravity', poolId: agId, evidence, cost: evidence.cost, ...extra });
  };

  test('selector assigns Antigravity with overages off and allowance', t => {
    assert.equal(agRoute(t, { creditOveragesOff: true }).routeId, 'antigravity');
  });

  test('selector reports an Antigravity shortfall and holds without overage evidence', t => {
    const groups = { pro: { five_hour: { remainingPercent: 80, resetsAt: reset },
      weekly: { remainingPercent: 0, resetsAt: reset + 7200 } } };
    const result = agRoute(t, { creditOveragesOff: true, groups });
    assert.equal(result.routeId, 'other');
    const short = alternative(result, 'antigravity');
    assert.equal(present(short.decision).code, 'capacity-shortfall');
    assert.equal(present(present(short.demand).find(entry => entry.fit === 'shortfall')).resetAt, (reset + 7200) * 1000);
    const held = agRoute(t, {}, { only: true });
    assert.equal(held.status, 'held');
    assert.equal(held.decisive.code, 'cost-unverified');
  });

  test('antigravityGroupFor maps Gemini and Claude/GPT model IDs to their quota groups', () => {
    assert.deepEqual(ANTIGRAVITY_GROUPS, ['gemini', 'claude_gpt']);
    assert.ok(Object.isFrozen(ANTIGRAVITY_GROUPS));
    for (const id of ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-neon-low', 'GEMINI-3.1-Pro', 'gemini']) {
      assert.equal(antigravityGroupFor(id), 'gemini', id);
    }
    for (const id of ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5[1m]',
      'gpt-6.2-sol', 'gpt-oss-120b', 'GPT-6.3-Astra', 'claude', 'gpt']) {
      assert.equal(antigravityGroupFor(id), 'claude_gpt', id);
    }
    for (const id of ['mystery-model', 'geminiish', 'claudeish', 'gptish', '', null, undefined, 5]) {
      assert.equal(antigravityGroupFor(id), null, String(id));
    }
  });

  test('Antigravity gemini and claude_gpt groups stay separate across pools and selection', t => {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-ag-groups-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const groups = {
      gemini: { five_hour: { remainingPercent: 80, resetsAt: reset },
        weekly: { remainingPercent: 60, resetsAt: reset + 7200 } },
      claude_gpt: { five_hour: { remainingPercent: 0, resetsAt: reset + 3600 },
        weekly: { remainingPercent: 25, resetsAt: reset + 7200 } },
    };
    const evidence = antigravityRoutingEvidence({
      version: 1, account: 'demo', observedAt: now - 1000, groups, creditOveragesOff: true,
    }, now);
    const geminiPool = 'antigravity:demo:gemini';
    const claudeGptPool = 'antigravity:demo:claude_gpt';
    assert.deepEqual(evidence.pools, [
      { id: geminiPool, name: 'Antigravity · gemini', subscription: 'Antigravity', windows: ['five_hour', 'weekly'] },
      { id: claudeGptPool, name: 'Antigravity · claude_gpt', subscription: 'Antigravity', windows: ['five_hour', 'weekly'] },
    ]);
    assert.equal(poolStatus(evidence, geminiPool), 'available');
    assert.equal(poolStatus(evidence, claudeGptPool), 'exhausted');

    const agCandidate = (routeId: string, modelId: string, poolIds: string[], quality: number) => candidate(routeId, {
      host: 'antigravity', harness: 'antigravity', modelId, cost: evidence.cost,
      profile: { quality, default: false }, poolIds,
      estimates: poolIds.flatMap(poolId => ['five_hour', 'weekly'].map(window => ({
        poolId, window, min: 1, max: 2, unit: '%',
      }))),
    });
    const geminiRoute = agCandidate('ag-gemini', 'gemini-4-hydrogen', [geminiPool], 1);
    const opusRoute = agCandidate('ag-opus', 'claude-opus-5-5', [claudeGptPool], 3);
    const gptRoute = agCandidate('ag-gpt', 'gpt-oss-120b', [claudeGptPool], 2);
    const selected = selectAssignment({
      task, learningHome, candidates: [opusRoute, gptRoute, geminiRoute],
      capacity: { now, maxAgeMs: evidence.maxAgeMs, pools: evidence.pools, observations: evidence.observations },
    });
    assert.equal(selected.status, 'assigned');
    assert.equal(selected.routeId, 'ag-gemini');
    const opusAlt = alternative(selected, 'ag-opus');
    assert.equal(present(opusAlt.decision).code, 'capacity-shortfall');
    assert.equal(present(present(opusAlt.demand).find(entry => entry.fit === 'shortfall')).resetAt, (reset + 3600) * 1000);
    assert.equal(present(alternative(selected, 'ag-gpt').decision).code, 'capacity-shortfall');
  });

  test('absent claude_gpt group leaves Antigravity Opus capacity unknown', t => {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-ag-absent-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const evidence = antigravityRoutingEvidence({
      version: 1, account: 'demo', observedAt: now - 1000, creditOveragesOff: true,
      groups: { gemini: { five_hour: { remainingPercent: 0, resetsAt: reset },
        weekly: { remainingPercent: 40, resetsAt: reset + 7200 } } },
    }, now);
    const geminiPool = `antigravity:demo:${String(antigravityGroupFor('gemini-4-hydrogen'))}`;
    const opusGroup = antigravityGroupFor('claude-opus-5-5');
    const opusPool = evidence.pools.find(pool => pool.id === `antigravity:demo:${String(opusGroup)}`);
    assert.equal(opusPool, undefined);
    assert.equal(poolStatus(evidence, `antigravity:demo:${String(opusGroup)}`), 'unknown');

    const geminiRoute = candidate('ag-gemini', {
      host: 'antigravity', harness: 'antigravity', modelId: 'gemini-4-hydrogen',
      cost: evidence.cost, poolIds: [geminiPool],
      estimates: [{ poolId: geminiPool, window: 'five_hour', min: 1, max: 2, unit: '%' }],
    });
    const opusRoute = candidate('ag-opus', {
      host: 'antigravity', harness: 'antigravity', modelId: 'claude-opus-5-5',
      cost: evidence.cost, poolIds: [], estimates: [],
    });
    const held = selectAssignment({
      task, learningHome, limits: { requireCapacity: true }, candidates: [geminiRoute, opusRoute],
      capacity: { now, maxAgeMs: evidence.maxAgeMs, pools: evidence.pools, observations: evidence.observations },
    });
    assert.equal(held.status, 'held');
    assert.equal(present(alternative(held, 'ag-gemini').decision).code, 'capacity-shortfall');
    assert.equal(present(alternative(held, 'ag-opus').decision).code, 'capacity-unverified');
    assert.equal(present(alternative(held, 'ag-opus').capacity).status, 'unknown');
    assert.deepEqual(antigravityQuestionGroups(held, [geminiRoute, opusRoute]), ['claude_gpt']);
  });

  test('antigravityQuestionGroups asks only for groups held on unverified capacity or cost', () => {
    const candidates = [
      { routeId: 'ag-gemini', host: 'antigravity', modelId: 'gemini-4-hydrogen' },
      { routeId: 'ag-neon', host: 'antigravity', modelId: 'gemini-4-neon' },
      { routeId: 'ag-opus', host: 'antigravity', modelId: 'claude-opus-5-5' },
      { routeId: 'ag-gpt', host: 'antigravity', modelId: 'gpt-oss-120b' },
      { routeId: 'native-opus', host: 'claude-code', modelId: 'claude-opus-5-5' },
    ];
    const held = (entries: [routeId: string, code: string][]) => ({
      status: 'held',
      alternatives: entries.map(([routeId, code]) => ({ routeId, decision: { code } })),
    });

    // Ordinary Gemini hold does not ask about Claude and GPT models when Opus is fallback-only or host-model-undocumented.
    assert.deepEqual(antigravityQuestionGroups(held([
      ['ag-gemini', 'capacity-unverified'],
      ['ag-opus', 'fallback-only'],
    ]), candidates), ['gemini']);
    assert.deepEqual(antigravityQuestionGroups(held([
      ['ag-gemini', 'cost-unverified'],
      ['ag-opus', 'host-model-undocumented'],
      ['ag-gpt', 'host-model-undocumented'],
    ]), candidates), ['gemini']);

    // Claude/GPT hold asks only for claude_gpt when Gemini is already exhausted.
    assert.deepEqual(antigravityQuestionGroups(held([
      ['ag-gemini', 'capacity-shortfall'],
      ['ag-opus', 'capacity-unverified'],
    ]), candidates), ['claude_gpt']);
    assert.deepEqual(antigravityQuestionGroups(held([
      ['ag-gemini', 'capacity-shortfall'],
      ['ag-gpt', 'cost-unverified'],
    ]), candidates), ['claude_gpt']);

    // Both groups held on unverified capacity or cost asks for both in canonical order, deduplicated.
    assert.deepEqual(antigravityQuestionGroups(held([
      ['ag-opus', 'cost-unverified'],
      ['ag-neon', 'capacity-unverified'],
      ['ag-gemini', 'cost-unverified'],
    ]), candidates), ['gemini', 'claude_gpt']);

    // Non-Antigravity holds, non-held selections, and other hold reasons do not ask.
    assert.deepEqual(antigravityQuestionGroups(held([
      ['ag-gemini', 'capacity-shortfall'],
      ['ag-opus', 'host-model-undocumented'],
      ['native-opus', 'cost-unverified'],
    ]), candidates), []);
    assert.deepEqual(antigravityQuestionGroups({
      status: 'assigned',
      alternatives: [{ routeId: 'ag-gemini', decision: { code: 'cost-unverified' } }],
    }, candidates), []);
    // Harness fallback when host is absent still distinguishes Antigravity from other hosts.
    assert.deepEqual(antigravityQuestionGroups(held([
      ['ag-only', 'cost-unverified'],
      ['codex-gpt', 'cost-unverified'],
    ]), [
      { routeId: 'ag-only', harness: 'antigravity', modelId: 'gemini-4-hydrogen' },
      { routeId: 'codex-gpt', harness: 'codex', modelId: 'gpt-6.2-sol' },
    ]), ['gemini']);
  });

  test('selector hold on unbounded Gemini asks only for gemini when Antigravity Opus is unprofiled', t => {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-ag-unprofiled-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const geminiRoute = candidate('ag-gemini', {
      host: 'antigravity', harness: 'antigravity', modelId: 'gemini-4-hydrogen',
      cost: null, profile: { quality: 2, default: true }, poolIds: [], estimates: [],
    });
    const opusRoute = candidate('ag-opus', {
      host: 'antigravity', harness: 'antigravity', modelId: 'claude-opus-5-5',
      cost: null, profile: undefined, poolIds: [], estimates: [],
    });
    const result = selectAssignment({
      task: { ...task, bounded: false }, learningHome, candidates: [geminiRoute, opusRoute],
      capacity: { now, maxAgeMs: hour, pools: [], observations: [] },
    });
    assert.equal(result.status, 'held');
    assert.equal(present(alternative(result, 'ag-gemini').decision).code, 'cost-unverified');
    assert.equal(present(alternative(result, 'ag-opus').decision).code, 'unprofiled-unbounded-work');
    assert.deepEqual(antigravityQuestionGroups(result, [geminiRoute, opusRoute]), ['gemini']);
  });
});

void describe("routing codex evidence", () => {
  const hour = 3_600_000;
  const now = Date.UTC(2026, 11, 15, 12);
  const reset = Math.floor(now / 1000) + 3600;
  const poolId = 'codex-chatgpt:demo:codex';
  const otherId = 'codex-chatgpt:demo:codex_other';

  const windows = (primary = 40, secondary = 70, extra = {}) => ({
    primary: { usedPercent: primary, windowDurationMins: 300, resetsAt: reset },
    secondary: { usedPercent: secondary, windowDurationMins: 10080, resetsAt: reset, ...extra },
  });
  const bucket = (limitId = 'codex', fields = {}) => ({ limitId, ...windows(), ...fields });
  const reading = (result: unknown, observedAt = now - 1000) =>
    ({ version: 1, subscription: 'demo', observedAt, result });
  const costOf = (result: unknown, id = poolId, observedAt?: number) =>
    codexRoutingEvidence(reading(result, observedAt), now).costs[id];

  test('remaining allowance in every window is included and reuses the capacity output', () => {
    const input = reading({ rateLimits: bucket('codex') });
    const evidence = codexRoutingEvidence(input, now);
    assert.deepEqual(evidence.costs[poolId], { kind: 'included' });
    const capacity = codexCapacity(input, now);
    assert.deepEqual(evidence.pools, capacity.pools);
    assert.deepEqual(evidence.observations, capacity.observations);
    assert.equal(evidence.maxAgeMs, capacity.maxAgeMs);
  });

  test('an exhausted window is metered only when credits are spendable', () => {
    const exhausted = (creditsSpendable: boolean) => ({
      rateLimits: { ...bucket('codex', { creditsSpendable }), ...windows(40, 100) } });
    assert.deepEqual(costOf(exhausted(true)), { kind: 'metered', includedExhausted: true });
    const evidence = codexRoutingEvidence(reading(exhausted(false)), now);
    assert.deepEqual(evidence.costs[poolId], { kind: 'included' });
    const spent = evidence.observations.find(entry => entry.remaining === 0);
    assert.equal(present(spent).resetAt, reset * 1000);
  });

  test('missing, stale or ambiguous evidence is unknown', () => {
    const exhausted = (fields: Record<string, unknown>) => ({ rateLimits: { ...bucket('codex', fields), ...windows(40, 100) } });
    assert.equal(costOf({}), null);
    assert.equal(costOf(exhausted({})), null);
    assert.equal(costOf(exhausted({ creditsSpendable: 'yes' })), null);
    assert.equal(costOf(exhausted({ creditsSpendable: null })), null);
    const readingWithoutPercent: Partial<ReturnType<typeof windows>['secondary']> = { ...windows().secondary };
    delete readingWithoutPercent.usedPercent;
    const partial = bucket('codex', { secondary: readingWithoutPercent });
    assert.equal(costOf({ rateLimits: partial }), null);
    assert.equal(costOf({ rateLimits: bucket('codex') }, poolId, now - hour - 1), null);
    const passed = { rateLimits: { ...bucket('codex', { creditsSpendable: true }), ...windows(40, 100),
      secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: Math.floor(now / 1000) - 60 } } };
    assert.equal(costOf(passed, poolId, now - hour / 2), null);
  });

  test('no balance or credit data reaches the output', () => {
    const credits = { hasCredits: true, unlimited: false, balance: '987.65' };
    const input = reading({ rateLimits: { ...bucket('codex', { credits, creditsSpendable: false }),
      ...windows(40, 100) } });
    const evidence = codexRoutingEvidence(input, now);
    assert.deepEqual(evidence.costs[poolId], { kind: 'included' });
    const text = JSON.stringify(evidence);
    for (const word of ['987.65', 'balance', 'hasCredits', 'credits', 'creditsSpendable']) {
      assert.ok(!text.includes(word), word);
    }
    const raw = reading({ rateLimits: { ...bucket('codex', { credits }), ...windows(40, 100) } });
    assert.equal(codexRoutingEvidence(raw, now).costs[poolId], null);
  });

  test('each bucket carries its own cost and the multi-bucket entry overrides the legacy one', () => {
    const result = {
      rateLimits: bucket('codex', { creditsSpendable: false, ...windows(40, 100) }),
      rateLimitsByLimitId: {
        codex: bucket('codex', { creditsSpendable: true }),
        codex_other: { ...bucket('codex_other', { creditsSpendable: true }), ...windows(40, 100) },
      },
    };
    const { costs } = codexRoutingEvidence(reading(result), now);
    assert.deepEqual(Object.keys(costs).sort(), [poolId, otherId]);
    assert.deepEqual(costs[poolId], { kind: 'included' });
    assert.deepEqual(costs[otherId], { kind: 'metered', includedExhausted: true });
    const legacy = { rateLimits: bucket('codex', { creditsSpendable: true }),
      rateLimitsByLimitId: { codex: { ...bucket('codex', { creditsSpendable: false }), ...windows(40, 100) } } };
    assert.deepEqual(costOf(legacy), { kind: 'included' });
  });

  const task = {
    authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
    requiredCapabilities: ['edit'], bounded: true,
  };

  function candidate(routeId: string, overrides: Partial<Candidate> = {}): Candidate {
    return {
      routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host',
      providerInstance: 'instance', subscriptionId: routeId, modelId: routeId,
      discovery: { listed: true, enabled: true, dispatchSupported: true },
      capabilities: { edit: true }, cost: { kind: 'included' },
      profile: { quality: 1, default: false }, poolIds: [routeId],
      estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: 'percent' }],
      ...overrides,
    };
  }

  function route(t: test.TestContext, result: unknown, onlyCodex = false) {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-codex-evidence-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const evidence = codexRoutingEvidence(reading(result), now);
    const codex = candidate('codex', {
      cost: evidence.costs[poolId], profile: { quality: 2, default: false }, poolIds: [poolId],
      estimates: present(evidence.pools[0]).windows.map(window =>
        ({ poolId, window, min: 1, max: 2, unit: '%' })),
    });
    const other = candidate('other');
    const otherBalance = { poolId: 'other', window: 'weekly', source: 'telemetry', remaining: 50,
      observedAt: now - 1000, resetAt: now + 5 * hour, unit: 'percent' };
    return selectAssignment({ task, learningHome, candidates: onlyCodex ? [codex] : [codex, other],
      capacity: { now, maxAgeMs: evidence.maxAgeMs, pools: [...evidence.pools, { id: 'other', windows: ['weekly'] }],
        observations: [...evidence.observations, otherBalance] } });
  }

  const alternative = (result: ReturnType<typeof selectAssignment>, routeId: string) => present(result.alternatives.find(entry => entry.routeId === routeId));
  const exhausted = (creditsSpendable: boolean) => ({
    rateLimits: { ...bucket('codex', { creditsSpendable }), ...windows(40, 100) } });

  test('selector holds exhausted-window credit spend for approval', t => {
    const result = route(t, exhausted(true));
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'other');
    assert.equal(present(alternative(result, 'codex').decision).code, 'credits-need-approval');
  });

  test('selector reports a capacity shortfall with the exhausted window reset time', t => {
    const secondaryReset = reset + 7200;
    const spent = { rateLimits: { ...bucket('codex', { creditsSpendable: false }), ...windows(40, 100),
      secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: secondaryReset } } };
    const result = route(t, spent);
    assert.equal(result.routeId, 'other');
    const codex = alternative(result, 'codex');
    assert.equal(present(codex.decision).code, 'capacity-shortfall');
    const short = present(codex.demand).filter(entry => entry.fit === 'shortfall');
    assert.equal(short.length, 1);
    assert.equal(present(short[0]).window, '10080 min');
    assert.equal(present(short[0]).available, 0);
    assert.equal(present(short[0]).resetAt, secondaryReset * 1000);
    const healthy = present(codex.demand).find(entry => entry.window === '300 min');
    assert.equal(present(healthy).fit, 'fits');
    assert.equal(present(healthy).resetAt, reset * 1000);
    const held = route(t, spent, true);
    assert.equal(held.status, 'held');
    assert.equal(held.decisive.code, 'capacity-shortfall');
  });

  test('selector assigns the included route when every window has allowance', t => {
    assert.equal(route(t, { rateLimits: bucket('codex') }).routeId, 'codex');
  });
});
