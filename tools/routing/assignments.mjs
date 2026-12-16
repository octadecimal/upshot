import { isDeepStrictEqual } from 'node:util';
import { estimateBuild } from './capacity.mjs';
import { selectAssignment } from './selector.mjs';

const terminal = new Set(['completed', 'cancelled', 'failed']);
const starts = new Set(['reserved', 'pending', 'started']);
const replacementFailures = new Set(['model-availability', 'model-quota']);
const named = value => typeof value === 'string' && value.trim().length > 0;

function hasReviewScope(review) {
  return named(review.scopeId) && Array.isArray(review.independentOf)
    && review.independentOf.length > 0 && review.independentOf.every(named);
}

function permitsReplacement(request, latest) {
  const { review, replacement } = request;
  if (!replacement || latest?.attemptId !== replacement.previous?.attemptId) return false;
  return Boolean(latest && latest.kind === 'review' && latest.state === 'failed'
    && latest.scopeId === review.scopeId && !latest.replacesAttemptId
    && replacementFailures.has(latest.failure) && latest.substantiveOutput === false
    && isDeepStrictEqual(latest.independentOf, [...new Set(review.independentOf)].sort())
    && isDeepStrictEqual(latest.preferences, request.preferences ?? {})
    && isDeepStrictEqual(latest.limits, request.limits ?? {})
    && replacement.allowedRouteIds?.some(routeId => routeId !== latest.routeId));
}

function heldReason(request, latest, active, { mode, maxConcurrent, now }) {
  const { task, review, replacement } = request;
  if (latest && starts.has(latest.state)) return 'assignment-exists';
  if (task.active) return 'cycle-owner-requires-continuation';
  if (mode === 'reserve' && task.authorized !== true) return 'assignment-not-authorized';
  if (review && (mode === 'reserve' || replacement) && review.approved !== true) return 'review-not-approved';
  if (review && !hasReviewScope(review)) return 'review-scope-unverified';
  if (replacement && (!review || !permitsReplacement(request, latest))) return 'review-replacement-not-authorized';
  if (latest && !replacement) return review ? 'review-attempt-settled' : 'assignment-already-settled';
  if (active.length >= maxConcurrent) return 'concurrency-limit';
  if (active.some(record => record.expiresAt <= now)) return 'reservation-needs-reconciliation';
  if (active.some(record => !record.poolIds.length)) return 'capacity-pool-unidentified';
  return null;
}

function reserve(request, route, capacity, expiresAt) {
  const { id, attemptId, review, replacement } = request;
  const poolIds = [...(route.poolIds ?? [])];
  const job = { poolIds, estimates: route.estimates };
  const windows = poolIds.length ? estimateBuild({ ...capacity, jobs: [job] }).limits : [];
  return {
    id, attemptId, kind: review ? 'review' : 'work', state: 'reserved',
    routeId: route.routeId, modelProvider: route.modelProvider ?? null, modelId: route.modelId,
    childHandle: null, actualModelId: null, expiresAt, poolIds,
    reservations: windows.map(({ poolId, window, demand }) => ({
      id: JSON.stringify([attemptId, poolId, window]), poolId, window,
      amount: demand?.max ?? null, unit: demand?.unit ?? null, expiresAt,
    })),
    ...(review && { scopeId: review.scopeId, independentOf: [...new Set(review.independentOf)].sort(),
      preferences: structuredClone(request.preferences ?? {}), limits: structuredClone(request.limits ?? {}),
      replacesAttemptId: replacement?.previous.attemptId ?? null }),
  };
}

/** Plan or reserve one immediate wave. The caller owns host dispatch. */
export function routeAssignments({
  requests, candidates, capacity, assignments = [], maxConcurrent, expiresAt,
  mode = 'reserve', learningHome,
}) {
  const { now } = capacity;
  if (!['preview', 'reserve'].includes(mode) || !Number.isInteger(maxConcurrent) || maxConcurrent < 0
    || !Number.isFinite(now) || !Number.isFinite(expiresAt) || expiresAt <= now) {
    throw new RangeError('Expected a mode, slot count, clock and future reservation expiry');
  }
  const attempts = new Map(assignments.map(record => [record.attemptId, record.id]));
  const requestAttempts = new Set(requests.map(request => request.attemptId));
  if (attempts.size !== assignments.length || requestAttempts.size !== requests.length
    || [...attempts.keys(), ...requestAttempts].some(id => !named(id))
    || requests.some(({ id, attemptId }) => attempts.has(attemptId) && attempts.get(attemptId) !== id)
    || requests.some(request => !named(request.id)) || new Set(requests.map(request => request.id)).size !== requests.length) {
    throw new TypeError('Expected distinct attempt IDs and one request per task');
  }
  const latestByTask = new Map(assignments.map(record => [record.id, record]));
  const active = assignments.filter(record => starts.has(record.state));
  if (active.some(record => latestByTask.get(record.id) !== record)) {
    throw new Error('Reconcile the active attempt before supplying a later one');
  }
  const holdInputs = () => ({ ...capacity, reservations: [
    ...(capacity.reservations ?? []), ...active.flatMap(record => record.reservations),
  ] });
  const baseline = holdInputs();
  const decisions = [];
  const wave = [];
  const jobs = [];
  for (const request of requests) {
    const { id, task, review, replacement, preferences, limits } = request;
    const latest = latestByTask.get(id);
    if (attempts.has(request.attemptId) && latest?.attemptId !== request.attemptId) {
      throw new Error('Cannot reuse an earlier assignment attempt ID');
    }
    const block = heldReason(request, latest, active, { mode, maxConcurrent, now });
    if (block) {
      decisions.push({ id, status: 'held', routeId: null, reason: { code: block }, decision: null });
      continue;
    }
    if (attempts.has(request.attemptId)) throw new Error('A replacement needs a fresh attempt ID');
    const routes = (request.candidates ?? candidates).filter(route => !replacement
      || (route.routeId !== latest.routeId && replacement.allowedRouteIds.includes(route.routeId)));
    const decision = selectAssignment({ candidates: routes, preferences, limits, learningHome,
      task: review ? { ...task, authorized: true, independentOf: review.independentOf,
        requiredCapabilities: [...new Set([...task.requiredCapabilities, 'read-only'])] }
        : { ...task, authorized: true },
      capacity: { ...holdInputs(), requireIdentifiedPools: active.length > 0 },
    });
    const { routeId, decisive: reason } = decision;
    const status = decision.status === 'assigned' ? (mode === 'preview' ? 'proposed' : 'reserved') : 'held';
    decisions.push({ id, status, routeId, reason, decision });
    if (decision.status !== 'assigned') continue;
    const route = routes.find(candidate => candidate.routeId === routeId);
    const record = reserve(request, route, baseline, expiresAt);
    active.push(record);
    wave.push(record);
    if (record.poolIds.length) jobs.push({ poolIds: record.poolIds, estimates: route.estimates });
  }
  const impact = jobs.length ? estimateBuild({ ...baseline, jobs: [...(capacity.concurrentJobs ?? []), ...jobs] })
    : { status: 'unknown', limits: [] };
  return { mode, decisions, concurrency: active.length, impact,
    assignments: mode === 'reserve' ? [...assignments, ...wave] : [...assignments] };
}

/** Apply an observation for the same attempt. A timeout alone is not a terminal observation. */
export function reconcileAssignment(record, event) {
  const { attemptId, state, confirmed, failure, substantiveOutput, actualModelId } = event;
  const childHandle = event.childHandle ?? record.childHandle;
  const valid = attemptId === record.attemptId && starts.has(record.state)
    && (terminal.has(state) ? confirmed === true : state === 'started' || state === 'pending' && record.state !== 'started')
    && (state !== 'started' || named(childHandle)) && (!record.childHandle || childHandle === record.childHandle);
  if (!valid) throw new Error('Expected an observed transition for the active assignment attempt');
  return { ...record, state, childHandle, actualModelId: actualModelId ?? record.actualModelId,
    reservations: terminal.has(state) ? [] : record.reservations,
    failure: state === 'failed' ? failure ?? null : null,
    substantiveOutput: record.substantiveOutput === true || substantiveOutput === true ? true
      : substantiveOutput ?? record.substantiveOutput ?? null,
  };
}
