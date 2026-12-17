import { strict as assert } from 'node:assert';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir as tempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  PROFILE_KEYS, PROFILES, attachProfile, modelFamily, profileFor,
} from '../tools/routing/profiles.mjs';
import { selectAssignment } from '../tools/routing/selector.mjs';

const files = [
  ['anthropic', 'claude-code.md'], ['openai', 'codex.md'], ['google', 'antigravity.md'],
];

function roleMapping(name) {
  const text = readFileSync(new URL(`../references/providers/${name}`, import.meta.url), 'utf8');
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex(line => line.trim() === '## Role mapping');
  assert.ok(start >= 0, name);
  const entries = {};
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    const cells = line.split('|').map(cell => cell.trim());
    const key = /^`([^`]+)`$/.exec(cells[1] ?? '')?.[1];
    if (!key || key === 'Key') continue;
    entries[key] = [...(cells[2] ?? '').matchAll(/`([^`]+)`/g)].map(match => match[1].toLowerCase());
  }
  return entries;
}

test('profiles match every provider-file role entry and invent none', () => {
  for (const [modelProvider, name] of files) {
    const entries = roleMapping(name);
    assert.deepEqual(Object.keys(entries), [...PROFILE_KEYS], name);
    for (const key of PROFILE_KEYS) {
      for (const family of entries[key]) {
        assert.ok(PROFILES.some(row => row.modelProvider === modelProvider
          && row.family === family && row.key === key), `${name} ${key} ${family}`);
      }
    }
    for (const row of PROFILES.filter(entry => entry.modelProvider === modelProvider)) {
      assert.ok(entries[row.key].includes(row.family), `${name} invents ${row.key} ${row.family}`);
    }
  }
});

const row = (modelProvider, family, key) =>
  PROFILES.find(entry => entry.modelProvider === modelProvider && entry.family === family && entry.key === key);

test('order is preserved within a provider and equal across providers', () => {
  assert.ok(row('anthropic', 'fable', 'planner').quality > row('anthropic', 'opus', 'planner').quality);
  assert.equal(row('anthropic', 'fable', 'planner').default, true);
  for (const key of PROFILE_KEYS) {
    const qualities = new Set(PROFILES.filter(entry => entry.key === key && entry.default)
      .map(entry => entry.quality));
    assert.equal(qualities.size, 1, key);
  }
  assert.equal(row('openai', 'terra', 'worker.routine').quality, row('openai', 'sol', 'worker.routine').quality);
  assert.equal(row('openai', 'terra', 'worker.routine').default, true);
  assert.equal(row('openai', 'sol', 'worker.routine').default, false);
  assert.ok(Object.isFrozen(PROFILES) && Object.isFrozen(PROFILES[0]) && Object.isFrozen(PROFILE_KEYS));
});

test('modelFamily finds the family in live IDs and nothing else', () => {
  assert.deepEqual(modelFamily('claude-opus-5-5'), { modelProvider: 'anthropic', family: 'opus' });
  assert.deepEqual(modelFamily('opus'), { modelProvider: 'anthropic', family: 'opus' });
  assert.deepEqual(modelFamily('claude-3-5-sonnet-20241022'), { modelProvider: 'anthropic', family: 'sonnet' });
  assert.deepEqual(modelFamily('GPT-6-Terra'), { modelProvider: 'openai', family: 'terra' });
  assert.deepEqual(modelFamily('gpt-6.1-luna'), { modelProvider: 'openai', family: 'luna' });
  assert.deepEqual(modelFamily('gemini-4-hydrogen'), { modelProvider: 'google', family: 'hydrogen' });
  assert.deepEqual(modelFamily('gemini-4-neon'), { modelProvider: 'google', family: 'neon' });
  for (const id of ['gemini-4-neon-low', 'gemini-4-hydrogen-low', 'gpt-6-terra-mini', 'terra',
    'claude-opus-5-5[1m]', 'claude-opus-sonnet', 'mystery-model', '', null, 5]) {
    assert.equal(modelFamily(id), null, String(id));
  }
});

test('profileFor and attachProfile', () => {
  assert.deepEqual(profileFor('gpt-6-terra', 'worker.routine'), { quality: 2, default: true });
  assert.deepEqual(profileFor('gpt-6-sol', 'worker.routine'), { quality: 2, default: false });
  assert.deepEqual(profileFor('claude-opus-5', 'planner'), { quality: 1, default: false });
  assert.equal(profileFor('gpt-6-terra', 'worker.narrow'), null);
  assert.equal(profileFor('gemini-4-neon', 'worker.narrow'), null);
  assert.equal(profileFor('gemini-4-hydrogen', 'worker.difficult'), null);
  assert.deepEqual(profileFor('gemini-4-neon', 'worker.routine'), { quality: 2, default: false });
  assert.deepEqual(profileFor('gemini-4-neon', 'worker.difficult'), { quality: 2, default: true });
  assert.notEqual(profileFor('gpt-6-terra', 'worker.routine'), profileFor('gpt-6-terra', 'worker.routine'));
  assert.throws(() => profileFor('gpt-6-terra', 'worker'), TypeError);
  assert.throws(() => attachProfile({ modelId: 'x' }, 'nope'), TypeError);
  const input = Object.freeze({ modelId: 'mystery-model', profile: { quality: 9, default: true } });
  const dropped = attachProfile(input, 'worker.routine');
  assert.ok(!('profile' in dropped));
  assert.equal(input.profile.quality, 9);
  const given = { modelId: 'gpt-6-terra' };
  const attached = attachProfile(given, 'worker.routine');
  assert.deepEqual(attached.profile, { quality: 2, default: true });
  assert.ok(!('profile' in given));
  assert.ok(!('modelProvider' in attached));
});

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 15, 12);
const task = { authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
  requiredCapabilities: ['edit'] };

const base = (routeId, modelId, extra = {}) => ({
  routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host', providerInstance: routeId,
  subscriptionId: routeId, modelId, discovery: { listed: true, enabled: true, dispatchSupported: true },
  capabilities: { edit: true }, cost: { kind: 'included' }, ...extra,
});

function pick(t, profiled, withCapacity = false) {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-profiles-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  const codex = base('b-codex', 'gpt-6-terra', withCapacity ? {
    poolIds: ['pool'], estimates: [{ poolId: 'pool', window: 'weekly', min: 1, max: 2, unit: 'percent' }],
  } : {});
  const list = [base('a-antigravity', 'gemini-4-hydrogen'), codex]
    .map(entry => profiled ? attachProfile(entry, 'worker.routine') : entry);
  const input = { task, learningHome, candidates: list,
    capacity: { now, maxAgeMs: hour, pools: [], observations: [] } };
  if (withCapacity) {
    input.capacity = { now, maxAgeMs: hour, pools: [{ id: 'pool', windows: ['weekly'] }],
      observations: [{ poolId: 'pool', window: 'weekly', source: 'telemetry', remaining: 50,
        observedAt: now - 1000, resetAt: now + 5 * hour, unit: 'percent' }] };
  }
  return selectAssignment(input);
}

test('selector holds unprofiled unbounded work and ranks profiled routes', t => {
  const held = pick(t, false);
  assert.equal(held.status, 'held');
  assert.equal(held.decisive.code, 'unprofiled-unbounded-work');
  const assigned = pick(t, true);
  assert.equal(assigned.status, 'assigned');
  assert.equal(assigned.routeId, 'a-antigravity');
  assert.equal(assigned.decisive.code, 'stable-route-order');
  const pressured = pick(t, true, true);
  assert.equal(pressured.status, 'assigned');
  assert.equal(pressured.routeId, 'b-codex');
  assert.equal(pressured.decisive.code, 'capacity-pressure');
});

test('a difficult unbounded task goes to Neon, and is held without a profile', t => {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-neon-'));
  t.after(() => rmSync(learningHome, { recursive: true, force: true }));
  const difficult = { ...task, difficulty: 'difficult' };
  const capacity = { now, maxAgeMs: hour, pools: [], observations: [] };
  const neon = base('a-antigravity', 'gemini-4-neon');
  const held = selectAssignment({ task: difficult, learningHome, capacity, candidates: [neon] });
  assert.equal(held.status, 'held');
  assert.equal(held.decisive.code, 'unprofiled-unbounded-work');
  const assigned = selectAssignment({ task: difficult, learningHome, capacity,
    candidates: [attachProfile(neon, 'worker.difficult')] });
  assert.equal(assigned.status, 'assigned');
  assert.equal(assigned.routeId, 'a-antigravity');
});
