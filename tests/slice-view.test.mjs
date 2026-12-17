import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  buildScopedGraph,
  computeDependencyChain,
  computePlanProgress,
  describeSliceTag,
  filterSlices,
  groupBoardLanes,
  mountSliceView,
} from '../assets/work-dashboard/slice-view.js';
import { mountWorkView } from '../assets/work-dashboard/work-view.js';
import { createApiClient } from '../assets/work-dashboard/work-model.js';
import { buildSliceSnapshot, renderSliceBrowser } from '../tools/dashboard/slice-browser.mjs';
import { loadPlans } from '../tools/plans/cli.mjs';

const sliceViewPath = fileURLToPath(new URL('../assets/work-dashboard/slice-view.js', import.meta.url));
const sliceCssPath = fileURLToPath(new URL('../assets/work-dashboard/slice-view.css', import.meta.url));
const fixtureRepo = fileURLToPath(new URL('./fixtures/slice-browser/', import.meta.url));

function createMockDom() {
  let doc = null;

  function resetDetachedSubtree(target) {
    target.scrollTop = 0;
    target.scrollLeft = 0;
    if (doc && doc.activeElement === target) {
      doc.activeElement = doc.body;
    }
    for (const child of target.children) resetDetachedSubtree(child);
  }

  function makeNode(tag, ns = null) {
    const attrs = new Map();
    const styles = new Map();
    const listeners = new Map();
    const classes = new Set();
    let focused = false;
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
      tabIndex: 0,
      scrollTop: 0,
      scrollLeft: 0,
      selectionStart: 0,
      selectionEnd: 0,
      textContent: '',
      children: [],
      parentNode: null,
      ownerDocument: null,
      get isConnected() {
        if (!doc) return false;
        let cur = node;
        while (cur) {
          if (cur === doc.body) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      get focused() { return focused; },
      focus() {
        focused = true;
        if (doc) doc.activeElement = node;
      },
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
        gridTemplateColumns: '',
        gridAutoRows: '',
        gap: '',
        paddingRight: '',
        gridArea: '',
        height: '',
        setProperty(k, v) { styles.set(k, String(v)); },
        getPropertyValue(k) { return styles.get(k) ?? ''; },
      },
      setAttribute(k, v) {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'class') node.className = s;
        if (k === 'id') node.id = s;
        if (k === 'value') node.value = s;
      },
      getAttribute(k) { return attrs.get(k) ?? null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, event = {}) {
        for (const fn of listeners.get(type) ?? []) fn({ target: node, ...event });
      },
      click() { node.dispatch('click'); },
      closest(selector) {
        let cur = node;
        while (cur) {
          if (matches(cur, selector)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      append(...items) {
        for (const item of items) {
          if (typeof item === 'string') {
            node.textContent += item;
          } else if (item && typeof item === 'object') {
            if (item.parentNode) {
              const prevIdx = item.parentNode.children.indexOf(item);
              if (prevIdx >= 0) item.parentNode.children.splice(prevIdx, 1);
              resetDetachedSubtree(item);
            }
            item.parentNode = node;
            node.children.push(item);
          }
        }
      },
      prepend(...items) {
        const nodes = [];
        for (const item of items) {
          if (item && typeof item === 'object') {
            if (item.parentNode) {
              const prevIdx = item.parentNode.children.indexOf(item);
              if (prevIdx >= 0) item.parentNode.children.splice(prevIdx, 1);
              resetDetachedSubtree(item);
            }
            item.parentNode = node;
            nodes.push(item);
          }
        }
        node.children.unshift(...nodes);
      },
      replaceChildren(...items) {
        for (const child of node.children) {
          child.parentNode = null;
          resetDetachedSubtree(child);
        }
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
          node.parentNode = null;
          resetDetachedSubtree(node);
        }
      },
      remove() {
        if (!node.parentNode) return;
        const idx = node.parentNode.children.indexOf(node);
        if (idx >= 0) node.parentNode.children.splice(idx, 1);
        node.parentNode = null;
        resetDetachedSubtree(node);
      },
      get lastElementChild() { return node.children[node.children.length - 1] ?? null; },
      querySelector(selector) { return findAll(node, selector)[0] ?? null; },
      querySelectorAll(selector) { return findAll(node, selector); },
    };
    return node;
  }

  function matches(node, selector) {
    if (selector.startsWith('[')) {
      const m = selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
      if (!m) return false;
      const val = node.getAttribute(m[1]);
      return m[2] === undefined ? val !== null : val === m[2];
    }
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

  function collectText(node) {
    return [node.textContent, ...node.children.map(collectText)].filter(Boolean).join(' ');
  }

  doc = {
    visibilityState: 'visible',
    body: null,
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
    addEventListener() {},
    removeEventListener() {},
  };
  doc.body = doc.createElement('body');
  doc.activeElement = doc.body;
  return { doc, findAll, collectText };
}

function makeRichSnapshot() {
  return {
    project: 'Atlas',
    plans: [
      { name: 'release-24', title: 'Release 2.4' },
      { name: 'saved-views', title: 'Saved views' },
      { name: 'legacy-done', title: 'Legacy cleanup' },
    ],
    slices: [
      {
        ref: 'release-24/1', plan: 'release-24', title: 'Shared search index', state: 'merged', ready: true,
        summary: 'Unified tokenized index across plans and files.',
        path: 'docs/plans/release-24.md', anchor: 'slice-1',
        prs: [{ number: 138, url: 'https://github.com/octadecimal/upshot/pull/138' }],
        dependsOn: [],
      },
      {
        ref: 'release-24/2', plan: 'release-24', title: 'Export schema & streaming types', state: 'merged', ready: true,
        summary: 'Stable column contract for CSV/JSON exports.',
        path: 'docs/plans/release-24.md', anchor: 'slice-2',
        prs: [{ number: 139, url: 'https://github.com/octadecimal/upshot/pull/139' }],
        dependsOn: [{ target: 'release-24/1', resolved: true }],
      },
      {
        ref: 'release-24/3', plan: 'release-24', title: 'Search filters & keyboard nav', state: 'in progress', ready: true,
        summary: 'Facet pills, Escape-to-clear, and roving focus.',
        path: 'docs/plans/release-24.md', anchor: 'slice-3',
        prs: [{ number: 142, url: null }],
        dependsOn: [{ target: 'release-24/1', resolved: true }],
      },
      {
        ref: 'release-24/4', plan: 'release-24', title: 'CSV streaming export', state: 'authorized', ready: false,
        summary: 'Stream filtered rows without buffering in memory.',
        path: 'docs/plans/release-24.md', anchor: 'slice-4',
        prs: [],
        dependsOn: [{ target: 'release-24/3', resolved: false }],
      },
      {
        ref: 'release-24/5', plan: 'release-24', title: 'Empty states & recovery', state: 'proposed', ready: false,
        summary: 'Actionable reset prompts when filters match zero items.',
        path: 'docs/plans/release-24.md', anchor: 'slice-5',
        prs: [],
        dependsOn: [],
      },
      {
        ref: 'saved-views/1', plan: 'saved-views', title: 'Persist named filter presets', state: 'authorized', ready: true,
        summary: 'Save personal filter sets locally with quick switcher.',
        path: 'docs/plans/saved-views.md', anchor: 'slice-1',
        prs: [],
        dependsOn: [{ target: 'release-24/1', resolved: true }],
      },
      {
        ref: 'saved-views/2', plan: 'saved-views', title: 'Shareable preset links', state: 'authorized', ready: false,
        summary: 'Encode view filters into compact URL tokens.',
        path: 'docs/plans/saved-views.md', anchor: 'slice-2',
        prs: [],
        dependsOn: [{ target: 'saved-views/1', resolved: false }],
      },
      {
        ref: 'saved-views/3', plan: 'saved-views', title: 'Old preset format', state: 'superseded', ready: false,
        summary: 'Replaced by compact token encoding.',
        path: 'docs/plans/saved-views.md', anchor: 'slice-3',
        prs: [],
        dependsOn: [],
      },
      {
        ref: 'saved-views/4', plan: 'saved-views', title: 'Unused cloud sync', state: 'not kept', ready: false,
        summary: 'Out of scope for local-only presets.',
        path: 'docs/plans/saved-views.md', anchor: 'slice-4',
        prs: [],
        dependsOn: [],
      },
      {
        ref: 'legacy-done/1', plan: 'legacy-done', title: 'Archive historical docs', state: 'merged', ready: true,
        summary: 'Completed historical plan.',
        path: 'docs/plans/legacy-done.md', anchor: 'slice-1',
        prs: [],
        dependsOn: [],
      },
    ],
    problems: [],
    graph: { columns: [], independent: [], edges: [], cycles: [] },
  };
}

test('slice-view.js exports mountSliceView and helpers without a DOM and stays zero-import, zero-fetch, script-safe, and token-complete', () => {
  assert.equal(typeof mountSliceView, 'function');
  assert.equal(typeof computePlanProgress, 'function');
  assert.equal(typeof filterSlices, 'function');
  assert.equal(typeof groupBoardLanes, 'function');
  assert.equal(typeof buildScopedGraph, 'function');
  assert.equal(typeof computeDependencyChain, 'function');

  const source = readFileSync(sliceViewPath, 'utf8');
  assert.doesNotMatch(source, /\bimport\b/, 'slice-view.js must stay zero-import for standalone embedding');
  assert.doesNotMatch(source, /\bfetch\s*\(/, 'slice-view.js must not call fetch');
  assert.doesNotMatch(source, /<\/script/i, 'slice-view.js must contain no closing script literal');

  const css = readFileSync(sliceCssPath, 'utf8');
  const whereRootMatch = css.match(/:where\(:root\)\s*\{([^}]+)\}/);
  assert.ok(whereRootMatch, 'slice-view.css must declare fallback tokens inside :where(:root)');
  const whereRootBlock = whereRootMatch[1];
  for (const token of [
    '--bg:', '--surface:', '--panel:', '--elev:', '--edge:', '--edge-strong:',
    '--ink:', '--sub:', '--dim:', '--mint:', '--amber:', '--sky:', '--violet:', '--rose:',
  ]) {
    assert.ok(whereRootBlock.includes(token), `slice-view.css :where(:root) must define fallback token ${token}`);
  }
  const containerMatch = css.match(/\.upshot-slices\s*,\s*\.slice-insp\s*\{([^}]+)\}/);
  assert.ok(containerMatch, 'slice-view.css must style .upshot-slices, .slice-insp');
  assert.doesNotMatch(containerMatch[1], /--(?:bg|surface|panel|elev|edge|ink|sub|dim|mint|amber|sky|violet|rose)\s*:/,
    'slice-view.css must not override inherited Shell C tokens on .upshot-slices, .slice-insp');
});

test('renderSliceBrowser embeds slice-view.js safely with no unescaped closing script tags', () => {
  const loaded = loadPlans(fixtureRepo);
  assert.equal(loaded.error, undefined);
  const snapshot = buildSliceSnapshot(loaded, { project: 'Atlas' });
  const html = renderSliceBrowser(snapshot);
  assert.match(html, /mountSliceView/);
  const jsonBlocks = [...html.matchAll(/<script[^>]+type="application\/json"/g)];
  assert.equal(jsonBlocks.length, 1);
  // Ensure only the two expected closing </script> tags exist in the template.
  const closingScripts = [...html.matchAll(/<\/script>/gi)];
  assert.equal(closingScripts.length, 2);
});

test('computePlanProgress calculates per-plan merged/total, inProgress, blocked, percentages, and dropdown labels', () => {
  const progress = computePlanProgress(makeRichSnapshot());
  assert.equal(progress.summary.totalPlans, 3);
  assert.equal(progress.summary.openPlans, 2);
  assert.equal(progress.summary.merged, 3);
  assert.equal(progress.summary.total, 10);
  assert.equal(progress.summary.inProgress, 1);
  assert.equal(progress.summary.blocked, 2);
  assert.equal(progress.summary.allOptionLabel, 'All plans (2 open)');

  const rel = progress.byPlan.get('release-24');
  assert.equal(rel.merged, 2);
  assert.equal(rel.total, 5);
  assert.equal(rel.inProgress, 1);
  assert.equal(rel.blocked, 1);
  assert.equal(rel.pct, 40);
  assert.equal(rel.optionLabel, 'Release 2.4 (2/5 merged)');

  const done = progress.byPlan.get('legacy-done');
  assert.equal(done.pct, 100);
  assert.equal(done.open, 0);
});

test('filterSlices honors plan isolation, Open only default, Include merged, status chips, and quick search', () => {
  const snap = makeRichSnapshot();

  // Default: Open only across all plans excludes all 3 merged slices.
  const openAll = filterSlices(snap);
  assert.equal(openAll.openOnly, true);
  assert.equal(openAll.mergedCount, 3);
  assert.ok(openAll.slices.every(s => s.state !== 'merged'));
  assert.equal(openAll.slices.length, 7);
  assert.ok(!openAll.chips.some(c => c.key === 'merged'));

  // Plan isolation: release-24 in Open only shows only 3 open slices and counts 2 merged in that plan.
  const relOpen = filterSlices(snap, { planFilter: 'release-24', openOnly: true });
  assert.deepEqual(relOpen.slices.map(s => s.ref), ['release-24/3', 'release-24/4', 'release-24/5']);
  assert.equal(relOpen.mergedCount, 2);
  assert.ok(relOpen.chips.some(c => c.key === 'blocked' && c.count === 1));
  assert.ok(!relOpen.chips.some(c => c.key === 'not kept' || c.key === 'superseded'));

  // Include merged reveals merged slices and adds Merged chip.
  const relAll = filterSlices(snap, { planFilter: 'release-24', openOnly: false });
  assert.equal(relAll.slices.length, 5);
  assert.ok(relAll.chips.some(c => c.key === 'merged' && c.count === 2));

  // Status filter works for blocked and merged.
  const blockedOnly = filterSlices(snap, { planFilter: 'release-24', openOnly: true, statusFilter: 'blocked' });
  assert.deepEqual(blockedOnly.slices.map(s => s.ref), ['release-24/4']);

  // Quick search matches across ref, title, and summary (case-insensitive, multi-token).
  const bySummary = filterSlices(snap, { openOnly: false, query: 'buffering memory' });
  assert.deepEqual(bySummary.slices.map(s => s.ref), ['release-24/4']);
  const byRef = filterSlices(snap, { openOnly: false, query: 'saved-views/2' });
  assert.deepEqual(byRef.slices.map(s => s.ref), ['saved-views/2']);
  const byTitle = filterSlices(snap, { openOnly: true, query: 'roving' });
  assert.deepEqual(byTitle.slices.map(s => s.ref), ['release-24/3']);

  // Tag descriptors match Study 02 badges.
  assert.deepEqual(describeSliceTag(snap.slices[0]), { label: 'Merged', toneClass: 't-merg' });
  assert.deepEqual(describeSliceTag(snap.slices[2]), { label: 'In progress', toneClass: 't-prog' });
  assert.deepEqual(describeSliceTag(snap.slices[3]), { label: 'Blocked', toneClass: 't-blk' });
  assert.deepEqual(describeSliceTag(snap.slices[5]), { label: 'Ready', toneClass: 't-auth' });
  assert.deepEqual(describeSliceTag(snap.slices[4]), { label: 'Proposed', toneClass: 't-prop' });
});

test('groupBoardLanes collapses Merged by default in Open only and groups Not kept / Superseded without empty columns', () => {
  const snap = makeRichSnapshot();

  // release-24 has NO not kept / superseded slices -> exactly 3 lanes, no empty archived column.
  const relBoard = groupBoardLanes(snap, { planFilter: 'release-24', openOnly: true });
  assert.deepEqual(relBoard.lanes.map(l => l.id), ['in progress', 'authorized', 'proposed']);
  assert.equal(relBoard.lanes[0].slices.length, 1);
  assert.equal(relBoard.lanes[1].slices.length, 1);
  assert.equal(relBoard.lanes[2].slices.length, 1);
  assert.equal(relBoard.merged.count, 2);
  assert.equal(relBoard.merged.totalInPlan, 2);
  assert.equal(relBoard.merged.expanded, false);

  // Include merged expands the Merged lane by default.
  const relWithMerged = groupBoardLanes(snap, { planFilter: 'release-24', openOnly: false });
  assert.equal(relWithMerged.merged.expanded, true);

  // saved-views has both superseded and not kept -> grouped into one archived lane.
  const savedBoard = groupBoardLanes(snap, { planFilter: 'saved-views', openOnly: true });
  assert.deepEqual(savedBoard.lanes.map(l => l.id), ['in progress', 'authorized', 'proposed', 'archived']);
  assert.equal(savedBoard.lanes[3].label, 'Not kept / Superseded');
  assert.deepEqual(savedBoard.lanes[3].slices.map(s => s.ref), ['saved-views/4', 'saved-views/3']);
});

test('buildScopedGraph scopes to selected plan or active plans, computes external badges, and handles cycles safely', () => {
  const snap = makeRichSnapshot();

  // Plan-scoped graph for saved-views: includes saved-views/1 -> saved-views/2 edge and records release-24/1 external badge.
  const savedGraph = buildScopedGraph(snap, { planFilter: 'saved-views', openOnly: true });
  assert.equal(savedGraph.scopeLabel, 'Saved views (0/4 merged)');
  assert.deepEqual(savedGraph.columns, [['saved-views/1'], ['saved-views/2']]);
  assert.deepEqual(savedGraph.edges, [{ from: 'saved-views/1', to: 'saved-views/2', resolved: false }]);
  assert.deepEqual(savedGraph.independent, ['saved-views/3', 'saved-views/4']);
  const ext = savedGraph.externalDepsByRef.get('saved-views/1');
  assert.equal(ext.length, 1);
  assert.equal(ext[0].target, 'release-24/1');
  assert.equal(ext[0].resolved, true);

  // Under All plans + Open only: hides completed-only plan legacy-done while keeping active plans connected.
  const activeGraph = buildScopedGraph(snap, { planFilter: 'all', openOnly: true });
  assert.equal(activeGraph.hiddenCompletedPlans, 1);
  assert.equal(activeGraph.scopedSet.has('legacy-done/1'), false);
  assert.equal(activeGraph.scopedSet.has('release-24/1'), true);
  assert.equal(activeGraph.scopedSet.has('saved-views/1'), true);

  // Under All plans + Include merged: includes completed-only plan legacy-done too.
  const allGraph = buildScopedGraph(snap, { planFilter: 'all', openOnly: false });
  assert.equal(allGraph.hiddenCompletedPlans, 0);
  assert.equal(allGraph.scopedSet.has('legacy-done/1'), true);

  // Cycle safety: A <-> B terminates and records a cycle without throwing.
  const cyclic = buildScopedGraph({
    plans: [{ name: 'cyc', title: 'Cyclic' }],
    slices: [
      { ref: 'cyc/1', plan: 'cyc', title: 'One', state: 'authorized', ready: false, dependsOn: [{ target: 'cyc/2', resolved: false }] },
      { ref: 'cyc/2', plan: 'cyc', title: 'Two', state: 'authorized', ready: false, dependsOn: [{ target: 'cyc/1', resolved: false }] },
    ],
  }, { planFilter: 'cyc', openOnly: true });
  assert.equal(cyclic.cycles.length, 1);
  assert.equal(cyclic.columns.length, 1);
});

test('computeDependencyChain highlights full transitive upstream and downstream chains and handles cycles', () => {
  const edges = [
    { from: 'p/1', to: 'p/2', resolved: true },
    { from: 'p/2', to: 'p/3', resolved: false },
    { from: 'p/3', to: 'p/4', resolved: false },
    { from: 'p/1', to: 'p/5', resolved: true },
    { from: 'p/6', to: 'p/7', resolved: false },
  ];

  // Selecting p/2 reaches p/1 upstream and p/3, p/4 downstream, excluding sibling p/5 and disconnected p/6 -> p/7.
  const chain = computeDependencyChain(edges, 'p/2');
  assert.deepEqual([...chain.upstream].sort(), ['p/1']);
  assert.deepEqual([...chain.downstream].sort(), ['p/3', 'p/4']);
  assert.deepEqual([...chain.chain].sort(), ['p/1', 'p/2', 'p/3', 'p/4']);
  assert.deepEqual([...chain.edges].sort(), ['p/1->p/2', 'p/2->p/3', 'p/3->p/4']);

  // Cycle termination.
  const cyclicChain = computeDependencyChain([
    { from: 'c/1', to: 'c/2', resolved: false },
    { from: 'c/2', to: 'c/1', resolved: false },
  ], 'c/1');
  assert.deepEqual([...cyclicChain.chain].sort(), ['c/1', 'c/2']);
  assert.deepEqual([...cyclicChain.edges].sort(), ['c/1->c/2', 'c/2->c/1']);
});

test('mountSliceView standalone mode renders plan selector, docked right-rail inspector across all views, and fixed facts lists', () => {
  const { doc, findAll, collectText } = createMockDom();
  const root = doc.createElement('section');
  const snap = makeRichSnapshot();

  const handle = mountSliceView(root, snap);
  assert.ok(root.classList.contains('upshot-slices'));

  // Standalone plan selector is visible and docked split inspector is present in List, Board, and Graph.
  const planWrap = findAll(root, '.slice-plan-wrap')[0];
  assert.equal(planWrap.hidden, false);
  const layout = findAll(root, '.slice-layout')[0];
  assert.ok(layout.classList.contains('slice-split'));
  const inspector = findAll(root, '.slice-inspector')[0];
  assert.ok(inspector);

  // Per-plan progress bar sets CSSOM --w without inline style attributes.
  const progFills = findAll(root, '.prog-bar').map(b => b.children[0].style.getPropertyValue('--w'));
  assert.ok(progFills.includes('40%'));

  // Switch to Board and Graph -> docked right-rail inspector stays in .slice-split (never moved below).
  assert.equal(handle.setView('Board'), true);
  assert.ok(layout.classList.contains('slice-split'));
  assert.equal(findAll(root, '.merged-banner').length, 1);

  assert.equal(handle.setView('graph'), true);
  assert.ok(layout.classList.contains('slice-split'));

  // Selecting release-24/3 highlights its full transitive chain (release-24/1 upstream, release-24/4 downstream) and dims unrelated nodes.
  assert.equal(handle.select('release-24/3'), true);
  const nodeByRef = new Map(findAll(root, '.g-node').map(n => [n.getAttribute('data-ref'), n]));
  assert.equal(nodeByRef.get('release-24/3').getAttribute('aria-pressed'), 'true');
  assert.equal(nodeByRef.get('release-24/1').classList.contains('chain-upstream'), true);
  assert.equal(nodeByRef.get('release-24/4').classList.contains('chain-downstream'), true);
  assert.equal(nodeByRef.get('release-24/1').classList.contains('dimmed'), false);
  assert.equal(nodeByRef.get('release-24/4').classList.contains('dimmed'), false);
  assert.equal(nodeByRef.get('saved-views/2').classList.contains('dimmed'), true);

  // Dependents / Depends-on use .fact-list inside .slice-facts with zero misaligned default bullets.
  assert.ok(findAll(inspector, '.slice-facts').length === 1);
  assert.ok(findAll(inspector, '.fact-list').length >= 2);
  assert.match(collectText(inspector), /release-24\/1 · Shared search index/);
  assert.match(collectText(inspector), /release-24\/4 · CSV streaming export/);
});

test('mountSliceView preserves search, user merged toggle, mode, selection, and lane scroll across in-place update(), and auto-reveals merged on select()', () => {
  const { doc, findAll, collectText } = createMockDom();
  const root = doc.createElement('section');
  const externalInspector = doc.createElement('aside');
  const selectedByUser = [];
  const snap = makeRichSnapshot();

  const handle = mountSliceView(root, snap, {
    planFilter: 'release-24',
    inspectorEl: externalInspector,
    openOnly: true,
    onSelect: ref => selectedByUser.push(ref),
  });

  // External inspectorEl is populated immediately and standalone inspector is omitted.
  assert.equal(findAll(root, '.slice-inspector').length, 0);
  assert.match(collectText(externalInspector), /release-24\/3/);

  // Type a quick search query, switch to Board, expand Merged lane locally, and scroll a lane.
  const searchInput = findAll(root, '.slice-search')[0];
  searchInput.value = 'export';
  searchInput.dispatch('input', { target: searchInput });

  handle.setView('board');
  const mergedBanner = findAll(root, '.merged-banner')[0];
  assert.equal(mergedBanner.getAttribute('aria-expanded'), 'false');
  mergedBanner.click();
  assert.equal(findAll(root, '.merged-banner')[0].getAttribute('aria-expanded'), 'true');

  const authLaneList = findAll(root, '.lane-list').find(el => el.getAttribute('data-lane') === 'authorized');
  authLaneList.scrollTop = 148;

  // Periodic background poll passes same options (openOnly: true, planFilter: 'release-24') -> must preserve everything!
  const nextSnap = structuredClone(snap);
  nextSnap.slices.find(s => s.ref === 'release-24/4').summary = 'Updated streaming export summary.';
  handle.update(nextSnap, {
    planFilter: 'release-24',
    inspectorEl: externalInspector,
    openOnly: true,
    onSelect: ref => selectedByUser.push(ref),
  });

  assert.equal(findAll(root, '.slice-search')[0], searchInput, 'search input node stays mounted across update()');
  assert.equal(searchInput.value, 'export');
  assert.equal(findAll(root, '.merged-banner')[0].getAttribute('aria-expanded'), 'true', 'user Merged expansion preserved across poll');
  const authLaneAfter = findAll(root, '.lane-list').find(el => el.getAttribute('data-lane') === 'authorized');
  assert.equal(authLaneAfter.scrollTop, 148, 'lane scrollTop preserved across update()');

  // Programmatic select() targeting a merged slice auto-reveals it without firing onSelect.
  handle.setView('list');
  handle.update(nextSnap, { planFilter: 'release-24', inspectorEl: externalInspector, openOnly: false });
  handle.update(nextSnap, { planFilter: 'release-24', inspectorEl: externalInspector, openOnly: true });
  assert.equal(findAll(root, '[data-ref="release-24/1"]').length, 0, 'merged slice hidden in Open only');

  assert.equal(handle.select('release-24/1', true), true);
  assert.equal(selectedByUser.length, 0, 'programmatic select() must not invoke onSelect');
  assert.equal(findAll(root, '[data-ref="release-24/1"]').length, 1, 'select() auto-reveals merged slice');
  assert.match(collectText(externalInspector), /release-24\/1/);
  assert.equal(findAll(externalInspector, '.insp-title')[0].focused, true, 'jump=true focuses inspector title');

  // Clicking a slice row invokes onSelect and redraws inspector even if Shell C previously cleared it.
  externalInspector.replaceChildren();
  findAll(root, '[data-ref="release-24/1"]')[0].click();
  assert.deepEqual(selectedByUser, ['release-24/1']);
  assert.match(collectText(externalInspector), /Shared search index/);

  // Explicit renderInspector() repopulates cleared inspectorEl (Task -> Slice handback).
  externalInspector.replaceChildren();
  handle.renderInspector();
  assert.match(collectText(externalInspector), /release-24\/1/);
});

test('real mountSliceView integrates end-to-end with Shell C mountWorkView (Task -> Slice inspector handback and mode switching)', () => {
  const { doc, findAll, collectText } = createMockDom();
  const root = doc.createElement('main');
  const slicesSnapshot = makeRichSnapshot();

  const workSnapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: slicesSnapshot,
      tasks: [{
        id: 't1',
        title: 'Search filters & keyboard nav',
        sliceRef: 'release-24/3',
        status: 'started',
        active: true,
        role: 'Build',
        model: 'gemini-4-neon',
      }],
    }],
    pools: [],
  };

  const controller = mountWorkView(root, workSnapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: mountSliceView,
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });
  try {
    doc.body.append(root);

    const inspector = findAll(root, '.inspector')[0];
    assert.match(collectText(inspector), /release-24\/3/);
    assert.equal(findAll(inspector, '.slice-insp').length, 1);

    // Click active task pill -> inspector switches to Task routing.
    findAll(root, '.t-pill')[0].click();
    assert.match(collectText(inspector), /Routing · Build/);

    // Switch back to Graph tab -> Shell C hands inspectorEl back cleanly to Slice 4 via renderInspector().
    findAll(root, '.seg')[0].children.find(b => b.textContent === 'Graph').click();
    assert.doesNotMatch(collectText(inspector), /Routing · Build/);
    assert.equal(findAll(inspector, '.slice-insp').length, 1);
    assert.match(collectText(inspector), /release-24\/3/);
    assert.equal(findAll(root, '.graph-wrap').length, 1);
  } finally {
    controller.destroy();
  }
});

test('Shell C polls preserve lane/graph scroll and keyboard focus across mainPaneEl.replaceChildren detach/re-attach without stealing Shell focus', async () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('main');
  const externalBtn = doc.createElement('button');
  externalBtn.id = 'external-shell-ctrl';
  doc.body.append(externalBtn, root);

  const workSnapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: makeRichSnapshot(),
      tasks: [],
    }],
    pools: [],
  };

  const controller = mountWorkView(root, workSnapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: mountSliceView,
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  try {
    // 1. Search input focus & caret range survive Shell C poll (replaceChildren detaches sliceHost and resets activeElement to body).
    const searchInput = findAll(root, '.slice-search')[0];
    searchInput.focus();
    searchInput.value = 'export';
    searchInput.setSelectionRange(2, 5);
    searchInput.dispatch('input', { target: searchInput });

    controller.update(structuredClone(workSnapshot));
    await Promise.resolve();
    assert.ok(doc.activeElement === searchInput, 'search input focus must restore after Shell C replaceChildren');
    assert.equal(searchInput.selectionStart, 2);
    assert.equal(searchInput.selectionEnd, 5);

    // Clear search for board/list tests.
    searchInput.value = '';
    searchInput.dispatch('input', { target: searchInput });

    // 2. Board lane scrollTop and focused [data-ref] card survive Shell C poll + microtask flush.
    findAll(root, '.seg')[0].children.find(b => b.textContent === 'Board').click();
    const authLane = findAll(root, '.lane-list').find(el => el.getAttribute('data-lane') === 'authorized');
    authLane.scrollTop = 148;
    const card = findAll(root, '[data-ref="release-24/4"]')[0];
    card.focus();
    assert.ok(doc.activeElement === card);

    controller.update(structuredClone(workSnapshot));
    await Promise.resolve();
    const authLaneAfter = findAll(root, '.lane-list').find(el => el.getAttribute('data-lane') === 'authorized');
    assert.equal(authLaneAfter.scrollTop, 148, 'Board lane scrollTop must restore after Shell C replaceChildren');
    assert.equal(doc.activeElement.getAttribute('data-ref'), 'release-24/4', 'focused board card must restore after poll');

    // 3. Graph viewport scrollLeft/scrollTop survive Shell C poll + microtask flush.
    findAll(root, '.seg')[0].children.find(b => b.textContent === 'Graph').click();
    const viewport = findAll(root, '.viewport')[0];
    viewport.scrollLeft = 92;
    viewport.scrollTop = 44;
    controller.update(structuredClone(workSnapshot));
    await Promise.resolve();
    const viewportAfter = findAll(root, '.viewport')[0];
    assert.equal(viewportAfter.scrollLeft, 92, 'Graph viewport scrollLeft must restore after poll');
    assert.equal(viewportAfter.scrollTop, 44, 'Graph viewport scrollTop must restore after poll');

    // 4. List status chip click keeps keyboard focus on that chip (does not drop to body).
    findAll(root, '.seg')[0].children.find(b => b.textContent === 'List').click();
    const authChip = findAll(root, '[data-filter="authorized"]')[0];
    authChip.focus();
    authChip.click();
    await Promise.resolve();
    assert.equal(doc.activeElement.getAttribute('data-filter'), 'authorized', 'status chip focus must stay on clicked chip');

    // 5. Never steal focus from controls outside the slice view while still restoring lane scroll.
    findAll(root, '.seg')[0].children.find(b => b.textContent === 'Board').click();
    const laneBefore = findAll(root, '.lane-list').find(el => el.getAttribute('data-lane') === 'authorized');
    laneBefore.scrollTop = 96;
    externalBtn.focus();
    controller.update(structuredClone(workSnapshot));
    await Promise.resolve();
    assert.ok(doc.activeElement === externalBtn, 'must not steal focus from controls outside slice view');
    const laneAfter = findAll(root, '.lane-list').find(el => el.getAttribute('data-lane') === 'authorized');
    assert.equal(laneAfter.scrollTop, 96, 'lane scroll still restores when external control holds focus');
  } finally {
    controller.destroy();
  }
});

test('Shell C controlled inspector dependency links inspect hidden slices with a note without desyncing Shell filters, while standalone auto-reveals', () => {
  const { doc, findAll, collectText } = createMockDom();
  const root = doc.createElement('main');
  doc.body.append(root);

  const workSnapshot = {
    observedAt: '2026-12-16T12:00:00Z',
    projects: [{
      id: 'atlas',
      name: 'Atlas',
      slices: makeRichSnapshot(),
      tasks: [],
    }],
    pools: [],
  };

  const controller = mountWorkView(root, workSnapshot, {
    projectId: 'atlas',
    document: doc,
    mountSlice: mountSliceView,
    apiClient: createApiClient({ readCsrf: () => null, fetch: null }),
  });

  try {
    const inspector = findAll(root, '.inspector')[0];
    // Initially release-24/3 is selected in Open only mode; release-24/1 (merged) is hidden in List.
    assert.equal(findAll(root, '[data-ref="release-24/1"]').length, 0);
    const depLink = findAll(inspector, '.insp-link').find(b => b.getAttribute('data-insp-ref') === 'release-24/1');
    assert.ok(depLink);

    // Clicking merged dependency link in Shell C inspects release-24/1 with a hidden-by-filter note without mutating Open only!
    depLink.click();
    assert.match(collectText(inspector), /release-24\/1/);
    assert.match(collectText(inspector), /Hidden by current Open only filter/);
    assert.equal(findAll(root, '[data-ref="release-24/1"]').length, 0, 'merged rows must stay hidden while Shell C Open only is active');
    const openChip = findAll(root, '.chip').find(c => c.textContent === 'Open only');
    assert.equal(openChip.getAttribute('aria-pressed'), 'true');

    // Subsequent poll preserves truthful Open only filtering and keeps inspecting release-24/1 with its note.
    controller.update(structuredClone(workSnapshot));
    assert.equal(findAll(root, '[data-ref="release-24/1"]').length, 0);
    assert.match(collectText(inspector), /release-24\/1/);
    assert.match(collectText(inspector), /Hidden by current Open only filter/);

    // Narrow Shell C Plan filter to saved-views, select saved-views/1, click cross-plan link release-24/1 -> shows cross-plan note without mutating Plan filter.
    const planSel = findAll(root, '#work-plan-sel')[0];
    planSel.value = 'saved-views';
    planSel.dispatch('change', { target: planSel });
    findAll(root, '[data-ref="saved-views/1"]')[0].click();
    const crossDep = findAll(inspector, '.insp-link').find(b => b.getAttribute('data-insp-ref') === 'release-24/1');
    crossDep.click();
    assert.match(collectText(inspector), /In plan Release 2\.4/);
    assert.equal(findAll(root, '[data-ref="release-24/3"]').length, 0, 'List must stay scoped to saved-views');
  } finally {
    controller.destroy();
  }

  // Standalone mode (no external openOnly / planFilter) STILL auto-reveals merged and switches plan on inspector link click.
  const standaloneRoot = doc.createElement('section');
  doc.body.append(standaloneRoot);
  mountSliceView(standaloneRoot, makeRichSnapshot());
  assert.equal(findAll(standaloneRoot, '[data-ref="release-24/1"]').length, 0);
  const standaloneInsp = findAll(standaloneRoot, '.slice-inspector')[0];
  const standaloneLink = findAll(standaloneInsp, '.insp-link').find(b => b.getAttribute('data-insp-ref') === 'release-24/1');
  standaloneLink.click();
  assert.equal(findAll(standaloneRoot, '[data-ref="release-24/1"]').length, 1, 'standalone click auto-reveals merged slice');
  assert.equal(findAll(standaloneInsp, '.slice-insp-note').length, 0, 'no hidden note once revealed in standalone mode');
});

test('standalone slice-view mobile inspector sheet opens on tap and closes via button, backdrop, Escape, and mode switch', () => {
  const { doc, findAll } = createMockDom();
  const root = doc.createElement('section');
  doc.body.append(root);
  mountSliceView(root, makeRichSnapshot());

  const sheet = findAll(root, '.slice-inspector-sheet')[0];
  const backdrop = findAll(root, '.slice-sheet-backdrop')[0];
  const closeBtn = findAll(root, '.slice-sheet-close')[0];
  assert.ok(sheet && backdrop && closeBtn);
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Search input carries mobile keyboard hints.
  const searchInput = findAll(root, '.slice-search')[0];
  assert.equal(searchInput.getAttribute('autocapitalize'), 'none');
  assert.equal(searchInput.getAttribute('enterkeyhint'), 'search');

  // Tapping a slice row opens the standalone mobile inspector sheet.
  findAll(root, '[data-ref="release-24/3"]')[0].click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  assert.equal(backdrop.classList.contains('mobile-inspector-open'), true);

  // Close button dismisses sheet.
  closeBtn.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Tapping again then clicking backdrop dismisses sheet.
  findAll(root, '[data-ref="release-24/4"]')[0].click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  backdrop.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Pressing Escape inside standalone view dismisses sheet.
  findAll(root, '[data-ref="release-24/4"]')[0].click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  root.dispatch('keydown', { key: 'Escape' });
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Switching to Board closes any open sheet.
  findAll(root, '[data-ref="release-24/4"]')[0].click();
  findAll(root, '[data-mode="board"]')[0].click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // When mounted with external inspectorEl (Shell C), standalone sheet chrome is omitted.
  const shellRoot = doc.createElement('section');
  const externalInspector = doc.createElement('aside');
  mountSliceView(shellRoot, makeRichSnapshot(), { inspectorEl: externalInspector });
  assert.equal(findAll(shellRoot, '.slice-inspector-sheet').length, 0);
  assert.equal(findAll(shellRoot, '.slice-sheet-backdrop').length, 0);

  // Responsive mobile CSS guards in slice-view.css.
  const css = readFileSync(sliceCssPath, 'utf8');
  assert.match(css, /\.upshot-slices \.slice-search\s*\{[^}]*font-size:\s*16px/);
  assert.match(css, /\.upshot-slices \.sel-wrap select\s*\{[^}]*font-size:\s*16px/);
  assert.match(css, /\.upshot-slices \.lane,\s*\.upshot-slices \.merged-lane\s*\{[^}]*max-height:\s*none/);
  assert.match(css, /\.upshot-slices \.lane-list\s*\{[^}]*overflow-y:\s*visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});
