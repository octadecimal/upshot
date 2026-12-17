import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { capacityEvidence } from '../routing/capacity.mjs';
import {
  mergeRoutingPreferences,
  parseRoutingPreferences,
  PROJECT_PREFERENCES_FILE,
} from '../routing/preferences.mjs';
import { PROFILES } from '../routing/profiles.mjs';
import { loadPlans } from '../plans/cli.mjs';
import {
  describePoolIdentity,
  displayPoolName,
  mergeCapacityEvidence,
  normalizePoolId,
} from './capacity-store.mjs';
import { canonicalPath } from './registry.mjs';
import { buildSliceSnapshot } from './slice-browser.mjs';

const activeStates = new Set(['reserved', 'pending', 'started']);
const assignmentStates = new Set([...activeStates, 'completed', 'cancelled', 'failed']);
const ageLimit = 60 * 60_000;
const MIN_LEARNING_SAMPLES = 10;
const WILSON_Z_95 = 1.96;
const list = value => Array.isArray(value) ? value : [];
const text = value => typeof value === 'string' && value.trim() ? value : undefined;
const poolIds = value => list(value).filter(text).map(normalizePoolId);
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

function extractLearning(source) {
  const summary = text(source?.summary);
  if (!summary) return undefined;
  const detail = text(source?.detail);
  return detail ? { summary, detail } : { summary };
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
    const learning = extractLearning(task?.learning) ?? extractLearning(record.learning);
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
      subscription: text(task?.subscription) ?? text(record.subscription),
      role: record.kind === 'review' ? 'Review' : 'Implementation',
      rationale: text(task?.rationale) ?? text(record.rationale)
        ?? (reason?.routeId === record.routeId ? text(reason?.reason?.code) : undefined),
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
  const mergedObserved = observed ? mergeCapacityEvidence(observed) : null;
  const projectHolds = projects.flatMap(project => project.reservations).map(hold => (
    typeof hold?.poolId === 'string' ? { ...hold, poolId: normalizePoolId(hold.poolId) } : hold
  ));
  const inputs = mergedObserved ? {
    ...mergedObserved,
    now,
    reservations: [...list(mergedObserved.reservations), ...projectHolds],
  } : null;
  const canonical = new Map();
  const pools = new Map();
  const names = keyed(mergedObserved?.pools, 'id');
  let status = mergedObserved ? 'available' : 'unavailable';
  const used = new Set([...poolIds(workspacePoolIds),
    ...projects.flatMap(({ project, pools }) => [...pools, ...project.tasks.flatMap(task => task.poolIds)])]);
  try {
    if (inputs) {
      for (const id of used) {
        const limits = capacityEvidence({ ...inputs, poolIds: [id] });
        canonical.set(id, limits.map(limit => {
          const key = JSON.stringify([limit.poolId, limit.window]);
          const identity = describePoolIdentity(limit.poolId);
          const poolMeta = names.get(limit.poolId);
          const resolvedName = displayPoolName(limit.poolId, poolMeta?.name);
          const resolvedSub = text(poolMeta?.subscription) ?? identity.subscription;
          pools.set(key, {
            id: key,
            groupId: limit.poolId,
            provider: identity.provider,
            name: resolvedName,
            ...(resolvedSub ? { subscription: resolvedSub } : {}),
            window: text(limit.window),
            remaining: limit.remaining,
            unit: text(limit.unit),
            reserved: limit.reserved,
            available: limit.available,
            observedAt: iso(limit.observedAt),
            resetAt: iso(limit.resetAt),
            stale: limit.stale,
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
    const identity = describePoolIdentity(id);
    pools.set(id, {
      id,
      groupId: id,
      provider: identity.provider,
      ...(identity.name ? { name: identity.name } : {}),
      ...(identity.subscription ? { subscription: identity.subscription } : {}),
      remaining: null,
    });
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

function wilsonInterval95(successes, samples) {
  if (samples === 0) return null;
  const proportion = successes / samples;
  const zSquaredOverN = (WILSON_Z_95 * WILSON_Z_95) / samples;
  const midpoint = proportion + zSquaredOverN / 2;
  const halfWidth = WILSON_Z_95 * Math.sqrt((proportion * (1 - proportion) + zSquaredOverN / 4) / samples);
  const denom = 1 + zSquaredOverN;
  return {
    lower: Math.max(0, (midpoint - halfWidth) / denom),
    upper: Math.min(1, (midpoint + halfWidth) / denom),
  };
}

/** Pure aggregator for local learning outcomes grouped by (role, taskClass, difficulty, host). */
export function summarizeLearningOutcomes(outcomes, { enabled = false, chosen = false } = {}) {
  const projectCounts = new Map();
  const groupMap = new Map();

  for (const entry of list(outcomes)) {
    if (!entry || typeof entry !== 'object') continue;
    const projectId = text(entry.projectId);
    if (projectId) projectCounts.set(projectId, (projectCounts.get(projectId) ?? 0) + 1);
    const host = text(entry.host) ?? null;
    const groupKey = JSON.stringify([entry.role, entry.taskClass, entry.difficulty, host]);
    let group = groupMap.get(groupKey);
    if (!group) {
      group = {
        role: entry.role,
        taskClass: entry.taskClass,
        difficulty: entry.difficulty,
        host,
        candidates: new Map(),
      };
      groupMap.set(groupKey, group);
    }
    let candidate = group.candidates.get(entry.modelRevision);
    if (!candidate) {
      candidate = {
        modelRevision: entry.modelRevision,
        samples: 0,
        firstPassAccepted: 0,
        cancellations: 0,
        infrastructureFailures: 0,
      };
      group.candidates.set(entry.modelRevision, candidate);
    }
    if (entry.result === 'cancelled') candidate.cancellations += 1;
    else if (entry.result === 'infrastructure-failure') candidate.infrastructureFailures += 1;
    else {
      candidate.samples += 1;
      if (entry.firstPassAccepted) candidate.firstPassAccepted += 1;
    }
  }

  const groups = [...groupMap.values()].map(group => {
    const candidates = [...group.candidates.values()].map(candidate => ({
      ...candidate,
      rate: candidate.samples > 0 ? candidate.firstPassAccepted / candidate.samples : null,
      interval: wilsonInterval95(candidate.firstPassAccepted, candidate.samples),
    })).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1)
      || b.samples - a.samples
      || String(a.modelRevision).localeCompare(String(b.modelRevision)));

    let preferredModelRevision = null;
    let reason;
    if (!enabled) {
      reason = 'disabled';
    } else if (candidates.length < 2) {
      reason = 'fewer-than-two-candidates';
    } else if (candidates.some(c => c.samples < MIN_LEARNING_SAMPLES)) {
      reason = 'insufficient-samples';
    } else {
      const winner = candidates.find(candidate => candidates.every(other =>
        candidate === other || candidate.interval.lower > other.interval.upper));
      if (winner) {
        preferredModelRevision = winner.modelRevision;
        reason = 'higher-first-pass-acceptance';
      } else {
        reason = 'overlapping-intervals';
      }
    }

    return {
      role: group.role,
      taskClass: group.taskClass,
      difficulty: group.difficulty,
      host: group.host,
      preferredModelRevision,
      reason,
      candidates,
    };
  }).sort((a, b) => String(a.role).localeCompare(String(b.role))
    || String(a.taskClass).localeCompare(String(b.taskClass))
    || String(a.difficulty).localeCompare(String(b.difficulty))
    || String(a.host ?? '').localeCompare(String(b.host ?? '')));

  const projectIds = [...projectCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([projectId, count]) => ({ projectId, count }));

  return {
    enabled: Boolean(enabled),
    chosen: Boolean(chosen),
    totalOutcomes: list(outcomes).length,
    minSamples: MIN_LEARNING_SAMPLES,
    projectIds,
    groups,
    error: null,
  };
}

async function readLearningInsights(home) {
  try {
    const { openLearningStore } = await import('../routing/learning.mjs');
    const state = openLearningStore(home).inspect();
    return summarizeLearningOutcomes(state.outcomes, { enabled: state.enabled, chosen: state.chosen });
  } catch (error) {
    return {
      enabled: false,
      chosen: false,
      totalOutcomes: 0,
      minSamples: MIN_LEARNING_SAMPLES,
      projectIds: [],
      groups: [],
      error: text(error?.message) ?? 'Could not read local learning store.',
    };
  }
}

function readSafeJsonFile(filePath, label) {
  const stat = lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat) return { present: false, raw: null, revision: null, error: null };
  if (!stat.isFile() || stat.nlink !== 1) {
    return {
      present: true,
      raw: null,
      revision: null,
      error: `Refused ${label}: symlinks and hardlinks are not allowed.`,
    };
  }
  const bytes = readFileSync(filePath);
  const revision = createHash('sha256').update(bytes).digest('hex');
  try {
    const raw = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
    return { present: true, raw, revision, error: null };
  } catch (error) {
    return { present: true, raw: null, revision, error: `${label}: ${error.message}` };
  }
}

function readRoutingInsights(entries, home, now) {
  let personal = null;
  let personalRaw = null;
  let personalRevision = null;
  let personalError = null;

  try {
    const personalDir = join(canonicalPath(home), '.upshot-routing');
    const dirStat = lstatSync(personalDir, { throwIfNoEntry: false });
    if (dirStat && !dirStat.isDirectory()) {
      personalError = 'Refused personal routing preferences directory: symlinks are not allowed.';
    } else if (dirStat) {
      const read = readSafeJsonFile(join(personalDir, 'preferences.json'), 'personal routing preferences');
      personalRevision = read.revision;
      personalRaw = read.raw;
      if (read.error) {
        personalError = read.error;
      } else if (read.present) {
        try {
          personal = parseRoutingPreferences(read.raw, 'personal');
        } catch (error) {
          personalError = error.message;
        }
      }
    }
  } catch (error) {
    personalError = text(error?.message) ?? 'Could not read personal routing preferences.';
  }

  const projects = list(entries).map(entry => {
    let project = null;
    let projectError = null;
    try {
      const rootStat = lstatSync(entry.path, { throwIfNoEntry: false });
      if (rootStat) {
        if (canonicalPath(entry.path) !== entry.path) {
          projectError = `Refused ${PROJECT_PREFERENCES_FILE}: project root path is not canonical.`;
        } else {
          const read = readSafeJsonFile(join(entry.path, PROJECT_PREFERENCES_FILE), PROJECT_PREFERENCES_FILE);
          if (read.error) {
            projectError = read.error;
          } else if (read.present) {
            try {
              project = parseRoutingPreferences(read.raw, 'project');
            } catch (error) {
              projectError = error.message;
            }
          }
        }
      }
    } catch (error) {
      projectError = text(error?.message) ?? `Could not read ${PROJECT_PREFERENCES_FILE}.`;
    }
    const effective = mergeRoutingPreferences({ personal, project, now });
    return {
      id: entry.id,
      name: entry.name,
      project,
      projectError,
      effective,
    };
  });

  return {
    personal,
    personalRaw,
    personalRevision,
    personalError,
    projects,
  };
}

/** Opt-in personal insights builder (lazy-loads learning store so plans commands avoid node:sqlite). */
export async function buildDashboardInsights(entries, home = homedir(), now = Date.now()) {
  const [learning, routing] = await Promise.all([
    readLearningInsights(home),
    Promise.resolve(readRoutingInsights(entries, home, now)),
  ]);
  return {
    learning,
    routing,
    profiles: PROFILES.map(row => ({ ...row })),
  };
}
