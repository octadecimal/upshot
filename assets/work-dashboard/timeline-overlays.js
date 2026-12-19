import {
  formatModelName,
  inferProvider,
  isSessionTask,
  providerDisplayName,
  taskToneColor,
} from './work-model.js';
import {
  computeBarGeometry,
  computePointPosition,
  computeSpanGeometry,
  normalizePlanKey,
} from './timeline-model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const COLOR_MODES = Object.freeze(['status', 'model', 'plan']);
export const DEFAULT_CLUSTER_THRESHOLD_PCT = 2.5;

/**
 * High-contrast categorical palette for Color by: Model.
 * Avoids semantic collisions with --rose (#f57e8a), --amber (#f7b96b),
 * --merged (#e078f4), --violet (#b99cff), and --dim (#6f7f91).
 */
export const MODEL_PALETTE = Object.freeze([
  '#4ade80',
  '#0ea5e9',
  '#ff6b35',
  '#a3e635',
  '#5c8aff',
  '#14b8a6',
  '#e6e342',
  '#22d3ee',
  '#6ee7b7',
  '#16a34a',
  '#d8f3ff',
  '#d9f99d',
]);

/** High-contrast categorical palette for Color by: Plan (distinct from --violet sessions and --amber waiting). */
export const PLAN_PALETTE = Object.freeze([
  '#5ce1b0',
  '#7cb6ff',
  '#ff9b71',
  '#52d6e8',
  '#a3e665',
  '#f48fb1',
  '#63e2c6',
  '#8fa8ff',
  '#d4e157',
  '#ff85a1',
]);

const MILESTONE_ORDER = Object.freeze({
  'pr-opened': 0,
  'ci-green': 1,
  'pr-merged': 2,
  'plan-finished': 3,
});

const MILESTONE_SIGNIFICANCE = Object.freeze({
  'plan-finished': 4,
  'pr-merged': 3,
  'ci-green': 2,
  'pr-opened': 1,
});

/** Accessible SVG marker specs and semantic colors for each verified milestone kind. */
export const MILESTONE_KIND_SPECS = Object.freeze({
  'pr-opened': Object.freeze({
    kind: 'pr-opened',
    label: 'PR opened',
    shortLabel: 'PR',
    color: 'var(--sky)',
    viewBox: '0 0 12 12',
    shapes: Object.freeze([
      Object.freeze({
        tag: 'circle',
        attrs: Object.freeze({
          cx: '6',
          cy: '6',
          r: '4',
          fill: '#0b0f14',
          stroke: 'currentColor',
          'stroke-width': '1.8',
        }),
      }),
      Object.freeze({
        tag: 'circle',
        attrs: Object.freeze({
          cx: '6',
          cy: '6',
          r: '1.4',
          fill: 'currentColor',
        }),
      }),
    ]),
  }),
  'ci-green': Object.freeze({
    kind: 'ci-green',
    label: 'CI green',
    shortLabel: 'CI',
    color: 'var(--mint)',
    viewBox: '0 0 12 12',
    shapes: Object.freeze([
      Object.freeze({
        tag: 'circle',
        attrs: Object.freeze({
          cx: '6',
          cy: '6',
          r: '5',
          fill: 'currentColor',
        }),
      }),
      Object.freeze({
        tag: 'path',
        attrs: Object.freeze({
          d: 'M3.5 6.1 5.2 7.8 8.6 4.3',
          fill: 'none',
          stroke: '#0b0f14',
          'stroke-width': '1.6',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
      }),
    ]),
  }),
  'pr-merged': Object.freeze({
    kind: 'pr-merged',
    label: 'PR merged',
    shortLabel: 'Merged',
    color: 'var(--merged)',
    viewBox: '0 0 12 12',
    shapes: Object.freeze([
      Object.freeze({
        tag: 'polygon',
        attrs: Object.freeze({
          points: '6,1 11,6 6,11 1,6',
          fill: 'currentColor',
        }),
      }),
    ]),
  }),
  'plan-finished': Object.freeze({
    kind: 'plan-finished',
    label: 'Plan finished',
    shortLabel: 'Done',
    color: 'var(--merged)',
    viewBox: '0 0 12 12',
    shapes: Object.freeze([
      Object.freeze({
        tag: 'path',
        attrs: Object.freeze({
          d: 'M2.8 1.5V10.5',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.6',
          'stroke-linecap': 'round',
        }),
      }),
      Object.freeze({
        tag: 'polygon',
        attrs: Object.freeze({
          points: '3.2,1.6 10.6,4.1 3.2,6.8',
          fill: 'currentColor',
        }),
      }),
    ]),
  }),
});

function hashKey(value) {
  const str = String(value || '');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function parseTimeMs(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string' && value.trim()) return Date.parse(value);
  return NaN;
}

/** Normalize a Color by mode to 'status' | 'model' | 'plan'. */
export function resolveColorMode(mode) {
  const key = String(mode || '').trim().toLowerCase();
  if (COLOR_MODES.includes(key)) return key;
  return 'status';
}

/** Human-facing button label for a Color by mode. */
export function colorModeLabel(mode) {
  const norm = resolveColorMode(mode);
  if (norm === 'model') return 'Model';
  if (norm === 'plan') return 'Plan';
  return 'Status';
}

/**
 * Normalize a task, slice segment, or raw model string into a canonical
 * `{ key, label, provider, known }` descriptor using formatModelName / inferProvider.
 */
export function normalizeModelDescriptor(input) {
  if (!input) {
    return { key: 'unknown', label: 'Unknown model', provider: 'other', known: false };
  }
  const rawModel = typeof input === 'string'
    ? input
    : (typeof input.model === 'string' && input.model.trim() ? input.model : null);
  const provider = inferProvider(input);
  if (rawModel && rawModel.trim()) {
    const formatted = formatModelName(rawModel);
    const label = formatted.label || rawModel.trim();
    return {
      key: `${provider}:${label.toLowerCase()}`,
      label,
      provider,
      known: true,
    };
  }
  if (provider !== 'other') {
    const label = providerDisplayName(provider);
    return {
      key: `${provider}:default`,
      label,
      provider,
      known: true,
    };
  }
  return { key: 'unknown', label: 'Unknown model', provider: 'other', known: false };
}

function assignPaletteColor(key, palette, used) {
  const start = hashKey(key) % palette.length;
  for (let offset = 0; offset < palette.length; offset += 1) {
    const candidate = palette[(start + offset) % palette.length];
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  return palette[start];
}

function collectModelDescriptors(item) {
  if (!item) return [];
  if (typeof item === 'object') {
    if (Array.isArray(item.modelRuns) && item.modelRuns.length > 0) {
      return item.modelRuns.map(run => normalizeModelDescriptor(run));
    }
    if (Array.isArray(item.models) && item.models.length > 0) {
      return item.models.map(model => normalizeModelDescriptor(model));
    }
  }
  return [normalizeModelDescriptor(item)];
}

/**
 * Expand slice segments into per-model sub-segments when colorMode === 'model'
 * so contiguous same-phase tasks run by different models each keep their own
 * proportional span and color. Status and Plan modes keep merged phase bars.
 */
export function expandSegmentsForColorMode(segments, colorMode = 'status') {
  const list = Array.isArray(segments) ? segments : [];
  if (resolveColorMode(colorMode) !== 'model') return list;

  const expanded = [];
  for (const seg of list) {
    if (!seg || typeof seg !== 'object') continue;
    if (
      (seg.phase === 'implementation' || seg.phase === 'review')
      && Array.isArray(seg.modelRuns)
      && seg.modelRuns.length > 0
    ) {
      for (const run of seg.modelRuns) {
        if (!run || !(run.endMs > run.startMs)) continue;
        const desc = normalizeModelDescriptor(run);
        const prev = expanded[expanded.length - 1];
        if (
          prev
          && prev.phase === seg.phase
          && prev.endMs === run.startMs
          && prev._modelKey === desc.key
        ) {
          prev.endMs = run.endMs;
          for (const id of run.taskIds ?? []) {
            if (!prev.taskIds.includes(id)) prev.taskIds.push(id);
          }
        } else {
          expanded.push({
            ...seg,
            startMs: run.startMs,
            endMs: run.endMs,
            model: run.model ?? null,
            provider: run.provider ?? desc.provider,
            models: run.model ? [run.model] : [],
            modelRuns: [run],
            taskIds: Array.isArray(run.taskIds) ? [...run.taskIds] : [...(seg.taskIds ?? [])],
            _modelKey: desc.key,
          });
        }
      }
      continue;
    }
    expanded.push(seg);
  }
  return expanded;
}

/**
 * Build a deterministic, stable Map<normalizedModelKey, { key, label, provider, color }>
 * keyed purely by hash(normalizedModelKey) so adding or removing models between
 * polls never shifts existing models' assigned colors.
 */
export function createModelColorMap(items = []) {
  const map = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    for (const desc of collectModelDescriptors(item)) {
      if (!desc.known || map.has(desc.key)) continue;
      const color = MODEL_PALETTE[hashKey(desc.key) % MODEL_PALETTE.length];
      map.set(desc.key, { ...desc, color });
    }
  }
  return map;
}

function colorForModelKey(key, modelColorMap = null) {
  if (modelColorMap?.has(key)) return modelColorMap.get(key).color;
  return MODEL_PALETTE[hashKey(key) % MODEL_PALETTE.length];
}

/**
 * Resolve a deterministic, stable high-contrast color for a task, segment, or raw model string.
 */
export function resolveModelColor(input, modelColorMap = null) {
  const desc = normalizeModelDescriptor(input);
  if (!desc.known) return 'var(--dim)';
  return colorForModelKey(desc.key, modelColorMap);
}

/**
 * Build a deterministic, collision-minimized Map<canonicalPlanKey, { key, title, color }>
 * keyed via normalizePlanKey() across a project's loaded plans.
 */
export function createPlanColorMap(plans = []) {
  const byKey = new Map();
  for (const plan of Array.isArray(plans) ? plans : []) {
    const raw = typeof plan === 'string' ? plan : (plan?.name ?? plan?.plan ?? plan?.ref);
    const key = normalizePlanKey(raw);
    if (!key || byKey.has(key)) continue;
    const title = typeof plan === 'object' && plan?.title ? plan.title : (typeof raw === 'string' ? raw : key);
    byKey.set(key, { key, title });
  }
  const sortedKeys = [...byKey.keys()].sort();
  const used = new Set();
  const map = new Map();
  for (const key of sortedKeys) {
    const color = assignPaletteColor(key, PLAN_PALETTE, used);
    map.set(key, { ...byKey.get(key), color });
  }
  return map;
}

/**
 * Resolve a deterministic per-plan color keyed through normalizePlanKey(planIdOrRef).
 */
export function resolvePlanColor(planIdOrRef, planColorMap = null, { restrictToLoaded = false } = {}) {
  const key = normalizePlanKey(planIdOrRef);
  if (!key) return 'var(--dim)';
  if (planColorMap?.has(key)) return planColorMap.get(key).color;
  if (restrictToLoaded && planColorMap && planColorMap.size > 0) return 'var(--dim)';
  return PLAN_PALETTE[hashKey(key) % PLAN_PALETTE.length];
}

/**
 * Resolve bar color for a task or ad-hoc session row under Status | Model | Plan.
 */
export function resolveTaskColor(task, evidence, colorMode = 'status', context = {}) {
  const mode = resolveColorMode(colorMode);
  if (mode === 'status') {
    return taskToneColor(task, evidence);
  }
  if (mode === 'model') {
    return resolveModelColor(task, context?.modelColorMap ?? null);
  }
  // mode === 'plan'
  if (isSessionTask(task)) return 'var(--violet)';
  if (!task?.sliceRef) return 'var(--dim)';
  const planColorMap = context?.planColorMap ?? null;
  return resolvePlanColor(task.sliceRef, planColorMap, {
    restrictToLoaded: Boolean(planColorMap && planColorMap.size > 0),
  });
}

/**
 * Resolve bar color for one multi-segment slice bar segment under Status | Model | Plan.
 * Waiting tails ALWAYS preserve var(--amber).
 */
export function resolveSegmentColor(segment, slice, colorMode = 'status', context = {}) {
  if (!segment || typeof segment !== 'object') return 'var(--mint)';
  if (segment.phase === 'waiting') return 'var(--amber)';

  const mode = resolveColorMode(colorMode);
  if (mode === 'status') {
    return segment.color ?? 'var(--mint)';
  }
  if (mode === 'model') {
    if (segment.phase === 'merged') return 'var(--merged)';
    if (segment.phase === 'failed') return 'var(--rose)';
    return resolveModelColor(segment, context?.modelColorMap ?? null);
  }
  // mode === 'plan'
  const planId = slice?.plan || slice?.ref || context?.planKey || '';
  return resolvePlanColor(planId, context?.planColorMap ?? null);
}

/**
 * Resolve bar color for a plan rollup row under Status | Model | Plan.
 * In Model mode, non-complete plan rollups use neutral slate/dim instead of
 * --mint so they are never mistaken for a model's categorical color.
 */
export function resolvePlanBarColor(planNode, colorMode = 'status', context = {}) {
  const mode = resolveColorMode(colorMode);
  const defaultColor = planNode?.rollup?.color ?? 'var(--mint)';
  if (mode === 'plan') {
    const planId = planNode?.key || planNode?.plan?.name || '';
    return resolvePlanColor(planId, context?.planColorMap ?? null);
  }
  if (mode === 'model') {
    return planNode?.rollup?.complete ? 'var(--merged)' : 'var(--dim)';
  }
  return defaultColor;
}

/**
 * Build a compact legend descriptor listing the active color swatches for the
 * current Color by mode and items actually visible in the current rangeInfo.
 */
export function buildColorLegend(colorMode = 'status', context = {}) {
  const mode = resolveColorMode(colorMode);
  const plans = Array.isArray(context?.plans) ? context.plans : [];
  const tasks = Array.isArray(context?.tasks) ? context.tasks : [];
  const adHocRollup = context?.adHocRollup ?? null;
  const modelColorMap = context?.modelColorMap ?? null;
  const planColorMap = context?.planColorMap ?? null;
  const rangeInfo = context?.rangeInfo?.validAxis ? context.rangeInfo : null;
  const observedAt = context?.observedAt;

  let hasWaiting = false;
  let hasMerged = false;
  let hasImplementation = false;
  let hasInProgress = false;
  let hasReview = false;
  let hasFailed = false;
  let hasStatusSession = false;
  let hasPlanSession = false;
  let hasStale = false;
  let hasCompletedTask = false;
  let hasUnlinkedTask = false;
  let hasUnknownModel = false;
  let hasPlanRollup = false;

  const visibleModels = new Map();
  const visiblePlanKeys = new Map();

  if (
    adHocRollup
    && adHocRollup.startMs !== null
    && adHocRollup.endMs !== null
    && adHocRollup.endMs >= adHocRollup.startMs
    && (!rangeInfo || Boolean(computeSpanGeometry(adHocRollup.startMs, adHocRollup.endMs, rangeInfo)))
  ) {
    hasPlanRollup = true;
    if (adHocRollup.sessionCount > 0) {
      hasPlanSession = true;
      hasStatusSession = true;
    } else {
      hasUnlinkedTask = true;
      if (adHocRollup.hasActiveTasks) hasImplementation = true;
      else hasCompletedTask = true;
    }
  }

  for (const planNode of plans) {
    const key = planNode?.key || normalizePlanKey(planNode?.plan?.name);
    const title = planNode?.plan?.title || planNode?.plan?.name || key;
    const rollup = planNode?.rollup;

    const hasRollupSpan = rollup
      && rollup.startMs !== null
      && rollup.endMs !== null
      && rollup.endMs > rollup.startMs;
    const planBarVisible = hasRollupSpan
      ? (!rangeInfo || Boolean(computeSpanGeometry(rollup.startMs, rollup.endMs, rangeInfo)))
      : false;
    const planCapVisible = Boolean(
      rollup?.complete
      && Number.isFinite(rollup?.completionCapAtMs)
      && (!rangeInfo || computePointPosition(rollup.completionCapAtMs, rangeInfo)?.inside),
    );
    const planUntimedCompleteVisible = Boolean(rollup?.untimedComplete);

    if (planBarVisible || planCapVisible || planUntimedCompleteVisible) {
      if (key && !visiblePlanKeys.has(key)) visiblePlanKeys.set(key, title);
      if (rollup?.complete) {
        hasMerged = true;
      } else if (planBarVisible) {
        hasPlanRollup = true;
        if (rollup?.status === 'active') hasImplementation = true;
        else hasCompletedTask = true;
      }
    }

    for (const sliceNode of planNode?.slices ?? []) {
      const info = sliceNode?.segmentsInfo;
      const sliceSegments = expandSegmentsForColorMode(info?.segments ?? [], mode);
      let sliceHasVisibleSpan = false;

      for (const seg of sliceSegments) {
        if (rangeInfo && !computeSpanGeometry(seg.startMs, seg.endMs, rangeInfo)) {
          continue;
        }
        sliceHasVisibleSpan = true;
        if (seg.phase === 'waiting') hasWaiting = true;
        else if (seg.phase === 'merged') hasMerged = true;
        else if (seg.phase === 'failed') hasFailed = true;
        else if (seg.phase === 'review') hasReview = true;
        else if (seg.phase === 'implementation') hasImplementation = true;
        else if (seg.phase === 'in-progress') {
          hasInProgress = true;
          hasUnknownModel = true;
        }

        if (seg.phase === 'implementation' || seg.phase === 'review') {
          const descs = collectModelDescriptors(seg);
          let matchedKnown = false;
          for (const desc of descs) {
            if (desc.known) {
              matchedKnown = true;
              visibleModels.set(desc.key, {
                key: desc.key,
                label: desc.label,
                color: colorForModelKey(desc.key, modelColorMap),
              });
            }
          }
          if (!matchedKnown) {
            hasUnknownModel = true;
          }
        }
      }

      const sliceCapVisible = Boolean(
        info?.isMerged
        && Number.isFinite(info?.mergeCapAtMs)
        && (!rangeInfo || computePointPosition(info.mergeCapAtMs, rangeInfo)?.inside),
      );
      if (sliceCapVisible || info?.untimedMerged) {
        hasMerged = true;
      }
      if ((sliceHasVisibleSpan || sliceCapVisible) && key && !visiblePlanKeys.has(key)) {
        visiblePlanKeys.set(key, title);
      }
    }
  }

  for (const entry of tasks) {
    const task = entry?.task ?? entry;
    if (!task || typeof task !== 'object') continue;
    const evidence = entry?.evidence ?? task.activityEvidence ?? 'current';
    if (rangeInfo) {
      const bar = computeBarGeometry(task, rangeInfo, {
        observedAt,
        evidence,
        assignmentsObservedAt: entry?.taskObservedAt,
      });
      if (!bar) continue;
    }

    const session = isSessionTask(task);
    if (session) hasPlanSession = true;
    else if (!task.sliceRef) hasUnlinkedTask = true;
    else {
      const pk = normalizePlanKey(task.sliceRef);
      if (pk) {
        if (!planColorMap || planColorMap.size === 0 || planColorMap.has(pk)) {
          if (!visiblePlanKeys.has(pk)) {
            visiblePlanKeys.set(pk, planColorMap?.get(pk)?.title ?? pk);
          }
        } else {
          hasUnlinkedTask = true;
        }
      }
    }

    const tone = taskToneColor(task, evidence);
    if (tone === 'var(--amber)') hasStale = true;
    else if (tone === 'var(--rose)') hasFailed = true;
    else if (tone === 'var(--dim)') hasCompletedTask = true;
    else if (tone === 'var(--violet)') hasStatusSession = true;
    else if (tone === 'var(--sky)') hasReview = true;
    else hasImplementation = true;

    const desc = normalizeModelDescriptor(task);
    if (desc.known) {
      visibleModels.set(desc.key, {
        key: desc.key,
        label: desc.label,
        color: resolveModelColor(task, modelColorMap),
      });
    } else {
      hasUnknownModel = true;
    }
  }

  if (mode === 'status') {
    const swatches = [];
    if (hasImplementation) swatches.push({ key: 'implementation', label: 'Implementation', color: 'var(--mint)' });
    if (hasInProgress) swatches.push({ key: 'in-progress', label: 'In progress', color: 'var(--mint)', striped: true });
    if (hasReview) swatches.push({ key: 'review', label: 'Review', color: 'var(--sky)' });
    if (hasWaiting || hasStale) {
      swatches.push({
        key: 'waiting',
        label: hasWaiting && hasStale ? 'Waiting / Stale' : hasWaiting ? 'Waiting' : 'Stale',
        color: 'var(--amber)',
        dashed: hasWaiting,
      });
    }
    if (hasMerged) swatches.push({ key: 'merged', label: 'Merged', color: 'var(--merged)', shape: 'diamond' });
    if (hasStatusSession) swatches.push({ key: 'session', label: 'Ad-hoc session', color: 'var(--violet)' });
    if (hasFailed) swatches.push({ key: 'failed', label: 'Failed', color: 'var(--rose)' });
    if (hasCompletedTask) swatches.push({ key: 'completed', label: 'Completed', color: 'var(--dim)' });

    if (!swatches.length) {
      swatches.push(
        { key: 'implementation', label: 'Implementation', color: 'var(--mint)' },
        { key: 'review', label: 'Review', color: 'var(--sky)' },
        { key: 'merged', label: 'Merged', color: 'var(--merged)', shape: 'diamond' },
      );
    }
    return swatches;
  }

  if (mode === 'model') {
    const swatches = [...visibleModels.values()].sort((a, b) => a.label.localeCompare(b.label));
    if (hasUnknownModel) {
      swatches.push({ key: 'unknown', label: 'Unknown model', color: 'var(--dim)' });
    }
    if (hasPlanRollup) {
      swatches.push({ key: '__plan_rollup__', label: 'Plan rollup', color: 'var(--dim)', rollup: true });
    }
    if (hasWaiting) swatches.push({ key: '__waiting__', label: 'Waiting', color: 'var(--amber)', dashed: true });
    if (hasFailed) swatches.push({ key: '__failed__', label: 'Failed', color: 'var(--rose)' });
    if (hasMerged) swatches.push({ key: '__merged__', label: 'Merged cap', color: 'var(--merged)', shape: 'diamond' });
    if (!swatches.length) {
      swatches.push({ key: 'unknown', label: 'No model metadata', color: 'var(--dim)' });
    }
    return swatches;
  }

  // mode === 'plan'
  const swatches = [...visiblePlanKeys.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, title]) => ({
      key,
      label: title,
      color: resolvePlanColor(key, planColorMap),
    }));
  if (hasPlanSession) swatches.push({ key: '__session__', label: 'Ad-hoc session', color: 'var(--violet)' });
  if (hasUnlinkedTask) swatches.push({ key: '__unlinked__', label: 'Unlinked', color: 'var(--dim)' });
  if (hasWaiting) swatches.push({ key: '__waiting__', label: 'Waiting', color: 'var(--amber)', dashed: true });
  if (hasMerged) swatches.push({ key: '__merged__', label: 'Merged cap', color: 'var(--merged)', shape: 'diamond' });
  if (!swatches.length) {
    swatches.push({ key: '__unlinked__', label: 'Unlinked', color: 'var(--dim)' });
  }
  return swatches;
}

/**
 * Filter verified project.milestones[] by active planFilter (canonicalized via
 * normalizePlanKey), showMerged, and [rangeInfo.startMs, rangeInfo.endMs],
 * projecting each into a deterministic axis pin descriptor.
 */
export function projectMilestonesForRange(
  milestones,
  rangeInfo,
  { planFilter = 'all', showMerged = true } = {},
) {
  if (!Array.isArray(milestones) || !milestones.length) return [];
  if (
    !rangeInfo?.validAxis
    || !Number.isFinite(rangeInfo.startMs)
    || !Number.isFinite(rangeInfo.endMs)
    || !(rangeInfo.durationMs > 0)
  ) {
    return [];
  }

  const isFiltered = Boolean(planFilter && planFilter !== 'all');
  const targetPlanKey = isFiltered ? normalizePlanKey(planFilter) : '';
  const pins = [];

  for (const milestone of milestones) {
    if (!milestone || typeof milestone !== 'object') continue;
    const spec = MILESTONE_KIND_SPECS[milestone.kind];
    if (!spec) continue;

    if (!showMerged && (milestone.kind === 'pr-merged' || milestone.kind === 'plan-finished')) {
      continue;
    }

    const atMs = parseTimeMs(milestone.at);
    if (!Number.isFinite(atMs)) continue;
    const pos = computePointPosition(atMs, rangeInfo);
    if (!pos?.inside) continue;

    const planKey = normalizePlanKey(milestone.plan || milestone.sliceRef || '');
    if (isFiltered && (!planKey || planKey !== targetPlanKey)) {
      continue;
    }

    const prNumber = Number.isInteger(milestone.prNumber) && milestone.prNumber > 0
      ? milestone.prNumber
      : null;
    const label = typeof milestone.label === 'string' && milestone.label.trim()
      ? milestone.label.trim()
      : spec.label;

    pins.push({
      id: `${milestone.kind}::${atMs}::${planKey}::${milestone.sliceRef ?? ''}::${prNumber ?? ''}`,
      kind: milestone.kind,
      at: typeof milestone.at === 'string' ? milestone.at : new Date(atMs).toISOString(),
      atMs,
      pct: pos.pct,
      plan: milestone.plan ?? null,
      planKey: planKey || null,
      sliceRef: milestone.sliceRef ?? null,
      prNumber,
      label,
      color: spec.color,
      kindLabel: spec.label,
      milestone,
    });
  }

  pins.sort((a, b) =>
    (a.atMs - b.atMs)
    || ((MILESTONE_ORDER[a.kind] ?? 99) - (MILESTONE_ORDER[b.kind] ?? 99))
    || String(a.planKey ?? '').localeCompare(String(b.planKey ?? ''))
    || String(a.sliceRef ?? '').localeCompare(String(b.sliceRef ?? ''))
    || ((a.prNumber ?? 0) - (b.prNumber ?? 0)));

  return pins;
}

/**
 * Collapse dense projected milestone pins within thresholdPct (default 2.5%)
 * axis proximity into accessible cluster badges (+N).
 */
export function clusterMilestones(pins, { thresholdPct = DEFAULT_CLUSTER_THRESHOLD_PCT } = {}) {
  const list = Array.isArray(pins) ? pins.filter(p => p && Number.isFinite(p.pct)) : [];
  if (!list.length) return [];

  const threshold = Number.isFinite(thresholdPct) && thresholdPct >= 0
    ? thresholdPct
    : DEFAULT_CLUSTER_THRESHOLD_PCT;

  const sorted = [...list].sort((a, b) =>
    (a.pct - b.pct)
    || ((a.atMs ?? 0) - (b.atMs ?? 0))
    || ((MILESTONE_ORDER[a.kind] ?? 99) - (MILESTONE_ORDER[b.kind] ?? 99)));

  const groups = [];
  for (const pin of sorted) {
    const current = groups[groups.length - 1];
    const prevPin = current ? current.items[current.items.length - 1] : null;
    if (prevPin && (pin.pct - prevPin.pct) <= threshold) {
      current.items.push(pin);
    } else {
      groups.push({ items: [pin] });
    }
  }

  return groups.map(group => {
    const { items } = group;
    if (items.length === 1) {
      const single = items[0];
      return {
        id: single.id,
        isCluster: false,
        count: 1,
        pct: single.pct,
        kind: single.kind,
        color: single.color,
        label: single.label,
        badgeText: null,
        items,
        primary: single,
      };
    }

    const avgPct = Math.min(
      100,
      Math.max(0, items.reduce((sum, item) => sum + item.pct, 0) / items.length),
    );
    let primary = items[0];
    for (const item of items) {
      const sigA = MILESTONE_SIGNIFICANCE[item.kind] ?? 0;
      const sigB = MILESTONE_SIGNIFICANCE[primary.kind] ?? 0;
      if (sigA > sigB || (sigA === sigB && (item.atMs ?? 0) >= (primary.atMs ?? 0))) {
        primary = item;
      }
    }

    return {
      id: `cluster::${items.map(item => item.id).join('|')}`,
      isCluster: true,
      count: items.length,
      pct: avgPct,
      kind: primary.kind,
      color: primary.color,
      label: `${items.length} milestones`,
      badgeText: `+${items.length}`,
      items,
      primary,
    };
  });
}

/**
 * Match a previously selected or focused milestone pin/cluster after a live
 * refresh or range update, falling back to maximum overlapping member IDs
 * (or primary milestone ID) when cluster membership grew or shrank.
 */
export function findMatchingMilestoneCluster(clusters, target) {
  const list = Array.isArray(clusters) ? clusters : [];
  if (!list.length || !target) return null;

  if (target.id) {
    const exact = list.find(cluster => cluster.id === target.id);
    if (exact) return exact;
  }

  const memberIds = Array.isArray(target.memberIds) && target.memberIds.length > 0
    ? target.memberIds
    : (target.primaryId ? [target.primaryId] : []);
  if (!memberIds.length) return null;

  const memberSet = new Set(memberIds);
  const primaryId = target.primaryId ?? null;
  let best = null;
  let bestOverlap = 0;
  let bestHasPrimary = false;

  for (const cluster of list) {
    const items = Array.isArray(cluster.items) ? cluster.items : [];
    let overlap = 0;
    let hasPrimary = false;
    for (const item of items) {
      if (memberSet.has(item.id)) overlap += 1;
      if (primaryId && item.id === primaryId) hasPrimary = true;
    }
    if (overlap === 0) continue;
    if (
      !best
      || overlap > bestOverlap
      || (overlap === bestOverlap && hasPrimary && !bestHasPrimary)
    ) {
      best = cluster;
      bestOverlap = overlap;
      bestHasPrimary = hasPrimary;
    }
  }

  return best;
}

function createSvgElement(doc, tag, attrs = {}) {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.toLowerCase() === 'style') continue;
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  return node;
}

/**
 * Create an accessible SVG glyph element for a verified milestone kind strictly
 * via createElementNS (zero DOM HTML sinks, zero inline style attributes).
 */
export function createMilestoneGlyph(doc = globalThis.document, kind = 'pr-opened') {
  const spec = MILESTONE_KIND_SPECS[kind] ?? MILESTONE_KIND_SPECS['pr-opened'];
  const svg = createSvgElement(doc, 'svg', {
    class: `tl-pin-icon tl-pin-icon-${spec.kind}`,
    viewBox: spec.viewBox,
    'aria-hidden': 'true',
  });
  for (const shape of spec.shapes) {
    svg.append(createSvgElement(doc, shape.tag, shape.attrs));
  }
  return svg;
}
