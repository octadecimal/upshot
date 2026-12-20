import { present } from "../present.ts";
import { describe, test } from "node:test";
import { selectAssignment, openLearningStore, PROFILE_KEYS, PROFILES, attachProfile, modelFamily, profileFor, codexRoutingEvidence, claudeRoutingEvidence, routeAssignments, type Candidate, type Task, type SelectorCapacity, type RouteLimits, type SelectorPreferences } from "../../../server/routing/index.ts";
import { join } from "node:path";
import { tmpdir as tempDirectory } from "node:os";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { strict as assert } from "node:assert";

type Selection = ReturnType<typeof selectAssignment>;
type SelectionInput = Parameters<typeof selectAssignment>[0];
type MutableCapacity = Omit<SelectorCapacity, "pools" | "observations"> & {
  pools: SelectorCapacity["pools"][number][];
  observations: NonNullable<SelectorCapacity["observations"]>[number][];
};
type SelectorFixture = SelectionInput & {
  task: Task; candidates: Candidate[]; learningHome: string; capacity: MutableCapacity;
};

void describe("routing selector", () => {
  const hour = 3_600_000;
  const now = Date.UTC(2026, 11, 15, 12);
  const task = {
    authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
    requiredCapabilities: ['edit', 'continue'], bounded: true,
  };
  const pick = (routeId: string) => ({ routeId });

  function candidate(routeId: string, overrides: Partial<Candidate> = {}): Candidate {
    return {
      routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host',
      providerInstance: 'instance', subscriptionId: routeId, modelId: routeId,
      discovery: { listed: true, enabled: true, dispatchSupported: true },
      capabilities: { edit: true, continue: true }, cost: { kind: 'included' },
      profile: { quality: 1, default: false }, poolIds: [routeId],
      estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: 'percent' }],
      ...overrides,
    };
  }

  function balance(poolId: string, remaining = 20, resetAt = now + 5 * hour) {
    return { poolId, window: 'weekly', source: 'telemetry', remaining,
      observedAt: now - 1000, resetAt, unit: 'percent' };
  }

  function fixture(t: test.TestContext): SelectorFixture {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-selector-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    return { task, candidates: [candidate('a'), candidate('b')], learningHome,
      capacity: { now, maxAgeMs: hour, pools: ['a', 'b'].map(id => ({ id, windows: ['weekly'] })),
        observations: [balance('a'), balance('b')] } };
  }

  function assessment(result: Selection, routeId: string) {
    return present(result.alternatives.find(route => route.routeId === routeId));
  }

  test('comparable history overrides a curated profile only while learning is enabled', t => {
    const input = fixture(t);
    present(present(input.candidates[0]).profile).quality = 2;
    let result = selectAssignment(input);
    assert.equal(result.routeId, 'a');
    assert.equal(present(result.history).reason, 'disabled');
    assert.equal(result.decisive.code, 'curated-profile');
    const store = openLearningStore(input.learningHome);
    store.setEnabled(true);
    for (const [routeId, outcome] of [['a', 'rejected'], ['b', 'accepted']]) {
      for (let index = 0; index < 10; index += 1) {
        store.record({ ...task, taskId: `${String(routeId)}-${String(index)}`, projectId: 'demo',
          modelRevision: `provider:${String(routeId)}@1`, result: outcome, attempts: 1, rework: 0 });
      }
    }
    result = selectAssignment(input);
    assert.equal(result.routeId, 'b');
    assert.equal(result.decisive.code, 'comparable-history');
    assert.deepEqual(present(result.history).candidates.map(entry => entry.samples), [10, 10]);
    assert.equal(present(assessment(result, 'a').decision).code, 'comparable-history');
    store.setEnabled(false);
    assert.equal(selectAssignment(input).routeId, 'a');
  });

  test('a missing history does not rank a candidate without a revision ahead of one with a revision', t => {
    const input = fixture(t);
    delete present(input.candidates[0]).modelRevision;
    const result = selectAssignment(input);
    assert.equal(result.history, null);
    assert.notEqual(result.decisive.code, 'comparable-history');
    assert.equal(result.routeId, 'a');
    input.candidates.reverse();
    assert.equal(selectAssignment(input).routeId, 'a');
  });

  test('task, project and personal preferences cascade but conflicting hard pins hold', t => {
    const input = fixture(t);
    input.preferences = { task: { prefer: [pick('b')] }, project: { prefer: [pick('a')] },
      personal: { prefer: [pick('b')] } };
    assert.equal(selectAssignment(input).decisive.code, 'task-preference');
    delete input.preferences.task;
    assert.equal(selectAssignment(input).decisive.code, 'project-preference');
    delete input.preferences.project;
    assert.equal(selectAssignment(input).decisive.code, 'personal-preference');
    input.preferences.task = { pin: { modelId: 'a' } };
    input.preferences.project = { pin: { modelId: 'b' } };
    const result = selectAssignment(input);
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'conflicting-pins');
    assert.equal(result.routeId, null);
  });

  test('a null override uses the saved routing preference', t => {
    const input = fixture(t);
    input.preferences = { task: { prefer: [pick('b')], override: null } };
    assert.equal(selectAssignment(input).routeId, 'b');
  });

  test('expired overrides restore the saved preferences and reserved capacity is released at expiry', t => {
    const input = fixture(t);
    input.preferences = { project: { prefer: [pick('a')],
      override: { expiresAt: now + 1000, prefer: [pick('b')] } } };
    input.capacity.reservations = [
      { id: 'later-work', poolId: 'b', window: 'weekly', amount: 20, unit: 'percent', expiresAt: now + 500 },
    ];
    const result = selectAssignment(input);
    assert.equal(result.routeId, 'a');
    assert.equal(present(assessment(result, 'b').decision).code, 'capacity-shortfall');
    input.capacity.now = now + 500;
    assert.equal(selectAssignment(input).routeId, 'b');
    input.capacity.now = now + 1000;
    assert.equal(selectAssignment(input).routeId, 'a');
  });

  test('reset timing changes measured capacity pressure but the default does not wait for a reset', t => {
    const input = fixture(t);
    input.capacity.usage = [{ poolId: 'a', window: 'weekly', unit: 'percent', amount: 2,
      startedAt: now - hour / 2, endedAt: now, source: 'telemetry' }];
    input.capacity.observations = [balance('a', 6, now + hour / 10), balance('b', 5)];
    assert.equal(selectAssignment(input).routeId, 'a');
    present(input.capacity.observations[0]).resetAt = now + 5 * hour;
    assert.equal(selectAssignment(input).routeId, 'b');
    present(input.capacity.observations[0]).remaining = 0;
    input.preferences = { task: { prefer: [pick('a')] } };
    const result = selectAssignment(input);
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'b');
    assert.equal(result.resume, null);
  });

  test('the red and green cycle stays with the active child or holds if continuation is unverified', t => {
    const input = fixture(t);
    input.task = { ...task, active: { routeId: 'a', childHandle: 'child-008' } };
    present(present(input.candidates[0]).discovery).attempt = 'started';
    input.preferences = { task: { prefer: [pick('b')], strategy: 'manual' } };
    let result = selectAssignment(input);
    assert.equal(result.status, 'continued');
    assert.equal(result.routeId, 'a');
    assert.equal(result.childHandle, 'child-008');
    assert.equal(present(assessment(result, 'b').decision).code, 'cycle-owner');
    const firstRoute = present(input.candidates[0]);
    firstRoute.capabilities = { ...firstRoute.capabilities, continue: undefined };
    result = selectAssignment(input);
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'capability-unverified');
  });

  test('all five strategies keep the same eligibility gates and make different tradeoffs', t => {
    const input = fixture(t);
    present(present(input.candidates[0]).profile).quality = 2;
    present(input.candidates[0]).cost = { kind: 'metered', upper: 2, currency: 'USD' };
    present(input.candidates[0]).handoffMs = 60_000;
    present(present(input.candidates[1]).profile).quality = 2;
    present(input.candidates[1]).handoffMs = 0;
    input.capacity.observations = [balance('a', 30, now + hour), balance('b', 10)];
    input.limits = { allowMetered: true, maxCost: { amount: 2, currency: 'USD' } };
    input.preferences = { personal: {} };
    const cases: [NonNullable<NonNullable<SelectorPreferences["task"]>["strategy"]>, string, string][] = [
      ['balanced', 'a', 'capacity-pressure'],
      ['quality', 'b', 'handoff-cost'],
      ['conserve', 'b', 'included-allowance'],
      ['utilize', 'a', 'earliest-verified-reset'],
    ];
    for (const [strategy, routeId, code] of cases) {
      present(input.preferences.personal).strategy = strategy;
      const result = selectAssignment(input);
      assert.equal(result.routeId, routeId, strategy);
      assert.equal(result.decisive.code, code, strategy);
      assert.equal(present(assessment(result, routeId === 'a' ? 'b' : 'a').decision).code, code, strategy);
    }
    present(input.preferences.personal).strategy = 'manual';
    assert.equal(selectAssignment(input).decisive.code, 'manual-selection-required');
    input.preferences.task = { pin: pick('a') };
    assert.equal(selectAssignment(input).decisive.code, 'manual-pin');
    present(input.limits.maxCost).amount = 1;
    const held = selectAssignment(input);
    assert.equal(held.status, 'held');
    assert.equal(held.decisive.code, 'cost-limit-exceeded');
  });

  test('scheduling is an opt-in recheck of a higher-ranked route within the supplied scope', t => {
    const input = fixture(t);
    const at = now + hour;
    input.capacity.observations[0] = balance('a', 0, at);
    input.preferences = { task: { prefer: [pick('a')] } };
    input.optimization = { routeId: 'a', latestAt: now + 2 * hour };
    assert.equal(selectAssignment(input).routeId, 'b');
    input.optimization.enabled = true;
    let result = selectAssignment(input);
    assert.equal(result.status, 'deferred');
    assert.equal(result.routeId, null);
    assert.deepEqual(result.resume, { routeId: 'a', at, mode: 'live-session' });
    input.optimization.scheduler = { supported: true, authorized: true, through: now + hour };
    assert.equal(present(selectAssignment(input).resume).mode, 'scheduler');
    input.optimization.scheduler.through -= 1;
    assert.equal(present(selectAssignment(input).resume).mode, 'live-session');
    input.optimization.latestAt = at - 1;
    assert.equal(selectAssignment(input).routeId, 'b');

    input.capacity.now = at;
    input.capacity.maxAgeMs = 2 * hour;
    input.limits = { requireCapacity: true };
    result = selectAssignment(input);
    assert.equal(result.routeId, 'b');
    assert.equal(present(assessment(result, 'a').decision).code, 'capacity-unverified');
    assert.equal(present(present(assessment(result, 'a').capacity).limits[0]).available, null);
  });

  test('permissions, incomplete discovery and metering failures hold before ranking or reading history', t => {
    const input = fixture(t);
    input.learningHome = 'should-not-be-opened';
    input.task = { ...task, authorized: false };
    assert.equal(selectAssignment(input).decisive.code, 'assignment-not-authorized');
    input.task = { ...task, foreground: true };
    assert.equal(selectAssignment(input).decisive.code, 'foreground-model-unchanged');
    input.task = task;
    input.preferences = { task: { pin: { modelId: 'unresolved' } } };
    assert.equal(selectAssignment(input).decisive.code, 'pinned-route-unresolved');
    input.preferences = { project: { allow: [pick('a')] }, personal: { prefer: [pick('b')] } };
    const [a] = input.candidates;
    present(present(a).discovery).enabled = false;
    const result = selectAssignment(input);
    assert.equal(result.status, 'held');
    assert.equal(present(assessment(result, 'a').decision).code, 'provider-disabled');
    assert.equal(present(assessment(result, 'b').decision).code, 'route-outside-allowlist');
    present(present(a).discovery).enabled = true;
    present(present(a).discovery).attempt = 'pending';
    assert.equal(present(assessment(selectAssignment(input), 'a').decision).code, 'dispatch-pending');
    present(present(a).discovery).attempt = 'rejected';
    assert.equal(present(assessment(selectAssignment(input), 'a').decision).code, 'dispatch-rejected');
    delete present(present(a).discovery).attempt;
    present(a).cost = { kind: 'metered' };
    assert.equal(present(assessment(selectAssignment(input), 'a').decision).code, 'metered-cost-not-authorized');
    input.limits = { allowMetered: true, maxCost: { currency: 'USD', amount: 1 } };
    assert.equal(present(assessment(selectAssignment(input), 'a').decision).code, 'cost-unverified');
    present(a).cost = { kind: 'included' };
    present(a).profile = undefined;
    assert.equal(selectAssignment(input).routeId, 'a');
    input.task = { ...task, bounded: false };
    assert.equal(present(assessment(selectAssignment(input), 'a').decision).code, 'unprofiled-unbounded-work');
  });

  test('different harnesses for the same model keep independent permissions and quota evidence', t => {
    const input = fixture(t);
    const [a, b] = input.candidates;
    present(a).modelRevision = present(b).modelRevision;
    present(a).modelId = present(b).modelId;
    present(b).harness = 'other-host';
    present(present(a).discovery).attempt = 'rejected';
    input.preferences = { task: { pin: { modelId: present(present(a).modelId) } } };
    assert.equal(selectAssignment(input).routeId, 'b');
    present(input.preferences).project = { allow: [{ subscriptionId: 'a' }] };
    assert.equal(selectAssignment(input).status, 'held');
  });

  test('concurrent demand and reservations on shared pools protect hard limits', t => {
    const input = fixture(t);
    input.preferences = { task: { pin: pick('a') } };
    input.capacity.pools.push({ id: 'alias', sharedPoolId: 'a' });
    input.capacity.concurrentJobs = [{ poolIds: ['alias'],
      estimates: [{ poolId: 'alias', window: 'weekly', min: 19, max: 20, unit: 'percent' }] }];
    let result = selectAssignment(input);
    assert.equal(result.decisive.code, 'capacity-shortfall');
    assert.deepEqual(present(present(assessment(result, 'a').demand)[0]).demand, { min: 21, max: 23, unit: 'percent' });
    delete input.capacity.concurrentJobs;
    input.capacity.reservations = [
      { id: 'priority-work', poolId: 'alias', window: 'weekly', amount: 19, unit: 'percent', expiresAt: now + hour },
    ];
    present(input.candidates[0]).estimates = [];
    result = selectAssignment(input);
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'capacity-unverified');
    assert.equal(present(present(assessment(result, 'a').capacity).limits[0]).available, 1);
    assert.equal(present(present(assessment(result, 'a').demand)[0]).demand, null);
  });

  test('selectAssignment accepts host in pin, allow and prefer filters and rejects empty host', t => {
    const input = fixture(t);
    const [a, b] = input.candidates;
    present(a).host = 'claude-code';
    present(b).host = 'antigravity';
    present(a).harness = 'shared-harness';
    present(b).harness = 'shared-harness';
    present(a).providerInstance = 'shared-instance';
    present(b).providerInstance = 'shared-instance';

    input.preferences = { task: { pin: { host: 'antigravity' } } };
    let result = selectAssignment(input);
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'b');
    assert.equal(present(assessment(result, 'a').decision).code, 'pin-mismatch');

    input.preferences = { project: { allow: [{ host: 'antigravity' }] } };
    result = selectAssignment(input);
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'b');
    assert.equal(present(assessment(result, 'a').decision).code, 'route-outside-allowlist');

    input.preferences = { personal: { prefer: [{ host: 'antigravity' }] } };
    result = selectAssignment(input);
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'b');
    assert.equal(result.decisive.code, 'personal-preference');

    input.preferences = { task: { pin: { host: '' } } };
    assert.throws(() => selectAssignment(input), TypeError);
  });
});

void describe("routing profiles", () => {
  const files: [host: string, provider: string, file: string][] = [
    ['claude-code', 'anthropic', 'claude-code.md'],
    ['codex', 'openai', 'codex.md'],
    ['antigravity', 'google', 'antigravity.md'],
  ];

  function roleMapping(name: string) {
    const text = readFileSync(new URL(`../../../../references/providers/${name}`, import.meta.url), 'utf8');
    const lines = text.split(/\r?\n/);
    const start = lines.findIndex(line => line.trim() === '## Role mapping');
    assert.ok(start >= 0, name);
    const entries: Record<string, string[]> = {};
    for (const line of lines.slice(start + 1)) {
      if (line.startsWith('## ')) break;
      const cells = line.split('|').map(cell => cell.trim());
      const key = /^`([^`]+)`$/.exec(cells[1] ?? '')?.[1];
      if (!key || key === 'Key') continue;
      entries[key] = [...(cells[2] ?? '').matchAll(/`([^`]+)`/g)].map(match => present(match[1]).toLowerCase());
    }
    return entries;
  }

  test('profiles match every provider-file role entry and invent none', () => {
    const knownHosts = new Set(files.map(([host]) => host));
    for (const entry of PROFILES) {
      assert.ok(knownHosts.has(entry.host), `unknown host ${entry.host}`);
    }
    for (const [host, modelProvider, name] of files) {
      const entries = roleMapping(name);
      assert.deepEqual(Object.keys(entries), [...PROFILE_KEYS], name);
      for (const key of PROFILE_KEYS) {
        for (const family of present(entries[key])) {
          assert.ok(PROFILES.some(row => row.host === host && row.modelProvider === modelProvider
            && row.family === family && row.key === key), `${name} ${key} ${family}`);
        }
      }
      for (const row of PROFILES.filter(entry => entry.host === host)) {
        assert.equal(row.modelProvider, modelProvider, `${name} wrong provider ${row.modelProvider}`);
        assert.ok(present(entries[row.key]).includes(row.family), `${name} invents ${row.key} ${row.family}`);
      }
    }
  });

  const row = (modelProvider: string, family: string, key: string) =>
    PROFILES.find(entry => entry.modelProvider === modelProvider && entry.family === family && entry.key === key);

  test('order is preserved within a provider and equal across providers', () => {
    assert.equal(row('anthropic', 'fable', 'planner'), undefined);
    assert.equal(present(row('anthropic', 'opus', 'planner')).quality, 2);
    assert.equal(present(row('anthropic', 'opus', 'planner')).default, true);
    assert.ok(present(row('anthropic', 'fable', 'planner.deep')).quality > present(row('anthropic', 'opus', 'planner.deep')).quality);
    assert.equal(present(row('anthropic', 'fable', 'planner.deep')).default, true);
    assert.equal(present(row('anthropic', 'opus', 'planner.deep')).default, false);
    assert.equal(PROFILES.filter(entry => entry.family === 'fable').every(entry => entry.key === 'planner.deep'), true);
    for (const key of PROFILE_KEYS) {
      const qualities = new Set(PROFILES.filter(entry => entry.key === key && entry.default)
        .map(entry => entry.quality));
      assert.equal(qualities.size, 1, key);
    }
    assert.equal(present(row('openai', 'terra', 'worker.routine')).quality, present(row('openai', 'sol', 'worker.routine')).quality);
    assert.equal(present(row('openai', 'terra', 'worker.routine')).default, true);
    assert.equal(present(row('openai', 'sol', 'worker.routine')).default, false);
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

  test('profile attachment retains the original diagnostic for a missing candidate', () => {
    for (const candidate of [null, undefined]) {
      assert.throws(() => attachProfile(candidate, 'worker.routine'), {
        name: 'TypeError',
        message: `Cannot destructure property 'profile' of 'candidate' as it is ${String(candidate)}.`,
      });
    }
  });

  test('profileFor and attachProfile', () => {
    assert.deepEqual(profileFor('gpt-6-terra', 'worker.routine', 'codex'), { quality: 2, default: true });
    assert.deepEqual(profileFor('gpt-6-sol', 'worker.routine', 'codex'), { quality: 2, default: false });
    assert.deepEqual(profileFor('claude-opus-5-5', 'worker.difficult', 'claude-code'), { quality: 2, default: true });
    assert.deepEqual(profileFor('claude-opus-5-5', 'planner', 'claude-code'), { quality: 2, default: true });
    assert.equal(profileFor('fable', 'planner', 'claude-code'), null);
    assert.deepEqual(profileFor('fable', 'planner.deep', 'claude-code'), { quality: 2, default: true });
    assert.deepEqual(profileFor('claude-opus-5-5', 'planner.deep', 'claude-code'), { quality: 1, default: false });
    assert.deepEqual(profileFor('gpt-6-astra', 'planner.deep', 'codex'), { quality: 2, default: true });
    assert.deepEqual(profileFor('gemini-4-neon', 'planner.deep', 'antigravity'), { quality: 2, default: true });
    assert.equal(profileFor('claude-opus-5-5', 'worker.difficult', 'antigravity'), null);
    assert.equal(profileFor('claude-opus-5-5', 'worker.difficult', 'unknown'), null);
    assert.equal(profileFor('claude-opus-5-5', 'worker.difficult'), null);
    assert.equal(profileFor('opus', 'worker.difficult', 'antigravity'), null);
    assert.equal(profileFor('gpt-6-terra', 'worker.routine', 'antigravity'), null);
    assert.equal(profileFor('gpt-6-terra', 'worker.narrow', 'codex'), null);
    assert.equal(profileFor('gemini-4-neon', 'worker.narrow', 'antigravity'), null);
    assert.equal(profileFor('gemini-4-hydrogen', 'worker.difficult', 'antigravity'), null);
    assert.deepEqual(profileFor('gemini-4-hydrogen', 'worker.routine', 'antigravity'), { quality: 2, default: true });
    assert.deepEqual(profileFor('gemini-4-neon', 'worker.routine', 'antigravity'), { quality: 2, default: false });
    assert.deepEqual(profileFor('gemini-4-neon', 'worker.difficult', 'antigravity'), { quality: 2, default: true });
    assert.deepEqual(profileFor('gemini-4-neon', 'planner', 'antigravity'), { quality: 2, default: true });
    assert.equal(present(profileFor('gemini-4-neon', 'planner', 'antigravity')).quality,
      present(profileFor('fable', 'planner.deep', 'claude-code')).quality);
    assert.equal(present(profileFor('gemini-4-neon', 'planner', 'antigravity')).quality,
      present(profileFor('gpt-6-astra', 'planner', 'codex')).quality);
    assert.equal(profileFor('gemini-4-hydrogen', 'planner', 'antigravity'), null);
    assert.equal(profileFor('claude-opus-5-5', 'planner', 'antigravity'), null);
    assert.equal(profileFor('gemini-4-neon', 'planner', 'codex'), null);
    assert.equal(profileFor('gemini-4-neon', 'planner'), null);
    assert.equal(profileFor('gemini-4-hydrogen', 'worker.routine', 'claude-code'), null);
    assert.equal(profileFor('gemini-4-neon', 'worker.difficult'), null);
    assert.notEqual(
      profileFor('gpt-6-terra', 'worker.routine', 'codex'),
      profileFor('gpt-6-terra', 'worker.routine', 'codex'),
    );
    assert.throws(() => profileFor('gpt-6-terra', 'worker'), TypeError);
    assert.throws(() => profileFor('gpt-6-terra', 'worker', 'unknown'), TypeError);
    assert.throws(() => attachProfile({ modelId: 'x' }, 'nope'), TypeError);
    const input = Object.freeze({ modelId: 'mystery-model', host: 'codex', profile: { quality: 9, default: true } });
    const dropped = attachProfile(input, 'worker.routine');
    assert.ok(!('profile' in dropped));
    assert.equal(input.profile.quality, 9);
    const antigravityOpus = Object.freeze({
      modelId: 'claude-opus-5-5', host: 'antigravity', profile: { quality: 2, default: true },
    });
    assert.ok(!('profile' in attachProfile(antigravityOpus, 'worker.difficult')));
    assert.ok(!('profile' in attachProfile({ modelId: 'claude-opus-5-5', profile: { quality: 2, default: true } }, 'worker.difficult')));
    const given = { modelId: 'gpt-6-terra', host: 'codex' };
    const attached = attachProfile(given, 'worker.routine');
    assert.deepEqual(attached.profile, { quality: 2, default: true });
    assert.ok(!('profile' in given));
    assert.ok(!('modelProvider' in attached));
  });

  const hour = 3_600_000;
  const now = Date.UTC(2026, 11, 15, 12);
  const task = { authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
    requiredCapabilities: ['edit'] };

  const base = (routeId: string, modelId: string, extra: Partial<Candidate> = {}): Candidate => ({
    routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host', providerInstance: routeId,
    subscriptionId: routeId, modelId, discovery: { listed: true, enabled: true, dispatchSupported: true },
    capabilities: { edit: true }, cost: { kind: 'included' }, ...extra,
  });

  function pick(t: test.TestContext, profiled: boolean, withCapacity = false) {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-profiles-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const codex = base('b-codex', 'gpt-6-terra', withCapacity ? {
      host: 'codex',
      poolIds: ['pool'], estimates: [{ poolId: 'pool', window: 'weekly', min: 1, max: 2, unit: 'percent' }],
    } : { host: 'codex' });
    const list = [base('a-antigravity', 'gemini-4-hydrogen', { host: 'antigravity' }), codex]
      .map(entry => profiled ? attachProfile(entry, 'worker.routine') : entry);
    const input: SelectorFixture = { task, learningHome, candidates: list,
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
    const neon = base('a-antigravity', 'gemini-4-neon', { host: 'antigravity' });
    const held = selectAssignment({ task: difficult, learningHome, capacity, candidates: [neon] });
    assert.equal(held.status, 'held');
    assert.equal(held.decisive.code, 'unprofiled-unbounded-work');
    const assigned = selectAssignment({ task: difficult, learningHome, capacity,
      candidates: [attachProfile(neon, 'worker.difficult')] });
    assert.equal(assigned.status, 'assigned');
    assert.equal(assigned.routeId, 'a-antigravity');
    const antigravityOpus = attachProfile(
      base('ag-opus', 'claude-opus-5-5', { host: 'antigravity' }),
      'worker.difficult',
    );
    assert.ok(!('profile' in antigravityOpus));
    const heldOpus = selectAssignment({ task: difficult, learningHome, capacity, candidates: [antigravityOpus] });
    assert.equal(heldOpus.status, 'held');
    assert.equal(heldOpus.decisive.code, 'unprofiled-unbounded-work');
  });

  test('an unbounded planner task goes to Neon on antigravity, and is held without a profile or on another host', t => {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-neon-planner-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const plannerTask = {
      authorized: true, role: 'planner', taskClass: 'planning', requiredCapabilities: ['readOnly'],
    };
    const capacity = { now, maxAgeMs: hour, pools: [], observations: [] };
    const neon = base('a-antigravity', 'gemini-4-neon', {
      host: 'antigravity', capabilities: { readOnly: true },
    });
    const heldUnprofiled = selectAssignment({
      task: plannerTask, learningHome, capacity, candidates: [neon],
    });
    assert.equal(heldUnprofiled.status, 'held');
    assert.equal(heldUnprofiled.decisive.code, 'unprofiled-unbounded-work');

    const wrongHost = attachProfile({ ...neon, routeId: 'codex-neon', host: 'codex' }, 'planner');
    assert.ok(!('profile' in wrongHost));
    const heldWrongHost = selectAssignment({
      task: plannerTask, learningHome, capacity, candidates: [wrongHost],
    });
    assert.equal(heldWrongHost.status, 'held');
    assert.equal(heldWrongHost.decisive.code, 'unprofiled-unbounded-work');

    const assigned = selectAssignment({
      task: plannerTask, learningHome, capacity, candidates: [attachProfile(neon, 'planner')],
    });
    assert.equal(assigned.status, 'assigned');
    assert.equal(assigned.routeId, 'a-antigravity');
  });

  test('PROFILE_KEYS lists planner.deep directly after planner', () => {
    assert.deepEqual([...PROFILE_KEYS],
      ['planner', 'planner.deep', 'worker.narrow', 'worker.routine', 'worker.difficult']);
  });

  test('fable is unreachable for planner but wins planner.deep over opus', t => {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-fable-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const plannerTask = {
      authorized: true, role: 'planner', taskClass: 'planning', requiredCapabilities: ['readOnly'],
    };
    const capacity = { now, maxAgeMs: hour, pools: [], observations: [] };
    const mk = (routeId: string, modelId: string) => base(routeId, modelId, {
      host: 'claude-code', capabilities: { readOnly: true },
    });
    const fable = mk('a-fable', 'fable');
    const opus = mk('b-opus', 'claude-opus-5-5');
    const run = (key: string, list: Candidate[], strategy?: NonNullable<SelectorPreferences["task"]>["strategy"]) => selectAssignment({
      task: plannerTask, learningHome, capacity,
      preferences: strategy ? { personal: { strategy } } : {},
      candidates: list.map(entry => attachProfile(entry, key)),
    });
    const strategies: (NonNullable<SelectorPreferences['task']>['strategy'])[] = [undefined, 'balanced', 'quality', 'conserve', 'utilize'];
    for (const strategy of strategies) {
      const planner = run('planner', [fable, opus], strategy);
      assert.equal(planner.status, 'assigned', String(strategy));
      assert.equal(planner.routeId, 'b-opus', String(strategy));
      const deep = run('planner.deep', [fable, opus], strategy);
      assert.equal(deep.status, 'assigned', String(strategy));
      assert.equal(deep.routeId, 'a-fable', String(strategy));
    }
    const heldFable = run('planner', [fable]);
    assert.equal(heldFable.status, 'held');
    assert.equal(heldFable.decisive.code, 'unprofiled-unbounded-work');
    const opusDeep = run('planner.deep', [opus]);
    assert.equal(opusDeep.status, 'assigned');
    assert.equal(opusDeep.routeId, 'b-opus');
  });
});

void describe("routing credits", () => {
  const hour = 3_600_000;
  const now = Date.UTC(2026, 11, 15, 12);
  const reset = Math.floor(now / 1000) + 3600;
  const weeklyReset = reset + 7200;
  const poolId = 'codex-chatgpt:demo:codex';
  const claudeId = 'claude-subscription:demo';
  const approval = { routeId: 'codex' };

  const exhausted = (creditsSpendable: boolean) => ({ rateLimits: { limitId: 'codex', creditsSpendable,
    primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: reset },
    secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: weeklyReset } } });
  const reading = (result: unknown) => ({ version: 1, subscription: 'demo', observedAt: now - 1000, result });
  const base = {
    authorized: true, role: 'worker', taskClass: 'implementation', difficulty: 'routine',
    requiredCapabilities: ['edit'], bounded: true,
  };

  function candidate(routeId: string, overrides: Partial<Candidate> = {}): Candidate {
    return {
      routeId, modelRevision: `provider:${routeId}@1`, harness: 'worker-host',
      providerInstance: 'instance', subscriptionId: routeId, modelId: routeId,
      discovery: { listed: true, enabled: true, dispatchSupported: true },
      capabilities: { edit: true, continue: true }, cost: { kind: 'included' },
      profile: { quality: 1, default: false }, poolIds: [routeId],
      estimates: [{ poolId: routeId, window: 'weekly', min: 2, max: 3, unit: '%' }],
      ...overrides,
    };
  }

  function fixture(t: test.TestContext, { result = exhausted(true), only = true, attempt }: { result?: unknown; only?: boolean; attempt?: string } = {}) {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-credits-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const evidence = codexRoutingEvidence(reading(result), now);
    const codex = candidate('codex', {
      cost: evidence.costs[poolId], profile: { quality: 2, default: false }, poolIds: [poolId],
      discovery: { listed: true, enabled: true, dispatchSupported: true, ...(attempt && { attempt }) },
      estimates: present(evidence.pools[0]).windows.map(window => ({ poolId, window, min: 1, max: 2, unit: '%' })),
    });
    const otherBalance = { poolId: 'other', window: 'weekly', source: 'telemetry', remaining: 50,
      observedAt: now - 1000, resetAt: now + 5 * hour, unit: '%' };
    const capacity: SelectorCapacity = { now, maxAgeMs: evidence.maxAgeMs,
      pools: [...evidence.pools, { id: 'other', windows: ['weekly'] }],
      observations: [...evidence.observations, otherBalance] };
    return { learningHome, capacity, candidates: only ? [codex] : [codex, candidate('other')] };
  }


  const select = (input: ReturnType<typeof fixture>, task: Task = base, limits?: RouteLimits) => selectAssignment({ ...input, task, limits });
  const alternative = (result: Selection, routeId: string) => present(result.alternatives.find(entry => entry.routeId === routeId));

  test('an exhausted window with spendable credits holds the route for approval', t => {
    const input = fixture(t);
    assert.deepEqual(present(input.candidates[0]).cost, { kind: 'metered', includedExhausted: true });
    for (const limits of [undefined, { allowMetered: true }]) {
      const result = select(input, base, limits);
      assert.equal(result.status, 'held');
      assert.equal(result.decisive.code, 'credits-need-approval');
      assert.equal(result.decisive.resetAt, weeklyReset * 1000);
      const codex = alternative(result, 'codex');
      assert.equal(present(codex.decision).code, 'credits-need-approval');
      assert.ok(codex.capacity);
      assert.ok(codex.demand);
    }
  });

  test('a task approval for the route makes it usable with or without allowMetered', t => {
    const input = fixture(t);
    const task = { ...base, creditApproval: approval };
    for (const limits of [undefined, { allowMetered: true }]) {
      const result = select(input, task, limits);
      assert.equal(result.status, 'assigned');
      assert.equal(result.routeId, 'codex');
    }
  });

  test('an approval for another route does not make the route usable', t => {
    const result = select(fixture(t), { ...base, creditApproval: { routeId: 'other' } });
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'credits-need-approval');
  });

  test('an exhausted window without spendable credits stays a capacity shortfall', t => {
    const result = select(fixture(t, { result: exhausted(false) }), { ...base, creditApproval: approval });
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'capacity-shortfall');
  });

  test('another included route is assigned and codex awaits approval', t => {
    const result = select(fixture(t, { only: false }));
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'other');
    assert.equal(present(alternative(result, 'codex').decision).code, 'credits-need-approval');
  });

  test('approval is per task', t => {
    const input = fixture(t);
    const requests = [
      { id: 'a', attemptId: 'a-1', task: { ...base, creditApproval: approval } },
      { id: 'b', attemptId: 'b-1', task: base },
    ];
    const result = routeAssignments({ ...input, requests, maxConcurrent: 2, expiresAt: now + 60_000,
      mode: 'reserve' });
    assert.equal(present(result.decisions[0]).status, 'reserved');
    assert.equal(present(result.decisions[0]).routeId, 'codex');
    assert.equal(present(result.decisions[1]).status, 'held');
    assert.equal(present(result.decisions[1]).reason.code, 'credits-need-approval');
  });

  test('a follow-up continues with the approval and holds without it', t => {
    const input = fixture(t, { attempt: 'started' });
    const active = { routeId: 'codex', childHandle: 'child-1' };
    const approved = select(input, { ...base, active, creditApproval: approval });
    assert.equal(approved.status, 'continued');
    assert.equal(approved.childHandle, 'child-1');
    const held = select(input, { ...base, active });
    assert.equal(held.status, 'held');
    assert.equal(held.decisive.code, 'credits-need-approval');
  });

  test('an approved route without an upper cost estimate fails a cost limit as unverified', t => {
    const limits = { allowMetered: true, maxCost: { amount: 5, currency: 'USD' } };
    const result = select(fixture(t), { ...base, creditApproval: approval }, limits);
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'cost-unverified');
  });

  test('a malformed approval is rejected', t => {
    const input = fixture(t);
    for (const creditApproval of [{}, { routeId: '' }, { routeId: 3 }, 'codex']) {
      assert.throws(() => select(input, { ...base, creditApproval }), TypeError);
    }
  });

  test('Claude exhausted seven-day window with spendable credits awaits approval', t => {
    const evidence = claudeRoutingEvidence({ version: 1, subscription: 'demo', source: 'telemetry',
      observedAt: now - 1000, usageCreditsSpendable: true,
      rateLimits: { five_hour: { used_percentage: 40, resets_at: reset },
        seven_day: { used_percentage: 100, resets_at: weeklyReset } } }, now);
    assert.deepEqual(evidence.costs[claudeId], { kind: 'metered', includedExhausted: true });
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-credits-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const claude = candidate('claude', { cost: evidence.costs[claudeId], poolIds: [claudeId],
      estimates: present(evidence.pools[0]).windows.map(window => ({ poolId: claudeId, window, min: 1, max: 2, unit: '%' })) });
    const result = selectAssignment({ task: base, learningHome, candidates: [claude],
      capacity: { now, maxAgeMs: evidence.maxAgeMs, pools: evidence.pools, observations: evidence.observations } });
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'credits-need-approval');
  });

  test('plain metered cost still needs allowMetered and no approval', t => {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-credits-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const input = { task: base, learningHome, candidates: [candidate('paid', { cost: { kind: 'metered' }, poolIds: [] })],
      capacity: { now, maxAgeMs: hour, pools: [], observations: [] } };
    assert.equal(selectAssignment(input).decisive.code, 'metered-cost-not-authorized');
    assert.equal(selectAssignment({ ...input, limits: { allowMetered: true } }).status, 'assigned');
  });

  const shortFive = (creditsSpendable: boolean) => ({ rateLimits: { limitId: 'codex', creditsSpendable,
    primary: { usedPercent: 99, windowDurationMins: 300, resetsAt: reset },
    secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: weeklyReset } } });

  function shortFixture(t: test.TestContext, creditsSpendable = true) {
    const input = fixture(t, { result: shortFive(creditsSpendable) });
    const [codex] = input.candidates;
    present(codex).estimates = present(present(codex).estimates).map(entry => ({ ...entry, min: 2, max: 3 }));
    return input;
  }
  const fiveHour = (result: Selection) => present(present(alternative(result, 'codex').demand).find(entry => entry.window === '300 min'));

  test('an approved credit route is not held for a window that is short but not at zero', t => {
    const input = shortFixture(t);
    const asked = select(input);
    assert.equal(asked.status, 'held');
    assert.equal(asked.decisive.code, 'credits-need-approval');
    assert.equal(fiveHour(asked).fit, 'shortfall');
    const approved = select(input, { ...base, creditApproval: approval });
    assert.equal(approved.status, 'assigned');
    assert.equal(approved.routeId, 'codex');
    assert.equal(fiveHour(approved).fit, 'shortfall');
  });

  test('without spendable credits a short window stays a capacity shortfall despite approval', t => {
    const result = select(shortFixture(t, false), { ...base, creditApproval: approval });
    assert.equal(result.status, 'held');
    assert.equal(result.decisive.code, 'capacity-shortfall');
  });

  test('an approved credit route ignores a window filled by a concurrent reservation', t => {
    const input = shortFixture(t);
    input.capacity.reservations = [{ id: 'busy', poolId, window: '300 min', amount: 1, unit: '%',
      expiresAt: now + 60_000 }];
    const result = select(input, { ...base, creditApproval: approval });
    assert.equal(result.status, 'assigned');
    assert.equal(result.routeId, 'codex');
  });
});
