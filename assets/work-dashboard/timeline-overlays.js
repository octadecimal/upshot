import {
  formatModelName,
  inferProvider,
  isSessionTask,
  providerDisplayName,
  taskToneColor,
} from './work-model.js';
import { computePointPosition, normalizePlanKey } from './timeline-model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const COLOR_MODES = Object.freeze(['status', 'model', 'plan']);
export const DEFAULT_CLUSTER_THRESHOLD_PCT = 2.5;

/** High-contrast categorical palette for Color by: Model (distinct from --amber waiting and --merged). */
export const MODEL_PALETTE = Object.freeze([
  '#5ce1b0',
  '#7cb6ff',
  '#ff9b71',
  '#52d6e8',
  '#a3e665',
  '#f48fb1',
  '#b99cff',
  '#38d9a9',
  '#8fa8ff',
  '#d4e157',
]);

const PROVIDER_MODEL_PALETTES = Object.freeze({
  codex: Object.freeze(['#5ce1b0', '#38d9a9', '#6ee7b7', '#2dd4bf']),
  antigravity: Object.freeze(['#7cb6ff', '#52d6e8', '#8fa8ff', '#67e8f9']),
  claude: Object.freeze(['#ff9b71', '#f48fb1', '#ffa8a8', '#ff85a1']),
  other: Object.freeze(['#a3e665', '#b99cff', '#c4b5fd', '#d4e157']),
});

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

/**
 * Build a deterministic, collision-minimized Map<normalizedModelKey, { key, label, provider, color }>
 * across all models present in a project's tasks/segments.
 */
export function createModelColorMap(items = []) {
  const descriptors = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const desc = normalizeModelDescriptor(item);
    if (!desc.known || descriptors.has(desc.key)) continue;
    descriptors.set(desc.key, desc);
  }
  const sortedKeys = [...descriptors.keys()].sort();
  const usedByProvider = new Map();
  const map = new Map();
  for (const key of sortedKeys) {
    const desc = descriptors.get(key);
    const palette = PROVIDER_MODEL_PALETTES[desc.provider] ?? PROVIDER_MODEL_PALETTES.other;
    if (!usedByProvider.has(desc.provider)) usedByProvider.set(desc.provider, new Set());
    const color = assignPaletteColor(key, palette, usedByProvider.get(desc.provider));
    map.set(key, { ...desc, color });
  }
  return map;
}

/**
 * Resolve a deterministic high-contrast color for a task, segment, or raw model string.
 */
export function resolveModelColor(input, modelColorMap = null) {
  const desc = normalizeModelDescriptor(input);
  if (!desc.known) return 'var(--dim)';
  if (modelColorMap?.has(desc.key)) return modelColorMap.get(desc.key).color;
  const palette = PROVIDER_MODEL_PALETTES[desc.provider] ?? PROVIDER_MODEL_PALETTES.other;
  return palette[hashKey(desc.key) % palette.length];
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
 */
export function resolvePlanBarColor(planNode, colorMode = 'status', context = {}) {
  const mode = resolveColorMode(colorMode);
  const defaultColor = planNode?.rollup?.color ?? 'var(--mint)';
  if (mode === 'plan') {
    const planId = planNode?.key || planNode?.plan?.name || '';
    return resolvePlanColor(planId, context?.planColorMap ?? null);
  }
  return defaultColor;
}

/**
 * Build a compact legend descriptor listing the active color swatches for the
 * current Color by mode and visible items.
 */
export function buildColorLegend(colorMode = 'status', context = {}) {
  const mode = resolveColorMode(colorMode);
  const plans = Array.isArray(context?.plans) ? context.plans : [];
  const tasks = Array.isArray(context?.tasks) ? context.tasks : [];
  const modelColorMap = context?.modelColorMap ?? null;
  const planColorMap = context?.planColorMap ?? null;

  let hasWaiting = false;
  let hasMerged = false;
  let hasImplementation = false;
  let hasReview = false;
  let hasFailed = false;
  let hasSession = false;
  let hasStale = false;
  let hasCompletedTask = false;
  let hasUnlinkedTask = false;
  let hasUnknownModel = false;

  const visibleModels = new Map();
  const visiblePlanKeys = new Map();

  for (const planNode of plans) {
    const key = planNode?.key || normalizePlanKey(planNode?.plan?.name);
    if (key && !visiblePlanKeys.has(key)) {
      visiblePlanKeys.set(key, planNode?.plan?.title || planNode?.plan?.name || key);
    }
    if (planNode?.rollup?.complete) hasMerged = true;
    else if (planNode?.rollup?.status === 'active') hasImplementation = true;

    for (const sliceNode of planNode?.slices ?? []) {
      const info = sliceNode?.segmentsInfo;
      if (info?.isMerged) hasMerged = true;
      if (info?.waitingMs > 0) hasWaiting = true;
      for (const seg of info?.segments ?? []) {
        if (seg.phase === 'waiting') hasWaiting = true;
        else if (seg.phase === 'merged') hasMerged = true;
        else if (seg.phase === 'failed') hasFailed = true;
        else if (seg.phase === 'review') hasReview = true;
        else if (seg.phase === 'implementation') hasImplementation = true;

        if (seg.phase === 'implementation' || seg.phase === 'review') {
          const desc = normalizeModelDescriptor(seg);
          if (desc.known) {
            visibleModels.set(desc.key, {
              key: desc.key,
              label: desc.label,
              color: resolveModelColor(seg, modelColorMap),
            });
          } else {
            hasUnknownModel = true;
          }
        }
      }
    }
  }

  for (const entry of tasks) {
    const task = entry?.task ?? entry;
    if (!task || typeof task !== 'object') continue;
    const evidence = entry?.evidence ?? task.activityEvidence ?? 'current';
    const session = isSessionTask(task);
    if (session) hasSession = true;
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

    const status = String(task.status || '').trim().toLowerCase();
    if (evidence === 'stale' || evidence === 'unverified') hasStale = true;
    else if (status === 'failed' || status === 'cancelled') hasFailed = true;
    else if (task.active === false || status === 'completed' || status === 'done') hasCompletedTask = true;
    else if (!session && String(task.role || '').toLowerCase().includes('review')) hasReview = true;
    else if (!session) hasImplementation = true;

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
    if (hasSession) swatches.push({ key: 'session', label: 'Ad-hoc session', color: 'var(--violet)' });
    if (hasFailed) swatches.push({ key: 'failed', label: 'Failed', color: 'var(--rose)' });
    if (hasCompletedTask && !hasMerged) swatches.push({ key: 'completed', label: 'Completed', color: 'var(--dim)' });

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
  if (hasSession) swatches.push({ key: '__session__', label: 'Ad-hoc session', color: 'var(--violet)' });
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
    if (current && (pin.pct - current.anchorPct) <= threshold) {
      current.items.push(pin);
    } else {
      groups.push({ anchorPct: pin.pct, items: [pin] });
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
