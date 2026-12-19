import {
  aggregatePlanProgress,
  createApiClient,
  DEFAULT_UI_PREFS,
  describeWork,
  filterSlicesSnapshot,
  formatHarnessName,
  formatModelName,
  formatSessionSource,
  inferProvider,
  isSessionTask,
  patchDashboardState,
  selectTelemetryGauges,
  summarizeCoverage,
  summarizeWorktrees,
  taskEvidence,
  taskIdentity,
  taskToneColor,
} from './work-model.js';
import { createProviderIcon, createUpshotLogo } from './work-icons.js';
import { mountSliceView } from './slice-view.js';
import * as defaultTimelinePanel from './timeline-view.js';
import * as defaultInsightsPanel from './insights-view.js';
import * as defaultSettingsPanel from './settings-view.js';

const SLICE_MODES = ['list', 'board', 'graph'];
const ALL_MODES = ['list', 'board', 'graph', 'timeline'];
const MODE_LABELS = Object.freeze({
  list: 'List',
  board: 'Board',
  graph: 'Graph',
  timeline: 'Timeline',
});
const SLICE_STATE_LABELS = Object.freeze({
  proposed: 'Proposed',
  authorized: 'Authorized',
  'in progress': 'In progress',
  merged: 'Merged',
  'not kept': 'Not kept',
  superseded: 'Superseded',
});
const REFRESH_CHOICES = Object.freeze([
  [0, 'Off'],
  [30, '30s'],
  [60, '60s'],
  [300, '5m'],
]);
const MODEL_COLORS = ['var(--mint)', 'var(--sky)', 'var(--violet)', 'var(--amber)'];
const MAX_WORKTREE_DRAWER_CACHE = 64;

function cleanDisplayText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
}

function el(doc, tag, className, ...children) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function btn(doc, className, onClick, ...children) {
  const node = el(doc, 'button', className, ...children);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

function plural(amount, singular, pluralWord = `${singular}s`) {
  return `${amount} ${amount === 1 ? singular : pluralWord}`;
}

function activeLabel({ verified, coverage }) {
  if (coverage === 'complete') return plural(verified, 'active task');
  if (!verified) return 'Active count unknown';
  return `${plural(verified, 'verified active task')} · Incomplete coverage`;
}

function toneVar(tone) {
  if (tone === 'mint') return 'var(--mint)';
  if (tone === 'amber') return 'var(--amber)';
  if (tone === 'rose') return 'var(--rose)';
  if (tone === 'sky') return 'var(--sky)';
  if (tone === 'violet') return 'var(--violet)';
  if (tone === 'sub') return 'var(--sub)';
  return 'var(--dim)';
}

function formatRefreshLabel(seconds, status, busy, errorStatus) {
  if (status === 'stopped') return 'Live refresh paused (server stopped)';
  if (errorStatus === 403) return 'Session expired';
  if (busy) return 'Refreshing…';
  const cadence = !seconds ? 'Manual ↻' : seconds === 300 ? 'Auto 5m ↻' : `Auto ${seconds}s ↻`;
  if (status === 'error') return `Refresh error · ${cadence}`;
  return cadence;
}

function safeGithubLink(doc, href, label) {
  try {
    const url = new URL(href);
    if (url.origin !== 'https://github.com' || url.username || url.password) return label;
    const link = el(doc, 'a', '', label);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch {
    return label;
  }
}

function isDescendant(container, target) {
  if (!container || !target) return false;
  if (typeof container.contains === 'function') return container.contains(target);
  let cur = target;
  while (cur) {
    if (cur === container) return true;
    cur = cur.parentNode;
  }
  return false;
}

function readCsrfMeta(doc) {
  const meta = doc?.querySelector?.('meta[name="upshot-csrf"]');
  return meta?.getAttribute?.('content') || null;
}

/**
 * Mount the Shell C Command Center dashboard and return a live controller.
 */
export function mountWorkView(root, initialSnapshot, options = {}) {
  const doc = options.document ?? root?.ownerDocument ?? globalThis.document;
  const mountSlice = options.mountSlice ?? mountSliceView;
  const panels = {
    timeline: options.panels?.timeline ?? defaultTimelinePanel,
    insights: options.panels?.insights ?? defaultInsightsPanel,
    settings: options.panels?.settings ?? defaultSettingsPanel,
  };
  const apiClient = options.apiClient ?? createApiClient({
    readCsrf: () => readCsrfMeta(doc),
  });

  const initialPrefs = {
    ...DEFAULT_UI_PREFS,
    ...(initialSnapshot?.uiPrefs ?? {}),
  };
  const loadedBuildHash = cleanDisplayText(initialSnapshot?.buildHash) || null;
  const loadedUpshotVersion = cleanDisplayText(initialSnapshot?.upshotVersion) || null;
  const reloadPage = typeof options.reloadPage === 'function'
    ? options.reloadPage
    : () => globalThis.location?.reload?.();
  const initialWork = describeWork(initialSnapshot ?? { projects: [], pools: [] });
  const initialProject = options.projectId
    ? initialWork.projects.find(project => project.id === options.projectId) ?? null
    : null;

  let state = {
    snapshot: initialSnapshot ?? { projects: [], pools: [] },
    projectId: initialProject?.id ?? null,
    project: initialProject,
    planFilter: 'all',
    surface: 'work',
    mode: ALL_MODES.includes(initialPrefs.defaultView) ? initialPrefs.defaultView : 'list',
    openOnly: initialPrefs.defaultOpenOnly !== false,
    uiPrefs: initialPrefs,
    selectedSliceRef: null,
    selectedTaskId: null,
    inspectKind: initialPrefs.defaultView === 'timeline' ? 'task' : 'slice',
    overviewFilter: options.defaultFilter ?? initialWork.defaultFilter,
    apiAvailable: apiClient.isAvailable(),
    apiStatus: apiClient.getStatus().status,
    apiErrorStatus: null,
    refreshing: false,
    coverageOpen: false,
    mobileInspectorOpen: false,
  };

  let customInspectorNode = null;
  let inspectorOwner = null;
  let activePanelKey = null;
  let activePanelHandle = null;
  let activePanelContainer = null;
  let sliceHost = null;
  let sliceHandle = null;
  let sliceProjectId = null;
  let sliceIsLegacy = false;
  let sliceFingerprint = null;
  let pollTimer = null;
  let lastRefreshAt = Date.now();
  let refreshGeneration = 0;
  let queuedExplicitRefresh = null;
  let stickyObserver = null;
  let activeWorktreesEl = null;
  const worktreeDrawerOpen = new Map();
  let destroyed = false;

  function readWorktreeDrawerOpen(projectId) {
    if (!projectId) return false;
    return Boolean(worktreeDrawerOpen.get(projectId));
  }

  function writeWorktreeDrawerOpen(projectId, isOpen) {
    if (!projectId) return;
    worktreeDrawerOpen.delete(projectId);
    worktreeDrawerOpen.set(projectId, Boolean(isOpen));
    while (worktreeDrawerOpen.size > MAX_WORKTREE_DRAWER_CACHE) {
      const oldest = worktreeDrawerOpen.keys().next().value;
      worktreeDrawerOpen.delete(oldest);
    }
  }

  function captureWorktreeDrawerState() {
    if (!activeWorktreesEl) return;
    const pid = activeWorktreesEl.getAttribute?.('data-project-id');
    if (pid) writeWorktreeDrawerOpen(pid, Boolean(activeWorktreesEl.open));
  }

  // Persistent top-level shell structure so in-place refreshes preserve scroll & mounted panels.
  const app = el(doc, 'section', 'upshot-work app');
  app.setAttribute('aria-label', 'Upshot Command Center');
  const stickyHeadEl = el(doc, 'div', 'shell-sticky-head');
  const topbarEl = el(doc, 'header', 'topbar');
  const telemetryEl = el(doc, 'div', 'telemetry');
  stickyHeadEl.append(topbarEl, telemetryEl);
  const subbarEl = el(doc, 'div', 'subbar');
  const splitEl = el(doc, 'div', 'split');
  const mainPaneEl = el(doc, 'div', 'main-pane');
  const inspectorBackdropEl = el(doc, 'div', 'inspector-backdrop');
  inspectorBackdropEl.setAttribute('aria-hidden', 'true');
  const inspectorSheetEl = el(doc, 'div', 'inspector-sheet');
  const inspectorSheetHandleEl = el(doc, 'span', 'inspector-sheet-handle');
  inspectorSheetHandleEl.setAttribute('aria-hidden', 'true');
  const inspectorSheetTitleEl = el(doc, 'span', 'inspector-sheet-title', 'Details');
  const inspectorCloseBtn = btn(doc, 'insp-close-btn', () => closeMobileInspector(), 'Close ×');
  inspectorCloseBtn.setAttribute('aria-label', 'Close inspector');
  const inspectorSheetBarEl = el(
    doc,
    'div',
    'inspector-sheet-bar',
    inspectorSheetHandleEl,
    el(doc, 'div', 'inspector-sheet-bar-row', inspectorSheetTitleEl, inspectorCloseBtn),
  );
  const inspectorEl = el(doc, 'aside', 'inspector');
  inspectorEl.setAttribute('aria-label', 'Inspector');
  inspectorSheetEl.append(inspectorSheetBarEl, inspectorEl);
  inspectorBackdropEl.addEventListener('click', () => closeMobileInspector());
  const footerEl = el(doc, 'footer', 'work-footer');
  splitEl.append(mainPaneEl, inspectorBackdropEl, inspectorSheetEl);
  app.append(stickyHeadEl, subbarEl, splitEl, footerEl);
  root.replaceChildren(app);

  function syncMobileInspectorChrome() {
    const visible = state.surface === 'work' && Boolean(state.project);
    if (!visible) state.mobileInspectorOpen = false;
    inspectorEl.hidden = !visible;
    inspectorSheetEl.hidden = !visible;
    inspectorBackdropEl.hidden = !visible;
    const sheetOpen = visible && state.mobileInspectorOpen;
    inspectorSheetEl.classList.toggle('mobile-inspector-open', sheetOpen);
    inspectorBackdropEl.classList.toggle('mobile-inspector-open', sheetOpen);
    inspectorSheetTitleEl.textContent = customInspectorNode
      ? (customInspectorNode.getAttribute?.('data-inspector-title') || 'Details')
      : state.inspectKind === 'task'
        ? (isSessionTask(findSelectedTask()) ? 'Session details' : 'Task routing')
        : 'Slice details';
  }

  function openMobileInspector() {
    if (state.surface !== 'work' || !state.project) return;
    state.mobileInspectorOpen = true;
    inspectorEl.scrollTop = 0;
    syncMobileInspectorChrome();
  }

  function closeMobileInspector() {
    if (!state.mobileInspectorOpen) return;
    state.mobileInspectorOpen = false;
    syncMobileInspectorChrome();
  }

  function syncStickyHeadHeight() {
    const height = stickyHeadEl?.offsetHeight;
    if (Number.isFinite(height) && height > 0) {
      app.style.setProperty('--sticky-head-h', `${height}px`);
      const subbarHeight = subbarEl && !subbarEl.hidden ? (subbarEl.offsetHeight || 0) : 0;
      app.style.setProperty('--sticky-top-h', `${height + subbarHeight}px`);
    }
  }

  if (typeof globalThis.ResizeObserver === 'function') {
    stickyObserver = new globalThis.ResizeObserver(() => syncStickyHeadHeight());
    stickyObserver.observe(stickyHeadEl);
    stickyObserver.observe(subbarEl);
  }

  function buildPanelState() {
    return {
      snapshot: state.snapshot,
      projectId: state.projectId,
      project: state.project,
      planFilter: state.planFilter,
      uiPrefs: { ...state.uiPrefs },
      selectedSliceRef: state.selectedSliceRef,
      selectedTaskId: state.selectedTaskId,
      apiAvailable: state.apiAvailable,
    };
  }

  function buildSliceOptions() {
    return {
      planFilter: state.planFilter,
      inspectorEl,
      openOnly: state.openOnly,
      onSelect: ref => {
        if (!ref) return;
        customInspectorNode = null;
        state.selectedSliceRef = ref;
        state.inspectKind = 'slice';
        renderTelemetry();
        if (sliceIsLegacy || typeof sliceHandle?.update !== 'function') {
          renderInspector();
        } else {
          inspectorOwner = 'slice';
        }
        openMobileInspector();
      },
    };
  }

  function destroyActivePanel() {
    if (activePanelHandle && typeof activePanelHandle.destroy === 'function') {
      try {
        activePanelHandle.destroy();
      } catch {
        // Panel cleanup errors should not break shell transitions.
      }
    }
    activePanelKey = null;
    activePanelHandle = null;
    activePanelContainer = null;
  }

  function selectSlice(ref) {
    if (!ref) return;
    customInspectorNode = null;
    state.surface = 'work';
    let targetSlice = (state.project?.slices?.slices ?? []).find(s => s.ref === ref) ?? null;
    if (!targetSlice) {
      const owner = (state.snapshot.projects ?? []).find(p =>
        (p.slices?.slices ?? []).some(s => s.ref === ref));
      if (owner) {
        state.project = owner;
        state.projectId = owner.id;
        targetSlice = (owner.slices?.slices ?? []).find(s => s.ref === ref) ?? null;
      }
    }
    if (targetSlice) {
      if (state.planFilter !== 'all' && targetSlice.plan && targetSlice.plan !== state.planFilter) {
        state.planFilter = targetSlice.plan;
      }
      if (targetSlice.state === 'merged' && state.openOnly) {
        state.openOnly = false;
      }
    }
    state.selectedSliceRef = ref;
    state.inspectKind = 'slice';
    state.mobileInspectorOpen = true;
    if (state.mode === 'timeline') state.mode = 'list';
    renderAll();
    inspectorEl.scrollTop = 0;
    sliceHandle?.select?.(ref, true);
  }

  function selectTask(taskOrId) {
    if (!taskOrId) return;
    customInspectorNode = null;
    let targetProject = state.project;
    let targetTask = null;
    let targetId = null;

    if (typeof taskOrId === 'string') {
      targetId = taskOrId;
      for (const proj of state.snapshot.projects ?? []) {
        const list = proj.tasks ?? [];
        const idx = list.findIndex((item, i) => taskIdentity(item, i) === taskOrId);
        if (idx >= 0) {
          targetProject = proj;
          targetTask = list[idx];
          break;
        }
      }
    } else if (typeof taskOrId === 'object') {
      targetTask = taskOrId;
      for (const proj of state.snapshot.projects ?? []) {
        const list = proj.tasks ?? [];
        const idx = list.indexOf(taskOrId);
        if (idx >= 0) {
          targetProject = proj;
          targetId = taskIdentity(taskOrId, idx);
          break;
        }
      }
      if (!targetId) targetId = taskIdentity(taskOrId, 0);
    }

    if (targetProject && targetProject.id !== state.projectId) {
      state.project = targetProject;
      state.projectId = targetProject.id;
      state.planFilter = 'all';
    }
    state.surface = 'work';
    state.selectedTaskId = targetId;
    state.inspectKind = 'task';
    state.mobileInspectorOpen = true;
    if (targetTask && !state.project) {
      state.project = targetProject;
    }
    renderAll();
    inspectorEl.scrollTop = 0;
  }

  function setInspector(node, options = {}) {
    customInspectorNode = node ?? null;
    const shouldOpenMobile = options?.openMobile !== false && options?.preserveMobileSheet !== true;
    if (customInspectorNode && shouldOpenMobile && state.surface === 'work' && state.project) {
      state.mobileInspectorOpen = true;
      inspectorEl.scrollTop = 0;
    }
    renderInspector();
  }

  function applyUiPrefs(nextPrefs) {
    if (!nextPrefs || typeof nextPrefs !== 'object') return;
    refreshGeneration += 1;
    const prevOpenOnly = state.uiPrefs.defaultOpenOnly;
    const prevInterval = state.uiPrefs.refreshIntervalSec;
    state.uiPrefs = {
      ...state.uiPrefs,
      ...nextPrefs,
    };
    if (typeof nextPrefs.defaultOpenOnly === 'boolean' && nextPrefs.defaultOpenOnly !== prevOpenOnly) {
      state.openOnly = nextPrefs.defaultOpenOnly;
    }
    if (nextPrefs.refreshIntervalSec !== undefined && nextPrefs.refreshIntervalSec !== prevInterval) {
      schedulePoll();
    }
    const sliceVisible = state.surface === 'work' && SLICE_MODES.includes(state.mode) && Boolean(state.project);
    if (!sliceVisible && typeof sliceHandle?.update === 'function' && state.project?.slices) {
      sliceHandle.update(state.project.slices, buildSliceOptions());
    }
    renderAll();
  }

  function setPlanFilter(plan) {
    const next = typeof plan === 'string' && plan ? plan : 'all';
    if (next === state.planFilter) return;
    state.planFilter = next;
    const sliceVisible = state.surface === 'work' && SLICE_MODES.includes(state.mode) && Boolean(state.project);
    if (!sliceVisible && typeof sliceHandle?.update === 'function' && state.project?.slices) {
      sliceHandle.update(state.project.slices, buildSliceOptions());
    }
    renderAll();
  }

  async function refresh({ background = false } = {}) {
    if (destroyed || !apiClient) return { ok: false, skipped: true };
    if (!state.apiAvailable && background) return { ok: false, disabled: true };
    if (state.refreshing) {
      if (background) return { ok: false, skipped: true };
      // Cancel effect of the in-flight poll and run this explicit refresh as soon as it settles.
      refreshGeneration += 1;
      if (!queuedExplicitRefresh) {
        let resolveQueued;
        const promise = new Promise(resolve => { resolveQueued = resolve; });
        queuedExplicitRefresh = { promise, resolve: resolveQueued };
      }
      return queuedExplicitRefresh.promise;
    }

    const gen = background ? refreshGeneration : ++refreshGeneration;
    const requestedProjectId = state.projectId || undefined;
    state.refreshing = true;
    renderTopbar();

    let result;
    try {
      result = await apiClient.fetchSnapshot({
        projectId: requestedProjectId,
        background,
      });
    } finally {
      state.refreshing = false;
      lastRefreshAt = Date.now();
    }

    const stale = destroyed || gen !== refreshGeneration;
    if (!stale) {
      state.apiAvailable = apiClient.isAvailable();
      state.apiStatus = apiClient.getStatus().status;
      if (result.ok && result.data) {
        state.apiErrorStatus = null;
        applySnapshot(result.data);
        schedulePoll();
      } else {
        state.apiErrorStatus = result.status || null;
        let projectCleared = false;
        if (result.status === 400 && requestedProjectId && state.projectId === requestedProjectId) {
          state.projectId = null;
          state.project = null;
          state.planFilter = 'all';
          state.selectedSliceRef = null;
          state.selectedTaskId = null;
          projectCleared = true;
        }
        if (result.stopped || result.disabled || result.status === 403) {
          clearPollTimer();
        } else {
          schedulePoll();
        }
        if (projectCleared) renderAll();
        else {
          renderTopbar();
          renderFooter();
        }
      }
    } else if (!destroyed) {
      renderTopbar();
    }

    if (!destroyed && queuedExplicitRefresh) {
      const pending = queuedExplicitRefresh;
      queuedExplicitRefresh = null;
      refresh({ background: false }).then(pending.resolve);
    }

    return stale ? { ok: false, stale: true } : result;
  }

  const panelHost = {
    api: Object.defineProperties({
      post: (path, payload) => apiClient.post(path, payload),
      refresh: opts => refresh(opts),
      getCsrf: () => apiClient.getCsrf(),
    }, {
      available: {
        enumerable: true,
        get() {
          return state.apiAvailable;
        },
      },
    }),
    shell: {
      selectSlice,
      selectTask,
      setInspector,
      applyUiPrefs,
      setPlanFilter,
    },
  };

  function clearPollTimer() {
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  }

  function schedulePoll() {
    clearPollTimer();
    if (destroyed || !state.apiAvailable || state.apiStatus === 'stopped' || state.apiErrorStatus === 403) return;
    const sec = Number(state.uiPrefs.refreshIntervalSec);
    if (!Number.isFinite(sec) || sec <= 0) return;
    if (doc?.visibilityState === 'hidden') return;
    const elapsed = Date.now() - lastRefreshAt;
    const delay = Math.max(250, sec * 1000 - elapsed);
    pollTimer = setTimeout(() => {
      pollTimer = null;
      if (destroyed || doc?.visibilityState === 'hidden') return;
      refresh({ background: true });
    }, delay);
  }

  function onVisibilityChange() {
    if (destroyed) return;
    if (doc?.visibilityState === 'hidden') {
      clearPollTimer();
      return;
    }
    const sec = Number(state.uiPrefs.refreshIntervalSec);
    if (!state.apiAvailable || state.apiStatus === 'stopped' || state.apiErrorStatus === 403 || !sec) return;
    if (Date.now() - lastRefreshAt >= sec * 1000) {
      refresh({ background: true });
    } else {
      schedulePoll();
    }
  }

  function onDocumentKeyDown(event) {
    if (destroyed || event?.key !== 'Escape') return;
    if (state.coverageOpen) {
      state.coverageOpen = false;
      renderTopbar();
      return;
    }
    if (state.mobileInspectorOpen) {
      closeMobileInspector();
    }
  }

  function onDocumentClick(event) {
    if (destroyed || !state.coverageOpen) return;
    const covWrap = topbarEl.querySelector?.('.cov-wrap');
    if (covWrap && isDescendant(covWrap, event?.target)) return;
    state.coverageOpen = false;
    renderTopbar();
  }

  if (typeof doc?.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', onVisibilityChange);
    doc.addEventListener('keydown', onDocumentKeyDown);
    doc.addEventListener('click', onDocumentClick);
  }

  function currentProjectTasks() {
    return Array.isArray(state.project?.tasks) ? state.project.tasks : [];
  }

  function findSelectedTask() {
    const tasks = currentProjectTasks();
    if (!tasks.length) return null;
    if (state.selectedTaskId) {
      const idx = tasks.findIndex((t, i) => taskIdentity(t, i) === state.selectedTaskId);
      if (idx >= 0) return tasks[idx];
    }
    const work = describeWork(state.snapshot);
    const active = state.project ? (work.activity.get(state.project)?.activeTasks ?? []) : [];
    return active[0] ?? tasks[0] ?? null;
  }

  function findSelectedSlice() {
    const slices = state.project?.slices?.slices ?? [];
    if (!slices.length) return null;
    if (state.selectedSliceRef) {
      const exact = slices.find(s => s.ref === state.selectedSliceRef);
      if (exact) return exact;
    }
    return slices.find(s => s.state === 'in progress')
      ?? slices.find(s => s.state === 'authorized' && !s.ready)
      ?? slices.find(s => s.state === 'authorized')
      ?? slices[0];
  }

  function syncLegacySliceMode() {
    if (!sliceHost || typeof sliceHandle?.update === 'function') return;
    const targetLabel = MODE_LABELS[state.mode];
    if (!targetLabel) return;
    const modeButtons = sliceHost.querySelectorAll?.('.views button') ?? [];
    for (const button of modeButtons) {
      if (button.textContent === targetLabel && button.getAttribute('aria-pressed') !== 'true') {
        button.click();
        break;
      }
    }
  }

  function ensureSliceHost() {
    if (!state.project?.slices) {
      sliceHost = null;
      sliceHandle = null;
      sliceProjectId = null;
      sliceIsLegacy = false;
      sliceFingerprint = null;
      return null;
    }
    const sameProject = sliceProjectId === state.project.id && sliceHost && sliceHandle;
    const opts = buildSliceOptions();
    if (sameProject) {
      if (!sliceIsLegacy && typeof sliceHandle.update === 'function') {
        sliceHost.classList.remove('legacy-slice-host');
        if (state.inspectKind === 'slice' && inspectorOwner !== 'slice') {
          inspectorEl.replaceChildren();
        }
        sliceHandle.update(state.project.slices, opts);
        if (typeof sliceHandle.setView === 'function') {
          sliceHandle.setView(state.mode);
        }
        if (state.inspectKind === 'slice' && ((inspectorEl.children?.length ?? 0) > 0 || Boolean(inspectorEl.textContent))) {
          inspectorOwner = 'slice';
        }
      } else {
        const effectiveSlices = filterSlicesSnapshot(state.project.slices, {
          planFilter: state.planFilter,
          openOnly: state.openOnly,
        });
        const nextFp = JSON.stringify(effectiveSlices);
        if (nextFp !== sliceFingerprint) {
          sliceFingerprint = nextFp;
          sliceHandle = mountSlice(sliceHost, effectiveSlices, opts);
          sliceIsLegacy = typeof sliceHandle?.update !== 'function';
          sliceHost.classList.toggle('legacy-slice-host', sliceIsLegacy);
          if (state.selectedSliceRef) sliceHandle?.select?.(state.selectedSliceRef, false);
        }
        syncLegacySliceMode();
      }
      return sliceHost;
    }

    sliceHost = el(doc, 'section', 'slice-host shell-slice-host');
    sliceHost.setAttribute('aria-label', 'Project slices');
    sliceHost.addEventListener('click', event => {
      const target = event?.target?.closest?.('[data-ref]');
      if (!target) return;
      const ref = target.getAttribute('data-ref');
      if (ref) {
        customInspectorNode = null;
        state.selectedSliceRef = ref;
        state.inspectKind = 'slice';
        if (sliceIsLegacy || typeof sliceHandle?.update !== 'function') {
          renderInspector();
        } else {
          inspectorOwner = 'slice';
        }
        openMobileInspector();
      }
    });
    sliceProjectId = state.project.id;
    sliceHandle = mountSlice(sliceHost, state.project.slices, opts);
    sliceIsLegacy = typeof sliceHandle?.update !== 'function';
    sliceHost.classList.toggle('legacy-slice-host', sliceIsLegacy);
    if (sliceIsLegacy) {
      const effectiveSlices = filterSlicesSnapshot(state.project.slices, {
        planFilter: state.planFilter,
        openOnly: state.openOnly,
      });
      const rawFp = JSON.stringify(state.project.slices);
      const filteredFp = JSON.stringify(effectiveSlices);
      sliceFingerprint = filteredFp;
      if (filteredFp !== rawFp) {
        sliceHandle = mountSlice(sliceHost, effectiveSlices, opts);
      }
      if (state.selectedSliceRef) sliceHandle?.select?.(state.selectedSliceRef, false);
      syncLegacySliceMode();
    } else {
      sliceFingerprint = null;
      if (state.selectedSliceRef) sliceHandle?.select?.(state.selectedSliceRef, false);
      if (typeof sliceHandle?.setView === 'function') {
        sliceHandle.setView(state.mode);
      }
      if (state.inspectKind === 'slice' && ((inspectorEl.children?.length ?? 0) > 0 || Boolean(inspectorEl.textContent))) {
        inspectorOwner = 'slice';
      }
    }
    return sliceHost;
  }

  function renderTopbar() {
    topbarEl.replaceChildren();
    const brandChildren = [createUpshotLogo(doc), el(doc, 'span', '', 'Upshot')];
    const upshotVersion = cleanDisplayText(state.snapshot?.upshotVersion) || null;
    const formatVersion = value => (/^v/i.test(value) ? value : `v${value}`);
    if (upshotVersion) {
      const label = formatVersion(upshotVersion);
      const versionBadge = el(doc, 'span', 'brand-version', label);
      versionBadge.title = `Upshot ${label}`;
      versionBadge.setAttribute('aria-label', `Upshot version ${upshotVersion}`);
      brandChildren.push(versionBadge);
    }
    const stagedBuildHash = cleanDisplayText(state.snapshot?.stagedBuildHash) || null;
    const stagedUpshotVersion = cleanDisplayText(state.snapshot?.stagedUpshotVersion) || null;
    const serverBuildHash = cleanDisplayText(state.snapshot?.buildHash) || null;
    if (stagedBuildHash) {
      const stagedDiffersSemver = Boolean(stagedUpshotVersion && stagedUpshotVersion !== upshotVersion);
      const staleLabel = stagedDiffersSemver
        ? `Restart for ${formatVersion(stagedUpshotVersion)}`
        : 'Server outdated · Restart';
      const staleBadge = el(doc, 'span', 'brand-version-stale', staleLabel);
      staleBadge.title = 'Newer dashboard assets are staged on disk. Run "upshot dashboard serve" from the active plugin root to restart the server.';
      staleBadge.setAttribute('aria-label', `${staleLabel}. Run upshot dashboard serve from the active plugin root.`);
      brandChildren.push(staleBadge);
    } else if (!state.snapshot?.stagedBehindServer) {
      const versionDrifted = Boolean(loadedUpshotVersion && upshotVersion && upshotVersion !== loadedUpshotVersion);
      const buildDrifted = Boolean(loadedBuildHash && serverBuildHash && serverBuildHash !== loadedBuildHash);
      if (versionDrifted || buildDrifted) {
        const reloadLabel = versionDrifted
          ? `${formatVersion(upshotVersion)} ready · Reload`
          : 'Update ready · Reload';
        const reloadBtn = btn(doc, 'brand-version-drift', () => reloadPage(), reloadLabel);
        reloadBtn.title = 'The dashboard server upgraded after this tab loaded. Click to reload.';
        reloadBtn.setAttribute('aria-label', `${reloadLabel}. Reload tab to load the updated dashboard.`);
        brandChildren.push(reloadBtn);
      }
    }
    const brand = el(doc, 'div', 'brand', ...brandChildren);
    topbarEl.append(brand);

    // Project selector
    const projWrap = el(doc, 'div', 'sel-wrap');
    const projLabel = el(doc, 'label', '', 'Project');
    projLabel.setAttribute('for', 'work-proj-sel');
    const projSel = el(doc, 'select', '');
    projSel.id = 'work-proj-sel';
    const allOpt = el(doc, 'option', '', 'All projects (Overview)');
    allOpt.value = '';
    if (!state.projectId) allOpt.selected = true;
    projSel.append(allOpt);
    for (const proj of state.snapshot.projects ?? []) {
      const opt = el(doc, 'option', '', proj.name || proj.id);
      opt.value = proj.id;
      if (proj.id === state.projectId) opt.selected = true;
      projSel.append(opt);
    }
    projSel.addEventListener('change', event => {
      const nextId = event.target.value || null;
      state.projectId = nextId;
      state.project = nextId
        ? (state.snapshot.projects ?? []).find(p => p.id === nextId) ?? null
        : null;
      state.planFilter = 'all';
      state.selectedSliceRef = null;
      state.selectedTaskId = null;
      state.mobileInspectorOpen = false;
      customInspectorNode = null;
      state.surface = 'work';
      renderAll();
    });
    projWrap.append(projLabel, projSel);
    topbarEl.append(projWrap);

    // Plan isolation selector (when viewing a project with plans)
    if (state.project?.slices) {
      const progress = aggregatePlanProgress(state.project.slices);
      if (progress.plans.length > 0) {
        const planWrap = el(doc, 'div', 'sel-wrap');
        const planLabel = el(doc, 'label', '', 'Plan');
        planLabel.setAttribute('for', 'work-plan-sel');
        const planSel = el(doc, 'select', '');
        planSel.id = 'work-plan-sel';
        const allPlanOpt = el(doc, 'option', '', progress.summary.allOptionLabel);
        allPlanOpt.value = 'all';
        if (state.planFilter === 'all') allPlanOpt.selected = true;
        planSel.append(allPlanOpt);
        for (const plan of progress.plans) {
          const opt = el(doc, 'option', '', plan.optionLabel);
          opt.value = plan.id;
          if (plan.id === state.planFilter) opt.selected = true;
          planSel.append(opt);
        }
        planSel.addEventListener('change', event => {
          setPlanFilter(event.target.value || 'all');
        });
        planWrap.append(planLabel, planSel);
        topbarEl.append(planWrap);
      }
    }

    // Right controls: coverage pill, ready-gated Insights/Settings, live refresh pill
    const right = el(doc, 'div', 'top-right');

    // Compact coverage/source status pill with popover
    const coverage = summarizeCoverage(state.snapshot, state.project);
    const covWrap = el(doc, 'div', 'cov-wrap');
    const covDot = el(doc, 'span', 'cov-dot');
    covDot.style.setProperty('--c', toneVar(coverage.tone));
    const covBtn = btn(doc, 'cov-pill', event => {
      event?.stopPropagation?.();
      state.coverageOpen = !state.coverageOpen;
      renderTopbar();
    }, covDot, el(doc, 'span', '', coverage.pillLabel));
    covBtn.setAttribute('aria-expanded', String(state.coverageOpen));
    covWrap.append(covBtn);

    const covPop = el(doc, 'div', 'cov-popover');
    covPop.hidden = !state.coverageOpen;
    covPop.addEventListener('click', event => event?.stopPropagation?.());
    const covCloseBtn = btn(doc, 'cov-close-btn', event => {
      event?.stopPropagation?.();
      state.coverageOpen = false;
      renderTopbar();
    }, '×');
    covCloseBtn.setAttribute('aria-label', 'Close source & coverage status');
    covPop.append(el(doc, 'div', 'cov-popover-head',
      el(doc, 'span', '', 'Source & coverage status'),
      el(doc, 'span', 'cov-popover-head-right',
        el(doc, 'span', '', coverage.pillLabel),
        covCloseBtn)));
    const covKv = el(doc, 'div', 'kv-box');
    for (const row of coverage.details) {
      const val = el(doc, 'span', 'kv-val', row.value);
      val.style.setProperty('--c', toneVar(row.tone));
      covKv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', row.label), val));
    }
    covPop.append(covKv);
    covWrap.append(covPop);
    right.append(covWrap);

    if (panels.insights?.ready === true) {
      const insBtn = btn(doc, 'icon-tab', () => {
        state.surface = state.surface === 'insights' ? 'work' : 'insights';
        renderAll();
      }, '✦ Insights');
      insBtn.setAttribute('aria-pressed', String(state.surface === 'insights'));
      right.append(insBtn);
    }

    if (panels.settings?.ready === true) {
      const setBtn = btn(doc, 'icon-tab', () => {
        state.surface = state.surface === 'settings' ? 'work' : 'settings';
        renderAll();
      }, '⚙ Settings');
      setBtn.setAttribute('aria-pressed', String(state.surface === 'settings'));
      right.append(setBtn);
    }

    // Live auto-refresh control
    const liveWrap = el(doc, 'div', 'live-wrap');
    if (!state.apiAvailable) {
      liveWrap.classList.add('static');
      const dot = el(doc, 'span', 'pulse idle');
      const pill = btn(doc, 'live-pill', null, dot, 'Static snapshot');
      pill.disabled = true;
      pill.title = 'Live refresh is disabled in synthetic or static snapshots.';
      liveWrap.append(pill);
    } else {
      const stopped = state.apiStatus === 'stopped';
      const errored = state.apiStatus === 'error' || state.apiErrorStatus === 403;
      if (stopped) liveWrap.classList.add('stopped');
      else if (errored) liveWrap.classList.add('errored');
      const dot = el(
        doc,
        'span',
        stopped || errored ? 'pulse paused' : state.uiPrefs.refreshIntervalSec ? 'pulse' : 'pulse idle',
      );
      const pill = btn(doc, 'live-pill', () => {
        refresh({ background: false });
      }, dot, formatRefreshLabel(state.uiPrefs.refreshIntervalSec, state.apiStatus, state.refreshing, state.apiErrorStatus));
      pill.title = stopped
        ? 'Dashboard server stopped. Click to retry connecting.'
        : state.apiErrorStatus === 403
          ? 'Dashboard session expired. Re-open the keyed preview URL.'
          : errored
            ? 'Last refresh failed. Polling will retry or click to refresh now.'
            : 'Refresh snapshot in place without reloading the page.';
      liveWrap.append(pill);

      const intervalSel = el(doc, 'select', 'live-select');
      intervalSel.setAttribute('aria-label', 'Auto-refresh interval');
      for (const [sec, label] of REFRESH_CHOICES) {
        const opt = el(doc, 'option', '', label);
        opt.value = String(sec);
        if (Number(state.uiPrefs.refreshIntervalSec) === sec) opt.selected = true;
        intervalSel.append(opt);
      }
      intervalSel.addEventListener('change', event => {
        const sec = Number(event.target.value);
        if (Number.isFinite(sec)) {
          state.uiPrefs = { ...state.uiPrefs, refreshIntervalSec: sec };
          schedulePoll();
          renderTopbar();
        }
      });
      liveWrap.append(intervalSel);
    }
    right.append(liveWrap);
    topbarEl.append(right);
  }

  function renderTelemetry() {
    telemetryEl.replaceChildren();
    const work = describeWork(state.snapshot);
    const now = Date.parse(state.snapshot.observedAt) || Date.now();

    // Active task pills (left side)
    const pillsWrap = el(doc, 'div', 'active-pills');
    const scopedProjects = state.project ? [state.project] : work.projects;
    const activeEntries = [];
    for (const proj of scopedProjects) {
      const tasks = proj.tasks ?? [];
      for (let i = 0; i < tasks.length; i += 1) {
        const task = tasks[i];
        if (task.active !== false && taskEvidence(task, proj) === 'current') {
          activeEntries.push({ project: proj, task, id: taskIdentity(task, i) });
        }
      }
    }

    if (activeEntries.length) {
      for (const entry of activeEntries) {
        const provider = inferProvider(entry.task);
        const isSession = isSessionTask(entry.task);
        const sessionSource = isSession ? formatSessionSource(entry.task.source) : null;
        const color = taskToneColor(entry.task, 'current');
        const label = !state.project && work.projects.length > 1
          ? `${entry.project.name}: ${entry.task.title || 'Assignment'}`
          : (entry.task.title || 'Assignment');
        const stateText = el(doc, 'span', 't-pill-state', `· ${entry.task.status || 'Active'}`);
        stateText.style.setProperty('--c', color);
        const pillChildren = [createProviderIcon(provider, doc)];
        if (isSession) {
          const kindTag = el(doc, 'span', 't-pill-kind', sessionSource ? `Session · ${sessionSource}` : 'Session');
          kindTag.style.setProperty('--c', color);
          pillChildren.push(kindTag);
        }
        pillChildren.push(el(doc, 'span', 't-pill-title', label), stateText);
        const pill = btn(doc, isSession ? 't-pill t-pill-session' : 't-pill', () => {
          if (entry.project.id !== state.projectId) {
            state.planFilter = 'all';
          }
          state.project = entry.project;
          state.projectId = entry.project.id;
          state.surface = 'work';
          state.selectedTaskId = entry.id;
          state.inspectKind = 'task';
          state.mobileInspectorOpen = true;
          customInspectorNode = null;
          renderAll();
          inspectorEl.scrollTop = 0;
        }, ...pillChildren);
        if (isSession) {
          pill.style.setProperty('--c', color);
        }
        const pressed = state.surface === 'work'
          && state.inspectKind === 'task'
          && state.projectId === entry.project.id
          && state.selectedTaskId === entry.id;
        pill.setAttribute('aria-pressed', String(pressed));
        pillsWrap.append(pill);
      }
    } else {
      const count = state.project?.activeCount ?? work.activeCount;
      pillsWrap.append(el(doc, 'span', 'telemetry-empty', activeLabel(count)));
    }

    // Provider capacity gauges (right side)
    const capWrap = el(doc, 'div', 'cap-strip');
    const gauges = selectTelemetryGauges(work.pools, { project: state.project, now });
    if (gauges.length) {
      for (const gauge of gauges) {
        const mini = el(doc, 'div', 'cap-mini');
        mini.title = gauge.tooltip;

        const nameSpan = el(doc, 'span', 'cap-mini-name',
          createProviderIcon(gauge.provider, doc),
          el(doc, 'span', '', gauge.window ? `${gauge.shortName} · ${gauge.window}` : gauge.shortName));
        if (gauge.stale) {
          nameSpan.append(el(doc, 'span', 'cap-stale', 'Stale'));
        }
        const valEl = el(doc, 'b', 'cap-mini-val', gauge.valueLabel);
        valEl.style.setProperty('--c', gauge.colorVar);
        mini.append(el(doc, 'div', 'cap-mini-head', nameSpan, valEl));

        const meter = el(doc, 'div', gauge.unknown ? 'meter unknown' : 'meter');
        meter.setAttribute('aria-hidden', 'true');
        if (!gauge.unknown) {
          const fill = el(doc, 'i', '');
          fill.style.setProperty('--w', `${gauge.percent}%`);
          fill.style.setProperty('--c', gauge.colorVar);
          meter.append(fill);
        }
        if (gauge.reservePercent !== null) {
          const marker = el(doc, 'span', 'res');
          marker.style.setProperty('--r', `${gauge.reservePercent}%`);
          meter.append(marker);
        }
        mini.append(meter);
        capWrap.append(mini);
      }
    } else {
      capWrap.append(el(doc, 'span', 'telemetry-empty', 'No capacity readings'));
    }

    telemetryEl.append(pillsWrap, capWrap);
  }

  function renderSubbar() {
    subbarEl.replaceChildren();
    if (!state.project && state.surface === 'work') {
      subbarEl.hidden = true;
      return;
    }
    subbarEl.hidden = false;

    const seg = el(doc, 'div', 'seg');
    seg.setAttribute('role', 'tablist');
    seg.setAttribute('aria-label', 'Workspace view');
    for (const mode of ALL_MODES) {
      const button = btn(doc, '', () => {
        state.surface = 'work';
        state.mode = mode;
        state.inspectKind = mode === 'timeline' ? 'task' : 'slice';
        state.mobileInspectorOpen = false;
        customInspectorNode = null;
        renderAll();
      }, MODE_LABELS[mode]);
      button.setAttribute('aria-pressed', String(state.surface === 'work' && state.mode === mode));
      seg.append(button);
    }
    subbarEl.append(seg);

    if (state.surface === 'work' && SLICE_MODES.includes(state.mode)) {
      const chips = el(doc, 'div', 'chips');
      chips.setAttribute('role', 'group');
      chips.setAttribute('aria-label', 'Slice scope');
      const openBtn = btn(doc, 'chip', () => {
        if (state.openOnly) return;
        state.openOnly = true;
        if (sliceIsLegacy) ensureSliceHost();
        else if (typeof sliceHandle?.update === 'function' && state.project?.slices) {
          sliceHandle.update(state.project.slices, buildSliceOptions());
        }
        renderSubbar();
      }, 'Open only');
      openBtn.setAttribute('aria-pressed', String(state.openOnly));
      const allBtn = btn(doc, 'chip', () => {
        if (!state.openOnly) return;
        state.openOnly = false;
        if (sliceIsLegacy) ensureSliceHost();
        else if (typeof sliceHandle?.update === 'function' && state.project?.slices) {
          sliceHandle.update(state.project.slices, buildSliceOptions());
        }
        renderSubbar();
      }, 'Include merged');
      allBtn.setAttribute('aria-pressed', String(!state.openOnly));
      chips.append(openBtn, allBtn);
      subbarEl.append(chips);
    } else {
      const hint = state.surface === 'insights'
        ? 'Live routing & local learning evidence'
        : state.surface === 'settings'
          ? 'Personal local configuration'
          : 'Interactive time window · click a task to inspect';
      subbarEl.append(el(doc, 'span', 'subbar-hint', hint));
    }
  }

  function renderOverview() {
    const work = describeWork(state.snapshot);
    const waitingCount = work.waiting.length;
    const headline = waitingCount === 1 ? 'One project needs you'
      : waitingCount > 1 ? `${waitingCount} projects need you` : 'All projects';
    const h1 = el(doc, 'h1', '', headline);
    h1.tabIndex = -1;
    const counts = el(doc, 'div', 'ov-counts',
      el(doc, 'strong', '', plural(work.projects.length, 'project')),
      el(doc, 'span', '', activeLabel(work.activeCount)));
    mainPaneEl.append(el(doc, 'div', 'ov-header', h1, counts));

    if (work.waiting.length) {
      const decWrap = el(doc, 'div', 'ov-decisions');
      for (const proj of work.waiting) {
        const decision = proj.decision;
        const card = btn(doc, 'decision-banner', () => {
          state.project = proj;
          state.projectId = proj.id;
          state.planFilter = 'all';
          state.surface = 'work';
          renderAll();
        },
        el(doc, 'span', 'decision-kicker', `${proj.name} / ${proj.status || 'Waiting for you'}`),
        el(doc, 'span', 'decision-title', decision.title),
        el(doc, 'span', 'decision-detail', decision.detail || 'Open project to inspect pending decision.'));
        decWrap.append(card);
      }
      mainPaneEl.append(decWrap);
    }

    // Projects list card with All / Active / Waiting filters
    const projectsCard = el(doc, 'section', 'box');
    const filters = el(doc, 'div', 'chips');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Project filter');
    for (const [key, label] of [['projects', 'All'], ['active', 'Active'], ['waiting', 'Waiting']]) {
      const text = key === 'active' && work.activeCount.coverage === 'incomplete'
        ? 'Verified active'
        : `${label} ${work[key].length}`;
      const chip = btn(doc, 'chip', () => {
        state.overviewFilter = key;
        renderWorkspace();
      }, text);
      chip.setAttribute('aria-pressed', String(state.overviewFilter === key));
      filters.append(chip);
    }
    projectsCard.append(el(doc, 'div', 'box-head', el(doc, 'h2', '', 'Projects'), filters));

    const list = work[state.overviewFilter] ?? work.projects;
    if (!list.length) {
      projectsCard.append(el(doc, 'p', 'insp-desc',
        state.overviewFilter === 'active' && work.activeCount.coverage === 'incomplete'
          ? 'No projects with verified activity.'
          : 'No projects in this view.'));
    } else {
      const listEl = el(doc, 'div', 'ov-list');
      for (const proj of list) {
        const info = work.activity.get(proj) ?? { activeTasks: [], count: { coverage: 'incomplete', verified: 0 } };
        const progress = proj.progress;
        const pct = progress && progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;
        const issues = proj.sources && [
          proj.sources.plans !== 'available' && `Plans ${proj.sources.plans}`,
          proj.sources.assignments !== 'available' && `Assignments ${proj.sources.assignments}`,
        ].filter(Boolean).join(' · ');

        const nameCol = el(doc, 'span', 'ov-col',
          el(doc, 'strong', '', proj.name || proj.id),
          proj.title ? el(doc, 'span', 'ov-sub', proj.title) : '');
        const wtSummary = summarizeWorktrees(proj);
        if (wtSummary.count > 0) {
          const baseWt = wtSummary.truncated
            ? `${wtSummary.count}+ linked worktrees`
            : plural(wtSummary.count, 'linked worktree');
          const wtLabel = wtSummary.dirtyCount > 0 ? `${baseWt} · ${wtSummary.dirtyCount} dirty` : baseWt;
          const wtChip = el(doc, 'span', 'ov-wt-chip', wtLabel);
          wtChip.title = 'Local Git worktrees (not counted as active agents)';
          nameCol.append(wtChip);
        }

        const progCol = el(doc, 'span', 'ov-col');
        if (progress) {
          const barFill = el(doc, 'i', '');
          barFill.style.setProperty('--w', `${pct}%`);
          const progLine = el(doc, 'span', 'plan-prog',
            el(doc, 'span', 'prog-bar', barFill),
            el(doc, 'span', '', `${progress.completed}/${progress.total} merged`));
          progCol.append(progLine);
          const subBits = [
            proj.status,
            Number.isInteger(progress.inProgress) && progress.inProgress > 0
              ? `${plural(progress.inProgress, 'slice')} in progress` : '',
          ].filter(Boolean).join(' · ');
          if (subBits) progCol.append(el(doc, 'span', 'ov-sub', subBits));
        } else {
          progCol.append(el(doc, 'span', 'ov-sub', proj.status || 'Status unavailable'));
        }
        if (issues) progCol.append(el(doc, 'span', 'ov-warn', issues));

        const models = [...new Set(info.activeTasks.map(t => t.model || 'Unknown model'))];
        const actCol = el(doc, 'span', 'ov-col', el(doc, 'span', 'stitle', activeLabel(info.count)));
        if (models.length) {
          const modelRow = el(doc, 'span', 'ov-models');
          for (const rawModel of models) {
            const fmt = formatModelName(rawModel);
            const chip = el(doc, 'span', 'ov-model-chip',
              createProviderIcon(inferProvider(rawModel), doc),
              fmt.label);
            if (fmt.raw && fmt.raw !== fmt.label) chip.title = fmt.raw;
            modelRow.append(chip);
          }
          actCol.append(modelRow);
        }

        const rowBtn = btn(doc, 'ov-project', () => {
          state.project = proj;
          state.projectId = proj.id;
          state.planFilter = 'all';
          state.surface = 'work';
          renderAll();
        }, nameCol, progCol, actCol);
        listEl.append(rowBtn);
      }
      projectsCard.append(listEl);
    }
    mainPaneEl.append(projectsCard);

    // Model allocation card
    const modelCard = el(doc, 'section', 'box');
    modelCard.append(el(doc, 'div', 'box-head',
      el(doc, 'h2', '', 'Model allocation'),
      el(doc, 'span', 'ov-sub', activeLabel(work.activeCount))));
    if (work.byModel.length) {
      const bar = el(doc, 'div', 'alloc-bar');
      bar.setAttribute('aria-hidden', 'true');
      const legend = el(doc, 'ul', 'alloc-legend');
      work.byModel.forEach(([rawModel, amount], index) => {
        const color = MODEL_COLORS[index % MODEL_COLORS.length];
        const seg = el(doc, 'span', 'alloc-seg');
        seg.style.setProperty('--c', color);
        seg.style.flexGrow = String(amount);
        bar.append(seg);

        const fmt = formatModelName(rawModel);
        const swatch = el(doc, 'span', 'alloc-swatch');
        swatch.style.setProperty('--c', color);
        const item = el(doc, 'li', '', swatch, createProviderIcon(inferProvider(rawModel), doc), `${fmt.label} · ${amount}`);
        if (fmt.raw && fmt.raw !== fmt.label) item.title = fmt.raw;
        legend.append(item);
      });
      modelCard.append(bar, legend);
    } else {
      modelCard.append(el(doc, 'p', 'insp-desc', 'No verified active model assignments in this snapshot.'));
    }
    mainPaneEl.append(modelCard);
  }

  function renderProjectDecision(decision) {
    const card = el(doc, 'section', 'decision-card');
    card.append(el(doc, 'h2', '', decision.title));
    if (decision.detail) card.append(el(doc, 'p', '', decision.detail));
    if (decision.checklist?.length) {
      card.append(el(doc, 'ol', '', ...decision.checklist.map(step => el(doc, 'li', '', step))));
    }
    card.append(el(doc, 'span', 'ov-sub', 'Reply in the project conversation when you’re ready.'));
    return card;
  }

  function renderWorktreesSection(project) {
    const worktrees = Array.isArray(project?.worktrees) ? project.worktrees : [];
    if (!worktrees.length) return null;
    const wtSummary = summarizeWorktrees(project);
    const isOpen = readWorktreeDrawerOpen(project.id);

    const details = el(doc, 'details', 'wt-section');
    details.setAttribute('data-project-id', project.id);
    details.open = isOpen;
    if (isOpen) details.setAttribute('open', '');
    details.addEventListener('toggle', () => {
      writeWorktreeDrawerOpen(project.id, Boolean(details.open));
    });

    const countLabel = wtSummary.truncated
      ? (wtSummary.total ? `${wtSummary.count} of ${wtSummary.total}` : `${wtSummary.count}+`)
      : String(wtSummary.count);
    const summaryLeft = el(doc, 'span', 'wt-summary-left',
      el(doc, 'span', 'wt-summary-title', `Linked worktrees (${countLabel})`));
    if (wtSummary.dirtyCount > 0) {
      summaryLeft.append(el(doc, 'span', 'wt-pill wt-pill-dirty', `${wtSummary.dirtyCount} dirty`));
    }
    const summaryRight = el(doc, 'span', 'wt-pill wt-pill-passive', 'Passive');
    details.append(el(doc, 'summary', 'wt-summary', summaryLeft, summaryRight));

    const body = el(doc, 'div', 'wt-body');
    body.append(el(doc, 'p', 'wt-caption', 'Local Git checkouts · passive inventory, not counted as active agents'));

    const list = el(doc, 'div', 'wt-list');
    for (const wt of worktrees) {
      const labelText = cleanDisplayText(wt?.label) || 'Worktree';
      const branchText = wt?.detached === true ? '' : cleanDisplayText(wt?.branch);
      const headText = cleanDisplayText(wt?.head).slice(0, 8);

      const meta = el(doc, 'span', 'wt-meta');
      if (branchText) {
        meta.append(el(doc, 'span', 'wt-branch', branchText));
      } else {
        meta.append(el(doc, 'span', 'wt-branch wt-detached', 'Detached'));
      }
      if (headText) {
        meta.append(el(doc, 'span', 'wt-head', headText));
      }
      const hasAhead = Number.isInteger(wt?.ahead);
      const hasBehind = Number.isInteger(wt?.behind);
      if ((hasAhead && wt.ahead > 0) || (hasBehind && wt.behind > 0)) {
        const divergence = hasAhead && hasBehind
          ? `+${wt.ahead} / -${wt.behind}`
          : hasAhead
            ? `+${wt.ahead}`
            : `-${wt.behind}`;
        meta.append(el(doc, 'span', 'wt-divergence', divergence));
      }

      const badges = el(doc, 'span', 'wt-badges');
      if (wt?.dirty === true) {
        badges.append(el(doc, 'span', 'wt-badge wt-badge-dirty', 'Dirty'));
      } else if (wt?.dirty === false) {
        badges.append(el(doc, 'span', 'wt-badge wt-badge-clean', 'Clean'));
      } else {
        badges.append(el(doc, 'span', 'wt-badge wt-badge-unknown', 'Status unavailable'));
      }
      if (wt?.locked === true) {
        badges.append(el(doc, 'span', 'wt-badge wt-badge-locked', 'Locked'));
      }
      if (wt?.prunable === true) {
        badges.append(el(doc, 'span', 'wt-badge wt-badge-prunable', 'Prunable'));
      }

      const mainCol = el(doc, 'span', 'wt-main',
        el(doc, 'span', 'wt-label', labelText),
        meta);
      list.append(el(doc, 'div', 'wt-row', mainCol, badges));
    }
    body.append(list);
    details.append(body);
    return details;
  }

  function mountOrUpdatePanel(key, panelModule) {
    const nextPanelState = buildPanelState();
    if (activePanelKey === key && activePanelHandle && activePanelContainer) {
      if (![...(mainPaneEl.children ?? [])].includes(activePanelContainer)) {
        mainPaneEl.append(activePanelContainer);
      }
      activePanelHandle.update?.(nextPanelState);
      return;
    }
    destroyActivePanel();
    activePanelContainer = el(doc, 'div', 'panel-host');
    mainPaneEl.append(activePanelContainer);
    activePanelKey = key;
    activePanelHandle = panelModule.mountPanel(activePanelContainer, nextPanelState, panelHost);
  }

  function renderFallbackSliceInspector() {
    const slice = findSelectedSlice();
    if (!slice) {
      inspectorEl.replaceChildren(
        el(doc, 'div', 'insp-head', el(doc, 'span', '', 'Slice'), el(doc, 'span', 'sticky-tag', 'Sticky')),
        el(doc, 'p', 'insp-desc', 'No slices available for this project.'),
      );
      return;
    }

    const kv = el(doc, 'div', 'kv-box');
    const stateVal = el(doc, 'span', 'kv-val', SLICE_STATE_LABELS[slice.state] || slice.state);
    kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Status'), stateVal));

    if (slice.state === 'authorized') {
      const readyVal = el(doc, 'span', 'kv-val', slice.ready ? 'Ready to build' : 'Blocked');
      readyVal.style.setProperty('--c', slice.ready ? 'var(--mint)' : 'var(--amber)');
      kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Readiness'), readyVal));
    }
    if (slice.authorizedOn) {
      kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Authorized'), el(doc, 'span', 'kv-val', slice.authorizedOn)));
    }
    if (slice.merge) {
      kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Merge'), el(doc, 'span', 'kv-val', slice.merge)));
    }
    if (slice.gates) {
      kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Gates'), el(doc, 'span', 'kv-val', slice.gates)));
    }

    const deps = slice.dependsOn ?? [];
    const depVal = el(doc, 'div', 'kv-list');
    if (!deps.length) {
      depVal.append(el(doc, 'span', 'kv-val', 'None'));
    } else {
      for (const dep of deps) {
        if (dep.target) {
          depVal.append(btn(doc, 'insp-link', () => selectSlice(dep.target),
            `${dep.target} (${dep.resolved ? 'Merged' : 'Waiting'})`));
        } else {
          depVal.append(el(doc, 'span', 'kv-val', dep.text || 'Unresolved'));
        }
      }
    }
    kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Depends on'), depVal));

    const prs = slice.prs ?? [];
    if (prs.length) {
      const prList = el(doc, 'div', 'kv-list');
      for (const pr of prs) {
        const label = `PR #${pr.number}`;
        prList.append(pr.url ? safeGithubLink(doc, pr.url, label) : el(doc, 'span', 'kv-val', label));
      }
      kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Delivery'), prList));
    }

    const planNode = slice.planUrl
      ? safeGithubLink(doc, slice.planUrl, 'Open plan section')
      : el(doc, 'span', 'kv-val', `${slice.path}#${slice.anchor}`);
    kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Plan'), planNode));

    const nodes = [
      el(doc, 'div', 'insp-head', el(doc, 'span', '', slice.ref), el(doc, 'span', 'sticky-tag', 'Sticky')),
      el(doc, 'h4', 'insp-title', slice.title),
    ];
    if (slice.summary) nodes.push(el(doc, 'p', 'insp-desc', slice.summary));
    nodes.push(kv);
    if (panels.insights?.ready === true) {
      nodes.push(btn(doc, 'cta', () => {
        state.surface = 'insights';
        renderAll();
      }, 'See model routing insights →'));
    }
    inspectorEl.replaceChildren(...nodes);
  }

  function renderInspector() {
    syncMobileInspectorChrome();
    if (state.surface !== 'work' || !state.project) {
      return;
    }

    if (customInspectorNode) {
      inspectorOwner = 'custom';
      inspectorEl.replaceChildren(customInspectorNode);
      return;
    }

    if (state.inspectKind === 'task') {
      inspectorOwner = 'task';
      const task = findSelectedTask();
      if (!task) {
        inspectorEl.replaceChildren(
          el(doc, 'div', 'insp-head', el(doc, 'span', '', 'Routing'), el(doc, 'span', 'sticky-tag', 'Sticky')),
          el(doc, 'p', 'insp-desc', 'Select an active or historical task to inspect its model routing.'),
        );
        return;
      }
      const evidence = taskEvidence(task, state.project);
      const color = taskToneColor(task, evidence);
      const modelFmt = formatModelName(task.model);
      const provider = inferProvider(task);
      const isSession = isSessionTask(task);
      const sessionSource = isSession ? formatSessionSource(task.source) : null;
      const harnessLabel = formatHarnessName(task.harness) || 'Unknown';

      const routeBox = el(doc, 'div', 'route-box');
      const harnessVal = el(doc, 'b', 'route-val', harnessLabel);
      harnessVal.style.setProperty('--c', isSession ? 'var(--violet)' : 'var(--sky)');
      if (typeof task.harness === 'string' && task.harness.trim() && task.harness.trim() !== harnessLabel) {
        harnessVal.title = cleanDisplayText(task.harness);
      }
      const modelVal = el(doc, 'b', 'route-val', createProviderIcon(provider, doc), modelFmt.label);
      modelVal.style.setProperty('--c', 'var(--mint)');
      if (modelFmt.raw && modelFmt.raw !== modelFmt.label) modelVal.title = modelFmt.raw;
      const poolVal = el(doc, 'b', 'route-val', task.subscription || (task.poolIds?.[0] ?? task.poolId) || 'Unknown');
      poolVal.style.setProperty('--c', 'var(--amber)');
      routeBox.append(
        el(doc, 'div', 'route-row', el(doc, 'small', '', 'Harness'), harnessVal),
        el(doc, 'div', 'route-row', el(doc, 'small', '', 'Model'), modelVal),
        el(doc, 'div', 'route-row', el(doc, 'small', '', 'Pool'), poolVal),
      );

      const kv = el(doc, 'div', 'kv-box');
      if (isSession && sessionSource) {
        const srcVal = el(doc, 'span', 'kv-val', sessionSource);
        srcVal.style.setProperty('--c', 'var(--violet)');
        kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Source'), srcVal));
      }
      if (!isSession && task.sliceRef) {
        kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Slice'), el(doc, 'span', 'kv-val', task.sliceRef)));
      }
      const stVal = el(doc, 'span', 'kv-val', task.status || 'Unknown');
      stVal.style.setProperty('--c', color);
      kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Status'), stVal));
      if (evidence !== 'current') {
        const evVal = el(doc, 'span', 'kv-val', evidence);
        evVal.style.setProperty('--c', 'var(--amber)');
        kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Evidence'), evVal));
      }

      const headTitle = isSession
        ? (sessionSource ? `Session · ${sessionSource}` : 'Session')
        : `Routing · ${task.role || 'Task'}`;
      const inspHead = el(doc, 'div', isSession ? 'insp-head insp-head-session' : 'insp-head',
        el(doc, 'span', '', headTitle),
        el(doc, 'span', 'sticky-tag', 'Sticky'));
      if (isSession) {
        inspHead.style.setProperty('--c', 'var(--violet)');
      }

      const nodes = [
        inspHead,
        el(doc, 'h4', 'insp-title', task.title || 'Assignment'),
        routeBox,
        el(doc, 'p', 'insp-desc', task.rationale
          || (isSession ? 'Ad-hoc session outside a planned slice.' : 'Routing rationale unavailable.')),
      ];
      if (task.learning) {
        const det = el(doc, 'details', 'insp-details',
          el(doc, 'summary', '', task.learning.summary || 'Local learning'),
          el(doc, 'p', '', task.learning.detail || 'Learning details unavailable.'));
        nodes.push(det);
      }
      nodes.push(kv);

      const hasLinkedSlice = Boolean(!isSession && task.sliceRef
        && (state.project.slices?.slices ?? []).some(s => s.ref === task.sliceRef));
      if (hasLinkedSlice) {
        nodes.push(btn(doc, 'cta', () => selectSlice(task.sliceRef), 'Inspect linked slice →'));
      } else if (panels.insights?.ready === true) {
        nodes.push(btn(doc, 'cta', () => {
          state.surface = 'insights';
          renderAll();
        }, 'See model routing insights →'));
      }
      inspectorEl.replaceChildren(...nodes);
      return;
    }

    // Slice inspection: hand inspectorEl back cleanly to Slice 4+ when transitioning from task/custom.
    if (!sliceIsLegacy && typeof sliceHandle?.update === 'function') {
      const hasContent = () => (inspectorEl.children?.length ?? 0) > 0 || Boolean(inspectorEl.textContent);
      if (inspectorOwner !== 'slice' || !hasContent()) {
        inspectorEl.replaceChildren();
        if (typeof sliceHandle.renderInspector === 'function') {
          sliceHandle.renderInspector();
        } else if (state.project?.slices) {
          sliceHandle.update(state.project.slices, buildSliceOptions());
        }
        if (!hasContent() && state.selectedSliceRef) {
          sliceHandle.select?.(state.selectedSliceRef, false);
        }
        if (!hasContent()) {
          renderFallbackSliceInspector();
        }
      }
      inspectorOwner = 'slice';
      return;
    }

    inspectorOwner = 'slice';
    renderFallbackSliceInspector();
  }

  function renderWorkspace() {
    captureWorktreeDrawerState();
    const scrollTop = mainPaneEl.scrollTop;
    const fullWidth = state.surface !== 'work' || !state.project;
    splitEl.classList.toggle('full', fullWidth);

    if (state.surface === 'insights' && panels.insights?.ready === true) {
      activeWorktreesEl = null;
      if (activePanelKey !== 'insights') mainPaneEl.replaceChildren();
      mountOrUpdatePanel('insights', panels.insights);
      renderInspector();
      mainPaneEl.scrollTop = scrollTop;
      return;
    }
    if (state.surface === 'settings' && panels.settings?.ready === true) {
      activeWorktreesEl = null;
      if (activePanelKey !== 'settings') mainPaneEl.replaceChildren();
      mountOrUpdatePanel('settings', panels.settings);
      renderInspector();
      mainPaneEl.scrollTop = scrollTop;
      return;
    }

    state.surface = 'work';
    if (!state.project) {
      activeWorktreesEl = null;
      destroyActivePanel();
      mainPaneEl.replaceChildren();
      renderOverview();
      renderInspector();
      mainPaneEl.scrollTop = scrollTop;
      return;
    }

    if (state.mode === 'timeline') {
      const keepTimeline = activePanelKey === 'timeline' && activePanelContainer;
      if (!keepTimeline) {
        mainPaneEl.replaceChildren();
        if (state.project.decision) mainPaneEl.append(renderProjectDecision(state.project.decision));
      } else {
        // Refresh decision card above timeline if present.
        const existingDec = mainPaneEl.querySelector?.('.decision-card');
        if (state.project.decision) {
          const nextDec = renderProjectDecision(state.project.decision);
          if (existingDec) existingDec.replaceWith(nextDec);
          else mainPaneEl.prepend(nextDec);
        } else if (existingDec) {
          existingDec.remove();
        }
      }
      mountOrUpdatePanel('timeline', panels.timeline);
      const existingWt = mainPaneEl.querySelector?.('.wt-section');
      if (existingWt) existingWt.remove();
      activeWorktreesEl = renderWorktreesSection(state.project);
      if (activeWorktreesEl) mainPaneEl.append(activeWorktreesEl);
      renderInspector();
      mainPaneEl.scrollTop = scrollTop;
      return;
    }

    // Slice modes: list | board | graph
    destroyActivePanel();
    const hostNode = ensureSliceHost();
    const children = [];
    if (state.project.decision) children.push(renderProjectDecision(state.project.decision));
    if (hostNode) {
      children.push(hostNode);
    } else {
      children.push(el(doc, 'section', 'box', el(doc, 'p', 'insp-desc', 'No slice plan data available for this project.')));
    }
    activeWorktreesEl = renderWorktreesSection(state.project);
    if (activeWorktreesEl) children.push(activeWorktreesEl);
    mainPaneEl.replaceChildren(...children);
    renderInspector();
    mainPaneEl.scrollTop = scrollTop;
  }

  function renderFooter() {
    footerEl.replaceChildren(
      el(doc, 'span', '', state.apiAvailable
        ? 'Loopback Command Center · Personal settings only · Tracked repo files stay read-only'
        : 'Read-only snapshot · Changes happen in chat'),
      el(doc, 'span', '', state.snapshot.observedAt ? `Observed ${state.snapshot.observedAt}` : 'Snapshot time unavailable'),
    );
  }

  function renderAll() {
    renderTopbar();
    renderTelemetry();
    renderSubbar();
    syncStickyHeadHeight();
    renderWorkspace();
    renderFooter();
  }

  function applySnapshot(nextSnapshot) {
    state = patchDashboardState(state, nextSnapshot);
    state.apiAvailable = apiClient.isAvailable();
    state.apiStatus = apiClient.getStatus().status;
    renderAll();
  }

  renderAll();
  schedulePoll();

  return {
    update: applySnapshot,
    refresh,
    destroy() {
      destroyed = true;
      clearPollTimer();
      destroyActivePanel();
      if (stickyObserver) {
        stickyObserver.disconnect();
        stickyObserver = null;
      }
      if (queuedExplicitRefresh) {
        const pending = queuedExplicitRefresh;
        queuedExplicitRefresh = null;
        pending.resolve({ ok: false, skipped: true });
      }
      if (typeof doc?.removeEventListener === 'function') {
        doc.removeEventListener('visibilitychange', onVisibilityChange);
        doc.removeEventListener('keydown', onDocumentKeyDown);
        doc.removeEventListener('click', onDocumentClick);
      }
    },
    getState: () => buildPanelState(),
  };
}
