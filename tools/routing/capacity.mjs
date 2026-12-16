const BALANCE_SOURCES = ['telemetry', 'estimate', 'user'];
const HOUR_MS = 3_600_000;

const limitKey = ({ poolId, window }) => JSON.stringify([poolId, window]);
const amount = value => Number.isFinite(value) && value >= 0;
const hasUnit = unit => typeof unit === 'string' && unit.length > 0;

function createCapacityContext({ now, maxAgeMs, pools, observations = [], reservations = [], usage = [] }) {
  if (!Number.isFinite(now) || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0) {
    throw new RangeError('Capacity requires a clock and a positive maximum evidence age');
  }
  const byId = new Map(pools.map(pool => [pool.id, pool]));
  if (byId.size !== pools.length) throw new Error('Duplicate capacity pool ID');

  function canonicalPool(poolId, path = new Set()) {
    if (path.has(poolId)) throw new Error('Cycle in shared capacity pools');
    const sharedPoolId = byId.get(poolId)?.sharedPoolId;
    if (sharedPoolId == null) return poolId;
    return canonicalPool(sharedPoolId, new Set([...path, poolId]));
  }

  function resolveLimits(poolIds) {
    const limits = new Map();
    const visited = new Set();
    function visit(poolId, path) {
      if (path.has(poolId)) throw new Error('Cycle in capacity pool relationships');
      if (visited.has(poolId)) return;
      const pool = byId.get(poolId);
      const nextPath = new Set([...path, poolId]);
      if (pool?.sharedPoolId != null) {
        visit(pool.sharedPoolId, nextPath);
      } else {
        const windows = pool?.windows?.length ? pool.windows : [null];
        for (const window of windows) {
          const limit = { poolId, window };
          limits.set(limitKey(limit), limit);
        }
      }
      if (pool?.parentPoolId != null) visit(pool.parentPoolId, nextPath);
      visited.add(poolId);
    }
    for (const poolId of poolIds) visit(poolId, new Set());
    return limits;
  }

  const canonicalRecord = record => ({ ...record, poolId: canonicalPool(record.poolId) });
  function index(records) {
    const groups = new Map();
    for (const record of records) {
      const canonical = canonicalRecord(record);
      const key = limitKey(canonical);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(canonical);
    }
    return groups;
  }

  const balances = index(observations);
  const holds = index(reservations);
  const measurements = index(usage);
  function currentLimit(limit) {
    const key = limitKey(limit);
    return readLimit(limit, {
      now, maxAgeMs, observations: balances.get(key) ?? [],
      reservations: holds.get(key) ?? [], usage: measurements.get(key) ?? [],
    });
  }
  return { resolveLimits, canonicalRecord, readLimit: currentLimit };
}

function datedObservations(observations, now) {
  return observations.filter(entry => Number.isFinite(entry.observedAt) && entry.observedAt <= now
    && (entry.resetAt == null || Number.isFinite(entry.resetAt) && entry.resetAt > entry.observedAt)
    && (entry.expiresAt == null || Number.isFinite(entry.expiresAt) && entry.expiresAt > entry.observedAt));
}

function chooseBalance(observations, now, maxAgeMs) {
  const dated = datedObservations(observations, now);
  const balances = dated.filter(entry => BALANCE_SOURCES.includes(entry.source)
    && amount(entry.remaining) && hasUnit(entry.unit))
    .sort((left, right) => BALANCE_SOURCES.indexOf(left.source) - BALANCE_SOURCES.indexOf(right.source)
      || right.observedAt - left.observedAt);
  const rejections = dated.filter(entry => entry.source === 'rejection')
    .sort((left, right) => right.observedAt - left.observedAt
      || (right.resetAt ?? Infinity) - (left.resetAt ?? Infinity));
  const latestRejection = rejections[0];
  const latestTelemetry = balances.find(entry => entry.source === 'telemetry');
  const confirmed = latestTelemetry?.observedAt > latestRejection?.observedAt;
  if (latestRejection && !confirmed && (latestRejection.resetAt == null || latestRejection.resetAt > now)) {
    return { ...latestRejection, remaining: 0 };
  }

  // The best known boundary supersedes older reports of when this window ends.
  const reportedReset = balances.find(entry => entry.source !== 'estimate' && entry.resetAt != null);
  const boundary = latestRejection?.resetAt != null
    && latestRejection.observedAt >= (reportedReset?.observedAt ?? -Infinity) ? latestRejection : reportedReset;
  const lastReset = boundary?.resetAt <= now ? boundary.resetAt : -Infinity;
  const fresh = balances.filter(entry => entry.observedAt >= lastReset
    && entry.observedAt >= (latestTelemetry?.observedAt ?? -Infinity)
    && entry.observedAt > (latestRejection?.observedAt ?? -Infinity)
    && now - entry.observedAt < maxAgeMs
    && (entry.resetAt == null || entry.resetAt > now)
    && (entry.expiresAt == null || entry.expiresAt > now));
  const best = fresh[0];
  if (best && fresh.some(entry => entry.source === best.source && entry.observedAt === best.observedAt
    && (entry.remaining !== best.remaining || entry.unit !== best.unit
      || (entry.resetAt ?? null) !== (best.resetAt ?? null)))) {
    return null;
  }
  return best ?? null;
}

function activeReservations(reservations, now) {
  const active = new Map();
  for (const entry of reservations) {
    if (!Number.isFinite(entry.expiresAt) || entry.expiresAt <= now) continue;
    const previous = active.get(entry.id);
    if (!entry.id || (previous && (previous.amount !== entry.amount || previous.unit !== entry.unit
      || previous.expiresAt !== entry.expiresAt))) {
      throw new Error('Active reservations require distinct IDs within each limit');
    }
    active.set(entry.id, entry);
  }
  return [...active.values()].map(({ id, amount, unit, expiresAt }) => ({ id, amount, unit, expiresAt }));
}

function recentBurnRate(usage, now, maxAgeMs, unit) {
  const measured = usage.filter(entry => hasUnit(entry.unit) && (unit == null || entry.unit === unit) && amount(entry.amount)
    && Number.isFinite(entry.startedAt) && entry.endedAt > entry.startedAt
    && entry.endedAt <= now && now - entry.startedAt < maxAgeMs)
    .sort((left, right) => right.endedAt - left.endedAt || right.startedAt - left.startedAt)[0];
  if (!measured) return null;
  const { amount: consumed, unit: measuredUnit, source, startedAt, endedAt } = measured;
  return { perHour: consumed / ((endedAt - startedAt) / HOUR_MS), unit: measuredUnit, source, startedAt, endedAt };
}

function readLimit(limit, { now, maxAgeMs, observations, reservations, usage }) {
  const balance = limit.window == null ? null : chooseBalance(observations, now, maxAgeMs);
  const unit = balance?.unit ?? null;
  const active = activeReservations(reservations, now);
  const reserved = active.every(entry => entry.unit === unit && amount(entry.amount))
    ? active.reduce((total, entry) => total + entry.amount, 0) : null;
  const remaining = balance?.remaining ?? null;
  let available = null;
  if (remaining === 0) available = 0;
  else if (remaining != null && reserved != null) available = Math.max(0, remaining - reserved);
  const resetAt = balance?.resetAt ?? null;
  return {
    ...limit, remaining, reserved, available, unit, resetAt,
    timeToResetMs: resetAt == null ? null : resetAt - now,
    status: available == null ? 'unknown' : available === 0 ? 'exhausted' : 'available',
    source: balance?.source ?? null, observedAt: balance?.observedAt ?? null,
    reservations: active,
    burnRate: recentBurnRate(usage, now, maxAgeMs, unit),
  };
}

/** Read each applicable quota window once. See references/routing-capacity.md. */
export function interpretCapacity({ poolIds, ...inputs }) {
  const context = createCapacityContext(inputs);
  const limits = [...context.resolveLimits(poolIds).values()].map(context.readLimit);
  const statuses = new Set(limits.map(limit => limit.status));
  const status = statuses.has('exhausted') ? 'exhausted'
    : limits.length === 0 || statuses.has('unknown') ? 'unknown' : 'available';
  return { status, limits };
}

/** Report expired evidence without treating it as usable capacity. */
export function capacityEvidence({ poolIds, ...inputs }) {
  const context = createCapacityContext(inputs);
  const { now, maxAgeMs } = inputs;
  const observations = datedObservations(inputs.observations ?? [], now)
    .filter(entry => entry.source === 'rejection'
      || BALANCE_SOURCES.includes(entry.source) && amount(entry.remaining) && hasUnit(entry.unit));
  const latestByLimit = new Map();
  for (const entry of observations) {
    const canonical = context.canonicalRecord(entry);
    const key = limitKey(canonical);
    if (entry.observedAt > (latestByLimit.get(key)?.observedAt ?? -Infinity)) latestByLimit.set(key, canonical);
  }
  return [...context.resolveLimits(poolIds).values()].map(limit => {
    const reading = context.readLimit(limit);
    const latest = latestByLimit.get(limitKey(limit));
    const stale = reading.observedAt == null && latest != null
      && (latest.resetAt <= now && latest.resetAt != null
        || latest.expiresAt <= now && latest.expiresAt != null
        || latest.source !== 'rejection' && now - latest.observedAt >= maxAgeMs);
    return stale ? { ...reading, stale, observedAt: latest.observedAt, resetAt: latest.resetAt ?? null }
      : { ...reading, stale: false };
  });
}

function sumEstimates(estimates) {
  const unit = estimates[0]?.unit;
  if (!hasUnit(unit) || estimates.some(entry => entry?.unit !== unit
    || !amount(entry.min) || !amount(entry.max) || entry.min > entry.max)) return null;
  const min = estimates.reduce((total, entry) => total + entry.min, 0);
  const max = estimates.reduce((total, entry) => total + entry.max, 0);
  return amount(max) ? { min, max, unit } : null;
}

function demandFit(limit, demand) {
  if (limit.available === 0 && demand?.max !== 0) return 'shortfall';
  if (limit.available == null || !demand || demand.unit !== limit.unit) return 'unknown';
  if (demand.min > limit.available) return 'shortfall';
  return demand.max <= limit.available ? 'fits' : 'uncertain';
}

/** Estimate the simultaneous demand of the supplied jobs, per pool and window. */
export function estimateBuild({ jobs, ...inputs }) {
  const context = createCapacityContext(inputs);
  const buildLimits = new Map();
  for (const job of jobs) {
    const jobLimits = context.resolveLimits(job.poolIds);
    if (jobLimits.size === 0) throw new Error('A build job must name its capacity pools');
    const estimates = new Map();
    for (const entry of job.estimates ?? []) {
      const key = limitKey(context.canonicalRecord(entry));
      const previous = estimates.get(key);
      if (previous && (previous.min !== entry.min || previous.max !== entry.max || previous.unit !== entry.unit)) {
        throw new Error('Conflicting estimates for the same job and limit');
      }
      estimates.set(key, entry);
    }
    for (const [key, limit] of jobLimits) {
      if (!buildLimits.has(key)) buildLimits.set(key, { limit, estimates: [] });
      buildLimits.get(key).estimates.push(estimates.get(key));
    }
  }
  const limits = [...buildLimits.values()].map(({ limit, estimates }) => {
    const capacity = context.readLimit(limit);
    const demand = sumEstimates(estimates);
    return { ...capacity, demand, fit: demandFit(capacity, demand) };
  });
  const statuses = new Set(limits.map(limit => limit.fit));
  const status = ['shortfall', 'unknown', 'uncertain'].find(value => statuses.has(value)) ?? 'fits';
  return { status, limits };
}
