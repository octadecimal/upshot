import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir as tempDirectory } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { reconcileAssignment, routeAssignments } from '../tools/routing/assignments.mjs';
import { antigravityRoutingEvidence } from '../tools/routing/antigravity-evidence.mjs';
import { claudeRoutingEvidence } from '../tools/routing/claude-evidence.mjs';
import { codexRoutingEvidence } from '../tools/routing/codex-evidence.mjs';
import { loadRoutingPreferences } from '../tools/routing/preferences.mjs';
import { attachProfile } from '../tools/routing/profiles.mjs';
import { selectAssignment } from '../tools/routing/selector.mjs';

const now = Date.UTC(2026, 11, 17, 12);
const expiresAt = now + 3_600_000;
const reset = Math.floor(now / 1000) + 3600;
const task = { authorized: true, role: 'worker', taskClass: 'implementation',
  difficulty: 'routine', requiredCapabilities: ['edit'] };
const geminiId = 'gemini-4-hydrogen';

function route(routeId, host, harness, providerInstance, modelProvider, modelId, extra = {}) {
  return { routeId, host, harness, providerInstance, modelProvider, modelId,
    discovery: { listed: true, enabled: true, dispatchSupported: true },
    capabilities: { edit: true, continue: true }, ...extra };
}

function fixture(t) {
  const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-delegation-'));
  const home = mkdtempSync(join(tempDirectory(), 'upshot-delegation-home-'));
  t.after(() => { rmSync(learningHome, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true }); });
  const codex = codexRoutingEvidence({ version: 1, subscription: 'demo', observedAt: now - 1000,
    result: { rateLimits: { limitId: 'codex', creditsSpendable: true,
      primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: reset },
      secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: reset } } } }, now);
  const antigravity = antigravityRoutingEvidence({ version: 1, account: 'demo', observedAt: now - 1000,
    creditOveragesOff: true, groups: { gemini: { five_hour: { remainingPercent: 80, resetsAt: reset },
      weekly: { remainingPercent: 60, resetsAt: reset } } } }, now);
  const raw = [
    route('claude-native', 'claude-code', 'claude-code', 'claude', 'anthropic', 'claude-sonnet-5-5'),
    route('codex-t3', 'codex', 't3-codex', 'codex', 'openai', 'gpt-terra', { cost: codex.costs[codex.pools[0].id],
      poolIds: [codex.pools[0].id] }),
    route('gemini-t3', 'antigravity', 't3-antigravity', 'antigravity', 'google', geminiId, { cost: antigravity.cost,
      poolIds: [antigravity.pools[0].id] }),
  ];
  const candidates = raw.map(candidate => attachProfile(candidate, 'worker.routine'));
  const loaded = loadRoutingPreferences({ session: {}, now, home });
  return { raw, candidates, learningHome, preferences: loaded.preferences, limits: loaded.limits,
    capacity: { now, maxAgeMs: Math.max(codex.maxAgeMs, antigravity.maxAgeMs),
      pools: [...codex.pools, ...antigravity.pools],
      observations: [...codex.observations, ...antigravity.observations] } };
}

const codeOf = (alternatives, routeId) => alternatives.find(entry => entry.routeId === routeId).decision?.code;

function reserved(input) {
  const { preferences, limits, candidates, capacity, learningHome } = input;
  return routeAssignments({ requests: [{ id: 'tdd', attemptId: 'tdd-1', task, preferences, limits }],
    candidates, capacity, assignments: [], maxConcurrent: 1, expiresAt, mode: 'reserve', learningHome });
}

test('OD1: a routine unbounded task selects the included Gemini route', t => {
  const input = fixture(t);
  assert.ok(input.candidates.every(candidate => candidate.profile));
  const [decision] = reserved(input).decisions;
  assert.equal(decision.status, 'reserved');
  assert.equal(decision.routeId, 'gemini-t3');
  const { alternatives } = decision.decision;
  assert.equal(codeOf(alternatives, 'codex-t3'), 'credits-need-approval');
  assert.equal(codeOf(alternatives, 'claude-native'), 'cost-unverified');
  const bare = input.raw.map(candidate => ({ ...candidate }));
  const dropped = reserved({ ...input, candidates: bare }).decisions[0];
  assert.equal(dropped.routeId, null);
  assert.equal(codeOf(dropped.decision.alternatives, 'gemini-t3'), 'unprofiled-unbounded-work');
});

test('OD2: a follow-up continues on the same child or holds', t => {
  const input = fixture(t);
  const { assignments: [record] } = reserved(input);
  const started = reconcileAssignment(record, { attemptId: 'tdd-1', state: 'started',
    childHandle: 'child-1', actualModelId: geminiId, confirmed: true });
  assert.equal(started.state, 'started');
  const active = { routeId: 'gemini-t3', childHandle: 'child-1' };
  const followUp = { ...task, active };
  const { preferences, limits, learningHome } = input;
  const held = routeAssignments({ requests: [{ id: 'tdd', attemptId: 'tdd-2', task: followUp, preferences, limits }],
    candidates: input.candidates, capacity: input.capacity, assignments: [], maxConcurrent: 1,
    expiresAt, mode: 'reserve', learningHome });
  assert.equal(held.decisions[0].status, 'held');
  assert.equal(held.decisions[0].reason.code, 'cycle-owner-requires-continuation');
  assert.deepEqual(held.assignments, []);

  const favoured = input.candidates.map(candidate => candidate.routeId === 'claude-native'
    ? { ...candidate, cost: { kind: 'included' }, profile: { quality: 9, default: true } }
    : candidate.routeId === 'gemini-t3' ? { ...candidate, discovery: { ...candidate.discovery, attempt: 'started' } }
      : candidate);
  const select = (candidates, capacity = input.capacity) => selectAssignment({ task: followUp,
    candidates, capacity, preferences, limits, learningHome });
  const continued = select(favoured);
  assert.equal(continued.status, 'continued', JSON.stringify(continued.decisive));
  assert.equal(continued.routeId, 'gemini-t3');
  assert.equal(continued.childHandle, 'child-1');

  assert.ok(started.reservations.every(entry => entry.amount == null));
  assert.equal(select(favoured, { ...input.capacity, reservations: started.reservations }).status, 'continued');

  const sized = input.candidates.map(candidate => candidate.routeId !== 'gemini-t3' ? candidate
    : { ...candidate, estimates: candidate.poolIds.flatMap(poolId => ['five_hour', 'weekly'].map(window =>
      ({ poolId, window, min: 1, max: 2, unit: '%' }))) });
  const { assignments: [sizedRecord] } = routeAssignments({ requests: [{ id: 'tdd', attemptId: 'tdd-3', task,
    preferences, limits }], candidates: sized, capacity: input.capacity, assignments: [], maxConcurrent: 1,
    expiresAt, mode: 'reserve', learningHome });
  assert.equal(sizedRecord.routeId, 'gemini-t3');
  assert.ok(sizedRecord.reservations.length && sizedRecord.reservations.every(entry => entry.amount === 2));
  const own = select(favoured, { ...input.capacity, reservations: sizedRecord.reservations });
  assert.equal(own.status, 'held');
  assert.equal(own.decisive.code, 'capacity-unverified');

  const unconfirmed = select(favoured.map(candidate => candidate.routeId === 'gemini-t3'
    ? { ...candidate, capabilities: { edit: true } } : candidate));
  assert.equal(unconfirmed.status, 'held');
  assert.equal(unconfirmed.routeId, null);
  assert.equal(unconfirmed.childHandle, null);
  assert.equal(unconfirmed.decisive.code, 'capability-unverified');
  assert.deepEqual(unconfirmed.decisive.requirements, ['continue']);
  assert.deepEqual(unconfirmed.eligibleRouteIds, []);
  assert.equal(codeOf(unconfirmed.alternatives, 'claude-native'), 'cycle-owner');
  assert.equal(codeOf(unconfirmed.alternatives, 'codex-t3'), 'cycle-owner');
});

test("OD1: maxConcurrent is the run's slot budget, including active attempts", t => {
  const input = fixture(t);
  const { assignments: [record] } = reserved(input);
  const started = reconcileAssignment(record, { attemptId: 'tdd-1', state: 'started',
    childHandle: 'child-1', actualModelId: geminiId, confirmed: true });
  const { preferences, limits, learningHome, capacity } = input;
  const second = maxConcurrent => routeAssignments({ requests: [{ id: 'tdd-b', attemptId: 'tdd-b-1',
    task, preferences, limits }], candidates: input.candidates, capacity, assignments: [started],
    maxConcurrent, expiresAt, mode: 'reserve', learningHome });
  const open = second(2);
  assert.equal(open.decisions[0].status, 'reserved', JSON.stringify(open.decisions[0].reason));
  assert.equal(open.decisions[0].routeId, 'gemini-t3');
  assert.equal(open.concurrency, 2);
  const full = second(1);
  assert.equal(full.decisions[0].status, 'held');
  assert.equal(full.decisions[0].reason.code, 'concurrency-limit');
});

test('OD7: holds without an amount count only against the slot budget', t => {
  const input = fixture(t);
  const { preferences, limits, learningHome, candidates } = input;
  const requests = ['a', 'b'].map(id => ({ id, attemptId: `${id}-1`, task, preferences, limits }));
  const run = (maxConcurrent, capacity = input.capacity, assignments = [], list = requests) => routeAssignments({
    requests: list, candidates, capacity, assignments, maxConcurrent, expiresAt, mode: 'reserve', learningHome });
  const open = run(2);
  assert.deepEqual(open.decisions.map(entry => [entry.status, entry.routeId]),
    [['reserved', 'gemini-t3'], ['reserved', 'gemini-t3']]);
  assert.ok(open.assignments.every(record => record.reservations.length
    && record.reservations.every(entry => entry.amount === null)));
  assert.equal(open.concurrency, 2);
  const full = run(1);
  assert.equal(full.decisions[1].status, 'held');
  assert.equal(full.decisions[1].reason.code, 'concurrency-limit');

  const [first] = run(1, input.capacity, [], requests.slice(0, 1)).assignments;
  const [poolId] = candidates.find(entry => entry.routeId === 'gemini-t3').poolIds;
  const empty = { ...input.capacity, observations: [...input.capacity.observations,
    { poolId, window: 'weekly', source: 'user', observedAt: now - 500, resetAt: reset * 1000, remaining: 0, unit: '%' }] };
  const blocked = run(2, empty, [first], requests.slice(1));
  assert.equal(blocked.decisions[0].status, 'held');
  assert.equal(codeOf(blocked.decisions[0].decision.alternatives, 'gemini-t3'), 'capacity-shortfall');
});

test('host-aware profiles do not route an unbounded difficult task to Antigravity Opus on native Claude shortfall', t => {
  const input = fixture(t);
  const claude = claudeRoutingEvidence({
    version: 1,
    subscription: 'demo',
    source: 'telemetry',
    observedAt: now - 1000,
    usageCreditsSpendable: false,
    rateLimits: {
      five_hour: { used_percentage: 100, resets_at: reset },
      seven_day: { used_percentage: 40, resets_at: reset },
    },
  }, now);
  const antigravity = antigravityRoutingEvidence({
    version: 1,
    account: 'demo',
    observedAt: now - 1000,
    creditOveragesOff: true,
    groups: {
      claude: {
        five_hour: { remainingPercent: 80, resetsAt: reset },
        weekly: { remainingPercent: 70, resetsAt: reset },
      },
      gemini: {
        five_hour: { remainingPercent: 80, resetsAt: reset },
        weekly: { remainingPercent: 60, resetsAt: reset },
      },
    },
  }, now);
  const difficultTask = { ...task, difficulty: 'difficult' };
  const claudePoolId = claude.pools[0].id;
  const claudeAgPoolId = antigravity.pools.find(pool => pool.id.endsWith(':claude')).id;
  const geminiAgPoolId = antigravity.pools.find(pool => pool.id.endsWith(':gemini')).id;
  const capacity = {
    now,
    maxAgeMs: Math.max(claude.maxAgeMs, antigravity.maxAgeMs),
    pools: [...claude.pools, ...antigravity.pools],
    observations: [...claude.observations, ...antigravity.observations],
  };
  const claudeNative = route('claude-native', 'claude-code', 'claude-code', 'claude', 'anthropic', 'claude-opus-5-5', {
    cost: claude.costs[claudePoolId],
    poolIds: [claudePoolId],
  });
  const antigravityOpus = route('antigravity-opus', 'antigravity', 't3-antigravity', 'antigravity', 'anthropic', 'claude-opus-5-5', {
    cost: antigravity.cost,
    poolIds: [claudeAgPoolId],
  });
  const geminiNeon = route('gemini-neon', 'antigravity', 't3-antigravity', 'antigravity', 'google', 'gemini-4-neon', {
    cost: antigravity.cost,
    poolIds: [geminiAgPoolId],
  });

  const profiledOpusOnly = [claudeNative, antigravityOpus].map(entry => attachProfile(entry, 'worker.difficult'));
  assert.ok(profiledOpusOnly[0].profile);
  assert.equal(profiledOpusOnly[1].profile, undefined);

  const held = routeAssignments({
    requests: [{ id: 'difficult-held', attemptId: 'difficult-held-1', task: difficultTask,
      preferences: input.preferences, limits: input.limits }],
    candidates: profiledOpusOnly,
    capacity,
    assignments: [],
    maxConcurrent: 1,
    expiresAt,
    mode: 'reserve',
    learningHome: input.learningHome,
  }).decisions[0];
  assert.equal(held.status, 'held');
  assert.equal(held.routeId, null);
  assert.equal(codeOf(held.decision.alternatives, 'claude-native'), 'capacity-shortfall');
  assert.equal(codeOf(held.decision.alternatives, 'antigravity-opus'), 'unprofiled-unbounded-work');

  const withGemini = [claudeNative, antigravityOpus, geminiNeon].map(entry => attachProfile(entry, 'worker.difficult'));
  const routed = routeAssignments({
    requests: [{ id: 'difficult-gemini', attemptId: 'difficult-gemini-1', task: difficultTask,
      preferences: input.preferences, limits: input.limits }],
    candidates: withGemini,
    capacity,
    assignments: [],
    maxConcurrent: 1,
    expiresAt,
    mode: 'reserve',
    learningHome: input.learningHome,
  }).decisions[0];
  assert.equal(routed.status, 'reserved');
  assert.equal(routed.routeId, 'gemini-neon');
  assert.equal(codeOf(routed.decision.alternatives, 'claude-native'), 'capacity-shortfall');
  assert.equal(codeOf(routed.decision.alternatives, 'antigravity-opus'), 'unprofiled-unbounded-work');
});

test('Neon on Antigravity is admitted for unbounded planning and 3-way independent plan review, and outranks quality-1 Opus', t => {
  const input = fixture(t);
  const claude = claudeRoutingEvidence({
    version: 1,
    subscription: 'demo',
    source: 'telemetry',
    observedAt: now - 1000,
    usageCreditsSpendable: false,
    rateLimits: {
      five_hour: { used_percentage: 20, resets_at: reset },
      seven_day: { used_percentage: 30, resets_at: reset },
    },
  }, now);
  const antigravity = antigravityRoutingEvidence({
    version: 1,
    account: 'demo',
    observedAt: now - 1000,
    creditOveragesOff: true,
    groups: {
      gemini: {
        five_hour: { remainingPercent: 80, resetsAt: reset },
        weekly: { remainingPercent: 60, resetsAt: reset },
      },
    },
  }, now);
  const claudePoolId = claude.pools[0].id;
  const geminiAgPoolId = antigravity.pools[0].id;
  const capacity = {
    now,
    maxAgeMs: Math.max(claude.maxAgeMs, antigravity.maxAgeMs),
    pools: [...claude.pools, ...antigravity.pools],
    observations: [...claude.observations, ...antigravity.observations],
  };
  const plannerTask = {
    authorized: true, role: 'planner', taskClass: 'planning', requiredCapabilities: ['read-only'],
  };
  const claudeOpus = route('claude-opus', 'claude-code', 'claude-code', 'claude', 'anthropic', 'claude-opus-5-5', {
    cost: claude.costs[claudePoolId],
    poolIds: [claudePoolId],
    capabilities: { 'read-only': true, continue: true },
  });
  const codexAstra = route('codex-astra', 'codex', 't3-codex', 'codex', 'openai', 'gpt-6-astra', {
    cost: { kind: 'included' },
    capabilities: { 'read-only': true, continue: true },
  });
  const geminiNeon = route('gemini-neon', 'antigravity', 't3-antigravity', 'antigravity', 'google', 'gemini-4-neon', {
    cost: antigravity.cost,
    poolIds: [geminiAgPoolId],
    capabilities: { 'read-only': true, continue: true },
  });

  // Unprofiled Neon or Neon on another host is held for unbounded planner work.
  const heldBare = routeAssignments({
    requests: [{ id: 'plan-bare', attemptId: 'plan-bare-1', task: plannerTask,
      preferences: input.preferences, limits: input.limits }],
    candidates: [geminiNeon, attachProfile({ ...geminiNeon, routeId: 'codex-neon', host: 'codex' }, 'planner')],
    capacity,
    assignments: [],
    maxConcurrent: 1,
    expiresAt,
    mode: 'reserve',
    learningHome: input.learningHome,
  }).decisions[0];
  assert.equal(heldBare.status, 'held');
  assert.equal(codeOf(heldBare.decision.alternatives, 'gemini-neon'), 'unprofiled-unbounded-work');
  assert.equal(codeOf(heldBare.decision.alternatives, 'codex-neon'), 'unprofiled-unbounded-work');

  // Quality-2 Neon outranks quality-1 Opus for deep planning when Fable is unavailable.
  const ranked = routeAssignments({
    requests: [{ id: 'plan-rank', attemptId: 'plan-rank-1', task: plannerTask,
      preferences: input.preferences, limits: input.limits }],
    candidates: [claudeOpus, geminiNeon].map(entry => attachProfile(entry, 'planner.deep')),
    capacity,
    assignments: [],
    maxConcurrent: 1,
    expiresAt,
    mode: 'reserve',
    learningHome: input.learningHome,
  }).decisions[0];
  assert.equal(ranked.status, 'reserved');
  assert.equal(ranked.routeId, 'gemini-neon');
  assert.equal(ranked.decision.decisive.code, 'curated-profile');

  // Ordinary planning has equal quality-2 Opus and Neon, so the stable order applies.
  const ordinary = routeAssignments({
    requests: [{ id: 'plan-ordinary', attemptId: 'plan-ordinary-1', task: plannerTask,
      preferences: input.preferences, limits: input.limits }],
    candidates: [claudeOpus, geminiNeon].map(entry => attachProfile(entry, 'planner')),
    capacity,
    assignments: [],
    maxConcurrent: 1,
    expiresAt,
    mode: 'reserve',
    learningHome: input.learningHome,
  }).decisions[0];
  assert.equal(ordinary.status, 'reserved');
  assert.notEqual(ordinary.decision.decisive.code, 'curated-profile');

  // 3-way independent cross-provider plan review admits Neon on Antigravity.
  const review = routeAssignments({
    requests: [{
      id: 'plan-review',
      attemptId: 'plan-review-1',
      task: { ...plannerTask, taskClass: 'review' },
      review: { approved: true, independentOf: ['anthropic', 'openai'], scopeId: 'fixed-read-only-brief-and-head' },
      preferences: input.preferences,
      limits: input.limits,
    }],
    candidates: [claudeOpus, codexAstra, geminiNeon].map(entry => attachProfile(entry, 'planner')),
    capacity,
    assignments: [],
    maxConcurrent: 1,
    expiresAt,
    mode: 'reserve',
    learningHome: input.learningHome,
  }).decisions[0];
  assert.equal(review.status, 'reserved');
  assert.equal(review.routeId, 'gemini-neon');
  assert.equal(codeOf(review.decision.alternatives, 'claude-opus'), 'same-model-provider');
  assert.equal(codeOf(review.decision.alternatives, 'codex-astra'), 'same-model-provider');
});
