import { field, invoke, present } from './assertions.mts';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { buildSliceSnapshot, renderSliceBrowser, sliceViewCode } from '../../../dist/cli.mjs';
import { loadPlans } from '../../../tools/plans/cli.mjs';

const codeUrl = 'data:text/javascript;base64,' + Buffer.from(present(sliceViewCode), 'utf8').toString('base64');
const {
  buildScopedGraph, computeDependencyChain, computePlanProgress, describeSliceTag, filterSlices,
  groupBoardLanes,
} = await import('../../slice-view/slice-view.ts');
const installedSliceView: unknown = await import(codeUrl);

const sliceCssPath = fileURLToPath(new URL('../../../assets/slice-browser/slice-view.css', import.meta.url));
const fixtureRepo = fileURLToPath(new URL('../../../tests/fixtures/slice-browser/', import.meta.url));

interface MockDocument {
  visibilityState: string;
  body: MockNode | null;
  activeElement: MockNode | null;
  createElement(tag: string): MockNode;
  createElementNS(ns: string, tag: string): MockNode;
  querySelector(): null;
  addEventListener(): void;
  removeEventListener(): void;
}

interface MockNode {
  children: MockNode[];
  parentNode: MockNode | null;
  ownerDocument: MockDocument | null;
  scrollTop: number;
  scrollLeft: number;
  textContent: string;
  tagName: string;
  id: string;
  value: string;
  hidden: boolean;
  focused: boolean;
  readonly classList: { contains(name: string): boolean };
  readonly style: { getPropertyValue(key: string): string };
  getAttribute(key: string): string | null;
  replaceChildren(...items: (MockNode | string)[]): void;
  append(...items: (MockNode | string)[]): void;
  dispatch(type: string, event?: Record<string, unknown>): void;
  click(): void;
}

interface MockViewOptions {
  planFilter?: string;
  inspectorEl?: MockNode;
  openOnly?: boolean;
  onSelect?: (ref: string) => void;
}

function mountSliceView(root: MockNode, snapshot: unknown, options?: MockViewOptions) {
  const handle = invoke(installedSliceView, "mountSliceView", root, snapshot, options);
  return {
    setView: (view: string) => invoke(handle, "setView", view),
    select: (ref: string, jump?: boolean) => invoke(handle, "select", ref, jump),
    update: (next: unknown, changes: MockViewOptions) => invoke(handle, "update", next, changes),
    renderInspector: () => invoke(handle, "renderInspector"),
  };
}

function createMockDom() {
  let doc: MockDocument | null = null;

  function resetDetachedSubtree(target: MockNode) {
    target.scrollTop = 0;
    target.scrollLeft = 0;
    if (doc?.activeElement === target) {
      doc.activeElement = doc.body;
    }
    for (const child of target.children) resetDetachedSubtree(child);
  }

  function makeNode(tag: string, ns: string | null = null): MockNode {
    const attrs = new Map<string, string>();
    const styles = new Map<string, string>();
    const listeners = new Map<string, ((event: Record<string, unknown>) => void)[]>();
    const classes = new Set<string>();
    let focused = false;
    let parentNode: MockNode | null = null;
    let ownerDocument: MockDocument | null = null;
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
      children: Array<MockNode>(),
      get parentNode(): MockNode | null { return parentNode; },
      set parentNode(value: MockNode | null) { parentNode = value; },
      get ownerDocument(): MockDocument | null { return ownerDocument; },
      set ownerDocument(value: MockDocument | null) { ownerDocument = value; },
      get isConnected() {
        if (!doc) return false;
        let cur: MockNode | null = node;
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
      setSelectionRange(start: number, end: number) {
        node.selectionStart = start;
        node.selectionEnd = end;
      },
      contains(target: MockNode) {
        let cur: MockNode | null = target;
        while (cur) {
          if (cur === node) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      get className() { return [...classes].join(' '); },
      set className(val) {
        classes.clear();
        for (const part of val.split(/\s+/).filter(Boolean)) classes.add(part);
      },
      classList: {
        add(...names: string[]) { for (const n of names) classes.add(n); },
        remove(...names: string[]) { for (const n of names) classes.delete(n); },
        toggle(name: string, force?: boolean) {
          const on = force ?? !classes.has(name);
          if (on) classes.add(name);
          else classes.delete(name);
          return on;
        },
        contains(name: string) { return classes.has(name); },
      },
      style: {
        flexGrow: '',
        gridTemplateColumns: '',
        gridAutoRows: '',
        gap: '',
        paddingRight: '',
        gridArea: '',
        height: '',
        setProperty(k: string, v: string) { styles.set(k, v); },
        getPropertyValue(k: string) { return styles.get(k) ?? ''; },
      },
      setAttribute(k: string, v: unknown) {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'class') node.className = s;
        if (k === 'id') node.id = s;
        if (k === 'value') node.value = s;
      },
      getAttribute(k: string) { return attrs.get(k) ?? null; },
      addEventListener(type: string, fn: (event: Record<string, unknown>) => void) {
        if (!listeners.has(type)) listeners.set(type, []);
        present(listeners.get(type)).push(fn);
      },
      dispatch(type: string, event: Record<string, unknown> = {}) {
        for (const fn of listeners.get(type) ?? []) fn({ target: node, ...event });
      },
      click() { node.dispatch('click'); },
      closest(selector: string) {
        let cur: MockNode | null = node;
        while (cur) {
          if (matches(cur, selector)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      append(...items: (MockNode | string)[]) {
        for (const item of items) {
          if (typeof item === 'string') {
            node.textContent += item;
          } else {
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
      prepend(...items: (MockNode | string)[]) {
        const nodes = [];
        for (const item of items) {
          if (typeof item !== 'string') {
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
      replaceChildren(...items: (MockNode | string)[]) {
        for (const child of node.children) {
          child.parentNode = null;
          resetDetachedSubtree(child);
        }
        node.children = [];
        node.textContent = '';
        node.append(...items);
      },
      replaceWith(other: MockNode) {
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
      querySelector(selector: string) { return findAll(node, selector)[0] ?? null; },
      querySelectorAll(selector: string) { return findAll(node, selector); },
    };
    return node;
  }

  function matches(node: MockNode, selector: string) {
    if (selector.startsWith('[')) {
      const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);
      if (!m) return false;
      const val = node.getAttribute(present(m[1]));
      return m[2] === undefined ? val !== null : val === m[2];
    }
    if (selector.startsWith('.')) return node.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return node.id === selector.slice(1);
    return node.tagName.toLowerCase() === selector.toLowerCase();
  }

  function findAll(root: MockNode, selector: string, acc: MockNode[] = []): MockNode[] {
    for (const child of root.children) {
      if (matches(child, selector)) acc.push(child);
      findAll(child, selector, acc);
    }
    return acc;
  }

  function collectText(node: MockNode): string {
    return [node.textContent, ...node.children.map(collectText)].filter(Boolean).join(' ');
  }

  doc = {
    visibilityState: 'visible',
    body: null,
    activeElement: null,
    createElement(tag: string) {
      const n = makeNode(tag);
      n.ownerDocument = doc;
      return n;
    },
    createElementNS(ns: string, tag: string) {
      const n = makeNode(tag, ns);
      n.ownerDocument = doc;
      return n;
    },
    querySelector() { return null; },
    addEventListener() { return; },
    removeEventListener() { return; },
  };
  const body = doc.createElement('body');
  doc.body = body;
  doc.activeElement = body;
  return { doc: { ...doc, body }, findAll, collectText };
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
  assert.equal(typeof field(installedSliceView, "mountSliceView"), 'function');
  assert.equal(typeof field(installedSliceView, "computePlanProgress"), 'function');
  assert.equal(typeof field(installedSliceView, "filterSlices"), 'function');
  assert.equal(typeof field(installedSliceView, "groupBoardLanes"), 'function');
  assert.equal(typeof field(installedSliceView, "buildScopedGraph"), 'function');
  assert.equal(typeof field(installedSliceView, "computeDependencyChain"), 'function');

  const source = sliceViewCode;
  assert.ok(source);
  assert.doesNotMatch(source, /\bimport\b/, 'slice-view.js must stay zero-import for standalone embedding');
  assert.doesNotMatch(source, /\bfetch\s*\(/, 'slice-view.js must not call fetch');
  assert.doesNotMatch(source, /<\/script/i, 'slice-view.js must contain no closing script literal');

  const css = readFileSync(sliceCssPath, 'utf8');
  const whereRootMatch = /:where\(:root\)\s*\{([^}]+)\}/.exec(css);
  assert.ok(whereRootMatch, 'slice-view.css must declare fallback tokens inside :where(:root)');
  const whereRootBlock = whereRootMatch[1];
  assert.ok(whereRootBlock);
  for (const token of [
    '--bg:', '--surface:', '--panel:', '--elev:', '--edge:', '--edge-strong:',
    '--ink:', '--sub:', '--dim:', '--mint:', '--amber:', '--sky:', '--violet:', '--rose:',
  ]) {
    assert.ok(whereRootBlock.includes(token), `slice-view.css :where(:root) must define fallback token ${token}`);
  }
  const containerMatch = /\.upshot-slices\s*,\s*\.slice-insp\s*\{([^}]+)\}/.exec(css);
  assert.ok(containerMatch, 'slice-view.css must style .upshot-slices, .slice-insp');
  assert.doesNotMatch(present(containerMatch[1]), /--(?:bg|surface|panel|elev|edge|ink|sub|dim|mint|amber|sky|violet|rose)\s*:/,
    'slice-view.css must not override inherited Shell C tokens on .upshot-slices, .slice-insp');
});

test('renderSliceBrowser embeds slice-view.js safely with no unescaped closing script tags', () => {
  const loaded = loadPlans(fixtureRepo);
  assert.ok(!("error" in loaded));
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
  assert.ok(rel);
  assert.equal(rel.merged, 2);
  assert.equal(rel.total, 5);
  assert.equal(rel.inProgress, 1);
  assert.equal(rel.blocked, 1);
  assert.equal(rel.pct, 40);
  assert.equal(rel.optionLabel, 'Release 2.4 (2/5 merged)');

  const done = progress.byPlan.get('legacy-done');
  assert.ok(done);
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
  assert.deepEqual(describeSliceTag(present(snap.slices[0])), { label: 'Merged', toneClass: 't-merg' });
  assert.deepEqual(describeSliceTag(present(snap.slices[2])), { label: 'In progress', toneClass: 't-prog' });
  assert.deepEqual(describeSliceTag(present(snap.slices[3])), { label: 'Blocked', toneClass: 't-blk' });
  assert.deepEqual(describeSliceTag(present(snap.slices[5])), { label: 'Ready', toneClass: 't-auth' });
  assert.deepEqual(describeSliceTag(present(snap.slices[4])), { label: 'Proposed', toneClass: 't-prop' });
});

test('groupBoardLanes collapses Merged by default in Open only and groups Not kept / Superseded without empty columns', () => {
  const snap = makeRichSnapshot();

  // release-24 has NO not kept / superseded slices -> exactly 3 lanes, no empty archived column.
  const relBoard = groupBoardLanes(snap, { planFilter: 'release-24', openOnly: true });
  assert.deepEqual(relBoard.lanes.map(l => l.id), ['in progress', 'authorized', 'proposed']);
  assert.equal(present(relBoard.lanes[0]).slices.length, 1);
  assert.equal(present(relBoard.lanes[1]).slices.length, 1);
  assert.equal(present(relBoard.lanes[2]).slices.length, 1);
  assert.equal(relBoard.merged.count, 2);
  assert.equal(relBoard.merged.totalInPlan, 2);
  assert.equal(relBoard.merged.expanded, false);

  // Include merged expands the Merged lane by default.
  const relWithMerged = groupBoardLanes(snap, { planFilter: 'release-24', openOnly: false });
  assert.equal(relWithMerged.merged.expanded, true);

  // saved-views has both superseded and not kept -> grouped into one archived lane.
  const savedBoard = groupBoardLanes(snap, { planFilter: 'saved-views', openOnly: true });
  assert.deepEqual(savedBoard.lanes.map(l => l.id), ['in progress', 'authorized', 'proposed', 'archived']);
  assert.equal(present(savedBoard.lanes[3]).label, 'Not kept / Superseded');
  assert.deepEqual(present(savedBoard.lanes[3]).slices.map(s => s.ref), ['saved-views/4', 'saved-views/3']);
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
  assert.ok(ext);
  assert.equal(ext.length, 1);
  assert.equal(present(ext[0]).target, 'release-24/1');
  assert.equal(present(ext[0]).resolved, true);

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
  assert.ok(planWrap);
  assert.equal(planWrap.hidden, false);
  const layout = findAll(root, '.slice-layout')[0];
  assert.ok(layout);
  assert.ok(layout.classList.contains('slice-split'));
  const inspector = findAll(root, '.slice-inspector')[0];
  assert.ok(inspector);

  // Per-plan progress bar sets CSSOM --w without inline style attributes.
  const progFills = findAll(root, '.prog-bar').map(b => present(b.children[0]).style.getPropertyValue('--w'));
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
  assert.equal(present(nodeByRef.get('release-24/3')).getAttribute('aria-pressed'), 'true');
  assert.equal(present(nodeByRef.get('release-24/1')).classList.contains('chain-upstream'), true);
  assert.equal(present(nodeByRef.get('release-24/4')).classList.contains('chain-downstream'), true);
  assert.equal(present(nodeByRef.get('release-24/1')).classList.contains('dimmed'), false);
  assert.equal(present(nodeByRef.get('release-24/4')).classList.contains('dimmed'), false);
  assert.equal(present(nodeByRef.get('saved-views/2')).classList.contains('dimmed'), true);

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
  const selectedByUser: string[] = [];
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
  assert.ok(searchInput);
  searchInput.value = 'export';
  searchInput.dispatch('input', { target: searchInput });

  handle.setView('board');
  const mergedBanner = findAll(root, '.merged-banner')[0];
  assert.ok(mergedBanner);
  assert.equal(mergedBanner.getAttribute('aria-expanded'), 'false');
  mergedBanner.click();
  assert.equal(present(findAll(root, '.merged-banner')[0]).getAttribute('aria-expanded'), 'true');

  const authLaneList = findAll(root, '.lane-list').find(el => el.getAttribute('data-lane') === 'authorized');
  assert.ok(authLaneList);
  authLaneList.scrollTop = 148;

  // Periodic background poll passes same options (openOnly: true, planFilter: 'release-24') -> must preserve everything!
  const nextSnap = structuredClone(snap);
  present(nextSnap.slices.find(s => s.ref === 'release-24/4')).summary = 'Updated streaming export summary.';
  handle.update(nextSnap, {
    planFilter: 'release-24',
    inspectorEl: externalInspector,
    openOnly: true,
    onSelect: ref => selectedByUser.push(ref),
  });

  assert.equal(findAll(root, '.slice-search')[0], searchInput, 'search input node stays mounted across update()');
  assert.equal(searchInput.value, 'export');
  assert.equal(present(findAll(root, '.merged-banner')[0]).getAttribute('aria-expanded'), 'true', 'user Merged expansion preserved across poll');
  const authLaneAfter = findAll(root, '.lane-list').find(el => el.getAttribute('data-lane') === 'authorized');
  assert.ok(authLaneAfter);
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
  assert.equal(present(findAll(externalInspector, '.insp-title')[0]).focused, true, 'jump=true focuses inspector title');

  // Clicking a slice row invokes onSelect and redraws inspector even if Shell C previously cleared it.
  externalInspector.replaceChildren();
  present(findAll(root, '[data-ref="release-24/1"]')[0]).click();
  assert.deepEqual(selectedByUser, ['release-24/1']);
  assert.match(collectText(externalInspector), /Shared search index/);

  // Explicit renderInspector() repopulates cleared inspectorEl (Task -> Slice handback).
  externalInspector.replaceChildren();
  handle.renderInspector();
  assert.match(collectText(externalInspector), /release-24\/1/);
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
  assert.ok(searchInput);
  assert.equal(searchInput.getAttribute('autocapitalize'), 'none');
  assert.equal(searchInput.getAttribute('enterkeyhint'), 'search');

  // Tapping a slice row opens the standalone mobile inspector sheet.
  present(findAll(root, '[data-ref="release-24/3"]')[0]).click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  assert.equal(backdrop.classList.contains('mobile-inspector-open'), true);

  // Close button dismisses sheet.
  closeBtn.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Tapping again then clicking backdrop dismisses sheet.
  present(findAll(root, '[data-ref="release-24/4"]')[0]).click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  backdrop.click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Pressing Escape inside standalone view dismisses sheet.
  present(findAll(root, '[data-ref="release-24/4"]')[0]).click();
  assert.equal(sheet.classList.contains('mobile-inspector-open'), true);
  root.dispatch('keydown', { key: 'Escape' });
  assert.equal(sheet.classList.contains('mobile-inspector-open'), false);

  // Switching to Board closes any open sheet.
  present(findAll(root, '[data-ref="release-24/4"]')[0]).click();
  present(findAll(root, '[data-mode="board"]')[0]).click();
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
