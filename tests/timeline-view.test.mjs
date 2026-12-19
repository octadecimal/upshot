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
    contains(target) {
      return target === node || node.children.some(child => child.contains(target));
    },
    matches(selectors) {
      return selectors.split(', ').some(selector => selector.startsWith('.')
        ? node.className.split(' ').includes(selector.slice(1))
        : node.tagName === selector.toUpperCase());
    },
    focus(opts) {
      node.focusCalls.push(opts ?? null);
      if (node.ownerDocument) node.ownerDocument.activeElement = node;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      listeners.set(type, (listeners.get(type) ?? []).filter(f => f !== fn));
    },
    listenerCount(type) { return listeners.get(type)?.length ?? 0; },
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
    ...createMockNode('document'),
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
      slices: {
        plans: [
          { name: 'release-24.md', title: 'Release 2.4', state: 'active' },
          { name: 'saved-views.md', title: 'Saved Views', state: 'active' },
        ],
        slices: [
          { ref: 'release-24/3', plan: 'release-24.md', title: 'Search filters', state: 'in progress' },
          { ref: 'release-24/2', plan: 'release-24.md', title: 'Export schema', state: 'in progress' },
          { ref: 'saved-views/1', plan: 'saved-views.md', title: 'Preset links', state: 'in progress' },
        ],
      },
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

  // Switch to Flat mode to verify flat active-first + collapsible history + loaded slice jump behavior.
  findAll(root, n => n.getAttribute('data-view-mode') === 'flat')[0].click();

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
      slices: {
        plans: [{ name: 'release-24.md', title: 'Release 2.4', state: 'active' }],
        slices: [{ ref: 'release-24/1', plan: 'release-24.md', title: 'Search filters', state: 'in progress' }],
      },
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
  findAll(root, n => n.getAttribute('data-view-mode') === 'flat')[0].click();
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

test('normalizePlanKey, filterTasksByPlan (.md and extensionless), and extended computeTimelineRange contracts', () => {
  assert.equal(timelinePanel.normalizePlanKey('alpha.md'), 'alpha');
  assert.equal(timelinePanel.normalizePlanKey('alpha'), 'alpha');
  assert.equal(timelinePanel.normalizePlanKey('alpha/1'), 'alpha');
  assert.equal(timelinePanel.normalizePlanKey('release-24.md'), 'release-24');
  assert.equal(timelinePanel.normalizePlanKey('release-24/3a'), 'release-24');
  assert.equal(timelinePanel.normalizePlanKey(''), '');
  assert.equal(timelinePanel.normalizePlanKey(null), '');

  const tasks = [
    { id: 't1', sliceRef: 'release-24/1', status: 'started', active: true },
    { id: 't2', sliceRef: 'other-plan/1', status: 'started', active: true },
    { id: 's1', kind: 'session', source: 't3', sliceRef: 'release-24/1', status: 'started', active: true },
    { id: 'u1', status: 'started', active: true },
  ];
  const byMd = timelinePanel.filterTasksByPlan(tasks, 'release-24.md');
  const bySlug = timelinePanel.filterTasksByPlan(tasks, 'release-24');
  assert.deepEqual(byMd.visible.map(t => t.id), ['t1']);
  assert.deepEqual(bySlug.visible.map(t => t.id), ['t1']);
  assert.equal(byMd.hiddenUnlinked, 2);
  assert.equal(byMd.hiddenSessions, 1);

  // Extended computeTimelineRange includes plan/slice lifecycle timestamps, observedMs, isZoomed, customRange, and nowMs.
  const observedAt = '2026-12-18T12:00:00Z';
  const obsMs = Date.parse(observedAt);
  const withLifecycle = timelinePanel.computeTimelineRange([], observedAt, 'all', {
    plans: [{ startedAt: '2026-12-15T12:00:00Z', completedAt: '2026-12-17T12:00:00Z' }],
    slices: [{ authorizedAt: '2026-12-16T00:00:00Z', mergedAt: '2026-12-17T12:00:00Z' }],
  });
  assert.equal(withLifecycle.validAxis, true);
  assert.equal(withLifecycle.untimedFallback, false);
  assert.equal(withLifecycle.startMs, Date.parse('2026-12-15T12:00:00Z'));
  assert.equal(withLifecycle.endMs, obsMs);
  assert.equal(withLifecycle.observedMs, obsMs);
  assert.equal(withLifecycle.isZoomed, false);

  const liveEnd = Date.parse('2026-12-18T12:05:00Z');
  const withNow = timelinePanel.computeTimelineRange([], observedAt, '30m', { nowMs: liveEnd });
  assert.equal(withNow.observedMs, obsMs);
  assert.equal(withNow.endMs, liveEnd);
  assert.equal(withNow.startMs, liveEnd - 30 * 60_000);
  assert.equal(withNow.isZoomed, false);

  const customStart = Date.parse('2026-12-18T10:00:00Z');
  const customEnd = Date.parse('2026-12-18T11:00:00Z');
  const zoomed = timelinePanel.computeTimelineRange([], observedAt, '6h', {
    customRange: { startMs: customStart, endMs: customEnd },
  });
  assert.equal(zoomed.validAxis, true);
  assert.equal(zoomed.isZoomed, true);
  assert.equal(zoomed.startMs, customStart);
  assert.equal(zoomed.endMs, customEnd);
  assert.equal(zoomed.durationMs, 60 * 60_000);
  assert.equal(zoomed.observedMs, obsMs);
});

test('computeSliceSegments resolves overlapping phases, waiting/bottleneck tails, evidence rules, and all merged modes', () => {
  const observedAt = '2026-12-18T12:00:00Z';
  const currentProject = { sources: { assignments: 'available', assignmentsObservedAt: observedAt } };

  // 1. Overlapping phases: review > implementation > failed, activeWorkMs is disjoint union of non-failed intervals.
  const overlapSlice = { ref: 'alpha/1', plan: 'alpha.md', state: 'in progress' };
  const overlapRes = timelinePanel.computeSliceSegments(overlapSlice, [
    { id: 'i1', sliceRef: 'alpha/1', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T10:00:00Z', endedAt: '2026-12-18T10:30:00Z' },
    { id: 'r1', sliceRef: 'alpha/1', role: 'Review', status: 'completed', active: false, startedAt: '2026-12-18T10:15:00Z', endedAt: '2026-12-18T10:25:00Z' },
    { id: 'f1', sliceRef: 'alpha/1', role: 'Implementation', status: 'failed', active: false, startedAt: '2026-12-18T10:20:00Z', endedAt: '2026-12-18T10:40:00Z' },
    // Session task with matching sliceRef MUST be ignored completely.
    { id: 'sess', kind: 'session', source: 't3', sliceRef: 'alpha/1', role: 'Session', status: 'started', active: true, startedAt: '2026-12-18T10:45:00Z' },
  ], { project: currentProject, observedAt });

  assert.deepEqual(
    overlapRes.segments.map(s => [s.phase, new Date(s.startMs).toISOString(), new Date(s.endMs).toISOString(), s.color]),
    [
      ['implementation', '2026-12-18T10:00:00.000Z', '2026-12-18T10:15:00.000Z', 'var(--mint)'],
      ['review', '2026-12-18T10:15:00.000Z', '2026-12-18T10:25:00.000Z', 'var(--sky)'],
      ['implementation', '2026-12-18T10:25:00.000Z', '2026-12-18T10:30:00.000Z', 'var(--mint)'],
      ['failed', '2026-12-18T10:30:00.000Z', '2026-12-18T10:40:00.000Z', 'var(--rose)'],
    ],
  );
  assert.equal(overlapRes.activeWorkMs, 30 * 60_000, 'activeWorkMs is disjoint union of non-failed intervals');
  // Terminal stop was failed (10:40 >= 10:30) -> NO waiting tail and NO bottleneck!
  assert.equal(overlapRes.waitingMs, 0);
  assert.equal(overlapRes.isBottleneck, false);

  // 2. Waiting tail after completed task with current evidence -> bottleneck when waiting >= 15m or waiting > activeWorkMs.
  const waitingRes = timelinePanel.computeSliceSegments(
    { ref: 'alpha/2', plan: 'alpha.md', state: 'in progress' },
    [
      { id: 'c1', sliceRef: 'alpha/2', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T11:30:00Z', endedAt: '2026-12-18T11:40:00Z' },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(waitingRes.segments.length, 2);
  assert.equal(waitingRes.segments[1].phase, 'waiting');
  assert.equal(waitingRes.segments[1].color, 'var(--amber)');
  assert.equal(waitingRes.waitingMs, 20 * 60_000);
  assert.equal(waitingRes.isBottleneck, true);

  // Waiting shorter than 15m can still be a bottleneck if waitingMs > activeWorkMs.
  const shortBottleneck = timelinePanel.computeSliceSegments(
    { ref: 'alpha/2b', plan: 'alpha.md', state: 'in progress' },
    [
      { id: 'c2', sliceRef: 'alpha/2b', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T11:45:00Z', endedAt: '2026-12-18T11:50:00Z' },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(shortBottleneck.activeWorkMs, 5 * 60_000);
  assert.equal(shortBottleneck.waitingMs, 10 * 60_000);
  assert.equal(shortBottleneck.isBottleneck, true);

  // 3. Stale, unverified, or absent observations NEVER emit a waiting tail on an unmerged slice.
  for (const proj of [
    { sources: { assignments: 'stale', assignmentsObservedAt: '2026-12-18T11:50:00Z' } },
    { sources: { assignments: 'unavailable' } },
    {},
  ]) {
    const noWait = timelinePanel.computeSliceSegments(
      { ref: 'alpha/3', plan: 'alpha.md', state: 'in progress' },
      [{ id: 'c3', sliceRef: 'alpha/3', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:20:00Z' }],
      { project: proj, observedAt },
    );
    assert.equal(noWait.waitingMs, 0);
    assert.equal(noWait.isBottleneck, false);
    assert.equal(noWait.segments.some(s => s.phase === 'waiting'), false);
  }

  // Active task after lastCompletedEndMs suppresses waiting tail.
  const activeAfterDone = timelinePanel.computeSliceSegments(
    { ref: 'alpha/4', plan: 'alpha.md', state: 'in progress' },
    [
      { id: 'c4', sliceRef: 'alpha/4', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:20:00Z' },
      { id: 'r4', sliceRef: 'alpha/4', role: 'Review', status: 'started', active: true, startedAt: '2026-12-18T11:25:00Z' },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(activeAfterDone.waitingMs, 0);
  assert.equal(activeAfterDone.segments.some(s => s.phase === 'waiting'), false);

  // 3b. Failed/cancelled task with startedAt: null blocks waiting tail and bottleneck flag.
  const failedNoStart = timelinePanel.computeSliceSegments(
    { ref: 'alpha/4b', plan: 'alpha.md', state: 'in progress' },
    [
      { id: 'c4b', sliceRef: 'alpha/4b', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:20:00Z' },
      { id: 'f4b', sliceRef: 'alpha/4b', role: 'Review', status: 'failed', active: false, startedAt: null, endedAt: '2026-12-18T11:30:00Z' },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(failedNoStart.waitingMs, 0);
  assert.equal(failedNoStart.isBottleneck, false);
  assert.equal(failedNoStart.segments.some(s => s.phase === 'waiting'), false);

  const cancelledUntimed = timelinePanel.computeSliceSegments(
    { ref: 'alpha/4c', plan: 'alpha.md', state: 'in progress' },
    [
      { id: 'c4c', sliceRef: 'alpha/4c', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:20:00Z' },
      { id: 'f4c', sliceRef: 'alpha/4c', role: 'Review', status: 'cancelled', active: false, startedAt: null, endedAt: null },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(cancelledUntimed.waitingMs, 0);
  assert.equal(cancelledUntimed.isBottleneck, false);

  // 3c. Active stale or active unverified linked task (even started earlier) blocks waiting tail on unmerged slice.
  const activeStaleTask = timelinePanel.computeSliceSegments(
    { ref: 'alpha/4d', plan: 'alpha.md', state: 'in progress' },
    [
      { id: 'c4d', sliceRef: 'alpha/4d', role: 'Implementation', status: 'completed', active: false, activityEvidence: 'current', startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:20:00Z' },
      { id: 's4d', sliceRef: 'alpha/4d', role: 'Review', status: 'started', active: true, activityEvidence: 'stale', startedAt: '2026-12-18T10:50:00Z', assignmentObservedAt: '2026-12-18T11:10:00Z' },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(activeStaleTask.waitingMs, 0);
  assert.equal(activeStaleTask.isBottleneck, false);
  assert.equal(activeStaleTask.segments.some(s => s.phase === 'waiting'), false);

  const activeUnverifiedTask = timelinePanel.computeSliceSegments(
    { ref: 'alpha/4e', plan: 'alpha.md', state: 'in progress' },
    [
      { id: 'c4e', sliceRef: 'alpha/4e', role: 'Implementation', status: 'completed', active: false, activityEvidence: 'current', startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:20:00Z' },
      { id: 'u4e', sliceRef: 'alpha/4e', role: 'Review', status: 'started', active: true, activityEvidence: 'unverified', startedAt: '2026-12-18T10:50:00Z' },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(activeUnverifiedTask.waitingMs, 0);
  assert.equal(activeUnverifiedTask.isBottleneck, false);
  assert.equal(activeUnverifiedTask.segments.some(s => s.phase === 'waiting'), false);

  // Latest completed task lacking current evidence blocks waiting tail on unmerged slice.
  const latestCompletedUnverified = timelinePanel.computeSliceSegments(
    { ref: 'alpha/4f', plan: 'alpha.md', state: 'in progress' },
    [
      { id: 'c4f', sliceRef: 'alpha/4f', role: 'Implementation', status: 'completed', active: false, activityEvidence: 'unverified', startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:20:00Z' },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(latestCompletedUnverified.waitingMs, 0);
  assert.equal(latestCompletedUnverified.isBottleneck, false);

  // 4. Merged slice modes:
  // (a) With task segments + waiting tail ending cleanly at mergedAt (no zero-width or post-merge phantom span).
  const mergedWithTasks = timelinePanel.computeSliceSegments(
    { ref: 'beta/1', plan: 'beta.md', state: 'merged', mergedAt: '2026-12-18T11:00:00Z', mergePr: 41 },
    [
      { id: 'm1', sliceRef: 'beta/1', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T10:00:00Z', endedAt: '2026-12-18T10:30:00Z' },
      { id: 'm2', sliceRef: 'beta/1', role: 'Review', status: 'completed', active: false, startedAt: '2026-12-18T10:30:00Z', endedAt: '2026-12-18T10:40:00Z' },
    ],
    { project: currentProject, observedAt },
  );
  assert.equal(mergedWithTasks.mode, 'segments');
  assert.deepEqual(mergedWithTasks.segments.map(s => s.phase), ['implementation', 'review', 'waiting']);
  assert.equal(mergedWithTasks.segments[2].endMs, Date.parse('2026-12-18T11:00:00Z'));
  assert.equal(mergedWithTasks.mergeCapAtMs, Date.parse('2026-12-18T11:00:00Z'));
  assert.equal(mergedWithTasks.mergePr, 41);
  assert.ok(mergedWithTasks.segments.every(s => s.endMs > s.startMs && s.endMs <= mergedWithTasks.mergeCapAtMs));

  // (a2) Completed right at mergedAt -> no zero-width waiting segment.
  const mergedExact = timelinePanel.computeSliceSegments(
    { ref: 'beta/1b', plan: 'beta.md', state: 'merged', mergedAt: '2026-12-18T10:30:00Z', mergePr: 42 },
    [{ id: 'm3', sliceRef: 'beta/1b', role: 'Implementation', status: 'completed', active: false, startedAt: '2026-12-18T10:00:00Z', endedAt: '2026-12-18T10:30:00Z' }],
    { project: currentProject, observedAt },
  );
  assert.deepEqual(mergedExact.segments.map(s => s.phase), ['implementation']);
  assert.equal(mergedExact.waitingMs, 0);

  // (a3) Merged slice NEVER emits a waiting tail from stale last-observed fallback or unverified completed task.
  const mergedStaleFallback = timelinePanel.computeSliceSegments(
    { ref: 'beta/1c', plan: 'beta.md', state: 'merged', mergedAt: '2026-12-18T11:00:00Z', mergePr: 46 },
    [
      { id: 'm-stale', sliceRef: 'beta/1c', role: 'Implementation', status: 'completed', active: false, activityEvidence: 'stale', startedAt: '2026-12-18T10:00:00Z', endedAt: null, assignmentObservedAt: '2026-12-18T10:20:00Z' },
    ],
    { project: { sources: { assignments: 'stale', assignmentsObservedAt: '2026-12-18T10:20:00Z' } }, observedAt },
  );
  assert.equal(mergedStaleFallback.waitingMs, 0);
  assert.equal(mergedStaleFallback.isBottleneck, false);
  assert.equal(mergedStaleFallback.segments.some(s => s.phase === 'waiting'), false);

  const mergedUnverifiedDone = timelinePanel.computeSliceSegments(
    { ref: 'beta/1d', plan: 'beta.md', state: 'merged', mergedAt: '2026-12-18T11:00:00Z', mergePr: 47 },
    [
      { id: 'm-unver', sliceRef: 'beta/1d', role: 'Implementation', status: 'completed', active: false, activityEvidence: 'unverified', startedAt: '2026-12-18T10:00:00Z', endedAt: '2026-12-18T10:20:00Z' },
    ],
    { project: { sources: { assignments: 'unavailable' } }, observedAt },
  );
  assert.equal(mergedUnverifiedDone.waitingMs, 0);
  assert.equal(mergedUnverifiedDone.isBottleneck, false);
  assert.equal(mergedUnverifiedDone.segments.some(s => s.phase === 'waiting'), false);

  // (b) No task segments + startedAt < mergedAt -> --merged work span [startedAt, mergedAt] + merge-cap.
  const mergedSpan = timelinePanel.computeSliceSegments(
    { ref: 'beta/2', plan: 'beta.md', state: 'merged', startedAt: '2026-12-18T09:00:00Z', mergedAt: '2026-12-18T10:00:00Z', mergePr: 43 },
    [],
    { project: currentProject, observedAt },
  );
  assert.equal(mergedSpan.mode, 'merged-span');
  assert.equal(mergedSpan.segments.length, 1);
  assert.equal(mergedSpan.segments[0].phase, 'merged');
  assert.equal(mergedSpan.segments[0].color, 'var(--merged)');
  assert.equal(mergedSpan.mergeCapAtMs, Date.parse('2026-12-18T10:00:00Z'));

  // (c) No task segments + no startedAt + valid mergedAt -> point-in-time merge-cap only.
  const mergedPoint = timelinePanel.computeSliceSegments(
    { ref: 'beta/3', plan: 'beta.md', state: 'merged', startedAt: null, mergedAt: '2026-12-18T10:00:00Z', mergePr: 44 },
    [],
    { project: currentProject, observedAt },
  );
  assert.equal(mergedPoint.mode, 'merge-point');
  assert.equal(mergedPoint.segments.length, 0);
  assert.equal(mergedPoint.mergeCapAtMs, Date.parse('2026-12-18T10:00:00Z'));

  // (d) No mergedAt -> untimed merged badge.
  const mergedUntimed = timelinePanel.computeSliceSegments(
    { ref: 'beta/4', plan: 'beta.md', state: 'merged', startedAt: null, mergedAt: null, mergePr: 45 },
    [],
    { project: currentProject, observedAt },
  );
  assert.equal(mergedUntimed.mode, 'untimed-merged');
  assert.equal(mergedUntimed.untimedMerged, true);
  assert.equal(mergedUntimed.mergeCapAtMs, null);
  assert.equal(mergedUntimed.mergePr, 45);
});

test('collectConcurrencyIntervals honors planFilter, showMerged, historical/active/stale intervals, and excludes unverified/untimed', () => {
  const observedAt = '2026-12-18T12:00:00Z';
  const project = {
    id: 'atlas',
    slices: {
      plans: [
        { name: 'alpha.md', title: 'Alpha', state: 'active' },
        { name: 'done.md', title: 'Done', state: 'complete' },
      ],
      slices: [
        { ref: 'alpha/1', plan: 'alpha.md', state: 'merged' },
        { ref: 'alpha/2', plan: 'alpha.md', state: 'in progress' },
        { ref: 'done/1', plan: 'done.md', state: 'merged' },
      ],
    },
    tasks: [
      { id: 't-active', sliceRef: 'alpha/2', status: 'started', active: true, startedAt: '2026-12-18T11:30:00Z' },
      { id: 't-hist-done', sliceRef: 'alpha/1', status: 'completed', active: false, startedAt: '2026-12-18T10:00:00Z', endedAt: '2026-12-18T10:30:00Z' },
      { id: 't-hist-fail', sliceRef: 'alpha/2', status: 'failed', active: false, startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:10:00Z' },
      { id: 't-stale', sliceRef: 'alpha/2', status: 'started', active: true, activityEvidence: 'stale', assignmentObservedAt: '2026-12-18T11:20:00Z', startedAt: '2026-12-18T11:05:00Z' },
      { id: 't-unver', sliceRef: 'alpha/2', status: 'started', active: true, activityEvidence: 'unverified', startedAt: '2026-12-18T11:40:00Z' },
      { id: 't-unver-done', sliceRef: 'alpha/2', status: 'completed', active: false, activityEvidence: 'unverified', startedAt: '2026-12-18T10:15:00Z', endedAt: '2026-12-18T10:25:00Z' },
      { id: 't-unver-fail', sliceRef: 'alpha/2', status: 'failed', active: false, activityEvidence: 'unverified', startedAt: '2026-12-18T10:30:00Z', endedAt: '2026-12-18T10:35:00Z' },
      { id: 't-untimed', sliceRef: 'alpha/2', status: 'started', active: true },
      { id: 't-done-plan', sliceRef: 'done/1', status: 'completed', active: false, startedAt: '2026-12-18T09:00:00Z', endedAt: '2026-12-18T09:30:00Z' },
      { id: 's-adhoc', kind: 'session', source: 't3', status: 'started', active: true, startedAt: '2026-12-18T11:45:00Z' },
    ],
    sources: { assignments: 'available', assignmentsObservedAt: observedAt },
  };

  const allShown = timelinePanel.collectConcurrencyIntervals(project, { planFilter: 'all', showMerged: true, observedAt });
  assert.deepEqual(
    allShown.map(iv => iv.id).sort(),
    ['s-adhoc', 't-active', 't-done-plan', 't-hist-done', 't-hist-fail', 't-stale'],
  );

  // Hiding merged drops alpha/1 (merged slice) and done/1 (complete plan), keeping open alpha/2 tasks and ad-hoc session.
  const hideMerged = timelinePanel.collectConcurrencyIntervals(project, { planFilter: 'all', showMerged: false, observedAt });
  assert.deepEqual(
    hideMerged.map(iv => iv.id).sort(),
    ['s-adhoc', 't-active', 't-hist-fail', 't-stale'],
  );

  // Filtering by alpha.md matches alpha/1 and alpha/2 identically to 'alpha', excluding done/1 and ad-hoc session.
  const byAlphaMd = timelinePanel.collectConcurrencyIntervals(project, { planFilter: 'alpha.md', showMerged: true, observedAt });
  const byAlphaSlug = timelinePanel.collectConcurrencyIntervals(project, { planFilter: 'alpha', showMerged: true, observedAt });
  assert.deepEqual(byAlphaMd.map(iv => iv.id).sort(), ['t-active', 't-hist-done', 't-hist-fail', 't-stale']);
  assert.deepEqual(byAlphaSlug.map(iv => iv.id).sort(), byAlphaMd.map(iv => iv.id).sort());
});

test('By Plan hierarchy renders merged plans/slices with --merged, PR #N pills, collapsible rows, pinned sessions, inspector cards, and persists state across update()', () => {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const inspectedNodes = [];
  const host = makeHost();
  host.shell.setInspector = node => inspectedNodes.push(node);

  const observedAt = '2026-12-18T12:00:00Z';
  const collectText = node => [node.textContent, ...(node.children ?? []).map(collectText)].join(' ');

  const project = {
    id: 'atlas',
    name: 'Atlas',
    slices: {
      plans: [
        { name: 'shipped.md', title: 'Shipped Plan', state: 'complete', startedAt: '2026-12-18T08:00:00Z', completedAt: '2026-12-18T10:00:00Z' },
        { name: 'release-24.md', title: 'Release 2.4', state: 'active', startedAt: '2026-12-18T10:15:00Z', completedAt: null },
      ],
      slices: [
        {
          ref: 'shipped/1', plan: 'shipped.md', title: 'Core migration', state: 'merged',
          authorizedAt: '2026-12-18T08:00:00Z', startedAt: '2026-12-18T08:30:00Z', mergedAt: '2026-12-18T10:00:00Z',
          mergePr: 77, prs: [{ number: 77, url: 'https://github.com/octadecimal/upshot/pull/77' }],
          planUrl: 'https://evil.example/phish',
        },
        {
          ref: 'release-24/1', plan: 'release-24.md', title: 'Search filters', state: 'in progress',
          authorizedAt: '2026-12-18T10:15:00Z', startedAt: '2026-12-18T10:30:00Z', mergedAt: null,
          mergePr: null, prs: [],
        },
        {
          ref: 'release-24/2', plan: 'release-24.md', title: 'Waiting slice', state: 'in progress',
          authorizedAt: '2026-12-18T10:20:00Z', startedAt: '2026-12-18T11:00:00Z', mergedAt: null,
          mergePr: null, prs: [],
        },
      ],
    },
    tasks: [
      { id: 't-active', title: 'Search filters', sliceRef: 'release-24/1', role: 'Implementation', model: 'gemini-4-neon', status: 'started', active: true, activityEvidence: 'current', startedAt: '2026-12-18T11:40:00Z' },
      { id: 't-wait-done', title: 'Waiting slice', sliceRef: 'release-24/2', role: 'Implementation', model: 'openai:gpt-5.4', status: 'completed', active: false, activityEvidence: 'current', startedAt: '2026-12-18T11:00:00Z', endedAt: '2026-12-18T11:20:00Z' },
      { id: 't-sess', kind: 'session', source: 't3', role: 'Session', harness: 'T3', title: 'T3 · adhoc-fix', sliceRef: 'release-24/1', status: 'started', active: true, activityEvidence: 'current', startedAt: '2026-12-18T11:45:00Z' },
      { id: 't-foreign', title: 'Foreign slice task', sliceRef: 'other-project/9', role: 'Implementation', model: 'claude-sonnet-4-6', status: 'started', active: true, activityEvidence: 'current', startedAt: '2026-12-18T11:50:00Z' },
    ],
    sources: { plans: 'available', assignments: 'partial', assignmentsObservedAt: observedAt },
  };

  const baseState = {
    snapshot: { observedAt, projects: [project], pools: [] },
    projectId: 'atlas',
    project,
    planFilter: 'all',
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'utc', defaultOpenOnly: true, defaultView: 'timeline' },
    selectedSliceRef: null,
    selectedTaskId: null,
    apiAvailable: false,
  };

  const handle = timelinePanel.mountPanel(container, baseState, host);
  const root = container.children[0];

  // Defaults to By Plan when plans exist, Show merged defaults to true.
  const viewByPlanBtn = findAll(root, n => n.getAttribute('data-view-mode') === 'plan')[0];
  const viewFlatBtn = findAll(root, n => n.getAttribute('data-view-mode') === 'flat')[0];
  const showMergedBtn = findAll(root, n => n.getAttribute('data-show-merged') !== null)[0];
  assert.equal(viewByPlanBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(viewFlatBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(showMergedBtn.getAttribute('aria-pressed'), 'true');

  // Switch to All range so 08:00..12:00 plan/slice bars and merge-caps are inside the axis.
  findAll(root, n => n.getAttribute('data-range') === 'all')[0].click();

  // Plans ordered active-first (release-24 before shipped).
  const planGroups = findAll(root, n => n.getAttribute('data-plan-group') !== null);
  assert.deepEqual(planGroups.map(g => g.getAttribute('data-plan-group')), ['release-24', 'shipped']);

  // Complete plan renders with var(--merged), geometric completion cap (SVG), Complete · 1/1 merged pill, and NO plan-level PR #N.
  const shippedPlanRow = findAll(planGroups[1], n => n.getAttribute('data-plan-id') === 'shipped')[0];
  assert.equal(shippedPlanRow.getAttribute('data-merged'), 'true');
  const shippedPlanBar = findAll(shippedPlanRow, n => n.getAttribute('data-phase') === 'merged')[0];
  assert.equal(shippedPlanBar.style.getPropertyValue('--c'), 'var(--merged)');
  const shippedPlanCap = findAll(shippedPlanRow, n => n.getAttribute('data-completion-cap') === 'true')[0];
  assert.ok(shippedPlanCap);
  assert.equal(shippedPlanCap.children[0].namespaceURI, 'http://www.w3.org/2000/svg');
  const shippedPlanPill = findAll(shippedPlanRow, n => n.className.includes('tl-plan-pill'))[0];
  assert.equal(shippedPlanPill.textContent, 'Complete · 1/1 merged');
  assert.equal(findAll(shippedPlanRow, n => n.className.includes('tl-pr-pill')).length, 0, 'plan row must never fabricate PR #N');

  // Merged slice renders with var(--merged) span, geometric merge-cap SVG, and PR #77 pill.
  const shippedSliceRow = findAll(planGroups[1], n => n.getAttribute('data-slice-id') === 'shipped/1')[0];
  assert.equal(shippedSliceRow.getAttribute('data-merged'), 'true');
  assert.equal(findAll(shippedSliceRow, n => n.getAttribute('data-phase') === 'merged')[0].style.getPropertyValue('--c'), 'var(--merged)');
  const sliceMergeCap = findAll(shippedSliceRow, n => n.getAttribute('data-merge-cap') === 'true')[0];
  assert.ok(sliceMergeCap);
  assert.equal(sliceMergeCap.children[0].namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(findAll(shippedSliceRow, n => n.getAttribute('data-pr') === '77')[0].textContent, 'PR #77');

  // Waiting slice renders waiting segment in --amber and bottleneck readout.
  const waitingSliceRow = findAll(planGroups[0], n => n.getAttribute('data-slice-id') === 'release-24/2')[0];
  assert.equal(findAll(waitingSliceRow, n => n.getAttribute('data-phase') === 'waiting')[0].style.getPropertyValue('--c'), 'var(--amber)');
  assert.match(collectText(waitingSliceRow), /Wait 40m/);

  // Ad-hoc session is pinned in Ad-hoc sessions group under All plans, NEVER nested under release-24/1.
  const sessGroup = findAll(root, n => n.getAttribute('data-group') === 'sessions')[0];
  assert.ok(sessGroup);
  assert.equal(findAll(sessGroup, n => n.getAttribute('data-task-id') === 't-sess').length, 1);
  assert.equal(findAll(planGroups[0], n => n.getAttribute('data-task-id') === 't-sess').length, 0);

  // Foreign unlinked task lives in Unlinked tasks with ZERO slice jump buttons (never jumping across projects).
  const unlinkedGroup = findAll(root, n => n.getAttribute('data-group') === 'unlinked')[0];
  assert.ok(unlinkedGroup);
  assert.equal(findAll(unlinkedGroup, n => n.getAttribute('data-task-id') === 't-foreign').length, 1);
  assert.equal(findAll(unlinkedGroup, n => n.className === 'tl-slice-jump').length, 0);

  // Clicking Plan row and Slice row calls host.shell.setInspector without leaving Timeline.
  shippedPlanRow.click();
  assert.equal(inspectedNodes.length, 1);
  assert.match(collectText(inspectedNodes[0]), /Shipped Plan.*Complete.*1\/1 merged/);
  assert.equal(host.selectedSlices.length, 0);

  const shippedSliceRowAfterPlanClick = findAll(root, n => n.getAttribute('data-slice-id') === 'shipped/1')[0];
  shippedSliceRowAfterPlanClick.click();
  assert.equal(inspectedNodes.length, 2);
  const sliceCard = inspectedNodes[1];
  assert.match(collectText(sliceCard), /shipped\/1.*Core migration/);
  // Valid https://github.com PR link renders as <a>, while non-GitHub planUrl is NOT rendered as <a>!
  const links = findAll(sliceCard, n => n.tagName === 'A');
  assert.equal(links.length, 1);
  assert.equal(links[0].href, 'https://github.com/octadecimal/upshot/pull/77');
  const openInListBtn = findAll(sliceCard, n => n.getAttribute('data-open-slice') === 'shipped/1')[0];
  assert.equal(openInListBtn.textContent, 'Open slice in List →');
  openInListBtn.click();
  assert.deepEqual(host.selectedSlices, ['shipped/1']);

  // Collapse release-24 plan and expand release-24/2 slice; live update() preserves both plus view mode & Show merged.
  const toggleReleasePlan = findAll(root, n => n.getAttribute('data-plan-toggle') === 'release-24')[0];
  assert.equal(toggleReleasePlan.getAttribute('aria-expanded'), 'true');
  toggleReleasePlan.click();
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === 'release-24')[0].getAttribute('aria-expanded'), 'false');
  assert.equal(findAll(root, n => n.getAttribute('data-slice-id') === 'release-24/1').length, 0);

  // Toggling Show merged off hides shipped plan; selecting shipped.md in topbar displays one-click reveal prompt.
  findAll(root, n => n.getAttribute('data-show-merged') !== null)[0].click();
  assert.equal(findAll(root, n => n.getAttribute('data-plan-group') === 'shipped').length, 0);

  // Live update() preserves collapsed release-24 plan and Show merged = false.
  handle.update({
    ...baseState,
    snapshot: { ...baseState.snapshot, observedAt: '2026-12-18T12:01:00Z' },
  });
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === 'release-24')[0].getAttribute('aria-expanded'), 'false');
  assert.equal(findAll(root, n => n.getAttribute('data-show-merged') !== null)[0].getAttribute('aria-pressed'), 'false');

  // Selecting merged plan via .md filter while Show merged is off surfaces one-click reveal prompt.
  handle.update({ ...baseState, planFilter: 'shipped.md' });
  const revealBtn = findAll(root, n => n.getAttribute('data-reveal-merged') === 'true')[0];
  assert.ok(revealBtn, 'selecting a merged plan while Show merged is off must offer one-click reveal');
  revealBtn.click();
  assert.equal(findAll(root, n => n.getAttribute('data-plan-group') === 'shipped').length, 1);

  // Filtering by release-24.md in By Plan hides ad-hoc session and shows hidden-session banner.
  handle.update({ ...baseState, planFilter: 'release-24.md' });
  assert.equal(findAll(root, n => n.getAttribute('data-group') === 'sessions').length, 0);
  assert.ok(findAll(root, n => n.className === 'tl-note').some(n => /ad-hoc session.*All plans/i.test(n.textContent)));

  // Switching to Flat preserves active-first + history and keeps .md plan-filter banner and scoped jump links.
  findAll(root, n => n.getAttribute('data-view-mode') === 'flat')[0].click();
  assert.equal(findAll(root, n => n.className === 'tl-active-list').length, 1);
  assert.equal(findAll(root, n => n.tagName === 'DETAILS').length, 1);
  assert.ok(findAll(root, n => n.className === 'tl-note').some(n => /ad-hoc session.*All plans/i.test(n.textContent)));
  // In Flat under All plans, foreign task still gets NO slice jump button while loaded release-24/1 DOES.
  handle.update({ ...baseState, planFilter: 'all' });
  const flatJumps = findAll(root, n => n.className === 'tl-slice-jump').map(b => b.textContent);
  assert.ok(flatJumps.includes('↳ release-24/1'));
  assert.equal(flatJumps.includes('↳ other-project/9'), false);

  handle.destroy();
});

test('review regressions: slices:null no jump, untimed merged cap with segments, Show merged focus, inspector refresh on update/remount, and By Plan planFilter unlinked hiding', () => {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const observedAt = '2026-12-18T12:00:00Z';
  const collectText = node => [node.textContent, ...(node.children ?? []).map(collectText)].join(' ');

  // 1. slices: null with foreign sliceRef: 'other/9' must NEVER render a slice jump button.
  const hostNoSlices = makeHost();
  const handleNoSlices = timelinePanel.mountPanel(container, {
    snapshot: { observedAt, projects: [], pools: [] },
    projectId: 'no-plans',
    project: {
      id: 'no-plans',
      name: 'No Plans',
      slices: null,
      tasks: [
        { id: 'f1', title: 'Cross-project task', sliceRef: 'other/9', status: 'started', active: true, startedAt: '2026-12-18T11:45:00Z' },
      ],
      sources: { assignments: 'available', assignmentsObservedAt: observedAt },
    },
    planFilter: 'all',
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'utc', defaultOpenOnly: true, defaultView: 'timeline' },
    selectedSliceRef: null,
    selectedTaskId: null,
    apiAvailable: false,
  }, hostNoSlices);
  assert.equal(findAll(container, n => n.className === 'tl-slice-jump').length, 0);
  handleNoSlices.destroy();

  // 2. Merged slice with task segments and mergedAt: null renders both phase segment AND compact --merged end cap/badge.
  // 3. Show merged button uses constant data-focus-key="show-merged" and preserves keyboard focus across toggles.
  // 4. By Plan hides unlinked tasks (including a/99) under planFilter !== 'all' even when plan a is hidden by Show merged: off.
  // 5. selectedInspector refreshes on update() and remount with { openMobile: false }.
  timelinePanel.resetTimelineStateCache();
  const inspectorCalls = [];
  const host = makeHost();
  host.shell.setInspector = (node, opts) => inspectorCalls.push({ node, opts });

  const makeState = ({ sliceMerged = false, planFilter = 'all', obs = observedAt } = {}) => ({
    snapshot: { observedAt: obs, projects: [], pools: [] },
    projectId: 'relay',
    project: {
      id: 'relay',
      name: 'Relay',
      slices: {
        plans: [
          { name: 'a.md', title: 'Plan A', state: 'complete', startedAt: '2026-12-18T08:00:00Z', completedAt: '2026-12-18T09:00:00Z' },
          { name: 'b.md', title: 'Plan B', state: sliceMerged ? 'complete' : 'active', startedAt: '2026-12-18T11:00:00Z', completedAt: sliceMerged ? '2026-12-18T11:55:00Z' : null },
        ],
        slices: [
          {
            ref: 'a/1', plan: 'a.md', title: 'Shallow merged slice', state: 'merged',
            authorizedAt: '2026-12-18T08:00:00Z', startedAt: '2026-12-18T11:35:00Z', mergedAt: null,
            mergePr: 88, prs: [{ number: 88, url: 'https://github.com/octadecimal/upshot/pull/88' }],
          },
          {
            ref: 'b/1', plan: 'b.md', title: 'Active slice', state: sliceMerged ? 'merged' : 'in progress',
            authorizedAt: '2026-12-18T11:00:00Z', startedAt: '2026-12-18T11:35:00Z',
            mergedAt: sliceMerged ? '2026-12-18T11:55:00Z' : null,
            mergePr: sliceMerged ? 92 : null,
            prs: sliceMerged ? [{ number: 92, url: 'https://github.com/octadecimal/upshot/pull/92' }] : [],
          },
        ],
      },
      tasks: [
        { id: 'ta1', title: 'Shallow work', sliceRef: 'a/1', role: 'Implementation', status: 'completed', active: false, activityEvidence: 'current', startedAt: '2026-12-18T11:35:00Z', endedAt: '2026-12-18T11:50:00Z' },
        { id: 'ta99', title: 'Unloaded slice in plan A', sliceRef: 'a/99', role: 'Implementation', status: 'started', active: true, activityEvidence: 'current', startedAt: '2026-12-18T11:45:00Z' },
        { id: 'tb1', title: 'Active work', sliceRef: 'b/1', role: 'Implementation', status: sliceMerged ? 'completed' : 'started', active: !sliceMerged, activityEvidence: 'current', startedAt: '2026-12-18T11:35:00Z', endedAt: sliceMerged ? '2026-12-18T11:50:00Z' : null },
      ],
      sources: { plans: 'available', assignments: 'available', assignmentsObservedAt: obs },
    },
    planFilter,
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'utc', defaultOpenOnly: true, defaultView: 'timeline' },
    selectedSliceRef: null,
    selectedTaskId: null,
    apiAvailable: false,
  });

  // Model check for Finding 8: buildTimelineHierarchy hides a/99 under planFilter: 'a.md' regardless of showMerged.
  const stateInit = makeState();
  const hFilteredOff = timelinePanel.buildTimelineHierarchy(stateInit.project, { planFilter: 'a.md', showMerged: false, observedAt });
  assert.equal(hFilteredOff.plans.length, 0);
  assert.equal(hFilteredOff.selectedPlanHiddenByMerged, true);
  assert.equal(hFilteredOff.unlinkedTasks.length, 0, 'By Plan must hide unlinked tasks under planFilter !== all');

  const hFilteredOn = timelinePanel.buildTimelineHierarchy(stateInit.project, { planFilter: 'a.md', showMerged: true, observedAt });
  assert.equal(hFilteredOn.unlinkedTasks.length, 0);

  const handle = timelinePanel.mountPanel(container, stateInit, host);
  const root = container.children[0];

  // Finding 5: merged slice a/1 with mergedAt: null and visible task segment renders both phase segment and --merged end cap.
  const shallowRow = findAll(root, n => n.getAttribute('data-slice-id') === 'a/1')[0];
  assert.ok(shallowRow);
  assert.equal(findAll(shallowRow, n => n.getAttribute('data-phase') === 'implementation').length, 1);
  const untimedCap = findAll(shallowRow, n => n.getAttribute('data-untimed-merge-cap') === 'true')[0];
  assert.ok(untimedCap, 'untimed merged slice with segments must render compact --merged cap/badge on track');
  assert.equal(untimedCap.style.getPropertyValue('--c'), 'var(--merged)');
  assert.equal(untimedCap.children[0].namespaceURI, 'http://www.w3.org/2000/svg');

  // Finding 6: Show merged toggle uses constant data-focus-key="show-merged" and keeps focus across toggles.
  const showMergedBtn1 = findAll(root, n => n.getAttribute('data-focus-key') === 'show-merged')[0];
  assert.ok(showMergedBtn1);
  assert.equal(showMergedBtn1.getAttribute('aria-pressed'), 'true');
  showMergedBtn1.focus();
  showMergedBtn1.click();
  const showMergedBtn2 = findAll(root, n => n.getAttribute('data-focus-key') === 'show-merged')[0];
  assert.equal(showMergedBtn2.getAttribute('aria-pressed'), 'false');
  assert.equal(doc.activeElement, showMergedBtn2, 'focus must stay on Show merged button after turning off');
  assert.deepEqual(showMergedBtn2.focusCalls[0], { preventScroll: true });

  // Finding 8 in DOM: with Show merged off and planFilter='a.md', no Unlinked tasks group renders for a/99.
  handle.update(makeState({ planFilter: 'a.md' }));
  assert.equal(findAll(root, n => n.getAttribute('data-group') === 'unlinked').length, 0);
  assert.equal(findAll(root, n => n.getAttribute('data-reveal-merged') === 'true').length, 1);

  // Restore All plans and Show merged on (checking focus preservation toggling back on too).
  handle.update(makeState({ planFilter: 'all' }));
  const showMergedOffBtn = findAll(root, n => n.getAttribute('data-focus-key') === 'show-merged')[0];
  showMergedOffBtn.focus();
  showMergedOffBtn.click();
  const showMergedOnBtn = findAll(root, n => n.getAttribute('data-focus-key') === 'show-merged')[0];
  assert.equal(showMergedOnBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(doc.activeElement, showMergedOnBtn, 'focus must stay on Show merged button after turning back on');

  // Finding 7: inspect active slice b/1, then receive update() where b/1 merged -> inspector refreshes with { openMobile: false }.
  const sliceBRow = findAll(root, n => n.getAttribute('data-slice-id') === 'b/1')[0];
  sliceBRow.click();
  assert.equal(inspectorCalls.length, 1);
  assert.equal(inspectorCalls[0].opts, undefined, 'explicit click opens mobile sheet via default options');
  assert.match(collectText(inspectorCalls[0].node), /In progress/);

  handle.update(makeState({ sliceMerged: true, obs: '2026-12-18T12:01:00Z' }));
  assert.equal(inspectorCalls.length, 2);
  assert.deepEqual(inspectorCalls[1].opts, { openMobile: false }, 'background update must not re-open mobile sheet');
  assert.match(collectText(inspectorCalls[1].node), /Merged.*PR #92/);

  // Remounting for the same project refreshes cached selectedInspector via setInspector(..., { openMobile: false }).
  handle.destroy();
  const handle2 = timelinePanel.mountPanel(container, makeState({ sliceMerged: true, obs: '2026-12-18T12:02:00Z' }), host);
  assert.equal(inspectorCalls.length, 3);
  assert.deepEqual(inspectorCalls[2].opts, { openMobile: false }, 'remount refresh must not pop open mobile sheet');
  assert.match(collectText(inspectorCalls[2].node), /b\/1.*Merged.*PR #92/);
  handle2.destroy();
});

test('concurrency counts simultaneous work in half-open buckets and draws an accessible stepped SVG', async () => {
  const zoom = await import('../assets/work-dashboard/timeline-zoom.js');
  const range = { startMs: 0, endMs: 120, durationMs: 120, validAxis: true };
  const series = zoom.computeConcurrencySeries([
    [-10, 5], [5, 25], [25, 30], [30, 61], [35, 55], [60, 90],
    [60, 61], [90, 100], [120, 150], [40, 40], [NaN, 50],
  ].map(([startMs, endMs]) => ({ startMs, endMs })), range, { buckets: 4 });
  assert.deepEqual(series, { counts: [1, 2, 3, 1], peak: 3, peakAt: 60 });
  const empty = zoom.computeConcurrencySeries([], range);
  assert.equal(empty.counts.length, 48);
  assert.equal(empty.peakAt, null);
  assert.equal(empty.peak, 0);
  const svg = zoom.renderConcurrencySparkline(createMockDoc(), series);
  assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.match(svg.getAttribute('aria-label'), /Peak 3/);
  assert.match(svg.children[0].getAttribute('d'), /H.*V/);
  const wide = { ...range, endMs: 120000, durationMs: 120000 };
  assert.deepEqual(zoom.computeZoomWindow(wide, 110, 99), { startMs: 60000, endMs: 120000 });
  assert.deepEqual(zoom.computeZoomWindow(wide, 75, 15), { startMs: 18000, endMs: 90000 });
  assert.equal(zoom.computeNowLinePosition(wide, 30000), 25);
  assert.equal(zoom.computeNowLinePosition(wide, 120001), null);
});

test('zoomed end tick formats the actual endpoint even for minute-long windows', () => {
  const endMs = Date.parse('2026-12-15T10:22:00Z');
  const range = timelinePanel.computeTimelineRange([], endMs, '30m', {
    customRange: { startMs: endMs - 60000, endMs },
  });
  const ticks = timelinePanel.formatAxisTicks(range, 'utc');
  assert.match(ticks.at(-1), /10:22/);
  assert.equal(new Set(ticks).size, 4);
});

function zoomPanel(live = false) {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const host = makeHost();
  const state = {
    project: { id: 'atlas', tasks: [{ id: 'one', title: 'Search', startedAt: '2026-12-15T10:01:00Z',
      activityEvidence: 'current', status: 'Building' }] },
    snapshot: { observedAt: '2026-12-15T10:30:00Z' }, apiAvailable: live, uiPrefs: { timeZoneMode: 'utc' },
  };
  const container = doc.createElement('div');
  const panel = timelinePanel.mountPanel(container, state, host);
  const root = container.children[0];
  const byClass = name => findAll(root, n => n.className.split(' ').includes(name))[0];
  const button = key => findAll(root, n => n.getAttribute('data-focus-key') === key)[0];
  const ticks = () => byClass('axis-t').children.map(n => n.textContent);
  function down(target, clientX = 10) {
    target.getBoundingClientRect = () => ({ left: 0, width: 600 });
    root.dispatch('pointerdown', { target, clientX, pointerId: 4, button: 0 });
  }
  return { doc, host, state, root, panel, byClass, button, ticks, down, container };
}

test('track brush permits clicks, excludes controls, suppresses drag selection and persists zoom per project', () => {
  const { doc, host, state, root, panel, byClass, button, ticks, down, container } = zoomPanel();
  assert.ok(byClass('tl-now-line'));
  const track = byClass('gantt');
  const row = byClass('t-row');
  const pin = doc.createElement('button');
  pin.className = 'tl-pin';
  byClass('axis-t').append(pin);
  down(pin);
  assert.equal(doc.listenerCount('pointermove'), 0);
  down(byClass('tl-meta'));
  assert.equal(doc.listenerCount('pointermove'), 0);
  row.click();
  down(track);
  doc.dispatch('pointermove', { clientX: 15, pointerId: 4 });
  doc.dispatch('pointerup', { clientX: 15, pointerId: 4 });
  row.click();
  assert.equal(host.selectedTasks.length, 2);
  assert.equal(ticks()[3], 'Now');
  down(track);
  doc.dispatch('pointermove', { clientX: 16, pointerId: 4 });
  assert.ok(byClass('tl-brush').style.getPropertyValue('--zw'));
  doc.dispatch('pointerup', { clientX: 16, pointerId: 4 });
  let prevented = false;
  root.dispatch('click', { target: row, detail: 1, preventDefault() { prevented = true; },
    stopImmediatePropagation() {} });
  if (!prevented) row.click();
  assert.equal(host.selectedTasks.length, 2);
  assert.equal(root.listenerCount('click'), 0);
  // 30 minutes / 600 px = 3 s per px. Center one minute on x = 13.
  assert.equal(ticks()[0], '10:00:09');
  assert.equal(ticks()[3], '10:01:09');
  assert.equal(doc.listenerCount('pointermove'), 0);
  const zoomTicks = ticks();
  assert.notEqual(zoomTicks.at(-1), 'Now');
  assert.ok(button('jump-now'));
  assert.ok(!byClass('tl-now-line'));
  panel.update({ ...state, snapshot: { observedAt: '2026-12-15T10:31:00Z' } });
  assert.deepEqual(ticks(), zoomTicks);
  panel.update({ ...state, project: { ...state.project, id: 'grove' } });
  assert.equal(ticks().at(-1), 'Now');
  panel.update(state);
  assert.deepEqual(ticks(), zoomTicks);
  doc.dispatch('keydown', { key: 'Escape', target: doc.createElement('input') });
  assert.deepEqual(ticks(), zoomTicks);
  button('jump-now').click();
  assert.equal(ticks().at(-1), 'Now');
  for (const reset of [
    () => button('reset-zoom').click(),
    () => findAll(root, n => n.getAttribute('data-range') === '30m')[0].click(),
    () => doc.dispatch('keydown', { key: 'Escape', target: root }),
    () => root.dispatch('dblclick', { target: byClass('axis-t') }),
    () => button('zoom-out').click(),
  ]) {
    button('zoom-in').click();
    assert.notEqual(ticks().at(-1), 'Now');
    reset();
    assert.equal(ticks().at(-1), 'Now');
  }
  down(byClass('axis-t'));
  doc.dispatch('pointercancel', { pointerId: 4 });
  assert.equal(doc.listenerCount('pointermove'), 0);
  down(byClass('gantt'));
  panel.destroy();
  for (const type of ['pointermove', 'pointerup', 'pointercancel', 'keydown']) assert.equal(doc.listenerCount(type), 0);
  assert.equal(root.listenerCount('pointerdown'), 0);
  assert.equal(container.children[0].children.length, 0);
});

test('live clock advances the preset edge, preserves historical zoom and stops on static update or destroy', t => {
  let clock = Date.parse('2026-12-15T10:30:00Z');
  t.mock.method(Date, 'now', () => clock);
  const timers = new Set();
  t.mock.method(globalThis, 'setInterval', fn => { timers.add(fn); return fn; });
  t.mock.method(globalThis, 'clearInterval', fn => timers.delete(fn));
  const { panel, state, byClass, ticks, button } = zoomPanel(true);
  assert.equal(timers.size, 1);
  const before = ticks();
  clock += 60000;
  [...timers][0]();
  assert.notDeepEqual(ticks(), before);
  assert.equal(ticks().at(-1), 'Now');
  assert.equal(byClass('tl-now-line').style.getPropertyValue('--now'), '100%');
  assert.ok(!button('jump-now'));
  button('zoom-in').click();
  const frozen = ticks();
  clock += 60000;
  panel.update(state);
  assert.deepEqual(ticks(), frozen);
  assert.ok(button('jump-now'));
  panel.update({ ...state, apiAvailable: false });
  assert.equal(timers.size, 0);
  button('reset-zoom').click();
  assert.deepEqual(ticks(), before);
  panel.update(state);
  panel.destroy();
  assert.equal(timers.size, 0);
});
