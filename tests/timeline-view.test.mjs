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

test('CSS clamps right-edge 4px minimum bars inside .gantt and aligns widened status column across axis, milestones, and rows', () => {
  const css = readFileSync(new URL('../assets/work-dashboard/timeline-view.css', import.meta.url), 'utf8');
  assert.match(css, /\.upshot-work \.gbar\s*\{[^}]*margin-left:\s*min\(var\(--x,\s*0%\),\s*calc\(100% - 4px\)\)/);
  assert.match(css, /\.upshot-work \.gbar\s*\{[^}]*min-width:\s*4px/);
  assert.match(css, /\.upshot-work \.gbar\s*\{[^}]*max-width:\s*100%/);
  assert.match(css, /\.upshot-work \.axis\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*39%\) 1fr 122px/);
  assert.match(css, /\.upshot-work \.t-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*39%\) 1fr 122px/);
  assert.match(css, /\.upshot-work \.tl-milestone-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*39%\) 1fr 122px/);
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

  // Plans ordered active-first (release-24 before shipped), with collapsible Ad-Hoc group pinned above plans.
  const planGroups = findAll(root, n => n.getAttribute('data-plan-group') !== null);
  assert.deepEqual(planGroups.map(g => g.getAttribute('data-plan-group')), ['__adhoc__', 'release-24', 'shipped']);

  // Complete plan renders with var(--merged), geometric completion cap (SVG), Complete · 1/1 merged pill, and NO plan-level PR #N.
  const shippedPlanRow = findAll(planGroups[2], n => n.getAttribute('data-plan-id') === 'shipped')[0];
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
  const shippedSliceRow = findAll(planGroups[2], n => n.getAttribute('data-slice-id') === 'shipped/1')[0];
  assert.equal(shippedSliceRow.getAttribute('data-merged'), 'true');
  assert.equal(findAll(shippedSliceRow, n => n.getAttribute('data-phase') === 'merged')[0].style.getPropertyValue('--c'), 'var(--merged)');
  const sliceMergeCap = findAll(shippedSliceRow, n => n.getAttribute('data-merge-cap') === 'true')[0];
  assert.ok(sliceMergeCap);
  assert.equal(sliceMergeCap.children[0].namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(findAll(shippedSliceRow, n => n.getAttribute('data-pr') === '77')[0].textContent, 'PR #77');

  // Waiting slice renders waiting segment in --amber and bottleneck readout.
  const waitingSliceRow = findAll(planGroups[1], n => n.getAttribute('data-slice-id') === 'release-24/2')[0];
  assert.equal(findAll(waitingSliceRow, n => n.getAttribute('data-phase') === 'waiting')[0].style.getPropertyValue('--c'), 'var(--amber)');
  assert.match(collectText(waitingSliceRow), /Wait 40m/);

  // Ad-hoc session and foreign unlinked task live in the collapsible Ad-Hoc group under All plans, NEVER nested under release-24/1, with ZERO slice jump buttons.
  const adHocGroup = findAll(root, n => n.getAttribute('data-group') === 'adhoc')[0];
  assert.ok(adHocGroup);
  assert.equal(findAll(adHocGroup, n => n.getAttribute('data-task-id') === 't-sess').length, 1);
  assert.equal(findAll(adHocGroup, n => n.getAttribute('data-task-id') === 't-foreign').length, 1);
  assert.equal(findAll(adHocGroup, n => n.className === 'tl-slice-jump').length, 0);
  assert.equal(findAll(planGroups[1], n => n.getAttribute('data-task-id') === 't-sess').length, 0);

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

  // Filtering by release-24.md in By Plan hides Ad-Hoc group and shows hidden-session banner.
  handle.update({ ...baseState, planFilter: 'release-24.md' });
  assert.equal(findAll(root, n => n.getAttribute('data-group') === 'adhoc').length, 0);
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

  // Finding 8 in DOM: with Show merged off and planFilter='a.md', no Ad-Hoc group renders for a/99.
  handle.update(makeState({ planFilter: 'a.md' }));
  assert.equal(findAll(root, n => n.getAttribute('data-group') === 'adhoc').length, 0);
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

test('timeline-overlays.js pure helpers: Color by Status/Model/Plan resolvers, legend descriptors, milestone projection, clustering, and SVG glyphs', () => {
  assert.deepEqual(timelinePanel.COLOR_MODES, ['status', 'model', 'plan']);
  assert.equal(timelinePanel.resolveColorMode('MODEL'), 'model');
  assert.equal(timelinePanel.resolveColorMode(' plan '), 'plan');
  assert.equal(timelinePanel.resolveColorMode('bogus'), 'status');
  assert.equal(timelinePanel.resolveColorMode(null), 'status');

  // Model normalization reconciles provider prefixes and date stamps deterministically.
  const gptA = timelinePanel.normalizeModelDescriptor({ model: 'openai:gpt-5.4' });
  const gptB = timelinePanel.normalizeModelDescriptor('gpt-5.4');
  assert.equal(gptA.key, gptB.key);
  assert.equal(gptA.label, 'GPT-5.4');
  assert.equal(gptA.provider, 'codex');

  const claudeA = timelinePanel.normalizeModelDescriptor({ model: 'anthropic:claude-opus-5-5-20260501' });
  const claudeB = timelinePanel.normalizeModelDescriptor({ model: 'claude-opus-5-5' });
  assert.equal(claudeA.key, claudeB.key);
  assert.equal(claudeA.provider, 'claude');

  const gemini = timelinePanel.normalizeModelDescriptor({ model: 'gemini-4-neon' });
  assert.equal(gemini.provider, 'antigravity');

  const modelMap = timelinePanel.createModelColorMap([
    { model: 'openai:gpt-5.4' },
    { model: 'anthropic:claude-opus-5-5-20260501' },
    { model: 'claude-sonnet-4-6' },
    { model: 'gemini-4-neon' },
  ]);
  const cGpt = timelinePanel.resolveModelColor({ model: 'gpt-5.4' }, modelMap);
  const cOpus = timelinePanel.resolveModelColor({ model: 'claude-opus-5-5' }, modelMap);
  const cSonnet = timelinePanel.resolveModelColor({ model: 'claude-sonnet-4-6' }, modelMap);
  const cGemini = timelinePanel.resolveModelColor({ model: 'gemini-4-neon' }, modelMap);
  assert.equal(new Set([cGpt, cOpus, cSonnet, cGemini]).size, 4, 'distinct models receive distinct high-contrast colors');
  assert.notEqual(cGpt, 'var(--amber)');
  assert.notEqual(cOpus, 'var(--merged)');
  assert.equal(timelinePanel.resolveModelColor({ title: 'No model or provider' }, modelMap), 'var(--dim)');

  // Plan color map canonicalizes .md, slug, and sliceRef identically via normalizePlanKey().
  const planMap = timelinePanel.createPlanColorMap([
    { name: 'alpha.md', title: 'Alpha Plan' },
    { name: 'beta.md', title: 'Beta Plan' },
  ]);
  const cAlphaMd = timelinePanel.resolvePlanColor('alpha.md', planMap);
  const cAlphaSlug = timelinePanel.resolvePlanColor('alpha', planMap);
  const cAlphaRef = timelinePanel.resolvePlanColor('alpha/2', planMap);
  const cBeta = timelinePanel.resolvePlanColor('beta.md', planMap);
  assert.equal(cAlphaMd, cAlphaSlug);
  assert.equal(cAlphaMd, cAlphaRef);
  assert.notEqual(cAlphaMd, cBeta);

  // resolveTaskColor and resolveSegmentColor preserve waiting tails (--amber), sessions (--violet in Plan mode), and merged cues.
  const ctx = { modelColorMap: modelMap, planColorMap: planMap };
  const sessionTask = { kind: 'session', source: 't3', sliceRef: 'alpha/1', model: 'claude-sonnet-4-6', status: 'started', active: true };
  assert.equal(timelinePanel.resolveTaskColor(sessionTask, 'current', 'status', ctx), 'var(--violet)');
  assert.equal(timelinePanel.resolveTaskColor(sessionTask, 'current', 'model', ctx), cSonnet);
  assert.equal(timelinePanel.resolveTaskColor(sessionTask, 'current', 'plan', ctx), 'var(--violet)');

  const linkedTask = { sliceRef: 'alpha/1', model: 'gemini-4-neon', role: 'Implementation', status: 'started', active: true };
  assert.equal(timelinePanel.resolveTaskColor(linkedTask, 'current', 'status', ctx), 'var(--mint)');
  assert.equal(timelinePanel.resolveTaskColor(linkedTask, 'current', 'model', ctx), cGemini);
  assert.equal(timelinePanel.resolveTaskColor(linkedTask, 'current', 'plan', ctx), cAlphaMd);

  const waitSeg = { phase: 'waiting', color: 'var(--amber)' };
  const implSeg = { phase: 'implementation', color: 'var(--mint)', model: 'gemini-4-neon', provider: 'antigravity' };
  const revSeg = { phase: 'review', color: 'var(--sky)', model: 'openai:gpt-5.4', provider: 'codex' };
  const mergedSeg = { phase: 'merged', color: 'var(--merged)' };
  const sliceAlpha = { ref: 'alpha/1', plan: 'alpha.md', state: 'merged' };

  for (const mode of timelinePanel.COLOR_MODES) {
    assert.equal(timelinePanel.resolveSegmentColor(waitSeg, sliceAlpha, mode, ctx), 'var(--amber)');
  }
  assert.equal(timelinePanel.resolveSegmentColor(implSeg, sliceAlpha, 'model', ctx), cGemini);
  assert.equal(timelinePanel.resolveSegmentColor(revSeg, sliceAlpha, 'model', ctx), cGpt);
  assert.equal(timelinePanel.resolveSegmentColor(mergedSeg, sliceAlpha, 'model', ctx), 'var(--merged)');
  assert.equal(timelinePanel.resolveSegmentColor(implSeg, sliceAlpha, 'plan', ctx), cAlphaMd);
  assert.equal(timelinePanel.resolveSegmentColor(revSeg, sliceAlpha, 'plan', ctx), cAlphaMd);
  assert.equal(timelinePanel.resolveSegmentColor(mergedSeg, sliceAlpha, 'plan', ctx), cAlphaMd);

  // projectMilestonesForRange filters by .md / extensionless planFilter, showMerged, and [startMs, endMs] (including zoomed ranges).
  const observedAt = '2026-12-18T12:00:00Z';
  const range4h = {
    validAxis: true,
    startMs: Date.parse('2026-12-18T08:00:00Z'),
    endMs: Date.parse('2026-12-18T12:00:00Z'),
    durationMs: 4 * 60 * 60_000,
    isZoomed: true,
  };
  const milestones = [
    { kind: 'pr-opened', at: '2026-12-18T09:00:00Z', plan: 'alpha.md', sliceRef: 'alpha/1', prNumber: 12, label: 'PR #12 opened' },
    { kind: 'ci-green', at: '2026-12-18T10:00:00Z', plan: 'alpha.md', sliceRef: 'alpha/1', prNumber: 12, label: 'CI green · PR #12' },
    { kind: 'pr-merged', at: '2026-12-18T11:00:00Z', plan: 'alpha.md', sliceRef: 'alpha/1', prNumber: 12, label: 'PR #12 merged' },
    { kind: 'plan-finished', at: '2026-12-18T11:03:00Z', plan: 'alpha.md', sliceRef: null, prNumber: null, label: 'Alpha Plan finished' },
    { kind: 'pr-opened', at: '2026-12-18T10:30:00Z', plan: 'beta.md', sliceRef: 'beta/1', prNumber: 15, label: 'PR #15 opened' },
    { kind: 'pr-merged', at: '2026-12-18T07:00:00Z', plan: 'alpha.md', sliceRef: 'alpha/0', prNumber: 9, label: 'Outside range' },
  ];

  const allPins = timelinePanel.projectMilestonesForRange(milestones, range4h, { planFilter: 'all', showMerged: true });
  assert.equal(allPins.length, 5, 'out-of-range milestone excluded');
  assert.equal(allPins[0].pct, 25); // 09:00 in 08:00..12:00
  assert.equal(allPins[1].pct, 50); // 10:00 in 08:00..12:00
  assert.equal(allPins[2].pct, 62.5); // 10:30
  assert.equal(allPins[3].pct, 75); // 11:00
  assert.equal(allPins[4].pct, 76.25); // 11:03 (1.25% from 11:00)

  // .md and extensionless planFilter match identically.
  const alphaMdPins = timelinePanel.projectMilestonesForRange(milestones, range4h, { planFilter: 'alpha.md', showMerged: true });
  const alphaSlugPins = timelinePanel.projectMilestonesForRange(milestones, range4h, { planFilter: 'alpha', showMerged: true });
  assert.deepEqual(alphaMdPins.map(p => p.kind), ['pr-opened', 'ci-green', 'pr-merged', 'plan-finished']);
  assert.deepEqual(alphaSlugPins.map(p => p.id), alphaMdPins.map(p => p.id));

  // showMerged: false hides pr-merged and plan-finished while keeping pr-opened and ci-green.
  const unmergedPins = timelinePanel.projectMilestonesForRange(milestones, range4h, { planFilter: 'alpha.md', showMerged: false });
  assert.deepEqual(unmergedPins.map(p => p.kind), ['pr-opened', 'ci-green']);

  // clusterMilestones collapses pins within 2.5% proximity (75% and 76.25%) into a single +2 badge.
  const clusters = timelinePanel.clusterMilestones(alphaMdPins, { thresholdPct: 2.5 });
  assert.equal(clusters.length, 3);
  assert.equal(clusters[0].isCluster, false);
  assert.equal(clusters[1].isCluster, false);
  assert.equal(clusters[2].isCluster, true);
  assert.equal(clusters[2].count, 2);
  assert.equal(clusters[2].badgeText, '+2');
  assert.equal(clusters[2].primary.kind, 'plan-finished');
  assert.deepEqual(clusters[2].items.map(i => i.kind), ['pr-merged', 'plan-finished']);

  // Distinct accessible createElementNS SVG marker glyphs for all 4 milestone kinds.
  const doc = createMockDoc();
  const signatures = new Set();
  for (const kind of ['pr-opened', 'ci-green', 'pr-merged', 'plan-finished']) {
    const svg = timelinePanel.createMilestoneGlyph(doc, kind);
    assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
    assert.equal(svg.getAttribute('aria-hidden'), 'true');
    assert.ok(svg.children.length >= 1);
    signatures.add(svg.children.map(c => `${c.tagName}:${c.getAttribute('points') || c.getAttribute('d') || c.getAttribute('r')}`).join('|'));
  }
  assert.equal(signatures.size, 4, 'every milestone kind must have a distinct geometric SVG glyph');
  assert.ok(observedAt);
});

test('Color by: Status | Model | Plan switcher, legend, focus/state persistence, milestone pins/clusters, and bottleneck badges in mounted panel', () => {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const inspectorCalls = [];
  const host = makeHost();
  host.shell.setInspector = (node, opts) => inspectorCalls.push({ node, opts });
  const collectText = node => [node.textContent, ...(node.children ?? []).map(collectText)].join(' ');

  const observedAt = '2026-12-18T12:00:00Z';
  const project = {
    id: 'atlas',
    name: 'Atlas',
    slices: {
      plans: [
        { name: 'alpha.md', title: 'Alpha Plan', state: 'active', startedAt: '2026-12-18T08:00:00Z', completedAt: null },
        { name: 'beta.md', title: 'Beta Plan', state: 'complete', startedAt: '2026-12-18T08:00:00Z', completedAt: '2026-12-18T10:00:00Z' },
      ],
      slices: [
        {
          ref: 'alpha/1', plan: 'alpha.md', title: 'Active multi-model slice', state: 'in progress',
          authorizedAt: '2026-12-18T08:00:00Z', startedAt: '2026-12-18T08:30:00Z', mergedAt: null,
          mergePr: null, prs: [],
        },
        {
          ref: 'beta/1', plan: 'beta.md', title: 'Merged slice', state: 'merged',
          authorizedAt: '2026-12-18T08:00:00Z', startedAt: '2026-12-18T08:30:00Z', mergedAt: '2026-12-18T10:00:00Z',
          mergePr: 55, prs: [{ number: 55, url: 'https://github.com/octadecimal/upshot/pull/55' }],
        },
      ],
    },
    tasks: [
      {
        id: 't-impl', title: 'Build API', sliceRef: 'alpha/1', role: 'Implementation',
        model: 'gemini-4-neon', status: 'completed', active: false, activityEvidence: 'current',
        startedAt: '2026-12-18T08:30:00Z', endedAt: '2026-12-18T09:15:00Z',
      },
      {
        id: 't-rev', title: 'Review API', sliceRef: 'alpha/1', role: 'Review',
        model: 'openai:gpt-5.4', status: 'completed', active: false, activityEvidence: 'current',
        startedAt: '2026-12-18T09:15:00Z', endedAt: '2026-12-18T09:45:00Z',
      },
      {
        id: 't-sess', kind: 'session', source: 't3', role: 'Session', harness: 'T3',
        model: 'claude-sonnet-4-6', title: 'T3 · hotfix', status: 'started', active: true, activityEvidence: 'current',
        startedAt: '2026-12-18T11:30:00Z',
      },
    ],
    milestones: [
      { kind: 'pr-opened', at: '2026-12-18T09:00:00Z', plan: 'alpha.md', sliceRef: 'alpha/1', prNumber: 61, label: 'PR #61 opened' },
      { kind: 'ci-green', at: '2026-12-18T09:30:00Z', plan: 'alpha.md', sliceRef: 'alpha/1', prNumber: 61, label: 'CI green · PR #61' },
      { kind: 'pr-merged', at: '2026-12-18T10:00:00Z', plan: 'beta.md', sliceRef: 'beta/1', prNumber: 55, label: 'PR #55 merged' },
      { kind: 'plan-finished', at: '2026-12-18T10:02:00Z', plan: 'beta.md', sliceRef: null, prNumber: null, label: 'Beta Plan finished' },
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

  // Switch to All range (08:00..12:00 -> 4h window) so all bars and milestones render on the axis.
  findAll(root, n => n.getAttribute('data-range') === 'all')[0].click();

  // Default Color by is Status; legend renders semantic swatches.
  assert.equal(findAll(root, n => n.getAttribute('data-color-mode') === 'status')[0].getAttribute('aria-pressed'), 'true');
  const statusLegend = findAll(root, n => n.getAttribute('data-color-legend') === 'status')[0];
  assert.ok(statusLegend);
  assert.match(collectText(statusLegend), /Implementation.*Review.*Waiting.*Merged.*Ad-hoc session/);

  // Bottleneck slice alpha/1 displays waiting badge, data-bottleneck, and waiting duration on row and Inspector card.
  const alphaSliceRow = findAll(root, n => n.getAttribute('data-slice-id') === 'alpha/1')[0];
  assert.equal(alphaSliceRow.getAttribute('data-bottleneck'), 'true');
  const rowBadge = findAll(alphaSliceRow, n => n.getAttribute('data-bottleneck-badge') === 'true')[0];
  assert.ok(rowBadge);
  assert.match(rowBadge.textContent, /Bottleneck · Wait 2h 15m/);
  alphaSliceRow.click();
  const bottleneckInspector = inspectorCalls[inspectorCalls.length - 1].node;
  const inspBadge = findAll(bottleneckInspector, n => n.getAttribute('data-bottleneck-badge') === 'true')[0];
  assert.ok(inspBadge);
  assert.match(inspBadge.textContent, /Bottleneck · Waiting 2h 15m/);
  assert.match(collectText(bottleneckInspector), /Milestones.*PR #61 opened.*CI green/);

  // Switch Color by -> Model (verifying focus preservation, recolored implementation/review segments, preserved waiting tail & merge cap).
  const modelBtn = findAll(root, n => n.getAttribute('data-color-mode') === 'model')[0];
  modelBtn.focus();
  modelBtn.click();
  const restoredModelBtn = findAll(root, n => n.getAttribute('data-color-mode') === 'model')[0];
  assert.equal(restoredModelBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(doc.activeElement, restoredModelBtn, 'focus stays on Model button after click');

  const modelLegend = findAll(root, n => n.getAttribute('data-color-legend') === 'model')[0];
  assert.ok(modelLegend);
  assert.match(collectText(modelLegend), /Claude Sonnet 4\.6/);
  assert.match(collectText(modelLegend), /GPT-5\.4/);
  assert.match(collectText(modelLegend), /Gemini 4 Neon/);
  assert.match(collectText(modelLegend), /Waiting/);
  assert.match(collectText(modelLegend), /Merged cap/);

  const alphaRowInModel = findAll(root, n => n.getAttribute('data-slice-id') === 'alpha/1')[0];
  const implSegEl = findAll(alphaRowInModel, n => n.getAttribute('data-phase') === 'implementation')[0];
  const revSegEl = findAll(alphaRowInModel, n => n.getAttribute('data-phase') === 'review')[0];
  const waitSegEl = findAll(alphaRowInModel, n => n.getAttribute('data-phase') === 'waiting')[0];
  assert.notEqual(implSegEl.style.getPropertyValue('--c'), revSegEl.style.getPropertyValue('--c'));
  assert.equal(waitSegEl.style.getPropertyValue('--c'), 'var(--amber)', 'waiting tail must stay --amber in Model mode');

  const betaRowInModel = findAll(root, n => n.getAttribute('data-slice-id') === 'beta/1')[0];
  assert.equal(findAll(betaRowInModel, n => n.getAttribute('data-merge-cap') === 'true')[0].style.getPropertyValue('--c'), 'var(--merged)');
  assert.equal(findAll(betaRowInModel, n => n.getAttribute('data-pr') === '55')[0].textContent, 'PR #55');

  // Switch Color by -> Plan: omits the cluttered plan-names legend row while coloring plans/slices/tasks by plan.
  findAll(root, n => n.getAttribute('data-color-mode') === 'plan')[0].click();
  assert.equal(findAll(root, n => n.className === 'tl-legend').length, 0);

  const alphaPlanBar = findAll(
    findAll(root, n => n.getAttribute('data-plan-id') === 'alpha')[0],
    n => n.className.includes('tl-seg-plan'),
  )[0];
  const betaPlanBar = findAll(
    findAll(root, n => n.getAttribute('data-plan-id') === 'beta')[0],
    n => n.className.includes('tl-seg-plan'),
  )[0];
  const alphaSliceImplInPlan = findAll(
    findAll(root, n => n.getAttribute('data-slice-id') === 'alpha/1')[0],
    n => n.getAttribute('data-phase') === 'implementation',
  )[0];
  const alphaSliceWaitInPlan = findAll(
    findAll(root, n => n.getAttribute('data-slice-id') === 'alpha/1')[0],
    n => n.getAttribute('data-phase') === 'waiting',
  )[0];
  const sessBarInPlan = findAll(
    findAll(root, n => n.getAttribute('data-task-id') === 't-sess')[0],
    n => n.className === 'gbar',
  )[0];
  assert.notEqual(alphaPlanBar.style.getPropertyValue('--c'), betaPlanBar.style.getPropertyValue('--c'));
  assert.equal(alphaSliceImplInPlan.style.getPropertyValue('--c'), alphaPlanBar.style.getPropertyValue('--c'));
  assert.equal(alphaSliceWaitInPlan.style.getPropertyValue('--c'), 'var(--amber)');
  assert.equal(sessBarInPlan.style.getPropertyValue('--c'), 'var(--violet)', 'ad-hoc session must stay --violet in Plan mode');

  // Live update() preserves Color by: Plan.
  handle.update({
    ...baseState,
    snapshot: { ...baseState.snapshot, observedAt: '2026-12-18T12:01:00Z' },
  });
  assert.equal(findAll(root, n => n.getAttribute('data-color-mode') === 'plan')[0].getAttribute('aria-pressed'), 'true');

  // Flat mode recolors linked tasks identically to their plan color while keeping ad-hoc session in --violet.
  findAll(root, n => n.getAttribute('data-view-mode') === 'flat')[0].click();
  const flatDetails = findAll(root, n => n.tagName === 'DETAILS')[0];
  assert.ok(flatDetails);
  const flatImplBar = findAll(
    findAll(root, n => n.getAttribute('data-task-id') === 't-impl')[0],
    n => n.className === 'gbar',
  )[0];
  assert.equal(flatImplBar.style.getPropertyValue('--c'), alphaPlanBar.style.getPropertyValue('--c'));
  const flatSessBar = findAll(
    findAll(root, n => n.getAttribute('data-task-id') === 't-sess')[0],
    n => n.className === 'gbar',
  )[0];
  assert.equal(flatSessBar.style.getPropertyValue('--c'), 'var(--violet)');

  // Switch back to By Plan and inspect Milestone pin strip: 2 single pins (pr-opened, ci-green) + 1 clustered +2 badge (pr-merged + plan-finished).
  findAll(root, n => n.getAttribute('data-view-mode') === 'plan')[0].click();
  const milestoneStrip = findAll(root, n => n.getAttribute('data-milestone-strip') === 'true')[0];
  assert.ok(milestoneStrip);
  const pins = findAll(milestoneStrip, n => n.className.includes('tl-pin ') || n.className === 'tl-pin');
  assert.equal(pins.length, 3);
  assert.deepEqual(pins.map(p => p.getAttribute('data-pin-kind')), ['pr-opened', 'ci-green', 'cluster']);
  assert.equal(pins[2].getAttribute('data-cluster-count'), '2');
  assert.match(collectText(pins[2]), /\+2/);

  // Clicking single pr-opened pin inspects linked slice alpha/1.
  pins[0].click();
  assert.match(collectText(inspectorCalls[inspectorCalls.length - 1].node), /alpha\/1.*Active multi-model slice/);

  // Clicking a standalone plan-finished pin inspects the linked plan, and an unlinked milestone opens Milestone details.
  const standaloneProject = {
    ...project,
    milestones: [
      { kind: 'plan-finished', at: '2026-12-18T10:00:00Z', plan: 'beta.md', sliceRef: null, prNumber: null, label: 'Beta Plan finished' },
      { kind: 'ci-green', at: '2026-12-18T11:00:00Z', plan: null, sliceRef: null, prNumber: 99, label: 'CI green · PR #99' },
    ],
  };
  handle.update({ ...baseState, project: standaloneProject });
  const standalonePins = findAll(root, n => n.getAttribute('data-pin-kind') !== null);
  assert.deepEqual(standalonePins.map(p => p.getAttribute('data-pin-kind')), ['plan-finished', 'ci-green']);
  standalonePins[0].click();
  assert.match(collectText(inspectorCalls[inspectorCalls.length - 1].node), /Beta Plan.*Complete/);
  findAll(root, n => n.getAttribute('data-pin-kind') === 'ci-green')[0].click();
  assert.equal(inspectorCalls[inspectorCalls.length - 1].node.getAttribute('data-milestone-inspector'), 'ci-green');
  assert.match(collectText(inspectorCalls[inspectorCalls.length - 1].node), /CI green · PR #99/);

  // Restore full project milestones and verify clustered +2 pin opens Milestone cluster inspector with drill-down links.
  handle.update(baseState);
  const clusterPinAfterRender = findAll(root, n => n.getAttribute('data-pin-kind') === 'cluster')[0];
  clusterPinAfterRender.click();
  const clusterCard = inspectorCalls[inspectorCalls.length - 1].node;
  assert.equal(clusterCard.getAttribute('data-milestone-inspector'), 'cluster');
  assert.match(collectText(clusterCard), /2 milestones.*PR #55 merged.*Beta Plan finished/);
  const drillSliceBtn = findAll(clusterCard, n => n.getAttribute('data-ms-inspect-slice') === 'beta/1')[0];
  assert.ok(drillSliceBtn);
  drillSliceBtn.click();
  assert.match(collectText(inspectorCalls[inspectorCalls.length - 1].node), /beta\/1.*Merged slice.*PR #55/);

  // Filtering by alpha.md and alpha matches identically on milestone pins; Show merged off hides merged milestones.
  handle.update({ ...baseState, planFilter: 'alpha.md' });
  const alphaMdPinKinds = findAll(root, n => n.getAttribute('data-pin-kind') !== null).map(p => p.getAttribute('data-pin-kind'));
  assert.deepEqual(alphaMdPinKinds, ['pr-opened', 'ci-green']);
  handle.update({ ...baseState, planFilter: 'alpha' });
  assert.deepEqual(
    findAll(root, n => n.getAttribute('data-pin-kind') !== null).map(p => p.getAttribute('data-pin-kind')),
    alphaMdPinKinds,
  );

  handle.update({ ...baseState, planFilter: 'all' });
  findAll(root, n => n.getAttribute('data-show-merged') !== null)[0].click();
  assert.deepEqual(
    findAll(root, n => n.getAttribute('data-pin-kind') !== null).map(p => p.getAttribute('data-pin-kind')),
    ['pr-opened', 'ci-green'],
    'Show merged off must hide pr-merged and plan-finished pins',
  );

  // Remount for same project restores Color by: Plan; different project starts with Status.
  handle.destroy();
  const handle2 = timelinePanel.mountPanel(container, baseState, host);
  assert.equal(findAll(container, n => n.getAttribute('data-color-mode') === 'plan')[0].getAttribute('aria-pressed'), 'true');
  handle2.destroy();

  const handleOther = timelinePanel.mountPanel(container, {
    ...baseState,
    projectId: 'grove',
    project: { ...project, id: 'grove', name: 'Grove' },
  }, host);
  assert.equal(findAll(container, n => n.getAttribute('data-color-mode') === 'status')[0].getAttribute('aria-pressed'), 'true');
  handleOther.destroy();
});

test('Slice 3 review fixes: per-model sub-segments, high-contrast stable model palette, chained clustering, cluster live-poll focus, plan rollup dim, legend accuracy, and Flat empty-task milestones', () => {
  timelinePanel.resetTimelineStateCache();
  const collectText = node => [node.textContent, ...(node.children ?? []).map(collectText)].join(' ');
  const hexToRgb = hex => {
    const n = Number.parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgbDist = (a, b) => {
    const [r1, g1, b1] = hexToRgb(a);
    const [r2, g2, b2] = hexToRgb(b);
    return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  };

  // Finding 2 & 9: High-contrast distinct colors across same-provider models, avoiding semantic collisions, and stable when new models appear.
  const reservedHex = ['#f57e8a', '#f7b96b', '#e078f4', '#b99cff', '#6f7f91'];
  for (const hex of timelinePanel.MODEL_PALETTE) {
    for (const res of reservedHex) {
      assert.ok(rgbDist(hex, res) >= 60, `MODEL_PALETTE color ${hex} must stay visually distinct from reserved token ${res}`);
    }
  }
  const sameProviderGroups = [
    ['openai:gpt-5.4', 'openai:gpt-5.3-codex', 'openai:gpt-5.2'],
    ['claude-opus-5-5', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
    ['gemini-4-neon', 'gemini-2.5-pro', 'gemini-2.5-flash'],
  ];
  for (const group of sameProviderGroups) {
    const colors = group.map(m => timelinePanel.resolveModelColor({ model: m }));
    assert.equal(new Set(colors).size, group.length, `same-provider models ${group.join(', ')} must receive distinct colors`);
    for (let i = 0; i < colors.length; i += 1) {
      for (let j = i + 1; j < colors.length; j += 1) {
        assert.ok(rgbDist(colors[i], colors[j]) >= 50, `same-provider colors ${colors[i]} and ${colors[j]} must have strong contrast`);
      }
    }
  }
  const baseModels = [
    { model: 'openai:gpt-5.4' },
    { model: 'gemini-4-neon' },
    { model: 'claude-sonnet-4-6' },
  ];
  const mapBefore = timelinePanel.createModelColorMap(baseModels);
  const mapAfter = timelinePanel.createModelColorMap([
    { model: 'aaa-earliest-model' },
    { model: 'anthropic:claude-haiku-4-5' },
    { model: 'openai:gpt-5.3-codex' },
    ...baseModels,
  ]);
  for (const item of baseModels) {
    assert.equal(
      timelinePanel.resolveModelColor(item, mapAfter),
      timelinePanel.resolveModelColor(item, mapBefore),
      `adding new models must never shift ${item.model}'s assigned color`,
    );
  }

  // Finding 4: Nearest-neighbor chaining clusters pins at 0%, 2.4%, and 2.6% into one +3 badge instead of leaving 2.6% overlapping.
  const chained = timelinePanel.clusterMilestones(
    [
      { id: 'p0', pct: 0, atMs: 1000, kind: 'pr-opened', color: 'var(--sky)', label: 'P0' },
      { id: 'p1', pct: 2.4, atMs: 2000, kind: 'ci-green', color: 'var(--mint)', label: 'P1' },
      { id: 'p2', pct: 2.6, atMs: 3000, kind: 'pr-merged', color: 'var(--merged)', label: 'P2' },
      { id: 'p3', pct: 20, atMs: 4000, kind: 'plan-finished', color: 'var(--merged)', label: 'P3' },
    ],
    { thresholdPct: 2.5 },
  );
  assert.equal(chained.length, 2);
  assert.equal(chained[0].isCluster, true);
  assert.equal(chained[0].count, 3);
  assert.equal(chained[0].badgeText, '+3');
  assert.deepEqual(chained[0].items.map(i => i.id), ['p0', 'p1', 'p2']);
  assert.equal(chained[1].isCluster, false);
  assert.equal(chained[1].id, 'p3');

  // Finding 1, 3, 5, 6, 7, 8 in a mounted panel.
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const inspectorCalls = [];
  const host = makeHost();
  host.shell.setInspector = (node, opts) => inspectorCalls.push({ node, opts });

  const observedAt = '2026-12-18T12:00:00Z';
  const project = {
    id: 'atlas',
    name: 'Atlas',
    slices: {
      plans: [
        { name: 'alpha.md', title: 'Alpha Plan', state: 'active', startedAt: '2026-12-18T08:00:00Z', completedAt: null },
        { name: 'beta.md', title: 'Beta Plan', state: 'complete', startedAt: '2026-12-18T08:00:00Z', completedAt: '2026-12-18T10:00:00Z' },
      ],
      slices: [
        {
          ref: 'alpha/1', plan: 'alpha.md', title: 'Contiguous multi-model slice', state: 'in progress',
          authorizedAt: '2026-12-18T08:00:00Z', startedAt: '2026-12-18T08:00:00Z', mergedAt: null,
          mergePr: null, prs: [],
        },
        {
          ref: 'beta/1', plan: 'beta.md', title: 'Merged slice', state: 'merged',
          authorizedAt: '2026-12-18T08:00:00Z', startedAt: '2026-12-18T08:30:00Z', mergedAt: '2026-12-18T10:00:00Z',
          mergePr: 77, prs: [{ number: 77, url: 'https://github.com/octadecimal/upshot/pull/77' }],
        },
      ],
    },
    tasks: [
      // Two contiguous same-phase Implementation tasks by DIFFERENT models (08:00-09:00 Gemini, 09:00-11:00 GPT).
      {
        id: 't-gem', title: 'Scaffold', sliceRef: 'alpha/1', role: 'Implementation',
        model: 'gemini-4-neon', status: 'completed', active: false, activityEvidence: 'current',
        startedAt: '2026-12-18T08:00:00Z', endedAt: '2026-12-18T09:00:00Z',
      },
      {
        id: 't-gpt', title: 'Finish impl', sliceRef: 'alpha/1', role: 'Implementation',
        model: 'openai:gpt-5.4', status: 'completed', active: false, activityEvidence: 'current',
        startedAt: '2026-12-18T09:00:00Z', endedAt: '2026-12-18T11:00:00Z',
      },
      // Active session inside the 30m window (11:30..12:00).
      {
        id: 't-sess', kind: 'session', source: 't3', role: 'Session', harness: 'T3',
        model: 'claude-sonnet-4-6', title: 'T3 · verify', status: 'started', active: true, activityEvidence: 'current',
        startedAt: '2026-12-18T11:35:00Z',
      },
      // Completed non-merged task inside the 30m window (for Flat collapsed history + Status Completed legend test).
      {
        id: 't-recent-done', title: 'Recent cleanup', sliceRef: 'alpha/1', role: 'Implementation',
        model: 'claude-haiku-4-5', status: 'completed', active: false, activityEvidence: 'current',
        startedAt: '2026-12-18T11:35:00Z', endedAt: '2026-12-18T11:45:00Z',
      },
    ],
    milestones: [
      { kind: 'pr-merged', at: '2026-12-18T10:00:00Z', plan: 'beta.md', sliceRef: 'beta/1', prNumber: 77, label: 'PR #77 merged' },
      { kind: 'plan-finished', at: '2026-12-18T10:02:00Z', plan: 'beta.md', sliceRef: null, prNumber: null, label: 'Beta Plan finished' },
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

  // Finding 7 (rangeInfo filtering): on default 30m window (11:30..12:00), out-of-range beta plan & historical models are excluded from legend.
  findAll(root, n => n.getAttribute('data-color-mode') === 'model')[0].click();
  const modelLegend30m = collectText(findAll(root, n => n.getAttribute('data-color-legend') === 'model')[0]);
  assert.match(modelLegend30m, /Claude Sonnet 4\.6/);
  assert.match(modelLegend30m, /Claude Haiku 4\.5/);
  assert.doesNotMatch(modelLegend30m, /Gemini 4 Neon/, '08:00-09:00 Gemini bar is outside 30m window and must not appear in legend');
  assert.doesNotMatch(modelLegend30m, /GPT-5\.4/, '09:00-11:00 GPT bar is outside 30m window and must not appear in legend');
  assert.doesNotMatch(modelLegend30m, /Merged cap/, '10:00 merged slice is outside 30m window and must not appear in legend');

  // Switch to All range (08:00..12:00 -> 4h window).
  findAll(root, n => n.getAttribute('data-range') === 'all')[0].click();

  // Finding 1: In Model mode, alpha/1 splits its contiguous Implementation span into proportional Gemini (08:00-09:00 = 25%) and GPT (09:00-11:00 = 50%) bars, and both appear in legend.
  const alphaRowModel = findAll(root, n => n.getAttribute('data-slice-id') === 'alpha/1')[0];
  const implSegsModel = findAll(alphaRowModel, n => n.getAttribute('data-phase') === 'implementation');
  assert.equal(implSegsModel.length, 3, '08:00-09:00 Gemini, 09:00-11:00 GPT, and 11:35-11:45 Haiku render as separate model bars');
  assert.equal(implSegsModel[0].style.getPropertyValue('--x'), '0%');
  assert.equal(implSegsModel[0].style.getPropertyValue('--w'), '25%');
  assert.equal(implSegsModel[1].style.getPropertyValue('--x'), '25%');
  assert.equal(implSegsModel[1].style.getPropertyValue('--w'), '50%');
  assert.equal(implSegsModel[0].style.getPropertyValue('--c'), timelinePanel.resolveModelColor({ model: 'gemini-4-neon' }));
  assert.equal(implSegsModel[1].style.getPropertyValue('--c'), timelinePanel.resolveModelColor({ model: 'openai:gpt-5.4' }));
  assert.notEqual(implSegsModel[0].style.getPropertyValue('--c'), implSegsModel[1].style.getPropertyValue('--c'));

  const modelLegendAll = collectText(findAll(root, n => n.getAttribute('data-color-legend') === 'model')[0]);
  assert.match(modelLegendAll, /Gemini 4 Neon/);
  assert.match(modelLegendAll, /GPT-5\.4/);
  assert.match(modelLegendAll, /Claude Haiku 4\.5/);
  assert.match(modelLegendAll, /Claude Sonnet 4\.6/);

  // Finding 5: In Model mode, active plan rollup bar uses neutral slate/dim instead of --mint, and Model legend shows Plan rollup.
  const alphaPlanBarModel = findAll(
    findAll(root, n => n.getAttribute('data-plan-id') === 'alpha')[0],
    n => n.className.includes('tl-seg-plan'),
  )[0];
  assert.equal(alphaPlanBarModel.style.getPropertyValue('--c'), 'var(--dim)');
  assert.match(modelLegendAll, /Plan rollup/);

  // Switch back to Status mode: contiguous 08:00-11:00 Implementation merges back into 1 bar (75% width), and Completed (--dim) stays in legend alongside Merged!
  findAll(root, n => n.getAttribute('data-color-mode') === 'status')[0].click();
  const alphaRowStatus = findAll(root, n => n.getAttribute('data-slice-id') === 'alpha/1')[0];
  const implSegsStatus = findAll(alphaRowStatus, n => n.getAttribute('data-phase') === 'implementation');
  assert.equal(implSegsStatus.length, 2, 'Status mode keeps 08:00-11:00 merged as one implementation bar plus 11:35-11:45');
  assert.equal(implSegsStatus[0].style.getPropertyValue('--w'), '75%');
  // Expand alpha/1 so its completed non-merged task bars (--dim) are visible alongside beta/1 (--merged).
  findAll(root, n => n.getAttribute('data-slice-toggle') === 'alpha/1')[0].click();
  const statusLegend = findAll(root, n => n.getAttribute('data-color-legend') === 'status')[0];
  assert.ok(findAll(statusLegend, n => n.getAttribute('data-legend-key') === 'merged').length === 1);
  assert.ok(
    findAll(statusLegend, n => n.getAttribute('data-legend-key') === 'completed').length === 1,
    'Status legend must keep Completed (--dim) when completed non-merged bars are visible alongside merged slices',
  );

  // Finding 3: Open +2 cluster with keyboard focus, then live update() adds a 3rd nearby milestone (+3) -> Inspector refreshes & focus stays on the updated cluster pin!
  const clusterPin2 = findAll(root, n => n.getAttribute('data-pin-kind') === 'cluster')[0];
  assert.equal(clusterPin2.getAttribute('data-cluster-count'), '2');
  clusterPin2.focus();
  clusterPin2.click();
  assert.match(collectText(inspectorCalls[inspectorCalls.length - 1].node), /2 milestones/);
  const pinAfterClick = findAll(root, n => n.getAttribute('data-pin-kind') === 'cluster')[0];
  assert.equal(doc.activeElement, pinAfterClick);

  const projectWith3 = {
    ...project,
    milestones: [
      ...project.milestones,
      { kind: 'ci-green', at: '2026-12-18T10:03:00Z', plan: 'beta.md', sliceRef: 'beta/1', prNumber: 77, label: 'CI green · PR #77' },
    ],
  };
  handle.update({
    ...baseState,
    project: projectWith3,
    snapshot: { observedAt: '2026-12-18T12:01:00Z', projects: [projectWith3], pools: [] },
  });
  const clusterPin3 = findAll(root, n => n.getAttribute('data-pin-kind') === 'cluster')[0];
  assert.equal(clusterPin3.getAttribute('data-cluster-count'), '3');
  assert.equal(clusterPin3.getAttribute('aria-pressed'), 'true', 'updated +3 cluster pin must remain selected');
  assert.equal(doc.activeElement, clusterPin3, 'keyboard focus must stay on updated +3 cluster pin across live poll');
  assert.deepEqual(inspectorCalls[inspectorCalls.length - 1].opts, { openMobile: false });
  assert.match(collectText(inspectorCalls[inspectorCalls.length - 1].node), /3 milestones.*CI green · PR #77/);

  // Shrinking back from +3 to +2 also preserves Inspector and focus.
  handle.update(baseState);
  const clusterPinBackTo2 = findAll(root, n => n.getAttribute('data-pin-kind') === 'cluster')[0];
  assert.equal(clusterPinBackTo2.getAttribute('data-cluster-count'), '2');
  assert.equal(doc.activeElement, clusterPinBackTo2);
  assert.match(collectText(inspectorCalls[inspectorCalls.length - 1].node), /2 milestones/);

  // Finding 7 (Flat collapsed history drawer): switch to Flat + Model mode; history-only models stay out of legend until drawer opens.
  findAll(root, n => n.getAttribute('data-view-mode') === 'flat')[0].click();
  findAll(root, n => n.getAttribute('data-color-mode') === 'model')[0].click();
  const flatLegendCollapsed = collectText(findAll(root, n => n.getAttribute('data-color-legend') === 'model')[0]);
  assert.match(flatLegendCollapsed, /Claude Sonnet 4\.6/);
  assert.doesNotMatch(flatLegendCollapsed, /Gemini 4 Neon/, 'collapsed Flat history models must not appear in legend');
  assert.doesNotMatch(flatLegendCollapsed, /GPT-5\.4/, 'collapsed Flat history models must not appear in legend');

  const historyDetails = findAll(root, n => n.tagName === 'DETAILS')[0];
  historyDetails.open = true;
  historyDetails.dispatch('toggle');
  const flatLegendExpanded = collectText(findAll(root, n => n.getAttribute('data-color-legend') === 'model')[0]);
  assert.match(flatLegendExpanded, /Gemini 4 Neon/, 'expanding Flat history drawer must immediately add visible history models to legend');
  assert.match(flatLegendExpanded, /GPT-5\.4/);

  // Finding 8: In Flat view when 0 tasks match (planFilter: 'beta.md' has 0 tasks but 2 milestones), milestone pin strip still renders and is interactive!
  handle.update({ ...baseState, planFilter: 'beta.md' });
  assert.equal(findAll(root, n => n.className === 'tl-empty').length, 1);
  const flatEmptyStrip = findAll(root, n => n.getAttribute('data-milestone-strip') === 'true')[0];
  assert.ok(flatEmptyStrip, 'Flat view must still render .tl-milestone-row when 0 tasks match but milestones exist');
  const flatEmptyPin = findAll(flatEmptyStrip, n => n.getAttribute('data-pin-kind') === 'cluster')[0];
  assert.ok(flatEmptyPin);
  flatEmptyPin.click();
  assert.match(collectText(inspectorCalls[inspectorCalls.length - 1].node), /2 milestones.*PR #77 merged/);

  // Wave 3 zoom + milestone alignment: zooming in on All (08:00..12:00 -> 09:00..11:00) repositions the 10:00/10:02 cluster accurately to ~50.83% on the zoomed axis.
  handle.update({ ...baseState, planFilter: 'all' });
  findAll(root, n => n.getAttribute('data-focus-key') === 'zoom-in')[0].click();
  const zoomedPin = findAll(root, n => n.getAttribute('data-pin-kind') === 'cluster')[0];
  assert.ok(zoomedPin, 'milestone cluster inside zoomed window must remain visible');
  const zoomedPct = Number(zoomedPin.getAttribute('data-pin-pct'));
  assert.ok(zoomedPct > 49 && zoomedPct < 52, `expected zoomed milestone cluster near 50.83%, got ${zoomedPct}`);

  handle.destroy();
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

test('collapsible Ad-Hoc group, Expand/Collapse All toolbar buttons, and sticky header layout', () => {
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const root = doc.createElement('div');
  const inspectedNodes = [];
  const host = {
    shell: {
      setInspector: node => { if (node) inspectedNodes.push(node); },
      selectSlice: () => {},
      selectTask: () => {},
    },
  };
  const state = {
    projectId: 'adhoc-sticky-proj',
    planFilter: 'all',
    snapshot: { observedAt: '2026-12-18T12:00:00Z' },
    project: {
      id: 'adhoc-sticky-proj',
      slices: {
        plans: [{ name: 'alpha', title: 'Alpha Plan', state: 'active', startedAt: '2026-12-18T09:00:00Z' }],
        slices: [
          { ref: 'alpha/1', plan: 'alpha', title: 'Slice One', state: 'in progress', startedAt: '2026-12-18T09:10:00Z' },
          { ref: 'alpha/2', plan: 'alpha', title: 'Slice Two', state: 'merged', startedAt: '2026-12-18T09:00:00Z', mergedAt: '2026-12-18T10:00:00Z' },
        ],
      },
      milestones: [
        { id: 'ms-1', kind: 'pr-opened', plan: 'alpha', at: '2026-12-18T10:30:00Z', label: 'PR #12 opened' },
      ],
      tasks: [
        {
          id: 't-sess-1',
          kind: 'session',
          source: 'claude',
          title: 'Ad-hoc investigation',
          status: 'in_progress',
          active: true,
          startedAt: '2026-12-18T11:30:00Z',
          model: 'claude-sonnet-4-5',
        },
        {
          id: 't-unlinked-1',
          title: 'Unlinked check',
          status: 'completed',
          active: false,
          startedAt: '2026-12-18T10:15:00Z',
          endedAt: '2026-12-18T10:30:00Z',
          model: 'gpt-5',
        },
        {
          id: 't-slice-1',
          sliceRef: 'alpha/1',
          title: 'Implement feature',
          status: 'in_progress',
          active: true,
          startedAt: '2026-12-18T11:00:00Z',
          model: 'gpt-5',
        },
        {
          id: 't-slice-2',
          sliceRef: 'alpha/2',
          title: 'Earlier task',
          status: 'completed',
          active: false,
          startedAt: '2026-12-18T09:10:00Z',
          endedAt: '2026-12-18T09:45:00Z',
          model: 'gpt-5',
        },
      ],
    },
  };

  const handle = timelinePanel.mountPanel(root, state, host);
  findAll(root, n => n.getAttribute('data-range') === 'all')[0].click();

  // Sticky header wraps toolbar (.tl-head), legend (.tl-legend), and column header graphics (.tl-chart-head).
  const stickyHeader = findAll(root, n => n.className === 'tl-sticky-header')[0];
  assert.ok(stickyHeader, 'tl-sticky-header must wrap sticky timeline controls and headers');
  assert.equal(findAll(stickyHeader, n => n.className === 'tl-head').length, 1);
  assert.equal(findAll(stickyHeader, n => n.className === 'tl-legend').length, 1);
  const chartHead = findAll(stickyHeader, n => n.className === 'tl-chart-head')[0];
  assert.ok(chartHead);
  assert.equal(findAll(chartHead, n => n.className.includes('tl-spark')).length, 1);
  assert.equal(findAll(chartHead, n => n.className.includes('tl-milestone-row')).length, 1);
  assert.equal(findAll(chartHead, n => n.className === 'axis').length, 1);

  // Ad-Hoc group renders as a collapsible plan-style row with rollup bar and inspector card.
  const adHocToggle = findAll(root, n => n.getAttribute('data-plan-toggle') === '__adhoc__')[0];
  assert.ok(adHocToggle);
  assert.equal(adHocToggle.getAttribute('aria-expanded'), 'true');
  assert.equal(findAll(root, n => n.getAttribute('data-task-id') === 't-sess-1').length, 1);
  assert.equal(findAll(root, n => n.getAttribute('data-task-id') === 't-unlinked-1').length, 1);

  const adHocRow = findAll(root, n => n.getAttribute('data-plan-id') === '__adhoc__')[0];
  assert.ok(adHocRow);
  assert.match(adHocRow.title, /Ad-Hoc.*1 session.*1 unlinked/);
  adHocRow.click();
  assert.equal(inspectedNodes.length, 1);
  const adHocCardText = findAll(inspectedNodes[0], n => Boolean(n.textContent)).map(n => n.textContent).join(' ');
  assert.match(adHocCardText, /Ad-Hoc \(2\).*1 session · 1 unlinked/);
  assert.equal(findAll(inspectedNodes[0], n => n.className.includes('insp-head-session')).length, 1);

  // Collapse Ad-Hoc via chevron toggle; state persists across update() and remount.
  findAll(root, n => n.getAttribute('data-plan-toggle') === '__adhoc__')[0].click();
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === '__adhoc__')[0].getAttribute('aria-expanded'), 'false');
  assert.equal(findAll(root, n => n.getAttribute('data-task-id') === 't-sess-1').length, 0);

  handle.update({ ...state, snapshot: { observedAt: '2026-12-18T12:01:00Z' } });
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === '__adhoc__')[0].getAttribute('aria-expanded'), 'false');
  assert.equal(findAll(root, n => n.getAttribute('data-task-id') === 't-sess-1').length, 0);

  handle.destroy();
  const remounted = timelinePanel.mountPanel(root, state, host);
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === '__adhoc__')[0].getAttribute('aria-expanded'), 'false');

  // Expand All / Collapse All icon buttons exist with SVG icons and expand/collapse all groups & slices.
  const expandAllBtn = findAll(root, n => n.getAttribute('data-expand-all') === 'true')[0];
  const collapseAllBtn = findAll(root, n => n.getAttribute('data-collapse-all') === 'true')[0];
  assert.ok(expandAllBtn);
  assert.ok(collapseAllBtn);
  assert.equal(expandAllBtn.children[0].namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(collapseAllBtn.children[0].namespaceURI, 'http://www.w3.org/2000/svg');

  expandAllBtn.focus();
  expandAllBtn.click();
  assert.equal(doc.activeElement?.getAttribute('data-focus-key'), 'expand-all');
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === '__adhoc__')[0].getAttribute('aria-expanded'), 'true');
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === 'alpha')[0].getAttribute('aria-expanded'), 'true');
  assert.equal(findAll(root, n => n.getAttribute('data-slice-toggle') === 'alpha/2')[0].getAttribute('aria-expanded'), 'true');
  assert.equal(findAll(root, n => n.getAttribute('data-task-id') === 't-slice-2').length, 1);

  findAll(root, n => n.getAttribute('data-collapse-all') === 'true')[0].focus();
  findAll(root, n => n.getAttribute('data-collapse-all') === 'true')[0].click();
  assert.equal(doc.activeElement?.getAttribute('data-focus-key'), 'collapse-all');
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === '__adhoc__')[0].getAttribute('aria-expanded'), 'false');
  assert.equal(findAll(root, n => n.getAttribute('data-plan-toggle') === 'alpha')[0].getAttribute('aria-expanded'), 'false');
  assert.equal(findAll(root, n => n.getAttribute('data-task-id') === 't-slice-1').length, 0);
  assert.equal(findAll(root, n => n.getAttribute('data-task-id') === 't-sess-1').length, 0);

  // Collapsed Ad-Hoc rollup bar still reports Ad-hoc session in the Status legend.
  const collapsedLegend = findAll(root, n => n.getAttribute('data-color-legend') === 'status')[0];
  assert.ok(collapsedLegend);
  assert.equal(findAll(collapsedLegend, n => n.getAttribute('data-legend-key') === 'session').length, 1);

  // Verify sticky CSS rules are present in work-view.css and timeline-view.css.
  const workCss = readFileSync(new URL('../assets/work-dashboard/work-view.css', import.meta.url), 'utf8');
  const tlCss = readFileSync(new URL('../assets/work-dashboard/timeline-view.css', import.meta.url), 'utf8');
  assert.match(workCss, /\.subbar\s*\{[^}]*position:\s*sticky/s);
  assert.match(tlCss, /\.tl-sticky-header\s*\{[^}]*position:\s*sticky/s);

  remounted.destroy();
  timelinePanel.resetTimelineStateCache();
});

test('in-progress slices without linked tasks draw an animated progress bar from startedAt to observedAt', () => {
  const observedAt = '2026-12-18T12:00:00Z';
  const currentProject = { sources: { assignments: 'available', assignmentsObservedAt: observedAt } };

  // (a) In progress + startedAt < observedAt + no linked tasks -> in-progress-span [startedAt, observedAt].
  const activeSpan = timelinePanel.computeSliceSegments(
    { ref: 'gamma/6', plan: 'gamma.md', state: 'in progress', startedAt: '2026-12-18T11:45:00Z' },
    [],
    { project: currentProject, observedAt },
  );
  assert.equal(activeSpan.mode, 'in-progress-span');
  assert.equal(activeSpan.segments.length, 1);
  assert.equal(activeSpan.segments[0].phase, 'in-progress');
  assert.equal(activeSpan.segments[0].startMs, Date.parse('2026-12-18T11:45:00Z'));
  assert.equal(activeSpan.segments[0].endMs, Date.parse(observedAt));
  assert.equal(activeSpan.segments[0].color, 'var(--mint)');
  assert.equal(activeSpan.activeWorkMs, 0);
  assert.equal(activeSpan.startMs, Date.parse('2026-12-18T11:45:00Z'));
  assert.equal(activeSpan.endMs, Date.parse(observedAt));

  // (b) Missing or non-earlier startedAt, or non-in-progress state -> empty mode.
  const untimed = timelinePanel.computeSliceSegments(
    { ref: 'gamma/7', plan: 'gamma.md', state: 'in progress', startedAt: null },
    [],
    { project: currentProject, observedAt },
  );
  assert.equal(untimed.mode, 'empty');
  assert.equal(untimed.segments.length, 0);

  const exactNow = timelinePanel.computeSliceSegments(
    { ref: 'gamma/8', plan: 'gamma.md', state: 'in progress', startedAt: observedAt },
    [],
    { project: currentProject, observedAt },
  );
  assert.equal(exactNow.mode, 'empty');
  assert.equal(exactNow.segments.length, 0);

  const authorizedOnly = timelinePanel.computeSliceSegments(
    { ref: 'gamma/9', plan: 'gamma.md', state: 'authorized', startedAt: '2026-12-18T11:45:00Z' },
    [],
    { project: currentProject, observedAt },
  );
  assert.equal(authorizedOnly.mode, 'empty');
  assert.equal(authorizedOnly.segments.length, 0);

  // (c) Linked task segments still take precedence over the fallback in-progress span, and ongoing segments carry ongoing=true.
  const withTask = timelinePanel.computeSliceSegments(
    { ref: 'gamma/10', plan: 'gamma.md', state: 'in progress', startedAt: '2026-12-18T11:30:00Z' },
    [{ id: 't-g10', sliceRef: 'gamma/10', role: 'Implementation', status: 'started', active: true, startedAt: '2026-12-18T11:40:00Z' }],
    { project: currentProject, observedAt },
  );
  assert.equal(withTask.mode, 'segments');
  assert.deepEqual(withTask.segments.map(s => s.phase), ['implementation']);
  assert.equal(withTask.segments[0].ongoing, true);

  // (d) Mounted panel renders .tl-seg-in-progress from startedAt to observedAt and updates legend across color modes.
  timelinePanel.resetTimelineStateCache();
  const doc = createMockDoc();
  const root = doc.createElement('div');
  const host = { shell: { selectTask() {}, selectSlice() {}, setInspector() {} } };
  const state = {
    projectId: 'gamma-proj',
    planFilter: 'all',
    snapshot: { observedAt },
    project: {
      id: 'gamma-proj',
      sources: { assignments: 'available', assignmentsObservedAt: observedAt },
      slices: {
        plans: [{ name: 'gamma.md', title: 'Gamma Plan', state: 'active', startedAt: '2026-12-18T11:30:00Z' }],
        slices: [
          { ref: 'gamma/6', plan: 'gamma.md', title: 'Active UI slice', state: 'in progress', startedAt: '2026-12-18T11:45:00Z' },
          { ref: 'gamma/7', plan: 'gamma.md', title: 'Untimed active slice', state: 'in progress', startedAt: null },
        ],
      },
      tasks: [],
    },
  };

  const handle = timelinePanel.mountPanel(root, state, host);
  const planRow = findAll(root, n => n.getAttribute('data-plan-id') === 'gamma')[0];
  assert.ok(planRow);
  const planBar = findAll(planRow, n => n.className.includes('tl-seg-plan'))[0];
  assert.ok(planBar, 'active plan must render .tl-seg-plan bar');
  assert.ok(planBar.className.includes('tl-seg-ongoing'), 'active plan bar must animate with .tl-seg-ongoing');

  const row6 = findAll(root, n => n.getAttribute('data-slice-id') === 'gamma/6')[0];
  assert.ok(row6);
  const seg6 = findAll(row6, n => n.className.includes('tl-seg-in-progress'))[0];
  assert.ok(seg6, 'in-progress slice with startedAt must render .tl-seg-in-progress bar');
  assert.equal(seg6.getAttribute('data-phase'), 'in-progress');
  assert.equal(seg6.style.getPropertyValue('--x'), '50%');
  assert.equal(seg6.style.getPropertyValue('--w'), '50%');
  assert.equal(seg6.style.getPropertyValue('--c'), 'var(--mint)');

  const row7 = findAll(root, n => n.getAttribute('data-slice-id') === 'gamma/7')[0];
  assert.ok(row7);
  assert.equal(findAll(row7, n => n.className.includes('tl-seg')).length, 0);
  assert.equal(findAll(row7, n => n.className.includes('tl-outside'))[0]?.textContent, 'In progress');

  // Status legend includes striped In progress swatch.
  const statusLegend = findAll(root, n => n.getAttribute('data-color-legend') === 'status')[0];
  const inProgItem = findAll(statusLegend, n => n.getAttribute('data-legend-key') === 'in-progress')[0];
  assert.ok(inProgItem);
  assert.equal(findAll(inProgItem, n => n.className.includes('tl-legend-swatch-striped')).length, 1);

  // Model mode colors in-progress span with var(--dim) and includes Unknown model in legend.
  findAll(root, n => n.getAttribute('data-color-mode') === 'model')[0].click();
  const seg6Model = findAll(root, n => n.getAttribute('data-slice-id') === 'gamma/6')[0];
  const seg6ModelBar = findAll(seg6Model, n => n.className.includes('tl-seg-in-progress'))[0];
  assert.equal(seg6ModelBar.style.getPropertyValue('--c'), 'var(--dim)');
  const modelLegend = findAll(root, n => n.getAttribute('data-color-legend') === 'model')[0];
  assert.equal(findAll(modelLegend, n => n.getAttribute('data-legend-key') === 'unknown').length, 1);

  // Plan mode colors in-progress span with the plan's palette color.
  findAll(root, n => n.getAttribute('data-color-mode') === 'plan')[0].click();
  const seg6Plan = findAll(root, n => n.getAttribute('data-slice-id') === 'gamma/6')[0];
  const seg6PlanBar = findAll(seg6Plan, n => n.className.includes('tl-seg-in-progress'))[0];
  assert.ok(timelinePanel.PLAN_PALETTE.includes(seg6PlanBar.style.getPropertyValue('--c')));

  // Verify animated diagonal stripe CSS and reduced-motion override.
  const tlCss = readFileSync(new URL('../assets/work-dashboard/timeline-view.css', import.meta.url), 'utf8');
  assert.match(tlCss, /@keyframes\s+tl-progress-stripes/);
  assert.match(tlCss, /\.tl-seg-in-progress,\s*\.upshot-work\s+\.tl-seg-ongoing\s*\{[^}]*linear-gradient\(\s*-45deg[^}]*animation:\s*tl-progress-stripes/s);
  assert.match(tlCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*\.tl-seg-in-progress,\s*\.upshot-work\s+\.tl-seg-ongoing\s*\{[^}]*animation:\s*none/s);

  handle.destroy();
  timelinePanel.resetTimelineStateCache();
});

test('live apiAvailable clock extends in-progress plan and slice bars all the way to Now', t => {
  timelinePanel.resetTimelineStateCache();
  const observedAt = '2026-12-18T12:00:00Z';
  const liveNow = Date.parse('2026-12-18T12:10:00Z');
  t.mock.method(Date, 'now', () => liveNow);
  t.mock.method(globalThis, 'setInterval', () => 1);
  t.mock.method(globalThis, 'clearInterval', () => {});

  const doc = createMockDoc();
  const root = doc.createElement('div');
  const host = { shell: { selectTask() {}, selectSlice() {}, setInspector() {} } };
  const state = {
    projectId: 'live-now-proj',
    planFilter: 'all',
    apiAvailable: true,
    snapshot: { observedAt },
    project: {
      id: 'live-now-proj',
      sources: { assignments: 'available', assignmentsObservedAt: observedAt },
      slices: {
        plans: [{ name: 'gamma.md', title: 'Gamma Plan', state: 'active', startedAt: '2026-12-18T11:55:00Z' }],
        slices: [
          { ref: 'gamma/6', plan: 'gamma.md', title: 'Active slice', state: 'in progress', startedAt: '2026-12-18T11:55:00Z' },
        ],
      },
      tasks: [],
    },
  };

  const handle = timelinePanel.mountPanel(root, state, host);
  const planRow = findAll(root, n => n.getAttribute('data-plan-id') === 'gamma')[0];
  const planBar = findAll(planRow, n => n.className.includes('tl-seg-plan'))[0];
  const planRight = Number.parseFloat(planBar.style.getPropertyValue('--x')) + Number.parseFloat(planBar.style.getPropertyValue('--w'));
  assert.ok(Math.abs(planRight - 100) < 0.01, `expected active plan bar to reach Now (100%), got ${planRight}%`);

  const sliceRow = findAll(root, n => n.getAttribute('data-slice-id') === 'gamma/6')[0];
  const sliceBar = findAll(sliceRow, n => n.className.includes('tl-seg-in-progress'))[0];
  const sliceRight = Number.parseFloat(sliceBar.style.getPropertyValue('--x')) + Number.parseFloat(sliceBar.style.getPropertyValue('--w'));
  assert.ok(Math.abs(sliceRight - 100) < 0.01, `expected in-progress slice bar to reach Now (100%), got ${sliceRight}%`);

  handle.destroy();
  timelinePanel.resetTimelineStateCache();
});
