import { isDeepStrictEqual } from 'node:util';
import { estimateBuild, type BuildDemand } from './capacity.ts';
import { selectAssignment, type Candidate, type SelectorCapacity, type Task } from './selector.ts';
import type { RouteLimits, SelectorPreferences } from './preferences.ts';

interface Review { scopeId: string; independentOf: readonly string[]; approved?: boolean }
interface AssignmentRequest {
  id: string; attemptId: string; task: Task; review?: Review | null;
  replacement?: { previous?: { attemptId: string } | null; allowedRouteIds?: readonly string[] | null } | null;
  preferences?: SelectorPreferences; limits?: RouteLimits; candidates?: readonly Candidate[];
}
type AssignmentState = 'reserved' | 'pending' | 'started' | 'completed' | 'cancelled' | 'failed';
type Mode = 'preview' | 'reserve';
type Reservation = NonNullable<SelectorCapacity['reservations']>[number];
interface ReconciledAssignment {
  attemptId: string; state: AssignmentState;
  childHandle: string | null; actualModelId?: string | null | undefined;
  reservations: Reservation[]; failure?: string | null; substantiveOutput?: boolean | null;
}

interface Assignment extends ReconciledAssignment {
  id: string; attemptId: string; kind: 'review' | 'work'; state: AssignmentState;
  routeId: string; modelProvider: string | null; modelId: string | undefined;
  childHandle: string | null; actualModelId: string | null; expiresAt: number;
  poolIds: string[]; reservations: Reservation[];
  scopeId?: string; independentOf?: readonly string[]; preferences?: SelectorPreferences;
  limits?: RouteLimits; replacesAttemptId?: string | null; failure?: string | null; substantiveOutput?: boolean | null;
}
interface AssignmentEvent {
  attemptId: string; state: AssignmentState; confirmed?: boolean;
  failure?: string | null; substantiveOutput?: boolean | null; actualModelId?: string | null; childHandle?: string | null;
}
interface WaveInput {
  requests: readonly AssignmentRequest[]; candidates: readonly Candidate[];
  capacity: SelectorCapacity; assignments?: readonly Assignment[]; maxConcurrent: number;
  expiresAt: number; mode?: Mode; learningHome?: string;
}
interface WaveDecision {
  id: string; status: 'held' | 'proposed' | 'reserved'; routeId: string | null;
  reason: ReturnType<typeof selectAssignment>['decisive']; decision: ReturnType<typeof selectAssignment> | null;
}

const terminal = new Set(['completed', 'cancelled', 'failed']);
const starts = new Set(['reserved', 'pending', 'started']);
const replacementFailures = new Set(['model-availability', 'model-quota']);
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function hasReviewScope(review: Review) {
  return named(review.scopeId) && Array.isArray(review.independentOf)
    && review.independentOf.length > 0 && review.independentOf.every(named);
}

function permitsReplacement(request: AssignmentRequest, latest: Assignment | undefined, review: Review) {
  const { replacement } = request;
  if (latest === undefined || latest.attemptId !== replacement?.previous?.attemptId) return false;
  return latest.kind === 'review' && latest.state === 'failed'
    && latest.scopeId === review.scopeId && !latest.replacesAttemptId
    && latest.failure != null && replacementFailures.has(latest.failure) && latest.substantiveOutput === false
    && isDeepStrictEqual(latest.independentOf, [...new Set(review.independentOf)].sort())
    && isDeepStrictEqual(latest.preferences, request.preferences ?? {})
    && isDeepStrictEqual(latest.limits, request.limits ?? {})
    && replacement.allowedRouteIds?.some(routeId => routeId !== latest.routeId) === true;
}

function heldReason(request: AssignmentRequest, latest: Assignment | undefined, active: readonly Assignment[], { mode, maxConcurrent, now }: { mode: Mode; maxConcurrent: number; now: number }) {
  const { task, review, replacement } = request;
  if (latest && starts.has(latest.state)) return 'assignment-exists';
  if (task.active) return 'cycle-owner-requires-continuation';
  if (mode === 'reserve' && task.authorized !== true) return 'assignment-not-authorized';
  if (review && (mode === 'reserve' || replacement) && review.approved !== true) return 'review-not-approved';
  if (review && !hasReviewScope(review)) return 'review-scope-unverified';
  if (replacement && (!review || !permitsReplacement(request, latest, review))) return 'review-replacement-not-authorized';
  if (latest && !replacement) return review ? 'review-attempt-settled' : 'assignment-already-settled';
  if (active.length >= maxConcurrent) return 'concurrency-limit';
  if (active.some(record => record.expiresAt <= now)) return 'reservation-needs-reconciliation';
  return null;
}

function reserve(request: AssignmentRequest, route: Candidate, capacity: SelectorCapacity, expiresAt: number): Assignment {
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
      replacesAttemptId: replacement?.previous?.attemptId ?? null }),
  };
}

/** Plan or reserve one immediate wave. The caller owns host dispatch. */
export function routeAssignments({
  requests, candidates, capacity, assignments = [], maxConcurrent, expiresAt,
  mode = 'reserve', learningHome,
}: WaveInput) {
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
  const decisions: WaveDecision[] = [];
  const wave: Assignment[] = [];
  const jobs: BuildDemand[] = [];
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
      || (route.routeId !== latest?.routeId && replacement.allowedRouteIds?.includes(route.routeId)));
    const decision = selectAssignment({ candidates: routes, preferences, limits, learningHome,
      task: review ? { ...task, authorized: true, independentOf: review.independentOf,
        requiredCapabilities: [...new Set([...task.requiredCapabilities, 'read-only'])] }
        : { ...task, authorized: true },
      capacity: holdInputs(),
    });
    const { routeId, decisive: reason } = decision;
    const status = decision.status === 'assigned' ? (mode === 'preview' ? 'proposed' : 'reserved') : 'held';
    decisions.push({ id, status, routeId, reason, decision });
    if (decision.status !== 'assigned') continue;
    const route = routes.find(candidate => candidate.routeId === routeId);
    if (route === undefined) throw new Error('Missing route for the selected assignment');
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
export function reconcileAssignment<T extends ReconciledAssignment>(record: T, event: AssignmentEvent) {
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
