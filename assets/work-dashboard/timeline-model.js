import {
  inferProvider,
  isSessionTask,
  planToneColor,
  sliceToneColor,
  taskEvidence,
  taskIdentity,
} from './work-model.js';

export const TIMELINE_RANGES = Object.freeze(['30m', '2h', '6h', '24h', 'all']);
export const AD_HOC_PLAN_KEY = '__adhoc__';
export const MAX_ALL_RANGE_DAYS = 30;
export const MAX_ALL_RANGE_MS = MAX_ALL_RANGE_DAYS * 24 * 60 * 60_000;
export const MIN_BAR_WIDTH_PCT = 0.5;
export const BOTTLENECK_WAIT_MS = 15 * 60_000;

const RANGE_DURATIONS = Object.freeze({
  '30m': 30 * 60_000,
  '2h': 2 * 60 * 60_000,
  '6h': 6 * 60 * 60_000,
  '24h': 24 * 60 * 60_000,
});
const FALLBACK_WINDOW_MS = RANGE_DURATIONS['30m'];
const TERMINAL_STATUSES = new Set(['completed', 'cancelled', 'failed', 'done']);
const CLOSED_SLICE_STATES = new Set(['merged', 'not kept', 'superseded']);

const PHASE_PRIORITY = Object.freeze({
  review: 3,
  implementation: 2,
  failed: 1,
});

const PHASE_COLORS = Object.freeze({
  implementation: 'var(--mint)',
  review: 'var(--sky)',
  failed: 'var(--rose)',
  waiting: 'var(--amber)',
  merged: 'var(--merged)',
  'in-progress': 'var(--mint)',
});

function parseTimeMs(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string' && value.trim()) return Date.parse(value);
  return NaN;
}

/** Normalize a timeline range key to '30m' | '2h' | '6h' | '24h' | 'all'. */
export function normalizeTimelineRange(range) {
  const key = String(range || '').trim().toLowerCase();
  if (TIMELINE_RANGES.includes(key)) return key;
  return '30m';
}

/** Human-facing label for a normalized timeline range key. */
export function rangeButtonLabel(range) {
  const norm = normalizeTimelineRange(range);
  return norm === 'all' ? 'All' : norm;
}

/**
 * Canonicalize a plan filename ('alpha.md'), slug ('alpha'), or slice ref
 * ('alpha/1') into a single stable plan key ('alpha').
 */
export function normalizePlanKey(planIdOrRef) {
  if (typeof planIdOrRef !== 'string') return '';
  const trimmed = planIdOrRef.trim();
  if (!trimmed) return '';
  const slashIdx = trimmed.indexOf('/');
  const head = slashIdx >= 0 ? trimmed.slice(0, slashIdx) : trimmed;
  return head.replace(/\.md$/i, '').trim();
}

/** Determine whether a task is active and verified current (pinned at top). */
export function isTimelineTaskActive(task, evidence) {
  if (!task || typeof task !== 'object') return false;
  if (evidence !== 'current') return false;
  if (task.active === false) return false;
  const status = String(task.status || '').trim().toLowerCase();
  return !TERMINAL_STATUSES.has(status);
}

/** Return true when a plan is complete by explicit state or all active slices merged. */
export function isPlanComplete(plan, planSlices = []) {
  const state = String(plan?.state || '').trim().toLowerCase();
  if (state === 'complete') return true;
  if (state === 'superseded') return false;
  const slices = Array.isArray(planSlices) ? planSlices : [];
  const merged = slices.filter(slice => slice?.state === 'merged');
  if (!merged.length) return false;
  const activeOrMerged = slices.filter(slice => slice?.state !== 'not kept' && slice?.state !== 'superseded');
  return activeOrMerged.length === merged.length;
}

/** Format a non-negative duration in milliseconds into a compact human label. */
export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const totalMinutes = Math.floor(ms / 60_000);
  if (totalMinutes < 1) return '< 1m';
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

/** Filter tasks by canonicalized plan key of task.sliceRef, counting hidden unlinked tasks and ad-hoc sessions. */
export function filterTasksByPlan(tasks, planFilter) {
  const list = Array.isArray(tasks) ? tasks : [];
  if (!planFilter || planFilter === 'all') {
    return { visible: [...list], hiddenUnlinked: 0, hiddenSessions: 0 };
  }
  const targetKey = normalizePlanKey(planFilter);
  const visible = [];
  let hiddenUnlinked = 0;
  let hiddenSessions = 0;
  for (const task of list) {
    const session = isSessionTask(task);
    if (session || !task?.sliceRef) {
      hiddenUnlinked += 1;
      if (session) hiddenSessions += 1;
      continue;
    }
    const planKey = normalizePlanKey(task.sliceRef);
    if (targetKey && planKey === targetKey) visible.push(task);
  }
  return { visible, hiddenUnlinked, hiddenSessions };
}

/** Partition tasks into active current (most recent first) and history (collapsed below). */
export function partitionTimelineTasks(tasks, project, allTasks = tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const fullList = Array.isArray(allTasks) ? allTasks : list;
  const assignmentsObservedAt = project?.sources?.assignmentsObservedAt;
  const active = [];
  const history = [];

  for (let i = 0; i < list.length; i += 1) {
    const task = list[i];
    const origIndex = fullList === list ? i : fullList.indexOf(task);
    const id = taskIdentity(task, origIndex >= 0 ? origIndex : i);
    const evidence = taskEvidence(task, project ?? {});
    const taskObservedAt = task?.assignmentObservedAt ?? assignmentsObservedAt;
    const isActive = isTimelineTaskActive(task, evidence);
    const startMs = parseTimeMs(task?.startedAt);
    const endMs = parseTimeMs(task?.endedAt);
    const obsMs = parseTimeMs(taskObservedAt);
    const sortMs = isActive
      ? (Number.isFinite(startMs) ? startMs : Number.isFinite(obsMs) ? obsMs : -Infinity)
      : (Number.isFinite(endMs) ? endMs : Number.isFinite(startMs) ? startMs : Number.isFinite(obsMs) ? obsMs : -Infinity);

    const entry = {
      task,
      id,
      evidence,
      taskObservedAt,
      active: isActive,
      sortMs,
      index: origIndex >= 0 ? origIndex : i,
    };
    if (isActive) active.push(entry);
    else history.push(entry);
  }

  const byRecency = (a, b) => (b.sortMs - a.sortMs) || (a.index - b.index);
  active.sort(byRecency);
  history.sort(byRecency);
  return { active, history };
}

/**
 * Shared verified interval resolver matching computeBarGeometry rules:
 * requires valid startedAt; ends at endedAt if >= startedAt, else observedAt
 * for evidence === 'current', taskObservedAt for 'stale', or omitted for 'unverified'.
 */
export function resolveTaskInterval(task, project, observedAt) {
  if (!task || typeof task !== 'object') return null;
  const startMs = parseTimeMs(task.startedAt);
  if (!Number.isFinite(startMs)) return null;

  const evidence = taskEvidence(task, project ?? {});
  const taskObservedAt = task.assignmentObservedAt ?? project?.sources?.assignmentsObservedAt;
  const inferredEnd = evidence === 'stale'
    ? taskObservedAt
    : evidence === 'unverified'
      ? null
      : observedAt;
  const rawEnd = parseTimeMs(task.endedAt ?? inferredEnd);
  if (!Number.isFinite(rawEnd) || rawEnd < startMs) return null;

  const status = String(task.status || '').trim().toLowerCase();
  const isTerminal = TERMINAL_STATUSES.has(status) || task.active === false;
  const active = isTimelineTaskActive(task, evidence);
  return {
    startMs,
    endMs: rawEnd,
    evidence,
    status,
    active,
    isTerminal,
    ongoing: task.endedAt == null && active,
    taskObservedAt,
    task,
  };
}

/**
 * Compute clipped bar percentage geometry for an arbitrary [startMs, endMs] span
 * within rangeInfo, enforcing MIN_BAR_WIDTH_PCT while clamping inside [0, 100].
 */
export function computeSpanGeometry(startMs, endMs, rangeInfo) {
  if (
    !rangeInfo?.validAxis
    || !Number.isFinite(rangeInfo.startMs)
    || !Number.isFinite(rangeInfo.endMs)
    || !(rangeInfo.durationMs > 0)
    || !Number.isFinite(startMs)
    || !Number.isFinite(endMs)
    || endMs < startMs
  ) {
    return null;
  }
  const clippedStart = Math.max(rangeInfo.startMs, startMs);
  const clippedEnd = Math.min(rangeInfo.endMs, endMs);
  const isInstantInside = endMs === startMs && startMs >= rangeInfo.startMs && startMs < rangeInfo.endMs;
  if (!(clippedEnd > clippedStart) && !isInstantInside) return null;

  const rawLeft = (100 * (clippedStart - rangeInfo.startMs)) / rangeInfo.durationMs;
  const rawWidth = (100 * (clippedEnd - clippedStart)) / rangeInfo.durationMs;
  const width = Math.max(MIN_BAR_WIDTH_PCT, rawWidth);
  const left = Math.min(100 - width, Math.max(0, rawLeft));
  return {
    left,
    width,
    clippedLeft: startMs < rangeInfo.startMs,
    clippedRight: endMs > rangeInfo.endMs,
    minWidthApplied: rawWidth < MIN_BAR_WIDTH_PCT,
  };
}

/** Project a point-in-time timestamp onto [0, 100] percent within rangeInfo. */
export function computePointPosition(atMs, rangeInfo) {
  if (
    !rangeInfo?.validAxis
    || !Number.isFinite(rangeInfo.startMs)
    || !Number.isFinite(rangeInfo.endMs)
    || !(rangeInfo.durationMs > 0)
    || !Number.isFinite(atMs)
  ) {
    return null;
  }
  const inside = atMs >= rangeInfo.startMs && atMs <= rangeInfo.endMs;
  const pct = (100 * (atMs - rangeInfo.startMs)) / rangeInfo.durationMs;
  return { pct: Math.min(100, Math.max(0, pct)), rawPct: pct, inside };
}

/**
 * Compute clipped bar percentage geometry within rangeInfo, enforcing minimum
 * visible width (0.5%) while preserving unverified/stale termination rules.
 */
export function computeBarGeometry(
  task,
  rangeInfo,
  { observedAt, evidence = task?.activityEvidence, assignmentsObservedAt } = {},
) {
  if (!task || typeof task !== 'object') return null;
  const resolved = resolveTaskInterval(
    evidence !== undefined && evidence !== task.activityEvidence
      ? { ...task, activityEvidence: evidence }
      : task,
    assignmentsObservedAt !== undefined
      ? { sources: { assignmentsObservedAt } }
      : {},
    observedAt,
  );
  if (!resolved) return null;
  return computeSpanGeometry(resolved.startMs, resolved.endMs, rangeInfo);
}

/**
 * Collect verified task intervals for concurrency/sparkline analysis, respecting
 * planFilter and showMerged, independent of accordion collapse state.
 */
export function collectConcurrencyIntervals(
  project,
  { planFilter = 'all', showMerged = true, observedAt } = {},
) {
  const tasks = Array.isArray(project?.tasks) ? project.tasks : [];
  if (!tasks.length) return [];

  const slices = Array.isArray(project?.slices?.slices) ? project.slices.slices : [];
  const plans = Array.isArray(project?.slices?.plans) ? project.slices.plans : [];
  const sliceByRef = new Map(slices.filter(s => s?.ref).map(s => [s.ref, s]));

  const slicesByPlanKey = new Map();
  for (const slice of slices) {
    const key = normalizePlanKey(slice?.plan || slice?.ref);
    if (!key) continue;
    if (!slicesByPlanKey.has(key)) slicesByPlanKey.set(key, []);
    slicesByPlanKey.get(key).push(slice);
  }
  const completePlanKeys = new Set();
  for (const plan of plans) {
    const key = normalizePlanKey(plan?.name);
    if (!key) continue;
    if (isPlanComplete(plan, slicesByPlanKey.get(key) ?? [])) {
      completePlanKeys.add(key);
    }
  }

  const isFiltered = Boolean(planFilter && planFilter !== 'all');
  const targetPlanKey = isFiltered ? normalizePlanKey(planFilter) : '';
  const intervals = [];

  for (let i = 0; i < tasks.length; i += 1) {
    const task = tasks[i];
    const session = isSessionTask(task);
    const planKey = !session && task?.sliceRef ? normalizePlanKey(task.sliceRef) : '';

    if (isFiltered) {
      if (session || !planKey || planKey !== targetPlanKey) continue;
    }

    if (!showMerged && !session && task?.sliceRef) {
      const slice = sliceByRef.get(task.sliceRef);
      if (slice?.state === 'merged' || (planKey && completePlanKeys.has(planKey))) {
        continue;
      }
    }

    const resolved = resolveTaskInterval(task, project, observedAt);
    if (!resolved) continue;
    // Exclude all unverified tasks (including completed/failed/cancelled) per spec.
    if (resolved.evidence === 'unverified') {
      continue;
    }

    intervals.push({
      startMs: resolved.startMs,
      endMs: resolved.endMs,
      id: taskIdentity(task, i),
      kind: session ? 'session' : 'task',
      sliceRef: session ? null : (task.sliceRef ?? null),
      planKey: planKey || null,
      status: resolved.status || 'unknown',
      evidence: resolved.evidence,
    });
  }

  intervals.sort((a, b) => (a.startMs - b.startMs) || (a.endMs - b.endMs));
  return intervals;
}

function classifyTaskPhase(task, status) {
  if (status === 'failed' || status === 'cancelled') return 'failed';
  if (String(task?.role || '').toLowerCase().includes('review')) return 'review';
  return 'implementation';
}

function resolveMergePr(slice) {
  if (slice?.state !== 'merged') return null;
  if (Number.isInteger(slice?.mergePr) && slice.mergePr > 0) return slice.mergePr;
  if (slice?.mergePr === null) return null;
  const prs = Array.isArray(slice?.prs) ? slice.prs : [];
  let best = null;
  for (const pr of prs) {
    const num = typeof pr === 'number' ? pr : pr?.number;
    if (Number.isInteger(num) && num > 0 && (best === null || num > best)) {
      best = num;
    }
  }
  return best;
}

function hasCurrentAssignmentEvidence(project, completedTasks) {
  const source = project?.sources?.assignments;
  if (source === 'stale' || source === 'unavailable') return false;
  const latestTask = completedTasks[completedTasks.length - 1];
  if (!latestTask) return false;
  if (source === 'available') {
    return taskEvidence(latestTask, project) === 'current';
  }
  if (source === 'partial') {
    return taskEvidence(latestTask, project) === 'current';
  }
  // Absent project assignment source: require explicit task-level 'current' evidence.
  return latestTask.activityEvidence === 'current';
}

/**
 * Compute deterministic multi-segment phase bars, waiting/bottleneck tails,
 * and merge-cap/PR metadata for one slice from non-session linked tasks.
 */
export function computeSliceSegments(slice, linkedTasks, { project, observedAt } = {}) {
  const rawList = Array.isArray(linkedTasks) ? linkedTasks : [];
  const sliceRef = slice?.ref ?? null;
  const nonSessionTasks = rawList.filter(task => {
    if (!task || typeof task !== 'object' || isSessionTask(task)) return false;
    if (sliceRef && task.sliceRef && task.sliceRef !== sliceRef) return false;
    return true;
  });

  const isMerged = slice?.state === 'merged';
  const mergedAtMs = isMerged ? parseTimeMs(slice?.mergedAt) : NaN;
  const hasVerifiedMergedAt = isMerged && Number.isFinite(mergedAtMs);
  const sliceStartMs = parseTimeMs(slice?.startedAt);
  const sliceAuthorizedMs = parseTimeMs(slice?.authorizedAt);
  const observedMs = parseTimeMs(observedAt);
  const mergePr = resolveMergePr(slice);

  const rawIntervals = [];
  const completedEntries = [];
  const failedEntries = [];
  const activeCandidates = [];

  for (let i = 0; i < nonSessionTasks.length; i += 1) {
    const task = nonSessionTasks[i];
    const status = String(task.status || '').trim().toLowerCase();
    const evidence = taskEvidence(task, project ?? {});
    const isTerminal = TERMINAL_STATUSES.has(status) || task.active === false;
    const resolved = resolveTaskInterval(task, project, observedAt);

    if (!isTerminal) {
      activeCandidates.push({
        task,
        evidence,
        active: isTimelineTaskActive(task, evidence),
        startMs: parseTimeMs(task.startedAt),
        endMs: resolved?.endMs ?? NaN,
      });
    } else if (status === 'failed' || status === 'cancelled') {
      // Record terminal failures even when startedAt is missing/null so they still block waiting tails.
      const failStartMs = parseTimeMs(task.startedAt);
      const failEndMs = parseTimeMs(task.endedAt ?? resolved?.endMs);
      if (!(hasVerifiedMergedAt && Number.isFinite(failStartMs) && failStartMs >= mergedAtMs)) {
        const clampedEndMs = hasVerifiedMergedAt && Number.isFinite(failEndMs) && failEndMs > mergedAtMs
          ? mergedAtMs
          : failEndMs;
        failedEntries.push({ task, startMs: failStartMs, endMs: clampedEndMs });
      }
    }

    if (!resolved) continue;

    let startMs = resolved.startMs;
    let endMs = resolved.endMs;
    if (hasVerifiedMergedAt) {
      if (startMs >= mergedAtMs) continue;
      if (endMs > mergedAtMs) endMs = mergedAtMs;
    }

    const phase = classifyTaskPhase(task, status);
    if (status === 'completed' || status === 'done') {
      const explicitEndMs = parseTimeMs(task.endedAt);
      const hasVerifiedEndedAt = Number.isFinite(explicitEndMs) && explicitEndMs >= resolved.startMs;
      completedEntries.push({ task, startMs, endMs, evidence, hasVerifiedEndedAt });
    }

    if (endMs > startMs) {
      rawIntervals.push({
        phase,
        priority: PHASE_PRIORITY[phase] ?? 1,
        startMs,
        endMs,
        ongoing: Boolean(resolved.ongoing),
        model: typeof task.model === 'string' && task.model.trim() ? task.model.trim() : null,
        provider: inferProvider(task),
        id: taskIdentity(task, i),
      });
    }
  }

  // Sweep-line deterministic overlap resolution: review > implementation > failed.
  const segments = [];
  let activeWorkMs = 0;
  const phaseDurations = { implementation: 0, review: 0, failed: 0, waiting: 0 };

  if (rawIntervals.length > 0) {
    const pointSet = new Set();
    for (const iv of rawIntervals) {
      pointSet.add(iv.startMs);
      pointSet.add(iv.endMs);
    }
    const points = [...pointSet].sort((a, b) => a - b);

    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      if (!(b > a)) continue;
      const covering = rawIntervals.filter(iv => iv.startMs <= a && iv.endMs >= b);
      if (!covering.length) continue;

      let winner = covering[0];
      let hasNonFailed = false;
      for (const iv of covering) {
        if (iv.phase !== 'failed') hasNonFailed = true;
        if (iv.priority > winner.priority || (iv.priority === winner.priority && iv.startMs > winner.startMs)) {
          winner = iv;
        }
      }

      const span = b - a;
      if (hasNonFailed) activeWorkMs += span;
      phaseDurations[winner.phase] = (phaseDurations[winner.phase] ?? 0) + span;
      const isOngoing = covering.some(iv => iv.ongoing && iv.phase === winner.phase);

      const prev = segments[segments.length - 1];
      if (prev && prev.phase === winner.phase && Boolean(prev.ongoing) === isOngoing && prev.endMs === a) {
        prev.endMs = b;
        if (winner.model && !prev.models.includes(winner.model)) prev.models.push(winner.model);
        if (!prev.taskIds.includes(winner.id)) prev.taskIds.push(winner.id);
        const lastRun = prev.modelRuns[prev.modelRuns.length - 1];
        if (lastRun && lastRun.endMs === a && lastRun.model === winner.model && lastRun.provider === winner.provider) {
          lastRun.endMs = b;
          if (!lastRun.taskIds.includes(winner.id)) lastRun.taskIds.push(winner.id);
        } else {
          prev.modelRuns.push({
            startMs: a,
            endMs: b,
            model: winner.model,
            provider: winner.provider,
            taskIds: [winner.id],
          });
        }
      } else {
        segments.push({
          phase: winner.phase,
          startMs: a,
          endMs: b,
          ongoing: isOngoing,
          color: PHASE_COLORS[winner.phase] ?? 'var(--mint)',
          model: winner.model,
          provider: winner.provider,
          models: winner.model ? [winner.model] : [],
          modelRuns: [{
            startMs: a,
            endMs: b,
            model: winner.model,
            provider: winner.provider,
            taskIds: [winner.id],
          }],
          taskIds: [winner.id],
        });
      }
    }
  }

  // Verified waiting / bottleneck tail.
  let waitingMs = 0;
  let isBottleneck = false;
  if (completedEntries.length > 0) {
    completedEntries.sort((a, b) => a.endMs - b.endMs);
    const latestCompleted = completedEntries[completedEntries.length - 1];
    const lastCompletedEndMs = latestCompleted.endMs;
    const latestCompletedEntries = completedEntries.filter(entry => entry.endMs === lastCompletedEndMs);

    const hasFailedStopAtOrAfter = failedEntries.some(entry => {
      const hasStart = Number.isFinite(entry.startMs);
      const hasEnd = Number.isFinite(entry.endMs);
      if (!hasStart && !hasEnd) return true;
      const latestMs = Math.max(hasStart ? entry.startMs : -Infinity, hasEnd ? entry.endMs : -Infinity);
      return latestMs >= lastCompletedEndMs;
    });
    const hasActiveAfter = activeCandidates.some(cand => {
      if (cand.active && (!Number.isFinite(cand.endMs) || cand.endMs > lastCompletedEndMs)) return true;
      if (Number.isFinite(cand.endMs) && cand.endMs > lastCompletedEndMs) return true;
      if (Number.isFinite(cand.startMs) && cand.startMs >= lastCompletedEndMs) return true;
      return false;
    });
    const hasUnverifiedOrStaleActive = activeCandidates.some(cand => cand.evidence !== 'current');
    const latestCompletedVerified = latestCompletedEntries.every(
      entry => entry.hasVerifiedEndedAt && hasCurrentAssignmentEvidence(project, [entry.task]),
    );

    if (!hasFailedStopAtOrAfter && !hasActiveAfter && !hasUnverifiedOrStaleActive && latestCompletedVerified) {
      let waitEndMs = NaN;
      if (isMerged) {
        if (hasVerifiedMergedAt && mergedAtMs > lastCompletedEndMs) {
          waitEndMs = mergedAtMs;
        }
      } else if (
        !CLOSED_SLICE_STATES.has(slice?.state)
        && slice?.state !== 'proposed'
        && Number.isFinite(observedMs)
        && observedMs > lastCompletedEndMs
      ) {
        waitEndMs = observedMs;
      }

      if (Number.isFinite(waitEndMs) && waitEndMs > lastCompletedEndMs) {
        waitingMs = waitEndMs - lastCompletedEndMs;
        phaseDurations.waiting = waitingMs;
        segments.push({
          phase: 'waiting',
          startMs: lastCompletedEndMs,
          endMs: waitEndMs,
          color: PHASE_COLORS.waiting,
          model: null,
          provider: null,
          models: [],
          modelRuns: [],
          taskIds: [],
        });
        isBottleneck = waitingMs >= BOTTLENECK_WAIT_MS || (activeWorkMs > 0 && waitingMs > activeWorkMs);
      }
    }
  }

  const isInProgress = slice?.state === 'in progress';
  let mode = 'empty';
  let mergeCapAtMs = null;
  let untimedMerged = false;

  if (isMerged) {
    if (segments.length > 0) {
      mode = 'segments';
      mergeCapAtMs = hasVerifiedMergedAt ? mergedAtMs : null;
      untimedMerged = !hasVerifiedMergedAt;
    } else if (hasVerifiedMergedAt && Number.isFinite(sliceStartMs) && sliceStartMs < mergedAtMs) {
      mode = 'merged-span';
      segments.push({
        phase: 'merged',
        startMs: sliceStartMs,
        endMs: mergedAtMs,
        color: PHASE_COLORS.merged,
        model: null,
        provider: null,
        models: [],
        modelRuns: [],
        taskIds: [],
      });
      mergeCapAtMs = mergedAtMs;
    } else if (hasVerifiedMergedAt) {
      mode = 'merge-point';
      mergeCapAtMs = mergedAtMs;
    } else {
      mode = 'untimed-merged';
      untimedMerged = true;
    }
  } else if (segments.length > 0) {
    mode = 'segments';
  } else if (
    isInProgress
    && Number.isFinite(sliceStartMs)
    && Number.isFinite(observedMs)
    && sliceStartMs < observedMs
  ) {
    mode = 'in-progress-span';
    segments.push({
      phase: 'in-progress',
      startMs: sliceStartMs,
      endMs: observedMs,
      ongoing: true,
      color: PHASE_COLORS['in-progress'],
      model: null,
      provider: null,
      models: [],
      modelRuns: [],
      taskIds: [],
    });
  }

  const startCandidates = [
    ...segments.map(s => s.startMs),
    ...(Number.isFinite(mergeCapAtMs) ? [mergeCapAtMs] : []),
    ...(Number.isFinite(sliceStartMs) ? [sliceStartMs] : []),
    ...(Number.isFinite(sliceAuthorizedMs) ? [sliceAuthorizedMs] : []),
  ];
  const endCandidates = [
    ...segments.map(s => s.endMs),
    ...(Number.isFinite(mergeCapAtMs) ? [mergeCapAtMs] : []),
  ];

  return {
    segments,
    activeWorkMs,
    waitingMs,
    isBottleneck,
    isMerged,
    mergeCapAtMs,
    mergePr,
    untimedMerged,
    mode,
    phaseDurations,
    startMs: startCandidates.length ? Math.min(...startCandidates) : null,
    endMs: endCandidates.length ? Math.max(...endCandidates) : null,
  };
}

/**
 * Compute full-span plan rollup bar geometry, status tone, and completion metadata.
 * Never fabricates a plan-level PR #N.
 */
export function computePlanRollup(plan, planSlices, linkedTasks, { project, observedAt } = {}) {
  const slices = Array.isArray(planSlices) ? planSlices : [];
  const tasks = (Array.isArray(linkedTasks) ? linkedTasks : []).filter(t => t && !isSessionTask(t));
  const total = slices.length;
  const merged = slices.filter(s => s?.state === 'merged').length;
  const inProgress = slices.filter(s => s?.state === 'in progress').length;
  const authorized = slices.filter(s => s?.state === 'authorized').length;
  const complete = isPlanComplete(plan, slices);
  const stateLower = String(plan?.state || '').trim().toLowerCase();
  const observedMs = parseTimeMs(observedAt);

  let hasActiveTasks = false;
  const taskStarts = [];
  const taskEnds = [];
  for (const task of tasks) {
    const resolved = resolveTaskInterval(task, project, observedAt);
    if (resolved) {
      taskStarts.push(resolved.startMs);
      taskEnds.push(resolved.endMs);
      if (resolved.active) hasActiveTasks = true;
    } else if (isTimelineTaskActive(task, taskEvidence(task, project ?? {}))) {
      hasActiveTasks = true;
    }
  }

  let status = 'idle';
  let color = planToneColor(plan, slices);
  if (complete) {
    status = 'complete';
    color = 'var(--merged)';
  } else if (stateLower === 'superseded') {
    status = 'superseded';
    color = 'var(--dim)';
  } else if (hasActiveTasks || inProgress > 0 || stateLower === 'active') {
    status = 'active';
    color = 'var(--mint)';
  } else {
    status = 'idle';
    color = 'var(--dim)';
  }

  const startCandidates = [
    parseTimeMs(plan?.startedAt),
    ...slices.map(s => parseTimeMs(s?.startedAt)),
    ...slices.map(s => parseTimeMs(s?.authorizedAt)),
    ...taskStarts,
  ].filter(Number.isFinite);

  let startMs = startCandidates.length ? Math.min(...startCandidates) : null;
  let endMs = null;
  let completionCapAtMs = null;

  if (complete) {
    let completedMs = parseTimeMs(plan?.completedAt);
    // Only infer from slice mergedAt when completedAt was omitted (not explicitly null).
    if (!Number.isFinite(completedMs) && plan?.completedAt === undefined && merged > 0) {
      const mergedDates = slices
        .filter(s => s?.state === 'merged')
        .map(s => parseTimeMs(s?.mergedAt));
      if (mergedDates.every(Number.isFinite)) {
        completedMs = Math.max(...mergedDates);
      }
    }
    if (Number.isFinite(completedMs)) {
      endMs = completedMs;
      completionCapAtMs = completedMs;
      if (startMs !== null && startMs > endMs) {
        startMs = endMs;
      }
    }
  } else {
    const endCandidates = [
      ...taskEnds,
      ...slices.map(s => parseTimeMs(s?.mergedAt)),
    ].filter(Number.isFinite);
    if ((hasActiveTasks || inProgress > 0) && Number.isFinite(observedMs)) {
      if (startMs === null || observedMs >= startMs) {
        endCandidates.push(observedMs);
      }
    }
    if (endCandidates.length) {
      endMs = Math.max(...endCandidates);
      if (startMs !== null && endMs < startMs) endMs = startMs;
    } else if (startMs !== null && Number.isFinite(observedMs) && observedMs >= startMs && status === 'active') {
      endMs = observedMs;
    }
  }

  const pillLabel = complete
    ? (total > 0 ? `Complete · ${merged}/${total} merged` : 'Complete')
    : (total > 0 ? `${merged}/${total} merged` : (stateLower ? stateLower.charAt(0).toUpperCase() + stateLower.slice(1) : 'Proposed'));

  return {
    complete,
    status,
    color,
    total,
    merged,
    inProgress,
    authorized,
    hasActiveTasks,
    startMs,
    endMs,
    completionCapAtMs,
    untimedComplete: complete && !Number.isFinite(completionCapAtMs),
    pillLabel,
  };
}

/**
 * Compute rollup span, counts, and status tone for the collapsible Ad-Hoc group.
 */
export function computeAdHocRollup(adHocEntries, { project, observedAt } = {}) {
  const entries = Array.isArray(adHocEntries) ? adHocEntries : [];
  const observedMs = parseTimeMs(observedAt);
  let sessionCount = 0;
  let unlinkedCount = 0;
  let activeCount = 0;
  const taskStarts = [];
  const taskEnds = [];

  for (const item of entries) {
    const task = item?.task;
    if (!task) continue;
    if (isSessionTask(task)) sessionCount += 1;
    else unlinkedCount += 1;
    if (item.active) activeCount += 1;
    const resolved = resolveTaskInterval(task, project, observedAt);
    if (resolved) {
      taskStarts.push(resolved.startMs);
      taskEnds.push(resolved.endMs);
    }
  }

  const hasActiveTasks = activeCount > 0;
  const startMs = taskStarts.length ? Math.min(...taskStarts) : null;
  const endCandidates = [...taskEnds];
  if (hasActiveTasks && Number.isFinite(observedMs) && (startMs === null || observedMs >= startMs)) {
    endCandidates.push(observedMs);
  }
  let endMs = endCandidates.length ? Math.max(...endCandidates) : null;
  if (startMs !== null && endMs !== null && endMs < startMs) endMs = startMs;

  const status = hasActiveTasks ? 'active' : 'idle';
  const color = hasActiveTasks
    ? (sessionCount > 0 ? 'var(--violet)' : 'var(--mint)')
    : 'var(--dim)';
  const barColor = sessionCount > 0
    ? 'var(--violet)'
    : (hasActiveTasks ? 'var(--mint)' : 'var(--dim)');

  return {
    total: entries.length,
    sessionCount,
    unlinkedCount,
    activeCount,
    hasActiveTasks,
    status,
    color,
    barColor,
    startMs,
    endMs,
    pillLabel: hasActiveTasks ? 'Active' : 'Idle',
  };
}

/**
 * Compute the timeline window [startMs, endMs] for 30m, 2h, 6h, 24h, or All,
 * incorporating optional plan/slice lifecycle timestamps, customRange zoom, and nowMs.
 */
export function computeTimelineRange(tasks, observedAt, rangeKey = '30m', options = {}) {
  const range = normalizeTimelineRange(rangeKey);
  const obsMs = parseTimeMs(observedAt);
  const optNowMs = parseTimeMs(options?.nowMs);
  const effectiveEndMs = Number.isFinite(obsMs)
    ? (Number.isFinite(optNowMs) ? Math.max(obsMs, optNowMs) : obsMs)
    : (Number.isFinite(optNowMs) ? optNowMs : NaN);

  const customRange = options?.customRange;
  if (
    customRange
    && typeof customRange === 'object'
    && Number.isFinite(customRange.startMs)
    && Number.isFinite(customRange.endMs)
    && customRange.endMs > customRange.startMs
  ) {
    return {
      range,
      label: 'Zoomed',
      validAxis: true,
      startMs: customRange.startMs,
      endMs: customRange.endMs,
      durationMs: customRange.endMs - customRange.startMs,
      observedMs: Number.isFinite(obsMs) ? obsMs : null,
      nowMs: Number.isFinite(effectiveEndMs) ? effectiveEndMs : null,
      isZoomed: true,
      cappedTo30Days: false,
      olderTaskCount: 0,
      untimedFallback: false,
      notice: null,
    };
  }

  if (!Number.isFinite(effectiveEndMs)) {
    return {
      range,
      label: rangeButtonLabel(range),
      validAxis: false,
      startMs: null,
      endMs: null,
      durationMs: 0,
      observedMs: null,
      nowMs: null,
      isZoomed: false,
      cappedTo30Days: false,
      olderTaskCount: 0,
      untimedFallback: false,
      notice: 'Timeline time unavailable.',
    };
  }

  if (range !== 'all') {
    const durationMs = RANGE_DURATIONS[range];
    return {
      range,
      label: range,
      validAxis: true,
      startMs: effectiveEndMs - durationMs,
      endMs: effectiveEndMs,
      durationMs,
      observedMs: Number.isFinite(obsMs) ? obsMs : null,
      nowMs: effectiveEndMs,
      isZoomed: false,
      cappedTo30Days: false,
      olderTaskCount: 0,
      untimedFallback: false,
      notice: null,
    };
  }

  const list = Array.isArray(tasks) ? tasks : [];
  const validTaskStarts = [];
  for (const task of list) {
    const start = parseTimeMs(task?.startedAt);
    if (Number.isFinite(start) && start <= effectiveEndMs) {
      validTaskStarts.push(start);
    }
  }

  const lifecycleCandidates = [];
  if (Array.isArray(options?.lifecycleTimestamps)) {
    for (const raw of options.lifecycleTimestamps) {
      const ts = parseTimeMs(raw);
      if (Number.isFinite(ts) && ts <= effectiveEndMs) lifecycleCandidates.push(ts);
    }
  }
  if (Array.isArray(options?.plans)) {
    for (const plan of options.plans) {
      for (const field of [plan?.startedAt, plan?.completedAt]) {
        const ts = parseTimeMs(field);
        if (Number.isFinite(ts) && ts <= effectiveEndMs) lifecycleCandidates.push(ts);
      }
    }
  }
  if (Array.isArray(options?.slices)) {
    for (const slice of options.slices) {
      for (const field of [slice?.authorizedAt, slice?.startedAt, slice?.mergedAt]) {
        const ts = parseTimeMs(field);
        if (Number.isFinite(ts) && ts <= effectiveEndMs) lifecycleCandidates.push(ts);
      }
    }
  }

  const allValidStarts = [...validTaskStarts, ...lifecycleCandidates];
  if (!allValidStarts.length) {
    return {
      range: 'all',
      label: '30m',
      validAxis: true,
      startMs: effectiveEndMs - FALLBACK_WINDOW_MS,
      endMs: effectiveEndMs,
      durationMs: FALLBACK_WINDOW_MS,
      observedMs: Number.isFinite(obsMs) ? obsMs : null,
      nowMs: effectiveEndMs,
      isZoomed: false,
      cappedTo30Days: false,
      olderTaskCount: 0,
      untimedFallback: true,
      notice: 'No tasks have valid timestamps; showing 30m fallback window.',
    };
  }

  const earliestStart = Math.min(...allValidStarts);
  const uncappedSpan = effectiveEndMs - earliestStart;
  if (uncappedSpan > MAX_ALL_RANGE_MS) {
    const startMs = effectiveEndMs - MAX_ALL_RANGE_MS;
    const olderTaskCount = validTaskStarts.filter(ts => ts < startMs).length;
    const notice = olderTaskCount > 0
      ? `All range capped to ${MAX_ALL_RANGE_DAYS} days (${olderTaskCount} older ${olderTaskCount === 1 ? 'task' : 'tasks'} start earlier).`
      : `All range capped to ${MAX_ALL_RANGE_DAYS} days (earlier plan/slice history outside window).`;
    return {
      range: 'all',
      label: `${MAX_ALL_RANGE_DAYS}d`,
      validAxis: true,
      startMs,
      endMs: effectiveEndMs,
      durationMs: MAX_ALL_RANGE_MS,
      observedMs: Number.isFinite(obsMs) ? obsMs : null,
      nowMs: effectiveEndMs,
      isZoomed: false,
      cappedTo30Days: true,
      olderTaskCount,
      untimedFallback: false,
      notice,
    };
  }

  const durationMs = uncappedSpan > 0 ? uncappedSpan : 60_000;
  return {
    range: 'all',
    label: 'All',
    validAxis: true,
    startMs: effectiveEndMs - durationMs,
    endMs: effectiveEndMs,
    durationMs,
    observedMs: Number.isFinite(obsMs) ? obsMs : null,
    nowMs: effectiveEndMs,
    isZoomed: false,
    cappedTo30Days: false,
    olderTaskCount: 0,
    untimedFallback: false,
    notice: null,
  };
}

function sliceSortBucket(sliceNode) {
  if (sliceNode.hasActiveTasks || sliceNode.slice?.state === 'in progress') return 0;
  if (!CLOSED_SLICE_STATES.has(sliceNode.slice?.state)) return 1;
  return 2;
}

function sliceRecencyMs(sliceNode) {
  const candidates = [
    ...sliceNode.tasks.map(e => e.sortMs).filter(Number.isFinite),
    parseTimeMs(sliceNode.slice?.mergedAt),
    parseTimeMs(sliceNode.slice?.startedAt),
    parseTimeMs(sliceNode.slice?.authorizedAt),
  ].filter(Number.isFinite);
  return candidates.length ? Math.max(...candidates) : -Infinity;
}

function planSortBucket(planNode) {
  if (planNode.hasActiveTasks || planNode.rollup.inProgress > 0) return 0;
  if (!planNode.rollup.complete && planNode.plan?.state !== 'superseded') return 1;
  return 2;
}

function planRecencyMs(planNode) {
  const candidates = [
    ...planNode.slices.map(s => s.sortMs).filter(Number.isFinite),
    parseTimeMs(planNode.plan?.completedAt),
    parseTimeMs(planNode.plan?.startedAt),
    planNode.rollup.endMs,
    planNode.rollup.startMs,
  ].filter(Number.isFinite);
  return candidates.length ? Math.max(...candidates) : -Infinity;
}

/**
 * Build the collapsible Plan -> Slice -> Session/Task hierarchy ordered
 * active-first then open then merged by recency, keeping ad-hoc sessions in a
 * pinned group under All plans and isolating cleanly under planFilter.
 */
export function buildTimelineHierarchy(
  project,
  { planFilter = 'all', showMerged = true, observedAt } = {},
) {
  const rawPlans = Array.isArray(project?.slices?.plans) ? project.slices.plans : [];
  const rawSlices = Array.isArray(project?.slices?.slices) ? project.slices.slices : [];
  const allTasks = Array.isArray(project?.tasks) ? project.tasks : [];
  const hasPlans = rawPlans.length > 0 || rawSlices.length > 0;
  const loadedSliceRefs = new Set(rawSlices.map(s => s?.ref).filter(Boolean));

  const isFiltered = Boolean(planFilter && planFilter !== 'all');
  const targetPlanKey = isFiltered ? normalizePlanKey(planFilter) : '';
  const { hiddenUnlinked, hiddenSessions } = filterTasksByPlan(allTasks, planFilter);

  // Build ordered plan definitions keyed by canonical plan key.
  const planMap = new Map();
  let planOrder = 0;
  for (const plan of rawPlans) {
    if (!plan || typeof plan.name !== 'string') continue;
    const key = normalizePlanKey(plan.name);
    if (!key || planMap.has(key)) continue;
    planMap.set(key, { plan, key, order: planOrder++, slices: [] });
  }
  for (const slice of rawSlices) {
    if (!slice || typeof slice.ref !== 'string') continue;
    const key = normalizePlanKey(slice.plan || slice.ref);
    if (!key) continue;
    if (!planMap.has(key)) {
      planMap.set(key, {
        plan: { name: slice.plan || key, title: slice.plan || key, state: null, startedAt: null, completedAt: null },
        key,
        order: planOrder++,
        slices: [],
      });
    }
    planMap.get(key).slices.push(slice);
  }

  // Partition all tasks into ad-hoc sessions, tasks linked to a loaded slice, and unlinked tasks.
  const sessionTasks = [];
  const tasksBySliceRef = new Map();
  const unlinkedNonSessionTasks = [];

  for (const task of allTasks) {
    if (isSessionTask(task)) {
      sessionTasks.push(task);
      continue;
    }
    if (task?.sliceRef && loadedSliceRefs.has(task.sliceRef)) {
      if (!tasksBySliceRef.has(task.sliceRef)) tasksBySliceRef.set(task.sliceRef, []);
      tasksBySliceRef.get(task.sliceRef).push(task);
      continue;
    }
    unlinkedNonSessionTasks.push(task);
  }

  const plans = [];
  let hiddenMergedPlans = 0;
  let hiddenMergedSlices = 0;
  let selectedPlanHiddenByMerged = false;
  let selectedPlanTitle = null;
  const visibleLifecycleTimestamps = [];

  for (const entry of planMap.values()) {
    const { plan, key, order, slices } = entry;
    if (isFiltered && key !== targetPlanKey) continue;

    const planLinkedTasks = [];
    for (const slice of slices) {
      const linked = tasksBySliceRef.get(slice.ref);
      if (linked) planLinkedTasks.push(...linked);
    }

    const rollup = computePlanRollup(plan, slices, planLinkedTasks, { project, observedAt });
    if (!showMerged && rollup.complete) {
      hiddenMergedPlans += 1;
      hiddenMergedSlices += slices.filter(s => s?.state === 'merged').length;
      if (isFiltered && key === targetPlanKey) {
        selectedPlanHiddenByMerged = true;
        selectedPlanTitle = plan.title || plan.name;
      }
      continue;
    }

    const visibleSliceNodes = [];
    for (let sIdx = 0; sIdx < slices.length; sIdx += 1) {
      const slice = slices[sIdx];
      if (!showMerged && slice.state === 'merged') {
        hiddenMergedSlices += 1;
        continue;
      }
      const linked = tasksBySliceRef.get(slice.ref) ?? [];
      const partitioned = partitionTimelineTasks(linked, project, allTasks);
      const taskEntries = [...partitioned.active, ...partitioned.history];
      const segmentsInfo = computeSliceSegments(slice, linked, { project, observedAt });
      const node = {
        slice,
        ref: slice.ref,
        planKey: key,
        segmentsInfo,
        tasks: taskEntries,
        hasActiveTasks: partitioned.active.length > 0,
        isMerged: slice.state === 'merged',
        toneColor: sliceToneColor(slice),
        order: sIdx,
        sortBucket: 0,
        sortMs: -Infinity,
      };
      node.sortBucket = sliceSortBucket(node);
      node.sortMs = sliceRecencyMs(node);
      visibleSliceNodes.push(node);

      for (const ts of [slice.authorizedAt, slice.startedAt, slice.mergedAt]) {
        const ms = parseTimeMs(ts);
        if (Number.isFinite(ms)) visibleLifecycleTimestamps.push(ms);
      }
    }

    visibleSliceNodes.sort((a, b) =>
      (a.sortBucket - b.sortBucket)
      || ((b.sortMs === a.sortMs) ? 0 : (b.sortMs > a.sortMs ? 1 : -1))
      || (a.order - b.order));

    for (const ts of [plan.startedAt, plan.completedAt, rollup.startMs, rollup.endMs]) {
      const ms = parseTimeMs(ts);
      if (Number.isFinite(ms)) visibleLifecycleTimestamps.push(ms);
    }

    const planNode = {
      plan,
      key,
      rollup,
      slices: visibleSliceNodes,
      allSlicesCount: slices.length,
      hasActiveTasks: rollup.hasActiveTasks || visibleSliceNodes.some(s => s.hasActiveTasks),
      order,
      sortBucket: 0,
      sortMs: -Infinity,
    };
    planNode.sortBucket = planSortBucket(planNode);
    planNode.sortMs = planRecencyMs(planNode);
    plans.push(planNode);
  }

  plans.sort((a, b) =>
    (a.sortBucket - b.sortBucket)
    || ((b.sortMs === a.sortMs) ? 0 : (b.sortMs > a.sortMs ? 1 : -1))
    || (a.order - b.order));

  // Sessions: pinned under All plans; hidden when planFilter !== 'all'.
  let sessions = [];
  if (!isFiltered && sessionTasks.length > 0) {
    const part = partitionTimelineTasks(sessionTasks, project, allTasks);
    sessions = [...part.active, ...part.history];
  }

  // Unlinked non-session tasks: shown under All plans; hidden when planFilter !== 'all'.
  let unlinkedTasks = [];
  if (!isFiltered && unlinkedNonSessionTasks.length > 0) {
    const part = partitionTimelineTasks(unlinkedNonSessionTasks, project, allTasks);
    unlinkedTasks = [...part.active, ...part.history];
  }

  // Combined Ad-Hoc group (sessions + unlinked tasks) under All plans.
  let adHocTasks = [];
  if (!isFiltered && (sessionTasks.length > 0 || unlinkedNonSessionTasks.length > 0)) {
    const part = partitionTimelineTasks([...sessionTasks, ...unlinkedNonSessionTasks], project, allTasks);
    adHocTasks = [...part.active, ...part.history];
  }
  const adHocRollup = adHocTasks.length > 0
    ? computeAdHocRollup(adHocTasks, { project, observedAt })
    : null;

  return {
    plans,
    sessions,
    unlinkedTasks,
    adHocTasks,
    adHocRollup,
    loadedSliceRefs,
    hasPlans,
    hiddenUnlinked,
    hiddenSessions,
    hiddenMergedPlans,
    hiddenMergedSlices,
    selectedPlanHiddenByMerged,
    selectedPlanTitle,
    visibleLifecycleTimestamps,
  };
}
