import { estimateBuild, interpretCapacity } from './capacity.mjs';
import { openLearningStore } from './learning.mjs';

const SCOPES = ['task', 'project', 'personal'];
const ROUTE_FIELDS = ['routeId', 'modelId', 'modelRevision', 'modelProvider', 'harness', 'providerInstance', 'subscriptionId'];
const STRATEGIES = ['balanced', 'quality', 'conserve', 'utilize', 'manual'];
const HOUR_MS = 3_600_000;
const reason = (code, evidence = {}) => ({ code, ...evidence });
const nonnegative = value => Number.isFinite(value) && value >= 0;

function routeMatches(candidate, filter) {
  return Object.entries(filter).every(([field, value]) => candidate[field] === value);
}

function validateFilter(filter) {
  const entries = Object.entries(filter);
  if (!entries.length || entries.some(([key, value]) => !ROUTE_FIELDS.includes(key)
    || typeof value !== 'string' || !value)) throw new TypeError('Expected a route filter');
}

function routingPolicy(preferences, now) {
  const scopes = SCOPES.map(scope => {
    const { override, ...saved } = preferences[scope] ?? {};
    const temporary = Number.isFinite(override?.expiresAt) && override.expiresAt > now ? override : {};
    const pins = [saved.pin, temporary.pin].filter(pin => pin != null);
    const allow = [saved.allow, temporary.allow].filter(filters => filters != null);
    const prefer = temporary.prefer ?? saved.prefer ?? [];
    for (const filter of [...pins, ...allow.flat(), ...prefer]) validateFilter(filter);
    return { scope, pins, allow, prefer, strategy: temporary.strategy ?? saved.strategy };
  });
  const strategy = scopes.find(entry => entry.strategy != null)?.strategy ?? 'balanced';
  if (!STRATEGIES.includes(strategy)) throw new TypeError('Unknown routing strategy');
  const pins = Object.assign({}, ...scopes.flatMap(entry => entry.pins));
  const conflicts = scopes.flatMap(entry => entry.pins.flatMap(pin =>
    Object.keys(pin).filter(field => pins[field] !== pin[field])));
  return { scopes, strategy, pins, conflicts: [...new Set(conflicts)] };
}

const creditApproved = (candidate, task) => candidate.cost?.kind === 'metered'
  && candidate.cost.includedExhausted === true && task.creditApproval?.routeId === candidate.routeId;

function costBlock(candidate, task, limits) {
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

function routeBlock(candidate, task, policy, limits) {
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
  const missing = required.filter(key => candidate.capabilities?.[key] !== true);
  if (missing.length) return reason('capability-unverified', { requirements: missing });
  if (!nonnegative(candidate.profile?.quality) && task.bounded !== true) {
    return reason('unprofiled-unbounded-work');
  }
  return costBlock(candidate, task, limits);
}

function capacityAssessment(candidate, inputs, limits, approved = false) {
  const poolIds = candidate.poolIds ?? [];
  const capacity = interpretCapacity({ ...inputs, poolIds });
  if (inputs.requireIdentifiedPools && !poolIds.length) {
    return { capacity, windows: [], block: reason('capacity-pool-unidentified'), resetAt: null };
  }
  const build = poolIds.length ? estimateBuild({
    ...inputs, jobs: [...(inputs.concurrentJobs ?? []), { poolIds, estimates: candidate.estimates }],
  }) : { status: 'unknown', limits: [] };
  // A job on a separate pool cannot block this route.
  const windows = capacity.limits.map(limit => build.limits.find(entry =>
    entry.poolId === limit.poolId && entry.window === limit.window));
  // An approved credit route pays for its exhausted windows with credits.
  const paid = limit => approved && limit.remaining === 0;
  const counted = windows.filter((window, index) => !paid(capacity.limits[index]));
  const unknown = !windows.length || counted.some(window => window.fit === 'unknown');
  const uncertain = counted.filter(window => window.fit === 'uncertain');
  const shortfalls = counted.filter(window => window.fit === 'shortfall');
  const unverifiableReserve = counted.some(window => window.reservations.length > 0
    && window.fit === 'unknown');
  const exhausted = capacity.limits.some(limit => !paid(limit) && limit.status === 'exhausted');
  const uncertainReserve = uncertain.some(window => window.reserved > 0);
  let block = null;
  if (shortfalls.length || exhausted) block = reason('capacity-shortfall');
  else if (unverifiableReserve || (limits.requireCapacity === true && unknown)) {
    block = reason('capacity-unverified');
  } else if (uncertainReserve || (limits.requireCapacity === true && uncertain.length)) {
    block = reason('capacity-fit-uncertain');
  }
  const resetAt = block?.code === 'capacity-shortfall' && !unknown && !unverifiableReserve
    && !uncertain.length && shortfalls.length && shortfalls.every(window => window.resetAt != null)
    ? Math.max(...shortfalls.map(window => window.resetAt)) : null;
  return { capacity, windows, block, resetAt };
}

function projectedPressure(windows) {
  if (!windows.length || windows.some(window => window.fit === 'unknown')) return null;
  return Math.max(...windows.map(window => {
    const burn = window.burnRate && window.timeToResetMs != null
      ? window.burnRate.perHour * window.timeToResetMs / HOUR_MS : 0;
    if (window.available === 0) return Infinity;
    return (window.demand.max + burn) / window.available;
  }));
}

function preferenceRank(candidate, filters) {
  const index = filters.findIndex(filter => routeMatches(candidate, filter));
  return index === -1 ? Infinity : index;
}

function ranking(entry, policy, history) {
  const { candidate, assessment } = entry;
  const pressure = projectedPressure(assessment.windows);
  const fits = assessment.windows.length > 0 && assessment.windows.every(window => window.fit === 'fits');
  const resetTimes = assessment.windows.map(window => window.timeToResetMs);
  const nextReset = fits && resetTimes.every(time => time != null) ? Math.min(...resetTimes) : Infinity;
  const metered = candidate.cost.kind === 'metered' ? 1 : 0;
  const handoff = nonnegative(candidate.handoffMs) ? candidate.handoffMs : Infinity;
  const profile = ['curated-profile', -(candidate.profile?.quality ?? 0)];
  const capacity = ['capacity-pressure', pressure ?? Infinity];
  const cost = ['included-allowance', metered];
  const tradeoffs = {
    balanced: [profile, capacity, cost],
    quality: [profile, ['handoff-cost', handoff], capacity, cost],
    conserve: [cost, capacity, profile],
    utilize: [['earliest-verified-reset', nextReset], capacity, profile, cost],
    manual: [],
  };
  return [
    ...policy.scopes.map(({ scope, prefer }) => [`${scope}-preference`, preferenceRank(candidate, prefer)]),
    ['comparable-history', typeof history?.preferredModelRevision === 'string'
      && candidate.modelRevision !== history.preferredModelRevision ? 1 : 0],
    ...tradeoffs[policy.strategy],
    ['provider-default', candidate.profile?.default === true ? 0 : 1],
    ['handoff-cost', handoff],
    ['stable-route-order', candidate.routeId],
  ];
}

function difference(left, right) {
  const index = left.rank.findIndex(([, value], key) => value !== right.rank[key][1]);
  if (index === -1) return null;
  const [code, value] = left.rank[index];
  return { code, order: value < right.rank[index][1] ? -1 : 1 };
}

function unavailableReason(entries, policy, task) {
  const incumbent = task.active && entries.find(entry => entry.candidate.routeId === task.active.routeId);
  if (task.active) return incumbent?.block ?? reason('cycle-owner-unresolved');
  if (!entries.some(entry => routeMatches(entry.candidate, policy.pins))
    && Object.keys(policy.pins).length) return reason('pinned-route-unresolved');
  const blocks = entries.filter(entry => entry.block?.code !== 'pin-mismatch').map(entry => entry.block);
  if (blocks.length && blocks.every(block => block.code === blocks[0].code)) return blocks[0];
  return reason('no-eligible-route');
}

function reconsideration(optimization, entries, winner, task, strategy, now) {
  if (optimization?.enabled !== true || task.active || strategy === 'manual' || !winner) return null;
  const target = entries.find(entry => entry.candidate.routeId === optimization.routeId);
  const at = target?.assessment?.resetAt;
  if (!Number.isFinite(at) || at <= now || !Number.isFinite(optimization.latestAt)
    || at > optimization.latestAt) return null;
  const advantage = difference(target, winner);
  if (advantage.order >= 0 || advantage.code === 'stable-route-order') return null;
  const scheduler = optimization.scheduler;
  const canSchedule = scheduler?.supported === true && scheduler.authorized === true
    && at <= scheduler.through;
  return { routeId: target.candidate.routeId, at, mode: canSchedule ? 'scheduler' : 'live-session' };
}

/** Select an authorized child route from normalized live evidence. See references/routing-selector.md. */
export function selectAssignment({
  task, candidates, capacity, preferences = {}, limits = {}, optimization, learningHome,
}) {
  if (!Number.isFinite(capacity.now)) throw new RangeError('Selection requires a clock');
  const policy = routingPolicy(preferences, capacity.now);
  if (limits.maxCost != null && (!nonnegative(limits.maxCost.amount) || !limits.maxCost.currency)) {
    throw new TypeError('Expected a nonnegative cost limit with a currency');
  }
  if (task.creditApproval != null && (typeof task.creditApproval !== 'object'
    || typeof task.creditApproval.routeId !== 'string' || !task.creditApproval.routeId)) {
    throw new TypeError('Expected a credit approval for one route');
  }
  const entries = candidates.map(candidate => ({ candidate, block: null, assessment: null }));
  const ids = candidates.map(candidate => candidate.routeId);
  if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) {
    throw new TypeError('Expected distinct nonempty route IDs');
  }
  let history = null;
  let eligibleRouteIds = [];
  function result(status, decisive, selection = null, resume = null) {
    return {
      status, strategy: policy.strategy, decisive, routeId: selection?.candidate.routeId ?? null,
      childHandle: status === 'continued' ? task.active.childHandle : null, history, resume, eligibleRouteIds,
      alternatives: entries.map(entry => {
        const comparison = selection && entry.rank && entry !== selection ? difference(selection, entry) : null;
        return {
          routeId: entry.candidate.routeId, modelRevision: entry.candidate.modelRevision ?? null,
          decision: entry.block ?? (comparison ? reason(comparison.code) : null),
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
      const resetAt = spent.length && spent.every(limit => limit.resetAt != null)
        ? Math.max(...spent.map(limit => limit.resetAt)) : null;
      route.block = reason('credits-need-approval', { resetAt });
      continue;
    }
    if (route.block) continue;
    route.assessment = capacityAssessment(route.candidate, capacity, limits, creditApproved(route.candidate, task));
    route.block = route.assessment.block;
  }
  const eligible = entries.filter(entry => !entry.block);
  if (!eligible.length) return result('held', unavailableReason(entries, policy, task));
  eligibleRouteIds = eligible.map(entry => entry.candidate.routeId);
  if (task.active) return result('continued', reason('cycle-owner'), eligible[0]);
  if (policy.strategy === 'manual' && (eligible.length !== 1 || !Object.keys(policy.pins).length)) {
    return result('held', reason('manual-selection-required'));
  }

  const modelRevisions = [...new Set(eligible.map(entry => entry.candidate.modelRevision)
    .filter(revision => revision != null))];
  if (modelRevisions.length > 1 && eligible.every(entry => entry.candidate.modelRevision != null)) {
    history = openLearningStore(learningHome).compare({ ...task, modelRevisions });
  }
  for (const entry of entries.filter(entry => entry.assessment)) entry.rank = ranking(entry, policy, history);
  eligible.sort((left, right) => difference(left, right)?.order ?? 0);
  eligibleRouteIds = eligible.map(entry => entry.candidate.routeId);
  const [winner, runnerUp] = eligible;
  const resume = reconsideration(optimization, entries, winner, task, policy.strategy, capacity.now);
  if (resume) return result('deferred', reason('opt-in-reset-recheck'), null, resume);
  const decisive = runnerUp ? reason(difference(winner, runnerUp).code)
    : reason(policy.strategy === 'manual' ? 'manual-pin' : 'only-eligible-route');
  return result('assigned', decisive, winner);
}
