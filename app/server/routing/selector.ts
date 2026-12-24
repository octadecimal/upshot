import { estimateBuild, interpretCapacity, type CapacityInput, type BuildDemand, type Estimate } from './capacity.ts';
import { openLearningStore } from './learning.ts';
import { effectiveRoutePreference, liveOverride, matchesRoutingRole, ROUTING_SCOPES, type RouteFilter, type RouteLimits, type SelectorPreferences } from './preferences.ts';
import { z } from 'zod';

type Scope = keyof SelectorPreferences;
type Strategy = 'balanced' | 'quality' | 'conserve' | 'utilize' | 'manual';
interface Decision { code: string; scope?: Scope; requirements?: string[]; fields?: string[]; resetAt?: number | null; poolId?: string; rule?: { role: string; reason: string } }
interface CandidateCost { kind: string; includedExhausted?: boolean | undefined; upper?: number | undefined; currency?: string | undefined }
export interface Candidate {
  routeId: string; modelId?: string | undefined; modelRevision?: string | null | undefined; modelProvider?: string | null | undefined;
  host?: string | undefined; harness?: string | undefined; providerInstance?: string | undefined; subscriptionId?: string | undefined;
  discovery?: { enabled?: boolean | undefined; attempt?: string | undefined; listed?: boolean | undefined; dispatchSupported?: boolean | undefined } | undefined;
  capabilities?: Readonly<Record<string, boolean | undefined>> | undefined; profile?: { quality: number; default?: boolean | undefined } | null | undefined;
  cost?: CandidateCost | null | undefined; poolIds?: readonly string[] | undefined; estimates?: readonly Estimate[] | undefined;
  handoffMs?: number | undefined;
}
export interface Task {
  authorized?: boolean; foreground?: boolean; bounded?: boolean; requiredCapabilities: readonly string[];
  active?: { routeId: string; childHandle?: string } | null; independentOf?: readonly string[];
  creditApproval?: unknown; role?: unknown; taskClass?: unknown; difficulty?: unknown;
}
interface Optimization {
  enabled?: boolean; routeId: string; latestAt: number;
  scheduler?: { supported?: boolean; authorized?: boolean; through: number } | null;
}
export type SelectorCapacity = CapacityInput & { concurrentJobs?: readonly BuildDemand[] };
interface SelectionInput {
  task: Task; candidates: readonly Candidate[]; capacity: SelectorCapacity;
  preferences?: SelectorPreferences | undefined; limits?: RouteLimits | undefined;
  optimization?: Optimization | null; learningHome?: string | undefined;
}
type DemandWindow = ReturnType<typeof estimateBuild>['limits'][number];
type History = ReturnType<ReturnType<typeof openLearningStore>['compare']>;
type RankItem = readonly [name: string, value: number | string];
type Assessment = ReturnType<typeof capacityAssessment>;
interface Entry { candidate: Candidate; block: Decision | null; assessment: Assessment | null; rank?: RankItem[] }
type SelectState = 'assigned' | 'continued' | 'held' | 'deferred';

const ROUTE_FIELDS = [
  'routeId', 'modelId', 'modelRevision', 'modelProvider', 'host', 'harness', 'providerInstance', 'subscriptionId',
];
const STRATEGIES = ['balanced', 'quality', 'conserve', 'utilize', 'manual'];
const HOUR_MS = 3_600_000;
const approvalSchema = z.object({ routeId: z.string().min(1) });
const reason = (code: string, evidence: Omit<Decision, "code"> = {}): Decision => ({ code, ...evidence });
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

function routeMatches(candidate: Candidate, filter: RouteFilter) {
  return Object.entries(filter).every(([field, value]) => {
    const actual: unknown = Reflect.get(candidate, field);
    return actual === value;
  });
}

function validateFilter(filter: RouteFilter) {
  const entries = Object.entries(filter);
  if (!entries.length || entries.some(([key, value]) => !ROUTE_FIELDS.includes(key)
    || typeof value !== 'string' || !value)) throw new TypeError('Expected a route filter');
}

function routingPolicy(preferences: SelectorPreferences, task: Task, now: number) {
  const scopes = ROUTING_SCOPES.map(scope => {
    const saved = preferences[scope] ?? {};
    const temporary = liveOverride(saved, now);
    const pins = [saved.pin, temporary?.pin].filter(pin => pin != null);
    const allow = [saved.allow, temporary?.allow].filter(filters => filters != null);
    const preference = effectiveRoutePreference(saved, task, now);
    for (const filter of [...pins, ...allow.flat(), ...preference.prefer]) validateFilter(filter);
    return { scope, pins, allow, preference, strategy: temporary?.strategy ?? saved.strategy,
      quotaPace: saved.quotaPace, quotaFloors: saved.quotaFloors ?? [], creditDeadlines: saved.creditDeadlines ?? [] };
  });
  const strategy = scopes.find(entry => entry.strategy != null)?.strategy ?? 'balanced';
  if (!STRATEGIES.includes(strategy)) throw new TypeError('Unknown routing strategy');
  const pins: RouteFilter = Object.fromEntries(scopes.flatMap(entry => entry.pins.flatMap(pin => Object.entries(pin))));
  const conflicts = scopes.flatMap(entry => entry.pins.flatMap(pin =>
    Object.keys(pin).filter(field => pins[field] !== pin[field])));
  const quotaPace = scopes.find(entry => entry.quotaPace !== undefined)?.quotaPace === true;
  return { scopes, strategy, pins, quotaPace, conflicts: [...new Set(conflicts)] };
}

const creditApproved = (candidate: Candidate, task: Task) => candidate.cost?.kind === 'metered'
  && candidate.cost.includedExhausted === true && approvalSchema.safeParse(task.creditApproval).data?.routeId === candidate.routeId;

function costBlock(candidate: Candidate, task: Task, limits: RouteLimits) {
  const { cost } = candidate;
  if (cost?.kind === 'included') return null;
  if (cost?.kind !== 'metered') return reason('cost-unverified');
  if (cost.includedExhausted === true) {
    if (!creditApproved(candidate, task)) return reason('credits-need-approval');
  } else if (limits.allowMetered !== true) return reason('metered-cost-not-authorized');
  if (limits.maxCost == null) return null;
  if (!nonnegative(cost.upper) || !cost.currency || cost.currency !== limits.maxCost.currency) {
    return reason('cost-unverified');
  }
  return cost.upper > limits.maxCost.amount ? reason('cost-limit-exceeded') : null;
}

function checkCapabilityFilter(required: unknown) {
  // Keep the legacy diagnostic when bundling rewrites the filter expression.
  if (required != null && typeof Reflect.get(Object(required), 'filter') !== 'function') {
    throw new TypeError('required.filter is not a function');
  }
}

function routeBlock(candidate: Candidate, task: Task, policy: ReturnType<typeof routingPolicy>, limits: RouteLimits) {
  for (const scope of policy.scopes) {
    if (!scope.pins.every(pin => routeMatches(candidate, pin))) {
      return reason('pin-mismatch', { scope: scope.scope });
    }
    if (!scope.allow.every(filters => filters.some(filter => routeMatches(candidate, filter)))) {
      return reason('route-outside-allowlist', { scope: scope.scope });
    }
  }
  if (task.active && task.active.routeId !== candidate.routeId) return reason('cycle-owner');
  if (task.independentOf?.length) {
    if (typeof candidate.modelProvider !== 'string' || !candidate.modelProvider.trim()) {
      return reason('model-provider-unverified');
    }
    if (task.independentOf.includes(candidate.modelProvider)) return reason('same-model-provider');
  }
  const discovery = candidate.discovery ?? {};
  if (discovery.enabled === false) return reason('provider-disabled');
  if (discovery.attempt === 'rejected') return reason('dispatch-rejected');
  if (discovery.attempt === 'pending') return reason('dispatch-pending');
  if (!(discovery.listed === true && discovery.enabled === true && discovery.dispatchSupported === true)) {
    return reason('dispatch-unverified');
  }
  if (task.active && (!task.active.childHandle || discovery.attempt !== 'started')) {
    return reason('continuation-unverified');
  }
  const required = task.active ? [...new Set([...task.requiredCapabilities, 'continue'])]
    : task.requiredCapabilities;
  checkCapabilityFilter(required);
  const missing = required.filter(key => candidate.capabilities?.[key] !== true);
  if (missing.length) return reason('capability-unverified', { requirements: missing });
  if (!nonnegative(candidate.profile?.quality) && task.bounded !== true) {
    return reason('unprofiled-unbounded-work');
  }
  return costBlock(candidate, task, limits);
}

function capacityAssessment(candidate: Candidate, inputs: SelectorCapacity, limits: RouteLimits, approved = false) {
  const poolIds = candidate.poolIds ?? [];
  const capacity = interpretCapacity({ ...inputs, poolIds });
  const build = poolIds.length ? estimateBuild({
    ...inputs, jobs: [...(inputs.concurrentJobs ?? []), { poolIds, estimates: candidate.estimates }],
  }) : { status: 'unknown', limits: [] };
  // A job on a separate pool cannot block this route.
  const windows = capacity.limits.map(limit => {
    const window = build.limits.find(entry => entry.poolId === limit.poolId && entry.window === limit.window);
    if (window === undefined) throw new Error('Missing capacity window for this route');
    return window;
  });
  // An approved credit route pays for every short window with credits.
  const counted = approved ? [] : windows;
  const unknown = !windows.length || counted.some(window => window.fit === 'unknown');
  const uncertain = counted.filter(window => window.fit === 'uncertain');
  const shortfalls = counted.filter(window => window.fit === 'shortfall');
  const unverifiableReserve = counted.some(window => window.reservations.length > 0
    && window.fit === 'unknown'
    && (window.demand != null || window.reservations.some(hold => hold.amount != null)));
  const exhausted = !approved && capacity.status === 'exhausted';
  const uncertainReserve = uncertain.some(window => (window.reserved ?? 0) > 0);
  let block: Decision | null = null;
  if (shortfalls.length || exhausted) block = reason('capacity-shortfall');
  else if (unverifiableReserve || (limits.requireCapacity === true && unknown)) {
    block = reason('capacity-unverified');
  } else if (uncertainReserve || (limits.requireCapacity === true && uncertain.length)) {
    block = reason('capacity-fit-uncertain');
  }
  const resets = shortfalls.map(window => window.resetAt);
  const resetAt = block?.code === 'capacity-shortfall' && !unknown && !unverifiableReserve
    && uncertain.length === 0 && resets.length > 0 && resets.every(reset => reset !== null)
    ? Math.max(...resets) : null;
  return { capacity, windows, block, resetAt };
}

function projectedPressure(windows: readonly DemandWindow[]) {
  if (!windows.length || windows.some(window => window.fit === 'unknown')) return null;
  return Math.max(...windows.map(window => {
    const burn = window.burnRate && window.timeToResetMs != null
      ? window.burnRate.perHour * window.timeToResetMs / HOUR_MS : 0;
    if (window.available === 0) return Infinity;
    if (window.demand === null || window.available === null) throw new Error('Missing demand for a rated window');
    return (window.demand.max + burn) / window.available;
  }));
}

function verifiedPercent(window: DemandWindow, amount: number | null) {
  return (window.source === 'telemetry' || window.source === 'user')
    && (window.unit === '%' || window.unit === 'percent') && amount != null && amount <= 100 ? amount : null;
}

function quotaFloorBlock(policy: ReturnType<typeof routingPolicy>, task: Task, windows: readonly DemandWindow[]) {
  for (const { scope, quotaFloors } of policy.scopes) {
    for (const { poolId, roles, minRemainingPercent } of quotaFloors) {
      if (roles.some(role => matchesRoutingRole(role, task))) continue;
      if (windows.some(window => {
        const upperBound = verifiedPercent(window, window.available ?? window.remaining);
        return window.poolId === poolId && upperBound !== null && upperBound < minRemainingPercent;
      })) return reason('quota-floor', { scope, poolId });
    }
  }
  return null;
}

function quotaPaceOf(entry: Entry) {
  const windows = entry.assessment?.windows ?? [];
  if (entry.candidate.cost?.kind !== 'included' || !windows.length) return null;
  const rates: number[] = [];
  for (const window of windows) {
    const available = verifiedPercent(window, window.available);
    if (window.fit !== 'fits' || available === null || window.timeToResetMs === null || window.timeToResetMs <= 0) return null;
    rates.push(available / (window.timeToResetMs / HOUR_MS));
  }
  return Math.min(...rates);
}

function creditDeadlineOf(route: Entry, policy: ReturnType<typeof routingPolicy>, task: Task, now: number) {
  if (!creditApproved(route.candidate, task)) return Infinity;
  const pools = new Set([...route.candidate.poolIds ?? [], ...route.assessment?.windows.map(window => window.poolId) ?? []]);
  return Math.min(Infinity, ...policy.scopes.flatMap(({ creditDeadlines }) => creditDeadlines
    .filter(({ poolId, expiresAt }) => pools.has(poolId) && expiresAt > now).map(({ expiresAt }) => expiresAt)));
}

function preferenceCode(scope: Scope, source: ReturnType<typeof effectiveRoutePreference>['source']) {
  return `${scope}-${source === 'rule' ? 'rule' : 'preference'}`;
}

function rankingReason(policy: ReturnType<typeof routingPolicy>, code: string): Decision {
  for (const { scope, preference } of policy.scopes) {
    if (preference.source === 'rule' && code === preferenceCode(scope, preference.source)) {
      const { role, reason: explanation } = preference.rule;
      return reason(code, { scope, rule: { role, reason: explanation } });
    }
  }
  return reason(code);
}

function preferenceRank(candidate: Candidate, filters: readonly RouteFilter[]) {
  const index = filters.findIndex(filter => routeMatches(candidate, filter));
  return index === -1 ? Infinity : index;
}

function ranking(candidate: Candidate, assessment: Assessment, policy: ReturnType<typeof routingPolicy>, history: History | null,
  pace: number | undefined, deadline: number | undefined): RankItem[] {
  const pressure = projectedPressure(assessment.windows);
  const fits = assessment.windows.length > 0 && assessment.windows.every(window => window.fit === 'fits');
  const resetTimes = assessment.windows.map(window => window.timeToResetMs);
  const nextReset = fits && resetTimes.every(time => time != null) ? Math.min(...resetTimes) : Infinity;
  const metered = candidate.cost?.kind === 'metered' ? 1 : 0;
  const handoff = nonnegative(candidate.handoffMs) ? candidate.handoffMs : Infinity;
  const profile: RankItem[] = [['curated-profile', -(candidate.profile?.quality ?? 0)]];
  if (deadline !== undefined) profile.push(['credit-deadline', deadline]);
  if (pace !== undefined) profile.push(['quota-pace', -pace]);
  const capacity: RankItem = ['capacity-pressure', pressure ?? Infinity];
  const cost: RankItem = ['included-allowance', metered];
  const tradeoffs: Record<Strategy, RankItem[]> = {
    balanced: [...profile, capacity, cost],
    quality: [...profile, ['handoff-cost', handoff], capacity, cost],
    conserve: [cost, capacity, ...profile],
    utilize: [['earliest-verified-reset', nextReset], capacity, ...profile, cost],
    manual: [],
  };
  return [
    ...policy.scopes.map(({ scope, preference }): RankItem => [preferenceCode(scope, preference.source), preferenceRank(candidate, preference.prefer)]),
    ['comparable-history', typeof history?.preferredModelRevision === 'string'
      && candidate.modelRevision !== history.preferredModelRevision ? 1 : 0],
    ...tradeoffs[policy.strategy],
    ['provider-default', candidate.profile?.default === true ? 0 : 1],
    ['handoff-cost', handoff],
    ['stable-route-order', candidate.routeId],
  ];
}

function difference(left: Entry, right: Entry) {
  if (left.rank === undefined || right.rank === undefined) return null;
  for (const [index, [code, value]] of left.rank.entries()) {
    const against = right.rank[index]?.[1];
    if (against !== undefined && value !== against) return { code, order: value < against ? -1 : 1 };
  }
  return null;
}

function unavailableReason(entries: readonly Entry[], policy: ReturnType<typeof routingPolicy>, task: Task) {
  const active = task.active;
  const incumbent = active && entries.find(entry => entry.candidate.routeId === active.routeId);
  if (active) return incumbent?.block ?? reason('cycle-owner-unresolved');
  if (!entries.some(entry => routeMatches(entry.candidate, policy.pins))
    && Object.keys(policy.pins).length) return reason('pinned-route-unresolved');
  const blocks = entries.map(entry => entry.block).filter((block): block is Decision => block !== null && block.code !== 'pin-mismatch');
  const first = blocks[0];
  if (first !== undefined && blocks.every(block => block.code === first.code)) return first;
  return reason('no-eligible-route');
}

function reconsideration(optimization: Optimization | null | undefined, entries: readonly Entry[], winner: Entry | undefined, task: Task, strategy: Strategy, now: number) {
  if (optimization?.enabled !== true || task.active || strategy === 'manual' || !winner) return null;
  const target = entries.find(entry => entry.candidate.routeId === optimization.routeId);
  const at = target?.assessment?.resetAt;
  if (target === undefined || at == null || !Number.isFinite(at) || at <= now || !Number.isFinite(optimization.latestAt)
    || at > optimization.latestAt) return null;
  const advantage = difference(target, winner);
  if (advantage === null || advantage.order >= 0 || advantage.code === 'stable-route-order') return null;
  const scheduler = optimization.scheduler;
  const canSchedule = scheduler?.supported === true && scheduler.authorized === true
    && at <= scheduler.through;
  return { routeId: target.candidate.routeId, at, mode: canSchedule ? 'scheduler' : 'live-session' };
}

/** Select an authorized child route from normalized live evidence. See references/routing-fields.md#selector-inputs. */
export function selectAssignment({
  task, candidates, capacity, preferences = {}, limits = {}, optimization, learningHome,
}: SelectionInput) {
  if (!Number.isFinite(capacity.now)) throw new RangeError('Selection requires a clock');
  const policy = routingPolicy(preferences, task, capacity.now);
  if (limits.maxCost != null && (!nonnegative(limits.maxCost.amount) || !limits.maxCost.currency)) {
    throw new TypeError('Expected a nonnegative cost limit with a currency');
  }
  if (task.creditApproval != null && !approvalSchema.safeParse(task.creditApproval).success) {
    throw new TypeError('Expected a credit approval for one route');
  }
  const entries: Entry[] = candidates.map(candidate => ({ candidate, block: null, assessment: null }));
  const ids = candidates.map(candidate => candidate.routeId);
  if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) {
    throw new TypeError('Expected distinct nonempty route IDs');
  }
  let history: History | null = null;
  let eligibleRouteIds: string[] = [];
  function result(status: SelectState, decisive: Decision, selection: Entry | null = null, resume: ReturnType<typeof reconsideration> = null) {
    return {
      status, strategy: policy.strategy, decisive, routeId: selection?.candidate.routeId ?? null,
      childHandle: status === 'continued' ? task.active?.childHandle : null, history, resume,
      eligibleRouteIds: status === 'held' ? [] : eligibleRouteIds,
      alternatives: entries.map(entry => {
        const comparison = selection && entry.rank && entry !== selection ? difference(selection, entry) : null;
        return {
          routeId: entry.candidate.routeId, modelRevision: entry.candidate.modelRevision ?? null,
          decision: entry.block ?? (status === 'held' ? decisive : comparison ? rankingReason(policy, comparison.code) : null),
          capacity: entry.assessment?.capacity ?? null, demand: entry.assessment?.windows ?? null,
        };
      }),
    };
  }

  if (task.authorized !== true || task.foreground === true || policy.conflicts.length) {
    const block = task.authorized !== true ? reason('assignment-not-authorized')
      : task.foreground === true ? reason('foreground-model-unchanged')
        : reason('conflicting-pins', { fields: policy.conflicts });
    for (const entry of entries) entry.block = block;
    return result('held', block);
  }
  for (const route of entries) {
    route.block = routeBlock(route.candidate, task, policy, limits);
    if (route.block?.code === 'credits-need-approval') {
      route.assessment = capacityAssessment(route.candidate, capacity, limits);
      const spent = route.assessment.capacity.limits.filter(limit => limit.remaining === 0);
      const resets = spent.map(limit => limit.resetAt);
      const resetAt = resets.length > 0 && resets.every(reset => reset !== null) ? Math.max(...resets) : null;
      route.block = reason('credits-need-approval', { resetAt });
      continue;
    }
    if (route.block) continue;
    const approved = creditApproved(route.candidate, task);
    route.assessment = capacityAssessment(route.candidate, capacity, limits, approved);
    route.block = route.assessment.block;
    if (!route.block && !task.active && route.candidate.cost?.kind === 'included') {
      route.block = quotaFloorBlock(policy, task, route.assessment.windows);
    }
  }
  const eligible = entries.filter(entry => !entry.block);
  const first = eligible[0];
  if (first === undefined) return result('held', unavailableReason(entries, policy, task));
  eligibleRouteIds = eligible.map(entry => entry.candidate.routeId);
  if (task.active) return result('continued', reason('cycle-owner'), first);
  if (policy.strategy === 'manual' && (eligible.length !== 1 || !Object.keys(policy.pins).length)) {
    return result('held', reason('manual-selection-required'));
  }

  const modelRevisions = [...new Set(eligible.map(entry => entry.candidate.modelRevision)
    .filter(revision => revision != null))];
  if (task.role != null && task.taskClass != null && task.difficulty != null
    && modelRevisions.length > 1 && eligible.every(entry => entry.candidate.modelRevision != null)) {
    history = openLearningStore(learningHome).compare({ ...task, modelRevisions });
  }
  const paceEnabled = policy.quotaPace && policy.strategy !== 'manual' && eligible.every(route => quotaPaceOf(route) !== null);
  const deadlineEnabled = policy.strategy !== 'manual' && eligible.some(route => Number.isFinite(creditDeadlineOf(route, policy, task, capacity.now)));
  for (const route of entries) {
    if (route.assessment !== null) route.rank = ranking(route.candidate, route.assessment, policy, history,
      paceEnabled ? quotaPaceOf(route) ?? -Infinity : undefined,
      deadlineEnabled ? creditDeadlineOf(route, policy, task, capacity.now) : undefined);
  }
  eligible.sort((left, right) => difference(left, right)?.order ?? 0);
  eligibleRouteIds = eligible.map(entry => entry.candidate.routeId);
  const [winner = first, runnerUp] = eligible;
  const resume = reconsideration(optimization, entries, winner, task, policy.strategy, capacity.now);
  if (resume) return result('deferred', reason('opt-in-reset-recheck'), null, resume);
  const decisive = runnerUp ? rankingReason(policy, difference(winner, runnerUp)?.code ?? 'stable-route-order')
    : reason(policy.strategy === 'manual' ? 'manual-pin' : 'only-eligible-route');
  return result('assigned', decisive, winner);
}
