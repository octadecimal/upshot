import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir as tempRoot } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import test from 'node:test';

import { buildDashboardSnapshot } from '../tools/dashboard/snapshot.mjs';
import { resolveDisabledFilterConfigArgs } from '../tools/dashboard/plan-source.mjs';
import { inspectProjectWorktrees, MAX_WORKTREES, parseWorktreePorcelainZ } from '../tools/dashboard/worktrees.mjs';

import {
  aggregatePlanProgress,
  capacityReading,
  createApiClient,
  describeCapacityGauge,
  describeWork,
  filterSlicesSnapshot,
  formatHarnessName,
  formatModelName,
  formatResetCountdown,
  formatSessionSource,
  inferProvider,
  isSessionTask,
  patchDashboardState,
  planToneColor,
  selectTelemetryGauges,
  sliceToneColor,
  summarizeCoverage,
  summarizeWorktrees,
  taskIdentity,
  timelineSpan,
} from '../assets/work-dashboard/work-model.js';
import { createProviderIcon, createUpshotLogo } from '../assets/work-dashboard/work-icons.js';
import { mountWorkView } from '../assets/work-dashboard/work-view.js';
import { canonicalPath, linkedWorktreeKey, openRegistry } from '../tools/dashboard/registry.mjs';
import { runDashboard } from '../tools/dashboard/cli.mjs';

const dashboardAssetsDir = fileURLToPath(new URL('../assets/work-dashboard/', import.meta.url));

function createMockDom() {
  const docListeners = new Map();
  function makeNode(tag, ns = null) {
    const attrs = new Map();
    const styles = new Map();
    const listeners = new Map();
    const classes = new Set();
    const node = {
      tagName: tag.toUpperCase(),
      namespaceURI: ns,
      id: '',
      value: '',
      title: '',
      type: '',
      href: '',
      target: '',
      rel: '',
      hidden: false,
      disabled: false,
      selected: false,
      open: false,
      tabIndex: 0,
      scrollTop: 0,
      textContent: '',
      children: [],
      parentNode: null,
      ownerDocument: null,
      get className() { return [...classes].join(' '); },
      set className(val) {
        classes.clear();
        for (const part of String(val || '').split(/\s+/).filter(Boolean)) classes.add(part);
      },
      classList: {
        add(...names) { for (const n of names) classes.add(n); },
        remove(...names) { for (const n of names) classes.delete(n); },
        toggle(name, force) {
          const on = force === undefined ? !classes.has(name) : Boolean(force);
          if (on) classes.add(name);
          else classes.delete(name);
          return on;
        },
        contains(name) { return classes.has(name); },
      },
      style: {
        flexGrow: '',
        setProperty(k, v) { styles.set(k, String(v)); },
        getPropertyValue(k) { return styles.get(k) ?? ''; },
      },
      setAttribute(k, v) {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'class') node.className = s;
      },
      getAttribute(k) { return attrs.get(k) ?? null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        listeners.set(type, (listeners.get(type) ?? []).filter(f => f !== fn));
      },
      dispatch(type, event = {}) {
        for (const fn of listeners.get(type) ?? []) fn({ target: node, ...event });
      },
      click() { node.dispatch('click'); },
      append(...items) {
        for (const item of items) {
          if (typeof item === 'string') {
            node.textContent += item;
          } else if (item && typeof item === 'object') {
            item.parentNode = node;
            node.children.push(item);
          }
        }
      },
      prepend(...items) {
        const nodes = [];
        for (const item of items) {
          if (item && typeof item === 'object') {
            item.parentNode = node;
            nodes.push(item);
          }
        }
        node.children.unshift(...nodes);
      },
      replaceChildren(...items) {
        node.children = [];
        node.textContent = '';
        node.append(...items);
      },
      replaceWith(other) {
        if (!node.parentNode) return;
        const idx = node.parentNode.children.indexOf(node);
        if (idx >= 0) {
          other.parentNode = node.parentNode;
          node.parentNode.children[idx] = other;
        }
      },
      remove() {
        if (!node.parentNode) return;
        const idx = node.parentNode.children.indexOf(node);
        if (idx >= 0) node.parentNode.children.splice(idx, 1);
      },
      get lastElementChild() { return node.children[node.children.length - 1] ?? null; },
      querySelector(selector) { return findAll(node, selector)[0] ?? null; },
      querySelectorAll(selector) { return findAll(node, selector); },
    };
    return node;
  }

  function matches(node, selector) {
    if (selector.startsWith('.')) return node.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return node.id === selector.slice(1);
    return node.tagName.toLowerCase() === selector.toLowerCase();
  }

  function findAll(root, selector, acc = []) {
    for (const child of root.children) {
      if (matches(child, selector)) acc.push(child);
      findAll(child, selector, acc);
    }
    return acc;
  }

  const doc = {
    visibilityState: 'visible',
    createElement(tag) {
      const n = makeNode(tag);
      n.ownerDocument = doc;
      return n;
    },
    createElementNS(ns, tag) {
      const n = makeNode(tag, ns);
      n.ownerDocument = doc;
      return n;
    },
    querySelector() { return null; },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    trigger(type, event = {}) {
      for (const fn of docListeners.get(type) ?? []) fn(event);
    },
  };
  return { doc, findAll };
}

test('exports the companion view without needing a DOM at module load', () => {
  assert.equal(typeof mountWorkView, 'function');
  assert.equal(typeof createUpshotLogo, 'function');
  assert.equal(typeof createProviderIcon, 'function');
});

test('counts projects and active assignments independently and keeps shared pools unique', () => {
  const current = { id: 'shared', observedAt: '2026-12-15T10:00:00Z', remaining: 0 };
  const previous = { ...current, observedAt: '2026-12-14T10:00:00Z', remaining: 20 };
  const decision = { title: 'Check export' };
  const activeTask = { model: 'Example', poolId: 'shared' };
  const finishedTask = { model: 'Example', active: false };
  const unrelatedPool = { id: 'separate', name: 'Example' };
  const snapshot = {
    projects: [
      { id: 'a', tasks: [activeTask, finishedTask], decision },
      { id: 'b', tasks: [activeTask], poolIds: ['shared', 'unknown'] },
      { id: 'c', tasks: [] },
    ],
    pools: [current, previous, unrelatedPool],
  };
  const work = describeWork(snapshot);
  assert.deepEqual(work.active.map(project => project.id), ['a', 'b']);
  assert.deepEqual(work.waiting.map(project => project.id), ['a']);
  assert.deepEqual(work.byModel, [['Example', 2]]);
  assert.deepEqual(work.activeCount, { coverage: 'incomplete', verified: 2 });
  assert.deepEqual(work.pools.map(pool => pool.id), ['shared', 'separate', 'unknown']);
  assert.equal(work.pools[0].remaining, 0);
  assert.deepEqual(work.pools[0].projects.map(project => project.id), ['a', 'b']);
  assert.deepEqual(work.pools[2].projects.map(project => project.id), ['b']);
});

test('an older snapshot with unknown or stale activity opens All and yields no verified model counts', () => {
  const work = describeWork({ projects: [
    { id: 'missing', sources: { assignments: 'unavailable' } },
    { id: 'stale', sources: { assignments: 'stale' }, tasks: [{ model: 'Last seen' }] },
  ] });
  assert.deepEqual(work.active, []);
  assert.deepEqual(work.byModel, []);
  assert.equal(work.defaultFilter, 'projects');
  assert.deepEqual(work.activeCount, { coverage: 'incomplete', verified: 0 });
});

test('keeps a measured zero, an explicitly stale reading and a missing amount distinct', () => {
  assert.deepEqual(capacityReading({ remaining: 0, unit: '%' }), { label: '0%', percent: 0 });
  assert.deepEqual(capacityReading({ remaining: 20, unit: 'requests', stale: true }), { label: '20 requests', percent: null });
  assert.deepEqual(capacityReading({ remaining: null, unit: '%' }), { label: 'Unknown', percent: null });
});

test('clips task spans to the displayed period and omits unknown or invalid timing', () => {
  const observedAt = '2026-12-15T10:30:00Z';
  assert.deepEqual(timelineSpan({ startedAt: '2026-12-15T09:50:00Z', endedAt: '2026-12-15T10:15:00Z' }, observedAt), { left: 0, width: 50 });
  assert.deepEqual(timelineSpan({ startedAt: '2026-12-15T10:15:00Z' }, observedAt), { left: 50, width: 50 });
  assert.equal(timelineSpan({ startedAt: '2026-12-15T10:45:00Z' }, observedAt), null);
  assert.equal(timelineSpan({}, observedAt), null);
});

test('an unverified open task does not draw an ongoing timeline span', () => {
  assert.equal(timelineSpan({
    startedAt: '2026-12-15T10:15:00Z', activityEvidence: 'unverified',
  }, '2026-12-15T10:30:00Z'), null);
});

test('formats friendly model display names while preserving raw slug metadata', () => {
  assert.deepEqual(formatModelName('gemini-4-neon'), { label: 'Gemini 4 Neon', raw: 'gemini-4-neon' });
  assert.deepEqual(formatModelName('claude-opus-5-5'), { label: 'Claude Opus 5.5', raw: 'claude-opus-5-5' });
  assert.deepEqual(formatModelName('anthropic:claude-sonnet-4-6-20260501'), {
    label: 'Claude Sonnet 4.6',
    raw: 'anthropic:claude-sonnet-4-6-20260501',
  });
  assert.deepEqual(formatModelName('openai:gpt-5.4'), { label: 'GPT-5.4', raw: 'openai:gpt-5.4' });
  assert.deepEqual(formatModelName('gpt-5-4-codex'), { label: 'GPT-5.4 Codex', raw: 'gpt-5-4-codex' });
  assert.deepEqual(formatModelName('Gemini 4 Neon'), { label: 'Gemini 4 Neon', raw: 'Gemini 4 Neon' });
  assert.deepEqual(formatModelName(''), { label: 'Unknown model', raw: null });
  assert.deepEqual(formatModelName(null), { label: 'Unknown model', raw: null });
});

test('infers canonical providers from explicit provider, pools, harnesses, and model slugs', () => {
  assert.equal(inferProvider({ provider: 'codex' }), 'codex');
  assert.equal(inferProvider({ provider: 'gemini' }), 'antigravity');
  assert.equal(inferProvider({ groupId: 'codex-chatgpt:demo:codex' }), 'codex');
  assert.equal(inferProvider({ groupId: 'claude-subscription:acct-a' }), 'claude');
  assert.equal(inferProvider({ groupId: 'antigravity:acct-a:gemini' }), 'antigravity');
  assert.equal(inferProvider({ harness: 'Claude Code', model: 'custom-model' }), 'claude');
  assert.equal(inferProvider({ model: 'gpt-5.4' }), 'codex');
  assert.equal(inferProvider({ model: 'gemini-4-hydrogen' }), 'antigravity');
  assert.equal(inferProvider({ model: 'local-runner' }), 'other');
  assert.equal(inferProvider(null), 'other');
});

test('aggregates per-plan progress and dropdown labels', () => {
  const result = aggregatePlanProgress({
    plans: [
      { name: 'release-24', title: 'Release 2.4' },
      { name: 'saved-views', title: 'Saved views' },
    ],
    slices: [
      { ref: 'release-24/1', plan: 'release-24', state: 'merged', ready: true },
      { ref: 'release-24/2', plan: 'release-24', state: 'merged', ready: true },
      { ref: 'release-24/3', plan: 'release-24', state: 'in progress', ready: true },
      { ref: 'saved-views/1', plan: 'saved-views', state: 'authorized', ready: false },
    ],
  });
  assert.equal(result.summary.allOptionLabel, 'All plans (2 open)');
  assert.equal(result.summary.merged, 2);
  assert.equal(result.summary.total, 4);
  assert.equal(result.summary.pct, 50);
  assert.equal(result.plans[0].optionLabel, 'Release 2.4 (2/3 merged)');
  assert.equal(result.plans[0].pct, 67);
  assert.equal(result.plans[1].blocked, 1);
  assert.deepEqual(aggregatePlanProgress(null).plans, []);
});

test('computes capacity gauge thresholds, reserve markers, unknown hatch, stale badges, and countdowns', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  assert.equal(formatResetCountdown(now + (4 * 24 + 11) * 3600_000, now), '4d 11h');
  assert.equal(formatResetCountdown(now + (3 * 60 + 20) * 60_000, now), '3h 20m');
  assert.equal(formatResetCountdown(now + 45 * 60_000, now), '45m');
  assert.equal(formatResetCountdown(now + 20_000, now), '< 1m');
  assert.equal(formatResetCountdown(now - 5_000, now), 'Expired');
  assert.equal(formatResetCountdown(null, now), null);

  const healthy = describeCapacityGauge({
    id: 'codex', groupId: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', window: '300 min',
    remaining: 64, reserved: 20, available: 44, unit: '%', resetAt: new Date(now + 3600_000 * 5).toISOString(),
  }, { now });
  assert.equal(healthy.tone, 'mint');
  assert.equal(healthy.colorVar, 'var(--mint)');
  assert.equal(healthy.reservePercent, 20);
  assert.equal(healthy.unknown, false);
  assert.equal(healthy.window, '5h');
  assert.match(healthy.tooltip, /Resets in 5h/);
  assert.match(healthy.tooltip, /Available after holds: 44%/);

  const low = describeCapacityGauge({
    id: 'claude', groupId: 'claude-subscription:acct-a', window: 'five_hour',
    remaining: 18, unit: '%', stale: true,
  }, { now, reserveThreshold: 15 });
  assert.equal(low.tone, 'amber');
  assert.equal(low.stale, true);
  assert.equal(low.reservePercent, 15);
  assert.match(low.tooltip, /Stale reading/);

  const critical = describeCapacityGauge({
    id: 'claude-crit', groupId: 'claude-subscription:acct-a', remaining: 5, unit: '%',
  }, { now });
  assert.equal(critical.tone, 'rose');
  assert.equal(critical.colorVar, 'var(--rose)');

  const unknown = describeCapacityGauge({
    id: 'ag', groupId: 'antigravity:acct-a:gemini', remaining: null, unit: '%',
  }, { now });
  assert.equal(unknown.unknown, true);
  assert.equal(unknown.tone, 'unknown');
  assert.equal(unknown.valueLabel, '—');
  assert.equal(unknown.provider, 'antigravity');

  // selectTelemetryGauges picks most-constrained window per pool group.
  const gauges = selectTelemetryGauges([
    { id: 'c-5h', groupId: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', window: '300 min', remaining: 12, unit: '%' },
    { id: 'c-7d', groupId: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', window: '10080 min', remaining: 75, unit: '%' },
    { id: 'ag', groupId: 'antigravity:acct-a:gemini', name: 'Antigravity · Gemini Models', remaining: null, unit: '%' },
  ], { now });
  assert.equal(gauges.length, 2);
  assert.equal(gauges[0].provider, 'codex');
  assert.equal(gauges[0].percent, 12);
  assert.match(gauges[0].tooltip, /5h: 12%.*7d: 75%/);
});

test('formats compact coverage/source pill summaries and details', () => {
  const complete = summarizeCoverage({
    observedAt: '2026-12-16T12:00:00Z',
    capacitySource: 'available',
    activeCount: { coverage: 'complete', verified: 2 },
    projects: [],
  }, {
    activeCount: { coverage: 'complete', verified: 2 },
    sources: { plans: 'available', assignments: 'available', assignmentsObservedAt: '2026-12-16T11:59:00Z' },
  });
  assert.equal(complete.tone, 'mint');
  assert.equal(complete.pillLabel, 'Coverage complete');
  assert.ok(complete.details.some(d => d.label === 'Plans' && d.value === 'available'));

  const stale = summarizeCoverage({
    observedAt: '2026-12-16T12:00:00Z',
    capacitySource: 'unavailable',
    activeCount: { coverage: 'incomplete', verified: 0 },
    projects: [],
  }, {
    activeCount: { coverage: 'incomplete', verified: 0 },
    sources: { plans: 'available', assignments: 'stale' },
  });
  assert.equal(stale.tone, 'amber');
  assert.equal(stale.pillLabel, 'Stale evidence');
});

test('patches snapshot state in place while preserving project, tab, plan filter, and selection', () => {
  const prev = {
    projectId: 'atlas',
    surface: 'work',
    mode: 'board',
    planFilter: 'release-24',
    openOnly: true,
    selectedSliceRef: 'release-24/3',
    selectedTaskId: 't1',
    inspectKind: 'slice',
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'list' },
  };
  const nextSnap = {
    observedAt: '2026-12-16T12:01:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: {
        plans: [{ name: 'release-24', title: 'Release 2.4' }],
        slices: [{ ref: 'release-24/3', plan: 'release-24', state: 'in progress' }],
      },
      tasks: [{ id: 't1', title: 'Search filters' }],
    }],
    pools: [],
  };
  const patched = patchDashboardState(prev, nextSnap);
  assert.equal(patched.projectId, 'atlas');
  assert.equal(patched.mode, 'board');
  assert.equal(patched.planFilter, 'release-24');
  assert.equal(patched.selectedSliceRef, 'release-24/3');
  assert.equal(patched.selectedTaskId, 't1');

  // If the selected project disappears, resets gracefully to Overview.
  const gone = patchDashboardState(prev, { observedAt: '2026-12-16T12:02:00Z', projects: [], pools: [] });
  assert.equal(gone.projectId, null);
  assert.equal(gone.planFilter, 'all');
  assert.equal(gone.selectedSliceRef, null);
});

test('injectable-fetch API client attaches X-Upshot-Poll, refreshes CSRF, posts JSON, and handles stopped server', async () => {
  const calls = [];
  const client = createApiClient({
    readCsrf: () => 'csrf-initial',
    fetch: async (url, init) => {
      calls.push({ url, init });
      if (url.startsWith('/api/snapshot') && calls.length === 1) {
        return {
          ok: true,
          status: 200,
          headers: new Map([['X-Upshot-CSRF', 'csrf-refreshed']]),
          json: async () => ({ projects: [], pools: [] }),
        };
      }
      if (url === '/api/settings') {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({ ok: true }),
        };
      }
      if (url.startsWith('/api/snapshot') && calls.length === 3) {
        throw new Error('ECONNREFUSED');
      }
      return {
        ok: false,
        status: 404,
        headers: new Map(),
        json: async () => ({ error: 'Dashboard API is not enabled.' }),
      };
    },
  });

  assert.equal(client.isAvailable(), true);
  assert.equal(client.getCsrf(), 'csrf-initial');

  // Background poll sends X-Upshot-Poll: 1 and captures refreshed CSRF header.
  const poll = await client.fetchSnapshot({ projectId: 'atlas', background: true });
  assert.equal(poll.ok, true);
  assert.equal(calls[0].url, '/api/snapshot?project=atlas');
  assert.equal(calls[0].init.headers['X-Upshot-Poll'], '1');
  assert.equal(client.getCsrf(), 'csrf-refreshed');

  // POST sends refreshed X-Upshot-CSRF and application/json Content-Type.
  const postRes = await client.post('/api/settings', { target: 'ui-prefs', payload: {} });
  assert.equal(postRes.ok, true);
  assert.equal(calls[1].init.headers['X-Upshot-CSRF'], 'csrf-refreshed');
  assert.equal(calls[1].init.headers['Content-Type'], 'application/json');

  // Network error enters stopped recovery state.
  const stopped = await client.fetchSnapshot({ background: false });
  assert.equal(stopped.ok, false);
  assert.equal(stopped.stopped, true);
  assert.equal(calls[2].init.headers['X-Upshot-Poll'], undefined);
  assert.equal(client.getStatus().status, 'stopped');
  assert.match(stopped.error, /Live refresh paused \(server stopped\)/);

  // 404 disables API cleanly (--synthetic flip).
  const disabled = await client.fetchSnapshot({ background: true });
  assert.equal(disabled.ok, false);
  assert.equal(disabled.disabled, true);
  assert.equal(client.isAvailable(), false);
});

test('Shell C honors exact panel host contract, slice view contract, and ready-gated Insights/Settings buttons', () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const sliceCalls = { mount: [], update: [] };
  const panelCalls = { timeline: [], insights: [], settings: [] };

  const fakeSlice = (el, slices, opts) => {
    sliceCalls.mount.push({ el, slices, opts });
    return {
      select() { return true; },
      update(nextSlices, nextOpts) {
        sliceCalls.update.push({ nextSlices, nextOpts });
      },
    };
  };

  const makeFakePanel = (bucket, ready) => ({
    ready,
    mountPanel(container, state, host) {
      bucket.push({ type: 'mount', container, state, host });
      return {
        update(nextState) { bucket.push({ type: 'update', state: nextState }); },
        destroy() { bucket.push({ type: 'destroy' }); },
      };
    },
  });

  const snapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: {
        plans: [{ name: 'release-24', title: 'Release 2.4' }],
        slices: [{ ref: 'release-24/1', plan: 'release-24', title: 'Index', state: 'in progress', ready: true, dependsOn: [], prs: [], path: 'docs/plans/release-24.md', anchor: 'slice-1' }],
        graph: { columns: [], edges: [], cycles: [], independent: [] },
        problems: [],
      },
      tasks: [{ id: 't1', title: 'Build index', sliceRef: 'release-24/1', status: 'started', active: true, model: 'gemini-4-neon' }],
    }],
    pools: [{ id: 'codex', groupId: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', window: '300 min', remaining: 64, unit: '%' }],
  };

  // First mount with insights/settings stubs (ready: false) -> header hides both buttons.
  const stubController = mountWorkView(root, snapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: fakeSlice,
    panels: {
      timeline: makeFakePanel(panelCalls.timeline, true),
      insights: makeFakePanel(panelCalls.insights, false),
      settings: makeFakePanel(panelCalls.settings, false),
    },
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  const iconTabsHidden = findAll(root, '.icon-tab');
  assert.equal(iconTabsHidden.length, 0, 'Insights and Settings buttons must stay hidden when ready === false');

  // Verify exact mountSliceView options contract.
  assert.equal(sliceCalls.mount.length, 1);
  assert.deepEqual(Object.keys(sliceCalls.mount[0].opts).sort(), ['inspectorEl', 'onSelect', 'openOnly', 'planFilter']);
  assert.equal(sliceCalls.mount[0].opts.planFilter, 'all');
  assert.equal(sliceCalls.mount[0].opts.openOnly, true);
  assert.equal(typeof sliceCalls.mount[0].opts.onSelect, 'function');
  assert.ok(sliceCalls.mount[0].opts.inspectorEl);
  stubController.destroy();

  // Second mount with ready: true panels -> both header buttons appear and receive exact state + host contracts.
  const readyCalls = { timeline: [], insights: [], settings: [] };
  sliceCalls.mount.length = 0;
  sliceCalls.update.length = 0;
  const controller = mountWorkView(root, snapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: fakeSlice,
    panels: {
      timeline: makeFakePanel(readyCalls.timeline, true),
      insights: makeFakePanel(readyCalls.insights, true),
      settings: makeFakePanel(readyCalls.settings, true),
    },
    apiClient: createApiClient({ readCsrf: () => 'tok-1', fetch: async () => ({ ok: true, status: 200, headers: new Map(), json: async () => snapshot }) }),
  });

  const iconTabsShown = findAll(root, '.icon-tab');
  assert.deepEqual(iconTabsShown.map(b => b.textContent), ['✦ Insights', '⚙ Settings']);

  // Open Insights panel and assert exact state & host keys.
  iconTabsShown[0].click();
  assert.equal(readyCalls.insights.length, 1);
  const { state, host } = readyCalls.insights[0];
  assert.deepEqual(
    Object.keys(state).sort(),
    ['apiAvailable', 'planFilter', 'project', 'projectId', 'selectedSliceRef', 'selectedTaskId', 'snapshot', 'uiPrefs'],
  );
  assert.deepEqual(Object.keys(host).sort(), ['api', 'shell']);
  assert.deepEqual(Object.keys(host.api).sort(), ['available', 'getCsrf', 'post', 'refresh']);
  assert.deepEqual(
    Object.keys(host.shell).sort(),
    ['applyUiPrefs', 'selectSlice', 'selectTask', 'setInspector', 'setPlanFilter'],
  );
  assert.equal(host.api.available, true);
  assert.equal(host.api.getCsrf(), 'tok-1');

  // Calling host.shell.setPlanFilter and host.shell.applyUiPrefs propagates into sliceHandle.update().
  host.shell.setPlanFilter('release-24');
  assert.ok(sliceCalls.update.some(call => call.nextOpts.planFilter === 'release-24'));
  host.shell.applyUiPrefs({ defaultOpenOnly: false });
  assert.ok(sliceCalls.update.some(call => call.nextOpts.openOnly === false));

  // Verify createUpshotLogo and createProviderIcon build SVG via createElementNS cleanly.
  const logo = createUpshotLogo(doc);
  assert.equal(logo.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(logo.children.length, 2);
  assert.equal(logo.children[0].getAttribute('stroke-linejoin'), 'round');
  const prov = createProviderIcon('codex', doc);
  assert.equal(prov.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(prov.getAttribute('class'), 'prov-icon');

  // Verify unified sticky container wraps topbar and telemetry strip.
  const stickyHead = findAll(root, '.shell-sticky-head');
  assert.equal(stickyHead.length, 1);
  assert.equal(stickyHead[0].children.map(c => c.className).join(','), 'topbar,telemetry');

  controller.destroy();
});

test('Slice 4 contract (setView, select, shell-slice-host) and Task -> Slice inspectorEl handback fallback', () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const seenViews = [];
  const seenSelects = [];
  let mountedEl = null;

  const stubSlice4 = (el, slices, opts) => {
    mountedEl = el;
    return {
      select(ref, jump) { seenSelects.push([ref, jump]); return true; },
      setView(mode) { seenViews.push(mode); },
      // Deliberately does NOT write to inspectorEl on update to verify Shell C's fallback handback.
      update() {},
    };
  };

  const snapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: {
        plans: [{ name: 'release-24', title: 'Release 2.4' }],
        slices: [{ ref: 'release-24/3', plan: 'release-24', title: 'Search filters', state: 'in progress', ready: true, dependsOn: [], prs: [], path: 'docs/plans/release-24.md', anchor: 'slice-3' }],
        graph: { columns: [], edges: [], cycles: [], independent: [] },
        problems: [],
      },
      tasks: [{ id: 't1', title: 'Search filters', sliceRef: 'release-24/3', status: 'started', active: true, role: 'Implementation', model: 'gemini-4-neon' }],
    }],
    pools: [],
  };

  const controller = mountWorkView(root, snapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: stubSlice4,
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  assert.ok(mountedEl.classList.contains('shell-slice-host'), 'Slice 4 host must carry shell-slice-host');
  assert.equal(mountedEl.classList.contains('legacy-slice-host'), false);
  assert.deepEqual(seenViews, ['list']);

  // Switch to Board tab -> calls sliceHandle.setView('board').
  const segButtons = findAll(root, '.seg')[0].children;
  segButtons.find(b => b.textContent === 'Board').click();
  assert.ok(seenViews.includes('board'));

  // Click active task pill -> inspector shows Routing.
  const taskPill = findAll(root, '.t-pill')[0];
  taskPill.click();
  const inspector = findAll(root, '.inspector')[0];
  const collectText = node => [node.textContent, ...node.children.map(collectText)].join(' ');
  assert.match(collectText(inspector), /Routing · Implementation/);

  // Return to List tab -> stale Routing inspector is cleared and fallback slice inspector renders.
  findAll(root, '.seg')[0].children.find(b => b.textContent === 'List').click();
  const afterText = collectText(inspector);
  assert.doesNotMatch(afterText, /Routing · Implementation/);
  assert.match(afterText, /release-24\/3/);
  assert.match(afterText, /Search filters/);

  controller.destroy();
});

test('selectSlice auto-adjusts planFilter across plans and reveals merged slices', () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const seenSelects = [];
  let capturedHost = null;

  const stubSlice4 = () => ({
    select(ref, jump) { seenSelects.push([ref, jump]); return true; },
    setView() {},
    update() {},
  });

  const snapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: {
        plans: [
          { name: 'release-24', title: 'Release 2.4' },
          { name: 'saved-views', title: 'Saved views' },
        ],
        slices: [
          { ref: 'release-24/0', plan: 'release-24', title: 'Foundation', state: 'merged', ready: true, dependsOn: [], prs: [], path: 'p', anchor: 'a' },
          { ref: 'release-24/3', plan: 'release-24', title: 'Search', state: 'in progress', ready: true, dependsOn: [], prs: [], path: 'p', anchor: 'b' },
          { ref: 'saved-views/1', plan: 'saved-views', title: 'Presets', state: 'authorized', ready: true, dependsOn: [], prs: [], path: 'p', anchor: 'c' },
        ],
        graph: { columns: [], edges: [], cycles: [], independent: [] },
        problems: [],
      },
      tasks: [],
    }],
    pools: [],
  };

  const controller = mountWorkView(root, snapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: stubSlice4,
    panels: {
      timeline: { ready: true, mountPanel: (_c, _s, host) => { capturedHost = host; return { update() {}, destroy() {} }; } },
      insights: { ready: false, mountPanel: () => ({ update() {}, destroy() {} }) },
      settings: { ready: false, mountPanel: () => ({ update() {}, destroy() {} }) },
    },
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  // Switch to Timeline to grab host, then narrow planFilter to release-24.
  findAll(root, '.seg')[0].children.find(b => b.textContent === 'Timeline').click();
  capturedHost.shell.setPlanFilter('release-24');
  assert.equal(controller.getState().planFilter, 'release-24');

  // Jump to saved-views/1 -> planFilter switches from release-24 to saved-views.
  capturedHost.shell.selectSlice('saved-views/1');
  assert.equal(controller.getState().planFilter, 'saved-views');
  assert.equal(controller.getState().selectedSliceRef, 'saved-views/1');
  assert.deepEqual(seenSelects[seenSelects.length - 1], ['saved-views/1', true]);

  // Jump to merged release-24/0 -> switches planFilter to release-24 and reveals merged (openOnly=false).
  capturedHost.shell.selectSlice('release-24/0');
  assert.equal(controller.getState().planFilter, 'release-24');
  const scopeChips = findAll(root, '.chip');
  const includeMergedChip = scopeChips.find(c => c.textContent === 'Include merged');
  assert.equal(includeMergedChip.getAttribute('aria-pressed'), 'true');

  controller.destroy();
});

test('legacy slice-view filters by Plan and Open only and skips re-mount on structurally identical polls', () => {
  const { doc } = createMockDom();
  const root = doc.createElement('main');
  const mountHistory = [];

  const legacyMount = (_el, slices) => {
    mountHistory.push(slices);
    return { select() { return true; } };
  };

  const baseSnapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: {
        plans: [
          { name: 'release-24', title: 'Release 2.4' },
          { name: 'saved-views', title: 'Saved views' },
        ],
        slices: [
          { ref: 'release-24/1', plan: 'release-24', title: 'Merged one', state: 'merged', ready: true, dependsOn: [], prs: [], path: 'p', anchor: 'a' },
          { ref: 'release-24/2', plan: 'release-24', title: 'Open one', state: 'in progress', ready: true, dependsOn: [{ target: 'release-24/1', resolved: true }], prs: [], path: 'p', anchor: 'b' },
          { ref: 'saved-views/1', plan: 'saved-views', title: 'Saved one', state: 'authorized', ready: true, dependsOn: [], prs: [], path: 'p', anchor: 'c' },
        ],
        graph: {
          columns: [['release-24/1'], ['release-24/2']],
          edges: [{ from: 'release-24/1', to: 'release-24/2', resolved: true }],
          cycles: [],
          independent: ['saved-views/1'],
        },
        problems: [],
      },
      tasks: [],
    }],
    pools: [],
  };

  // Pure helper checks: Open only drops merged slice and neutralizes dangling dependsOn/edges safely.
  const filtered = filterSlicesSnapshot(baseSnapshot.projects[0].slices, { planFilter: 'release-24', openOnly: true });
  assert.deepEqual(filtered.slices.map(s => s.ref), ['release-24/2']);
  assert.equal(filtered.slices[0].dependsOn[0].target, null);
  assert.deepEqual(filtered.graph.edges, []);
  assert.deepEqual(filtered.graph.columns, [['release-24/2']]);

  const controller = mountWorkView(root, baseSnapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: legacyMount,
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  // Initial mount detects legacy (no update) and renders Open-only filtered copy.
  const initialMountCount = mountHistory.length;
  assert.deepEqual(mountHistory[mountHistory.length - 1].slices.map(s => s.ref), ['release-24/2', 'saved-views/1']);

  // Two deep-cloned identical polls must NOT re-mount legacy slice-view.js.
  controller.update(structuredClone(baseSnapshot));
  controller.update(structuredClone(baseSnapshot));
  assert.equal(mountHistory.length, initialMountCount, 'identical polls must not re-mount legacy slice-view');

  controller.destroy();
});

test('non-network API errors (400, 500, 403) update refresh pill, clear invalid projectId on 400, and keep polling on transient errors', async () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const queue = [
    { ok: false, status: 400, json: async () => ({ error: 'Invalid or unregistered project ID.' }), headers: new Map() },
    { ok: false, status: 500, json: async () => ({ error: 'Internal failure.' }), headers: new Map() },
    { ok: false, status: 403, json: async () => ({ error: 'Session authentication required.' }), headers: new Map() },
  ];
  const requestedUrls = [];
  const client = createApiClient({
    readCsrf: () => 'csrf-token',
    fetch: async url => {
      requestedUrls.push(url);
      return queue.shift();
    },
  });

  const snapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{ id: 'atlas', name: 'Atlas', tasks: [] }],
    pools: [],
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'list' },
  };

  const controller = mountWorkView(root, snapshot, {
    projectId: 'atlas',
    document: doc,
    apiClient: client,
  });

  // 400 for invalid ?project=atlas clears projectId to null and updates pill with error state.
  await controller.refresh({ background: true });
  assert.equal(requestedUrls[0], '/api/snapshot?project=atlas');
  assert.equal(controller.getState().projectId, null);
  assert.match(findAll(root, '.live-pill')[0].textContent, /Refresh error · Auto 60s/);

  // Next poll requests /api/snapshot without ?project= and handles 500 cleanly.
  await controller.refresh({ background: true });
  assert.equal(requestedUrls[1], '/api/snapshot');
  assert.match(findAll(root, '.live-pill')[0].textContent, /Refresh error · Auto 60s/);

  // 403 marks session expired.
  await controller.refresh({ background: true });
  assert.match(findAll(root, '.live-pill')[0].textContent, /Session expired/);

  controller.destroy();
});

test('in-flight background poll does not revert applyUiPrefs and explicit host.api.refresh() queues and runs', async () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  let resolveBgPoll;
  let fetchCount = 0;
  const fetchCalls = [];
  let capturedHost = null;

  const oldSnap = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{ id: 'atlas', name: 'Atlas', tasks: [] }],
    pools: [],
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'list' },
    uiPrefsRevision: 'rev-old',
  };
  const newSnap = {
    observedAt: '2026-12-16T12:01:00Z',
    projects: [{ id: 'atlas', name: 'Atlas', tasks: [] }],
    pools: [],
    uiPrefs: { refreshIntervalSec: 30, timeZoneMode: 'utc', defaultOpenOnly: false, defaultView: 'list' },
    uiPrefsRevision: 'rev-new',
  };

  const client = createApiClient({
    readCsrf: () => 'csrf-1',
    fetch: async (url, init) => {
      fetchCount += 1;
      fetchCalls.push({ url, background: init.headers['X-Upshot-Poll'] === '1' });
      if (fetchCount === 1) {
        return new Promise(done => {
          resolveBgPoll = () => done({
            ok: true,
            status: 200,
            headers: new Map([['X-Upshot-CSRF', 'csrf-1']]),
            json: async () => oldSnap,
          });
        });
      }
      return {
        ok: true,
        status: 200,
        headers: new Map([['X-Upshot-CSRF', 'csrf-2']]),
        json: async () => newSnap,
      };
    },
  });

  const controller = mountWorkView(root, oldSnap, {
    projectId: 'atlas',
    document: doc,
    panels: {
      timeline: { ready: true, mountPanel: () => ({ update() {}, destroy() {} }) },
      insights: { ready: false, mountPanel: () => ({ update() {}, destroy() {} }) },
      settings: { ready: true, mountPanel: (_c, _s, host) => { capturedHost = host; return { update() {}, destroy() {} }; } },
    },
    apiClient: client,
  });

  // Open Settings panel to get host.
  findAll(root, '.icon-tab').find(b => b.textContent.includes('Settings')).click();
  assert.ok(capturedHost);

  // Start background poll #1 and hold it open.
  const bgPromise = controller.refresh({ background: true });
  assert.equal(fetchCount, 1);

  // While background poll is in flight, Settings calls applyUiPrefs + host.api.refresh().
  capturedHost.shell.applyUiPrefs({ refreshIntervalSec: 30, timeZoneMode: 'utc', defaultOpenOnly: false });
  const explicitPromise = capturedHost.api.refresh();

  // Resolve stale background poll with OLD uiPrefs.
  resolveBgPoll();
  const bgResult = await bgPromise;
  assert.equal(bgResult.stale, true, 'stale background poll must be ignored');

  // Queued explicit refresh runs immediately and resolves with fresh snapshot.
  const explicitResult = await explicitPromise;
  assert.equal(explicitResult.ok, true);
  assert.equal(fetchCount, 2);
  assert.deepEqual(fetchCalls, [
    { url: '/api/snapshot?project=atlas', background: true },
    { url: '/api/snapshot?project=atlas', background: false },
  ]);
  assert.equal(controller.getState().uiPrefs.refreshIntervalSec, 30);
  assert.equal(controller.getState().uiPrefs.defaultOpenOnly, false);
  assert.equal(controller.getState().snapshot.uiPrefsRevision, 'rev-new');

  controller.destroy();
});

test('static security ban: no dashboard JS file uses DOM HTML sinks, eval, or inline style attributes', () => {
  const forbidden = [
    ['innerHTML', /\binnerHTML\b/],
    ['outerHTML', /\bouterHTML\b/],
    ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
    ['document.write', /\bdocument\s*\.\s*write\b/],
    ['eval(', /\beval\s*\(/],
    ['new Function', /\bnew\s+Function\b/],
    ["setAttribute('style'", /setAttribute\s*\(\s*'style'/],
    ['setAttribute("style"', /setAttribute\s*\(\s*"style"/],
    ['quoted style attribute map key', /['"]style['"]\s*:/],
    ['inline style object literal key', /(?:\{|,)\s*style\s*:\s*['"`]/],
    ['<style', /<style\b/i],
  ];
  const jsFiles = readdirSync(dashboardAssetsDir).filter(name => name.endsWith('.js')).sort();
  assert.ok(jsFiles.length >= 6, `expected dashboard JS files, found: ${jsFiles.join(', ')}`);
  assert.ok(jsFiles.includes('timeline-overlays.js'), 'timeline-overlays.js must be included in static CSP/DOM-sink scan');
  for (const name of jsFiles) {
    const source = readFileSync(new URL(`../assets/work-dashboard/${name}`, import.meta.url), 'utf8');
    for (const [label, pattern] of forbidden) {
      assert.doesNotMatch(source, pattern, `${name} must not contain forbidden sink/CSP pattern: ${label}`);
    }
  }
});

test('mobile inspector sheet opens on slice/task tap and closes on button, backdrop, Escape, and surface change, and coverage popover dismisses cleanly', () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  let capturedSliceOpts = null;

  const snapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: {
        plans: [{ name: 'release-24', title: 'Release 2.4' }],
        slices: [{ ref: 'release-24/1', plan: 'release-24', title: 'First slice', state: 'in progress', ready: true, dependsOn: [], prs: [], path: 'p', anchor: 'a' }],
      },
      tasks: [{
        id: 't1', title: 'Build mobile sheet', status: 'started', active: true,
        model: 'gemini-4-neon', role: 'Implementation', sliceRef: 'release-24/1',
      }],
      sources: { plans: 'available', assignments: 'available', assignmentsObservedAt: '2026-12-16T12:00:00Z' },
    }],
    pools: [],
  };

  const controller = mountWorkView(root, snapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: (_el, _snap, opts) => {
      capturedSliceOpts = opts;
      return { update() {}, select() {}, setView() {}, renderInspector() {} };
    },
    panels: {
      timeline: { ready: true, mountPanel: () => ({ update() {}, destroy() {} }) },
      insights: { ready: true, mountPanel: () => ({ update() {}, destroy() {} }) },
      settings: { ready: true, mountPanel: () => ({ update() {}, destroy() {} }) },
    },
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  const sheet = findAll(root, '.inspector-sheet')[0];
  const backdrop = findAll(root, '.inspector-backdrop')[0];
  const closeBtn = findAll(root, '.insp-close-btn')[0];
  assert.ok(sheet && backdrop && closeBtn);
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false, 'sheet starts closed on mobile');

  // Tapping an active task pill opens the mobile inspector sheet.
  findAll(root, '.t-pill')[0].click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  assert.equal(backdrop.classList.contains('mobile-inspector-open'), true);
  assert.equal(findAll(root, '.inspector-sheet-title')[0].textContent, 'Task routing');

  // Background poll preserves open mobile inspector sheet.
  controller.update(structuredClone(snapshot));
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);

  // Close button dismisses the sheet.
  closeBtn.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Selecting a slice opens the sheet with Slice details title; backdrop dismisses it.
  capturedSliceOpts.onSelect('release-24/1');
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  assert.equal(findAll(root, '.inspector-sheet-title')[0].textContent, 'Slice details');
  backdrop.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Opening coverage popover -> Escape closes coverage first without hiding an open inspector sheet; second Escape closes sheet.
  capturedSliceOpts.onSelect('release-24/1');
  findAll(root, '.cov-pill')[0].click();
  assert.equal(findAll(root, '.cov-popover')[0].hidden, false);
  doc.trigger('keydown', { key: 'Escape' });
  assert.equal(findAll(root, '.cov-popover')[0].hidden, true);
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  doc.trigger('keydown', { key: 'Escape' });
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Coverage popover also closes via its close button and outside clicks.
  findAll(root, '.cov-pill')[0].click();
  assert.equal(findAll(root, '.cov-popover')[0].hidden, false);
  findAll(root, '.cov-close-btn')[0].click();
  assert.equal(findAll(root, '.cov-popover')[0].hidden, true);

  findAll(root, '.cov-pill')[0].click();
  assert.equal(findAll(root, '.cov-popover')[0].hidden, false);
  doc.trigger('click', { target: findAll(root, '.main-pane')[0] });
  assert.equal(findAll(root, '.cov-popover')[0].hidden, true);

  // Switching to Insights hides and resets the mobile inspector sheet.
  capturedSliceOpts.onSelect('release-24/1');
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  findAll(root, '.icon-tab').find(b => b.textContent.includes('Insights')).click();
  assert.equal(sheet.hidden, true);
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  controller.destroy();
});

test('work.html and work-view.css enforce mobile viewport, iOS zoom guards, popover containment, and reduced motion', () => {
  const html = readFileSync(new URL('../assets/work-dashboard/work.html', import.meta.url), 'utf8');
  assert.match(html, /viewport-fit=cover/);

  const css = readFileSync(new URL('../assets/work-dashboard/work-view.css', import.meta.url), 'utf8');
  assert.match(css, /overflow-x:\s*clip/);
  assert.match(css, /min-height:\s*100dvh/);
  assert.match(css, /touch-action:\s*manipulation/);
  assert.match(css, /\.inspector-sheet\.mobile-inspector-open/);
  assert.match(css, /\.topbar \.sel-wrap select\s*\{[^}]*font-size:\s*16px/);
  assert.match(css, /\.live-select\s*\{[^}]*font-size:\s*16px/);
  assert.match(css, /\.cov-popover\s*\{[^}]*left:\s*10px;[^}]*right:\s*10px/);
  assert.match(css, /\.active-pills\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

function runGit(cwd, args, { input, env } = {}) {
  const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  return execFileSync('git', ['-C', cwd, ...args], {
    env: {
      ...cleanEnv,
      GIT_AUTHOR_NAME: 'Test User',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test User',
      GIT_COMMITTER_EMAIL: 'test@example.com',
      GIT_TERMINAL_PROMPT: '0',
      ...env,
    },
    input,
    encoding: 'utf8',
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
}

function writePlanTree(root, plans, { crlf = false } = {}) {
  const nl = crlf ? '\r\n' : '\n';
  mkdirSync(join(root, 'docs', 'plans'), { recursive: true });
  const rows = plans.map(({ slug, title }) => `| [${title}](plans/${slug}.md) | active |`).join(nl);
  const index = [
    '# Planning index',
    '',
    '| Plan | Status |',
    '| --- | --- |',
    rows,
    '',
  ].join(nl);
  writeFileSync(join(root, 'docs', 'plans.md'), index, 'utf8');
  for (const plan of plans) {
    const body = [
      `# ${plan.title}`,
      '',
      '**Status:** active',
      '',
      `### Slice 1: ${plan.sliceTitle}`,
      '',
      `- **Status:** ${plan.sliceStatus ?? 'proposed'}`,
      '',
      plan.extraBody ?? '**Outcome** Plan slice outcome.',
      '',
    ].join(nl);
    writeFileSync(join(root, 'docs', 'plans', `${plan.slug}.md`), body, 'utf8');
  }
}

function makeTempDir(t, prefix = 'upshot-plan-source-') {
  const dir = realpathSync.native(mkdtempSync(join(tempRoot(), prefix)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function initRemoteAndClone(t, { defaultBranch = 'main', partial = false } = {}) {
  const scratch = makeTempDir(t);
  const bare = join(scratch, 'origin.git');
  const seed = join(scratch, 'seed');
  const clone = join(scratch, 'clone');
  mkdirSync(bare);
  mkdirSync(seed);
  runGit(bare, ['init', '--bare', '-b', defaultBranch]);
  if (partial) {
    runGit(bare, ['config', 'uploadpack.allowFilter', 'true']);
    runGit(bare, ['config', 'uploadpack.allowAnySHA1InWant', 'true']);
  }
  runGit(seed, ['init', '-b', defaultBranch]);
  writePlanTree(seed, [{ slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' }]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'chore: initial plans']);
  runGit(seed, ['remote', 'add', 'origin', bare]);
  runGit(seed, ['push', '-u', 'origin', defaultBranch]);

  const cloneUrl = partial ? pathToFileURL(bare).href : bare;
  const cloneArgs = partial
    ? ['clone', '--filter=blob:none', cloneUrl, clone]
    : ['clone', cloneUrl, clone];
  runGit(scratch, cloneArgs);

  return {
    scratch,
    bare,
    seed: realpathSync.native(seed),
    clone: realpathSync.native(clone),
  };
}

test('clean default checkout behind origin/main reads fresh plans from local Git ref via linked worktree without touching .git/index', (t) => {
  const { scratch, clone } = initRemoteAndClone(t);
  const worktree = join(scratch, 'wt-build');
  runGit(clone, ['worktree', 'add', '-b', 'wt-feature', worktree, 'origin/main']);
  writePlanTree(worktree, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice', sliceStatus: 'merged in #10' },
    {
      slug: 'beta',
      title: 'Beta — freshness · ✓',
      sliceTitle: 'Fresh remote slice — UTF-8',
      sliceStatus: 'in progress',
      extraBody: '**Outcome** Fresh plan with UTF-8 — ✓ and CRLF.',
    },
  ], { crlf: true });
  runGit(worktree, ['add', '.']);
  runGit(worktree, ['commit', '-m', 'feat: add beta plan']);
  runGit(worktree, ['push', 'origin', 'HEAD:main']);

  // Touch an unchanged tracked plan file to bump mtime before snapshot; .git/index must stay byte-identical.
  const indexPath = join(clone, '.git', 'index');
  const indexBefore = readFileSync(indexPath);
  const future = new Date(Date.now() + 120_000);
  utimesSync(join(clone, 'docs', 'plans.md'), future, future);

  const now = Date.parse('2026-12-17T12:00:00Z');
  const snapshot = buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, now);
  const project = snapshot.projects[0];

  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, undefined);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md', 'beta.md']);
  assert.equal(project.slices.plans[1].title, 'Beta — freshness · ✓');
  assert.equal(project.slices.slices.find(s => s.ref === 'beta/1').title, 'Fresh remote slice — UTF-8');
  assert.equal(project.progress.completed, 1);
  assert.equal(project.progress.inProgress, 1);
  assert.deepEqual(readFileSync(indexPath), indexBefore, '.git/index must remain byte-identical');
});

test('partial clone with missing remote plan blob runs no lazy fetch and falls back to working tree', (t) => {
  const { seed, clone } = initRemoteAndClone(t, { partial: true });
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'remote-only', title: 'Remote only plan', sliceTitle: 'Missing blob slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: remote-only plan']);
  runGit(seed, ['push', 'origin', 'main']);

  // Fetch metadata (commits/trees) into the partial clone without fetching the new blob.
  runGit(clone, ['fetch', 'origin']);
  const missingBlobOid = runGit(clone, ['rev-parse', 'origin/main:docs/plans/remote-only.md']).trim();
  assert.throws(
    () => runGit(clone, ['cat-file', '-e', missingBlobOid], { env: { GIT_NO_LAZY_FETCH: '1' } }),
    'blob should start missing in partial clone',
  );

  const snapshot = buildDashboardSnapshot([{ id: 'p1', name: 'Partial', path: clone }], null, undefined, Date.now());
  const project = snapshot.projects[0];

  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md']);
  assert.throws(
    () => runGit(clone, ['cat-file', '-e', missingBlobOid], { env: { GIT_NO_LAZY_FETCH: '1' } }),
    'snapshot must not lazy-fetch missing blob',
  );
});

test('dirty plans, untracked draft with status.showUntrackedFiles=no, ahead, detached HEAD, and non-default branch keep working tree', (t) => {
  const { seed, clone } = initRemoteAndClone(t);
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'beta', title: 'Beta plan', sliceTitle: 'Remote slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: add beta']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  // 1. Dirty docs/plans.md keeps working tree.
  const originalIndex = readFileSync(join(clone, 'docs', 'plans.md'), 'utf8');
  writeFileSync(join(clone, 'docs', 'plans.md'), originalIndex + '\n', 'utf8');
  let project = buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md']);
  writeFileSync(join(clone, 'docs', 'plans.md'), originalIndex, 'utf8');

  // 2. Untracked docs/plans/draft.md even when status.showUntrackedFiles=no keeps working tree.
  runGit(clone, ['config', 'status.showUntrackedFiles', 'no']);
  const draftPath = join(clone, 'docs', 'plans', 'draft.md');
  writeFileSync(draftPath, '# Draft\n\n**Status:** proposed\n\n### Slice 1: Draft slice\n\n- **Status:** proposed\n', 'utf8');
  project = buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.ok(project.slices.plans.some(plan => plan.name === 'draft.md'));
  rmSync(draftPath);
  runGit(clone, ['config', '--unset', 'status.showUntrackedFiles']);

  // 3. Non-default branch behind origin/main keeps working tree.
  runGit(clone, ['checkout', '-b', 'topic']);
  project = buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md']);

  // 4. Detached HEAD behind origin/main keeps working tree.
  runGit(clone, ['checkout', '--detach', 'HEAD']);
  project = buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');

  // 5. Ahead > 0 on main keeps working tree.
  runGit(clone, ['checkout', 'main']);
  writeFileSync(join(clone, 'local.txt'), 'local commit\n', 'utf8');
  runGit(clone, ['add', 'local.txt']);
  runGit(clone, ['commit', '-m', 'chore: local commit']);
  project = buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md']);
});

test('default-branch resolution handles unset origin/HEAD on feature and stale origin/HEAD -> origin/master on main', (t) => {
  // Case A: origin/HEAD unset, clean feature branch behind origin/feature keeps working tree with no behind metadata.
  const envA = initRemoteAndClone(t);
  runGit(envA.seed, ['checkout', '-b', 'feature']);
  runGit(envA.seed, ['push', '-u', 'origin', 'feature']);
  runGit(envA.clone, ['fetch', 'origin']);
  runGit(envA.clone, ['checkout', '-b', 'feature', '--track', 'origin/feature']);
  writePlanTree(envA.seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'feature-plan', title: 'Feature plan', sliceTitle: 'Feature slice' },
  ]);
  runGit(envA.seed, ['add', '.']);
  runGit(envA.seed, ['commit', '-m', 'feat: feature plan']);
  runGit(envA.seed, ['push', 'origin', 'feature']);
  runGit(envA.clone, ['fetch', 'origin']);
  runGit(envA.clone, ['symbolic-ref', '-d', 'refs/remotes/origin/HEAD']);

  let project = buildDashboardSnapshot([{ id: 'a', name: 'A', path: envA.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, undefined);
  assert.equal(project.sources.plansBehindRef, undefined);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md']);

  // Case B: stale origin/HEAD -> origin/master while on main behind origin/main resolves origin/main.
  const envB = initRemoteAndClone(t, { defaultBranch: 'master' });
  runGit(envB.seed, ['checkout', '-b', 'main']);
  runGit(envB.seed, ['push', '-u', 'origin', 'main']);
  runGit(envB.clone, ['fetch', 'origin']);
  runGit(envB.clone, ['checkout', '-b', 'main', '--track', 'origin/main']);
  // Advance origin/main while origin/HEAD still points to stale origin/master.
  writePlanTree(envB.seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'renamed', title: 'Renamed default plan', sliceTitle: 'Main branch slice' },
  ]);
  runGit(envB.seed, ['add', '.']);
  runGit(envB.seed, ['commit', '-m', 'feat: plan on renamed main']);
  runGit(envB.seed, ['push', 'origin', 'main']);
  runGit(envB.clone, ['fetch', 'origin']);
  assert.equal(
    runGit(envB.clone, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']).trim(),
    'refs/remotes/origin/master',
  );

  project = buildDashboardSnapshot([{ id: 'b', name: 'B', path: envB.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, undefined);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md', 'renamed.md']);

  // Case C: dangling origin/HEAD while on main behind origin/main ignores dangling ref and resolves origin/main.
  runGit(envB.clone, ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/does-not-exist']);
  project = buildDashboardSnapshot([{ id: 'c', name: 'C', path: envB.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md', 'renamed.md']);
});

test('remote plans exceeding 1 MiB load completely without ENOBUFS', (t) => {
  const { seed, clone } = initRemoteAndClone(t);
  const largeParagraph = 'A'.repeat(4096);
  const largeBody = Array.from({ length: 300 }, (_, i) => `Paragraph ${i}: ${largeParagraph}`).join('\n\n');
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'large', title: 'Large remote plan', sliceTitle: 'Big payload slice', extraBody: `**Outcome** Large plan.\n\n${largeBody}` },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: add >1 MiB plan']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  const project = buildDashboardSnapshot([{ id: 'big', name: 'Big', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md', 'large.md']);
  assert.equal(project.slices.slices.find(s => s.ref === 'large/1').title, 'Big payload slice');
});

test('remote ref refuses 120000 symlink and 160000 gitlink, and reports missing docs/plans.md with plansRef', (t) => {
  // 1. Symlink (120000) in docs/plans/ on remote ref refuses the tree.
  const envSym = initRemoteAndClone(t);
  const targetOid = runGit(envSym.seed, ['hash-object', '-w', '--stdin'], { input: '/etc/passwd' }).trim();
  runGit(envSym.seed, ['update-index', '--add', '--cacheinfo', `120000,${targetOid},docs/plans/escape.md`]);
  runGit(envSym.seed, ['commit', '-m', 'test: add symlink plan']);
  runGit(envSym.seed, ['push', 'origin', 'main']);
  runGit(envSym.clone, ['fetch', 'origin']);

  let project = buildDashboardSnapshot([{ id: 's', name: 'Sym', path: envSym.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.slices, null);
  assert.equal(project.sources.plans, 'unavailable');
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, undefined);
  assert.equal(project.sources.plansBehindRef, undefined);

  // 2. Gitlink (160000) in docs/plans/ on remote ref refuses the tree.
  const envLink = initRemoteAndClone(t);
  const headOid = runGit(envLink.seed, ['rev-parse', 'HEAD']).trim();
  runGit(envLink.seed, ['update-index', '--add', '--cacheinfo', `160000,${headOid},docs/plans/sub.md`]);
  runGit(envLink.seed, ['commit', '-m', 'test: add gitlink plan']);
  runGit(envLink.seed, ['push', 'origin', 'main']);
  runGit(envLink.clone, ['fetch', 'origin']);

  project = buildDashboardSnapshot([{ id: 'g', name: 'Gitlink', path: envLink.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.slices, null);
  assert.equal(project.sources.plans, 'unavailable');
  assert.equal(project.sources.plansRef, undefined);

  // 3. Missing docs/plans.md on remote ref returns unavailable with plansRef and plansCheckoutBehind.
  const envMissing = initRemoteAndClone(t);
  runGit(envMissing.seed, ['rm', 'docs/plans.md']);
  runGit(envMissing.seed, ['commit', '-m', 'chore: remove planning index']);
  runGit(envMissing.seed, ['push', 'origin', 'main']);
  runGit(envMissing.clone, ['fetch', 'origin']);

  project = buildDashboardSnapshot([{ id: 'm', name: 'Missing', path: envMissing.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.slices, null);
  assert.equal(project.sources.plans, 'unavailable');
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, undefined);

  // 4. Symlink (120000) at docs/plans directory itself on remote ref refuses the tree without setting plansRef.
  const envDirSym = initRemoteAndClone(t);
  runGit(envDirSym.seed, ['rm', '-r', 'docs/plans']);
  const dirTargetOid = runGit(envDirSym.seed, ['hash-object', '-w', '--stdin'], { input: '../outside' }).trim();
  runGit(envDirSym.seed, ['update-index', '--add', '--cacheinfo', `120000,${dirTargetOid},docs/plans`]);
  runGit(envDirSym.seed, ['commit', '-m', 'test: symlink docs/plans dir']);
  runGit(envDirSym.seed, ['push', 'origin', 'main']);
  runGit(envDirSym.clone, ['fetch', 'origin']);

  project = buildDashboardSnapshot([{ id: 'ds', name: 'DirSym', path: envDirSym.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.slices, null);
  assert.equal(project.sources.plans, 'unavailable');
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, undefined);
  assert.equal(project.sources.plansBehindRef, undefined);
});

test('git status never invokes core.fsmonitor daemons/scripts or clean filters on touched plan files', (t) => {
  const { scratch, seed, clone } = initRemoteAndClone(t);
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'fresh', title: 'Fresh plan', sliceTitle: 'Fresh slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: add fresh plan']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  // 1. Built-in core.fsmonitor=true must not start fsmonitor--daemon or create .git/fsmonitor--daemon.
  runGit(clone, ['config', 'core.fsmonitor', 'true']);
  let project = buildDashboardSnapshot([{ id: 'fm1', name: 'FM1', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(existsSync(join(clone, '.git', 'fsmonitor--daemon')), false);

  // 2. External core.fsmonitor script and filter.<x>.clean script must not execute when a tracked plan is touched.
  const spyScript = join(scratch, 'spy.mjs');
  const fsMarker = join(scratch, 'fsmonitor-ran.txt');
  const filterMarker = join(scratch, 'filter-ran.txt');
  writeFileSync(spyScript, "import { writeFileSync } from 'node:fs'; writeFileSync(process.argv[2], 'ran');\n", 'utf8');
  const nodeExe = process.execPath.replace(/\\/g, '/');
  const scriptPosix = spyScript.replace(/\\/g, '/');
  runGit(clone, ['config', 'core.fsmonitor', `"${nodeExe}" "${scriptPosix}" "${fsMarker.replace(/\\/g, '/')}"`]);
  runGit(clone, ['config', 'filter.spy.clean', `"${nodeExe}" "${scriptPosix}" "${filterMarker.replace(/\\/g, '/')}"`]);
  runGit(clone, ['config', 'filter.spy.required', 'true']);
  mkdirSync(join(clone, '.git', 'info'), { recursive: true });
  writeFileSync(join(clone, '.git', 'info', 'attributes'), '*.md filter=spy\n', 'utf8');

  const future = new Date(Date.now() + 180_000);
  utimesSync(join(clone, 'docs', 'plans.md'), future, future);

  project = buildDashboardSnapshot([{ id: 'fm2', name: 'FM2', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(existsSync(fsMarker), false, 'core.fsmonitor script must not execute');
  assert.equal(existsSync(filterMarker), false, 'filter.spy.clean script must not execute');
});

test('ignored draft plans, skip-worktree, and assume-unchanged edits keep the working tree', (t) => {
  const { seed, clone } = initRemoteAndClone(t);
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'remote', title: 'Remote plan', sliceTitle: 'Remote slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: remote plan']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  // 1. Draft plan excluded via .git/info/exclude must keep the working tree.
  mkdirSync(join(clone, '.git', 'info'), { recursive: true });
  const excludePath = join(clone, '.git', 'info', 'exclude');
  writeFileSync(excludePath, 'docs/plans/excluded-draft.md\n', 'utf8');
  const draftPath = join(clone, 'docs', 'plans', 'excluded-draft.md');
  writeFileSync(draftPath, '# Excluded draft\n\n**Status:** proposed\n\n### Slice 1: Local draft\n\n- **Status:** proposed\n', 'utf8');
  let project = buildDashboardSnapshot([{ id: 'ig', name: 'Ignored', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.ok(project.slices.plans.some(plan => plan.name === 'excluded-draft.md'));
  rmSync(draftPath);
  writeFileSync(excludePath, '', 'utf8');

  // 2. Plan file marked --skip-worktree with local edit must keep the working tree.
  const planPath = join(clone, 'docs', 'plans', 'alpha.md');
  const originalPlan = readFileSync(planPath, 'utf8');
  runGit(clone, ['update-index', '--skip-worktree', 'docs/plans/alpha.md']);
  writeFileSync(planPath, originalPlan.replace('Initial slice', 'Local skip-worktree edit'), 'utf8');
  project = buildDashboardSnapshot([{ id: 'sw', name: 'SkipWT', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.equal(project.slices.slices.find(s => s.ref === 'alpha/1').title, 'Local skip-worktree edit');
  runGit(clone, ['update-index', '--no-skip-worktree', 'docs/plans/alpha.md']);
  writeFileSync(planPath, originalPlan, 'utf8');

  // 3. Plan file marked --assume-unchanged must keep the working tree.
  runGit(clone, ['update-index', '--assume-unchanged', 'docs/plans/alpha.md']);
  writeFileSync(planPath, originalPlan.replace('Initial slice', 'Local assume-unchanged edit'), 'utf8');
  project = buildDashboardSnapshot([{ id: 'au', name: 'AssumeUnch', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.equal(project.slices.slices.find(s => s.ref === 'alpha/1').title, 'Local assume-unchanged edit');
  runGit(clone, ['update-index', '--no-assume-unchanged', 'docs/plans/alpha.md']);
  writeFileSync(planPath, originalPlan, 'utf8');
});

test('stale origin/HEAD equal to origin/main after rename and forks tracking upstream/main both resolve origin/main', (t) => {
  // 1. Right after master -> main rename, origin/master == origin/main (same commit), local main is 1 behind.
  const envSame = initRemoteAndClone(t, { defaultBranch: 'master' });
  runGit(envSame.seed, ['checkout', '-b', 'main']);
  runGit(envSame.seed, ['push', '-u', 'origin', 'main']);
  runGit(envSame.clone, ['fetch', 'origin']);
  runGit(envSame.clone, ['checkout', '-b', 'main', '--track', 'origin/main']);
  // Advance BOTH master and main on origin to the same new commit while local main stays behind.
  writePlanTree(envSame.seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'same-commit', title: 'Same commit plan', sliceTitle: 'Post-rename slice' },
  ]);
  runGit(envSame.seed, ['add', '.']);
  runGit(envSame.seed, ['commit', '-m', 'feat: post-rename commit']);
  runGit(envSame.seed, ['push', 'origin', 'HEAD:main']);
  runGit(envSame.seed, ['push', 'origin', 'HEAD:master']);
  runGit(envSame.clone, ['fetch', 'origin']);
  assert.equal(
    runGit(envSame.clone, ['rev-parse', 'refs/remotes/origin/master']).trim(),
    runGit(envSame.clone, ['rev-parse', 'refs/remotes/origin/main']).trim(),
  );

  let project = buildDashboardSnapshot([{ id: 'eq', name: 'Eq', path: envSame.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md', 'same-commit.md']);

  // 2. Fork where local main tracks upstream/main while clean and behind origin/main (origin/HEAD set and unset).
  const envFork = initRemoteAndClone(t);
  const upstreamBare = join(envFork.scratch, 'upstream.git');
  mkdirSync(upstreamBare);
  runGit(upstreamBare, ['init', '--bare', '-b', 'main']);
  runGit(envFork.clone, ['remote', 'add', 'upstream', upstreamBare]);
  runGit(envFork.clone, ['push', '-u', 'upstream', 'main']);

  writePlanTree(envFork.seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'fork-plan', title: 'Fork plan', sliceTitle: 'Origin fork slice' },
  ]);
  runGit(envFork.seed, ['add', '.']);
  runGit(envFork.seed, ['commit', '-m', 'feat: advance origin/main']);
  runGit(envFork.seed, ['push', 'origin', 'main']);
  runGit(envFork.clone, ['fetch', 'origin']);
  assert.equal(runGit(envFork.clone, ['rev-parse', '--symbolic-full-name', '@{u}']).trim(), 'refs/remotes/upstream/main');

  // With origin/HEAD set:
  project = buildDashboardSnapshot([{ id: 'fk1', name: 'Fork1', path: envFork.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md', 'fork-plan.md']);

  // With origin/HEAD unset:
  runGit(envFork.clone, ['symbolic-ref', '-d', 'refs/remotes/origin/HEAD']);
  project = buildDashboardSnapshot([{ id: 'fk2', name: 'Fork2', path: envFork.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md', 'fork-plan.md']);
});

test('up-to-date, remote-less, and non-Git directories stay unchanged, GIT_* env vars are isolated, and sliceRef is strictly validated', (t) => {
  const now = Date.parse('2026-12-17T12:00:00Z');
  const { scratch, seed, clone } = initRemoteAndClone(t);

  // 1. Up-to-date clone omits all freshness fields.
  let project = buildDashboardSnapshot([{ id: 'up', name: 'Up', path: clone }], null, undefined, now).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(Object.hasOwn(project.sources, 'plansRef'), false);
  assert.equal(Object.hasOwn(project.sources, 'plansCheckoutBehind'), false);
  assert.equal(Object.hasOwn(project.sources, 'plansBehindRef'), false);

  // 2. Remote-less Git repo omits all freshness fields.
  const noRemote = join(scratch, 'no-remote');
  mkdirSync(noRemote);
  runGit(noRemote, ['init', '-b', 'main']);
  writePlanTree(noRemote, [{ slug: 'solo', title: 'Solo plan', sliceTitle: 'Solo slice' }]);
  runGit(noRemote, ['add', '.']);
  runGit(noRemote, ['commit', '-m', 'chore: solo']);
  project = buildDashboardSnapshot([{ id: 'nr', name: 'NoRemote', path: realpathSync.native(noRemote) }], null, undefined, now).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(Object.hasOwn(project.sources, 'plansRef'), false);
  assert.equal(Object.hasOwn(project.sources, 'plansCheckoutBehind'), false);
  assert.equal(Object.hasOwn(project.sources, 'plansBehindRef'), false);

  // 3. Non-Git directory falls back unchanged with no freshness fields.
  const nonGit = join(scratch, 'plain-dir');
  mkdirSync(nonGit);
  writePlanTree(nonGit, [{ slug: 'plain', title: 'Plain plan', sliceTitle: 'Plain slice' }]);
  project = buildDashboardSnapshot([{ id: 'ng', name: 'NonGit', path: realpathSync.native(nonGit) }], null, undefined, now).projects[0];
  assert.equal(project.sources.plans, 'available');
  assert.equal(Object.hasOwn(project.sources, 'plansRef'), false);
  assert.equal(Object.hasOwn(project.sources, 'plansCheckoutBehind'), false);
  assert.equal(Object.hasOwn(project.sources, 'plansBehindRef'), false);

  // 4. Inherited GIT_* env vars are stripped/isolated during remote-ref reads.
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'isolated', title: 'Isolated plan', sliceTitle: 'Isolated slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: isolated plan']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  const savedEnv = {
    GIT_DIR: process.env.GIT_DIR,
    GIT_WORK_TREE: process.env.GIT_WORK_TREE,
    GIT_INDEX_FILE: process.env.GIT_INDEX_FILE,
  };
  try {
    process.env.GIT_DIR = join(scratch, 'bogus.git');
    process.env.GIT_WORK_TREE = scratch;
    process.env.GIT_INDEX_FILE = join(scratch, 'bogus-index');
    project = buildDashboardSnapshot([{ id: 'iso', name: 'Iso', path: clone }], null, undefined, now).projects[0];
  } finally {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.deepEqual(project.slices.plans.map(plan => plan.name), ['alpha.md', 'isolated.md']);

  // 5. Strict sliceRef validation: preserves valid unloaded sliceRef, omits malformed/control-char strings.
  const evidence = {
    projects: [{
      id: 'ng',
      observedAt: now,
      assignments: [
        { id: 't-loaded', state: 'started', sliceRef: 'plain/1' },
        { id: 't-unloaded-valid', state: 'started', title: 'Valid unloaded', sliceRef: 'future-plan/2a' },
        { id: 't-malformed', state: 'started', title: 'Bad ref' },
        { id: 't-traversal', state: 'started', title: 'Traversal ref' },
      ],
      tasks: [
        { id: 't-malformed', title: 'Bad ref', sliceRef: 'not a ref\u0007' },
        { id: 't-traversal', title: 'Traversal ref', sliceRef: '../escape/1' },
      ],
    }],
  };
  const snap = buildDashboardSnapshot([{ id: 'ng', name: 'NonGit', path: realpathSync.native(nonGit) }], evidence, undefined, now);
  const byTitle = new Map(snap.projects[0].tasks.map(task => [task.title, task]));
  assert.equal(byTitle.get('Plain slice').sliceRef, 'plain/1');
  assert.equal(byTitle.get('Valid unloaded').sliceRef, 'future-plan/2a');
  assert.equal(byTitle.get('Bad ref').sliceRef, undefined);
  assert.equal(byTitle.get('Traversal ref').sliceRef, undefined);
});

test('docs/work-dashboard.md and PRIVACY.md except local read-only Git instead of claiming no external CLI', () => {
  for (const rel of ['../docs/work-dashboard.md', '../PRIVACY.md']) {
    const content = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(content, /\bno external CLIs?\b/i, `${rel} must not claim no external CLI unconditionally`);
    assert.match(content, /local read-only Git/i, `${rel} must document local read-only Git`);
    assert.match(content, /no other external CLI/i, `${rel} must state no other external CLI`);
  }
});

test('dashboard resolve maps roots, subdirectories, and linked worktrees without mutating registrations, and remove refuses worktree paths', async () => {
  const scratch = canonicalPath(mkdtempSync(join(tempRoot(), 'upshot-resolve-')));
  const prevHome = process.env.HOME;
  const prevUserProfile = process.env.USERPROFILE;
  try {
    const home = join(scratch, 'home');
    const mainRepo = join(scratch, 'repo-main');
    const mainSubdir = join(mainRepo, 'src', 'nested');
    const wtOne = join(scratch, 'wt-one');
    const wtOneSubdir = join(wtOne, 'src', 'nested');
    const wtTwo = join(scratch, 'wt-two');
    const otherRepo = join(scratch, 'repo-other');
    const nonGit = join(scratch, 'plain-dir');
    mkdirSync(home, { recursive: true });
    mkdirSync(mainRepo, { recursive: true });
    mkdirSync(otherRepo, { recursive: true });
    mkdirSync(nonGit, { recursive: true });

    const runGit = (cwd, args) => execFileSync('git', ['-C', cwd, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const initRepo = (dir) => {
      runGit(dir, ['init', '-b', 'main']);
      runGit(dir, ['config', 'user.email', 'test@example.com']);
      runGit(dir, ['config', 'user.name', 'Test User']);
      mkdirSync(join(dir, 'src', 'nested'), { recursive: true });
      writeFileSync(join(dir, 'src', 'nested', 'file.txt'), 'hello\n');
      runGit(dir, ['add', '.']);
      runGit(dir, ['commit', '-m', 'init']);
    };

    initRepo(mainRepo);
    initRepo(otherRepo);
    runGit(mainRepo, ['worktree', 'add', '-b', 'wt-1', wtOne]);
    runGit(mainRepo, ['worktree', 'add', '-b', 'wt-2', wtTwo]);

    const registry = openRegistry(home);
    const mainEntry = registry.register(mainRepo, 'Main Repo');

    // Registered repo root and subdirectory.
    assert.deepEqual(registry.resolve(mainRepo), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });
    assert.deepEqual(registry.resolve(mainSubdir), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });

    // Linked worktree root and subdirectory.
    assert.deepEqual(registry.resolve(wtOne), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });
    assert.deepEqual(registry.resolve(wtOneSubdir), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });

    // Unregistered repo and non-Git directory.
    assert.deepEqual(registry.resolve(otherRepo), {
      registered: false,
      ambiguous: false,
      project: null,
    });
    assert.deepEqual(registry.resolve(nonGit), {
      registered: false,
      ambiguous: false,
      project: null,
    });

    // dashboard remove refuses a linked worktree path.
    assert.throws(() => registry.remove(wtOne), /Project is not registered/);
    assert.deepEqual(registry.list(), [mainEntry]);

    // When both main root and one linked worktree are registered, exact root wins for each
    // and a third linked worktree reports ambiguous: true with matches.
    const wtEntry = registry.register(wtOne, 'WT One');
    assert.deepEqual(registry.resolve(mainSubdir), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });
    assert.deepEqual(registry.resolve(wtOneSubdir), {
      registered: true,
      ambiguous: false,
      project: wtEntry,
    });
    const ambiguous = registry.resolve(wtTwo);
    assert.equal(ambiguous.registered, false);
    assert.equal(ambiguous.ambiguous, true);
    assert.equal(ambiguous.project, null);
    assert.deepEqual(
      ambiguous.matches.map(m => m.id).sort(),
      [mainEntry.id, wtEntry.id].sort(),
    );

    // CLI subcommand `upshot dashboard resolve [PATH]` returns exit code 0 JSON without mutating registrations.
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    const res = await runDashboard(['resolve', wtTwo]);
    assert.equal(res.code, 0);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.registered, false);
    assert.equal(parsed.ambiguous, true);
    assert.equal(registry.list().length, 2);

    // Case 1: Stale inner registration inside an enclosing repo must not match outer repo.
    const outerRepo = join(scratch, 'outer-repo');
    const innerRepo = join(outerRepo, 'inner');
    mkdirSync(outerRepo, { recursive: true });
    initRepo(outerRepo);
    mkdirSync(innerRepo, { recursive: true });
    initRepo(innerRepo);
    const innerEntry = registry.register(innerRepo, 'Inner');
    rmSync(join(innerRepo, '.git'), { recursive: true, force: true });
    assert.deepEqual(registry.resolve(outerRepo), {
      registered: false,
      ambiguous: false,
      project: null,
    });
    registry.remove(innerEntry.id);

    // Case 2: Removed nested linked worktree leaving an empty dir must not cause ambiguity.
    registry.remove(wtEntry.id);
    const nestedWt = join(mainRepo, '.worktrees', 'x');
    runGit(mainRepo, ['worktree', 'add', '-b', 'wt-nested', nestedWt]);
    registry.register(nestedWt, 'Nested WT');
    runGit(mainRepo, ['worktree', 'remove', '--force', nestedWt]);
    mkdirSync(nestedWt, { recursive: true });
    assert.deepEqual(registry.resolve(wtTwo), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });
  } finally {
    if (prevHome === undefined) delete process.env.HOME;
    else process.env.HOME = prevHome;
    if (prevUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = prevUserProfile;
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('work-view.css hides standalone slice header when upshot-slices is on .shell-slice-host', () => {
  const css = readFileSync(join(dashboardAssetsDir, 'work-view.css'), 'utf8');
  assert.match(css, /\.shell-slice-host\.upshot-slices\s*>\s*\.header\b[\s\S]*?display:\s*none;/);
});

test('linkedWorktreeKey classifies linked worktrees via gitDir !== gitCommonDir even when a linked worktree root is registered', () => {
  const scratch = canonicalPath(mkdtempSync(join(tempRoot(), 'upshot-wt-key-')));
  try {
    const home = join(scratch, 'home');
    const mainRepo = join(scratch, 'repo-main');
    const wtOne = join(scratch, 'wt-one');
    const wtOneSub = join(wtOne, 'sub');
    const otherRepo = join(scratch, 'repo-other');
    const otherWt = join(scratch, 'wt-other');
    mkdirSync(home, { recursive: true });
    mkdirSync(mainRepo, { recursive: true });
    mkdirSync(otherRepo, { recursive: true });

    const runGit = (cwd, args) => execFileSync('git', ['-C', cwd, ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    });
    for (const dir of [mainRepo, otherRepo]) {
      runGit(dir, ['init', '-b', 'main']);
      runGit(dir, ['config', 'user.email', 'test@example.com']);
      runGit(dir, ['config', 'user.name', 'Test User']);
      mkdirSync(join(dir, 'sub'), { recursive: true });
      writeFileSync(join(dir, 'sub', 'file.txt'), 'ok\n');
      runGit(dir, ['add', '.']);
      runGit(dir, ['commit', '-m', 'init']);
    }
    runGit(mainRepo, ['worktree', 'add', '-b', 'wt-1', wtOne]);
    runGit(otherRepo, ['worktree', 'add', '-b', 'other-1', otherWt]);

    const registry = openRegistry(home);
    // Register ONLY the linked worktree root itself (not the primary checkout).
    const wtEntry = registry.register(wtOne, 'Linked Root');
    const expectedWtKey = createHash('sha256').update(canonicalPath(wtOne)).digest('hex');

    // Registered linked worktree and its subdirectory return sha256(canonicalTop).
    assert.equal(registry.linkedWorktreeKey(wtOne, wtEntry.id), expectedWtKey);
    assert.equal(registry.linkedWorktreeKey(wtOneSub, wtEntry.id), expectedWtKey);
    assert.equal(linkedWorktreeKey(wtOne, wtEntry.id, home), expectedWtKey);

    // Git's primary checkout returns undefined even though it is NOT the registered entry.path.
    assert.equal(registry.linkedWorktreeKey(mainRepo, wtEntry.id), undefined);

    // Different repository's linked worktree, unregistered ID, and UNC paths return undefined.
    assert.equal(registry.linkedWorktreeKey(otherWt, wtEntry.id), undefined);
    assert.equal(registry.linkedWorktreeKey(wtOne, 'unknown-project'), undefined);
    assert.equal(registry.linkedWorktreeKey('\\\\server\\share\\wt', wtEntry.id), undefined);
    assert.equal(linkedWorktreeKey('//server/share/wt', wtEntry.id, home), undefined);

    // registry.resolve() return shape remains exact.
    assert.deepEqual(Object.keys(registry.resolve(wtOne)).sort(), ['ambiguous', 'project', 'registered']);
    assert.deepEqual(registry.resolve(wtOne), { registered: true, ambiguous: false, project: wtEntry });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('snapshot deduplication, session projection, and incomplete-coverage enforcement follow Decision 5 and tier precedence', (t) => {
  const scratch = canonicalPath(mkdtempSync(join(tempRoot(), 'upshot-dedup-')));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const now = Date.parse('2026-12-18T12:00:00Z');
  const sha = text => createHash('sha256').update(text).digest('hex');
  const sBoundActive = sha('t3:bound-active');
  const sBoundDone = sha('t3:bound-done');
  const sBoundStale = sha('t3:bound-stale');
  const wtActive = sha('/wt/active');
  const wtT3 = sha('/wt/t3-only');
  const wtEnded = sha('/wt/ended');
  const wtSameTier = sha('/wt/same-tier');

  const entries = [
    { id: 'p-dedup', name: 'Dedup', path: scratch },
    { id: 'p-stale', name: 'Stale', path: scratch },
    { id: 'p-clean', name: 'Clean', path: scratch },
  ];

  const evidence = {
    projects: [
      {
        id: 'p-dedup',
        observedAt: now,
        assignmentsComplete: true,
        assignments: [
          // Tier 1 active+current with sBoundActive and wtActive: suppresses Tier 2 (sessionKey) and Tier 3 (worktreeKey).
          {
            id: 'upshot-1', state: 'started', observedAt: now - 1000, startedAt: now - 5000,
            sessionKey: sBoundActive, worktreeKey: wtActive, title: 'Planned slice 1',
          },
          {
            id: 't3-suppressed-active', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, startedAt: now - 4000, sessionKey: sBoundActive, title: 'T3 dup active',
          },
          {
            id: 'claude-suppressed-wt', state: 'started', kind: 'session', source: 'claude-hook',
            observedAt: now - 1000, startedAt: now - 4000, worktreeKey: wtActive, title: 'Claude dup wt',
          },
          {
            id: 'antigravity-suppressed-wt', state: 'started', kind: 'session', source: 'antigravity-hook',
            observedAt: now - 1000, startedAt: now - 4000, worktreeKey: wtActive, title: 'Antigravity dup wt',
          },
          {
            id: 'codex-suppressed-wt', state: 'started', kind: 'session', source: 'codex-hook',
            observedAt: now - 1000, startedAt: now - 4000, worktreeKey: wtActive, title: 'Codex dup wt',
          },
          // Tier 1 terminal (endedAt: now - 10_000) with sBoundDone and wtEnded:
          // suppresses overlapping Tier 2 (startedAt <= endedAt), allows newer Tier 2 (startedAt > endedAt),
          // and does NOT suppress Tier 3 sharing wtEnded (terminal never suppresses by worktreeKey).
          {
            id: 'upshot-done', state: 'completed', observedAt: now - 9000, startedAt: now - 20_000, endedAt: now - 10_000,
            sessionKey: sBoundDone, worktreeKey: wtEnded, title: 'Finished slice',
          },
          {
            id: 't3-suppressed-ended', state: 'completed', kind: 'session', source: 't3',
            observedAt: now - 10_000, startedAt: now - 15_000, endedAt: now - 10_000,
            sessionKey: sBoundDone, title: 'T3 old run',
          },
          {
            id: 't3-new-after-done', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, startedAt: now - 5000,
            sessionKey: sBoundDone, title: 'T3 new ad-hoc run',
          },
          {
            id: 'claude-after-ended-wt', state: 'started', kind: 'session', source: 'claude-hook',
            observedAt: now - 1000, startedAt: now - 5000,
            worktreeKey: wtEnded, title: 'Claude in reused wt',
          },
          // Tier 1 active+stale does NOT suppress fresh Tier 2.
          {
            id: 'upshot-stale', state: 'started', observedAt: now - 3_600_000, startedAt: now - 4_000_000,
            sessionKey: sBoundStale, title: 'Stale slice',
          },
          {
            id: 't3-fresh-vs-stale', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 500, startedAt: now - 2000,
            sessionKey: sBoundStale, title: 'T3 fresh vs stale',
          },
          // Tier 2 active+current on wtT3 suppresses Tier 3 on wtT3.
          {
            id: 't3-wt-owner', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, worktreeKey: wtT3, title: 'T3 wt owner',
          },
          {
            id: 'claude-suppressed-by-t3', state: 'started', kind: 'session', source: 'claude-hook',
            observedAt: now - 1000, worktreeKey: wtT3, title: 'Claude dup under T3',
          },
          {
            id: 'antigravity-suppressed-by-t3', state: 'started', kind: 'session', source: 'antigravity-hook',
            observedAt: now - 1000, worktreeKey: wtT3, title: 'Antigravity dup under T3',
          },
          {
            id: 'codex-suppressed-by-t3', state: 'started', kind: 'session', source: 'codex-hook',
            observedAt: now - 1000, worktreeKey: wtT3, title: 'Codex dup under T3',
          },
          // Same-tier records sharing wtSameTier are NEVER suppressed, and primary checkout (no worktreeKey) never suppresses.
          {
            id: 't3-same-a', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, worktreeKey: wtSameTier, title: 'T3 same A',
          },
          {
            id: 't3-same-b', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, worktreeKey: wtSameTier, title: 'T3 same B',
          },
          {
            id: 't3-primary', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, title: 'T3 primary',
          },
          {
            id: 'claude-primary', state: 'started', kind: 'session', source: 'claude-hook',
            observedAt: now - 1000, title: 'Claude primary',
          },
          {
            id: 'antigravity-primary', state: 'started', kind: 'session', source: 'antigravity-hook',
            harness: 'antigravity', sessionKey: 'a'.repeat(64), worktreeKey: 'c'.repeat(64), sequence: 1,
            observedAt: now - 1000, title: 'Antigravity primary',
          },
          {
            id: 'codex-primary', state: 'started', kind: 'session', source: 'codex-hook',
            harness: 'codex', sessionKey: 'b'.repeat(64), worktreeKey: 'c'.repeat(64), sequence: 2,
            observedAt: now - 1000, title: 'Codex primary',
          },
          // Second Tier 1 sharing wtActive is NEVER suppressed.
          {
            id: 'upshot-2', state: 'started', kind: 'review', observedAt: now - 1000,
            worktreeKey: wtActive, title: 'Review in same wt',
          },
          // Tier 4 session with no allowlisted source.
          {
            id: 'other-sess', state: 'started', kind: 'session', source: 'disallowed',
            observedAt: now - 1000, title: 'Other session',
          },
        ],
      },
      {
        id: 'p-stale',
        observedAt: now - 3_600_000,
        assignments: [{ id: 's-stale', state: 'started', kind: 'session', source: 't3', title: 'Old session' }],
      },
      {
        id: 'p-clean',
        observedAt: now,
        assignments: [{ id: 'u-clean', state: 'started', title: 'Clean Upshot task' }],
      },
    ],
  };

  const snap = buildDashboardSnapshot(entries, evidence, undefined, now);
  const dedupProj = snap.projects.find(p => p.id === 'p-dedup');
  const staleProj = snap.projects.find(p => p.id === 'p-stale');
  const cleanProj = snap.projects.find(p => p.id === 'p-clean');

  // Coverage enforcement: p-dedup degrades to partial/incomplete despite assignmentsComplete: true;
  // p-stale remains stale/incomplete; p-clean without sessions stays available/complete.
  assert.equal(dedupProj.sources.assignments, 'partial');
  assert.equal(dedupProj.activeCount.coverage, 'incomplete');
  assert.equal(staleProj.sources.assignments, 'stale');
  assert.equal(staleProj.activeCount.coverage, 'incomplete');
  assert.equal(cleanProj.sources.assignments, 'available');
  assert.equal(cleanProj.activeCount.coverage, 'complete');
  assert.equal(snap.activeCount.coverage, 'incomplete');

  const titles = new Set(dedupProj.tasks.map(task => task.title));
  // Suppressed records must be absent.
  assert.equal(titles.has('T3 dup active'), false);
  assert.equal(titles.has('Claude dup wt'), false);
  assert.equal(titles.has('Antigravity dup wt'), false);
  assert.equal(titles.has('Codex dup wt'), false);
  assert.equal(titles.has('T3 old run'), false);
  assert.equal(titles.has('Claude dup under T3'), false);
  assert.equal(titles.has('Antigravity dup under T3'), false);
  assert.equal(titles.has('Codex dup under T3'), false);
  // Surviving records must be present.
  for (const expected of [
    'Planned slice 1', 'Finished slice', 'T3 new ad-hoc run', 'Claude in reused wt',
    'Stale slice', 'T3 fresh vs stale', 'T3 wt owner', 'T3 same A', 'T3 same B',
    'T3 primary', 'Claude primary', 'Antigravity primary', 'Codex primary',
    'Review in same wt', 'Other session',
  ]) {
    assert.equal(titles.has(expected), true, `expected surviving task: ${expected}`);
  }

  // Verify antigravity-hook and codex-hook project cleanly without internal correlation fields.
  const agTask = dedupProj.tasks.find(task => task.title === 'Antigravity primary');
  assert.equal(agTask.kind, 'session');
  assert.equal(agTask.role, 'Session');
  assert.equal(agTask.source, 'antigravity-hook');
  assert.equal(agTask.harness, 'antigravity');
  assert.equal(Object.hasOwn(agTask, 'sessionKey'), false);
  assert.equal(Object.hasOwn(agTask, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(agTask, 'sequence'), false);

  const codexTask = dedupProj.tasks.find(task => task.title === 'Codex primary');
  assert.equal(codexTask.kind, 'session');
  assert.equal(codexTask.role, 'Session');
  assert.equal(codexTask.source, 'codex-hook');
  assert.equal(codexTask.harness, 'codex');
  assert.equal(Object.hasOwn(codexTask, 'sessionKey'), false);
  assert.equal(Object.hasOwn(codexTask, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(codexTask, 'sequence'), false);

  // Session task projection includes opaque id, kind: 'session', role: 'Session', allowlisted source only,
  // and omits sessionKey, worktreeKey, sequence.
  const t3Task = dedupProj.tasks.find(task => task.title === 'T3 new ad-hoc run');
  assert.equal(t3Task.id, 't3-new-after-done');
  assert.equal(t3Task.kind, 'session');
  assert.equal(t3Task.role, 'Session');
  assert.equal(t3Task.source, 't3');
  assert.equal(Object.hasOwn(t3Task, 'sessionKey'), false);
  assert.equal(Object.hasOwn(t3Task, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(t3Task, 'sequence'), false);

  const otherSess = dedupProj.tasks.find(task => task.title === 'Other session');
  assert.equal(otherSess.id, 'other-sess');
  assert.equal(otherSess.kind, 'session');
  assert.equal(otherSess.role, 'Session');
  assert.equal(Object.hasOwn(otherSess, 'source'), false);

  // Non-session tasks stay structurally identical (no id, kind, source, sessionKey, worktreeKey, sequence).
  const upshotTask = dedupProj.tasks.find(task => task.title === 'Planned slice 1');
  assert.equal(upshotTask.role, 'Implementation');
  assert.equal(Object.hasOwn(upshotTask, 'id'), false);
  assert.equal(Object.hasOwn(upshotTask, 'kind'), false);
  assert.equal(Object.hasOwn(upshotTask, 'source'), false);
  assert.equal(Object.hasOwn(upshotTask, 'sessionKey'), false);
  assert.equal(Object.hasOwn(upshotTask, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(upshotTask, 'sequence'), false);

  // Even when a project's ONLY session record is suppressed by Tier 1, coverage stays incomplete.
  const suppressedOnly = buildDashboardSnapshot(
    [{ id: 'p-sup', name: 'SupOnly', path: scratch }],
    {
      projects: [{
        id: 'p-sup',
        observedAt: now,
        assignmentsComplete: true,
        assignments: [
          { id: 'u1', state: 'started', observedAt: now, sessionKey: sBoundActive, title: 'Bound' },
          { id: 's1', state: 'started', kind: 'session', source: 't3', observedAt: now, sessionKey: sBoundActive, title: 'Dup' },
        ],
      }],
    },
    undefined,
    now,
  ).projects[0];
  assert.equal(suppressedOnly.tasks.length, 1);
  assert.equal(suppressedOnly.sources.assignments, 'partial');
  assert.equal(suppressedOnly.activeCount.coverage, 'incomplete');
});

test('passive worktree inventory reports clean, dirty, detached, locked, prunable, ahead/behind, and excludes primary checkout', (t) => {
  const { scratch, seed, clone } = initRemoteAndClone(t);

  // Advance origin/main by 1 commit after creating worktrees so worktrees can be behind as well as ahead.
  const wtClean = join(scratch, 'wt clean space');
  const wtDirty = join(scratch, 'wt-dirty');
  const wtDetached = join(scratch, 'wt-detached');
  const wtLocked = join(scratch, 'wt-locked');
  const wtMissing = join(scratch, 'wt-missing');

  runGit(clone, ['worktree', 'add', '-b', 'feat/clean', wtClean, 'origin/main']);
  runGit(clone, ['worktree', 'add', '-b', 'feat/dirty', wtDirty, 'origin/main']);
  runGit(clone, ['worktree', 'add', '--detach', wtDetached, 'origin/main']);
  runGit(clone, ['worktree', 'add', '-b', 'feat/locked', wtLocked, 'origin/main']);
  runGit(clone, ['worktree', 'lock', '--reason', 'secret lock reason /private/path', wtLocked]);
  runGit(clone, ['worktree', 'add', '-b', 'feat/missing', wtMissing, 'origin/main']);

  // Make wtDirty 2 commits ahead and dirty with an untracked file.
  writeFileSync(join(wtDirty, 'one.txt'), '1\n', 'utf8');
  runGit(wtDirty, ['add', 'one.txt']);
  runGit(wtDirty, ['commit', '-m', 'feat: commit 1']);
  writeFileSync(join(wtDirty, 'two.txt'), '2\n', 'utf8');
  runGit(wtDirty, ['add', 'two.txt']);
  runGit(wtDirty, ['commit', '-m', 'feat: commit 2']);
  writeFileSync(join(wtDirty, 'untracked.txt'), 'wip\n', 'utf8');

  // Advance origin/main by 1 commit and fetch into clone so linked worktrees are 1 behind.
  writeFileSync(join(seed, 'upstream.txt'), 'upstream\n', 'utf8');
  runGit(seed, ['add', 'upstream.txt']);
  runGit(seed, ['commit', '-m', 'chore: upstream advance']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  // Remove wtMissing from disk to make it prunable/missing.
  rmSync(wtMissing, { recursive: true, force: true });

  const now = Date.parse('2026-12-17T12:00:00Z');
  const snapshot = buildDashboardSnapshot(
    [{ id: 'p1', name: 'Demo', path: clone }],
    { projects: [{ id: 'p1', observedAt: now, assignments: [] }] },
    undefined,
    now,
  );
  const project = snapshot.projects[0];

  assert.equal(project.sources.worktrees, 'available');
  assert.equal(Object.hasOwn(project.sources, 'worktreesTruncated'), false);
  assert.equal(Object.hasOwn(project.sources, 'worktreesTotal'), false);
  // Passive worktrees never alter activeCount.
  assert.deepEqual(project.activeCount, { coverage: 'complete', verified: 0 });
  assert.deepEqual(snapshot.activeCount, { coverage: 'complete', verified: 0 });

  // Primary checkout ('clone') is excluded; all 5 linked worktrees are sorted by label then id.
  assert.deepEqual(
    project.worktrees.map(wt => wt.label),
    ['wt clean space', 'wt-detached', 'wt-dirty', 'wt-locked', 'wt-missing'],
  );

  const byLabel = new Map(project.worktrees.map(wt => [wt.label, wt]));
  const clean = byLabel.get('wt clean space');
  assert.match(clean.id, /^[a-f0-9]{64}$/);
  assert.equal(clean.branch, 'feat/clean');
  assert.match(clean.head, /^[a-f0-9]{8}$/);
  assert.equal(clean.detached, false);
  assert.equal(clean.locked, false);
  assert.equal(clean.prunable, false);
  assert.equal(clean.dirty, false);
  assert.equal(clean.ahead, 0);
  assert.equal(clean.behind, 1);

  const dirty = byLabel.get('wt-dirty');
  assert.equal(dirty.branch, 'feat/dirty');
  assert.equal(dirty.dirty, true);
  assert.equal(dirty.ahead, 2);
  assert.equal(dirty.behind, 1);

  const detached = byLabel.get('wt-detached');
  assert.equal(detached.branch, null);
  assert.equal(detached.detached, true);
  assert.match(detached.head, /^[a-f0-9]{8}$/);
  assert.equal(detached.dirty, false);

  const locked = byLabel.get('wt-locked');
  assert.equal(locked.locked, true);
  assert.equal(locked.dirty, false);

  const missing = byLabel.get('wt-missing');
  assert.equal(missing.prunable, true);
  assert.equal(missing.dirty, null);

  // Never leak raw paths, .git paths, or lock/prune reason text.
  const serialized = JSON.stringify(snapshot);
  assert.doesNotMatch(serialized, /secret lock reason/i);
  assert.doesNotMatch(serialized, /\/private\/path/i);
  assert.equal(serialized.includes(scratch), false);
  assert.equal(serialized.includes(wtDirty), false);
  assert.equal(serialized.includes(clone), false);

  // Even when a linked worktree root itself is registered, Git's primary checkout ('clone') is still excluded.
  const registeredLinked = realpathSync.native(wtClean);
  const fromLinked = inspectProjectWorktrees(registeredLinked);
  assert.equal(fromLinked.sources.worktrees, 'available');
  assert.deepEqual(
    fromLinked.worktrees.map(wt => wt.label),
    ['wt clean space', 'wt-detached', 'wt-dirty', 'wt-locked', 'wt-missing'],
  );
  assert.equal(fromLinked.worktrees.some(wt => wt.label === 'clone'), false);
});

test('passive worktree inventory handles non-Git fallback, 32-worktree cap, GIT_* isolation, and local-only default ref', (t) => {
  const scratch = makeTempDir(t, 'upshot-wt-edges-');

  // 1. Non-Git directory and non-local/UNC root return unavailable without touching UNC.
  const plain = join(scratch, 'plain');
  mkdirSync(plain);
  assert.deepEqual(inspectProjectWorktrees(plain), {
    worktrees: [],
    sources: { worktrees: 'unavailable' },
  });

  let uncFsTouched = false;
  assert.deepEqual(
    inspectProjectWorktrees('\\\\server\\share\\repo', {
      canonicalPath() { uncFsTouched = true; throw new Error('must not canonicalize UNC'); },
      lstatSync() { uncFsTouched = true; throw new Error('must not lstat UNC'); },
    }),
    { worktrees: [], sources: { worktrees: 'unavailable' } },
  );
  assert.equal(uncFsTouched, false);

  // 2. Remote-less local repo computes ahead/behind against refs/heads/main and isolates inherited GIT_* vars.
  const localRepo = join(scratch, 'local-repo');
  mkdirSync(localRepo);
  runGit(localRepo, ['init', '-b', 'main']);
  writeFileSync(join(localRepo, 'base.txt'), 'base\n', 'utf8');
  runGit(localRepo, ['add', '.']);
  runGit(localRepo, ['commit', '-m', 'init']);
  const wtLocal = join(scratch, 'wt-local');
  runGit(localRepo, ['worktree', 'add', '-b', 'topic', wtLocal]);
  writeFileSync(join(wtLocal, 'topic.txt'), 'topic\n', 'utf8');
  runGit(wtLocal, ['add', '.']);
  runGit(wtLocal, ['commit', '-m', 'topic commit']);

  const savedEnv = {
    GIT_DIR: process.env.GIT_DIR,
    GIT_WORK_TREE: process.env.GIT_WORK_TREE,
    GIT_INDEX_FILE: process.env.GIT_INDEX_FILE,
  };
  let localInv;
  try {
    process.env.GIT_DIR = join(scratch, 'bogus.git');
    process.env.GIT_WORK_TREE = scratch;
    process.env.GIT_INDEX_FILE = join(scratch, 'bogus-index');
    localInv = inspectProjectWorktrees(realpathSync.native(localRepo));
  } finally {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
  assert.equal(localInv.sources.worktrees, 'available');
  assert.equal(localInv.worktrees.length, 1);
  assert.equal(localInv.worktrees[0].ahead, 1);
  assert.equal(localInv.worktrees[0].behind, 0);

  // 3. 32-worktree cap sets worktreesTruncated and worktreesTotal and inspects at most MAX_WORKTREES entries.
  const canonicalLocal = realpathSync.native(localRepo);
  const headOid = runGit(canonicalLocal, ['rev-parse', 'HEAD']).trim();
  const syntheticTotal = MAX_WORKTREES + 3;
  const stanzas = [
    `worktree ${canonicalLocal}\0HEAD ${headOid}\0branch refs/heads/main\0`,
  ];
  for (let i = syntheticTotal; i >= 1; i -= 1) {
    const num = String(i).padStart(2, '0');
    stanzas.push(`worktree ${join(scratch, `missing-wt-${num}`)}\0HEAD ${headOid}\0branch refs/heads/b-${num}\0prunable gone\0`);
  }
  const porcelain = stanzas.join('\0') + '\0\0';
  assert.equal(parseWorktreePorcelainZ(porcelain).length, syntheticTotal + 1);

  const capped = inspectProjectWorktrees(canonicalLocal, {
    runGitText(dir, args) {
      if (args[0] === 'worktree') return porcelain;
      return runGit(dir, args);
    },
  });
  assert.equal(capped.sources.worktrees, 'available');
  assert.equal(capped.sources.worktreesTruncated, true);
  assert.equal(capped.sources.worktreesTotal, syntheticTotal);
  assert.equal(capped.worktrees.length, MAX_WORKTREES);
  assert.equal(capped.worktrees[0].label, 'missing-wt-01');
  assert.equal(capped.worktrees[MAX_WORKTREES - 1].label, `missing-wt-${String(MAX_WORKTREES).padStart(2, '0')}`);
});

test('passive worktree inventory security: rejects unrelated repo replacement, UNC worktrees before fs calls, and fail-closed filter config errors', (t) => {
  const { scratch, clone } = initRemoteAndClone(t);

  // 1. Stale worktree path replaced by an unrelated Git repository with dirty files and a spy filter is NOT inspected.
  const wtReplaced = join(scratch, 'wt-replaced');
  runGit(clone, ['worktree', 'add', '-b', 'feat/replaced', wtReplaced, 'origin/main']);
  rmSync(wtReplaced, { recursive: true, force: true });
  mkdirSync(wtReplaced, { recursive: true });
  runGit(wtReplaced, ['init', '-b', 'main']);
  const spyScript = join(scratch, 'wt-spy.mjs');
  const unrelatedFilterMarker = join(scratch, 'unrelated-filter-ran.txt');
  writeFileSync(spyScript, "import { writeFileSync } from 'node:fs'; writeFileSync(process.argv[2], 'ran');\n", 'utf8');
  const nodeExe = process.execPath.replace(/\\/g, '/');
  const scriptPosix = spyScript.replace(/\\/g, '/');
  runGit(wtReplaced, ['config', 'filter.evil.clean', `"${nodeExe}" "${scriptPosix}" "${unrelatedFilterMarker.replace(/\\/g, '/')}"`]);
  runGit(wtReplaced, ['config', 'filter.evil.required', 'true']);
  writeFileSync(join(wtReplaced, 'dirty.txt'), 'unrelated dirty file\n', 'utf8');

  // 2. Valid linked worktree with worktree-local filter + fsmonitor must never execute filters during git status.
  const wtFiltered = join(scratch, 'wt-filtered');
  const wtFilterMarker = join(scratch, 'wt-filter-ran.txt');
  const wtFsmonMarker = join(scratch, 'wt-fsmon-ran.txt');
  runGit(clone, ['config', 'extensions.worktreeConfig', 'true']);
  runGit(clone, ['worktree', 'add', '-b', 'feat/filtered', wtFiltered, 'origin/main']);
  runGit(wtFiltered, ['config', '--worktree', 'core.fsmonitor', `"${nodeExe}" "${scriptPosix}" "${wtFsmonMarker.replace(/\\/g, '/')}"`]);
  runGit(wtFiltered, ['config', '--worktree', 'filter.wtspy.clean', `"${nodeExe}" "${scriptPosix}" "${wtFilterMarker.replace(/\\/g, '/')}"`]);
  runGit(wtFiltered, ['config', '--worktree', 'filter.wtspy.required', 'true']);
  mkdirSync(join(clone, '.git', 'info'), { recursive: true });
  writeFileSync(join(clone, '.git', 'info', 'attributes'), '*.md filter=wtspy\n', 'utf8');
  const future = new Date(Date.now() + 180_000);
  utimesSync(join(wtFiltered, 'docs', 'plans.md'), future, future);

  // 3. Linked worktree with broken config.worktree (git config exits 128) fails closed (dirty: null).
  const wtBroken = join(scratch, 'wt-broken-config');
  runGit(clone, ['worktree', 'add', '-b', 'feat/broken', wtBroken, 'origin/main']);
  const wtBrokenGitDir = runGit(wtBroken, ['rev-parse', '--path-format=absolute', '--git-dir']).trim();
  writeFileSync(join(wtBrokenGitDir, 'config.worktree'), '[broken\n', 'utf8');

  assert.deepEqual(resolveDisabledFilterConfigArgs(wtBroken), { ok: false, args: [] });

  const result = inspectProjectWorktrees(clone);
  const byLabel = new Map(result.worktrees.map(wt => [wt.label, wt]));

  assert.equal(byLabel.get('wt-replaced').dirty, null);
  assert.equal(byLabel.get('wt-replaced').prunable, true);
  assert.equal(existsSync(unrelatedFilterMarker), false, 'unrelated repo filter must never execute');

  assert.equal(byLabel.get('wt-filtered').dirty, false);
  assert.equal(existsSync(wtFilterMarker), false, 'worktree filter.clean must never execute');
  assert.equal(existsSync(wtFsmonMarker), false, 'worktree core.fsmonitor must never execute');

  assert.equal(byLabel.get('wt-broken-config').dirty, null);

  // 4. UNC worktree paths in porcelain output are rejected BEFORE lstatSync/canonicalPath,
  //    and resolveDisabledFilterConfigArgs returning ok:false skips git status completely.
  const headOid = runGit(clone, ['rev-parse', 'HEAD']).trim();
  const uncPathWin = '\\\\evil-host\\share\\wt-unc-win';
  const uncPathPosix = '//evil-host/share/wt-unc-posix';
  const porcelain = [
    `worktree ${clone}\0HEAD ${headOid}\0branch refs/heads/main\0`,
    `worktree ${uncPathWin}\0HEAD ${headOid}\0branch refs/heads/unc-win\0`,
    `worktree ${uncPathPosix}\0HEAD ${headOid}\0branch refs/heads/unc-posix\0`,
    `worktree ${wtFiltered}\0HEAD ${headOid}\0branch refs/heads/feat/filtered\0`,
  ].join('\0') + '\0\0';

  const fsTouchedPaths = [];
  const gitCalls = [];
  const hardened = inspectProjectWorktrees(clone, {
    canonicalPath(p) {
      fsTouchedPaths.push(`canonical:${p}`);
      return realpathSync.native(p);
    },
    lstatSync(p, opts) {
      fsTouchedPaths.push(`lstat:${p}`);
      return lstatSync(p, opts);
    },
    runGitText(dir, args) {
      gitCalls.push({ dir, cmd: args[0] });
      if (args[0] === 'worktree') return porcelain;
      return runGit(dir, args);
    },
    resolveDisabledFilterConfigArgs() {
      return { ok: false, args: [] };
    },
  });

  // UNC paths must never reach lstatSync or canonicalPath.
  assert.equal(
    fsTouchedPaths.some(entry => entry.includes('evil-host')),
    false,
    `UNC path must never reach lstatSync/canonicalPath: ${fsTouchedPaths.join(', ')}`,
  );
  // Fail-closed filter enumeration must prevent git status from ever running.
  assert.equal(
    gitCalls.some(call => call.cmd === 'status'),
    false,
    'git status must not be invoked when resolveDisabledFilterConfigArgs returns ok:false',
  );
  const hardenedByLabel = new Map(hardened.worktrees.map(wt => [wt.label, wt]));
  assert.equal(hardenedByLabel.get('wt-unc-win').dirty, null);
  assert.equal(hardenedByLabel.get('wt-unc-win').ahead, null);
  assert.equal(hardenedByLabel.get('wt-unc-win').behind, null);
  assert.equal(hardenedByLabel.get('wt-unc-posix').dirty, null);
  assert.equal(hardenedByLabel.get('wt-unc-posix').ahead, null);
  assert.equal(hardenedByLabel.get('wt-unc-posix').behind, null);
  assert.equal(hardenedByLabel.get('wt-filtered').dirty, null);
  assert.doesNotMatch(JSON.stringify(hardened), /evil-host/);
});

test('work-model session helpers, worktree exclusion from activeCount, and coverage Worktrees row', () => {
  assert.equal(isSessionTask({ kind: 'session' }), true);
  assert.equal(isSessionTask({ kind: 'review' }), false);
  assert.equal(isSessionTask(null), false);

  assert.equal(formatSessionSource('t3'), 'T3');
  assert.equal(formatSessionSource('claude-hook'), 'Claude Code');
  assert.equal(formatSessionSource('antigravity-hook'), 'Antigravity');
  assert.equal(formatSessionSource('codex-hook'), 'Codex');
  assert.equal(formatSessionSource('other'), null);
  assert.equal(formatSessionSource(''), null);
  assert.equal(formatSessionSource(null), null);

  assert.equal(formatHarnessName('claude-code'), 'Claude Code');
  assert.equal(formatHarnessName('antigravity'), 'Antigravity');
  assert.equal(formatHarnessName('codex'), 'Codex');
  assert.equal(formatHarnessName('T3'), 'T3');
  assert.equal(formatHarnessName('Codex'), 'Codex');
  assert.equal(formatHarnessName('Claude\u0007Code'), 'Claude Code');
  assert.equal(formatHarnessName('   '), null);
  assert.equal(formatHarnessName(null), null);

  // Passive worktrees are strictly excluded from activeTasks, active, byModel, and activeCount.
  const work = describeWork({
    observedAt: '2026-12-18T12:00:00Z',
    projects: [
      {
        id: 'wt-only',
        name: 'WT Only',
        tasks: [],
        worktrees: [
          { id: 'a'.repeat(64), label: 'wt-dirty', branch: 'feat/wip', head: '12345678', detached: false, locked: false, prunable: false, dirty: true, ahead: 2, behind: 0 },
        ],
        sources: { plans: 'available', assignments: 'available', assignmentsObservedAt: '2026-12-18T11:59:00Z', worktrees: 'available' },
      },
      {
        id: 'sess-proj',
        name: 'Sess Proj',
        tasks: [
          { id: 't3-abc', kind: 'session', source: 't3', role: 'Session', title: 'T3 · main', status: 'started', active: true, model: 'gpt-5.4' },
        ],
        sources: { plans: 'available', assignments: 'available', assignmentsObservedAt: '2026-12-18T11:59:00Z' },
      },
    ],
    pools: [],
  });
  assert.deepEqual(work.active.map(p => p.id), ['sess-proj']);
  assert.deepEqual(work.byModel, [['gpt-5.4', 1]]);
  assert.deepEqual(work.activity.get(work.projects[0]).count, { coverage: 'complete', verified: 0 });
  assert.deepEqual(work.activity.get(work.projects[1]).count, { coverage: 'incomplete', verified: 1 });
  assert.deepEqual(work.activeCount, { coverage: 'incomplete', verified: 1 });

  // taskIdentity prefers opaque task.id over identical title/startedAt.
  const s1 = { id: 'claude-111', kind: 'session', title: 'Claude Code · main', startedAt: '2026-12-18T11:50:00Z' };
  const s2 = { id: 'claude-222', kind: 'session', title: 'Claude Code · main', startedAt: '2026-12-18T11:50:00Z' };
  assert.notEqual(taskIdentity(s1, 0), taskIdentity(s2, 1));
  assert.equal(taskIdentity({ ...s2, startedAt: '2026-12-18T11:55:00Z' }, 0), 'claude-222');

  // summarizeCoverage adds informational Worktrees row without downgrading pill health.
  const covLinked = summarizeCoverage(
    { observedAt: '2026-12-18T12:00:00Z', capacitySource: 'available', projects: [] },
    {
      activeCount: { coverage: 'complete', verified: 1 },
      worktrees: [{ id: 'a' }, { id: 'b' }],
      sources: { plans: 'available', assignments: 'available', worktrees: 'available' },
    },
  );
  assert.equal(covLinked.tone, 'mint');
  assert.equal(covLinked.pillLabel, 'Coverage complete');
  assert.ok(covLinked.details.some(d => d.label === 'Worktrees' && d.value === '2 linked'));

  const covNone = summarizeCoverage(
    { observedAt: '2026-12-18T12:00:00Z', capacitySource: 'available', projects: [] },
    {
      activeCount: { coverage: 'complete', verified: 0 },
      worktrees: [],
      sources: { plans: 'available', assignments: 'available', worktrees: 'available' },
    },
  );
  assert.ok(covNone.details.some(d => d.label === 'Worktrees' && d.value === 'None'));

  const covUnavailable = summarizeCoverage(
    { observedAt: '2026-12-18T12:00:00Z', capacitySource: 'available', projects: [] },
    {
      activeCount: { coverage: 'complete', verified: 0 },
      worktrees: [],
      sources: { plans: 'available', assignments: 'available', worktrees: 'unavailable' },
    },
  );
  assert.equal(covUnavailable.tone, 'mint', 'unavailable worktrees must not downgrade coverage pill health');
  assert.equal(covUnavailable.pillLabel, 'Coverage complete');
  assert.ok(covUnavailable.details.some(d => d.label === 'Worktrees' && d.value === 'unavailable'));

  const truncated = summarizeWorktrees({
    worktrees: Array.from({ length: 32 }, (_, i) => ({ id: `w${i}`, dirty: i < 2 })),
    sources: { worktrees: 'available', worktreesTruncated: true, worktreesTotal: 35 },
  });
  assert.deepEqual(truncated, { count: 32, dirtyCount: 2, truncated: true, total: 35, source: 'available' });
});

test('Telemetry session pills, Task Inspector session/harness formatting, and multi-turn selection stay anchored by task.id', () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const collectText = node => [node.textContent, ...node.children.map(collectText)].join(' ');

  const makeSnapshot = (secondStart) => ({
    observedAt: '2026-12-18T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: {
        plans: [{ name: 'release-24', title: 'Release 2.4' }],
        slices: [{ ref: 'release-24/1', plan: 'release-24', title: 'Planned work', state: 'in progress', ready: true, dependsOn: [], prs: [], path: 'p', anchor: 'a' }],
      },
      tasks: [
        {
          id: 'claude-aaa111',
          kind: 'session',
          source: 'claude-hook',
          role: 'Session',
          harness: 'claude-code',
          model: 'claude-sonnet-4-6',
          title: 'Claude Code · main',
          sliceRef: 'release-24/1',
          status: 'started',
          active: true,
          activityEvidence: 'current',
          startedAt: '2026-12-18T11:45:00Z',
        },
        {
          id: 'claude-bbb222',
          kind: 'session',
          source: 'claude-hook',
          role: 'Session',
          harness: 'claude-code',
          model: 'claude-opus-4-6',
          title: 'Claude Code · main',
          status: 'started',
          active: true,
          activityEvidence: 'current',
          startedAt: secondStart,
        },
        {
          id: 't3-ccc333',
          kind: 'session',
          source: 't3',
          role: 'Session',
          harness: 'T3',
          model: 'openai:gpt-5.4',
          title: 'T3 · feat/ui',
          status: 'started',
          active: true,
          activityEvidence: 'current',
          startedAt: '2026-12-18T11:40:00Z',
        },
        {
          id: 'plain-sess-444',
          kind: 'session',
          role: 'Session',
          harness: 'claude-code',
          title: 'Unattributed session',
          status: 'started',
          active: true,
          activityEvidence: 'current',
          startedAt: '2026-12-18T11:35:00Z',
        },
        {
          id: 'upshot-1',
          role: 'Implementation',
          harness: 'claude-code',
          model: 'claude-sonnet-4-6',
          sliceRef: 'release-24/1',
          title: 'Planned work',
          status: 'started',
          active: true,
          activityEvidence: 'current',
          startedAt: '2026-12-18T11:30:00Z',
        },
      ],
      sources: { plans: 'available', assignments: 'partial', assignmentsObservedAt: '2026-12-18T12:00:00Z' },
    }],
    pools: [],
  });

  const controller = mountWorkView(root, makeSnapshot('2026-12-18T11:45:00Z'), {
    projectId: 'atlas',
    document: doc,
    mountSlice: () => ({ update() {}, select() {}, setView() {}, renderInspector() {} }),
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  // Telemetry pills: session pills use violet tone and Session · <source> tags.
  const pills = findAll(root, '.t-pill');
  assert.equal(pills.length, 5);
  assert.equal(pills[0].classList.contains('t-pill-session'), true);
  assert.equal(pills[0].style.getPropertyValue('--c'), 'var(--violet)');
  assert.equal(findAll(pills[0], '.t-pill-kind')[0].textContent, 'Session · Claude Code');
  assert.equal(findAll(pills[2], '.t-pill-kind')[0].textContent, 'Session · T3');
  assert.equal(findAll(pills[3], '.t-pill-kind')[0].textContent, 'Session');
  assert.equal(pills[4].classList.contains('t-pill-session'), false);

  // Select the SECOND identical-title/identical-start Claude session pill (claude-bbb222).
  pills[1].click();
  assert.equal(controller.getState().selectedTaskId, 'claude-bbb222');
  const inspector = findAll(root, '.inspector')[0];
  let inspText = collectText(inspector);
  assert.match(inspText, /Session · Claude Code/);
  assert.match(inspText, /Harness\s+Claude Code/);
  assert.match(inspText, /Claude Opus 4\.6/);
  assert.match(inspText, /Source\s+Claude Code/);
  assert.match(inspText, /Ad-hoc session outside a planned slice\./);
  assert.doesNotMatch(inspText, /Inspect linked slice/);

  // Multi-turn refresh advances startedAt on claude-bbb222 -> selection stays anchored to claude-bbb222!
  controller.update(makeSnapshot('2026-12-18T11:55:00Z'));
  assert.equal(controller.getState().selectedTaskId, 'claude-bbb222');
  inspText = collectText(inspector);
  assert.match(inspText, /Claude Opus 4\.6/);
  assert.doesNotMatch(inspText, /Claude Sonnet 4\.6/);

  // First session (with injected sliceRef) STILL must never render Inspect linked slice button or Slice kv row.
  findAll(root, '.t-pill')[0].click();
  inspText = collectText(inspector);
  assert.match(inspText, /Claude Sonnet 4\.6/);
  assert.doesNotMatch(inspText, /Inspect linked slice/);
  assert.doesNotMatch(inspText, /Slice\s+release-24\/1/);

  // T3 session shows Session · T3 and Source T3.
  findAll(root, '.t-pill')[2].click();
  inspText = collectText(inspector);
  assert.match(inspText, /Session · T3/);
  assert.match(inspText, /Source\s+T3/);

  // Unattributed session shows Session header without Source kv row.
  findAll(root, '.t-pill')[3].click();
  inspText = collectText(inspector);
  assert.match(inspText, /Session/);
  assert.doesNotMatch(inspText, /Source\s+(T3|Claude Code)/);

  // Non-session Implementation task still formats claude-code -> Claude Code and renders Inspect linked slice CTA.
  findAll(root, '.t-pill')[4].click();
  inspText = collectText(inspector);
  assert.match(inspText, /Routing · Implementation/);
  assert.match(inspText, /Harness\s+Claude Code/);
  assert.match(inspText, /Inspect linked slice/);

  controller.destroy();
});

test('Overview worktree chips and Project-view collapsible Linked Worktrees drawer stay separate from activeCount, persist open state, and leak no raw paths', () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const collectText = node => [node.textContent, ...node.children.map(collectText)].join(' ');

  const truncatedWorktrees = Array.from({ length: 32 }, (_, i) => ({
    id: String(i).padStart(64, '0'),
    label: `wt-${String(i + 1).padStart(2, '0')}`,
    branch: `feat/b-${i + 1}`,
    head: '12345678',
    detached: false,
    locked: false,
    prunable: false,
    dirty: i < 3,
    ahead: i === 0 ? 1 : 0,
    behind: 0,
  }));

  const makeSnapshot = (observedAt) => ({
    observedAt,
    activeCount: { coverage: 'complete', verified: 0 },
    projects: [
      {
        id: 'alpha',
        name: 'Alpha',
        tasks: [],
        activeCount: { coverage: 'complete', verified: 0 },
        sources: { plans: 'available', assignments: 'available', assignmentsObservedAt: observedAt, worktrees: 'available' },
        worktrees: [
          {
            id: 'a'.repeat(64),
            label: 'wt-dirty',
            branch: 'feat/dirty',
            head: 'abc12345',
            detached: false,
            locked: false,
            prunable: false,
            dirty: true,
            ahead: 2,
            behind: 1,
            path: '/secret/private/alpha-wt-dirty',
          },
          {
            id: 'b'.repeat(64),
            label: 'wt-detached',
            branch: null,
            head: 'def67890',
            detached: true,
            locked: true,
            prunable: false,
            dirty: false,
            ahead: 0,
            behind: 0,
            reason: 'secret-lock-note',
          },
          {
            id: 'c'.repeat(64),
            label: 'wt-prunable',
            branch: 'feat/gone',
            head: '11223344',
            detached: false,
            locked: false,
            prunable: true,
            dirty: null,
            ahead: null,
            behind: null,
          },
        ],
      },
      {
        id: 'beta',
        name: 'Beta',
        tasks: [],
        activeCount: { coverage: 'complete', verified: 0 },
        sources: {
          plans: 'available',
          assignments: 'available',
          assignmentsObservedAt: observedAt,
          worktrees: 'available',
          worktreesTruncated: true,
          worktreesTotal: 35,
        },
        worktrees: truncatedWorktrees,
      },
      {
        id: 'gamma',
        name: 'Gamma',
        tasks: [],
        activeCount: { coverage: 'complete', verified: 0 },
        sources: { plans: 'available', assignments: 'available', assignmentsObservedAt: observedAt, worktrees: 'available' },
        worktrees: [],
      },
    ],
    pools: [],
  });

  const controller = mountWorkView(root, makeSnapshot('2026-12-18T12:00:00Z'), {
    defaultFilter: 'projects',
    document: doc,
    mountSlice: () => ({ update() {}, select() {}, setView() {}, renderInspector() {} }),
    panels: {
      timeline: { ready: true, mountPanel: () => ({ update() {}, destroy() {} }) },
      insights: { ready: false, mountPanel: () => ({ update() {}, destroy() {} }) },
      settings: { ready: false, mountPanel: () => ({ update() {}, destroy() {} }) },
    },
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  // Overview active count remains 0 despite linked/dirty worktrees.
  assert.match(collectText(findAll(root, '.ov-counts')[0]), /0 active tasks/);

  const projectRows = findAll(root, '.ov-project');
  assert.equal(projectRows.length, 3);

  const alphaChip = findAll(projectRows[0], '.ov-wt-chip')[0];
  assert.ok(alphaChip);
  assert.equal(alphaChip.textContent, '3 linked worktrees · 1 dirty');
  assert.equal(alphaChip.title, 'Local Git worktrees (not counted as active agents)');
  // Visually separated from activeLabel column (lives in nameCol, not actCol).
  assert.equal(findAll(projectRows[0].children[2], '.ov-wt-chip').length, 0);
  assert.match(collectText(projectRows[0].children[2]), /0 active tasks/);

  const betaChip = findAll(projectRows[1], '.ov-wt-chip')[0];
  assert.ok(betaChip);
  assert.equal(betaChip.textContent, '32+ linked worktrees · 3 dirty');
  assert.equal(betaChip.title, 'Local Git worktrees (not counted as active agents)');

  assert.equal(findAll(projectRows[2], '.ov-wt-chip').length, 0, 'empty worktrees must omit overview chip');

  // Open Alpha project view -> collapsible <details class="wt-section"> starts collapsed with all display-safe states.
  projectRows[0].click();
  let drawer = findAll(root, '.wt-section')[0];
  assert.ok(drawer);
  assert.equal(drawer.tagName, 'DETAILS');
  assert.equal(drawer.open, false);

  const drawerText = collectText(drawer);
  assert.match(drawerText, /Linked worktrees \(3\)/);
  assert.match(drawerText, /1 dirty/);
  assert.match(drawerText, /Local Git checkouts · passive inventory, not counted as active agents/);
  assert.match(drawerText, /wt-dirty/);
  assert.match(drawerText, /feat\/dirty/);
  assert.match(drawerText, /abc12345/);
  assert.match(drawerText, /\+2 \/ -1/);
  assert.match(drawerText, /Dirty/);
  assert.match(drawerText, /wt-detached/);
  assert.match(drawerText, /Detached/);
  assert.match(drawerText, /def67890/);
  assert.match(drawerText, /Clean/);
  assert.match(drawerText, /Locked/);
  assert.match(drawerText, /wt-prunable/);
  assert.match(drawerText, /Status unavailable/);
  assert.match(drawerText, /Prunable/);
  assert.doesNotMatch(drawerText, /\/secret\/private/);
  assert.doesNotMatch(drawerText, /secret-lock-note/);

  // Expand drawer and run live controller.update() -> open state persists!
  drawer.open = true;
  drawer.dispatch('toggle');
  controller.update(makeSnapshot('2026-12-18T12:01:00Z'));
  drawer = findAll(root, '.wt-section')[0];
  assert.equal(drawer.open, true, 'expanded worktrees drawer must persist across live update()');

  // Switch to Timeline mode -> drawer stays open below Timeline and panel-host is never duplicated on update().
  findAll(root, '.seg')[0].children.find(b => b.textContent === 'Timeline').click();
  assert.equal(findAll(root, '.wt-section')[0].open, true);
  controller.update(makeSnapshot('2026-12-18T12:02:00Z'));
  assert.equal(findAll(root, '.panel-host').length, 1);
  assert.equal(findAll(root, '.wt-section').length, 1);
  assert.equal(findAll(root, '.wt-section')[0].open, true);

  // Switch to Beta -> shows truncated "32 of 35", starts collapsed independently of Alpha.
  const projSel = findAll(root, '#work-proj-sel')[0];
  projSel.value = 'beta';
  projSel.dispatch('change');
  drawer = findAll(root, '.wt-section')[0];
  assert.ok(drawer);
  assert.equal(drawer.open, false);
  assert.match(collectText(drawer), /Linked worktrees \(32 of 35\)/);
  assert.match(collectText(drawer), /3 dirty/);

  // Switch to Gamma (empty worktrees) -> omits .wt-section completely.
  const projSel2 = findAll(root, '#work-proj-sel')[0];
  projSel2.value = 'gamma';
  projSel2.dispatch('change');
  assert.equal(findAll(root, '.wt-section').length, 0);

  // Switch back to Alpha -> persisted open state restores!
  const projSel3 = findAll(root, '#work-proj-sel')[0];
  projSel3.value = 'alpha';
  projSel3.dispatch('change');
  assert.equal(findAll(root, '.wt-section')[0].open, true);

  controller.destroy();
});

test('dashboard snapshot includes package upshotVersion and topbar renders .brand-version badge', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const now = Date.parse('2026-12-18T12:00:00Z');
  const snapshot = buildDashboardSnapshot([], null, undefined, now);
  assert.equal(snapshot.upshotVersion, pkg.version);

  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const controller = mountWorkView(root, snapshot, { document: doc });
  const badge = findAll(root, '.brand-version')[0];
  assert.ok(badge, 'topbar brand should render .brand-version when upshotVersion is present');
  assert.equal(badge.textContent, `v${pkg.version}`);
  assert.equal(badge.title, `Upshot v${pkg.version}`);
  assert.equal(badge.getAttribute('aria-label'), `Upshot version ${pkg.version}`);

  controller.update({ ...snapshot, upshotVersion: '9.9.9-rc.1' });
  const updatedBadge = findAll(root, '.brand-version')[0];
  assert.equal(updatedBadge.textContent, 'v9.9.9-rc.1');

  controller.update({ version: 1, observedAt: snapshot.observedAt, projects: [], pools: [] });
  assert.equal(findAll(root, '.brand-version').length, 0, 'topbar omits .brand-version when upshotVersion is absent');

  controller.destroy();
});

test('dashboard snapshot exposes plan/slice lifecycle fields and chronologically sorted milestones', (t) => {
  const scratch = mkdtempSync(join(tempRoot(), 'upshot-dash-lifecycle-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const repo = join(scratch, 'relay');
  mkdirSync(join(repo, 'docs', 'plans'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo, windowsHide: true });
  execFileSync('git', ['config', 'core.autocrlf', 'false'], { cwd: repo, windowsHide: true });
  execFileSync('git', ['config', 'user.name', 'Relay Maintainer'], { cwd: repo, windowsHide: true });
  execFileSync('git', ['config', 'user.email', 'relay@example.test'], { cwd: repo, windowsHide: true });

  writeFileSync(
    join(repo, 'docs', 'plans.md'),
    '# Plans\n\n| Document | Read when |\n| --- | --- |\n| [Relay](plans/relay.md) | Relay work |\n',
    'utf8',
  );
  writeFileSync(
    join(repo, 'docs', 'plans', 'relay.md'),
    '# Relay\n\n**Status:** active\n\n### Slice 1: Bootstrap\n\n- **Status:** merged in #18\n\nDone.\n',
    'utf8',
  );
  execFileSync('git', ['add', '-A'], { cwd: repo, windowsHide: true });
  execFileSync('git', ['commit', '-q', '-m', 'feat: ship relay slice 1'], {
    cwd: repo,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: '2026-12-17T08:00:00Z',
      GIT_COMMITTER_DATE: '2026-12-17T08:00:00Z',
    },
  });

  const root = realpathSync.native(repo);
  const now = Date.parse('2026-12-18T12:00:00Z');
  const prOpenMs = Date.parse('2026-12-17T07:00:00Z');
  const ciGreenMs = Date.parse('2026-12-17T07:30:00Z');
  const snapshot = buildDashboardSnapshot(
    [{ id: 'relay', name: 'Relay', path: root }],
    {
      version: 1,
      projects: [{
        id: 'relay',
        observedAt: now,
        assignments: [{
          id: 'task-1',
          attemptId: 'att-1',
          state: 'completed',
          sliceRef: 'relay/1',
          startedAt: Date.parse('2026-12-17T06:30:00Z'),
          endedAt: ciGreenMs,
          prOpenedAt: prOpenMs,
          ciGreenAt: ciGreenMs,
        }],
      }],
    },
    'relay',
    now,
  );
  const project = snapshot.projects[0];
  assert.equal(project.slices.plans[0].state, 'active');
  assert.equal(project.slices.plans[0].startedAt, '2026-12-17T06:30:00.000Z');
  assert.equal(project.slices.plans[0].completedAt, '2026-12-17T08:00:00.000Z');
  assert.equal(project.slices.slices[0].startedAt, '2026-12-17T06:30:00.000Z');
  assert.equal(project.slices.slices[0].mergedAt, '2026-12-17T08:00:00.000Z');
  assert.equal(project.slices.slices[0].mergePr, 18);
  assert.deepEqual(
    project.milestones.map(m => [m.kind, m.at, m.plan, m.sliceRef]),
    [
      ['pr-opened', '2026-12-17T07:00:00.000Z', 'relay.md', 'relay/1'],
      ['ci-green', '2026-12-17T07:30:00.000Z', 'relay.md', 'relay/1'],
      ['pr-merged', '2026-12-17T08:00:00.000Z', 'relay.md', 'relay/1'],
      ['plan-finished', '2026-12-17T08:00:00.000Z', 'relay.md', null],
    ],
  );
});

test('Timeline v2 merged palette tokens, sliceToneColor/planToneColor, Shell C setInspector mobile sheet, and end-to-end snapshot Timeline render', (t) => {
  // 1. Verify merged tokens in work-view.css and fallbacks in timeline-view.css.
  const workCss = readFileSync(join(dashboardAssetsDir, 'work-view.css'), 'utf8');
  assert.match(workCss, /--merged:\s*#e078f4;/);
  assert.match(workCss, /--merged-bg:\s*rgba\(224,\s*120,\s*244,\s*0\.14\);/);
  assert.match(workCss, /--merged-border:\s*rgba\(224,\s*120,\s*244,\s*0\.38\);/);
  const tlCss = readFileSync(join(dashboardAssetsDir, 'timeline-view.css'), 'utf8');
  assert.match(tlCss, /var\(--merged,\s*#e078f4\)/);

  // 2. Verify sliceToneColor and planToneColor helpers.
  assert.equal(sliceToneColor({ state: 'merged' }), 'var(--merged)');
  assert.equal(sliceToneColor({ state: 'in progress' }), 'var(--mint)');
  assert.equal(sliceToneColor({ state: 'authorized', ready: true }), 'var(--sky)');
  assert.equal(sliceToneColor({ state: 'authorized', ready: false }), 'var(--amber)');
  assert.equal(sliceToneColor({ state: 'proposed' }), 'var(--dim)');
  assert.equal(planToneColor({ state: 'complete' }, []), 'var(--merged)');
  assert.equal(planToneColor({ state: 'active' }, [{ state: 'merged' }, { state: 'not kept' }]), 'var(--merged)');
  assert.equal(planToneColor({ state: 'active' }, [{ state: 'in progress' }]), 'var(--mint)');
  assert.equal(planToneColor({ state: 'proposed' }, [{ state: 'proposed' }]), 'var(--dim)');
  assert.equal(planToneColor({ state: 'superseded' }, [{ state: 'merged' }]), 'var(--dim)');

  // 3. Build a real Git-backed snapshot with a complete merged plan, an active plan, and an ad-hoc session,
  //    then mount Shell C on Timeline and verify Plan/Slice row clicks open the mobile inspector sheet via setInspector.
  const scratch = mkdtempSync(join(tempRoot(), 'upshot-tl-v2-e2e-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const repo = join(scratch, 'grove');
  mkdirSync(join(repo, 'docs', 'plans'), { recursive: true });
  runGit(repo, ['init', '-b', 'main']);
  writeFileSync(
    join(repo, 'docs', 'plans.md'),
    '# Plans\n\n| Document | Read when |\n| --- | --- |\n| [Shipped](plans/shipped.md) | Shipped |\n| [Active](plans/active.md) | Active |\n',
    'utf8',
  );
  writeFileSync(
    join(repo, 'docs', 'plans', 'shipped.md'),
    '# Shipped Plan\n\n**Status:** active\n\n### Slice 1: Foundation\n\n- **Status:** in progress\n\nWork.\n',
    'utf8',
  );
  writeFileSync(
    join(repo, 'docs', 'plans', 'active.md'),
    '# Active Plan\n\n**Status:** active\n\n### Slice 1: Phase bars\n\n- **Status:** in progress\n\nActive work.\n',
    'utf8',
  );
  runGit(repo, ['add', '-A']);
  runGit(repo, ['commit', '-m', 'feat: start plans'], {
    env: { GIT_AUTHOR_DATE: '2026-12-18T08:00:00Z', GIT_COMMITTER_DATE: '2026-12-18T08:00:00Z' },
  });

  writeFileSync(
    join(repo, 'docs', 'plans', 'shipped.md'),
    '# Shipped Plan\n\n**Status:** complete\n\n### Slice 1: Foundation\n\n- **Status:** merged in #91\n\nShipped.\n',
    'utf8',
  );
  runGit(repo, ['add', '-A']);
  runGit(repo, ['commit', '-m', 'feat: merge shipped/1'], {
    env: { GIT_AUTHOR_DATE: '2026-12-18T10:00:00Z', GIT_COMMITTER_DATE: '2026-12-18T10:00:00Z' },
  });

  const now = Date.parse('2026-12-18T12:00:00Z');
  const snapshot = buildDashboardSnapshot(
    [{ id: 'grove', name: 'Grove', path: realpathSync.native(repo) }],
    {
      version: 1,
      projects: [{
        id: 'grove',
        observedAt: now,
        assignments: [
          { id: 'a1', state: 'completed', sliceRef: 'active/1', startedAt: Date.parse('2026-12-18T11:00:00Z'), endedAt: Date.parse('2026-12-18T11:20:00Z'), observedAt: now },
          { id: 's1', state: 'started', kind: 'session', source: 't3', title: 'T3 · explore', startedAt: Date.parse('2026-12-18T11:45:00Z'), observedAt: now },
        ],
      }],
    },
    'grove',
    now,
  );

  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const collectText = node => [node.textContent, ...node.children.map(collectText)].join(' ');
  const controller = mountWorkView(root, snapshot, {
    projectId: 'grove',
    document: doc,
    mountSlice: () => ({ update() {}, select() {}, setView() {}, renderInspector() {} }),
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  // Switch to Timeline tab -> renders By Plan hierarchy from real buildDashboardSnapshot() output.
  findAll(root, '.seg')[0].children.find(b => b.textContent === 'Timeline').click();
  const sheet = findAll(root, '.inspector-sheet')[0];
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Clicking the merged Shipped Plan row inspects it in Shell C's right rail AND opens the mobile inspector sheet!
  const shippedPlanBtn = findAll(root, '.tl-plan-btn').find(b => b.getAttribute('data-plan-id') === 'shipped');
  assert.ok(shippedPlanBtn);
  shippedPlanBtn.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  assert.equal(findAll(root, '.inspector-sheet-title')[0].textContent, 'Plan details');
  assert.match(collectText(findAll(root, '.inspector')[0]), /Shipped Plan.*Complete.*1\/1 merged/);
  assert.equal(findAll(root, '.tl-panel').length, 1, 'clicking a Plan row stays on Timeline');

  // Clicking the merged slice row updates the inspector to Slice details and Open slice in List -> switches to List.
  const closeBtn = findAll(root, '.insp-close-btn')[0];
  closeBtn.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);
  const activeSliceBtn = findAll(root, '.tl-slice-btn').find(b => b.getAttribute('data-slice-id') === 'active/1');
  assert.ok(activeSliceBtn);
  activeSliceBtn.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  assert.match(collectText(findAll(root, '.inspector')[0]), /active\/1.*In progress/);

  // Close mobile sheet, then deliver a background snapshot refresh where active/1 merged ->
  // inspector card refreshes to Merged / PR #95 WITHOUT re-opening the mobile sheet!
  closeBtn.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);
  const updatedSnapshot = structuredClone(snapshot);
  updatedSnapshot.observedAt = '2026-12-18T12:01:00.000Z';
  const activeSliceObj = updatedSnapshot.projects[0].slices.slices.find(s => s.ref === 'active/1');
  activeSliceObj.state = 'merged';
  activeSliceObj.mergedAt = '2026-12-18T12:00:30.000Z';
  activeSliceObj.mergePr = 95;
  activeSliceObj.prs = [{ number: 95, url: 'https://github.com/octadecimal/upshot/pull/95' }];
  controller.update(updatedSnapshot);
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false, 'background refresh must not re-open mobile sheet');
  assert.match(collectText(findAll(root, '.inspector')[0]), /active\/1.*Merged.*PR #95/);

  const shippedSliceBtn = findAll(root, '.tl-slice-btn').find(b => b.getAttribute('data-slice-id') === 'shipped/1');
  assert.ok(shippedSliceBtn);
  shippedSliceBtn.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  assert.equal(findAll(root, '.inspector-sheet-title')[0].textContent, 'Slice details');
  assert.match(collectText(findAll(root, '.inspector')[0]), /shipped\/1.*PR #91/);
  findAll(root, '.tl-open-slice-btn')[0].click();
  assert.equal(findAll(root, '.tl-panel').length, 0);
  assert.equal(findAll(root, '.seg')[0].children.find(b => b.textContent === 'List').getAttribute('aria-pressed'), 'true');
  assert.equal(controller.getState().selectedSliceRef, 'shipped/1');

  controller.destroy();
});

test('Timeline v2 Slice 3 end-to-end: Color by switcher, milestone pins/clusters, and bottleneck badges from buildDashboardSnapshot()', (t) => {
  const scratch = mkdtempSync(join(tempRoot(), 'upshot-tl-v2-s3-e2e-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const repo = join(scratch, 'relay');
  mkdirSync(join(repo, 'docs', 'plans'), { recursive: true });
  runGit(repo, ['init', '-b', 'main']);
  writeFileSync(
    join(repo, 'docs', 'plans.md'),
    '# Plans\n\n| Document | Read when |\n| --- | --- |\n| [Shipped](plans/shipped.md) | Shipped |\n| [Active](plans/active.md) | Active |\n',
    'utf8',
  );
  writeFileSync(
    join(repo, 'docs', 'plans', 'shipped.md'),
    '# Shipped Plan\n\n**Status:** active\n\n### Slice 1: Foundation\n\n- **Status:** in progress\n\nWork.\n',
    'utf8',
  );
  writeFileSync(
    join(repo, 'docs', 'plans', 'active.md'),
    '# Active Plan\n\n**Status:** active\n\n### Slice 1: Overlay engine\n\n- **Status:** in progress\n\nActive work.\n',
    'utf8',
  );
  runGit(repo, ['add', '-A']);
  runGit(repo, ['commit', '-m', 'feat: start plans'], {
    env: { GIT_AUTHOR_DATE: '2026-12-18T08:00:00Z', GIT_COMMITTER_DATE: '2026-12-18T08:00:00Z' },
  });

  writeFileSync(
    join(repo, 'docs', 'plans', 'shipped.md'),
    '# Shipped Plan\n\n**Status:** complete\n\n### Slice 1: Foundation\n\n- **Status:** merged in #91\n\nShipped.\n',
    'utf8',
  );
  runGit(repo, ['add', '-A']);
  runGit(repo, ['commit', '-m', 'feat: merge shipped/1'], {
    env: { GIT_AUTHOR_DATE: '2026-12-18T10:00:00Z', GIT_COMMITTER_DATE: '2026-12-18T10:00:00Z' },
  });

  const now = Date.parse('2026-12-18T12:00:00Z');
  const snapshot = buildDashboardSnapshot(
    [{ id: 'relay', name: 'Relay', path: realpathSync.native(repo) }],
    {
      version: 1,
      projects: [{
        id: 'relay',
        observedAt: now,
        assignments: [
          {
            id: 'a1',
            state: 'completed',
            sliceRef: 'active/1',
            modelId: 'gemini-4-neon',
            startedAt: Date.parse('2026-12-18T09:00:00Z'),
            endedAt: Date.parse('2026-12-18T09:30:00Z'),
            prOpenedAt: Date.parse('2026-12-18T09:15:00Z'),
            ciGreenAt: Date.parse('2026-12-18T09:30:00Z'),
            observedAt: now,
          },
          {
            id: 's1',
            state: 'started',
            kind: 'session',
            source: 't3',
            modelId: 'claude-sonnet-4-6',
            title: 'T3 · explore',
            startedAt: Date.parse('2026-12-18T11:40:00Z'),
            observedAt: now,
          },
        ],
      }],
    },
    'relay',
    now,
  );

  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const collectText = node => [node.textContent, ...node.children.map(collectText)].join(' ');
  const controller = mountWorkView(root, snapshot, {
    projectId: 'relay',
    document: doc,
    mountSlice: () => ({ update() {}, select() {}, setView() {}, renderInspector() {} }),
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  // Switch to Timeline tab and All range so all milestones (09:15, 09:30, 10:00) appear on the axis.
  findAll(root, '.seg')[0].children.find(b => b.textContent === 'Timeline').click();
  findAll(root, 'button').find(b => b.getAttribute('data-range') === 'all').click();

  // Verify Color by switcher & legend work inside Shell C.
  findAll(root, 'button').find(b => b.getAttribute('data-color-mode') === 'model').click();
  assert.match(collectText(findAll(root, '.tl-legend')[0]), /Gemini 4 Neon/);
  findAll(root, 'button').find(b => b.getAttribute('data-color-mode') === 'plan').click();
  assert.match(collectText(findAll(root, '.tl-legend')[0]), /Active Plan.*Shipped Plan.*Ad-hoc session/);

  // Verify milestone strip rendered from real buildDashboardSnapshot() milestones:
  // pr-opened (09:15), ci-green (09:30), and clustered +2 (pr-merged + plan-finished at 10:00).
  const pins = findAll(root, '.tl-pin');
  assert.equal(pins.length, 3);
  assert.deepEqual(pins.map(p => p.getAttribute('data-pin-kind')), ['pr-opened', 'ci-green', 'cluster']);

  // Clicking the clustered pin opens Shell C's Inspector (and mobile inspector sheet) with both events.
  pins[2].click();
  const sheet = findAll(root, '.inspector-sheet')[0];
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  assert.equal(findAll(root, '.inspector-sheet-title')[0].textContent, 'Milestone cluster');
  assert.match(collectText(findAll(root, '.inspector')[0]), /PR #91 merged.*Shipped Plan finished/);

  // Bottleneck slice active/1 displays bottleneck badge on row and callout in Inspector on click.
  const activeSliceBtn = findAll(root, '.tl-slice-btn').find(b => b.getAttribute('data-slice-id') === 'active/1');
  assert.equal(activeSliceBtn.getAttribute('data-bottleneck'), 'true');
  activeSliceBtn.click();
  assert.match(collectText(findAll(root, '.inspector')[0]), /Bottleneck · Waiting 2h 30m/);

  controller.destroy();
});

test('synthetic timeline has verified project-local lifecycle events and concurrent Atlas work', async () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/work-dashboard.json', import.meta.url), 'utf8'));
  const { computeTimelineRange, collectConcurrencyIntervals } = await import('../assets/work-dashboard/timeline-model.js');
  for (const id of ['atlas', 'grove', 'relay']) {
    const project = fixture.projects.find(p => p.id === id);
    assert.ok(project.slices?.plans.length && project.milestones?.length);
    let last = 0;
    for (const event of project.milestones) {
      assert.ok(Date.parse(event.at) >= last && Date.parse(event.at) <= Date.parse(fixture.observedAt));
      last = Date.parse(event.at);
      assert.ok(project.slices.plans.some(plan => plan.name === event.plan));
      if (event.sliceRef) assert.ok(project.slices.slices.some(s => s.ref === event.sliceRef && s.plan === event.plan));
    }
    for (const slice of project.slices.slices.filter(s => s.state === 'merged')) {
      assert.ok(Date.parse(slice.startedAt) <= Date.parse(slice.mergedAt));
      assert.deepEqual(slice.prs, [{ number: slice.mergePr, url: null }]);
    }
  }
  const atlas = fixture.projects.find(p => p.id === 'atlas');
  const { computeConcurrencySeries } = await import('../assets/work-dashboard/timeline-zoom.js');
  const intervals = collectConcurrencyIntervals(atlas, { observedAt: fixture.observedAt });
  assert.equal(computeConcurrencySeries(intervals, computeTimelineRange(atlas.tasks, fixture.observedAt)).peak, 3);
});

test('topbar distinguishes server-behind-staged Restart badge from tab-behind-server Reload button', () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  let reloadCalls = 0;

  // Scenario A: Tab reloaded from newer staged assets (3.6.0 / bbbb) while older server (3.5.0 / aaaa) still runs.
  const initialFromNewerStaged = {
    version: 1,
    upshotVersion: '3.6.0',
    buildHash: 'bbbbbbbbbbbbbbbb',
    observedAt: '2026-12-19T00:00:00Z',
    projects: [],
    pools: [],
  };
  const controller = mountWorkView(root, initialFromNewerStaged, {
    document: doc,
    reloadPage: () => { reloadCalls += 1; },
  });

  // Initial aligned render shows neither Restart nor Reload.
  assert.equal(findAll(root, '.brand-version-stale').length, 0);
  assert.equal(findAll(root, '.brand-version-drift').length, 0);

  // Live poll from older running server returns server version + stagedUpshotVersion/stagedBuildHash ->
  // MUST render non-clickable amber Restart badge, NOT a Reload button!
  controller.update({
    ...initialFromNewerStaged,
    upshotVersion: '3.5.0',
    buildHash: 'aaaaaaaaaaaaaaaa',
    stagedUpshotVersion: '3.6.0',
    stagedBuildHash: 'bbbbbbbbbbbbbbbb',
  });
  let stale = findAll(root, '.brand-version-stale');
  assert.equal(stale.length, 1);
  assert.equal(stale[0].tagName, 'SPAN');
  assert.equal(stale[0].textContent, 'Restart for v3.6.0');
  assert.match(stale[0].title, /upshot dashboard serve/i);
  assert.equal(findAll(root, '.brand-version-drift').length, 0, 'server lag must not be masked by a Reload button');

  // Same-SemVer staged build drift shows "Server outdated · Restart".
  controller.update({
    ...initialFromNewerStaged,
    upshotVersion: '3.5.0',
    buildHash: 'aaaaaaaaaaaaaaaa',
    stagedUpshotVersion: '3.5.0',
    stagedBuildHash: 'cccccccccccccccc',
  });
  stale = findAll(root, '.brand-version-stale');
  assert.equal(stale.length, 1);
  assert.equal(stale[0].textContent, 'Server outdated · Restart');
  assert.equal(findAll(root, '.brand-version-drift').length, 0);
  controller.destroy();

  // Scenario B: Tab loaded from 3.5.0/aaaa, then server upgraded to 3.5.0/bbbb and later 3.6.0/cccc (no stagedBuildHash).
  const rootB = doc.createElement('main');
  const initialOld = {
    version: 1,
    upshotVersion: '3.5.0',
    buildHash: 'aaaaaaaaaaaaaaaa',
    observedAt: '2026-12-19T00:00:00Z',
    projects: [],
    pools: [],
  };
  const controllerB = mountWorkView(rootB, initialOld, {
    document: doc,
    reloadPage: () => { reloadCalls += 1; },
  });

  // Same SemVer, newer buildHash -> clickable "Update ready · Reload".
  controllerB.update({
    ...initialOld,
    upshotVersion: '3.5.0',
    buildHash: 'bbbbbbbbbbbbbbbb',
  });
  let driftBtns = findAll(rootB, '.brand-version-drift');
  assert.equal(driftBtns.length, 1);
  assert.equal(driftBtns[0].tagName, 'BUTTON');
  assert.equal(driftBtns[0].textContent, 'Update ready · Reload');
  assert.equal(findAll(rootB, '.brand-version-stale').length, 0);
  driftBtns[0].click();
  assert.equal(reloadCalls, 1);

  // Newer SemVer -> clickable "v3.6.0 ready · Reload".
  controllerB.update({
    ...initialOld,
    upshotVersion: '3.6.0',
    buildHash: 'cccccccccccccccc',
  });
  driftBtns = findAll(rootB, '.brand-version-drift');
  assert.equal(driftBtns.length, 1);
  assert.equal(driftBtns[0].textContent, 'v3.6.0 ready · Reload');
  driftBtns[0].click();
  assert.equal(reloadCalls, 2);

  controllerB.destroy();

  // Scenario C: Older staged HTML (3.4.0 / dddd) sitting on disk under a newer running server (3.5.0 / aaaa) ->
  // api.mjs sets stagedBehindServer: true, so remounting from the older HTML must NOT show a looping Reload button.
  const rootC = doc.createElement('main');
  const initialOlderDisk = {
    version: 1,
    upshotVersion: '3.4.0',
    buildHash: 'dddddddddddddddd',
    observedAt: '2026-12-19T00:00:00Z',
    projects: [],
    pools: [],
  };
  const controllerC = mountWorkView(rootC, initialOlderDisk, {
    document: doc,
    reloadPage: () => { reloadCalls += 1; },
  });
  controllerC.update({
    ...initialOlderDisk,
    upshotVersion: '3.5.0',
    buildHash: 'aaaaaaaaaaaaaaaa',
    stagedBehindServer: true,
  });
  assert.equal(findAll(rootC, '.brand-version-drift').length, 0, 'older staged disk assets must not trigger a looping Reload button');
  assert.equal(findAll(rootC, '.brand-version-stale').length, 0);
  controllerC.destroy();

  // Ensure work-view.js stays free of DOM HTML sinks and inline style attribute strings.
  const viewSource = readFileSync(new URL('../assets/work-dashboard/work-view.js', import.meta.url), 'utf8');
  assert.doesNotMatch(viewSource, /\.(?:innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write/);
  assert.doesNotMatch(viewSource, /setAttribute\(\s*['"]style['"]/);
});
