import {
  formatModelName,
  inferProvider,
  taskEvidence,
  taskIdentity,
  timelineMinutes,
  timelineSpan,
} from './work-model.js';
import { createProviderIcon } from './work-icons.js';

export const ready = true;

const utcClock = new Intl.DateTimeFormat('en', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

const dateTime = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

function make(doc, tag, className, ...children) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function taskToneColor(task, evidence) {
  if (evidence === 'stale' || evidence === 'unverified') return 'var(--amber)';
  if (task.active === false || task.status === 'completed') return 'var(--dim)';
  if (task.status === 'failed' || task.status === 'cancelled') return 'var(--rose)';
  if (String(task.role || '').toLowerCase().includes('review')) return 'var(--sky)';
  return 'var(--mint)';
}

function buildAxis(doc, observedAt) {
  const axis = make(doc, 'div', 'axis');
  const ticks = make(doc, 'div', 'axis-t');
  const end = Date.parse(observedAt);
  if (!Number.isFinite(end)) {
    ticks.append(make(doc, 'span', '', 'Timeline time unavailable'));
  } else {
    for (let offset = timelineMinutes; offset >= 0; offset -= 10) {
      ticks.append(make(doc, 'span', '', offset === 0 ? 'Now' : `${utcClock.format(end - offset * 60_000)}`));
    }
  }
  axis.append(make(doc, 'span', ''), ticks, make(doc, 'span', ''));
  return axis;
}

function filterTasksByPlan(tasks, planFilter) {
  if (!planFilter || planFilter === 'all') return { visible: tasks, hiddenUnlinked: 0 };
  const visible = [];
  let hiddenUnlinked = 0;
  for (const task of tasks) {
    if (!task.sliceRef) {
      hiddenUnlinked += 1;
      continue;
    }
    const planName = String(task.sliceRef).split('/')[0];
    if (planName === planFilter) visible.push(task);
  }
  return { visible, hiddenUnlinked };
}

/**
 * Mount the Timeline panel inside Shell C's workspace using the frozen
 * panel host contract: mountPanel(container, state, host) -> { update, destroy }.
 */
export function mountPanel(container, initialState, host) {
  const doc = container.ownerDocument ?? globalThis.document;
  const root = make(doc, 'section', 'tl-panel');
  root.setAttribute('aria-label', 'Project task timeline');
  container.replaceChildren(root);

  let currentState = initialState;

  function render() {
    const scrollTop = root.scrollTop;
    root.replaceChildren();
    const project = currentState?.project;
    const snapshot = currentState?.snapshot;
    const tasks = Array.isArray(project?.tasks) ? project.tasks : [];
    const { visible, hiddenUnlinked } = filterTasksByPlan(tasks, currentState?.planFilter);
    const assignmentsObservedAt = project?.sources?.assignmentsObservedAt;

    const head = make(doc, 'div', 'tl-head');
    head.append(
      make(doc, 'span', 'tl-sub', `Last ${timelineMinutes} minutes · UTC`),
      make(doc, 'span', 'tl-sub', `${visible.length} ${visible.length === 1 ? 'task' : 'tasks'}`),
    );
    root.append(head);

    if (hiddenUnlinked > 0) {
      root.append(make(
        doc,
        'p',
        'tl-note',
        `${hiddenUnlinked} unlinked ${hiddenUnlinked === 1 ? 'task' : 'tasks'} hidden while filtering by plan.`,
      ));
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
      return;
    }

    root.append(buildAxis(doc, snapshot?.observedAt));

    for (let i = 0; i < visible.length; i += 1) {
      const task = visible[i];
      const id = taskIdentity(task, i);
      const evidence = taskEvidence(task, project);
      const taskObservedAt = task.assignmentObservedAt ?? assignmentsObservedAt;
      const span = timelineSpan(task, snapshot?.observedAt, evidence, taskObservedAt);
      const color = taskToneColor(task, evidence);
      const modelInfo = formatModelName(task.model);
      const provider = inferProvider(task);

      const row = make(doc, 'button', 't-row');
      row.type = 'button';
      row.setAttribute('aria-pressed', String(currentState?.selectedTaskId === id));
      row.addEventListener('click', () => {
        host?.shell?.selectTask?.(task);
      });

      const titleWrap = make(doc, 'span', 'tl-meta');
      const titleNode = make(doc, 'span', 'stitle', task.title || 'Assignment');
      const subNode = make(doc, 'span', 'tl-model');
      subNode.append(createProviderIcon(provider, doc), `${modelInfo.label}${task.role ? ` · ${task.role}` : ''}`);
      if (modelInfo.raw && modelInfo.raw !== modelInfo.label) {
        subNode.title = modelInfo.raw;
      }
      titleWrap.append(titleNode, subNode);

      const track = make(doc, 'span', 'gantt');
      track.setAttribute('aria-hidden', 'true');
      if (span) {
        const bar = make(doc, 'span', 'gbar');
        bar.style.setProperty('--x', `${span.left}%`);
        bar.style.setProperty('--w', `${Math.max(1.5, span.width)}%`);
        bar.style.setProperty('--c', color);
        track.append(bar);
      } else {
        track.append(make(doc, 'span', 'tl-outside', evidence === 'unverified' ? 'Unverified' : `Outside ${timelineMinutes}m`));
      }

      const statusWrap = make(doc, 'span', 'tl-status');
      const statusLabel = make(doc, 'span', 'tl-status-text', task.status || 'Unknown');
      statusLabel.style.setProperty('--c', color);
      statusWrap.append(statusLabel);
      if (evidence === 'stale') {
        const obs = Date.parse(taskObservedAt);
        statusWrap.append(make(
          doc,
          'span',
          'tl-evidence',
          Number.isFinite(obs) ? `Stale · ${dateTime.format(obs)} UTC` : 'Stale',
        ));
      } else if (evidence === 'unverified') {
        statusWrap.append(make(doc, 'span', 'tl-evidence', 'Unverified'));
      }

      row.append(titleWrap, track, statusWrap);
      root.append(row);
    }
    root.scrollTop = scrollTop;
  }

  render();

  return {
    update(nextState) {
      currentState = nextState;
      render();
    },
    destroy() {
      root.replaceChildren();
    },
  };
}
