import {
  formatHarnessName,
  formatModelName,
  formatSessionSource,
  inferProvider,
  isSessionTask,
  taskEvidence,
  taskIdentity,
  taskToneColor,
} from './work-model.js';
import { createProviderIcon } from './work-icons.js';

export { taskToneColor };

export const ready = true;

export const TIMELINE_RANGES = Object.freeze(['30m', '2h', '6h', '24h', 'all']);
export const MAX_ALL_RANGE_DAYS = 30;
export const MAX_ALL_RANGE_MS = MAX_ALL_RANGE_DAYS * 24 * 60 * 60_000;
export const MIN_BAR_WIDTH_PCT = 0.5;

const RANGE_DURATIONS = Object.freeze({
  '30m': 30 * 60_000,
  '2h': 2 * 60 * 60_000,
  '6h': 6 * 60 * 60_000,
  '24h': 24 * 60 * 60_000,
});
const FALLBACK_WINDOW_MS = RANGE_DURATIONS['30m'];
const DAY_MS = 24 * 60 * 60_000;
const TERMINAL_STATUSES = new Set(['completed', 'cancelled', 'failed', 'done']);
const MAX_STATE_CACHE_ENTRIES = 32;
const FOCUS_KEY_ATTRS = ['data-range', 'data-tz', 'data-task-id', 'data-slice-jump', 'data-history-summary'];

const projectViewStateCache = new Map();

/** Clear module-level per-project timeline UI state cache (ranges, manual tz, history collapse). */
export function resetTimelineStateCache() {
  projectViewStateCache.clear();
}

function projectCacheKey(state) {
  return state?.projectId ?? state?.project?.id ?? '__default__';
}

function saveProjectViewState(key, viewState) {
  if (!key) return;
  projectViewStateCache.delete(key);
  projectViewStateCache.set(key, { ...viewState });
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

/** Resolve active timezone mode ('local' | 'utc') from uiPrefs and any manual override. */
export function resolveTimeZoneMode(uiPrefs, manualOverride = null) {
  if (manualOverride === 'local' || manualOverride === 'utc') return manualOverride;
  return uiPrefs?.timeZoneMode === 'utc' ? 'utc' : 'local';
}

/** Filter tasks by plan prefix of task.sliceRef, counting hidden unlinked tasks and ad-hoc sessions. */
export function filterTasksByPlan(tasks, planFilter) {
  const list = Array.isArray(tasks) ? tasks : [];
  if (!planFilter || planFilter === 'all') {
    return { visible: [...list], hiddenUnlinked: 0, hiddenSessions: 0 };
  }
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
    const planName = String(task.sliceRef).split('/')[0];
    if (planName === planFilter) visible.push(task);
  }
  return { visible, hiddenUnlinked, hiddenSessions };
}

/** Determine whether a task is active and verified current (pinned at top). */
export function isTimelineTaskActive(task, evidence) {
  if (!task || typeof task !== 'object') return false;
  if (evidence !== 'current') return false;
  if (task.active === false) return false;
  const status = String(task.status || '').trim().toLowerCase();
  return !TERMINAL_STATUSES.has(status);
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
    const startMs = Date.parse(task?.startedAt);
    const endMs = Date.parse(task?.endedAt);
    const obsMs = Date.parse(taskObservedAt);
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

/** Compute the timeline window [startMs, endMs] for 30m, 2h, 6h, 24h, or All. */
export function computeTimelineRange(tasks, observedAt, rangeKey = '30m') {
  const range = normalizeTimelineRange(rangeKey);
  const endMs = Date.parse(observedAt);
  if (!Number.isFinite(endMs)) {
    return {
      range,
      label: rangeButtonLabel(range),
      validAxis: false,
      startMs: null,
      endMs: null,
      durationMs: 0,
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
      startMs: endMs - durationMs,
      endMs,
      durationMs,
      cappedTo30Days: false,
      olderTaskCount: 0,
      untimedFallback: false,
      notice: null,
    };
  }

  const list = Array.isArray(tasks) ? tasks : [];
  const validStarts = [];
  for (const task of list) {
    const start = Date.parse(task?.startedAt);
    if (Number.isFinite(start) && start <= endMs) {
      validStarts.push(start);
    }
  }

  if (!validStarts.length) {
    return {
      range: 'all',
      label: '30m',
      validAxis: true,
      startMs: endMs - FALLBACK_WINDOW_MS,
      endMs,
      durationMs: FALLBACK_WINDOW_MS,
      cappedTo30Days: false,
      olderTaskCount: 0,
      untimedFallback: true,
      notice: 'No tasks have valid timestamps; showing 30m fallback window.',
    };
  }

  const earliestStart = Math.min(...validStarts);
  const uncappedSpan = endMs - earliestStart;
  if (uncappedSpan > MAX_ALL_RANGE_MS) {
    const startMs = endMs - MAX_ALL_RANGE_MS;
    const olderTaskCount = validStarts.filter(ts => ts < startMs).length;
    return {
      range: 'all',
      label: `${MAX_ALL_RANGE_DAYS}d`,
      validAxis: true,
      startMs,
      endMs,
      durationMs: MAX_ALL_RANGE_MS,
      cappedTo30Days: true,
      olderTaskCount,
      untimedFallback: false,
      notice: `All range capped to ${MAX_ALL_RANGE_DAYS} days (${olderTaskCount} older ${olderTaskCount === 1 ? 'task' : 'tasks'} start earlier).`,
    };
  }

  const durationMs = uncappedSpan > 0 ? uncappedSpan : 60_000;
  return {
    range: 'all',
    label: 'All',
    validAxis: true,
    startMs: endMs - durationMs,
    endMs,
    durationMs,
    cappedTo30Days: false,
    olderTaskCount: 0,
    untimedFallback: false,
    notice: null,
  };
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
  if (
    !rangeInfo?.validAxis
    || !Number.isFinite(rangeInfo.startMs)
    || !Number.isFinite(rangeInfo.endMs)
    || !(rangeInfo.durationMs > 0)
  ) {
    return null;
  }

  const rawStart = Date.parse(task?.startedAt);
  if (!Number.isFinite(rawStart)) return null;

  const taskObservedAt = task?.assignmentObservedAt ?? assignmentsObservedAt;
  const inferredEnd = evidence === 'stale'
    ? taskObservedAt
    : evidence === 'unverified'
      ? null
      : observedAt;
  const rawEnd = Date.parse(task?.endedAt ?? inferredEnd);
  if (!Number.isFinite(rawEnd) || rawEnd < rawStart) return null;

  const clippedStart = Math.max(rangeInfo.startMs, rawStart);
  const clippedEnd = Math.min(rangeInfo.endMs, rawEnd);
  const isInstantInside = rawEnd === rawStart && rawStart >= rangeInfo.startMs && rawStart < rangeInfo.endMs;
  if (!(clippedEnd > clippedStart) && !isInstantInside) return null;

  const rawLeft = (100 * (clippedStart - rangeInfo.startMs)) / rangeInfo.durationMs;
  const rawWidth = (100 * (clippedEnd - clippedStart)) / rangeInfo.durationMs;
  const width = Math.max(MIN_BAR_WIDTH_PCT, rawWidth);
  const left = Math.min(100 - width, Math.max(0, rawLeft));
  return {
    left,
    width,
    clippedLeft: rawStart < rangeInfo.startMs,
    clippedRight: rawEnd > rangeInfo.endMs,
    minWidthApplied: rawWidth < MIN_BAR_WIDTH_PCT,
  };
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

/** Build 4 evenly spaced axis ticks ending with 'Now' in Local or UTC time. */
export function formatAxisTicks(rangeInfo, timeZoneMode = 'local', { localTimeZone } = {}) {
  if (!rangeInfo?.validAxis || !Number.isFinite(rangeInfo.startMs) || !Number.isFinite(rangeInfo.endMs)) {
    return ['Timeline time unavailable'];
  }
  const dayFmt = makeFormatter({ year: 'numeric', month: '2-digit', day: '2-digit' }, timeZoneMode, localTimeZone);
  const clockFmt = makeFormatter({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, timeZoneMode, localTimeZone);
  const dateClockFmt = makeFormatter({ month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, timeZoneMode, localTimeZone);
  const dateOnlyFmt = makeFormatter({ month: 'short', day: 'numeric' }, timeZoneMode, localTimeZone);
  const endDay = dayFmt.format(rangeInfo.endMs);
  const multiDay = rangeInfo.durationMs > DAY_MS;
  const longRange = rangeInfo.durationMs > 7 * DAY_MS;

  const ticks = [];
  for (let i = 0; i < 4; i += 1) {
    if (i === 3) {
      ticks.push('Now');
      continue;
    }
    const ms = rangeInfo.startMs + (rangeInfo.durationMs * i) / 3;
    if (longRange) {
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

function buildAxis(doc, rangeInfo, timeZoneMode) {
  const axis = make(doc, 'div', 'axis');
  const ticksWrap = make(doc, 'div', 'axis-t');
  for (const label of formatAxisTicks(rangeInfo, timeZoneMode)) {
    ticksWrap.append(make(doc, 'span', '', label));
  }
  axis.append(make(doc, 'span', ''), ticksWrap, make(doc, 'span', ''));
  return axis;
}

function buildTaskItem(doc, entry, rangeInfo, { observedAt, selectedTaskId, timeZoneMode, host }) {
  const { task, id, evidence, taskObservedAt } = entry;
  const isSession = isSessionTask(task);
  const sessionSource = isSession ? formatSessionSource(task?.source) : null;
  const color = taskToneColor(task, evidence);
  const modelInfo = formatModelName(task?.model);
  const provider = inferProvider(task);
  const bar = computeBarGeometry(task, rangeInfo, {
    observedAt,
    evidence,
    assignmentsObservedAt: taskObservedAt,
  });

  const item = make(doc, 'div', 'tl-item');
  const row = makeButton(doc, 't-row', () => {
    host?.shell?.selectTask?.(task);
  });
  row.setAttribute('data-task-id', id);
  if (isSession) row.setAttribute('data-kind', 'session');
  row.setAttribute('aria-pressed', String(selectedTaskId === id));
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
    pill.style.setProperty('--x', `${bar.left}%`);
    pill.style.setProperty('--w', `${bar.width}%`);
    pill.style.setProperty('--c', color);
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
  statusLabel.style.setProperty('--c', color);
  statusWrap.append(statusLabel);
  if (evidence === 'stale') {
    const timeOnly = formatTimestamp(taskObservedAt, timeZoneMode, { includeDate: false });
    statusWrap.append(make(doc, 'span', 'tl-evidence', timeOnly ? `Stale · ${timeOnly}` : 'Stale'));
  } else if (evidence === 'unverified') {
    statusWrap.append(make(doc, 'span', 'tl-evidence', 'Unverified'));
  }

  row.append(titleWrap, track, statusWrap);
  item.append(row);

  if (task?.sliceRef && !isSession) {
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
  const initialCached = projectViewStateCache.get(currentCacheKey);
  let selectedRange = initialCached?.range ?? '30m';
  let lastPrefTz = resolveTimeZoneMode(initialState?.uiPrefs);
  let manualTimeZoneMode = initialCached?.manualTimeZoneMode ?? null;
  let timeZoneMode = resolveTimeZoneMode(initialState?.uiPrefs, manualTimeZoneMode);
  let historyOpen = Boolean(initialCached?.historyOpen);
  let historyDetailsEl = null;

  function persistState() {
    if (historyDetailsEl) {
      historyOpen = Boolean(historyDetailsEl.open);
    }
    saveProjectViewState(currentCacheKey, {
      range: selectedRange,
      manualTimeZoneMode,
      historyOpen,
    });
  }

  function render() {
    if (historyDetailsEl) {
      historyOpen = Boolean(historyDetailsEl.open);
    }
    const focusKey = captureFocusKey(doc, root);
    const rootScroll = root.scrollTop;
    const containerScroll = container.scrollTop;
    historyDetailsEl = null;
    root.replaceChildren();

    const project = currentState?.project;
    const snapshot = currentState?.snapshot;
    const tasks = Array.isArray(project?.tasks) ? project.tasks : [];
    const { visible, hiddenUnlinked, hiddenSessions } = filterTasksByPlan(tasks, currentState?.planFilter);
    const rangeInfo = computeTimelineRange(visible, snapshot?.observedAt, selectedRange);
    const { active, history } = partitionTimelineTasks(visible, project, tasks);

    // Toolbar: left caption + right-side range & Local/UTC segmented controls
    const head = make(doc, 'div', 'tl-head');
    const tzCaption = timeZoneMode === 'utc' ? 'UTC' : 'Local time';
    const metaParts = [`Active work pinned first · ${tzCaption}`];
    if (hiddenUnlinked > 0) {
      if (hiddenSessions === hiddenUnlinked) {
        metaParts.push(`${hiddenSessions} ad-hoc ${hiddenSessions === 1 ? 'session' : 'sessions'} hidden`);
      } else if (hiddenSessions > 0) {
        metaParts.push(`${hiddenUnlinked} unlinked tasks hidden (${hiddenSessions} ad-hoc ${hiddenSessions === 1 ? 'session' : 'sessions'})`);
      } else {
        metaParts.push(`${hiddenUnlinked} unlinked ${hiddenUnlinked === 1 ? 'task' : 'tasks'} hidden`);
      }
    }
    const headMeta = make(doc, 'div', 'tl-head-meta', make(doc, 'span', 'tl-sub', metaParts.join(' · ')));

    const controls = make(doc, 'div', 'tl-controls');
    const rangeSeg = make(doc, 'div', 'seg');
    rangeSeg.setAttribute('role', 'group');
    rangeSeg.setAttribute('aria-label', 'Timeline range');
    for (const r of TIMELINE_RANGES) {
      const b = makeButton(doc, '', () => {
        if (selectedRange === r) return;
        selectedRange = r;
        persistState();
        render();
      }, rangeButtonLabel(r));
      b.setAttribute('data-range', r);
      b.setAttribute('aria-pressed', String(selectedRange === r));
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
        render();
      }, label);
      b.setAttribute('data-tz', mode);
      b.setAttribute('aria-pressed', String(timeZoneMode === mode));
      tzSeg.append(b);
    }

    controls.append(rangeSeg, tzSeg);
    head.append(headMeta, controls);
    root.append(head);

    if (hiddenUnlinked > 0) {
      let noteText;
      if (hiddenSessions === hiddenUnlinked) {
        noteText = `${hiddenSessions} ad-hoc ${hiddenSessions === 1 ? 'session' : 'sessions'} hidden while filtering by plan — switch to All plans to view.`;
      } else if (hiddenSessions > 0) {
        noteText = `${hiddenUnlinked} unlinked tasks hidden while filtering by plan (including ${hiddenSessions} ad-hoc ${hiddenSessions === 1 ? 'session' : 'sessions'}) — switch to All plans to view.`;
      } else {
        noteText = `${hiddenUnlinked} unlinked ${hiddenUnlinked === 1 ? 'task' : 'tasks'} hidden while filtering by plan.`;
      }
      root.append(make(doc, 'p', 'tl-note', noteText));
    }

    if (rangeInfo.notice && visible.length > 0) {
      root.append(make(doc, 'p', 'tl-note', rangeInfo.notice));
    }

    if (!visible.length) {
      const complete = project?.activeCount?.coverage === 'complete';
      root.append(make(
        doc,
        'p',
        'tl-empty',
        tasks.length
          ? 'No tasks linked to this plan.'
          : complete ? 'No assignments in this snapshot.' : 'No assignment records available.',
      ));
      root.scrollTop = rootScroll;
      container.scrollTop = containerScroll;
      restoreFocusKey(root, focusKey);
      return;
    }

    root.append(buildAxis(doc, rangeInfo, timeZoneMode));

    const rowCtx = {
      observedAt: snapshot?.observedAt,
      selectedTaskId: currentState?.selectedTaskId,
      timeZoneMode,
      host,
    };

    if (active.length) {
      const activeList = make(doc, 'div', 'tl-active-list');
      for (const entry of active) {
        activeList.append(buildTaskItem(doc, entry, rangeInfo, rowCtx));
      }
      root.append(activeList);
    } else if (history.length) {
      root.append(make(doc, 'p', 'tl-note', 'No active tasks right now — expand Completed / history below.'));
    }

    if (history.length) {
      const details = make(doc, 'details', 'tl-history');
      details.open = historyOpen;
      if (historyOpen) details.setAttribute('open', '');
      details.addEventListener('toggle', () => {
        historyOpen = Boolean(details.open);
        persistState();
      });
      const summary = make(doc, 'summary', 'tl-history-summary', `Completed / history (${history.length})`);
      summary.setAttribute('data-history-summary', 'true');
      const listEl = make(doc, 'div', 'tl-history-list');
      for (const entry of history) {
        listEl.append(buildTaskItem(doc, entry, rangeInfo, rowCtx));
      }
      details.append(summary, listEl);
      historyDetailsEl = details;
      root.append(details);
    }

    root.scrollTop = rootScroll;
    container.scrollTop = containerScroll;
    restoreFocusKey(root, focusKey);
  }

  render();

  return {
    update(nextState) {
      const nextKey = projectCacheKey(nextState);
      if (nextKey !== currentCacheKey) {
        persistState();
        currentCacheKey = nextKey;
        const cached = projectViewStateCache.get(currentCacheKey);
        selectedRange = cached?.range ?? '30m';
        manualTimeZoneMode = cached?.manualTimeZoneMode ?? null;
        historyOpen = Boolean(cached?.historyOpen);
        historyDetailsEl = null;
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
      persistState();
      render();
    },
    destroy() {
      persistState();
      historyDetailsEl = null;
      root.replaceChildren();
    },
  };
}
