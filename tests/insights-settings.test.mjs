import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import * as insightsPanel from '../assets/work-dashboard/insights-view.js';
import * as settingsPanel from '../assets/work-dashboard/settings-view.js';
import { createApiClient } from '../assets/work-dashboard/work-model.js';
import { mountWorkView } from '../assets/work-dashboard/work-view.js';
import { openLearningStore } from '../tools/routing/learning.mjs';
import { readRoutingPreferences } from '../tools/routing/preferences.mjs';
import { listCapacity } from '../tools/dashboard/capacity-store.mjs';
import { readUiPrefs } from '../tools/dashboard/ui-prefs.mjs';

const require = createRequire(import.meta.url);
const { createPreviewServer } = require('../skills/upshot-plan/scripts/server.cjs');
const cli = fileURLToPath(new URL('../tools/upshot.mjs', import.meta.url));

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
      placeholder: '',
      href: '',
      target: '',
      rel: '',
      open: false,
      hidden: false,
      disabled: false,
      selected: false,
      tabIndex: 0,
      scrollTop: 0,
      selectionStart: 0,
      selectionEnd: 0,
      textContent: '',
      children: [],
      parentNode: null,
      ownerDocument: null,
      focus() { doc.activeElement = node; },
      setSelectionRange(start, end) {
        node.selectionStart = start;
        node.selectionEnd = end;
      },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === node) return true;
          cur = cur.parentNode;
        }
        return false;
      },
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
        const list = listeners.get(type);
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
      dispatch(type, event = {}) {
        if (type === 'click' && node.disabled) return;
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
    if (selector.startsWith('.')) {
      return selector.slice(1).split('.').every(cls => node.classList.contains(cls));
    }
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
    activeElement: null,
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
  };
  return { doc, findAll };
}

function collectText(node) {
  if (!node) return '';
  return [node.textContent, ...node.children.map(collectText)].filter(Boolean).join(' ');
}

function flushAsync() {
  return new Promise(resolve => setImmediate(resolve));
}

async function waitFor(check, timeoutMs = 3000) {
  const stopAt = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() <= stopAt) {
    try {
      const res = check();
      if (res !== false) return res;
    } catch (err) {
      lastErr = err;
    }
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  if (lastErr) throw lastErr;
  throw new Error('Timed out waiting for condition.');
}

function httpRequest(info, reqPath, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: info.host,
      port: info.port,
      path: reqPath,
      method,
      headers,
      agent: false,
      timeout: 5000,
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          // non-JSON response
        }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('timeout', () => req.destroy(new Error('request timed out')));
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

test('insights-view.js and settings-view.js export ready=true and unlock Shell C header buttons', () => {
  assert.equal(insightsPanel.ready, true);
  assert.equal(settingsPanel.ready, true);
  assert.equal(typeof insightsPanel.mountPanel, 'function');
  assert.equal(typeof settingsPanel.mountPanel, 'function');

  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const controller = mountWorkView(root, { observedAt: '2026-12-16T12:00:00Z', projects: [], pools: [] }, {
    document: doc,
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });
  const tabs = findAll(root, '.icon-tab');
  assert.deepEqual(tabs.map(b => b.textContent), ['✦ Insights', '⚙ Settings']);
  controller.destroy();
});

test('Wilson CI row formatting covers Preferred, Overlapping, Need 10 samples, Single model, interval===null, Paused, host separation, and learningError', () => {
  const preferredGroup = {
    role: 'worker',
    taskClass: 'implementation',
    difficulty: 'routine',
    host: 'claude-code',
    preferredModelRevision: 'claude-sonnet-4-6',
    reason: 'higher-first-pass-acceptance',
    candidates: [
      {
        modelRevision: 'claude-sonnet-4-6',
        samples: 12,
        firstPassAccepted: 12,
        cancellations: 1,
        infrastructureFailures: 0,
        rate: 1,
        interval: { lower: 0.76, upper: 1 },
      },
      {
        modelRevision: 'gpt-5.4',
        samples: 12,
        firstPassAccepted: 3,
        cancellations: 0,
        infrastructureFailures: 2,
        rate: 0.25,
        interval: { lower: 0.09, upper: 0.53 },
      },
    ],
  };

  const winnerRow = insightsPanel.formatWilsonRow(preferredGroup.candidates[0], preferredGroup, { enabled: true, minSamples: 10 });
  assert.equal(winnerRow.badge.label, 'Preferred');
  assert.equal(winnerRow.model.label, 'Claude Sonnet 4.6');
  assert.equal(winnerRow.provider, 'claude');
  assert.equal(winnerRow.interval.left, '76.0%');
  assert.equal(winnerRow.interval.width, '24.0%');
  assert.equal(winnerRow.interval.point, '100.0%');
  assert.equal(winnerRow.cancellations, 1);

  const loserRow = insightsPanel.formatWilsonRow(preferredGroup.candidates[1], preferredGroup, { enabled: true, minSamples: 10 });
  assert.equal(loserRow.badge.label, 'Outranked');
  assert.notEqual(loserRow.badge.label, 'Overlapping');

  const overlapGroup = {
    role: 'worker',
    taskClass: 'implementation',
    difficulty: 'routine',
    host: 'antigravity',
    preferredModelRevision: null,
    reason: 'overlapping-intervals',
    candidates: [
      { modelRevision: 'gemini-4-neon', samples: 10, firstPassAccepted: 8, cancellations: 0, infrastructureFailures: 0, rate: 0.8, interval: { lower: 0.49, upper: 0.94 } },
      { modelRevision: 'claude-sonnet-4-6', samples: 10, firstPassAccepted: 7, cancellations: 0, infrastructureFailures: 0, rate: 0.7, interval: { lower: 0.40, upper: 0.89 } },
    ],
  };
  const overlapRow = insightsPanel.formatWilsonRow(overlapGroup.candidates[1], overlapGroup, { enabled: true });
  assert.equal(overlapRow.badge.label, 'Overlapping');

  const needSamplesGroup = {
    role: 'review',
    taskClass: 'code',
    difficulty: 'difficult',
    host: null,
    preferredModelRevision: null,
    reason: 'insufficient-samples',
    candidates: [
      { modelRevision: 'gpt-5.4', samples: 6, firstPassAccepted: 5, cancellations: 0, infrastructureFailures: 0, rate: 5 / 6, interval: { lower: 0.44, upper: 0.97 } },
      { modelRevision: 'claude-opus-5-5', samples: 10, firstPassAccepted: 9, cancellations: 0, infrastructureFailures: 0, rate: 0.9, interval: { lower: 0.60, upper: 0.98 } },
    ],
  };
  const needRow = insightsPanel.formatWilsonRow(needSamplesGroup.candidates[0], needSamplesGroup, { enabled: true });
  assert.equal(needRow.badge.label, 'Need 10 samples');
  assert.equal(needRow.remainingSamples, 4);
  assert.match(needRow.statusNote, /Needs 4 more samples/);

  const singleModelGroup = {
    role: 'worker',
    taskClass: 'tests',
    difficulty: 'narrow',
    host: 'codex',
    preferredModelRevision: null,
    reason: 'fewer-than-two-candidates',
    candidates: [
      { modelRevision: 'gpt-5.4-codex', samples: 11, firstPassAccepted: 10, cancellations: 0, infrastructureFailures: 0, rate: 10 / 11, interval: { lower: 0.62, upper: 0.98 } },
    ],
  };
  const singleRow = insightsPanel.formatWilsonRow(singleModelGroup.candidates[0], singleModelGroup, { enabled: true });
  assert.equal(singleRow.badge.label, 'Single model');

  const nullIntervalGroup = {
    role: 'worker',
    taskClass: 'build',
    difficulty: 'routine',
    host: 'antigravity',
    preferredModelRevision: null,
    reason: 'fewer-than-two-candidates',
    candidates: [
      { modelRevision: 'gemini-4-hydrogen', samples: 0, firstPassAccepted: 0, cancellations: 2, infrastructureFailures: 3, rate: null, interval: null },
    ],
  };
  const nullRow = insightsPanel.formatWilsonRow(nullIntervalGroup.candidates[0], nullIntervalGroup, { enabled: true });
  assert.equal(nullRow.interval, null);
  assert.equal(nullRow.badge.label, 'Cancellations / failures only');
  assert.equal(nullRow.cancellations, 2);
  assert.equal(nullRow.infrastructureFailures, 3);

  const pausedRow = insightsPanel.formatWilsonRow(preferredGroup.candidates[0], preferredGroup, { enabled: false, chosen: true });
  assert.equal(pausedRow.badge.label, 'Paused');

  // Verify host separation and DOM rendering including learningError banner & CSSOM variables.
  const { doc, findAll } = createMockDom();
  const container = doc.createElement('div');
  const learning = {
    enabled: true,
    chosen: true,
    totalOutcomes: 39,
    minSamples: 10,
    projectIds: [{ projectId: 'proj-learn-1', count: 39 }],
    groups: [preferredGroup, overlapGroup, nullIntervalGroup],
    error: 'Could not open outcomes.sqlite: database locked',
  };
  const handle = insightsPanel.mountPanel(container, {
    snapshot: {
      observedAt: '2026-12-16T12:00:00Z',
      insights: { learning, routing: null, profiles: [] },
    },
  }, {});

  const text = collectText(container);
  assert.match(text, /Recorded outcomes grouped by \(role, taskClass, difficulty, host\)/);
  assert.match(text, /distinct from live route eligibility/);
  assert.match(text, /database locked/);
  const hostChips = findAll(container, '.wilson-host-chip').map(n => n.textContent);
  assert.deepEqual(hostChips, ['Claude Code', 'Antigravity', 'Antigravity']);
  assert.equal(findAll(container, '.ci-track.empty').length, 1);
  const firstBand = findAll(container, '.ci-band')[0];
  assert.equal(firstBand.style.getPropertyValue('--l'), '76.0%');
  assert.equal(firstBand.style.getPropertyValue('--w'), '24.0%');
  const firstDot = findAll(container, '.ci-dot')[0];
  assert.equal(firstDot.style.getPropertyValue('--p'), '100.0%');
  handle.destroy();
});

test('Insights displays merged policy stack, active/expired overrides, error banners, and profiles grouped by host and role', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const routing = {
    personal: {
      strategy: 'conserve',
      prefer: [{ modelProvider: 'anthropic' }],
      limits: { allowMetered: true, maxCost: { amount: 5, currency: 'USD' } },
      override: { strategy: 'utilize', expiresAt: now + 3 * 3600_000 },
    },
    personalRaw: { version: 1, strategy: 'conserve' },
    personalRevision: 'a'.repeat(64),
    personalError: null,
    projects: [
      {
        id: 'atlas',
        name: 'Atlas',
        project: {
          pin: { host: 'claude-code' },
          limits: { allowMetered: false, maxCost: { amount: 2, currency: 'USD' } },
          override: { strategy: 'quality', expiresAt: now - 60_000 },
        },
        projectError: null,
        effective: {
          preferences: {
            project: { pin: { host: 'claude-code' } },
            personal: {
              strategy: 'conserve',
              prefer: [{ modelProvider: 'anthropic' }],
              override: { strategy: 'utilize', expiresAt: now + 3 * 3600_000 },
            },
          },
          limits: { allowMetered: false, maxCost: { amount: 2, currency: 'USD' } },
          notes: [{ code: 'override-expired', scope: 'project' }],
        },
      },
      {
        id: 'broken',
        name: 'Broken',
        project: null,
        projectError: 'Refused .upshot-routing.json: symlinks and hardlinks are not allowed.',
        effective: { preferences: {}, limits: {}, notes: [] },
      },
    ],
  };

  const stack = insightsPanel.formatPolicyStack(routing, 'atlas', now);
  assert.equal(stack.strategy, 'utilize');
  assert.equal(stack.strategySource, 'personal override');
  assert.equal(stack.allowMetered, false);
  assert.equal(stack.maxCostLabel, '2 USD');
  assert.equal(stack.pins.length, 1);
  assert.equal(stack.pins[0].text, 'host=claude-code');
  assert.equal(stack.overrides.length, 2);
  assert.equal(stack.overrides.some(o => o.scope === 'personal' && o.active && /expires in 3h/.test(o.summary)), true);
  assert.equal(stack.overrides.some(o => o.scope === 'project' && o.expired), true);

  const brokenStack = insightsPanel.formatPolicyStack(routing, 'broken', now);
  assert.match(brokenStack.projectError, /symlinks/);

  const profiles = [
    { host: 'antigravity', modelProvider: 'google', family: 'neon', key: 'worker.difficult', quality: 2, default: true },
    { host: 'claude-code', modelProvider: 'anthropic', family: 'opus', key: 'planner', quality: 2, default: true },
    { host: 'claude-code', modelProvider: 'anthropic', family: 'fable', key: 'planner.deep', quality: 2, default: true },
    { host: 'claude-code', modelProvider: 'anthropic', family: 'opus', key: 'planner.deep', quality: 1, default: false },
    { host: 'codex', modelProvider: 'openai', family: 'astra', key: 'planner', quality: 2, default: true },
  ];
  const grouped = insightsPanel.groupProfilesByHost(profiles);
  assert.deepEqual(grouped.map(g => g.hostLabel), ['Claude Code', 'Codex', 'Antigravity']);
  assert.equal(grouped[0].roles[0].roleLabel, 'Planner');
  assert.deepEqual(grouped[0].roles[0].entries.map(e => [e.label, e.quality, e.isDefault]), [
    ['Opus', 2, true],
  ]);
  assert.deepEqual(grouped[0].roles.map(r => r.roleLabel), ['Planner', 'Deep planner']);
  assert.deepEqual(grouped[0].roles[1].entries.map(e => [e.label, e.quality, e.isDefault]), [
    ['Fable', 2, true],
    ['Opus', 1, false],
  ]);

  const { doc } = createMockDom();
  const container = doc.createElement('div');
  const handle = insightsPanel.mountPanel(container, {
    projectId: 'broken',
    snapshot: {
      observedAt: '2026-12-16T12:00:00Z',
      insights: {
        learning: { enabled: false, chosen: false, totalOutcomes: 0, projectIds: [], groups: [], error: null },
        routing,
        profiles,
      },
    },
  }, {});
  const text = collectText(container);
  assert.match(text, /Read-only/);
  assert.match(text, /symlinks and hardlinks are not allowed/);
  assert.match(text, /Claude Code/);
  assert.match(text, /Antigravity/);
  assert.match(text, /Q2/);
  assert.match(text, /Default/);
  handle.destroy();
});

test('patchPersonalPreferences preserves unknown keys like fallback and avoids client-side schema duplication', () => {
  const personalRaw = {
    version: 1,
    strategy: 'balanced',
    fallback: { onQuota: 'next-host', chain: ['claude-code', 'codex'] },
    limits: { allowMetered: false, futureBudgetRule: 'keep-me' },
  };
  const patched = settingsPanel.patchPersonalPreferences(personalRaw, {
    strategy: 'quality',
    pinText: 'modelProvider=anthropic, host=claude-code',
    allowText: 'modelProvider=anthropic\nmodelProvider=google',
    preferText: 'modelId=claude-opus-5-5',
    allowMetered: true,
    maxCostAmount: '3.5',
    maxCostCurrency: 'usd',
    overrideStrategy: 'utilize',
    overridePinText: '',
    overrideAllowText: '',
    overridePreferText: '',
    overrideExpiresAt: '2026-12-21T22:00:00Z',
  });
  assert.equal(patched.ok, true);
  assert.deepEqual(patched.payload.fallback, { onQuota: 'next-host', chain: ['claude-code', 'codex'] });
  assert.equal(patched.payload.limits.futureBudgetRule, 'keep-me');
  assert.equal(patched.payload.strategy, 'quality');
  assert.deepEqual(patched.payload.pin, { modelProvider: 'anthropic', host: 'claude-code' });
  assert.deepEqual(patched.payload.allow, [{ modelProvider: 'anthropic' }, { modelProvider: 'google' }]);
  assert.deepEqual(patched.payload.prefer, [{ modelId: 'claude-opus-5-5' }]);
  assert.equal(patched.payload.limits.allowMetered, true);
  assert.deepEqual(patched.payload.limits.maxCost, { amount: 3.5, currency: 'USD' });
  assert.deepEqual(patched.payload.override, { strategy: 'utilize', expiresAt: '2026-12-21T22:00:00Z' });

  // Unrecognized filter key is passed through to the server validator rather than rejected by a duplicated client schema.
  const unknownField = settingsPanel.patchPersonalPreferences(personalRaw, {
    strategy: 'balanced',
    pinText: 'notARealField=foo',
  });
  assert.equal(unknownField.ok, true);
  assert.deepEqual(unknownField.payload.pin, { notARealField: 'foo' });
  assert.deepEqual(unknownField.payload.fallback, personalRaw.fallback);
});

test('manual capacity payload builder enforces canonical windows for Codex, Claude, and Antigravity', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const known = settingsPanel.extractKnownCapacityPools({
    pools: [
      { id: '["codex-chatgpt:demo:codex","300 min"]', groupId: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', window: '300 min', remaining: 64 },
      { id: '["codex-chatgpt:demo:codex","10080 min"]', groupId: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', window: '10080 min', remaining: 80 },
      { id: '["claude-subscription:acct-a","five_hour"]', groupId: 'claude-subscription:acct-a', name: 'Claude subscription', window: 'five_hour', remaining: 25 },
      { id: '["antigravity:acct-a:gemini","five_hour"]', groupId: 'antigravity:acct-a:gemini', name: 'Antigravity · Gemini Models', window: 'five_hour', remaining: 90 },
    ],
  });
  assert.equal(known.length, 3);

  const codexBuilt = settingsPanel.buildManualCapacityPayload({
    poolId: 'codex-chatgpt:demo:codex',
    provider: 'codex',
    scope: 'demo',
    windows: {
      '300 min': { remaining: '55', resetAt: '+4h' },
      '10080 min': { remaining: '78', resetAt: '' },
    },
  }, now);
  assert.equal(codexBuilt.ok, true);
  assert.equal(codexBuilt.payload.action, 'save');
  assert.equal(codexBuilt.payload.provider, 'manual');
  assert.equal(codexBuilt.payload.reading.scope, settingsPanel.poolStorageScope('codex-chatgpt:demo:codex'));
  assert.match(codexBuilt.payload.reading.scope, settingsPanel.SCOPE_PATTERN);
  assert.equal(codexBuilt.payload.reading.pools[0].poolId, 'codex-chatgpt:demo:codex');
  assert.deepEqual(codexBuilt.payload.reading.pools[0].windows, [
    { window: '300 min', remaining: 55, resetsAt: now + 4 * 3600_000 },
    { window: '10080 min', remaining: 78 },
  ]);

  const claudeBuilt = settingsPanel.buildManualCapacityPayload({
    provider: 'claude',
    scope: 'acct-b',
    windows: {
      five_hour: { remaining: '40', resetAt: '2026-12-16T17:00:00Z' },
      seven_day: { remaining: '85', resetAt: '' },
    },
  }, now);
  assert.equal(claudeBuilt.ok, true);
  assert.equal(claudeBuilt.payload.reading.scope, settingsPanel.poolStorageScope('claude-subscription:acct-b'));
  assert.equal(claudeBuilt.payload.reading.pools[0].poolId, 'claude-subscription:acct-b');
  assert.deepEqual(claudeBuilt.payload.reading.pools[0].windows.map(w => w.window), ['five_hour', 'seven_day']);

  const agBuilt = settingsPanel.buildManualCapacityPayload({
    provider: 'antigravity',
    scope: 'acct-c',
    group: 'claude_gpt',
    windows: {
      five_hour: { remaining: '100', resetAt: '' },
      weekly: { remaining: '62', resetAt: '+2d' },
    },
  }, now);
  assert.equal(agBuilt.ok, true);
  assert.equal(agBuilt.payload.reading.scope, settingsPanel.poolStorageScope('antigravity:acct-c:claude_gpt'));
  assert.equal(agBuilt.payload.reading.pools[0].poolId, 'antigravity:acct-c:claude_gpt');
  assert.notEqual(
    settingsPanel.poolStorageScope('antigravity:acct-c:gemini'),
    settingsPanel.poolStorageScope('antigravity:acct-c:claude_gpt'),
  );
  assert.deepEqual(agBuilt.payload.reading.pools[0].windows, [
    { window: 'five_hour', remaining: 100 },
    { window: 'weekly', remaining: 62, resetsAt: now + 2 * 24 * 3600_000 },
  ]);

  assert.deepEqual(settingsPanel.buildClearCapacityPayload({ all: true }), { action: 'clear', all: true });
  assert.deepEqual(settingsPanel.buildClearCapacityPayload({ provider: 'codex', scope: 'demo' }), {
    action: 'clear',
    provider: 'codex',
    scope: 'demo',
  });
  assert.equal(settingsPanel.buildClearCapacityPayload({ provider: 'codex', scope: '' }), null);
  assert.deepEqual(
    settingsPanel.buildClearCapacityPayload({ poolId: 'antigravity:acct-c:gemini', manualOnly: true }),
    { action: 'clear', provider: 'manual', scope: settingsPanel.poolStorageScope('antigravity:acct-c:gemini') },
  );
});

test('Settings handles 409 Conflict (reload/reapply) and 503 read-only without discarding form input, learning projectIds isolation, UI prefs, and read-only mode', async () => {
  const { doc, findAll } = createMockDom();
  const container = doc.createElement('div');
  const posts = [];
  const appliedPrefs = [];
  let refreshCount = 0;

  const rev1 = '1'.repeat(64);
  const rev2 = '2'.repeat(64);
  const rev3 = '3'.repeat(64);
  let snapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{ id: 'registry-hash-deadbeef', name: 'Atlas' }],
    pools: [],
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'list' },
    uiPrefsRevision: null,
    insights: {
      learning: {
        enabled: true,
        chosen: true,
        totalOutcomes: 7,
        projectIds: [{ projectId: 'opaque-learn-proj', count: 7 }],
        groups: [],
        error: null,
      },
      routing: {
        personal: { strategy: 'balanced' },
        personalRaw: { version: 1, strategy: 'balanced', fallback: { onQuota: 'next-host' } },
        personalRevision: rev1,
        personalError: null,
        projects: [],
      },
      profiles: [],
    },
  };

  let nextRoutingResponse = { ok: false, status: 409, code: 'REVISION_CONFLICT', error: 'Changed on disk.', data: { currentRevision: rev2 } };
  let panelHandle;
  const host = {
    api: {
      available: true,
      async post(path, payload) {
        posts.push({ path, payload });
        if (path === '/api/settings' && payload.target === 'routing' && payload.action === 'save') {
          return nextRoutingResponse;
        }
        if (path === '/api/settings' && payload.target === 'ui-prefs') {
          return { ok: true, status: 200, data: { ok: true, prefs: payload.payload, revision: 'u'.repeat(64) } };
        }
        if (path === '/api/learning' && payload.action === 'forget-project') {
          return { ok: true, status: 200, data: { ok: true, deleted: 7 } };
        }
        if (path === '/api/learning' && payload.action === 'reset') {
          return { ok: true, status: 200, data: { ok: true, deleted: 7 } };
        }
        return { ok: true, status: 200, data: { ok: true } };
      },
      async refresh() {
        refreshCount += 1;
        snapshot = {
          ...snapshot,
          insights: {
            ...snapshot.insights,
            routing: {
              ...snapshot.insights.routing,
              personalRaw: { version: 1, strategy: 'conserve', fallback: { onQuota: 'next-host' } },
              personalRevision: rev2,
            },
          },
        };
        panelHandle.update({ snapshot, uiPrefs: snapshot.uiPrefs, apiAvailable: true });
        return { ok: true, data: snapshot };
      },
    },
    shell: {
      applyUiPrefs(prefs) { appliedPrefs.push(prefs); },
    },
  };

  panelHandle = settingsPanel.mountPanel(container, { snapshot, uiPrefs: snapshot.uiPrefs, apiAvailable: true }, host);

  // 1. Learning forget-project dropdown MUST contain only insights.learning.projectIds, never registry hash.
  const forgetSel = container.querySelector('#set-forget-project');
  assert.deepEqual(forgetSel.children.map(o => o.value), ['opaque-learn-proj']);
  assert.doesNotMatch(collectText(forgetSel), /registry-hash-deadbeef/);

  // 2. Edit routing pin & strategy, trigger 409 Conflict -> form input must be preserved!
  const pinInput = container.querySelector('#set-routing-pin');
  pinInput.value = 'modelProvider=anthropic';
  pinInput.dispatch('input');
  const saveBtn = findAll(container, '.btn-primary').find(b => b.textContent === 'Save local config');
  saveBtn.click();
  await flushAsync();

  assert.equal(posts[0].payload.expectedRevision, rev1);
  assert.deepEqual(posts[0].payload.payload.fallback, { onQuota: 'next-host' });
  assert.equal(container.querySelector('#set-routing-pin').value, 'modelProvider=anthropic', '409 must not discard form input');
  assert.match(collectText(container), /Reapply my edits/);

  // Click Reapply my edits -> refreshes to rev2 and saves preserved input with expectedRevision=rev2!
  nextRoutingResponse = { ok: true, status: 200, data: { ok: true, revision: rev3 } };
  const reapplyBtn = findAll(container, '.btn-primary').find(b => b.textContent === 'Reapply my edits');
  reapplyBtn.click();
  await flushAsync();
  await flushAsync();
  assert.equal(posts[1].payload.expectedRevision, rev2);
  assert.deepEqual(posts[1].payload.payload.pin, { modelProvider: 'anthropic' });

  // 3. Trigger 503 READ_ONLY_STORAGE -> preserves form input and shows read-only banner.
  const pinInput2 = container.querySelector('#set-routing-pin');
  pinInput2.value = 'host=codex';
  pinInput2.dispatch('input');
  nextRoutingResponse = { ok: false, status: 503, code: 'READ_ONLY_STORAGE', error: 'Personal local storage is read-only.' };
  findAll(container, '.btn-primary').find(b => b.textContent === 'Save local config').click();
  await flushAsync();
  assert.equal(container.querySelector('#set-routing-pin').value, 'host=codex', '503 must not discard form input');
  assert.match(collectText(container), /read-only/i);

  // 4. Forget project uses opaque-learn-proj and reports exact server deleted count (7).
  findAll(container, '.btn-secondary').find(b => b.textContent === 'Forget project').click();
  await flushAsync();
  assert.deepEqual(posts.find(p => p.path === '/api/learning' && p.payload.action === 'forget-project').payload, {
    action: 'forget-project',
    projectId: 'opaque-learn-proj',
  });
  assert.match(collectText(container), /Forgot 7 outcomes for opaque-learn-proj/);

  // 5. Reset requires two-step inline confirmation before posting confirm: true.
  findAll(container, '.btn-danger').find(b => b.textContent === 'Reset all').click();
  assert.equal(posts.some(p => p.payload?.action === 'reset'), false, 'first click must only open inline confirm');
  findAll(container, '.btn-danger').find(b => b.textContent === 'Confirm reset').click();
  await flushAsync();
  assert.deepEqual(posts.find(p => p.payload?.action === 'reset').payload, { action: 'reset', confirm: true });

  // 6. UI preferences apply immediately through host.shell.applyUiPrefs and trigger host.api.refresh().
  const prevRefresh = refreshCount;
  findAll(container, 'button').find(b => b.textContent === 'UTC').click();
  findAll(container, '.btn-primary').find(b => b.textContent === 'Save UI defaults').click();
  await flushAsync();
  assert.equal(appliedPrefs.length, 1);
  assert.equal(appliedPrefs[0].timeZoneMode, 'utc');
  assert.ok(refreshCount > prevRefresh);
  panelHandle.destroy();

  // 7. Read-only fallback when host.api.available === false disables all write controls.
  const roContainer = doc.createElement('div');
  const roPosts = [];
  const roHandle = settingsPanel.mountPanel(roContainer, { snapshot, uiPrefs: snapshot.uiPrefs, apiAvailable: false }, {
    api: { available: false, post: async (...a) => { roPosts.push(a); } },
    shell: {},
  });
  assert.match(collectText(roContainer), /Read-only mode/i);
  const allButtons = findAll(roContainer, 'button');
  assert.ok(allButtons.length > 0);
  assert.equal(allButtons.every(b => b.disabled === true), true, 'every button must be disabled in read-only mode');
  const allInputs = findAll(roContainer, 'input');
  assert.equal(allInputs.every(i => i.disabled === true), true, 'every input must be disabled in read-only mode');
  for (const b of allButtons) b.click();
  await flushAsync();
  assert.equal(roPosts.length, 0);
  roHandle.destroy();
});

test('end-to-end persistence of Settings and Insights against Slice 2 loopback server', async (t) => {
  const scratch = mkdtempSync(join(temporaryDirectory(), 'upshot-s6-e2e-'));
  const cleanups = [];
  t.after(async () => {
    for (const fn of cleanups.reverse()) await fn();
    rmSync(scratch, { recursive: true, force: true });
  });

  const home = join(scratch, 'home');
  mkdirSync(home, { mode: 0o700 });
  const canonicalHome = realpathSync.native(home);
  const env = { ...process.env, HOME: canonicalHome, USERPROFILE: canonicalHome };

  const atlasRoot = join(scratch, 'atlas');
  cpSync(new URL('./fixtures/slice-browser/', import.meta.url), atlasRoot, { recursive: true });
  execFileSync('git', ['init', '-q', atlasRoot]);
  const canonicalAtlas = realpathSync.native(atlasRoot);

  const runCli = (...args) => {
    const res = spawnSync(process.execPath, [cli, 'dashboard', ...args], { cwd: scratch, env, encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    return JSON.parse(res.stdout);
  };

  runCli('register', canonicalAtlas, '--name', 'Atlas');

  // Seed local learning store with a distinct learning projectId (NOT the dashboard registry hash).
  const store = openLearningStore(canonicalHome);
  store.setEnabled(true);
  for (let i = 0; i < 10; i += 1) {
    store.record({
      projectId: 'learning-proj-atlas',
      taskId: `task-neon-${i}`,
      role: 'worker',
      taskClass: 'implementation',
      difficulty: 'routine',
      modelRevision: 'google:gemini-4-neon',
      result: 'accepted',
      attempts: 1,
      rework: 0,
    });
    store.record({
      projectId: 'learning-proj-atlas',
      taskId: `task-sonnet-${i}`,
      role: 'worker',
      taskClass: 'implementation',
      difficulty: 'routine',
      modelRevision: 'anthropic:claude-sonnet-4-6',
      result: i < 2 ? 'accepted' : 'rejected',
      attempts: 1,
      rework: 0,
    });
  }

  const { sessionDir } = runCli('snapshot', '--stage');
  const preview = createPreviewServer({ sessionDir, home: canonicalHome });
  const info = await preview.start();
  cleanups.push(() => preview.stop('test complete'));

  // Authenticate via keyed bootstrap URL -> HttpOnly cookie + CSRF meta tag.
  const key = new URL(info.url).searchParams.get('key');
  const boot = await httpRequest(info, `/?key=${encodeURIComponent(key)}`);
  assert.equal(boot.status, 200);
  const cookie = boot.headers['set-cookie'][0].split(';')[0];
  const page = await httpRequest(info, '/', { headers: { Cookie: cookie } });
  assert.equal(page.status, 200);
  const csrf = page.text.match(/<meta\s+name="upshot-csrf"\s+content="([a-f0-9]{64})">/)?.[1];
  assert.ok(csrf, 'expected CSRF token on live dashboard');

  const hostHeader = `${info.url_host}:${info.port}`;
  const originHeader = `http://${hostHeader}`;

  // Injectable fetch adapter talking to the live loopback server with real cookie/Host/Origin/CSRF.
  const liveFetch = async (url, init = {}) => {
    const headers = {
      Cookie: cookie,
      Host: hostHeader,
      Origin: originHeader,
      'Sec-Fetch-Site': 'same-origin',
      ...(init.headers ?? {}),
    };
    const res = await httpRequest(info, url, {
      method: init.method || 'GET',
      headers,
      body: init.body,
    });
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      headers: {
        get: name => res.headers[name.toLowerCase()] ?? null,
      },
      json: async () => res.json,
    };
  };

  const apiClient = createApiClient({ readCsrf: () => csrf, fetch: liveFetch });
  const initialSnapRes = await apiClient.fetchSnapshot();
  assert.equal(initialSnapRes.ok, true);

  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const controller = mountWorkView(root, initialSnapRes.data, {
    document: doc,
    apiClient,
  });
  cleanups.push(() => controller.destroy());

  // 1. Open Insights panel -> verify real learning Wilson CI Preferred badge & curated profiles.
  findAll(root, '.icon-tab').find(b => b.textContent.includes('Insights')).click();
  const insightsText = collectText(root);
  assert.match(insightsText, /Gemini 4 Neon/);
  assert.match(insightsText, /Preferred/);
  assert.match(insightsText, /10\/10 first-pass \(100%\)/);
  assert.match(insightsText, /Curated model profiles/);

  // 2. Open Settings panel -> save personal routing preferences -> verify on-disk persistence!
  findAll(root, '.icon-tab').find(b => b.textContent.includes('Settings')).click();
  findAll(root.querySelector('.panel-host'), 'button').find(b => b.textContent === 'quality').click();
  const pinInput = root.querySelector('#set-routing-pin');
  pinInput.value = 'modelProvider=anthropic';
  pinInput.dispatch('input');
  findAll(root.querySelector('.panel-host'), '.btn-primary').find(b => b.textContent === 'Save local config').click();
  await waitFor(() => {
    const saved = readRoutingPreferences({ home: canonicalHome });
    const btn = findAll(root.querySelector('.panel-host'), '.btn-primary').find(b => b.textContent === 'Save local config');
    return saved.personal?.strategy === 'quality'
      && saved.personal?.pin?.modelProvider === 'anthropic'
      && Boolean(btn && !btn.disabled);
  });

  // 3. Simulate external disk edit -> next save returns 409 Conflict, preserves input, and Reapply succeeds!
  const prefPath = join(canonicalHome, '.upshot-routing', 'preferences.json');
  writeFileSync(prefPath, JSON.stringify({ version: 1, strategy: 'conserve' }, null, 2) + '\n');
  const pinInputEdit = root.querySelector('#set-routing-pin');
  pinInputEdit.value = 'modelProvider=google';
  pinInputEdit.dispatch('input');
  findAll(root.querySelector('.panel-host'), '.btn-primary').find(b => b.textContent === 'Save local config').click();
  await waitFor(() => /Reapply my edits/.test(collectText(root)));
  assert.equal(root.querySelector('#set-routing-pin').value, 'modelProvider=google');

  findAll(root.querySelector('.panel-host'), '.btn-primary').find(b => b.textContent === 'Reapply my edits').click();
  await waitFor(() => readRoutingPreferences({ home: canonicalHome }).personal?.pin?.modelProvider === 'google');

  // 4. Save UI preferences -> persists to ~/.upshot-dashboard/ui-prefs.json and updates controller state!
  const panelHost = root.querySelector('.panel-host');
  findAll(panelHost, 'button').find(b => b.textContent === '30s').click();
  findAll(panelHost, 'button').find(b => b.textContent === 'UTC').click();
  findAll(panelHost, 'button').find(b => b.textContent === 'Board').click();
  findAll(panelHost, '.btn-primary').find(b => b.textContent === 'Save UI defaults').click();
  await waitFor(() => {
    const diskUi = readUiPrefs(join(canonicalHome, '.upshot-dashboard'));
    return diskUi.prefs.refreshIntervalSec === 30
      && diskUi.prefs.timeZoneMode === 'utc'
      && diskUi.prefs.defaultView === 'board'
      && controller.getState().uiPrefs.timeZoneMode === 'utc';
  });

  // 5. Save manual Codex capacity reading -> persists under ~/.upshot-dashboard/capacity/ and appears in snapshot!
  const scopeInput = root.querySelector('#set-cap-scope');
  scopeInput.value = 'demo';
  scopeInput.dispatch('input');
  const rem300 = root.querySelector('#set-cap-rem-300-min');
  rem300.value = '72';
  rem300.dispatch('input');
  findAll(root.querySelector('.panel-host'), '.btn-primary').find(b => b.textContent === 'Save reading').click();
  await waitFor(() => {
    const persistedCap = listCapacity(join(canonicalHome, '.upshot-dashboard'));
    return persistedCap.length === 1
      && persistedCap[0].scope === settingsPanel.poolStorageScope('codex-chatgpt:demo:codex')
      && persistedCap[0].pools[0].id === 'codex-chatgpt:demo:codex'
      && persistedCap[0].observations[0].remaining === 72;
  });

  // 6. Forget learning project using exact learning projectId -> verifies server deleted count (20) & empty DB!
  findAll(root.querySelector('.panel-host'), '.btn-secondary').find(b => b.textContent === 'Forget project').click();
  await waitFor(() => /Forgot 20 outcomes for learning-proj-atlas/.test(collectText(root)));
  assert.equal(openLearningStore(canonicalHome).inspect().outcomes.length, 0);

  // Tracked repository files stay completely untouched.
  assert.equal(readFileSync(join(canonicalAtlas, 'docs', 'plans.md'), 'utf8').length > 0, true);

  controller.destroy();
});

test('Finding 4 & 5: 3-state allowMetered omits limits on Unset and background update() preserves focus, selection, scroll, and select state', async () => {
  const { doc, findAll } = createMockDom();
  const container = doc.createElement('div');
  const posts = [];
  const snapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [],
    pools: [],
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'list' },
    uiPrefsRevision: null,
    insights: {
      learning: { enabled: false, chosen: false, totalOutcomes: 0, projectIds: [], groups: [], error: null },
      routing: {
        personal: null,
        personalRaw: { version: 1, strategy: 'balanced' },
        personalRevision: 'a'.repeat(64),
        personalError: null,
        projects: [],
      },
      profiles: [],
    },
  };
  const host = {
    api: {
      available: true,
      async post(path, payload) {
        posts.push({ path, payload });
        return { ok: true, status: 200, data: { ok: true, revision: 'b'.repeat(64) } };
      },
      async refresh() { return { ok: true, data: snapshot }; },
    },
    shell: { applyUiPrefs() {} },
  };

  const handle = settingsPanel.mountPanel(container, { snapshot, uiPrefs: snapshot.uiPrefs, apiAvailable: true }, host);

  // Finding 4: Unset -> Allow -> Unset omits `limits` completely.
  const allowBtn = findAll(container, 'button').find(b => b.textContent === 'Allow');
  const unsetBtn = findAll(container, 'button').find(b => b.textContent === 'Unset (inherit)');
  assert.equal(unsetBtn.getAttribute('aria-pressed'), 'true');
  allowBtn.click();
  findAll(container, 'button').find(b => b.textContent === 'Unset (inherit)').click();
  findAll(container, '.btn-primary').find(b => b.textContent === 'Save local config').click();
  await flushAsync();
  assert.equal(posts.length, 1);
  assert.equal(Object.hasOwn(posts[0].payload.payload, 'limits'), false, 'Unset allowMetered must omit empty limits');

  // Finding 5: Focusing #set-routing-allow with selection (2, 5) survives handle.update() without replacing DOM nodes.
  const allowTextarea = container.querySelector('#set-routing-allow');
  allowTextarea.value = 'modelProvider=anthropic';
  allowTextarea.dispatch('input');
  allowTextarea.focus();
  allowTextarea.setSelectionRange(2, 5);
  allowTextarea.scrollTop = 36;

  handle.update({ snapshot: structuredClone(snapshot), uiPrefs: snapshot.uiPrefs, apiAvailable: true });
  assert.equal(doc.activeElement, allowTextarea, 'active textarea must remain the exact same DOM node during background poll');
  assert.equal(allowTextarea.selectionStart, 2);
  assert.equal(allowTextarea.selectionEnd, 5);
  assert.equal(allowTextarea.scrollTop, 36);

  // Open <select> also survives background poll without being destroyed.
  const poolSelect = container.querySelector('#set-cap-pool');
  poolSelect.focus();
  handle.update({ snapshot: structuredClone(snapshot), uiPrefs: snapshot.uiPrefs, apiAvailable: true });
  assert.equal(doc.activeElement, poolSelect, 'focused select must not be replaced during background poll');

  // Leaving focus flushes any deferred render cleanly.
  doc.activeElement = null;
  container.dispatch('focusout');
  assert.notEqual(container.querySelector('#set-cap-pool'), poolSelect);
  handle.destroy();
});

test('Finding 7: Insights clarifies personal-only overview policy and flips expired timed overrides without a snapshot poll', async () => {
  const now = Date.now();
  const routing = {
    personal: {
      strategy: 'conserve',
      override: { strategy: 'utilize', expiresAt: now + 110 },
    },
    personalRaw: { version: 1, strategy: 'conserve' },
    personalRevision: null,
    personalError: null,
    projects: [
      { id: 'atlas', name: 'Atlas', project: { strategy: 'quality' }, projectError: null, effective: { preferences: { project: { strategy: 'quality' } }, limits: {}, notes: [] } },
      { id: 'grove', name: 'Grove', project: null, projectError: null, effective: { preferences: {}, limits: {}, notes: [] } },
    ],
  };

  // Multi-project overview (projectId === null) explicitly labels Personal routing policy & Personal only badge.
  const overviewStack = insightsPanel.formatPolicyStack(routing, null, now);
  assert.equal(overviewStack.scopeMode, 'personal-overview');
  assert.equal(overviewStack.headingTitle, 'Personal routing policy (select a project to inspect project overrides)');
  assert.equal(overviewStack.scopeBadge, 'Personal only');

  const { doc } = createMockDom();
  const container = doc.createElement('div');
  const handle = insightsPanel.mountPanel(container, {
    projectId: null,
    project: null,
    snapshot: {
      observedAt: new Date(now).toISOString(),
      projects: [{ id: 'atlas', name: 'Atlas' }, { id: 'grove', name: 'Grove' }],
      insights: {
        learning: { enabled: false, chosen: false, totalOutcomes: 0, projectIds: [], groups: [], error: null },
        routing,
        profiles: [],
      },
    },
  }, {});

  const initialText = collectText(container);
  assert.match(initialText, /Personal routing policy \(select a project to inspect project overrides\)/);
  assert.match(initialText, /Personal only/);
  assert.match(initialText, /expires in/);
  assert.match(initialText, /utilize \(personal override\)/);

  // Without any new snapshot poll, the live timer flips the override to Expired and reverts strategy to conserve.
  await waitFor(() => /Personal override expired/.test(collectText(container))
    && /conserve \(personal\)/.test(collectText(container)), 1500);

  handle.destroy();
});

test('Findings 1, 2, & 3 E2E: per-pool storage prevents overwrites, targeted clear isolates pools, blank scope refused, and stale past resetAt does not break single-window save', async (t) => {
  const scratch = mkdtempSync(join(temporaryDirectory(), 'upshot-s6-cap-e2e-'));
  const cleanups = [];
  t.after(async () => {
    for (const fn of cleanups.reverse()) await fn();
    rmSync(scratch, { recursive: true, force: true });
  });

  const home = join(scratch, 'home');
  mkdirSync(home, { mode: 0o700 });
  const canonicalHome = realpathSync.native(home);
  const env = { ...process.env, HOME: canonicalHome, USERPROFILE: canonicalHome };

  const atlasRoot = join(scratch, 'atlas');
  cpSync(new URL('./fixtures/slice-browser/', import.meta.url), atlasRoot, { recursive: true });
  execFileSync('git', ['init', '-q', atlasRoot]);
  const canonicalAtlas = realpathSync.native(atlasRoot);

  const runCli = (...args) => {
    const res = spawnSync(process.execPath, [cli, 'dashboard', ...args], { cwd: scratch, env, encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    return JSON.parse(res.stdout);
  };

  runCli('register', canonicalAtlas, '--name', 'Atlas');
  const { sessionDir } = runCli('snapshot', '--stage');
  const preview = createPreviewServer({ sessionDir, home: canonicalHome });
  const info = await preview.start();
  cleanups.push(() => preview.stop('test complete'));

  const key = new URL(info.url).searchParams.get('key');
  const boot = await httpRequest(info, `/?key=${encodeURIComponent(key)}`);
  const cookie = boot.headers['set-cookie'][0].split(';')[0];
  const page = await httpRequest(info, '/', { headers: { Cookie: cookie } });
  const csrf = page.text.match(/<meta\s+name="upshot-csrf"\s+content="([a-f0-9]{64})">/)?.[1];
  assert.ok(csrf);

  const hostHeader = `${info.url_host}:${info.port}`;
  const originHeader = `http://${hostHeader}`;
  const liveFetch = async (url, init = {}) => {
    const res = await httpRequest(info, url, {
      method: init.method || 'GET',
      headers: {
        Cookie: cookie,
        Host: hostHeader,
        Origin: originHeader,
        'Sec-Fetch-Site': 'same-origin',
        ...(init.headers ?? {}),
      },
      body: init.body,
    });
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      headers: { get: name => res.headers[name.toLowerCase()] ?? null },
      json: async () => res.json,
    };
  };

  const apiClient = createApiClient({ readCsrf: () => csrf, fetch: liveFetch });
  const now = Date.now();

  // Finding 1: Save antigravity:acct-a:gemini then antigravity:acct-a:claude_gpt -> BOTH coexist in GET /api/snapshot!
  const agGeminiPayload = settingsPanel.buildManualCapacityPayload({
    provider: 'antigravity',
    scope: 'acct-a',
    group: 'gemini',
    windows: { five_hour: { remaining: '75', resetAt: '+4h' } },
  }, now);
  assert.equal(agGeminiPayload.ok, true);
  assert.equal((await apiClient.post('/api/capacity', agGeminiPayload.payload)).ok, true);

  const agClaudePayload = settingsPanel.buildManualCapacityPayload({
    provider: 'antigravity',
    scope: 'acct-a',
    group: 'claude_gpt',
    windows: { five_hour: { remaining: '40', resetAt: '+3h' } },
  }, now);
  assert.equal(agClaudePayload.ok, true);
  assert.equal((await apiClient.post('/api/capacity', agClaudePayload.payload)).ok, true);

  const snapBoth = await apiClient.fetchSnapshot();
  assert.equal(snapBoth.ok, true);
  const geminiPool = snapBoth.data.pools.find(p => p.groupId === 'antigravity:acct-a:gemini' && p.window === 'five_hour');
  const claudePool = snapBoth.data.pools.find(p => p.groupId === 'antigravity:acct-a:claude_gpt' && p.window === 'five_hour');
  assert.equal(geminiPool?.remaining, 75, 'gemini pool must remain after saving claude_gpt');
  assert.equal(claudePool?.remaining, 40, 'claude_gpt pool must be saved alongside gemini');

  // Finding 2a: Persist Codex acct-a & acct-b, select New with blank scope, click Clear pool -> refused, zero cleared!
  const codexA = settingsPanel.buildManualCapacityPayload({
    provider: 'codex', scope: 'acct-a', limitId: 'codex', windows: { '300 min': { remaining: '60', resetAt: '' } },
  }, now);
  const codexB = settingsPanel.buildManualCapacityPayload({
    provider: 'codex', scope: 'acct-b', limitId: 'codex', windows: { '300 min': { remaining: '80', resetAt: '' } },
  }, now);
  assert.equal((await apiClient.post('/api/capacity', codexA.payload)).ok, true);
  assert.equal((await apiClient.post('/api/capacity', codexB.payload)).ok, true);

  const snap4 = await apiClient.fetchSnapshot();
  const { doc, findAll } = createMockDom();
  const container = doc.createElement('div');
  let panelHandle;
  const host = {
    api: {
      available: true,
      post: (path, payload) => apiClient.post(path, payload),
      async refresh() {
        const fresh = await apiClient.fetchSnapshot();
        if (fresh.ok) panelHandle.update({ snapshot: fresh.data, uiPrefs: fresh.data.uiPrefs, apiAvailable: true });
        return fresh;
      },
    },
    shell: { applyUiPrefs() {} },
  };
  panelHandle = settingsPanel.mountPanel(container, { snapshot: snap4.data, uiPrefs: snap4.data.uiPrefs, apiAvailable: true }, host);
  cleanups.push(() => panelHandle.destroy());

  const capSel = container.querySelector('#set-cap-pool');
  capSel.value = '__new__';
  capSel.dispatch('change');
  findAll(container, '.btn-secondary').find(b => b.textContent === 'Clear pool').click();
  await flushAsync();
  assert.match(collectText(container), /Select a pool or enter a scope token to clear/);
  const afterRefused = listCapacity(join(canonicalHome, '.upshot-dashboard'));
  assert.equal(afterRefused.length, 4, 'blank-scope clear must not delete any persisted capacity records');

  // Finding 2b: Select antigravity:acct-a:gemini and click Clear pool -> clears ONLY gemini, leaving claude_gpt intact!
  const capSel2 = container.querySelector('#set-cap-pool');
  capSel2.value = 'antigravity:acct-a:gemini';
  capSel2.dispatch('change');
  findAll(container, '.btn-secondary').find(b => b.textContent === 'Clear pool').click();
  await waitFor(() => {
    const records = listCapacity(join(canonicalHome, '.upshot-dashboard'));
    const ids = records.flatMap(r => r.pools.map(p => p.id));
    return !ids.includes('antigravity:acct-a:gemini') && ids.includes('antigravity:acct-a:claude_gpt');
  });

  // Finding 3: Snapshot with stale Codex pool whose 300 min resetAt is in the past -> edit ONLY 10080 min -> saves 200 with ONLY 10080 min!
  const pastIso = new Date(now - 2 * 3600_000).toISOString();
  const staleSnap = {
    ...snap4.data,
    pools: [{
      id: '["codex-chatgpt:acct-stale:codex","300 min"]',
      groupId: 'codex-chatgpt:acct-stale:codex',
      name: 'Codex ChatGPT',
      window: '300 min',
      remaining: 15,
      unit: '%',
      stale: true,
      resetAt: pastIso,
      observedAt: new Date(now - 3 * 3600_000).toISOString(),
    }],
  };
  panelHandle.update({ snapshot: staleSnap, uiPrefs: staleSnap.uiPrefs, apiAvailable: true });
  const capSel3 = container.querySelector('#set-cap-pool');
  capSel3.value = 'codex-chatgpt:acct-stale:codex';
  capSel3.dispatch('change');

  // Untouched stale window inputs MUST start blank (never prefilling past resetAt).
  assert.equal(container.querySelector('#set-cap-rem-300-min').value, '');
  assert.equal(container.querySelector('#set-cap-reset-300-min').value, '');
  assert.match(collectText(container), /Current: 15% · Stale · Reset elapsed/);

  const remWeekly = container.querySelector('#set-cap-rem-10080-min');
  remWeekly.value = '88';
  remWeekly.dispatch('input');
  findAll(container, '.btn-primary').find(b => b.textContent === 'Save reading').click();
  await waitFor(() => {
    const records = listCapacity(join(canonicalHome, '.upshot-dashboard'));
    const saved = records.find(r => r.pools.some(p => p.id === 'codex-chatgpt:acct-stale:codex'));
    return saved
      && saved.observations.length === 1
      && saved.observations[0].window === '10080 min'
      && saved.observations[0].remaining === 88;
  });
});

test('Settings mobile keyboard attributes and panels-view.css mobile ergonomics', () => {
  const { doc } = createMockDom();
  const container = doc.createElement('div');
  const snapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [],
    pools: [],
    uiPrefs: { refreshIntervalSec: 60, timeZoneMode: 'local', defaultOpenOnly: true, defaultView: 'list' },
    insights: {
      learning: { enabled: false, chosen: false, totalOutcomes: 0, projectIds: [], groups: [], error: null },
      routing: { personal: null, personalRaw: null, personalRevision: null, personalError: null, projects: [] },
      profiles: [],
    },
  };
  const handle = settingsPanel.mountPanel(container, { snapshot, uiPrefs: snapshot.uiPrefs, apiAvailable: true }, {
    api: { available: true, post: async () => ({ ok: true }), refresh: async () => ({ ok: true }) },
    shell: { applyUiPrefs() {} },
  });

  assert.equal(container.querySelector('#set-max-cost-amount').getAttribute('inputmode'), 'decimal');
  assert.equal(container.querySelector('#set-max-cost-currency').getAttribute('autocapitalize'), 'characters');
  assert.equal(container.querySelector('#set-routing-pin').getAttribute('autocapitalize'), 'none');
  assert.equal(container.querySelector('#set-routing-pin').getAttribute('spellcheck'), 'false');
  assert.equal(container.querySelector('#set-cap-rem-300-min').getAttribute('inputmode'), 'decimal');
  assert.equal(container.querySelector('#set-cap-reset-300-min').getAttribute('autocapitalize'), 'none');
  handle.destroy();

  const css = readFileSync(new URL('../assets/work-dashboard/panels-view.css', import.meta.url), 'utf8');
  assert.match(css, /\.upshot-work \.panel-input,\s*\.upshot-work \.panel-select,\s*\.upshot-work \.panel-textarea\s*\{[^}]*font-size:\s*16px/);
  assert.match(css, /\.upshot-work \.switch-btn\s*\{[^}]*width:\s*44px;[^}]*height:\s*26px/);
  assert.match(css, /\.upshot-work \.prof-table thead\s*\{\s*display:\s*none;/);
  assert.match(css, /\.upshot-work \.policy-kv \.kv\s*\{[^}]*flex-direction:\s*column/);
});
