import { strict as assert } from 'node:assert';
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
    scrollTop: 0,
    children: [],
    ownerDocument: null,
    style: {
      setProperty(k, v) { styles.set(k, String(v)); },
      getPropertyValue(k) { return styles.get(k) ?? ''; },
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    click() {
      for (const fn of listeners.get('click') ?? []) fn({ target: node });
    },
    append(...items) {
      for (const item of items) {
        if (typeof item === 'string') {
          node.textContent += item;
        } else if (item) {
          node.children.push(item);
        }
      }
    },
    replaceChildren(...items) {
      node.children = [];
      node.textContent = '';
      node.append(...items);
    },
  };
  return node;
}

function createMockDoc() {
  const doc = {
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

test('timeline-view.js loads without a DOM and exports the Shell C panel contract', () => {
  assert.equal(timelinePanel.ready, true);
  assert.equal(typeof timelinePanel.mountPanel, 'function');
});

test('timeline-view.js mounts, updates, filters by plan, and notifies host.shell.selectTask', () => {
  const doc = createMockDoc();
  const container = doc.createElement('div');
  const selectedTasks = [];
  const host = {
    api: { available: false, post: async () => ({ ok: false }), refresh: async () => ({ ok: false }), getCsrf: () => null },
    shell: {
      selectSlice() {},
      selectTask(task) { selectedTasks.push(task); },
      setInspector() {},
      applyUiPrefs() {},
      setPlanFilter() {},
    },
  };
  const taskA = {
    id: 't1',
    title: 'Search filters',
    sliceRef: 'release-24/3',
    status: 'started',
    active: true,
    model: 'gemini-4-neon',
    role: 'Implementation',
    startedAt: '2026-12-15T10:15:00Z',
  };
  const taskB = {
    id: 't2',
    title: 'Unlinked check',
    status: 'started',
    active: true,
    model: 'gpt-5.4',
    role: 'Review',
    startedAt: '2026-12-15T10:20:00Z',
  };
  const baseState = {
    snapshot: { observedAt: '2026-12-15T10:30:00Z', projects: [], pools: [] },
    projectId: 'atlas',
    project: { id: 'atlas', name: 'Atlas', tasks: [taskA, taskB], sources: { assignments: 'available' } },
    planFilter: 'all',
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'timeline' },
    selectedSliceRef: null,
    selectedTaskId: 't1',
    apiAvailable: false,
  };

  const handle = timelinePanel.mountPanel(container, baseState, host);
  assert.equal(typeof handle.update, 'function');
  assert.equal(typeof handle.destroy, 'function');

  const section = container.children[0];
  const rows = section.children.filter(child => child.className === 't-row');
  assert.equal(rows.length, 2);
  rows[0].click();
  assert.deepEqual(selectedTasks, [taskA]);

  // Filtering by plan hides unlinked task and shows a clear notice.
  handle.update({ ...baseState, planFilter: 'release-24' });
  const filteredRows = section.children.filter(child => child.className === 't-row');
  assert.equal(filteredRows.length, 1);
  const note = section.children.find(child => child.className === 'tl-note');
  assert.ok(note && note.textContent.includes('1 unlinked task'));

  handle.destroy();
  assert.equal(section.children.length, 0);
});
