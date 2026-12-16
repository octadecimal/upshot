import { strict as assert } from 'node:assert';
import test from 'node:test';
import * as capacity from '../tools/routing/capacity.mjs';

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 15, 12);
const pools = [
  { id: 'primary', windows: ['short', 'weekly'] },
  { id: 'secondary', windows: ['weekly'] },
  { id: 'model', parentPoolId: 'secondary', windows: ['model'] },
  { id: 'alias', sharedPoolId: 'primary' },
];

function sample(poolId, window, remaining, details = {}) {
  return { poolId, window, remaining, unit: 'percent', source: 'telemetry',
    observedAt: now - hour, resetAt: now + hour, ...details };
}

function assess(poolIds, observations, extra = {}) {
  return capacity.interpretCapacity({ now, maxAgeMs: 2 * hour, pools, poolIds, observations, ...extra });
}

function limit(result, poolId, window) {
  return result.limits.find(entry => entry.poolId === poolId && entry.window === window);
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
