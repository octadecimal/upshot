import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { capacityEvidence } from '../routing/capacity.mjs';
import { loadPlans } from '../plans/cli.mjs';
import { canonicalPath } from './registry.mjs';
import { buildSliceSnapshot } from './slice-browser.mjs';

const activeStates = new Set(['reserved', 'pending', 'started']);
const assignmentStates = new Set([...activeStates, 'completed', 'cancelled', 'failed']);
const ageLimit = 60 * 60_000;
const list = value => Array.isArray(value) ? value : [];
const text = value => typeof value === 'string' && value.trim() ? value : undefined;
const poolIds = value => list(value).filter(text);
const iso = value => Number.isFinite(value) && Math.abs(value) <= 8.64e15 ? new Date(value).toISOString() : null;

function keyed(records, key) {
  return new Map(list(records).filter(record => text(record?.[key])).map(record => [record[key], record]));
}

function safePlanSource(path) {
  if (canonicalPath(path) !== path) return false;
  for (const components of [['docs'], ['docs', 'plans']]) {
    if (!lstatSync(join(path, ...components)).isDirectory()) return false;
  }
  const files = [join(path, 'docs', 'plans.md'), ...readdirSync(join(path, 'docs', 'plans'))
    .filter(name => name.endsWith('.md')).map(name => join(path, 'docs', 'plans', name))];
  return files.every(file => {
    const stat = lstatSync(file);
    return stat.isFile() && stat.nlink === 1;
  });
}

function projectPlans(entry, githubRepo) {
  try {
    if (!safePlanSource(entry.path)) return null;
    const loaded = loadPlans(entry.path);
    if (loaded.error) return null;
    return buildSliceSnapshot(loaded, {
      project: entry.name,
      githubRepo: /^[\w-]+\/[\w.-]+$/.test(text(githubRepo) ?? '') ? githubRepo : undefined,
    });
  } catch {
    return null;
  }
}

function pendingDecision(input) {
  const title = text(input?.title);
  if (!title) return undefined;
  return { title, detail: text(input.detail), checklist: list(input.checklist).filter(text) };
}

function evidenceAt(value, now) {
  if (iso(value) === null || value > now) return 'unverified';
  return now - value >= ageLimit ? 'stale' : 'current';
}

function describeProject(entry, source, now) {
  const slices = projectPlans(entry, source?.githubRepo);
  const byRef = keyed(slices?.slices, 'ref');
  const details = keyed(source?.tasks, 'id');
  const candidates = keyed(source?.candidates, 'routeId');
  const reasons = keyed(source?.decisions, 'id');
  const records = list(source?.assignments);
  // The ledger is in attempt order. An old failed attempt no longer owns the task.
  const current = [...keyed(records, 'id').values()].filter(record => assignmentStates.has(record.state));
  const observedAt = iso(source?.observedAt);
  const projectEvidence = evidenceAt(source?.observedAt, now);
  const assignmentSource = !Array.isArray(source?.assignments) ? 'unavailable'
    : projectEvidence === 'stale' ? 'stale'
    : projectEvidence !== 'current' || source.assignmentsComplete === false
        || records.some(record => !text(record?.id) || !assignmentStates.has(record.state))
        ? 'partial' : 'available';
  const tasks = current.map(record => {
    const task = details.get(record.id) ?? record;
    const candidate = candidates.get(record.routeId);
    const reason = reasons.get(record.id);
    const slice = byRef.get(task?.sliceRef);
    const learning = text(task?.learning?.summary) ? {
      summary: task.learning.summary, detail: text(task.learning.detail),
    } : undefined;
    return {
      title: slice?.title ?? text(task?.title) ?? 'Assignment',
      sliceRef: slice?.ref,
      status: record.state,
      active: activeStates.has(record.state),
      activityEvidence: evidenceAt(record.observedAt ?? source.observedAt, now),
      assignmentObservedAt: iso(record.observedAt) ?? undefined,
      startedAt: iso(task?.startedAt),
      endedAt: iso(task?.endedAt),
      harness: text(candidate?.harness) ?? text(record.harness),
      model: text(record.actualModelId) ?? text(record.modelId),
      subscription: text(task?.subscription),
      role: record.kind === 'review' ? 'Review' : 'Implementation',
      rationale: text(task?.rationale) ?? (reason?.routeId === record.routeId ? text(reason?.reason?.code) : undefined),
      learning,
      poolIds: poolIds(record.poolIds),
    };
  });
  const progress = slices && {
    completed: slices.slices.filter(slice => slice.state === 'merged').length, total: slices.slices.length,
    inProgress: slices.slices.filter(slice => slice.state === 'in progress').length,
  };
  return {
    project: {
      id: entry.id, name: entry.name, tasks, progress,
      activeCount: {
        coverage: assignmentSource === 'available' ? 'complete' : 'incomplete',
        verified: tasks.filter(task => task.active && task.activityEvidence === 'current').length,
      },
      decision: pendingDecision(source?.decision),
      sources: { plans: !slices ? 'unavailable' : slices.problems.length ? 'partial' : 'available',
        assignments: assignmentSource, assignmentsObservedAt: observedAt },
      slices,
    },
    reservations: current.filter(record => activeStates.has(record.state)
      && evidenceAt(record.observedAt ?? source.observedAt, now) === 'current')
      .flatMap(record => list(record.reservations).filter(hold => text(hold?.id))),
    pools: poolIds(source?.poolIds),
  };
}

function joinCapacity(observed, projects, workspacePoolIds, now) {
  const inputs = { ...observed, now, reservations: [...list(observed?.reservations),
    ...projects.flatMap(project => project.reservations)] };
  const canonical = new Map();
  const pools = new Map();
  const names = keyed(observed?.pools, 'id');
  let status = observed ? 'available' : 'unavailable';
  const used = new Set([...poolIds(workspacePoolIds),
    ...projects.flatMap(({ project, pools }) => [...pools, ...project.tasks.flatMap(task => task.poolIds)])]);
  try {
    if (observed) {
      for (const id of used) {
        const limits = capacityEvidence({ ...inputs, poolIds: [id] });
        canonical.set(id, limits.map(limit => {
          const key = JSON.stringify([limit.poolId, limit.window]);
          pools.set(key, {
            id: key, groupId: limit.poolId, name: text(names.get(limit.poolId)?.name),
            window: text(limit.window), remaining: limit.remaining, unit: text(limit.unit),
            reserved: limit.reserved, available: limit.available,
            observedAt: iso(limit.observedAt), resetAt: iso(limit.resetAt), stale: limit.stale,
          });
          return key;
        }));
      }
      if ([...pools.values()].some(pool => pool.remaining === null)) status = 'partial';
    }
  } catch {
    canonical.clear();
    pools.clear();
    status = 'unavailable';
  }

  for (const id of used) {
    if (canonical.has(id)) continue;
    canonical.set(id, [id]);
    pools.set(id, { id, remaining: null });
  }
  for (const { project, pools } of projects) {
    project.poolIds = [...new Set([...pools, ...project.tasks.flatMap(task => task.poolIds)]
      .flatMap(id => canonical.get(id)))];
    for (const task of project.tasks) {
      const subscriptions = new Set(task.poolIds.map(id => text(names.get(id)?.subscription)).filter(Boolean));
      if (task.subscription === undefined && subscriptions.size === 1) [task.subscription] = subscriptions;
      task.poolIds = [...new Set(task.poolIds.flatMap(id => canonical.get(id)))];
    }
  }
  return { pools: [...pools.values()], capacitySource: status };
}

/** Project and capacity readers share one explicit refresh clock and one allowlist. */
export function buildDashboardSnapshot(entries, evidence, projectId, now = Date.now()) {
  const sources = keyed(evidence?.projects, 'id');
  const work = entries.map(entry => describeProject(entry, sources.get(entry.id), now));
  const capacity = joinCapacity(evidence?.capacity, work, evidence?.workspacePoolIds, now);
  const projects = work.map(item => item.project);
  const activeCount = {
    coverage: projects.length && projects.every(project => project.activeCount.coverage === 'complete')
      ? 'complete' : 'incomplete',
    verified: projects.reduce((sum, project) => sum + project.activeCount.verified, 0),
  };
  return { version: 1, observedAt: iso(now), projectId, projects, activeCount, ...capacity };
}
