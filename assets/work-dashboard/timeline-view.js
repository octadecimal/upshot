import {
  formatHarnessName,
  formatModelName,
  formatSessionSource,
  inferProvider,
  isSessionTask,
  planToneColor,
  sliceToneColor,
  taskToneColor,
} from './work-model.js';
import {
  bindTimelineZoom,
  computeConcurrencySeries,
  computeNowLinePosition,
  computeZoomWindow,
  renderConcurrencySparkline,
} from './timeline-zoom.js';
import { createCollapseAllIcon, createExpandAllIcon, createProviderIcon } from './work-icons.js';
import {
  AD_HOC_PLAN_KEY,
  BOTTLENECK_WAIT_MS,
  MAX_ALL_RANGE_DAYS,
  MAX_ALL_RANGE_MS,
  MIN_BAR_WIDTH_PCT,
  TIMELINE_RANGES,
  buildTimelineHierarchy,
  collectConcurrencyIntervals,
  computeBarGeometry,
  computePlanRollup,
  computePointPosition,
  computeSliceSegments,
  computeSpanGeometry,
  computeTimelineRange,
  filterTasksByPlan,
  formatDuration,
  isPlanComplete,
  isTimelineTaskActive,
  normalizePlanKey,
  normalizeTimelineRange,
  partitionTimelineTasks,
  rangeButtonLabel,
  resolveTaskInterval,
} from './timeline-model.js';
import {
  COLOR_MODES,
  DEFAULT_CLUSTER_THRESHOLD_PCT,
  MILESTONE_KIND_SPECS,
  MODEL_PALETTE,
  PLAN_PALETTE,
  buildColorLegend,
  clusterMilestones,
  colorModeLabel,
  createMilestoneGlyph,
  createModelColorMap,
  createPlanColorMap,
  expandSegmentsForColorMode,
  findMatchingMilestoneCluster,
  normalizeModelDescriptor,
  projectMilestonesForRange,
  resolveColorMode,
  resolveModelColor,
  resolvePlanBarColor,
  resolvePlanColor,
  resolveSegmentColor,
  resolveTaskColor,
} from './timeline-overlays.js';

export {
  AD_HOC_PLAN_KEY,
  BOTTLENECK_WAIT_MS,
  COLOR_MODES,
  DEFAULT_CLUSTER_THRESHOLD_PCT,
  MAX_ALL_RANGE_DAYS,
  MAX_ALL_RANGE_MS,
  MILESTONE_KIND_SPECS,
  MIN_BAR_WIDTH_PCT,
  MODEL_PALETTE,
  PLAN_PALETTE,
  TIMELINE_RANGES,
  buildColorLegend,
  buildTimelineHierarchy,
  clusterMilestones,
  collectConcurrencyIntervals,
  colorModeLabel,
  computeBarGeometry,
  computePlanRollup,
  computePointPosition,
  computeSliceSegments,
  computeSpanGeometry,
  computeTimelineRange,
  createMilestoneGlyph,
  createModelColorMap,
  createPlanColorMap,
  expandSegmentsForColorMode,
  filterTasksByPlan,
  findMatchingMilestoneCluster,
  formatDuration,
  isPlanComplete,
  isTimelineTaskActive,
  normalizeModelDescriptor,
  normalizePlanKey,
  normalizeTimelineRange,
  partitionTimelineTasks,
  planToneColor,
  projectMilestonesForRange,
  rangeButtonLabel,
  resolveColorMode,
  resolveModelColor,
  resolvePlanBarColor,
  resolvePlanColor,
  resolveSegmentColor,
  resolveTaskColor,
  resolveTaskInterval,
  sliceToneColor,
  taskToneColor,
};

export const ready = true;

const SVG_NS = 'http://www.w3.org/2000/svg';
const DAY_MS = 24 * 60 * 60_000;
const MAX_STATE_CACHE_ENTRIES = 32;
const FOCUS_KEY_ATTRS = [
  'data-focus-key',
  'data-range',
  'data-tz',
  'data-view-mode',
  'data-color-mode',
  'data-pin-id',
  'data-reveal-merged',
  'data-plan-toggle',
  'data-plan-id',
  'data-slice-toggle',
  'data-slice-id',
  'data-task-id',
  'data-slice-jump',
  'data-history-summary',
];
const SLICE_STATE_LABELS = Object.freeze({
  proposed: 'Proposed',
  authorized: 'Authorized',
  'in progress': 'In progress',
  merged: 'Merged',
  'not kept': 'Not kept',
  superseded: 'Superseded',
});

const projectViewStateCache = new Map();

/** Clear module-level per-project timeline UI state cache (ranges, tz, view mode, collapse sets). */
export function resetTimelineStateCache() {
  projectViewStateCache.clear();
}

function projectCacheKey(state) {
  return state?.projectId ?? state?.project?.id ?? '__default__';
}

function saveProjectViewState(key, viewState) {
  if (!key) return;
  projectViewStateCache.delete(key);
  projectViewStateCache.set(key, {
    ...viewState,
    expandedPlans: new Set(viewState.expandedPlans ?? []),
    touchedPlans: new Set(viewState.touchedPlans ?? []),
    expandedSlices: new Set(viewState.expandedSlices ?? []),
    touchedSlices: new Set(viewState.touchedSlices ?? []),
  });
  while (projectViewStateCache.size > MAX_STATE_CACHE_ENTRIES) {
    const oldest = projectViewStateCache.keys().next().value;
    projectViewStateCache.delete(oldest);
  }
}

function isDescendant(root, target) {
  if (!root || !target) return false;
  if (typeof root.contains === 'function') return root.contains(target);
  let cur = target;
  while (cur) {
    if (cur === root) return true;
    cur = cur.parentNode;
  }
  return false;
}

function captureFocusKey(doc, root) {
  const active = doc?.activeElement;
  if (!active || !isDescendant(root, active)) return null;
  for (const attr of FOCUS_KEY_ATTRS) {
    const val = active.getAttribute?.(attr);
    if (val !== null && val !== undefined) {
      return { attr, value: String(val) };
    }
  }
  return null;
}

function findByAttr(node, attr, value) {
  if (!node) return null;
  if (node.getAttribute?.(attr) === value) return node;
  for (const child of node.children ?? []) {
    const match = findByAttr(child, attr, value);
    if (match) return match;
  }
  return null;
}

function restoreFocusKey(root, focusKey) {
  if (!focusKey) return;
  const target = findByAttr(root, focusKey.attr, focusKey.value);
  if (typeof target?.focus === 'function') {
    target.focus({ preventScroll: true });
  }
}

function make(doc, tag, className, ...children) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function makeButton(doc, className, onClick, ...children) {
  const node = make(doc, 'button', className, ...children);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

function makeSvg(doc, tag, attrs = {}) {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.toLowerCase() === 'style') continue;
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  return node;
}

function createMergeCapGlyph(doc, kind = 'slice') {
  const svg = makeSvg(doc, 'svg', {
    class: kind === 'plan' ? 'tl-cap-icon tl-cap-icon-plan' : 'tl-cap-icon',
    viewBox: '0 0 12 12',
    'aria-hidden': 'true',
  });
  svg.append(makeSvg(doc, 'polygon', {
    points: '6,1 11,6 6,11 1,6',
    fill: 'currentColor',
  }));
  if (kind === 'plan') {
    svg.append(makeSvg(doc, 'path', {
      d: 'M4.1 6.1 5.4 7.4 8.1 4.6',
      fill: 'none',
      stroke: '#0b0f14',
      'stroke-width': '1.4',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }));
  }
  return svg;
}

function safeGithubLink(doc, href, label) {
  try {
    const url = new URL(href);
    if (url.origin !== 'https://github.com' || url.username || url.password) return label;
    const link = make(doc, 'a', 'tl-insp-link', label);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch {
    return label;
  }
}

/** Resolve active timezone mode ('local' | 'utc') from uiPrefs and any manual override. */
export function resolveTimeZoneMode(uiPrefs, manualOverride = null) {
  if (manualOverride === 'local' || manualOverride === 'utc') return manualOverride;
  return uiPrefs?.timeZoneMode === 'utc' ? 'utc' : 'local';
}

function makeFormatter(options, timeZoneMode, localTimeZone) {
  const opts = { ...options };
  if (timeZoneMode === 'utc') {
    opts.timeZone = 'UTC';
  } else if (localTimeZone) {
    opts.timeZone = localTimeZone;
  }
  return new Intl.DateTimeFormat('en-US', opts);
}

/** Format a timestamp in the selected Local or UTC timezone. */
export function formatTimestamp(value, timeZoneMode = 'local', { includeDate = true, localTimeZone } = {}) {
  const ms = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  const fmt = makeFormatter(
    includeDate
      ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    timeZoneMode,
    localTimeZone,
  );
  const text = fmt.format(ms);
  return timeZoneMode === 'utc' ? `${text} UTC` : text;
}

/** Build 4 evenly spaced axis ticks ending with the zoom endpoint or 'Now' in Local or UTC time. */
export function formatAxisTicks(rangeInfo, timeZoneMode = 'local', { localTimeZone } = {}) {
  if (!rangeInfo?.validAxis || !Number.isFinite(rangeInfo.startMs) || !Number.isFinite(rangeInfo.endMs)) {
    return ['Timeline time unavailable'];
  }
  const dayFmt = makeFormatter({ year: 'numeric', month: '2-digit', day: '2-digit' }, timeZoneMode, localTimeZone);
  const precision = rangeInfo.isZoomed && rangeInfo.durationMs < 180_000 ? { second: '2-digit' } : {};
  const clockFmt = makeFormatter({ ...precision, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, timeZoneMode, localTimeZone);
  const dateClockFmt = makeFormatter({ ...precision, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, timeZoneMode, localTimeZone);
  const dateOnlyFmt = makeFormatter({ month: 'short', day: 'numeric' }, timeZoneMode, localTimeZone);
  const endDay = dayFmt.format(rangeInfo.endMs);
  const multiDay = rangeInfo.durationMs > DAY_MS;
  const longRange = rangeInfo.durationMs > 7 * DAY_MS;

  const ticks = [];
  for (let i = 0; i < 4; i += 1) {
    if (i === 3 && !rangeInfo.isZoomed) {
      ticks.push('Now');
      continue;
    }
    const ms = rangeInfo.startMs + (rangeInfo.durationMs * i) / 3;
    if (longRange && i !== 3) {
      ticks.push(dateOnlyFmt.format(ms));
    } else if (multiDay || dayFmt.format(ms) !== endDay) {
      ticks.push(dateClockFmt.format(ms));
    } else {
      ticks.push(clockFmt.format(ms));
    }
  }
  return ticks;
}

function formatStatusLabel(status) {
  if (typeof status !== 'string' || !status.trim()) return 'Unknown';
  const trimmed = status.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function formatSliceStateLabel(state) {
  if (typeof state !== 'string' || !state.trim()) return 'Unknown';
  const lower = state.trim().toLowerCase();
  return SLICE_STATE_LABELS[lower] ?? formatStatusLabel(state);
}

/** Build a hover tooltip string with formatted Local/UTC timestamps. */
export function formatTaskTooltip(task, evidence, taskObservedAt, timeZoneMode = 'local', { localTimeZone } = {}) {
  const isSession = isSessionTask(task);
  const parts = [task?.title || 'Assignment'];
  if (isSession) {
    const sourceLabel = formatSessionSource(task?.source);
    parts.push(sourceLabel ? `Session (${sourceLabel})` : 'Session');
  }
  const startStr = formatTimestamp(task?.startedAt, timeZoneMode, { includeDate: true, localTimeZone });
  const endStr = formatTimestamp(task?.endedAt, timeZoneMode, { includeDate: true, localTimeZone });
  const obsStr = formatTimestamp(taskObservedAt, timeZoneMode, { includeDate: true, localTimeZone });
  if (startStr) parts.push(`Started ${startStr}`);
  if (endStr) parts.push(`Ended ${endStr}`);
  else if (evidence === 'stale' && obsStr) parts.push(`Last observed ${obsStr}`);
  else if (evidence === 'unverified') parts.push('Unverified activity');
  else if (task?.active !== false && startStr) parts.push('Active');
  if (task?.sliceRef && !isSession) parts.push(`Slice ${task.sliceRef}`);
  return parts.join(' · ');
}

function formatPlanTooltip(planNode, timeZoneMode) {
  const { plan, rollup } = planNode;
  const parts = [plan.title || plan.name, rollup.pillLabel];
  const startStr = formatTimestamp(rollup.startMs, timeZoneMode, { includeDate: true });
  const endStr = formatTimestamp(rollup.completionCapAtMs ?? rollup.endMs, timeZoneMode, { includeDate: true });
  if (startStr) parts.push(`Started ${startStr}`);
  if (rollup.complete && endStr) parts.push(`Completed ${endStr}`);
  else if (endStr) parts.push(`Latest ${endStr}`);
  return parts.join(' · ');
}

function formatAdHocTooltip(rollup, timeZoneMode) {
  const parts = ['Ad-Hoc', rollup.pillLabel];
  if (rollup.sessionCount > 0) parts.push(`${rollup.sessionCount} ${rollup.sessionCount === 1 ? 'session' : 'sessions'}`);
  if (rollup.unlinkedCount > 0) parts.push(`${rollup.unlinkedCount} unlinked`);
  const startStr = formatTimestamp(rollup.startMs, timeZoneMode, { includeDate: true });
  const endStr = formatTimestamp(rollup.endMs, timeZoneMode, { includeDate: true });
  if (startStr) parts.push(`Started ${startStr}`);
  if (endStr && !rollup.hasActiveTasks) parts.push(`Ended ${endStr}`);
  return parts.join(' · ');
}

function formatSliceTooltip(sliceNode, timeZoneMode) {
  const { slice, segmentsInfo } = sliceNode;
  const parts = [`${slice.ref}: ${slice.title || slice.ref}`, formatSliceStateLabel(slice.state)];
  if (segmentsInfo.mergePr) parts.push(`PR #${segmentsInfo.mergePr}`);
  const startStr = formatTimestamp(slice.startedAt ?? segmentsInfo.startMs, timeZoneMode, { includeDate: true });
  const mergedStr = formatTimestamp(slice.mergedAt, timeZoneMode, { includeDate: true });
  if (startStr) parts.push(`Started ${startStr}`);
  if (mergedStr) parts.push(`Merged ${mergedStr}`);
  if (segmentsInfo.waitingMs > 0) {
    parts.push(`Waiting ${formatDuration(segmentsInfo.waitingMs)}${segmentsInfo.isBottleneck ? ' (bottleneck)' : ''}`);
  }
  return parts.join(' · ');
}

function buildAxis(doc, rangeInfo, timeZoneMode) {
  const axis = make(doc, 'div', 'axis');
  const ticksWrap = make(doc, 'div', 'axis-t');
  for (const label of formatAxisTicks(rangeInfo, timeZoneMode)) {
    ticksWrap.append(make(doc, 'span', '', label));
  }
  axis.append(make(doc, 'span', ''), ticksWrap, make(doc, 'span', ''));
  return axis;
}

function buildLegend(doc, colorMode, swatches) {
  const legend = make(doc, 'div', 'tl-legend');
  legend.setAttribute('role', 'list');
  legend.setAttribute('aria-label', `Color legend (${colorModeLabel(colorMode)})`);
  legend.setAttribute('data-color-legend', colorMode);
  for (const item of swatches) {
    const entry = make(doc, 'span', 'tl-legend-item');
    entry.setAttribute('role', 'listitem');
    entry.setAttribute('data-legend-key', item.key);
    const swatchClass = item.shape === 'diamond'
      ? 'tl-legend-swatch tl-legend-swatch-diamond'
      : item.dashed
        ? 'tl-legend-swatch tl-legend-swatch-dashed'
        : item.striped
          ? 'tl-legend-swatch tl-legend-swatch-striped'
          : item.rollup
            ? 'tl-legend-swatch tl-legend-swatch-rollup'
            : 'tl-legend-swatch';
    const swatch = make(doc, 'span', swatchClass);
    swatch.setAttribute('aria-hidden', 'true');
    swatch.style.setProperty('--c', item.color);
    entry.append(swatch, make(doc, 'span', 'tl-legend-label', item.label));
    legend.append(entry);
  }
  return legend;
}

function buildMilestoneStrip(doc, clusters, { timeZoneMode, selectedInspector, onInspectCluster }) {
  const row = make(doc, 'div', 'tl-milestone-row');
  row.setAttribute('data-milestone-strip', 'true');
  const label = make(doc, 'span', 'tl-milestone-label', 'Milestones');
  const track = make(doc, 'div', 'tl-milestone-track');
  track.setAttribute('role', 'group');
  track.setAttribute('aria-label', 'Timeline milestones');

  for (const cluster of clusters) {
    const isSelected = selectedInspector?.pinId === cluster.id
      || (selectedInspector?.kind === 'milestone' && selectedInspector.id === cluster.id);
    const btnClass = cluster.isCluster
      ? 'tl-pin tl-pin-cluster'
      : `tl-pin tl-pin-${cluster.kind}`;
    const pinBtn = makeButton(doc, btnClass, () => onInspectCluster(cluster));
    pinBtn.setAttribute('data-pin-id', cluster.id);
    pinBtn.setAttribute('data-pin-kind', cluster.isCluster ? 'cluster' : cluster.kind);
    pinBtn.setAttribute('data-pin-pct', cluster.pct.toFixed(2));
    if (cluster.isCluster) {
      pinBtn.setAttribute('data-cluster-count', String(cluster.count));
    }
    pinBtn.setAttribute('aria-pressed', String(isSelected));
    pinBtn.style.setProperty('--x', `${cluster.pct}%`);
    pinBtn.style.setProperty('--c', cluster.color);

    const tipLines = cluster.items.map(item => {
      const ts = formatTimestamp(item.atMs, timeZoneMode, { includeDate: true });
      return ts ? `${item.label} · ${ts}` : item.label;
    });
    pinBtn.title = tipLines.join('\n');
    pinBtn.setAttribute(
      'aria-label',
      cluster.isCluster
        ? `${cluster.count} milestones: ${cluster.items.map(i => i.label).join(', ')}`
        : tipLines[0],
    );

    if (cluster.isCluster) {
      pinBtn.append(
        createMilestoneGlyph(doc, cluster.primary.kind),
        make(doc, 'span', 'tl-pin-badge', cluster.badgeText),
      );
    } else {
      pinBtn.append(createMilestoneGlyph(doc, cluster.kind));
    }
    track.append(pinBtn);
  }

  const totalEvents = clusters.reduce((sum, c) => sum + c.count, 0);
  const countEl = make(
    doc,
    'span',
    'tl-milestone-count',
    `${totalEvents} ${totalEvents === 1 ? 'event' : 'events'}`,
  );
  row.append(label, track, countEl);
  return row;
}

function buildMilestoneInspectorNode(doc, cluster, {
  timeZoneMode,
  hierarchy,
  onInspectPlan,
  onInspectSlice,
}) {
  const card = make(doc, 'div', 'tl-insp-card');
  card.setAttribute('data-inspector-title', cluster.isCluster ? 'Milestone cluster' : 'Milestone details');
  card.setAttribute('data-milestone-inspector', cluster.isCluster ? 'cluster' : cluster.kind);

  const headLabel = cluster.isCluster
    ? `Milestones · ${cluster.count} events`
    : cluster.primary.kindLabel;
  const head = make(
    doc,
    'div',
    cluster.primary.kind === 'pr-merged' || cluster.primary.kind === 'plan-finished'
      ? 'insp-head tl-insp-head-merged'
      : 'insp-head',
    make(doc, 'span', '', headLabel),
    make(doc, 'span', 'sticky-tag', 'Sticky'),
  );
  head.style.setProperty('--c', cluster.color);

  const title = make(
    doc,
    'h4',
    'insp-title',
    cluster.isCluster ? `${cluster.count} milestones` : cluster.primary.label,
  );

  const list = make(doc, 'div', 'tl-ms-list');
  const planByKey = new Map((hierarchy?.plans ?? []).map(p => [p.key, p]));
  const sliceByRef = new Map();
  for (const planNode of hierarchy?.plans ?? []) {
    for (const sliceNode of planNode.slices) {
      sliceByRef.set(sliceNode.ref, sliceNode);
    }
  }

  for (const item of cluster.items) {
    const entry = make(doc, 'div', 'tl-ms-item');
    entry.setAttribute('data-milestone-kind', item.kind);
    const iconWrap = make(doc, 'span', 'tl-ms-icon', createMilestoneGlyph(doc, item.kind));
    iconWrap.style.setProperty('--c', item.color);

    const body = make(doc, 'div', 'tl-ms-body');
    body.append(make(doc, 'span', 'tl-ms-title', item.label));
    const metaParts = [item.kindLabel];
    const ts = formatTimestamp(item.atMs, timeZoneMode, { includeDate: true });
    if (ts) metaParts.push(ts);
    if (item.prNumber) metaParts.push(`PR #${item.prNumber}`);
    body.append(make(doc, 'span', 'tl-ms-meta', metaParts.join(' · ')));

    const linkedSlice = item.sliceRef ? sliceByRef.get(item.sliceRef) : null;
    const linkedPlan = !linkedSlice && item.planKey ? planByKey.get(item.planKey) : null;
    if (linkedSlice && onInspectSlice) {
      const jump = makeButton(
        doc,
        'insp-link tl-ms-jump',
        () => onInspectSlice(linkedSlice),
        `Inspect ${linkedSlice.ref}`,
      );
      jump.setAttribute('data-ms-inspect-slice', linkedSlice.ref);
      body.append(jump);
    } else if (linkedPlan && onInspectPlan) {
      const jump = makeButton(
        doc,
        'insp-link tl-ms-jump',
        () => onInspectPlan(linkedPlan),
        `Inspect ${linkedPlan.plan.title || linkedPlan.plan.name}`,
      );
      jump.setAttribute('data-ms-inspect-plan', linkedPlan.key);
      body.append(jump);
    }

    entry.append(iconWrap, body);
    list.append(entry);
  }

  card.append(head, title, list);
  return card;
}

function buildPlanInspectorNode(doc, planNode, { timeZoneMode, host, loadedSliceRefs, milestones = [] }) {
  const { plan, rollup, slices } = planNode;
  const card = make(doc, 'div', 'tl-insp-card');
  card.setAttribute('data-inspector-title', 'Plan details');

  const head = make(doc, 'div', rollup.complete ? 'insp-head tl-insp-head-merged' : 'insp-head',
    make(doc, 'span', '', rollup.complete ? 'Plan · Complete' : 'Plan'),
    make(doc, 'span', 'sticky-tag', 'Sticky'));
  if (rollup.complete) head.style.setProperty('--c', 'var(--merged)');

  const kv = make(doc, 'div', 'kv-box');
  const statusVal = make(doc, 'span', 'kv-val', rollup.complete ? 'Complete' : formatStatusLabel(plan.state || rollup.status));
  statusVal.style.setProperty('--c', rollup.color);
  kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Status'), statusVal));

  const progressText = rollup.inProgress > 0
    ? `${rollup.merged}/${rollup.total} merged · ${rollup.inProgress} active`
    : `${rollup.merged}/${rollup.total} merged`;
  kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Progress'), make(doc, 'span', 'kv-val', progressText)));

  const startedLabel = formatTimestamp(plan.startedAt ?? rollup.startMs, timeZoneMode, { includeDate: true });
  if (startedLabel) {
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Started'), make(doc, 'span', 'kv-val', startedLabel)));
  }
  if (rollup.complete) {
    const completedLabel = formatTimestamp(plan.completedAt ?? rollup.completionCapAtMs, timeZoneMode, { includeDate: true });
    if (completedLabel) {
      const compVal = make(doc, 'span', 'kv-val', completedLabel);
      compVal.style.setProperty('--c', 'var(--merged)');
      kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Completed'), compVal));
    }
  }

  if (slices.length > 0) {
    const sliceList = make(doc, 'div', 'kv-list');
    for (const sNode of slices) {
      const ref = sNode.slice.ref;
      const prSuffix = sNode.segmentsInfo.mergePr ? ` · PR #${sNode.segmentsInfo.mergePr}` : '';
      const label = `${ref} (${formatSliceStateLabel(sNode.slice.state)}${prSuffix})`;
      if (loadedSliceRefs.has(ref)) {
        sliceList.append(makeButton(doc, 'insp-link', () => host?.shell?.selectSlice?.(ref), label));
      } else {
        sliceList.append(make(doc, 'span', 'kv-val', label));
      }
    }
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Slices'), sliceList));
  }

  if (milestones.length > 0) {
    const msList = make(doc, 'div', 'kv-list');
    for (const m of milestones) {
      const label = (typeof m.label === 'string' && m.label.trim())
        ? m.label.trim()
        : (MILESTONE_KIND_SPECS[m.kind]?.label ?? m.kind ?? 'Milestone');
      const ts = formatTimestamp(m.at, timeZoneMode, { includeDate: true });
      const text = ts ? `${label} · ${ts}` : label;
      msList.append(make(doc, 'span', 'kv-val', text));
    }
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Milestones'), msList));
  }

  card.append(
    head,
    make(doc, 'h4', 'insp-title', plan.title || plan.name),
    kv,
  );
  return card;
}

function buildAdHocInspectorNode(doc, adHocTasks, rollup, { timeZoneMode }) {
  const card = make(doc, 'div', 'tl-insp-card');
  card.setAttribute('data-inspector-title', 'Ad-Hoc details');

  const head = make(doc, 'div', 'insp-head insp-head-session',
    make(doc, 'span', '', 'Ad-Hoc'),
    make(doc, 'span', 'sticky-tag', 'Sticky'));
  head.style.setProperty('--c', rollup.color);

  const kv = make(doc, 'div', 'kv-box');
  const statusVal = make(doc, 'span', 'kv-val', rollup.pillLabel);
  statusVal.style.setProperty('--c', rollup.color);
  kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Status'), statusVal));

  const countParts = [];
  if (rollup.sessionCount > 0) countParts.push(`${rollup.sessionCount} ${rollup.sessionCount === 1 ? 'session' : 'sessions'}`);
  if (rollup.unlinkedCount > 0) countParts.push(`${rollup.unlinkedCount} unlinked`);
  if (rollup.activeCount > 0) countParts.push(`${rollup.activeCount} active`);
  if (countParts.length > 0) {
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Scope'), make(doc, 'span', 'kv-val', countParts.join(' · '))));
  }

  const startedLabel = formatTimestamp(rollup.startMs, timeZoneMode, { includeDate: true });
  if (startedLabel) {
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Started'), make(doc, 'span', 'kv-val', startedLabel)));
  }
  const endedLabel = formatTimestamp(rollup.endMs, timeZoneMode, { includeDate: true });
  if (endedLabel && !rollup.hasActiveTasks) {
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Ended'), make(doc, 'span', 'kv-val', endedLabel)));
  }

  card.append(head, make(doc, 'h4', 'insp-title', `Ad-Hoc (${adHocTasks.length})`), kv);
  return card;
}

function buildSliceInspectorNode(doc, sliceNode, { timeZoneMode, host, canJumpSlice, milestones = [] }) {
  const { slice, segmentsInfo } = sliceNode;
  const color = sliceToneColor(slice);
  const card = make(doc, 'div', 'tl-insp-card');
  card.setAttribute('data-inspector-title', 'Slice details');

  const head = make(doc, 'div', segmentsInfo.isMerged ? 'insp-head tl-insp-head-merged' : 'insp-head',
    make(doc, 'span', '', slice.ref),
    make(doc, 'span', 'sticky-tag', 'Sticky'));
  head.style.setProperty('--c', color);

  const kv = make(doc, 'div', 'kv-box');
  const statusVal = make(doc, 'span', 'kv-val', formatSliceStateLabel(slice.state));
  statusVal.style.setProperty('--c', color);
  kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Status'), statusVal));

  const authLabel = formatTimestamp(slice.authorizedAt, timeZoneMode, { includeDate: true }) || slice.authorizedOn;
  if (authLabel) {
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Authorized'), make(doc, 'span', 'kv-val', authLabel)));
  }
  const startLabel = formatTimestamp(slice.startedAt, timeZoneMode, { includeDate: true });
  if (startLabel) {
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Started'), make(doc, 'span', 'kv-val', startLabel)));
  }
  const mergedLabel = formatTimestamp(slice.mergedAt, timeZoneMode, { includeDate: true });
  if (mergedLabel) {
    const mergedVal = make(doc, 'span', 'kv-val', mergedLabel);
    mergedVal.style.setProperty('--c', 'var(--merged)');
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Merged'), mergedVal));
  }

  const { phaseDurations, activeWorkMs, waitingMs, isBottleneck } = segmentsInfo;
  if (phaseDurations.implementation > 0) {
    const v = make(doc, 'span', 'kv-val', formatDuration(phaseDurations.implementation));
    v.style.setProperty('--c', 'var(--mint)');
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Implementation'), v));
  }
  if (phaseDurations.review > 0) {
    const v = make(doc, 'span', 'kv-val', formatDuration(phaseDurations.review));
    v.style.setProperty('--c', 'var(--sky)');
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Review'), v));
  }
  if (phaseDurations.failed > 0) {
    const v = make(doc, 'span', 'kv-val', formatDuration(phaseDurations.failed));
    v.style.setProperty('--c', 'var(--rose)');
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Failed'), v));
  }
  if (waitingMs > 0) {
    const waitText = isBottleneck ? `${formatDuration(waitingMs)} · Bottleneck` : formatDuration(waitingMs);
    const v = make(doc, 'span', 'kv-val', waitText);
    v.style.setProperty('--c', 'var(--amber)');
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Waiting'), v));
  }
  if (activeWorkMs > 0) {
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Active work'), make(doc, 'span', 'kv-val', formatDuration(activeWorkMs))));
  }

  const prs = Array.isArray(slice.prs) ? slice.prs : [];
  if (prs.length > 0) {
    const prList = make(doc, 'div', 'kv-list');
    for (const pr of prs) {
      const label = `PR #${pr.number}`;
      prList.append(pr.url ? safeGithubLink(doc, pr.url, label) : make(doc, 'span', 'kv-val', label));
    }
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Delivery'), prList));
  } else if (segmentsInfo.mergePr) {
    const prVal = make(doc, 'span', 'kv-val', `PR #${segmentsInfo.mergePr}`);
    prVal.style.setProperty('--c', 'var(--merged)');
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Delivery'), prVal));
  }

  if (milestones.length > 0) {
    const msList = make(doc, 'div', 'kv-list');
    for (const m of milestones) {
      const label = (typeof m.label === 'string' && m.label.trim())
        ? m.label.trim()
        : (MILESTONE_KIND_SPECS[m.kind]?.label ?? m.kind ?? 'Milestone');
      const ts = formatTimestamp(m.at, timeZoneMode, { includeDate: true });
      const text = ts ? `${label} · ${ts}` : label;
      msList.append(make(doc, 'span', 'kv-val', text));
    }
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Milestones'), msList));
  }

  if (slice.planUrl) {
    kv.append(make(doc, 'div', 'kv', make(doc, 'span', 'kv-label', 'Plan'), safeGithubLink(doc, slice.planUrl, 'Open plan section')));
  }

  const nodes = [
    head,
    make(doc, 'h4', 'insp-title', slice.title || slice.ref),
  ];
  if (isBottleneck) {
    const summaryText = activeWorkMs > 0
      ? `Bottleneck · Waiting ${formatDuration(waitingMs)} (${formatDuration(activeWorkMs)} active)`
      : `Bottleneck · Waiting ${formatDuration(waitingMs)}`;
    const callout = make(doc, 'div', 'tl-bottleneck-callout', summaryText);
    callout.setAttribute('data-bottleneck-badge', 'true');
    nodes.push(callout);
  }
  if (slice.summary) {
    nodes.push(make(doc, 'p', 'insp-desc', slice.summary));
  }
  nodes.push(kv);
  if (canJumpSlice) {
    const openBtn = makeButton(
      doc,
      'cta tl-open-slice-btn',
      () => host?.shell?.selectSlice?.(slice.ref),
      'Open slice in List →',
    );
    openBtn.setAttribute('data-open-slice', slice.ref);
    nodes.push(openBtn);
  }
  card.append(...nodes);
  return card;
}

function buildTaskItem(doc, entry, rangeInfo, ctx) {
  const { task, id, evidence, taskObservedAt } = entry;
  const {
    observedAt,
    selectedTaskId,
    selectedInspector,
    timeZoneMode,
    colorMode = 'status',
    colorContext = {},
    host,
    loadedSliceRefs,
    nested = false,
    onSelectTask,
  } = ctx;
  const isSession = isSessionTask(task);
  const sessionSource = isSession ? formatSessionSource(task?.source) : null;
  const statusColor = taskToneColor(task, evidence);
  const barColor = resolveTaskColor(task, evidence, colorMode, colorContext);
  const modelInfo = formatModelName(task?.model);
  const provider = inferProvider(task);
  const bar = computeBarGeometry(task, rangeInfo, {
    observedAt,
    evidence,
    assignmentsObservedAt: taskObservedAt,
  });

  const item = make(doc, 'div', nested ? 'tl-item tl-item-nested' : 'tl-item');
  const row = makeButton(doc, nested ? 't-row tl-task-nested' : 't-row', () => {
    onSelectTask?.();
    host?.shell?.selectTask?.(task);
  });
  row.setAttribute('data-task-id', id);
  if (isSession) row.setAttribute('data-kind', 'session');
  row.setAttribute('aria-pressed', String(!selectedInspector && selectedTaskId === id));
  row.title = formatTaskTooltip(task, evidence, taskObservedAt, timeZoneMode);

  const titleWrap = make(doc, 'span', 'tl-meta');
  const titleNode = make(doc, 'span', 'stitle', task?.title || 'Assignment');
  const subNode = make(doc, 'span', 'tl-model');
  if (isSession) {
    subNode.append(make(doc, 'span', 'tl-session-badge', 'Session'));
    if (sessionSource) {
      subNode.append(make(doc, 'span', 'tl-source-badge', sessionSource));
    }
    const modelOrHarness = task?.model
      ? modelInfo.label
      : (formatHarnessName(task?.harness) || modelInfo.label);
    subNode.append(createProviderIcon(provider, doc), modelOrHarness);
  } else {
    subNode.append(createProviderIcon(provider, doc), `${modelInfo.label}${task?.role ? ` · ${task.role}` : ''}`);
  }
  if (modelInfo.raw && modelInfo.raw !== modelInfo.label) {
    subNode.title = modelInfo.raw;
  }
  titleWrap.append(titleNode, subNode);

  const track = make(doc, 'span', 'gantt');
  track.setAttribute('aria-hidden', 'true');
  if (bar) {
    const pill = make(doc, 'span', 'gbar');
    pill.setAttribute('data-color-mode', colorMode);
    pill.style.setProperty('--x', `${bar.left}%`);
    pill.style.setProperty('--w', `${bar.width}%`);
    pill.style.setProperty('--c', barColor);
    track.append(pill);
  } else {
    const hasStart = Number.isFinite(Date.parse(task?.startedAt));
    const outsideLabel = evidence === 'unverified'
      ? 'Unverified'
      : !hasStart
        ? 'Untimed'
        : `Outside ${rangeInfo.label}`;
    track.append(make(doc, 'span', 'tl-outside', outsideLabel));
  }

  const statusWrap = make(doc, 'span', 'tl-status');
  const statusLabel = make(doc, 'span', 'tl-status-text', formatStatusLabel(task?.status));
  statusLabel.style.setProperty('--c', statusColor);
  statusWrap.append(statusLabel);
  if (evidence === 'stale') {
    const timeOnly = formatTimestamp(taskObservedAt, timeZoneMode, { includeDate: false });
    statusWrap.append(make(doc, 'span', 'tl-evidence', timeOnly ? `Stale · ${timeOnly}` : 'Stale'));
  } else if (evidence === 'unverified') {
    statusWrap.append(make(doc, 'span', 'tl-evidence', 'Unverified'));
  }

  row.append(titleWrap, track, statusWrap);
  item.append(row);

  // Scope slice-jump links strictly to slices present in the active project's loaded plans.
  const canJumpSlice = !nested && !isSession && Boolean(task?.sliceRef)
    && loadedSliceRefs.has(task.sliceRef);
  if (canJumpSlice) {
    const sliceBtn = makeButton(
      doc,
      'tl-slice-jump',
      () => host?.shell?.selectSlice?.(task.sliceRef),
      `↳ ${task.sliceRef}`,
    );
    sliceBtn.setAttribute('data-slice-jump', id);
    sliceBtn.title = `Inspect linked slice ${task.sliceRef}`;
    sliceBtn.setAttribute('aria-label', `Inspect linked slice ${task.sliceRef}`);
    item.append(make(doc, 'div', 'tl-row-actions', sliceBtn));
  }

  return item;
}

function buildPlanRow(doc, planNode, rangeInfo, ctx) {
  const { plan, key, rollup, slices } = planNode;
  const { expanded, onToggle, onInspect, selected, timeZoneMode, colorMode = 'status', colorContext = {} } = ctx;
  const planBarColor = resolvePlanBarColor(planNode, colorMode, colorContext);

  const shell = make(doc, 'div', rollup.complete ? 'tl-row-shell tl-plan-row tl-row-merged' : 'tl-row-shell tl-plan-row');
  shell.setAttribute('data-plan-key', key);

  const expander = makeButton(doc, 'tl-expander tl-plan-expander', onToggle, expanded ? '▾' : '▸');
  expander.setAttribute('data-plan-toggle', key);
  expander.setAttribute('aria-expanded', String(expanded));
  expander.setAttribute('aria-label', `${expanded ? 'Collapse' : 'Expand'} plan ${plan.title || plan.name}`);

  const row = makeButton(doc, 't-row tl-plan-btn', onInspect);
  row.setAttribute('data-plan-id', key);
  row.setAttribute('data-row-kind', 'plan');
  if (rollup.complete) row.setAttribute('data-merged', 'true');
  row.setAttribute('aria-pressed', String(selected));
  row.title = formatPlanTooltip(planNode, timeZoneMode);

  const titleWrap = make(doc, 'span', 'tl-meta');
  const titleNode = make(doc, 'span', 'stitle tl-plan-title', plan.title || plan.name);
  const subParts = [`${slices.length} ${slices.length === 1 ? 'slice' : 'slices'}`];
  if (rollup.inProgress > 0) subParts.push(`${rollup.inProgress} in progress`);
  const subNode = make(doc, 'span', 'tl-model', subParts.join(' · '));
  titleWrap.append(titleNode, subNode);

  const track = make(doc, 'span', 'gantt gantt-multi');
  track.setAttribute('aria-hidden', 'true');
  const barGeom = rollup.startMs !== null && rollup.endMs !== null && rollup.endMs > rollup.startMs
    ? computeSpanGeometry(rollup.startMs, rollup.endMs, rangeInfo)
    : null;
  const capPos = rollup.complete && Number.isFinite(rollup.completionCapAtMs)
    ? computePointPosition(rollup.completionCapAtMs, rangeInfo)
    : null;

  let renderedTrack = false;
  if (barGeom) {
    const planSegClass = rollup.complete
      ? 'tl-seg tl-seg-plan tl-seg-merged'
      : rollup.status === 'active'
        ? 'tl-seg tl-seg-plan tl-seg-ongoing'
        : 'tl-seg tl-seg-plan';
    const seg = make(doc, 'span', planSegClass);
    seg.setAttribute('data-phase', rollup.complete ? 'merged' : rollup.status);
    seg.setAttribute('data-color-mode', colorMode);
    seg.style.setProperty('--x', `${barGeom.left}%`);
    seg.style.setProperty('--w', `${barGeom.width}%`);
    seg.style.setProperty('--c', planBarColor);
    track.append(seg);
    renderedTrack = true;
  }
  if (capPos?.inside) {
    const cap = make(doc, 'span', 'tl-merge-cap tl-plan-cap', createMergeCapGlyph(doc, 'plan'));
    cap.setAttribute('data-completion-cap', 'true');
    cap.style.setProperty('--x', `${capPos.pct}%`);
    cap.style.setProperty('--c', 'var(--merged)');
    track.append(cap);
    renderedTrack = true;
  }
  if (!renderedTrack) {
    const outsideText = rollup.untimedComplete
      ? 'Complete · untimed'
      : rollup.startMs === null && rollup.completionCapAtMs === null
        ? 'Untimed'
        : `Outside ${rangeInfo.label}`;
    track.append(make(doc, 'span', rollup.untimedComplete ? 'tl-outside tl-merged-badge' : 'tl-outside', outsideText));
  }

  const statusWrap = make(doc, 'span', 'tl-status');
  if (rollup.complete) {
    const badge = make(doc, 'span', 'tl-merged-pill tl-plan-pill', rollup.total > 0 ? `Complete · ${rollup.merged}/${rollup.total} merged` : 'Complete');
    badge.style.setProperty('--c', 'var(--merged)');
    statusWrap.append(badge);
  } else {
    const statusText = make(doc, 'span', 'tl-status-text', rollup.pillLabel);
    statusText.style.setProperty('--c', rollup.color);
    statusWrap.append(statusText);
    if (rollup.inProgress > 0) {
      statusWrap.append(make(doc, 'span', 'tl-evidence', `${rollup.inProgress} active`));
    }
  }

  row.append(titleWrap, track, statusWrap);
  shell.append(expander, row);
  return shell;
}

function buildAdHocRow(doc, adHocTasks, rollup, rangeInfo, ctx) {
  const { expanded, onToggle, onInspect, selected, timeZoneMode, colorMode = 'status' } = ctx;
  const barColor = colorMode === 'model'
    ? 'var(--dim)'
    : colorMode === 'plan'
      ? (rollup.sessionCount > 0 ? 'var(--violet)' : 'var(--dim)')
      : rollup.barColor;

  const shell = make(doc, 'div', 'tl-row-shell tl-plan-row tl-adhoc-row');
  shell.setAttribute('data-plan-key', AD_HOC_PLAN_KEY);

  const expander = makeButton(doc, 'tl-expander tl-plan-expander', onToggle, expanded ? '▾' : '▸');
  expander.setAttribute('data-plan-toggle', AD_HOC_PLAN_KEY);
  expander.setAttribute('aria-expanded', String(expanded));
  expander.setAttribute('aria-label', `${expanded ? 'Collapse' : 'Expand'} Ad-Hoc tasks`);

  const row = makeButton(doc, 't-row tl-plan-btn tl-adhoc-btn', onInspect);
  row.setAttribute('data-plan-id', AD_HOC_PLAN_KEY);
  row.setAttribute('data-row-kind', 'adhoc');
  row.setAttribute('aria-pressed', String(selected));
  row.title = formatAdHocTooltip(rollup, timeZoneMode);

  const titleWrap = make(doc, 'span', 'tl-meta');
  const titleNode = make(doc, 'span', 'stitle tl-plan-title', 'Ad-Hoc');
  const subParts = [];
  if (rollup.sessionCount > 0) subParts.push(`${rollup.sessionCount} ${rollup.sessionCount === 1 ? 'session' : 'sessions'}`);
  if (rollup.unlinkedCount > 0) subParts.push(`${rollup.unlinkedCount} unlinked`);
  const subNode = make(doc, 'span', 'tl-model', subParts.join(' · ') || `${adHocTasks.length} tasks`);
  titleWrap.append(titleNode, subNode);

  const track = make(doc, 'span', 'gantt gantt-multi');
  track.setAttribute('aria-hidden', 'true');
  const barGeom = rollup.startMs !== null && rollup.endMs !== null && rollup.endMs >= rollup.startMs
    ? computeSpanGeometry(rollup.startMs, rollup.endMs, rangeInfo)
    : null;
  if (barGeom) {
    const seg = make(doc, 'span', 'tl-seg tl-seg-plan tl-seg-adhoc');
    seg.setAttribute('data-phase', rollup.status);
    seg.setAttribute('data-color-mode', colorMode);
    seg.style.setProperty('--x', `${barGeom.left}%`);
    seg.style.setProperty('--w', `${barGeom.width}%`);
    seg.style.setProperty('--c', barColor);
    track.append(seg);
  } else {
    track.append(make(doc, 'span', 'tl-outside', rollup.startMs === null ? 'Untimed' : `Outside ${rangeInfo.label}`));
  }

  const statusWrap = make(doc, 'span', 'tl-status');
  const statusText = make(doc, 'span', 'tl-status-text', rollup.pillLabel);
  statusText.style.setProperty('--c', rollup.color);
  statusWrap.append(statusText);
  if (rollup.activeCount > 0) {
    statusWrap.append(make(doc, 'span', 'tl-evidence', `${rollup.activeCount} active`));
  }

  row.append(titleWrap, track, statusWrap);
  shell.append(expander, row);
  return shell;
}

function buildSliceRow(doc, sliceNode, rangeInfo, ctx) {
  const { slice, segmentsInfo, tasks } = sliceNode;
  const { expanded, onToggle, onInspect, selected, timeZoneMode, colorMode = 'status', colorContext = {} } = ctx;
  const color = sliceToneColor(slice);
  const hasTasks = tasks.length > 0;

  const shell = make(
    doc,
    'div',
    segmentsInfo.isMerged ? 'tl-row-shell tl-slice-row tl-row-merged' : 'tl-row-shell tl-slice-row',
  );
  shell.setAttribute('data-slice-ref', slice.ref);
  if (segmentsInfo.isBottleneck) shell.setAttribute('data-bottleneck', 'true');

  if (hasTasks) {
    const expander = makeButton(doc, 'tl-expander tl-slice-expander', onToggle, expanded ? '▾' : '▸');
    expander.setAttribute('data-slice-toggle', slice.ref);
    expander.setAttribute('aria-expanded', String(expanded));
    expander.setAttribute('aria-label', `${expanded ? 'Collapse' : 'Expand'} slice ${slice.ref}`);
    shell.append(expander);
  }

  const row = makeButton(doc, 't-row tl-slice-btn', onInspect);
  row.setAttribute('data-slice-id', slice.ref);
  row.setAttribute('data-row-kind', 'slice');
  if (segmentsInfo.isMerged) row.setAttribute('data-merged', 'true');
  if (segmentsInfo.isBottleneck) row.setAttribute('data-bottleneck', 'true');
  row.setAttribute('aria-pressed', String(selected));
  row.title = formatSliceTooltip(sliceNode, timeZoneMode);

  const titleWrap = make(doc, 'span', 'tl-meta');
  const titleNode = make(doc, 'span', 'stitle tl-slice-title', slice.title || slice.ref);
  const subNode = make(doc, 'span', 'tl-model');
  subNode.append(make(doc, 'span', 'tl-slice-ref-tag', slice.ref));
  if (hasTasks) {
    subNode.append(` · ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`);
  }
  if (segmentsInfo.isBottleneck) {
    const waitBadge = make(doc, 'span', 'tl-wait-badge', `Bottleneck · Wait ${formatDuration(segmentsInfo.waitingMs)}`);
    waitBadge.setAttribute('data-bottleneck-badge', 'true');
    waitBadge.title = `Waiting ${formatDuration(segmentsInfo.waitingMs)} (bottleneck)`;
    subNode.append(waitBadge);
  }
  titleWrap.append(titleNode, subNode);

  const track = make(doc, 'span', 'gantt gantt-multi');
  track.setAttribute('aria-hidden', 'true');
  let renderedTrack = false;

  for (const seg of expandSegmentsForColorMode(segmentsInfo.segments, colorMode)) {
    const geom = computeSpanGeometry(seg.startMs, seg.endMs, rangeInfo);
    if (!geom) continue;
    const segColor = resolveSegmentColor(seg, slice, colorMode, {
      ...colorContext,
      planKey: sliceNode.planKey,
    });
    const segClass = seg.ongoing && seg.phase !== 'in-progress'
      ? `tl-seg tl-seg-${seg.phase} tl-seg-ongoing`
      : `tl-seg tl-seg-${seg.phase}`;
    const segEl = make(doc, 'span', segClass);
    segEl.setAttribute('data-phase', seg.phase);
    segEl.setAttribute('data-color-mode', colorMode);
    if (colorMode === 'model' && (seg.phase === 'implementation' || seg.phase === 'review')) {
      segEl.setAttribute('data-model-key', normalizeModelDescriptor(seg).key);
    }
    segEl.style.setProperty('--x', `${geom.left}%`);
    segEl.style.setProperty('--w', `${geom.width}%`);
    segEl.style.setProperty('--c', segColor);
    track.append(segEl);
    renderedTrack = true;
  }

  if (segmentsInfo.isMerged && Number.isFinite(segmentsInfo.mergeCapAtMs)) {
    const capPos = computePointPosition(segmentsInfo.mergeCapAtMs, rangeInfo);
    if (capPos?.inside) {
      const cap = make(doc, 'span', 'tl-merge-cap tl-slice-cap', createMergeCapGlyph(doc, 'slice'));
      cap.setAttribute('data-merge-cap', 'true');
      cap.style.setProperty('--x', `${capPos.pct}%`);
      cap.style.setProperty('--c', 'var(--merged)');
      track.append(cap);
      renderedTrack = true;
    }
  }

  if (segmentsInfo.untimedMerged && renderedTrack) {
    const capBadge = make(
      doc,
      'span',
      'tl-untimed-merge-cap tl-merged-badge',
      createMergeCapGlyph(doc, 'slice'),
      make(doc, 'span', '', 'Merged'),
    );
    capBadge.setAttribute('data-untimed-merge-cap', 'true');
    capBadge.style.setProperty('--c', 'var(--merged)');
    track.append(capBadge);
  }

  if (!renderedTrack) {
    if (segmentsInfo.untimedMerged) {
      track.append(make(doc, 'span', 'tl-outside tl-merged-badge', 'Merged · untimed'));
    } else if (segmentsInfo.segments.length > 0 || Number.isFinite(segmentsInfo.mergeCapAtMs)) {
      track.append(make(doc, 'span', 'tl-outside', `Outside ${rangeInfo.label}`));
    } else {
      track.append(make(doc, 'span', 'tl-outside', formatSliceStateLabel(slice.state)));
    }
  }

  const statusWrap = make(doc, 'span', 'tl-status');
  if (segmentsInfo.isMerged) {
    const mergedLabel = make(doc, 'span', 'tl-status-text', 'Merged');
    mergedLabel.style.setProperty('--c', 'var(--merged)');
    statusWrap.append(mergedLabel);
    if (segmentsInfo.mergePr) {
      const prPill = make(doc, 'span', 'tl-pr-pill', `PR #${segmentsInfo.mergePr}`);
      prPill.setAttribute('data-pr', String(segmentsInfo.mergePr));
      statusWrap.append(prPill);
    }
  } else {
    const statusLabel = make(doc, 'span', 'tl-status-text', formatSliceStateLabel(slice.state));
    statusLabel.style.setProperty('--c', color);
    statusWrap.append(statusLabel);
    if (segmentsInfo.waitingMs > 0) {
      statusWrap.append(make(
        doc,
        'span',
        segmentsInfo.isBottleneck ? 'tl-evidence tl-bottleneck-text' : 'tl-evidence',
        `Wait ${formatDuration(segmentsInfo.waitingMs)}`,
      ));
    }
  }

  row.append(titleWrap, track, statusWrap);
  shell.append(row);
  return shell;
}

function formatHiddenNote(hiddenUnlinked, hiddenSessions) {
  if (hiddenSessions === hiddenUnlinked) {
    return `${hiddenSessions} ad-hoc ${hiddenSessions === 1 ? 'session' : 'sessions'} hidden while filtering by plan — switch to All plans to view.`;
  }
  if (hiddenSessions > 0) {
    return `${hiddenUnlinked} unlinked tasks hidden while filtering by plan (including ${hiddenSessions} ad-hoc ${hiddenSessions === 1 ? 'session' : 'sessions'}) — switch to All plans to view.`;
  }
  return `${hiddenUnlinked} unlinked ${hiddenUnlinked === 1 ? 'task' : 'tasks'} hidden while filtering by plan.`;
}

/**
 * Mount the Interactive Timeline panel inside Shell C's workspace using the
 * frozen panel host contract: mountPanel(container, state, host) -> { update, destroy }.
 */
export function mountPanel(container, initialState, host) {
  const doc = container.ownerDocument ?? globalThis.document;
  const root = make(doc, 'section', 'tl-panel');
  root.setAttribute('aria-label', 'Project task timeline');
  container.replaceChildren(root);

  let currentState = initialState;
  let currentCacheKey = projectCacheKey(initialState);
  let lastSelectedTaskId = initialState?.selectedTaskId ?? null;
  const initialCached = projectViewStateCache.get(currentCacheKey);
  let customRange = initialCached?.customRange ?? null;
  let selectedRange = initialCached?.range ?? '30m';
  let lastPrefTz = resolveTimeZoneMode(initialState?.uiPrefs);
  let manualTimeZoneMode = initialCached?.manualTimeZoneMode ?? null;
  let timeZoneMode = resolveTimeZoneMode(initialState?.uiPrefs, manualTimeZoneMode);
  let historyOpen = Boolean(initialCached?.historyOpen);
  let preferredViewMode = initialCached?.viewMode ?? null; // 'plan' | 'flat' | null
  let colorMode = resolveColorMode(initialCached?.colorMode);
  let showMerged = initialCached?.showMerged !== undefined ? Boolean(initialCached.showMerged) : true;
  let expandedPlans = new Set(initialCached?.expandedPlans ?? []);
  let touchedPlans = new Set(initialCached?.touchedPlans ?? []);
  let expandedSlices = new Set(initialCached?.expandedSlices ?? []);
  let touchedSlices = new Set(initialCached?.touchedSlices ?? []);
  let selectedInspector = initialCached?.selectedInspector ?? null;
  let historyDetailsEl = null;
  let lastMilestoneClusters = [];

  const zoom = bindTimelineZoom(root, doc, changeRange);
  let clockTimer = null;
  let lastClockMs;

  function changeRange(next) {
    customRange = next;
    persistState();
    render({ syncInspector: selectedInspector?.kind === 'milestone' });
  }

  function syncClock() {
    if (currentState?.apiAvailable === true) {
      clockTimer ??= setInterval(() => {
        if (zoom.dragging || doc.hidden) return;
        if (!customRange || customRange.endMs >= lastClockMs) render();
      }, 10_000);
    } else if (clockTimer !== null) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  }

  function persistState() {
    if (historyDetailsEl) {
      historyOpen = Boolean(historyDetailsEl.open);
    }
    saveProjectViewState(currentCacheKey, {
      range: selectedRange,
      customRange,
      manualTimeZoneMode,
      historyOpen,
      viewMode: preferredViewMode,
      colorMode,
      showMerged,
      expandedPlans,
      touchedPlans,
      expandedSlices,
      touchedSlices,
      selectedInspector,
    });
  }

  function isPlanExpanded(planKey) {
    if (touchedPlans.has(planKey)) return expandedPlans.has(planKey);
    return true;
  }

  function isSliceExpanded(sliceNode) {
    if (touchedSlices.has(sliceNode.ref)) return expandedSlices.has(sliceNode.ref);
    return sliceNode.hasActiveTasks;
  }

  function milestonesForPlan(planKey) {
    const raw = Array.isArray(currentState?.project?.milestones) ? currentState.project.milestones : [];
    return raw.filter(m =>
      m
      && MILESTONE_KIND_SPECS[m.kind]
      && (showMerged || (m.kind !== 'pr-merged' && m.kind !== 'plan-finished'))
      && normalizePlanKey(m.plan || m.sliceRef || '') === planKey);
  }

  function milestonesForSlice(sliceRef) {
    const raw = Array.isArray(currentState?.project?.milestones) ? currentState.project.milestones : [];
    return raw.filter(m =>
      m
      && MILESTONE_KIND_SPECS[m.kind]
      && (showMerged || (m.kind !== 'pr-merged' && m.kind !== 'plan-finished'))
      && m.sliceRef === sliceRef);
  }

  function inspectPlanNode(planNode, hierarchy, { pinId = null, openMobile } = {}) {
    selectedInspector = { kind: 'plan', key: planNode.key, ...(pinId ? { pinId } : {}) };
    persistState();
    const node = buildPlanInspectorNode(doc, planNode, {
      timeZoneMode,
      host,
      loadedSliceRefs: hierarchy.loadedSliceRefs,
      milestones: milestonesForPlan(planNode.key),
    });
    if (openMobile !== undefined) host?.shell?.setInspector?.(node, { openMobile });
    else host?.shell?.setInspector?.(node);
  }

  function inspectAdHocNode(hierarchy, { openMobile } = {}) {
    if (!hierarchy.adHocRollup || !hierarchy.adHocTasks.length) return;
    selectedInspector = { kind: 'adhoc' };
    persistState();
    const node = buildAdHocInspectorNode(doc, hierarchy.adHocTasks, hierarchy.adHocRollup, { timeZoneMode });
    if (openMobile !== undefined) host?.shell?.setInspector?.(node, { openMobile });
    else host?.shell?.setInspector?.(node);
  }

  function inspectSliceNode(sliceNode, hierarchy, { pinId = null, openMobile } = {}) {
    selectedInspector = { kind: 'slice', ref: sliceNode.ref, ...(pinId ? { pinId } : {}) };
    persistState();
    const node = buildSliceInspectorNode(doc, sliceNode, {
      timeZoneMode,
      host,
      canJumpSlice: hierarchy.loadedSliceRefs.has(sliceNode.ref),
      milestones: milestonesForSlice(sliceNode.ref),
    });
    if (openMobile !== undefined) host?.shell?.setInspector?.(node, { openMobile });
    else host?.shell?.setInspector?.(node);
  }

  function inspectMilestoneCluster(cluster, hierarchy, { openMobile } = {}) {
    if (!cluster.isCluster) {
      const single = cluster.primary;
      if (single.sliceRef) {
        for (const planNode of hierarchy.plans) {
          const sliceNode = planNode.slices.find(s => s.ref === single.sliceRef);
          if (sliceNode) {
            inspectSliceNode(sliceNode, hierarchy, { pinId: cluster.id, openMobile });
            return;
          }
        }
      }
      if (single.planKey) {
        const planNode = hierarchy.plans.find(p => p.key === single.planKey);
        if (planNode) {
          inspectPlanNode(planNode, hierarchy, { pinId: cluster.id, openMobile });
          return;
        }
      }
    }
    selectedInspector = {
      kind: 'milestone',
      id: cluster.id,
      pinId: cluster.id,
      memberIds: cluster.items.map(item => item.id),
      primaryId: cluster.primary?.id ?? cluster.items[0]?.id ?? null,
    };
    persistState();
    const node = buildMilestoneInspectorNode(doc, cluster, {
      timeZoneMode,
      hierarchy,
      onInspectPlan: planNode => {
        inspectPlanNode(planNode, hierarchy);
        render();
      },
      onInspectSlice: sliceNode => {
        inspectSliceNode(sliceNode, hierarchy);
        render();
      },
    });
    if (openMobile !== undefined) host?.shell?.setInspector?.(node, { openMobile });
    else host?.shell?.setInspector?.(node);
  }

  function syncSelectedInspector(hierarchy, milestoneClusters = []) {
    if (!selectedInspector) return;
    if (selectedInspector.kind === 'adhoc') {
      if (hierarchy.adHocRollup && hierarchy.adHocTasks.length > 0) {
        host?.shell?.setInspector?.(
          buildAdHocInspectorNode(doc, hierarchy.adHocTasks, hierarchy.adHocRollup, { timeZoneMode }),
          { openMobile: false },
        );
        return;
      }
    } else if (selectedInspector.kind === 'plan') {
      const planNode = hierarchy.plans.find(p => p.key === selectedInspector.key);
      if (planNode) {
        host?.shell?.setInspector?.(
          buildPlanInspectorNode(doc, planNode, {
            timeZoneMode,
            host,
            loadedSliceRefs: hierarchy.loadedSliceRefs,
            milestones: milestonesForPlan(planNode.key),
          }),
          { openMobile: false },
        );
        return;
      }
    } else if (selectedInspector.kind === 'slice') {
      for (const planNode of hierarchy.plans) {
        const sliceNode = planNode.slices.find(s => s.ref === selectedInspector.ref);
        if (sliceNode) {
          host?.shell?.setInspector?.(
            buildSliceInspectorNode(doc, sliceNode, {
              timeZoneMode,
              host,
              canJumpSlice: hierarchy.loadedSliceRefs.has(sliceNode.ref),
              milestones: milestonesForSlice(sliceNode.ref),
            }),
            { openMobile: false },
          );
          return;
        }
      }
    } else if (selectedInspector.kind === 'milestone') {
      const cluster = findMatchingMilestoneCluster(milestoneClusters, selectedInspector);
      if (cluster) {
        const nextMemberIds = cluster.items.map(item => item.id);
        const nextPrimaryId = cluster.primary?.id ?? cluster.items[0]?.id ?? null;
        if (
          cluster.id !== selectedInspector.id
          || selectedInspector.pinId !== cluster.id
          || selectedInspector.primaryId !== nextPrimaryId
          || (selectedInspector.memberIds?.length ?? 0) !== nextMemberIds.length
        ) {
          selectedInspector = {
            kind: 'milestone',
            id: cluster.id,
            pinId: cluster.id,
            memberIds: nextMemberIds,
            primaryId: nextPrimaryId,
          };
          persistState();
        }
        host?.shell?.setInspector?.(
          buildMilestoneInspectorNode(doc, cluster, {
            timeZoneMode,
            hierarchy,
            onInspectPlan: planNode => {
              inspectPlanNode(planNode, hierarchy);
              render();
            },
            onInspectSlice: sliceNode => {
              inspectSliceNode(sliceNode, hierarchy);
              render();
            },
          }),
          { openMobile: false },
        );
        return;
      }
    }
    selectedInspector = null;
    persistState();
    host?.shell?.setInspector?.(null, { openMobile: false });
  }

  function buildRevealMergedPrompt(text) {
    const prompt = make(doc, 'div', 'tl-note tl-merged-prompt', make(doc, 'span', '', text));
    const revealBtn = makeButton(doc, 'tl-inline-btn', () => {
      showMerged = true;
      persistState();
      render({ syncInspector: true });
    }, 'Show merged');
    revealBtn.setAttribute('data-reveal-merged', 'true');
    prompt.append(revealBtn);
    return prompt;
  }

  function render({ syncInspector = false } = {}) {
    if (historyDetailsEl) {
      historyOpen = Boolean(historyDetailsEl.open);
    }
    const focusKey = captureFocusKey(doc, root);
    if (focusKey?.attr === 'data-pin-id') {
      const prevCluster = lastMilestoneClusters.find(c => c.id === focusKey.value);
      if (prevCluster) {
        focusKey.clusterMeta = {
          id: prevCluster.id,
          memberIds: prevCluster.items.map(item => item.id),
          primaryId: prevCluster.primary?.id ?? prevCluster.items[0]?.id ?? null,
        };
      }
    }
    const rootScroll = root.scrollTop;
    const containerScroll = container.scrollTop;
    historyDetailsEl = null;
    root.replaceChildren();

    const project = currentState?.project;
    const snapshot = currentState?.snapshot;
    const planFilter = currentState?.planFilter ?? 'all';
    const tasks = Array.isArray(project?.tasks) ? project.tasks : [];
    const liveNowMs = currentState?.apiAvailable === true ? Date.now() : undefined;
    const obsMs = Date.parse(snapshot?.observedAt);
    const effectiveObservedAt = Number.isFinite(obsMs) && Number.isFinite(liveNowMs) && liveNowMs > obsMs
      ? new Date(liveNowMs).toISOString()
      : snapshot?.observedAt;
    const hierarchy = buildTimelineHierarchy(project, {
      planFilter,
      showMerged,
      observedAt: effectiveObservedAt,
    });
    const effectiveViewMode = hierarchy.hasPlans ? (preferredViewMode ?? 'plan') : 'flat';

    // Filter tasks for Flat mode (and task starts for range calculation).
    const filteredFlat = filterTasksByPlan(tasks, planFilter);
    let flatVisible = filteredFlat.visible;
    if (!showMerged && hierarchy.hasPlans) {
      const slices = Array.isArray(project?.slices?.slices) ? project.slices.slices : [];
      const plans = Array.isArray(project?.slices?.plans) ? project.slices.plans : [];
      const sliceByRef = new Map(slices.filter(s => s?.ref).map(s => [s.ref, s]));
      const slicesByPlan = new Map();
      for (const s of slices) {
        const k = normalizePlanKey(s?.plan || s?.ref);
        if (!k) continue;
        if (!slicesByPlan.has(k)) slicesByPlan.set(k, []);
        slicesByPlan.get(k).push(s);
      }
      const completePlans = new Set(
        plans.filter(p => isPlanComplete(p, slicesByPlan.get(normalizePlanKey(p?.name)) ?? [])).map(p => normalizePlanKey(p.name)),
      );
      flatVisible = flatVisible.filter(task => {
        if (isSessionTask(task) || !task?.sliceRef) return true;
        const sl = sliceByRef.get(task.sliceRef);
        if (sl?.state === 'merged') return false;
        const pk = normalizePlanKey(task.sliceRef);
        return !(pk && completePlans.has(pk));
      });
    }

    const rawMilestones = Array.isArray(project?.milestones) ? project.milestones : [];
    const filteredMilestoneMs = [];
    if (rawMilestones.length > 0) {
      const isFiltered = Boolean(planFilter && planFilter !== 'all');
      const targetKey = isFiltered ? normalizePlanKey(planFilter) : '';
      for (const m of rawMilestones) {
        if (!m || typeof m !== 'object' || !MILESTONE_KIND_SPECS[m.kind]) continue;
        if (!showMerged && (m.kind === 'pr-merged' || m.kind === 'plan-finished')) continue;
        const mk = normalizePlanKey(m.plan || m.sliceRef || '');
        if (isFiltered && (!mk || mk !== targetKey)) continue;
        const ms = Date.parse(m.at);
        if (Number.isFinite(ms)) filteredMilestoneMs.push(ms);
      }
    }

    const lifecycleTimestamps = effectiveViewMode === 'plan'
      ? [...hierarchy.visibleLifecycleTimestamps, ...filteredMilestoneMs]
      : filteredMilestoneMs;
    const options = {
      lifecycleTimestamps,
      nowMs: liveNowMs,
    };
    const preset = computeTimelineRange(flatVisible, snapshot?.observedAt, selectedRange, options);
    const rangeInfo = customRange
      ? computeTimelineRange(flatVisible, snapshot?.observedAt, selectedRange, { ...options, customRange })
      : preset;
    lastClockMs = rangeInfo.nowMs;
    zoom.update(rangeInfo, null);

    const projectedPins = projectMilestonesForRange(rawMilestones, rangeInfo, {
      planFilter,
      showMerged,
    });
    const milestoneClusters = clusterMilestones(projectedPins);
    lastMilestoneClusters = milestoneClusters;

    if (
      focusKey?.attr === 'data-pin-id'
      && focusKey.clusterMeta
      && !milestoneClusters.some(c => c.id === focusKey.value)
    ) {
      const matchedCluster = findMatchingMilestoneCluster(milestoneClusters, focusKey.clusterMeta);
      if (matchedCluster) {
        focusKey.value = matchedCluster.id;
      }
    }

    if (syncInspector) {
      syncSelectedInspector(hierarchy, milestoneClusters);
    }

    const allSegmentSources = [];
    for (const planNode of hierarchy.plans) {
      for (const sliceNode of planNode.slices) {
        for (const seg of expandSegmentsForColorMode(sliceNode.segmentsInfo.segments, 'model')) {
          if (seg.phase === 'implementation' || seg.phase === 'review') {
            allSegmentSources.push(seg);
          }
        }
      }
    }
    const planDefs = [
      ...(Array.isArray(project?.slices?.plans) ? project.slices.plans : []),
      ...hierarchy.plans.map(p => p.plan),
    ];
    const colorContext = {
      modelColorMap: createModelColorMap([...tasks, ...allSegmentSources]),
      planColorMap: createPlanColorMap(planDefs),
    };

    const hiddenUnlinked = effectiveViewMode === 'plan' ? hierarchy.hiddenUnlinked : filteredFlat.hiddenUnlinked;
    const hiddenSessions = effectiveViewMode === 'plan' ? hierarchy.hiddenSessions : filteredFlat.hiddenSessions;

    // Toolbar controls
    const head = make(doc, 'div', 'tl-head');
    const controls = make(doc, 'div', 'tl-controls');

    if (hierarchy.hasPlans) {
      const viewSeg = make(doc, 'div', 'seg tl-view-seg');
      viewSeg.setAttribute('role', 'group');
      viewSeg.setAttribute('aria-label', 'Timeline layout');
      for (const [mode, label] of [['plan', 'By Plan'], ['flat', 'Flat']]) {
        const b = makeButton(doc, '', () => {
          if (effectiveViewMode === mode) return;
          preferredViewMode = mode;
          persistState();
          render();
        }, label);
        b.setAttribute('data-view-mode', mode);
        b.setAttribute('aria-pressed', String(effectiveViewMode === mode));
        viewSeg.append(b);
      }

      const mergedBtn = makeButton(doc, 'chip tl-merged-toggle', () => {
        showMerged = !showMerged;
        persistState();
        render({ syncInspector: true });
      }, 'Show merged');
      mergedBtn.setAttribute('data-focus-key', 'show-merged');
      mergedBtn.setAttribute('data-show-merged', String(showMerged));
      mergedBtn.setAttribute('aria-pressed', String(showMerged));
      controls.append(viewSeg, mergedBtn);
    }

    if (effectiveViewMode === 'plan' && (hierarchy.plans.length > 0 || hierarchy.adHocTasks.length > 0)) {
      const expandGroup = make(doc, 'div', 'seg tl-expand-controls');
      expandGroup.setAttribute('role', 'group');
      expandGroup.setAttribute('aria-label', 'Expand or collapse groups');

      const expandAllBtn = makeButton(doc, '', () => {
        if (hierarchy.adHocTasks.length > 0) {
          touchedPlans.add(AD_HOC_PLAN_KEY);
          expandedPlans.add(AD_HOC_PLAN_KEY);
        }
        for (const planNode of hierarchy.plans) {
          touchedPlans.add(planNode.key);
          expandedPlans.add(planNode.key);
          for (const sliceNode of planNode.slices) {
            touchedSlices.add(sliceNode.ref);
            expandedSlices.add(sliceNode.ref);
          }
        }
        persistState();
        render();
      }, createExpandAllIcon(doc));
      expandAllBtn.setAttribute('data-focus-key', 'expand-all');
      expandAllBtn.setAttribute('data-expand-all', 'true');
      expandAllBtn.title = 'Expand all';
      expandAllBtn.setAttribute('aria-label', 'Expand all');

      const collapseAllBtn = makeButton(doc, '', () => {
        if (hierarchy.adHocTasks.length > 0) {
          touchedPlans.add(AD_HOC_PLAN_KEY);
          expandedPlans.delete(AD_HOC_PLAN_KEY);
        }
        for (const planNode of hierarchy.plans) {
          touchedPlans.add(planNode.key);
          expandedPlans.delete(planNode.key);
          for (const sliceNode of planNode.slices) {
            touchedSlices.add(sliceNode.ref);
            expandedSlices.delete(sliceNode.ref);
          }
        }
        persistState();
        render();
      }, createCollapseAllIcon(doc));
      collapseAllBtn.setAttribute('data-focus-key', 'collapse-all');
      collapseAllBtn.setAttribute('data-collapse-all', 'true');
      collapseAllBtn.title = 'Collapse all';
      collapseAllBtn.setAttribute('aria-label', 'Collapse all');

      expandGroup.append(expandAllBtn, collapseAllBtn);
      controls.append(expandGroup);
    }

    const colorWrap = make(doc, 'div', 'tl-color-control');
    colorWrap.append(make(doc, 'span', 'tl-control-label', 'Color by'));
    const colorSeg = make(doc, 'div', 'seg tl-color-seg');
    colorSeg.setAttribute('role', 'group');
    colorSeg.setAttribute('aria-label', 'Color by');
    for (const mode of COLOR_MODES) {
      const b = makeButton(doc, '', () => {
        if (colorMode === mode) return;
        colorMode = mode;
        persistState();
        render();
      }, colorModeLabel(mode));
      b.setAttribute('data-color-mode', mode);
      b.setAttribute('aria-pressed', String(colorMode === mode));
      colorSeg.append(b);
    }
    colorWrap.append(colorSeg);

    const rangeSeg = make(doc, 'div', 'seg');
    rangeSeg.setAttribute('role', 'group');
    rangeSeg.setAttribute('aria-label', 'Timeline range');
    for (const r of TIMELINE_RANGES) {
      const b = makeButton(doc, '', () => {
        if (selectedRange === r && !customRange) return;
        customRange = null;
        selectedRange = r;
        persistState();
        render({ syncInspector: selectedInspector?.kind === 'milestone' });
      }, rangeButtonLabel(r));
      b.setAttribute('data-range', r);
      b.setAttribute('aria-pressed', String(!customRange && selectedRange === r));
      rangeSeg.append(b);
    }

    const tzSeg = make(doc, 'div', 'seg');
    tzSeg.setAttribute('role', 'group');
    tzSeg.setAttribute('aria-label', 'Timeline timezone');
    for (const [mode, label] of [['local', 'Local'], ['utc', 'UTC']]) {
      const b = makeButton(doc, '', () => {
        if (timeZoneMode === mode) return;
        timeZoneMode = mode;
        manualTimeZoneMode = mode;
        persistState();
        render({ syncInspector: true });
      }, label);
      b.setAttribute('data-tz', mode);
      b.setAttribute('aria-pressed', String(timeZoneMode === mode));
      tzSeg.append(b);
    }

    controls.append(colorWrap, rangeSeg, tzSeg);
    if (rangeInfo.validAxis) {
      const group = make(doc, 'div', 'seg tl-zoom');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', 'Timeline zoom');
      function action(key, label, title, run, disabled = false) {
        const button = makeButton(doc, '', run, label);
        button.setAttribute('data-focus-key', key);
        button.setAttribute('aria-label', title);
        button.title = title;
        button.disabled = disabled;
        group.append(button);
      }
      action('zoom-in', '+', 'Zoom in', () => changeRange(computeZoomWindow(rangeInfo, 25, 75)),
        rangeInfo.durationMs <= 60_000);
      action('zoom-out', '−', 'Zoom out', () => {
        const width = rangeInfo.durationMs * 2;
        if (width >= preset.durationMs) return changeRange(null);
        const left = Math.max(preset.startMs, Math.min(preset.endMs - width,
          Math.round(rangeInfo.startMs - rangeInfo.durationMs / 2)));
        changeRange({ startMs: left, endMs: left + width });
      }, !customRange);
      action('reset-zoom', 'Reset zoom', 'Reset zoom', () => changeRange(null), !customRange);
      if (rangeInfo.isZoomed && rangeInfo.nowMs > rangeInfo.endMs) {
        action('jump-now', 'Jump to Now →', 'Jump to Now', () => changeRange(null));
      }
      controls.append(group);
    }
    head.append(controls);
    const stickyHeader = make(doc, 'div', 'tl-sticky-header', head);
    root.append(stickyHeader);

    if (hiddenUnlinked > 0) {
      root.append(make(doc, 'p', 'tl-note', formatHiddenNote(hiddenUnlinked, hiddenSessions)));
    }

    if (hierarchy.selectedPlanHiddenByMerged) {
      root.append(buildRevealMergedPrompt(
        `${hierarchy.selectedPlanTitle || planFilter} is merged and hidden while Show merged is off.`,
      ));
    }

    function createAxisOverlayLayer() {
      const brush = make(doc, 'div', 'tl-brush');
      brush.hidden = true;
      const layer = make(doc, 'div', 'tl-overlay', brush);
      const now = computeNowLinePosition(rangeInfo, rangeInfo.nowMs);
      if (now !== null) {
        const line = make(doc, 'div', 'tl-now-line');
        line.style.setProperty('--now', now + '%');
        layer.append(line);
      }
      const overlay = make(doc, 'div', 'axis tl-layer', layer);
      overlay.setAttribute('aria-hidden', 'true');
      return { overlay, brush };
    }

    function startChart(legendNode = null) {
      if (legendNode) stickyHeader.append(legendNode);
      const chartHead = make(doc, 'div', 'tl-chart-head');
      const chart = make(doc, 'div', 'tl-chart');
      const brushes = [];

      if (rangeInfo.validAxis) {
        const intervals = collectConcurrencyIntervals(project, { planFilter, showMerged, observedAt: effectiveObservedAt });
        const series = computeConcurrencySeries(intervals, rangeInfo);
        const peak = make(doc, 'strong', 'tl-peak', `Peak ${series.peak}`);
        if (series.peakAt !== null) peak.title = formatTimestamp(series.peakAt, timeZoneMode);
        const spark = make(doc, 'div', 'axis tl-spark',
          make(doc, 'div', 'tl-concurrency', 'Concurrent', peak), renderConcurrencySparkline(doc, series));
        const headOverlay = createAxisOverlayLayer();
        const bodyOverlay = createAxisOverlayLayer();
        brushes.push(headOverlay.brush, bodyOverlay.brush);
        chartHead.append(spark, headOverlay.overlay);
        chart.append(bodyOverlay.overlay);
      }
      if (milestoneClusters.length > 0) {
        chartHead.append(buildMilestoneStrip(doc, milestoneClusters, {
          timeZoneMode,
          selectedInspector,
          onInspectCluster: cluster => {
            inspectMilestoneCluster(cluster, hierarchy);
            render();
          },
        }));
      }
      chartHead.append(buildAxis(doc, rangeInfo, timeZoneMode));
      stickyHeader.append(chartHead);
      zoom.update(rangeInfo, brushes);
      root.append(chart);
      return chart;
    }

    const rowCtx = {
      observedAt: effectiveObservedAt,
      selectedTaskId: currentState?.selectedTaskId,
      selectedInspector,
      timeZoneMode,
      colorMode,
      colorContext,
      host,
      loadedSliceRefs: hierarchy.loadedSliceRefs,
      onSelectTask() {
        selectedInspector = null;
        persistState();
      },
    };

    if (effectiveViewMode === 'plan') {
      const hasAnyRows = hierarchy.plans.length > 0
        || hierarchy.sessions.length > 0
        || hierarchy.unlinkedTasks.length > 0;

      if (rangeInfo.notice && hasAnyRows) {
        root.append(make(doc, 'p', 'tl-note', rangeInfo.notice));
      }

      if (!hasAnyRows) {
        if (milestoneClusters.length > 0) {
          startChart();
        }
        if (!hierarchy.selectedPlanHiddenByMerged) {
          if (!showMerged && (hierarchy.hiddenMergedPlans > 0 || hierarchy.hiddenMergedSlices > 0)) {
            root.append(buildRevealMergedPrompt('Merged plans are hidden while Show merged is off.'));
          } else {
            root.append(make(doc, 'p', 'tl-empty', 'No plans or tasks in this view.'));
          }
        }
        root.scrollTop = rootScroll;
        container.scrollTop = containerScroll;
        restoreFocusKey(root, focusKey);
        return;
      }

      const visiblePlansForLegend = [];
      const visibleNestedTasks = [];
      for (const planNode of hierarchy.plans) {
        const planExpanded = isPlanExpanded(planNode.key);
        visiblePlansForLegend.push({
          ...planNode,
          slices: planExpanded ? planNode.slices : [],
        });
        if (planExpanded) {
          for (const sliceNode of planNode.slices) {
            if (isSliceExpanded(sliceNode)) {
              visibleNestedTasks.push(...sliceNode.tasks);
            }
          }
        }
      }
      const adHocExpanded = hierarchy.adHocTasks.length > 0 && isPlanExpanded(AD_HOC_PLAN_KEY);
      const legendSwatches = colorMode === 'plan'
        ? null
        : buildColorLegend(colorMode, {
          plans: visiblePlansForLegend,
          adHocRollup: hierarchy.adHocRollup,
          tasks: [...(adHocExpanded ? hierarchy.adHocTasks : []), ...visibleNestedTasks],
          rangeInfo,
          observedAt: effectiveObservedAt,
          ...colorContext,
        });
      const chart = startChart(legendSwatches ? buildLegend(doc, colorMode, legendSwatches) : null);

      const tree = make(doc, 'div', 'tl-hierarchy');

      // Collapsible Ad-Hoc group (sessions + unlinked tasks) under All plans.
      if (hierarchy.adHocTasks.length > 0 && hierarchy.adHocRollup) {
        const adHocGroup = make(doc, 'div', 'tl-plan-group tl-adhoc-group');
        adHocGroup.setAttribute('data-plan-group', AD_HOC_PLAN_KEY);
        adHocGroup.setAttribute('data-group', 'adhoc');
        adHocGroup.append(buildAdHocRow(doc, hierarchy.adHocTasks, hierarchy.adHocRollup, rangeInfo, {
          expanded: adHocExpanded,
          selected: selectedInspector?.kind === 'adhoc',
          timeZoneMode,
          colorMode,
          onToggle: () => {
            touchedPlans.add(AD_HOC_PLAN_KEY);
            if (adHocExpanded) expandedPlans.delete(AD_HOC_PLAN_KEY);
            else expandedPlans.add(AD_HOC_PLAN_KEY);
            persistState();
            render();
          },
          onInspect: () => {
            inspectAdHocNode(hierarchy);
            render();
          },
        }));
        if (adHocExpanded) {
          const adHocChildren = make(doc, 'div', 'tl-plan-children');
          for (const entry of hierarchy.adHocTasks) {
            adHocChildren.append(buildTaskItem(doc, entry, rangeInfo, {
              ...rowCtx,
              nested: true,
            }));
          }
          adHocGroup.append(adHocChildren);
        }
        tree.append(adHocGroup);
      }

      // Collapsible Plan -> Slice -> Task groups.
      for (const planNode of hierarchy.plans) {
        const planExpanded = isPlanExpanded(planNode.key);
        const planGroup = make(doc, 'div', 'tl-plan-group');
        planGroup.setAttribute('data-plan-group', planNode.key);
        planGroup.append(buildPlanRow(doc, planNode, rangeInfo, {
          expanded: planExpanded,
          selected: selectedInspector?.kind === 'plan' && selectedInspector.key === planNode.key,
          timeZoneMode,
          colorMode,
          colorContext,
          onToggle: () => {
            touchedPlans.add(planNode.key);
            if (planExpanded) expandedPlans.delete(planNode.key);
            else expandedPlans.add(planNode.key);
            persistState();
            render();
          },
          onInspect: () => {
            inspectPlanNode(planNode, hierarchy);
            render();
          },
        }));

        if (planExpanded && planNode.slices.length > 0) {
          const planChildren = make(doc, 'div', 'tl-plan-children');
          for (const sliceNode of planNode.slices) {
            const sliceExpanded = isSliceExpanded(sliceNode);
            const sliceGroup = make(doc, 'div', 'tl-slice-group');
            sliceGroup.setAttribute('data-slice-group', sliceNode.ref);
            sliceGroup.append(buildSliceRow(doc, sliceNode, rangeInfo, {
              expanded: sliceExpanded,
              selected: selectedInspector?.kind === 'slice' && selectedInspector.ref === sliceNode.ref,
              timeZoneMode,
              colorMode,
              colorContext,
              onToggle: () => {
                touchedSlices.add(sliceNode.ref);
                if (sliceExpanded) expandedSlices.delete(sliceNode.ref);
                else expandedSlices.add(sliceNode.ref);
                persistState();
                render();
              },
              onInspect: () => {
                inspectSliceNode(sliceNode, hierarchy);
                render();
              },
            }));

            if (sliceExpanded && sliceNode.tasks.length > 0) {
              const sliceChildren = make(doc, 'div', 'tl-slice-children');
              for (const taskEntry of sliceNode.tasks) {
                sliceChildren.append(buildTaskItem(doc, taskEntry, rangeInfo, {
                  ...rowCtx,
                  nested: true,
                }));
              }
              sliceGroup.append(sliceChildren);
            }
            planChildren.append(sliceGroup);
          }
          planGroup.append(planChildren);
        }

        tree.append(planGroup);
      }

      chart.append(tree);
      root.scrollTop = rootScroll;
      container.scrollTop = containerScroll;
      restoreFocusKey(root, focusKey);
      return;
    }

    // Flat mode: preserves active-first + collapsible history behavior with .md plan-filter fix.
    const { active, history } = partitionTimelineTasks(flatVisible, project, tasks);

    if (rangeInfo.notice && (flatVisible.length > 0 || milestoneClusters.length > 0)) {
      root.append(make(doc, 'p', 'tl-note', rangeInfo.notice));
    }

    if (!flatVisible.length) {
      if (milestoneClusters.length > 0) {
        startChart();
      }
      if (!hierarchy.selectedPlanHiddenByMerged) {
        const complete = project?.activeCount?.coverage === 'complete';
        root.append(make(
          doc,
          'p',
          'tl-empty',
          tasks.length
            ? 'No tasks linked to this plan.'
            : complete ? 'No assignments in this snapshot.' : 'No assignment records available.',
        ));
      }
      root.scrollTop = rootScroll;
      container.scrollTop = containerScroll;
      restoreFocusKey(root, focusKey);
      return;
    }

    const computeFlatLegend = () => buildColorLegend(colorMode, {
      plans: [],
      tasks: historyOpen ? [...active, ...history] : [...active],
      rangeInfo,
      observedAt: effectiveObservedAt,
      ...colorContext,
    });
    const flatLegendEl = colorMode === 'plan' ? null : buildLegend(doc, colorMode, computeFlatLegend());
    const chart = startChart(flatLegendEl);

    if (active.length) {
      const activeList = make(doc, 'div', 'tl-active-list');
      for (const entry of active) {
        activeList.append(buildTaskItem(doc, entry, rangeInfo, rowCtx));
      }
      chart.append(activeList);
    } else if (history.length) {
      chart.append(make(doc, 'p', 'tl-note', 'No active tasks right now — expand Completed / history below.'));
    }

    if (history.length) {
      const details = make(doc, 'details', 'tl-history');
      details.open = historyOpen;
      if (historyOpen) details.setAttribute('open', '');
      details.addEventListener('toggle', () => {
        historyOpen = Boolean(details.open);
        persistState();
        if (flatLegendEl) {
          const nextLegend = buildLegend(doc, colorMode, computeFlatLegend());
          flatLegendEl.replaceChildren(...nextLegend.children);
        }
      });
      const summary = make(doc, 'summary', 'tl-history-summary', `Completed / history (${history.length})`);
      summary.setAttribute('data-history-summary', 'true');
      const listEl = make(doc, 'div', 'tl-history-list');
      for (const entry of history) {
        listEl.append(buildTaskItem(doc, entry, rangeInfo, rowCtx));
      }
      details.append(summary, listEl);
      historyDetailsEl = details;
      chart.append(details);
    }

    root.scrollTop = rootScroll;
    container.scrollTop = containerScroll;
    restoreFocusKey(root, focusKey);
  }

  render({ syncInspector: Boolean(selectedInspector) });
  syncClock();

  return {
    update(nextState) {
      const nextKey = projectCacheKey(nextState);
      if (nextKey !== currentCacheKey) {
        persistState();
        currentCacheKey = nextKey;
        const cached = projectViewStateCache.get(currentCacheKey);
        customRange = cached?.customRange ?? null;
        selectedRange = cached?.range ?? '30m';
        manualTimeZoneMode = cached?.manualTimeZoneMode ?? null;
        historyOpen = Boolean(cached?.historyOpen);
        preferredViewMode = cached?.viewMode ?? null;
        colorMode = resolveColorMode(cached?.colorMode);
        showMerged = cached?.showMerged !== undefined ? Boolean(cached.showMerged) : true;
        expandedPlans = new Set(cached?.expandedPlans ?? []);
        touchedPlans = new Set(cached?.touchedPlans ?? []);
        expandedSlices = new Set(cached?.expandedSlices ?? []);
        touchedSlices = new Set(cached?.touchedSlices ?? []);
        selectedInspector = cached?.selectedInspector ?? null;
        historyDetailsEl = null;
      }
      const nextTaskId = nextState?.selectedTaskId ?? null;
      if (nextTaskId !== lastSelectedTaskId) {
        if (nextTaskId) selectedInspector = null;
        lastSelectedTaskId = nextTaskId;
      }
      const nextPrefTz = resolveTimeZoneMode(nextState?.uiPrefs);
      if (nextPrefTz !== lastPrefTz) {
        manualTimeZoneMode = null;
        timeZoneMode = nextPrefTz;
      } else {
        timeZoneMode = resolveTimeZoneMode(nextState?.uiPrefs, manualTimeZoneMode);
      }
      lastPrefTz = nextPrefTz;
      currentState = nextState;
      syncClock();
      persistState();
      render({ syncInspector: true });
    },
    destroy() {
      zoom.destroy();
      if (clockTimer !== null) clearInterval(clockTimer);
      persistState();
      historyDetailsEl = null;
      root.replaceChildren();
    },
  };
}
