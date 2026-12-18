import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as timelinePanel from '../assets/work-dashboard/timeline-view.js';

function createMockNode(tag, ns = null) {
  const attrs = new Map();
  const styles = new Map();
  const listeners = new Map();
  const node = {
    tagName: tag.toUpperCase(),
    namespaceURI: ns,
    className: '',
    textContent: '',
    title: '',
    type: '',
    open: false,
    scrollTop: 0,
    children: [],
    parentNode: null,
    ownerDocument: null,
    focusCalls: [],
    style: {
      setProperty(k, v) { styles.set(k, String(v)); },
      getPropertyValue(k) { return styles.get(k) ?? ''; },
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    focus(opts) {
      node.focusCalls.push(opts ?? null);
      if (node.ownerDocument) node.ownerDocument.activeElement = node;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of listeners.get(type) ?? []) fn({ target: node, ...event });
    },
    click() {
      node.dispatch('click');
    },
    append(...items) {
      for (const item of items) {
        if (typeof item === 'string') {
          node.textContent += item;
        } else if (item) {
          item.parentNode = node;
          node.children.push(item);
        }
      }
    },
    replaceChildren(...items) {
      for (const child of node.children) {
        if (child && typeof child === 'object') child.parentNode = null;
      }
      node.children = [];
      node.textContent = '';
      node.append(...items);
    },
  };
  return node;
}

function createMockDoc() {
  const doc = {
    activeElement: null,
    createElement(tag) {
      const n = createMockNode(tag);
      n.ownerDocument = doc;
      return n;
    },
    createElementNS(ns, tag) {
      const n = createMockNode(tag, ns);
      n.ownerDocument = doc;
      return n;
    },
  };
  return doc;
}

function findAll(root, predicate, acc = []) {
  for (const child of root.children ?? []) {
    if (predicate(child)) acc.push(child);
    findAll(child, predicate, acc);
  }
  return acc;
}

function makeHost() {
  const selectedTasks = [];
  const selectedSlices = [];
  const host = {
    selectedTasks,
    selectedSlices,
    api: { available: false, post: async () => ({ ok: false }), refresh: async () => ({ ok: false }), getCsrf: () => null },
    shell: {
      selectSlice(ref) { selectedSlices.push(ref); },
      selectTask(task) { selectedTasks.push(task); },
      setInspector() {},
      applyUiPrefs() {},
      setPlanFilter() {},
    },
  };
  return host;
}

test('timeline-view.js loads without a DOM and exports the Shell C panel contract and pure helpers', () => {
  assert.equal(timelinePanel.ready, true);
  assert.equal(typeof timelinePanel.mountPanel, 'function');
  assert.deepEqual(timelinePanel.TIMELINE_RANGES, ['30m', '2h', '6h', '24h', 'all']);
  assert.equal(typeof timelinePanel.computeTimelineRange, 'function');
  assert.equal(typeof timelinePanel.computeBarGeometry, 'function');
  assert.equal(typeof timelinePanel.partitionTimelineTasks, 'function');
  assert.equal(typeof timelinePanel.filterTasksByPlan, 'function');
  assert.equal(typeof timelinePanel.formatAxisTicks, 'function');
});

test('computeTimelineRange covers 30m, 2h, 6h, 24h, and All (including 30-day cap and zero-timestamp fallback)', () => {
  const observedAt = '2026-12-16T12:00:00Z';
  const endMs = Date.parse(observedAt);

  for (const [key, expectedMs] of [
    ['30m', 30 * 60_000],
    ['2h', 2 * 60 * 60_000],
    ['6h', 6 * 60 * 60_000],
    ['24h', 24 * 60 * 60_000],
  ]) {
    const info = timelinePanel.computeTimelineRange([], observedAt, key);
    assert.equal(info.validAxis, true);
    assert.equal(info.endMs, endMs);
    assert.equal(info.startMs, endMs - expectedMs);
    assert.equal(info.durationMs, expectedMs);
    assert.equal(info.cappedTo30Days, false);
    assert.equal(info.untimedFallback, false);
  }

  // All spans [earliestValidStart, observedAt] when within 30 days.
  const withinCap = timelinePanel.computeTimelineRange([
    { startedAt: '2026-12-15T12:00:00Z' },
    { startedAt: '2026-12-16T06:00:00Z' },
  ], observedAt, 'all');
  assert.equal(withinCap.range, 'all');
  assert.equal(withinCap.startMs, Date.parse('2026-12-15T12:00:00Z'));
  assert.equal(withinCap.durationMs, 24 * 60 * 60_000);
  assert.equal(withinCap.cappedTo30Days, false);
  assert.equal(withinCap.notice, null);

  // All caps at 30 days and surfaces an explicit cap note when older tasks exist.
  const capped = timelinePanel.computeTimelineRange([
    { startedAt: '2026-10-01T00:00:00Z' },
    { startedAt: '2026-11-10T00:00:00Z' },
    { startedAt: '2026-12-16T11:30:00Z' },
  ], observedAt, 'All');
  assert.equal(capped.cappedTo30Days, true);
  assert.equal(capped.olderTaskCount, 2);
  assert.equal(capped.durationMs, 30 * 24 * 60 * 60_000);
  assert.equal(capped.startMs, endMs - 30 * 24 * 60 * 60_000);
  assert.match(capped.notice, /30 days/);
  assert.match(capped.notice, /2 older tasks/);

  // All falls back cleanly to a 30-minute axis with an untimed notice when no task has valid timestamps.
  const untimed = timelinePanel.computeTimelineRange([
    { title: 'No dates' },
    { title: 'Bad date', startedAt: 'not-a-date' },
    { title: 'Future date', startedAt: '2026-12-16T13:00:00Z' },
  ], observedAt, 'all');
  assert.equal(untimed.validAxis, true);
  assert.equal(untimed.untimedFallback, true);
  assert.equal(untimed.durationMs, 30 * 60_000);
  assert.equal(untimed.startMs, endMs - 30 * 60_000);
  assert.match(untimed.notice, /30m fallback/);
});

test('computeBarGeometry enforces minimum visible bar width and preserves stale/unverified rules', () => {
  const observedAt = '2026-12-16T12:00:00Z';
  const range24h = timelinePanel.computeTimelineRange([], observedAt, '24h');
  const range30m = timelinePanel.computeTimelineRange([], observedAt, '30m');

  // Very short 5-second task in 24h window gets minimum 0.5% width clamped inside [0, 100].
  const tiny = timelinePanel.computeBarGeometry({
    startedAt: '2026-12-16T11:59:55Z',
    endedAt: '2026-12-16T12:00:00Z',
  }, range24h, { observedAt, evidence: 'current' });
  assert.ok(tiny);
  assert.equal(tiny.width, 0.5);
  assert.equal(tiny.left, 99.5);
  assert.equal(tiny.minWidthApplied, true);

  // Unverified open task draws no ongoing bar.
  const unverifiedOpen = timelinePanel.computeBarGeometry({
    startedAt: '2026-12-16T11:45:00Z',
    activityEvidence: 'unverified',
  }, range30m, { observedAt, evidence: 'unverified' });
  assert.equal(unverifiedOpen, null);

  // Stale task terminates at assignmentObservedAt.
  const staleInWindow = timelinePanel.computeBarGeometry({
    startedAt: '2026-12-16T11:35:00Z',
    assignmentObservedAt: '2026-12-16T11:50:00Z',
  }, range30m, { observedAt, evidence: 'stale' });
  assert.ok(staleInWindow);
  assert.ok(Math.abs(staleInWindow.left - (5 / 30) * 100) < 1e-6);
  assert.ok(Math.abs(staleInWindow.width - (15 / 30) * 100) < 1e-6);

  // Stale task observed before 30m window start returns null for 30m, visible in 2h.
  const staleBefore30m = {
    startedAt: '2026-12-16T10:30:00Z',
    assignmentObservedAt: '2026-12-16T11:00:00Z',
  };
  assert.equal(timelinePanel.computeBarGeometry(staleBefore30m, range30m, { observedAt, evidence: 'stale' }), null);
  const staleIn2h = timelinePanel.computeBarGeometry(staleBefore30m, timelinePanel.computeTimelineRange([], observedAt, '2h'), { observedAt, evidence: 'stale' });
  assert.ok(staleIn2h);
  assert.equal(staleIn2h.left, 25);
  assert.equal(staleIn2h.width, 25);
});

test('partitionTimelineTasks pins active current tasks by recency and puts completed/cancelled/failed/stale/unverified in history', () => {
  const project = {
    sources: { assignments: 'available', assignmentsObservedAt: '2026-12-16T12:00:00Z' },
  };
  const tasks = [
    { id: 'done', title: 'Done task', status: 'completed', active: false, startedAt: '2026-12-16T11:00:00Z', endedAt: '2026-12-16T11:20:00Z' },
    { id: 'act-older', title: 'Older active', status: 'started', active: true, startedAt: '2026-12-16T11:30:00Z' },
    { id: 'stale-t', title: 'Stale task', status: 'started', active: true, activityEvidence: 'stale', assignmentObservedAt: '2026-12-16T10:50:00Z', startedAt: '2026-12-16T10:40:00Z' },
    { id: 'act-newer', title: 'Newer active', status: 'started', active: true, startedAt: '2026-12-16T11:50:00Z' },
    { id: 'failed-t', title: 'Failed task', status: 'failed', active: false, startedAt: '2026-12-16T11:40:00Z', endedAt: '2026-12-16T11:45:00Z' },
    { id: 'cancelled-t', title: 'Cancelled task', status: 'cancelled', active: false, startedAt: '2026-12-16T11:10:00Z', endedAt: '2026-12-16T11:15:00Z' },
    { id: 'unver-t', title: 'Unverified task', status: 'started', active: true, activityEvidence: 'unverified', startedAt: '2026-12-16T11:55:00Z' },
  ];

  const { active, history } = timelinePanel.partitionTimelineTasks(tasks, project);
  assert.deepEqual(active.map(e => e.id), ['act-newer', 'act-older']);
  assert.deepEqual(history.map(e => e.id), ['unver-t', 'failed-t', 'done', 'cancelled-t', 'stale-t']);
});

test('formatAxisTicks and formatTimestamp format Local and UTC accurately with Now at the end', () => {
  const observedAt = '2026-12-16T18:30:00Z';
  const range2h = timelinePanel.computeTimelineRange([], observedAt, '2h');

  const utcTicks = timelinePanel.formatAxisTicks(range2h, 'utc');
  assert.deepEqual(utcTicks, ['16:30', '17:10', '17:50', 'Now']);

  const laTicks = timelinePanel.formatAxisTicks(range2h, 'local', { localTimeZone: 'America/Los_Angeles' });
  assert.deepEqual(laTicks, ['08:30', '09:10', '09:50', 'Now']);

  const utcStamp = timelinePanel.formatTimestamp(observedAt, 'utc');
  assert.match(utcStamp, /18:30 UTC$/);
  const laStamp = timelinePanel.formatTimestamp(observedAt, 'local', { localTimeZone: 'America/Los_Angeles' });
  assert.match(laStamp, /10:30$/);
  assert.doesNotMatch(laStamp, /UTC/);
});

test('mountPanel renders Study 02 toolbar, provider icons, friendly models, collapsible history, slice jump, plan filter, and preserves state across update()', () => {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const host = makeHost();

  const taskActiveNew = {
    id: 't1',
    title: 'Search filters',
    sliceRef: 'release-24/3',
    status: 'started',
    active: true,
    model: 'gemini-4-neon',
    role: 'Implementation',
    startedAt: '2026-12-16T11:45:00Z',
  };
  const taskActiveOld = {
    id: 't2',
    title: 'Unlinked review',
    status: 'started',
    active: true,
    model: 'openai:gpt-5.4',
    role: 'Review',
    startedAt: '2026-12-16T11:35:00Z',
  };
  const taskDone = {
    id: 't3',
    title: 'Export schema',
    sliceRef: 'release-24/2',
    status: 'completed',
    active: false,
    model: 'anthropic:claude-opus-5-5-20260501',
    role: 'Implementation',
    startedAt: '2026-12-16T10:15:00Z',
    endedAt: '2026-12-16T10:45:00Z',
  };
  const taskOtherPlan = {
    id: 't4',
    title: 'Preset links',
    sliceRef: 'saved-views/1',
    status: 'completed',
    active: false,
    model: 'claude-sonnet-4-6',
    role: 'Implementation',
    startedAt: '2026-12-16T11:00:00Z',
    endedAt: '2026-12-16T11:20:00Z',
  };

  const baseState = {
    snapshot: { observedAt: '2026-12-16T12:00:00Z', projects: [], pools: [] },
    projectId: 'atlas',
    project: {
      id: 'atlas',
      name: 'Atlas',
      tasks: [taskDone, taskActiveOld, taskActiveNew, taskOtherPlan],
      sources: { assignments: 'available', assignmentsObservedAt: '2026-12-16T12:00:00Z' },
    },
    planFilter: 'all',
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'timeline' },
    selectedSliceRef: null,
    selectedTaskId: 't1',
    apiAvailable: false,
  };

  const handle = timelinePanel.mountPanel(container, baseState, host);
  const root = container.children[0];
  assert.equal(root.className, 'tl-panel');

  // Verify range segmented buttons (30m, 2h, 6h, 24h, All) and Local/UTC toggle.
  const segGroups = findAll(root, n => n.className === 'seg');
  assert.equal(segGroups.length, 2);
  assert.deepEqual(segGroups[0].children.map(b => b.textContent), ['30m', '2h', '6h', '24h', 'All']);
  assert.equal(segGroups[0].children[0].getAttribute('aria-pressed'), 'true');
  assert.deepEqual(segGroups[1].children.map(b => b.textContent), ['Local', 'UTC']);
  assert.equal(segGroups[1].children[0].getAttribute('aria-pressed'), 'true');

  // Active tasks pinned first sorted most-recent first (t1 before t2), history collapsed in <details>.
  const activeList = findAll(root, n => n.className === 'tl-active-list')[0];
  const activeRows = findAll(activeList, n => n.className === 't-row');
  assert.equal(activeRows.length, 2);
  assert.equal(activeRows[0].getAttribute('aria-pressed'), 'true');
  assert.match(activeRows[0].children[0].children[0].textContent, /Search filters/);
  assert.match(activeRows[0].children[0].children[1].textContent, /Gemini 4 Neon · Implementation/);
  assert.equal(activeRows[0].children[0].children[1].title, 'gemini-4-neon');
  assert.equal(activeRows[0].children[0].children[1].children[0].namespaceURI, 'http://www.w3.org/2000/svg');

  const details = findAll(root, n => n.tagName === 'DETAILS')[0];
  assert.ok(details);
  assert.equal(details.open, false);
  const summary = findAll(details, n => n.tagName === 'SUMMARY')[0];
  assert.equal(summary.textContent, 'Completed / history (2)');

  // Clicking a row notifies selectTask; clicking slice jump notifies selectSlice.
  activeRows[0].click();
  assert.deepEqual(host.selectedTasks, [taskActiveNew]);
  const jumpButtons = findAll(root, n => n.className === 'tl-slice-jump');
  assert.ok(jumpButtons.length >= 1);
  jumpButtons[0].click();
  assert.deepEqual(host.selectedSlices, ['release-24/3']);

  // User switches to '6h', toggles 'UTC', expands <details>, and scrolls.
  segGroups[0].children[2].click(); // 6h
  findAll(root, n => n.className === 'seg')[1].children[1].click(); // UTC
  const updatedDetails = findAll(root, n => n.tagName === 'DETAILS')[0];
  updatedDetails.open = true;
  updatedDetails.dispatch('toggle');
  root.scrollTop = 140;
  container.scrollTop = 35;

  // Verify UTC axis ticks rendered for 6h ending 12:00Z -> 06:00, 08:00, 10:00, Now.
  const axisTicks = findAll(root, n => n.className === 'axis-t')[0];
  assert.deepEqual(axisTicks.children.map(s => s.textContent), ['06:00', '08:00', '10:00', 'Now']);

  // Auto-refresh update() arrives -> preserves 6h, UTC, expanded <details>, selection, and scroll!
  handle.update({
    ...baseState,
    snapshot: { observedAt: '2026-12-16T12:01:00Z', projects: [], pools: [] },
    selectedTaskId: 't2',
  });

  const afterSegs = findAll(root, n => n.className === 'seg');
  assert.equal(afterSegs[0].children[2].getAttribute('aria-pressed'), 'true', '6h range must persist across update()');
  assert.equal(afterSegs[1].children[1].getAttribute('aria-pressed'), 'true', 'UTC toggle must persist across update()');
  const afterDetails = findAll(root, n => n.tagName === 'DETAILS')[0];
  assert.equal(afterDetails.open, true, 'history collapse state must persist across update()');
  assert.equal(root.scrollTop, 140);
  assert.equal(container.scrollTop, 35);
  const afterActiveRows = findAll(findAll(root, n => n.className === 'tl-active-list')[0], n => n.className === 't-row');
  assert.equal(afterActiveRows[1].getAttribute('aria-pressed'), 'true');

  // Filtering by plan hides unlinked task and shows explicit unlinked-task caption.
  handle.update({ ...baseState, planFilter: 'release-24' });
  const filteredRows = findAll(root, n => n.className === 't-row');
  assert.equal(filteredRows.length, 2, 'only release-24 tasks (t1 active, t3 done) remain');
  const notes = findAll(root, n => n.className === 'tl-note');
  assert.ok(notes.some(n => n.textContent.includes('1 unlinked task hidden')));

  // Switch to 'All' with untimed tasks only -> displays untimed fallback notice.
  handle.update({
    ...baseState,
    project: {
      id: 'atlas',
      name: 'Atlas',
      tasks: [{ id: 'u1', title: 'Untimed assignment', status: 'started', active: true }],
      sources: { assignments: 'available' },
    },
  });
  findAll(root, n => n.className === 'seg')[0].children[4].click(); // All
  const fallbackNotes = findAll(root, n => n.className === 'tl-note');
  assert.ok(fallbackNotes.some(n => /30m fallback/.test(n.textContent)));

  // 'All' with tasks older than 30 days displays the 30-day cap note and Outside 30d label.
  handle.update({
    ...baseState,
    project: {
      id: 'atlas',
      name: 'Atlas',
      tasks: [
        { id: 'old1', title: 'Ancient task', status: 'completed', active: false, startedAt: '2026-10-01T00:00:00Z', endedAt: '2026-10-02T00:00:00Z' },
        { id: 'now1', title: 'Recent task', status: 'started', active: true, startedAt: '2026-12-16T11:30:00Z' },
      ],
      sources: { assignments: 'available', assignmentsObservedAt: '2026-12-16T12:00:00Z' },
    },
  });
  const capNotes = findAll(root, n => n.className === 'tl-note');
  assert.ok(capNotes.some(n => /All range capped to 30 days/.test(n.textContent)));
  const outsideLabels = findAll(root, n => n.className === 'tl-outside');
  assert.ok(outsideLabels.some(n => n.textContent === 'Outside 30d'));

  // Explicit uiPrefs.timeZoneMode change from Settings syncs timezone, while unchanged polls keep manual toggle.
  handle.update({
    ...baseState,
    uiPrefs: { ...baseState.uiPrefs, timeZoneMode: 'utc' },
  });
  assert.equal(findAll(root, n => n.className === 'seg')[1].children[1].getAttribute('aria-pressed'), 'true');
  handle.update({
    ...baseState,
    uiPrefs: { ...baseState.uiPrefs, timeZoneMode: 'local' },
  });
  assert.equal(findAll(root, n => n.className === 'seg')[1].children[0].getAttribute('aria-pressed'), 'true');

  handle.destroy();
  assert.equal(root.children.length, 0);
});

test('CSS clamps right-edge 4px minimum bars inside .gantt and widens status column to minmax(84px, auto)', () => {
  const css = readFileSync(new URL('../assets/work-dashboard/timeline-view.css', import.meta.url), 'utf8');
  assert.match(css, /\.upshot-work \.gbar\s*\{[^}]*margin-left:\s*min\(var\(--x,\s*0%\),\s*calc\(100% - 4px\)\)/);
  assert.match(css, /\.upshot-work \.gbar\s*\{[^}]*min-width:\s*4px/);
  assert.match(css, /\.upshot-work \.gbar\s*\{[^}]*max-width:\s*100%/);
  assert.match(css, /\.upshot-work \.axis\s*\{[^}]*grid-template-columns:\s*42% 1fr minmax\(84px, auto\)/);
  assert.match(css, /\.upshot-work \.t-row\s*\{[^}]*grid-template-columns:\s*42% 1fr minmax\(84px, auto\)/);
  assert.match(css, /@media \(max-width: 640px\)/);
  assert.match(css, /\.upshot-work \.t-row \.gantt\s*\{[^}]*grid-column:\s*1 \/ -1/);
  assert.match(css, /\.upshot-work \.axis > span:first-child/);

  const observedAt = '2026-12-16T12:00:00Z';
  const range24h = timelinePanel.computeTimelineRange([], observedAt, '24h');
  const recent = timelinePanel.computeBarGeometry({
    startedAt: '2026-12-16T11:59:30Z',
  }, range24h, { observedAt, evidence: 'current' });
  assert.ok(recent);
  assert.equal(recent.left, 99.5);
  assert.equal(recent.width, 0.5);
});

test('preserves keyboard focus across update(), range toggles, and tz toggles without stealing external focus', () => {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const host = makeHost();

  const state = {
    snapshot: { observedAt: '2026-12-16T12:00:00Z', projects: [], pools: [] },
    projectId: 'atlas',
    project: {
      id: 'atlas',
      name: 'Atlas',
      tasks: [
        { id: 't1', title: 'Search filters', sliceRef: 'release-24/3', status: 'started', active: true, startedAt: '2026-12-16T11:45:00Z' },
        { id: 't2', title: 'Done work', status: 'completed', active: false, startedAt: '2026-12-16T10:15:00Z', endedAt: '2026-12-16T10:45:00Z' },
      ],
      sources: { assignments: 'available', assignmentsObservedAt: '2026-12-16T12:00:00Z' },
    },
    planFilter: 'all',
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'timeline' },
    selectedSliceRef: null,
    selectedTaskId: 't1',
    apiAvailable: false,
  };

  const handle = timelinePanel.mountPanel(container, state, host);
  const root = container.children[0];

  // Focus a task row, then trigger update() -> focus is restored to the new row with preventScroll.
  const firstRow = findAll(root, n => n.className === 't-row')[0];
  firstRow.focus();
  handle.update({ ...state, snapshot: { observedAt: '2026-12-16T12:01:00Z', projects: [], pools: [] } });
  const restoredRow = findAll(root, n => n.className === 't-row')[0];
  assert.notEqual(restoredRow, firstRow);
  assert.equal(doc.activeElement, restoredRow);
  assert.deepEqual(restoredRow.focusCalls[0], { preventScroll: true });

  // Focus a range button and click it -> focus stays on the newly rendered range button.
  const range6h = findAll(root, n => n.getAttribute('data-range') === '6h')[0];
  range6h.focus();
  range6h.click();
  const restored6h = findAll(root, n => n.getAttribute('data-range') === '6h')[0];
  assert.equal(doc.activeElement, restored6h);

  // Focus UTC toggle and click it -> focus stays on UTC toggle.
  const utcBtn = findAll(root, n => n.getAttribute('data-tz') === 'utc')[0];
  utcBtn.focus();
  utcBtn.click();
  assert.equal(doc.activeElement, findAll(root, n => n.getAttribute('data-tz') === 'utc')[0]);

  // When focus is outside root (e.g. a topbar button), update() must NOT steal focus.
  const externalBtn = doc.createElement('button');
  externalBtn.focus();
  handle.update({ ...state, snapshot: { observedAt: '2026-12-16T12:02:00Z', projects: [], pools: [] } });
  assert.equal(doc.activeElement, externalBtn);

  handle.destroy();
});

test('unmount and remount for the same project preserves range, manual timezone override, and history collapse state', () => {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const host = makeHost();

  const makeState = (projectId) => ({
    snapshot: { observedAt: '2026-12-16T12:00:00Z', projects: [], pools: [] },
    projectId,
    project: {
      id: projectId,
      name: projectId,
      tasks: [
        { id: 'a1', title: 'Active task', status: 'started', active: true, startedAt: '2026-12-16T11:45:00Z' },
        { id: 'h1', title: 'Done task', status: 'completed', active: false, startedAt: '2026-12-16T10:15:00Z', endedAt: '2026-12-16T10:45:00Z' },
      ],
      sources: { assignments: 'available', assignmentsObservedAt: '2026-12-16T12:00:00Z' },
    },
    planFilter: 'all',
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'timeline' },
    selectedSliceRef: null,
    selectedTaskId: null,
    apiAvailable: false,
  });

  const handle1 = timelinePanel.mountPanel(container, makeState('atlas'), host);
  const root1 = container.children[0];
  findAll(root1, n => n.getAttribute('data-range') === '24h')[0].click();
  findAll(root1, n => n.getAttribute('data-tz') === 'utc')[0].click();
  const details1 = findAll(root1, n => n.tagName === 'DETAILS')[0];
  details1.open = true;
  details1.dispatch('toggle');

  // Unmount (e.g. slice jump to List or visiting Insights/Settings).
  handle1.destroy();

  // Remount for the same project -> restores 24h, UTC, and expanded history.
  const handle2 = timelinePanel.mountPanel(container, makeState('atlas'), host);
  const root2 = container.children[0];
  assert.equal(findAll(root2, n => n.getAttribute('data-range') === '24h')[0].getAttribute('aria-pressed'), 'true');
  assert.equal(findAll(root2, n => n.getAttribute('data-tz') === 'utc')[0].getAttribute('aria-pressed'), 'true');
  assert.equal(findAll(root2, n => n.tagName === 'DETAILS')[0].open, true);
  handle2.destroy();

  // Mounting a different project starts with default 30m, Local, and collapsed history.
  const handle3 = timelinePanel.mountPanel(container, makeState('grove'), host);
  const root3 = container.children[0];
  assert.equal(findAll(root3, n => n.getAttribute('data-range') === '30m')[0].getAttribute('aria-pressed'), 'true');
  assert.equal(findAll(root3, n => n.getAttribute('data-tz') === 'local')[0].getAttribute('aria-pressed'), 'true');
  assert.equal(findAll(root3, n => n.tagName === 'DETAILS')[0].open, false);
  handle3.destroy();
});

test('ad-hoc Session tasks render violet tone, Session/source badges, tooltips, no slice jump, and hidden-sessions plan-filter banner', () => {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const host = makeHost();

  // Direct tone color verification across all task kinds/states.
  assert.equal(timelinePanel.taskToneColor({ kind: 'session', status: 'started', active: true }, 'current'), 'var(--violet)');
  assert.equal(timelinePanel.taskToneColor({ role: 'Implementation', status: 'started', active: true }, 'current'), 'var(--mint)');
  assert.equal(timelinePanel.taskToneColor({ role: 'Review', status: 'started', active: true }, 'current'), 'var(--sky)');
  assert.equal(timelinePanel.taskToneColor({ kind: 'session', status: 'started', active: true }, 'stale'), 'var(--amber)');
  assert.equal(timelinePanel.taskToneColor({ kind: 'session', status: 'started', active: true }, 'unverified'), 'var(--amber)');
  assert.equal(timelinePanel.taskToneColor({ kind: 'session', status: 'failed', active: false }, 'current'), 'var(--rose)');
  assert.equal(timelinePanel.taskToneColor({ kind: 'session', status: 'cancelled', active: false }, 'current'), 'var(--rose)');
  assert.equal(timelinePanel.taskToneColor({ kind: 'session', status: 'completed', active: false }, 'current'), 'var(--dim)');

  const t3Session = {
    id: 't3-sess-1',
    kind: 'session',
    source: 't3',
    role: 'Session',
    harness: 'T3',
    model: 'claude-sonnet-4-6',
    title: 'T3 · feat/search',
    sliceRef: 'release-24/1',
    status: 'started',
    active: true,
    activityEvidence: 'current',
    startedAt: '2026-12-18T11:50:00Z',
  };
  const claudeSession = {
    id: 'claude-sess-1',
    kind: 'session',
    source: 'claude-hook',
    role: 'Session',
    harness: 'claude-code',
    title: 'Claude Code · main',
    status: 'started',
    active: true,
    activityEvidence: 'current',
    startedAt: '2026-12-18T11:45:00Z',
  };
  const plannedTask = {
    id: 'u1',
    role: 'Implementation',
    model: 'gemini-4-neon',
    title: 'Search filters',
    sliceRef: 'release-24/1',
    status: 'started',
    active: true,
    activityEvidence: 'current',
    startedAt: '2026-12-18T11:40:00Z',
  };
  const unlinkedReview = {
    id: 'u2',
    role: 'Review',
    model: 'openai:gpt-5.4',
    title: 'Adversary review',
    status: 'started',
    active: true,
    activityEvidence: 'current',
    startedAt: '2026-12-18T11:35:00Z',
  };
  const doneSession = {
    id: 't3-sess-done',
    kind: 'session',
    source: 't3',
    role: 'Session',
    harness: 'T3',
    model: 'openai:gpt-5.4',
    title: 'T3 · done-branch',
    status: 'completed',
    active: false,
    activityEvidence: 'current',
    startedAt: '2026-12-18T11:00:00Z',
    endedAt: '2026-12-18T11:20:00Z',
  };

  const baseState = {
    snapshot: { observedAt: '2026-12-18T12:00:00Z', projects: [], pools: [] },
    projectId: 'atlas',
    project: {
      id: 'atlas',
      name: 'Atlas',
      tasks: [t3Session, claudeSession, plannedTask, unlinkedReview, doneSession],
      sources: { assignments: 'partial', assignmentsObservedAt: '2026-12-18T12:00:00Z' },
    },
    planFilter: 'all',
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'utc', defaultOpenOnly: true, defaultView: 'timeline' },
    selectedSliceRef: null,
    selectedTaskId: 't3-sess-1',
    apiAvailable: false,
  };

  const handle = timelinePanel.mountPanel(container, baseState, host);
  const root = container.children[0];
  const activeList = findAll(root, n => n.className === 'tl-active-list')[0];
  const activeItems = findAll(activeList, n => n.className === 'tl-item');
  assert.equal(activeItems.length, 4);

  const t3Item = activeItems[0];
  const t3Row = findAll(t3Item, n => n.className === 't-row')[0];
  assert.equal(t3Row.getAttribute('data-task-id'), 't3-sess-1');
  assert.equal(t3Row.getAttribute('data-kind'), 'session');
  assert.equal(findAll(t3Row, n => n.className === 'gbar')[0].style.getPropertyValue('--c'), 'var(--violet)');
  assert.equal(findAll(t3Row, n => n.className === 'tl-status-text')[0].style.getPropertyValue('--c'), 'var(--violet)');
  assert.equal(findAll(t3Row, n => n.className === 'tl-session-badge')[0].textContent, 'Session');
  assert.equal(findAll(t3Row, n => n.className === 'tl-source-badge')[0].textContent, 'T3');
  assert.match(t3Row.title, /Session \(T3\)/);
  assert.doesNotMatch(t3Row.title, /Slice release-24\/1/);
  // Session tasks must NEVER render a slice jump button even if sliceRef is present.
  assert.equal(findAll(t3Item, n => n.className === 'tl-slice-jump').length, 0);

  const claudeItem = activeItems[1];
  const claudeRow = findAll(claudeItem, n => n.className === 't-row')[0];
  assert.equal(claudeRow.getAttribute('data-kind'), 'session');
  assert.equal(findAll(claudeRow, n => n.className === 'tl-session-badge')[0].textContent, 'Session');
  assert.equal(findAll(claudeRow, n => n.className === 'tl-source-badge')[0].textContent, 'Claude Code');
  assert.match(findAll(claudeRow, n => n.className === 'tl-model')[0].textContent, /Claude Code/);
  assert.match(claudeRow.title, /Session \(Claude Code\)/);

  // Non-session planned task keeps mint tone and its slice jump button.
  const plannedItem = activeItems[2];
  assert.equal(findAll(plannedItem, n => n.className === 'gbar')[0].style.getPropertyValue('--c'), 'var(--mint)');
  assert.equal(findAll(plannedItem, n => n.className === 'tl-slice-jump').length, 1);

  // Completed session in history keeps dim tone.
  const historyList = findAll(root, n => n.className === 'tl-history-list')[0];
  assert.equal(findAll(historyList, n => n.className === 'tl-status-text')[0].style.getPropertyValue('--c'), 'var(--dim)');

  // Filtering by plan hides sessions (even t3Session with sliceRef) + unlinked review and explains how to view them.
  const filteredMixed = timelinePanel.filterTasksByPlan(baseState.project.tasks, 'release-24');
  assert.equal(filteredMixed.visible.length, 1);
  assert.equal(filteredMixed.hiddenUnlinked, 4);
  assert.equal(filteredMixed.hiddenSessions, 3);

  handle.update({ ...baseState, planFilter: 'release-24' });
  const mixedNotes = findAll(root, n => n.className === 'tl-note');
  assert.ok(mixedNotes.some(n => /4 unlinked tasks hidden.*3 ad-hoc sessions.*All plans/i.test(n.textContent)));

  // When only ad-hoc sessions are hidden by planFilter, the banner directly names the hidden ad-hoc sessions.
  handle.update({
    ...baseState,
    project: { ...baseState.project, tasks: [t3Session, claudeSession, plannedTask] },
    planFilter: 'release-24',
  });
  const sessionOnlyNotes = findAll(root, n => n.className === 'tl-note');
  assert.ok(sessionOnlyNotes.some(n => /2 ad-hoc sessions hidden while filtering by plan.*All plans/i.test(n.textContent)));

  handle.destroy();
});
