import { strict as assert } from 'node:assert';
import test from 'node:test';

import { capacityReading, describeWork, timelineSpan } from '../assets/work-dashboard/work-model.js';
import { mountWorkView } from '../assets/work-dashboard/work-view.js';

test('exports the companion view without needing a DOM at module load', () => {
  assert.equal(typeof mountWorkView, 'function');
});

test('counts projects and active assignments independently and keeps shared pools unique', () => {
  const current = { id: 'shared', observedAt: '2026-12-15T10:00:00Z', remaining: 0 };
  const previous = { ...current, observedAt: '2026-12-14T10:00:00Z', remaining: 20 };
  const decision = { title: 'Check export' };
  const activeTask = { model: 'Example', poolId: 'shared' };
  const finishedTask = { model: 'Example', active: false };
  const unrelatedPool = { id: 'separate', name: 'Example' };
  const snapshot = {
    projects: [
      { id: 'a', tasks: [activeTask, finishedTask], decision },
      { id: 'b', tasks: [activeTask], poolIds: ['shared', 'unknown'] },
      { id: 'c', tasks: [] },
    ],
    pools: [current, previous, unrelatedPool],
  };
  const work = describeWork(snapshot);
  assert.deepEqual(work.active.map(project => project.id), ['a', 'b']);
  assert.deepEqual(work.waiting.map(project => project.id), ['a']);
  assert.deepEqual(work.byModel, [['Example', 2]]);
  assert.deepEqual(work.activeCount, { coverage: 'incomplete', verified: 2 });
  assert.deepEqual(work.pools.map(pool => pool.id), ['shared', 'separate', 'unknown']);
  assert.equal(work.pools[0].remaining, 0);
  assert.deepEqual(work.pools[0].projects.map(project => project.id), ['a', 'b']);
  assert.deepEqual(work.pools[2].projects.map(project => project.id), ['b']);
});

test('an older snapshot with unknown or stale activity opens All and yields no verified model counts', () => {
  const work = describeWork({ projects: [
    { id: 'missing', sources: { assignments: 'unavailable' } },
    { id: 'stale', sources: { assignments: 'stale' }, tasks: [{ model: 'Last seen' }] },
  ] });
  assert.deepEqual(work.active, []);
  assert.deepEqual(work.byModel, []);
  assert.equal(work.defaultFilter, 'projects');
  assert.deepEqual(work.activeCount, { coverage: 'incomplete', verified: 0 });
});

test('keeps a measured zero, an explicitly stale reading and a missing amount distinct', () => {
  assert.deepEqual(capacityReading({ remaining: 0, unit: '%' }), { label: '0%', percent: 0 });
  assert.deepEqual(capacityReading({ remaining: 20, unit: 'requests', stale: true }), { label: '20 requests', percent: null });
  assert.deepEqual(capacityReading({ remaining: null, unit: '%' }), { label: 'Unknown', percent: null });
});

test('clips task spans to the displayed period and omits unknown or invalid timing', () => {
  const observedAt = '2026-12-15T10:30:00Z';
  assert.deepEqual(timelineSpan({ startedAt: '2026-12-15T09:50:00Z', endedAt: '2026-12-15T10:15:00Z' }, observedAt), { left: 0, width: 50 });
  assert.deepEqual(timelineSpan({ startedAt: '2026-12-15T10:15:00Z' }, observedAt), { left: 50, width: 50 });
  assert.equal(timelineSpan({ startedAt: '2026-12-15T10:45:00Z' }, observedAt), null);
  assert.equal(timelineSpan({}, observedAt), null);
});

test('an unverified open task does not draw an ongoing timeline span', () => {
  assert.equal(timelineSpan({
    startedAt: '2026-12-15T10:15:00Z', activityEvidence: 'unverified',
  }, '2026-12-15T10:30:00Z'), null);
});
