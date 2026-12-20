import { present } from "../present.ts";
import { describe, test } from "node:test";
import { reconcileAssignment, routeAssignments, selectAssignment, attachProfile, loadRoutingPreferences, codexRoutingEvidence, claudeRoutingEvidence, antigravityRoutingEvidence, openOwnershipLedger, ownershipReleaseDigest, ownershipManifestSchema, ownershipRecordSchema, type Candidate, type SelectorCapacity } from "../../../server/routing/index.ts";
import { join } from "node:path";
import { tmpdir as tempDirectory, tmpdir as systemTemp } from "node:os";
import { mkdtempSync, rmSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";
import { default as assert } from "node:assert/strict";

type AssignmentRequest = Parameters<typeof routeAssignments>[0]["requests"][number];
type AssignmentRecord = ReturnType<typeof routeAssignments>["assignments"][number];
type SelectResult = ReturnType<typeof selectAssignment>;
type Ledger = ReturnType<typeof openOwnershipLedger>;
type LedgerCommand = Parameters<Ledger["change"]>[0];
type LedgerRecord = ReturnType<Ledger["change"]>;
type FixtureCommand = LedgerCommand & {
  live: NonNullable<LedgerCommand["live"]>;
  authority: NonNullable<LedgerCommand["authority"]> & { testedRevision?: string };
};

void describe("routing assignments", () => {
  const now = Date.UTC(2026, 11, 15, 12);
  const expiresAt = now + 60_000;
  const worker = { authorized: true, role: 'worker', taskClass: 'implementation',
    difficulty: 'routine', bounded: true, requiredCapabilities: ['edit'] };

  function route(routeId: string, modelProvider: string|null, poolId: string, quality: number, extra: Partial<Candidate> = {}): Candidate {
    return { routeId, modelProvider, harness: `host-${routeId}`, modelId: `${String(modelProvider)}-model`,
      providerInstance: `${String(modelProvider)}-instance`, modelRevision: `${String(modelProvider)}:model@1`,
      discovery: { listed: true, enabled: true, dispatchSupported: true },
      cost: { kind: 'included' }, profile: { quality },
      capabilities: { edit: true, 'read-only': true }, poolIds: [poolId],
      estimates: [{ poolId, window: 'weekly', min: 2, max: 3, unit: 'jobs' }], ...extra };
  }

  function fixture(t: test.TestContext) {
    const learningHome = mkdtempSync(join(tempDirectory(), 'upshot-assignments-'));
    t.after(() => rmSync(learningHome, { recursive: true, force: true }));
    const pools = ['shared', 'beta', 'gamma'].map(id => ({ id, windows: ['weekly'] }));
    const observations = pools.map(({ id: poolId }) => ({ poolId, window: 'weekly',
      source: 'telemetry', observedAt: now, remaining: 6, unit: 'jobs' }));
    return { learningHome, capacity: { now, maxAgeMs: 30_000, observations,
      pools: [...pools, { id: 'alias', sharedPoolId: 'shared' }] }, expiresAt,
      maxConcurrent: 6, candidates: [route('alpha-a', 'alpha', 'shared', 5),
        route('alpha-b', 'alpha', 'alias', 4), route('beta', 'beta', 'beta', 3),
        route('gamma', 'gamma', 'gamma', 2)] };
  }

  function request(id: string, extra: Partial<AssignmentRequest> = {}): AssignmentRequest {
    return { id, attemptId: `${id}-1`, task: worker, ...extra };
  }

  function review(id: string, extra: Partial<AssignmentRequest> = {}): AssignmentRequest {
    return request(id, { task: { ...worker, role: 'reviewer', taskClass: 'review', requiredCapabilities: [] },
      review: { approved: true, independentOf: ['alpha'], scopeId: 'fixed-read-only-brief-and-head' }, ...extra });
  }

  test('six independent assignments use canonical capacity across different harnesses', t => {
    const input = fixture(t);
    const requests = Array.from({ length: 6 }, (_, i) => request(`slice/${String(i + 1)}`));
    present(requests[1]).preferences = { task: { prefer: [{ routeId: 'alpha-b' }] } };
    const expected = ['alpha-a', 'alpha-b', 'beta', 'beta', 'gamma', 'gamma'];
    const preview = routeAssignments({ ...input, requests, mode: 'preview' });
    assert.deepEqual(preview.decisions.map(result => result.routeId), expected);
    assert.ok(preview.decisions.every(result => result.status === 'proposed'));
    assert.deepEqual(preview.assignments, []);
    assert.equal(preview.concurrency, 6);
    assert.deepEqual(preview.impact.limits.map(window => [window.poolId, present(window.demand).max]),
      [['shared', 6], ['beta', 6], ['gamma', 6]]);

    const result = routeAssignments({ ...input, requests, mode: 'reserve' });
    assert.deepEqual(result.assignments.map(record => record.routeId), expected);
    assert.ok(result.assignments.every(record => record.state === 'reserved' && !record.childHandle));
    assert.deepEqual(result.assignments.slice(0, 2).map(record => present(record.reservations[0]).poolId),
      ['shared', 'shared']);
    assert.deepEqual(present(present(result.decisions[2]).decision).eligibleRouteIds, ['beta', 'gamma']);
  });

  test('independent review requires consent, a distinct model provider and read-only capability', t => {
    const input = fixture(t);
    present(present(input.candidates[2]).discovery).enabled = false;
    present(input.candidates[3]).harness = present(present(input.candidates[0]).harness);
    input.candidates.push(route('unknown', null, 'beta', 10),
      route('write-only', 'delta', 'beta', 9, { capabilities: { edit: true } }));
    const selected = review('review');
    const refused = { ...selected, review: { ...present(selected.review), approved: false } };
    const preview = routeAssignments({ ...input, requests: [refused], mode: 'preview' });
    assert.equal(present(preview.decisions[0]).routeId, 'gamma');
    const result = routeAssignments({ ...input, requests: [selected] });
    const decision = present(result.decisions[0]).decision;
    assert.deepEqual(present(decision).eligibleRouteIds, ['gamma']);
    assert.deepEqual(present(decision).alternatives.map(route => route.decision?.code),
      ['same-model-provider', 'same-model-provider', 'provider-disabled', undefined,
        'model-provider-unverified', 'capability-unverified']);
    assert.equal(present(routeAssignments({ ...input, requests: [refused] }).decisions[0]).reason.code,
      'review-not-approved');
    const singleHost = { ...input, candidates: [present(input.candidates[0])] };
    assert.equal(routeAssignments({ ...singleHost, requests: [request('slice')] }).assignments.length, 1);
    assert.equal(routeAssignments({ ...singleHost, requests: [selected] }).assignments.length, 0);
    assert.equal(present(routeAssignments({ ...input, requests: [review('missing-source', {
      review: { ...present(selected.review), independentOf: [] },
    })] }).decisions[0]).reason.code, 'review-scope-unverified');
  });

  test('keep an active owner and release holds only after an observed terminal outcome', t => {
    const input = fixture(t);
    const first = request('slice/1', { preferences: { task: { pin: { routeId: 'alpha-a' } } } });
    const record = routeAssignments({ ...input, requests: [first] }).assignments[0];
    assert.throws(() => reconcileAssignment(present(record), { attemptId: 'stale', state: 'failed' }));
    const pending = reconcileAssignment(present(record), { attemptId: present(record).attemptId, state: 'pending', childHandle: 'job' });
    const competing = routeAssignments({ ...input, maxConcurrent: 1, assignments: [pending],
      requests: [first, request('slice/2')] });
    assert.deepEqual(competing.decisions.map(result => result.reason.code), ['assignment-exists', 'concurrency-limit']);
    assert.equal(present(competing.assignments[0]).childHandle, 'job');
    assert.throws(() => reconcileAssignment(pending, { attemptId: present(record).attemptId, state: 'failed' }));
    const started = reconcileAssignment(pending, { attemptId: present(record).attemptId, state: 'started', actualModelId: 'resolved' });
    assert.equal(started.actualModelId, 'resolved');
    const terminal: ('completed' | 'cancelled' | 'failed')[] = ['completed', 'cancelled', 'failed'];
    for (const state of terminal) {
      const settled = reconcileAssignment(started, { attemptId: present(record).attemptId, state, confirmed: true });
      assert.deepEqual(settled.reservations, []);
      assert.equal(routeAssignments({ ...input, maxConcurrent: 1, assignments: [settled],
        requests: [request('slice/2')] }).concurrency, 1);
    }
  });

  test('replacement is bounded to the approved scope, binding pin and one qualifying failure', t => {
    const input = fixture(t);
    const original = review('review');
    const previous = routeAssignments({ ...input, requests: [original] }).assignments[0];
    const rejected = reconcileAssignment(present(previous), { attemptId: present(previous).attemptId, state: 'failed',
      confirmed: true, failure: 'model-quota', substantiveOutput: false });
    const retry = { ...original, attemptId: 'review-2', replacement: { previous: rejected, allowedRouteIds: ['gamma'] } };
    function decision(request: AssignmentRequest) {
      return routeAssignments({ ...input, requests: [request], assignments: [rejected] }).decisions[0];
    }
    assert.equal(present(decision(retry)).routeId, 'gamma');
    assert.equal(present(decision({ ...retry, preferences: { task: { pin: { modelId: 'beta-model' } } } })).status, 'held');
    assert.equal(present(decision({ ...retry, replacement: { ...retry.replacement, allowedRouteIds: [] } })).reason.code,
      'review-replacement-not-authorized');
    for (const replacement of [
      { allowedRouteIds: ['gamma'] },
      { previous: rejected },
      { previous: null, allowedRouteIds: ['gamma'] },
      { previous: rejected, allowedRouteIds: null },
    ]) {
      assert.equal(present(decision({ ...retry, replacement })).reason.code, 'review-replacement-not-authorized');
    }
    assert.equal(present(decision({ ...retry, replacement: null })).reason.code, 'review-attempt-settled');
    assert.equal(present(decision({ ...retry, review: { ...present(retry.review), scopeId: 'changed-head' } })).status, 'held');
    assert.throws(() => decision({ ...retry, attemptId: rejected.attemptId }));
    const substantive = reconcileAssignment(present(previous), { attemptId: present(previous).attemptId, state: 'failed',
      confirmed: true, failure: 'model-quota', substantiveOutput: true });
    assert.equal(present(routeAssignments({ ...input, assignments: [substantive], requests: [retry] })
      .decisions[0]).reason.code, 'review-replacement-not-authorized');
    const second = routeAssignments({ ...input, requests: [retry], assignments: [rejected] }).assignments.at(-1);
    const failedAgain = reconcileAssignment(present(second), { attemptId: present(second).attemptId, state: 'failed',
      confirmed: true, failure: 'model-availability', substantiveOutput: false });
    assert.equal(present(routeAssignments({ ...input, assignments: [rejected, failedAgain], requests: [
      { ...retry, attemptId: 'review-3', replacement: { previous: failedAgain, allowedRouteIds: ['beta'] } },
    ] }).decisions[0]).status, 'held');
    const pinned = request('slice', { preferences: { task: { pin: { routeId: 'alpha-a' } } } });
    present(present(input.candidates[0]).discovery).attempt = 'rejected';
    assert.equal(present(routeAssignments({ ...input, requests: [pinned] }).decisions[0]).reason.code, 'dispatch-rejected');
  });

  test('unknown demand and unknown pools take slots; expired holds and missing authority cannot multiply launches', t => {
    const input = fixture(t);
    present(input.candidates[0]).estimates = [];
    const result = routeAssignments({ ...input, requests: [request('one'), request('two'),
      request('unapproved', { task: { ...worker, authorized: false } })] });
    assert.deepEqual(result.decisions.map(entry => entry.routeId), ['alpha-a', 'alpha-a', null]);
    assert.equal(present(present(result.assignments[0]).reservations[0]).amount, null);
    const expired = routeAssignments({ ...input, capacity: { ...input.capacity, now: expiresAt },
      expiresAt: expiresAt + 60_000, assignments: result.assignments, requests: [request('third')] });
    assert.equal(present(expired.decisions[0]).reason.code, 'reservation-needs-reconciliation');
    present(input.candidates[0]).poolIds = [];
    const unknownPools = routeAssignments({ ...input, requests: [request('one'), request('two')] });
    assert.deepEqual(unknownPools.decisions.map(entry => entry.routeId), ['alpha-a', 'alpha-a']);
    const single = routeAssignments({ ...input, maxConcurrent: 1, requests: [request('one'), request('two')] });
    assert.equal(present(single.decisions[1]).reason.code, 'concurrency-limit');
  });

  test('a sized request beside an amount-less hold is not a verified fit', t => {
    const input = fixture(t);
    input.candidates = [{ ...present(input.candidates[0]), estimates: [] }];
    present(input.capacity.observations[0]).remaining = 1;
    const { assignments } = routeAssignments({ ...input, requests: [request('one')] });
    assert.equal(present(present(assignments[0]).reservations[0]).amount, null);
    const next = (candidates: Candidate[], maxConcurrent: number) => routeAssignments({ ...input, candidates, assignments, maxConcurrent,
      requests: [request('two')] });
    const sized = next([{ ...present(input.candidates[0]), estimates: [{ poolId: 'shared', window: 'weekly',
      min: 1, max: 1, unit: 'jobs' }] }], 2);
    assert.equal(present(sized.decisions[0]).status, 'held');
    assert.equal(present(present(present(present(sized.decisions[0]).decision).alternatives[0]).decision).code, 'capacity-unverified');
    const unsized = next(input.candidates, 2);
    assert.equal(present(unsized.decisions[0]).status, 'reserved');
    assert.equal(unsized.concurrency, 2);
  });
});

void describe("routing delegation", () => {
  const now = Date.UTC(2026, 11, 17, 12);
  const expiresAt = now + 3_600_000;
  const reset = Math.floor(now / 1000) + 3600;
  const task = { authorized: true, role: 'worker', taskClass: 'implementation',
    difficulty: 'routine', requiredCapabilities: ['edit'] };
  const geminiId = 'gemini-4-hydrogen';

  function route(routeId: string, host: string, harness: string, providerInstance: string, modelProvider: string, modelId: string, extra: Partial<Candidate> = {}): Candidate {
    return { routeId, host, harness, providerInstance, modelProvider, modelId,
      discovery: { listed: true, enabled: true, dispatchSupported: true },
      capabilities: { edit: true, continue: true }, ...extra };
  }

  function fixture(t: test.TestContext): {
    raw: Candidate[]; candidates: Candidate[]; learningHome: string;
    capacity: SelectorCapacity & { observations: NonNullable<SelectorCapacity["observations"]> };
    preferences: ReturnType<typeof loadRoutingPreferences>["preferences"]; limits: ReturnType<typeof loadRoutingPreferences>["limits"];
  } {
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
      route('codex-t3', 'codex', 't3-codex', 'codex', 'openai', 'gpt-terra', { cost: codex.costs[present(codex.pools[0]).id],
        poolIds: [present(codex.pools[0]).id] }),
      route('gemini-t3', 'antigravity', 't3-antigravity', 'antigravity', 'google', geminiId, { cost: antigravity.cost,
        poolIds: [present(antigravity.pools[0]).id] }),
    ];
    const candidates = raw.map(candidate => attachProfile(candidate, 'worker.routine'));
    const loaded = loadRoutingPreferences({ session: {}, now, home });
    return { raw, candidates, learningHome, preferences: loaded.preferences, limits: loaded.limits,
      capacity: { now, maxAgeMs: Math.max(codex.maxAgeMs, antigravity.maxAgeMs),
        pools: [...codex.pools, ...antigravity.pools],
        observations: [...codex.observations, ...antigravity.observations] } };
  }

  const codeOf = (alternatives: SelectResult["alternatives"], routeId: string) => alternatives.find(entry => entry.routeId === routeId)?.decision?.code;

  function reserved(input: ReturnType<typeof fixture>) {
    const { preferences, limits, candidates, capacity, learningHome } = input;
    return routeAssignments({ requests: [{ id: 'tdd', attemptId: 'tdd-1', task, preferences, limits }],
      candidates, capacity, assignments: [], maxConcurrent: 1, expiresAt, mode: 'reserve', learningHome });
  }

  test('OD1: a routine unbounded task selects the included Gemini route', t => {
    const input = fixture(t);
    assert.ok(input.candidates.every(candidate => candidate.profile));
    const [decision] = reserved(input).decisions;
    assert.equal(present(decision).status, 'reserved');
    assert.equal(present(decision).routeId, 'gemini-t3');
    const { alternatives } = present(present(decision).decision);
    assert.equal(codeOf(alternatives, 'codex-t3'), 'credits-need-approval');
    assert.equal(codeOf(alternatives, 'claude-native'), 'cost-unverified');
    const bare = input.raw.map(candidate => ({ ...candidate }));
    const dropped = reserved({ ...input, candidates: bare }).decisions[0];
    assert.equal(present(dropped).routeId, null);
    assert.equal(codeOf(present(present(dropped).decision).alternatives, 'gemini-t3'), 'unprofiled-unbounded-work');
  });

  test('OD2: a follow-up continues on the same child or holds', t => {
    const input = fixture(t);
    const { assignments: [record] } = reserved(input);
    const started = reconcileAssignment(present(record), { attemptId: 'tdd-1', state: 'started',
      childHandle: 'child-1', actualModelId: geminiId, confirmed: true });
    assert.equal(started.state, 'started');
    const active = { routeId: 'gemini-t3', childHandle: 'child-1' };
    const followUp = { ...task, active };
    const { preferences, limits, learningHome } = input;
    const held = routeAssignments({ requests: [{ id: 'tdd', attemptId: 'tdd-2', task: followUp, preferences, limits }],
      candidates: input.candidates, capacity: input.capacity, assignments: [], maxConcurrent: 1,
      expiresAt, mode: 'reserve', learningHome });
    assert.equal(present(held.decisions[0]).status, 'held');
    assert.equal(present(held.decisions[0]).reason.code, 'cycle-owner-requires-continuation');
    assert.deepEqual(held.assignments, []);

    const favoured = input.candidates.map(candidate => candidate.routeId === 'claude-native'
      ? { ...candidate, cost: { kind: 'included' }, profile: { quality: 9, default: true } }
      : candidate.routeId === 'gemini-t3' ? { ...candidate, discovery: { ...candidate.discovery, attempt: 'started' } }
        : candidate);
    const select = (candidates: Candidate[], capacity: SelectorCapacity = input.capacity) => selectAssignment({ task: followUp,
      candidates, capacity, preferences, limits, learningHome });
    const continued = select(favoured);
    assert.equal(continued.status, 'continued', JSON.stringify(continued.decisive));
    assert.equal(continued.routeId, 'gemini-t3');
    assert.equal(continued.childHandle, 'child-1');

    assert.ok(started.reservations.every(entry => entry.amount == null));
    assert.equal(select(favoured, { ...input.capacity, reservations: started.reservations }).status, 'continued');

    const sized = input.candidates.map(candidate => candidate.routeId !== 'gemini-t3' ? candidate
      : { ...candidate, estimates: present(candidate.poolIds).flatMap(poolId => ['five_hour', 'weekly'].map(window =>
        ({ poolId, window, min: 1, max: 2, unit: '%' }))) });
    const { assignments: [sizedRecord] } = routeAssignments({ requests: [{ id: 'tdd', attemptId: 'tdd-3', task,
      preferences, limits }], candidates: sized, capacity: input.capacity, assignments: [], maxConcurrent: 1,
      expiresAt, mode: 'reserve', learningHome });
    assert.equal(present(sizedRecord).routeId, 'gemini-t3');
    assert.ok(present(sizedRecord).reservations.length && present(sizedRecord).reservations.every(entry => entry.amount === 2));
    const own = select(favoured, { ...input.capacity, reservations: present(sizedRecord).reservations });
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
    const started = reconcileAssignment(present(record), { attemptId: 'tdd-1', state: 'started',
      childHandle: 'child-1', actualModelId: geminiId, confirmed: true });
    const { preferences, limits, learningHome, capacity } = input;
    const second = (maxConcurrent: number) => routeAssignments({ requests: [{ id: 'tdd-b', attemptId: 'tdd-b-1',
      task, preferences, limits }], candidates: input.candidates, capacity, assignments: [started],
      maxConcurrent, expiresAt, mode: 'reserve', learningHome });
    const open = second(2);
    assert.equal(present(open.decisions[0]).status, 'reserved', JSON.stringify(present(open.decisions[0]).reason));
    assert.equal(present(open.decisions[0]).routeId, 'gemini-t3');
    assert.equal(open.concurrency, 2);
    const full = second(1);
    assert.equal(present(full.decisions[0]).status, 'held');
    assert.equal(present(full.decisions[0]).reason.code, 'concurrency-limit');
  });

  test('OD7: holds without an amount count only against the slot budget', t => {
    const input = fixture(t);
    const { preferences, limits, learningHome, candidates } = input;
    const requests = ['a', 'b'].map(id => ({ id, attemptId: `${id}-1`, task, preferences, limits }));
    const run = (maxConcurrent: number, capacity = input.capacity, assignments: AssignmentRecord[] = [], list = requests) => routeAssignments({
      requests: list, candidates, capacity, assignments, maxConcurrent, expiresAt, mode: 'reserve', learningHome });
    const open = run(2);
    assert.deepEqual(open.decisions.map(entry => [entry.status, entry.routeId]),
      [['reserved', 'gemini-t3'], ['reserved', 'gemini-t3']]);
    assert.ok(open.assignments.every(record => record.reservations.length
      && record.reservations.every(entry => entry.amount === null)));
    assert.equal(open.concurrency, 2);
    const full = run(1);
    assert.equal(present(full.decisions[1]).status, 'held');
    assert.equal(present(full.decisions[1]).reason.code, 'concurrency-limit');

    const [first] = run(1, input.capacity, [], requests.slice(0, 1)).assignments;
    const [poolId] = present(present(candidates.find(entry => entry.routeId === 'gemini-t3')).poolIds);
    const empty = { ...input.capacity, observations: [...input.capacity.observations,
      { poolId: present(poolId), window: 'weekly', source: 'user', observedAt: now - 500, resetAt: reset * 1000, remaining: 0, unit: '%' }] };
    const blocked = run(2, empty, [present(first)], requests.slice(1));
    assert.equal(present(blocked.decisions[0]).status, 'held');
    assert.equal(codeOf(present(present(blocked.decisions[0]).decision).alternatives, 'gemini-t3'), 'capacity-shortfall');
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
    const claudePoolId = present(claude.pools[0]).id;
    const claudeAgPoolId = present(antigravity.pools.find(pool => pool.id.endsWith(':claude'))).id;
    const geminiAgPoolId = present(antigravity.pools.find(pool => pool.id.endsWith(':gemini'))).id;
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
    assert.ok(present(profiledOpusOnly[0]).profile);
    assert.equal(present(profiledOpusOnly[1]).profile, undefined);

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
    assert.equal(present(held).status, 'held');
    assert.equal(present(held).routeId, null);
    assert.equal(codeOf(present(present(held).decision).alternatives, 'claude-native'), 'capacity-shortfall');
    assert.equal(codeOf(present(present(held).decision).alternatives, 'antigravity-opus'), 'unprofiled-unbounded-work');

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
    assert.equal(present(routed).status, 'reserved');
    assert.equal(present(routed).routeId, 'gemini-neon');
    assert.equal(codeOf(present(present(routed).decision).alternatives, 'claude-native'), 'capacity-shortfall');
    assert.equal(codeOf(present(present(routed).decision).alternatives, 'antigravity-opus'), 'unprofiled-unbounded-work');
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
    const claudePoolId = present(claude.pools[0]).id;
    const geminiAgPoolId = present(antigravity.pools[0]).id;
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
    assert.equal(present(heldBare).status, 'held');
    assert.equal(codeOf(present(present(heldBare).decision).alternatives, 'gemini-neon'), 'unprofiled-unbounded-work');
    assert.equal(codeOf(present(present(heldBare).decision).alternatives, 'codex-neon'), 'unprofiled-unbounded-work');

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
    assert.equal(present(ranked).status, 'reserved');
    assert.equal(present(ranked).routeId, 'gemini-neon');
    assert.equal(present(present(ranked).decision).decisive.code, 'curated-profile');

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
    assert.equal(present(ordinary).status, 'reserved');
    assert.notEqual(present(present(ordinary).decision).decisive.code, 'curated-profile');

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
    assert.equal(present(review).status, 'reserved');
    assert.equal(present(review).routeId, 'gemini-neon');
    assert.equal(codeOf(present(present(review).decision).alternatives, 'claude-opus'), 'same-model-provider');
    assert.equal(codeOf(present(present(review).decision).alternatives, 'codex-astra'), 'same-model-provider');
  });
});

void describe("routing recovery", () => {
  const sha = 'a'.repeat(40);
  const revision: LedgerRecord["revision"] = { commit: sha, branch: 'test-branch', dirty: 'b'.repeat(64), pr: { id: 'pr-1', head: sha },
    design: { id: 'navigation', revision: 3 } };
  const constraints = ['No publication', 'Included usage only'];
  const assignment: NonNullable<LedgerCommand["assignment"]> & Parameters<typeof reconcileAssignment>[0] = { id: 'task-1', attemptId: 'attempt-1', kind: 'work', state: 'started',
    childHandle: 'child-1', reservations: [] };
  const settled = <T extends Parameters<typeof reconcileAssignment>[0]>(task: T) => reconcileAssignment(task, { attemptId: task.attemptId,
    state: 'cancelled', confirmed: true });

  function fixture(t: test.TestContext) {
    const dir = mkdtempSync(join(systemTemp(), 'upshot-ownership-'));
    t.after(() => rmSync(dir, { force: true, recursive: true }));
    return { dir, ledger: openOwnershipLedger(dir) };
  }

  function command(
    operation: LedgerCommand["operation"], owner: string, expected: string | null = null,
    options: Partial<Omit<LedgerCommand, "live" | "authority">> & { task?: typeof assignment; snapshot?: LedgerRecord["revision"] } = {},
  ): FixtureCommand {
    const { task = assignment, snapshot = revision, ...fields } = options;
    const endsOwnership = ['resume', 'release', 'accept'].includes(operation);
    return {
      operation, expected, owner, assignment: endsOwnership && task.state === 'started' ? settled(task) : task,
      live: { revision: snapshot, processesReconciled: true,
        initialOwner: { owner, attempt: task.attemptId, source: 'original-dispatch' } },
      authority: { source: 'original-message', task: task.id, kind: task.kind,
        scope: task.scopeId ?? null, operation, owner, revision: snapshot, constraints },
      ...fields,
    };
  }

  function stopped(previous: LedgerRecord, state = 'stopped') {
    return { owner: previous.owner, attempt: previous.attempt, state, source: 'live-harness-status' };
  }

  test('recovers a failed-test checkpoint only after confirming the owner stopped', t => {
    const { dir, ledger } = fixture(t);
    const edit = join(dir, 'preserved.txt');
    writeFileSync(edit, 'uncommitted fix');
    const changed = ledger.change(command('begin', 'first'));
    const saved = ledger.change(command('checkpoint', 'first', changed.token));
    const ledgerDir = join(dir, 'upshot', 'ownership');
    const history = readdirSync(ledgerDir).find(name => name.length === 64);
    writeFileSync(join(ledgerDir, present(history), '000000000003.interrupted.tmp'), '{"partial":');
    const task = reconcileAssignment(assignment, { attemptId: assignment.attemptId,
      state: 'failed', confirmed: true, substantiveOutput: true });
    const request = command('resume', 'second', saved.token, { task });
    assert.throws(() => ledger.change(request), /outgoing owner/);
    request.live.outgoing = stopped(saved, 'running');
    assert.throws(() => ledger.change(request), /outgoing owner/);
    request.live.outgoing = stopped(saved);
    const authority = request.authority;
    const { authority: removed, ...withoutAuthority } = request;
    assert.equal(removed, authority);
    assert.throws(() => ledger.change(withoutAuthority), /original authority/);
    const independent = { ...assignment, id: 'other-task', attemptId: 'other-attempt' };
    assert.equal(ledger.change(command('begin', 'independent', null, { task: independent })).owner, 'independent');
    const resumed = ledger.change({ ...request, authority });
    assert.equal(resumed.owner, 'second');
    assert.deepEqual(resumed.revision, revision);
    assert.equal(readFileSync(edit, 'utf8'), 'uncommitted fix');
    assert.throws(() => ledger.change(command('checkpoint', 'first', saved.token)), /stale/);
  });

  test('racing harness processes cannot both resume a paused task', async t => {
    const { dir, ledger } = fixture(t);
    const active = ledger.change(command('begin', 'first'));
    const paused = ledger.change(command('pause', 'first', active.token));
    const module = new URL('../../../../tools/routing/recovery.mjs', import.meta.url).href;
    function resume(owner: string) {
      const request = command('resume', owner, paused.token);
      request.live.outgoing = stopped(paused);
      return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['--input-type=module', '-e', `
          import { openOwnershipLedger } from ${JSON.stringify(module)};
          try {
            openOwnershipLedger(process.argv[1]).change(JSON.parse(process.argv[2]));
          } catch (error) {
            if (!error.message.includes('stale')) throw error;
            process.exitCode = 3;
          }
        `, dir, JSON.stringify(request)], { stdio: 'inherit' });
        child.on('error', reject);
        child.on('exit', resolve);
      });
    }
    assert.deepEqual((await Promise.all([resume('second'), resume('third')])).sort(), [0, 3]);
    assert.match(present(ledger.read(assignment.id)).owner, /^(second|third)$/);
  });

  test('a changed work revision requires reconciliation and retains no old test approval', t => {
    const { ledger } = fixture(t);
    const first = ledger.change(command('begin', 'first'));
    const changed = { ...revision, pr: { ...present(revision.pr), head: 'c'.repeat(40) } };
    const request = command('resume', 'second', first.token, { snapshot: changed });
    request.live.outgoing = stopped(first);
    assert.throws(() => ledger.change(request), /revision changed/);
    request.live.reconciledFrom = first.token;
    request.authority.testedRevision = present(revision.pr).head;
    const recovered = ledger.change(request);
    assert.deepEqual(recovered.revision, changed);
    assert.equal(recovered.revision.pr.id, present(first.revision.pr).id);
    assert.ok(!JSON.stringify(recovered).includes('testedRevision'));
    const checkpoint = command('checkpoint', 'second', recovered.token, { snapshot: changed });
    checkpoint.authority.constraints = [];
    assert.throws(() => ledger.change(checkpoint), /authority changed/);
  });

  test('an interrupted review keeps its original scope and cannot adopt a changed revision', t => {
    const { ledger } = fixture(t);
    const task: typeof assignment = { ...assignment, kind: 'review', scopeId: 'review-scope' };
    const first = ledger.change(command('begin', 'reviewer', null, { task }));
    const request = command('resume', 'replacement', first.token, {
      task, snapshot: { ...revision, design: { id: 'navigation', revision: 4 } },
    });
    request.live.outgoing = stopped(first);
    request.live.reconciledFrom = first.token;
    assert.throws(() => ledger.change(request), /revision changed/);
    const correct = command('resume', 'replacement', first.token, { task });
    correct.live.outgoing = stopped(first);
    correct.authority.scope = 'other-review';
    assert.throws(() => ledger.change(correct), /original authority/);
    correct.authority.scope = present(task.scopeId);
    assert.equal(ledger.change(correct).scope, task.scopeId);
  });

  test('offline release needs explicit evidence and a recipient bound to a validated manifest', t => {
    const source = fixture(t).ledger;
    const destination = fixture(t).ledger;
    const first = source.change(command('begin', 'first'));
    const to = { store: destination.id, owner: 'second' };
    const release = command('release', 'first', first.token, { to });
    release.live.outgoing = stopped(first);
    assert.throws(() => source.change(release), /explicit release/);
    release.live.release = { source: 'original-release-message', token: first.token, to };
    const explicitRelease = { name: 'Error', message: 'Expected an explicit release to the new owner for this checkpoint' };
    assert.throws(() => source.change({ ...release, to: null }), explicitRelease);
    assert.throws(() => source.change({ ...release, live: { ...release.live, release: null } }), explicitRelease);
    const released = source.change(release);
    const manifest = { version: 1, taskOwnership: { task: assignment.id, owner: 'first' },
      sourceCommit: sha, constraints, assets: [releaseAsset(released)] };
    const accept = command('accept', 'second', null, { manifest, released });
    assert.throws(() => destination.change(accept), /verified release/);
    assert.throws(() => destination.change({ ...accept, live: { ...accept.live, release: null } }),
      { name: 'Error', message: 'Expected a verified release' });
    accept.live.release = { source: 'verified-outgoing-release', token: released.token,
      digest: ownershipReleaseDigest(released), to };
    assert.throws(() => destination.change({ ...accept, manifest: { ...manifest, sourceCommit: 'c'.repeat(40) } }),
      /manifest/);
    assert.throws(() => destination.change({ ...accept, manifest: { ...manifest, assets: [] } }), /manifest/);
    assert.throws(() => fixture(t).ledger.change(accept), /recipient/);
    const received = destination.change(accept);
    assert.equal(received.owner, 'second');
    assert.throws(() => destination.change(accept), /stale/);
    assert.throws(() => source.change(command('resume', 'third', released.token)), /released/);
  });

  function releaseAsset(record: unknown) {
    return { path: 'ownership.json', sha256: ownershipReleaseDigest(record),
      size: Buffer.byteLength(JSON.stringify(record)) };
  }

  test('cross-ledger release works through the portable export and import helper', t => {
    const sandbox = mkdtempSync(join(systemTemp(), 'upshot-transfer-'));
    t.after(() => rmSync(sandbox, { force: true, recursive: true }));
    const from = join(sandbox, 'from');
    const to = join(sandbox, 'to');
    const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
    git(sandbox, 'init', '--initial-branch=test-branch', from);
    git(from, '-c', 'user.name=Scenario', '-c', 'user.email=scenario@example.invalid',
      '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'fixture');
    git(sandbox, 'clone', '--quiet', '--no-hardlinks', from, to);
    const commit = git(from, 'rev-parse', 'HEAD');
    assert.equal(git(to, 'rev-parse', 'HEAD'), commit);
    const sourceGit = git(from, 'rev-parse', '--path-format=absolute', '--git-common-dir');
    const destGit = git(to, 'rev-parse', '--path-format=absolute', '--git-common-dir');
    const source = openOwnershipLedger(sourceGit);
    const dest = openOwnershipLedger(destGit);
    const snapshot = { ...revision, commit, dirty: null, pr: null };
    const active = source.change(command('begin', 'first', null, { snapshot }));
    const recipient = { store: dest.id, owner: 'second' };
    const release = command('release', 'first', active.token, { snapshot, to: recipient });
    release.live.outgoing = stopped(active);
    release.live.release = { source: 'release-decision', token: active.token, to: recipient };
    const released = source.change(release);
    const outgoing = join(sourceGit, 'upshot', 'handoffs', 'outgoing', 'fixture');
    mkdirSync(join(outgoing, 'assets'), { recursive: true });
    writeFileSync(join(outgoing, 'assets', 'ownership.json'), JSON.stringify(released));
    writeFileSync(join(outgoing, 'record.json'), JSON.stringify({
      version: 1, goals: ['Finish the agreed change'], constraints, rejectedAlternatives: [],
      approvedStudyRevisions: [{ study: 'navigation', revision: 3 }], sourceCommit: commit,
      taskOwnership: { task: assignment.id, owner: 'first' }, verificationEvidence: [],
      pendingQuestion: 'Should incomplete rows block export?', nextAllowedAction: 'Wait for the answer',
    }));
    const helper = fileURLToPath(new URL('../../../../scripts/portable_handoff.py', import.meta.url));
    const bundle = join(sandbox, 'fixture.json');
    execFileSync('python', [helper, 'export', 'fixture', bundle, '--asset', 'ownership.json'], { cwd: from });
    const imported = execFileSync('python', [helper, 'import', bundle], { cwd: to, encoding: 'utf8' }).trim();
    assert.equal(dest.read(assignment.id), null);
    const manifest = ownershipManifestSchema.parse(JSON.parse(readFileSync(join(imported, 'manifest.json'), 'utf8')));
    const importedRelease = ownershipRecordSchema.parse(JSON.parse(readFileSync(join(imported, 'assets', 'ownership.json'), 'utf8')));
    assert.equal(manifest['pendingQuestion'], 'Should incomplete rows block export?');
    const accept = command('accept', 'second', null, { manifest, released: importedRelease, snapshot });
    accept.live.release = { source: 'read-back-of-original-release', token: released.token,
      digest: ownershipReleaseDigest(released), to: recipient };
    assert.equal(dest.change(accept).owner, 'second');
    assert.equal(present(source.read(assignment.id)).state, 'released');
  });
});
