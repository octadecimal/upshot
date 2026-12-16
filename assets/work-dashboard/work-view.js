import { capacityReading, describeWork, timelineMinutes, timelineSpan } from './work-model.js';

const dateTime = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
});
const clock = new Intl.DateTimeFormat('en', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
});

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

function action(className, onClick, ...children) {
  const button = element('button', className, ...children);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function caption(text) {
  return element('span', 'work-muted', text);
}

function timestamp(value, prefix, missing) {
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return caption(missing);
  const time = element('time', '', `${dateTime.format(instant)} UTC`);
  time.dateTime = new Date(instant).toISOString();
  return element('span', 'work-muted', `${prefix} `, time);
}

function metadata(label, value) {
  return element('div', '', element('dt', 'work-caption', label), element('dd', '', value || 'Unknown'));
}

function count(amount, singular, plural = `${singular}s`) {
  return `${amount} ${amount === 1 ? singular : plural}`;
}

function sectionHeading(title, subtitle) {
  return element('div', 'work-section-heading', element('h2', '', title), caption(subtitle));
}

function projectStatus(project) {
  const progress = project.progress;
  const detail = progress && `${progress.completed} of ${progress.total} complete`;
  return [project.status, detail].filter(Boolean).join(' · ');
}

function capacityPanel(pools, selected) {
  const panel = element('aside', 'work-panel work-capacity',
    element('h2', '', 'Shared capacity'), caption('Remaining by subscription'));
  if (!pools.length) panel.append(element('p', '', 'No capacity readings available.'));

  for (const pool of pools) {
    const { label, percent } = capacityReading(pool);
    const quota = element('div', 'work-quota');
    const name = element('strong', '', pool.name || 'Unknown subscription');
    const isSelected = selected?.poolId === pool.id;
    if (isSelected) name.append(element('span', 'work-selected-pool', ' · Selected task'));
    const availability = element('span', 'work-amount', label);
    if (pool.remaining === 0) availability.classList.add('work-attention');
    quota.append(element('div', 'work-quota-title', name, availability));
    if (pool.window) quota.append(caption(pool.window));

    if (percent !== null) {
      const meter = element('div', 'work-meter', element('span', ''));
      meter.style.setProperty('--remaining', `${percent}%`);
      meter.setAttribute('aria-hidden', 'true');
      quota.append(meter);
    } else if (label === 'Unknown') {
      const meter = element('div', 'work-meter work-meter-unknown');
      meter.setAttribute('aria-hidden', 'true');
      quota.append(meter);
    }

    if (pool.stale) quota.append(element('strong', 'work-attention', 'Stale reading'));
    quota.append(timestamp(pool.observedAt, 'Observed', 'Observation time unavailable'),
      timestamp(pool.resetAt, 'Resets', 'Reset time unavailable'));
    if (pool.projects.length) quota.append(caption(pool.projects.map(project => project.name).join(' · ')));
    panel.append(quota);
  }
  return panel;
}

function modelPanel(byModel, total, colors) {
  const panel = element('section', 'work-panel', sectionHeading('Work by model', count(total, 'active task')));
  if (!total) {
    panel.append(element('p', '', 'No active assignments.'));
    return panel;
  }
  const bar = element('div', 'work-allocation');
  bar.setAttribute('aria-hidden', 'true');
  const legend = element('ul', 'work-legend');
  for (const [model, amount] of byModel) {
    const color = colors.get(model);
    const segment = element('span', color);
    segment.style.flexGrow = amount;
    bar.append(segment);
    legend.append(element('li', color, `${model} · ${amount}`));
  }
  panel.append(bar, legend);
  return panel;
}

function timelineAxis(observedAt) {
  const axis = element('div', 'work-axis');
  const end = Date.parse(observedAt);
  if (!Number.isFinite(end)) {
    axis.append(caption('Timeline time unavailable'));
    return axis;
  }
  for (let offset = timelineMinutes; offset >= 0; offset -= 10) {
    axis.append(caption(clock.format(end - offset * 60_000)));
  }
  return axis;
}

function routingPanel(task) {
  const panel = element('section', 'work-panel work-routing');
  panel.setAttribute('aria-label', 'Routing');
  if (!task) return panel;

  const evidence = element('dl', 'work-route', metadata('Harness', task.harness),
    metadata('Model', task.model), metadata('Subscription', task.subscription), metadata('Role', task.role));
  panel.append(element('h2', '', `Routing · ${task.title}`), evidence,
    element('p', '', task.rationale || 'Routing rationale unavailable.'));
  if (task.learning) {
    panel.append(element('details', '', element('summary', '', task.learning.summary || 'Local learning'),
      element('p', '', task.learning.detail || 'Learning details unavailable.')));
  } else {
    panel.append(element('p', 'work-muted', 'No local learning evidence available.'));
  }
  return panel;
}

function decisionPanel(decision) {
  const panel = element('section', 'work-panel work-decision', element('h2', '', decision.title));
  if (decision.detail) panel.append(element('p', '', decision.detail));
  if (decision.checklist?.length) {
    panel.append(element('ol', '', ...decision.checklist.map(step => element('li', '', step))));
  }
  panel.append(caption('Reply in the project conversation when you’re ready.'));
  return panel;
}

export function mountWorkView(root, snapshot, { projectId } = {}) {
  const work = describeWork(snapshot);
  const colors = new Map(work.byModel.map(([model], index) => [model, `work-color-${index % 4}`]));
  let filter = 'projects';
  let selectedProject = work.projects.find(project => project.id === projectId);
  let returnTo;
  const selections = new Map();
  const page = element('div', 'upshot-work');
  root.replaceChildren(page);

  function open(project, source) {
    selectedProject = project;
    returnTo = source;
    render();
    page.querySelector('h1').focus();
  }

  function globalView() {
    const focus = new Map();
    const primary = element('div', 'work-column');
    const countWaiting = work.waiting.length;
    const highlights = element('div', 'work-counts', element('strong', '', count(work.projects.length, 'project')),
      element('strong', '', count(totalTasks(), 'active task')));
    const title = countWaiting === 1 ? 'One project needs you'
      : countWaiting > 1 ? `${countWaiting} projects need you` : 'Project work';

    for (const project of work.waiting) {
      const decision = project.decision;
      const button = action('work-panel work-highlight', () => open(project, decision),
        element('span', 'work-caption', `${project.name} / ${project.status || 'Waiting for you'}`),
        element('strong', '', decision.title), caption(decision.detail || 'View the pending decision.'));
      focus.set(decision, button);
      primary.append(button);
    }

    const projectPanel = element('section', 'work-panel');
    const filters = element('div', 'work-filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Project filter');
    for (const [key, label] of [['projects', 'All'], ['active', 'Active'], ['waiting', 'Waiting']]) {
      const button = action('', () => {
        filter = key;
        render().get(key).focus();
      }, `${label} ${work[key].length}`);
      button.setAttribute('aria-pressed', String(filter === key));
      filters.append(button);
      focus.set(key, button);
    }
    projectPanel.append(element('div', 'work-section-heading', element('h2', '', 'Projects'), filters));
    if (!work[filter].length) projectPanel.append(element('p', 'work-muted', 'No projects in this view.'));

    for (const project of work[filter]) {
      const active = (project.tasks ?? []).filter(task => task.active !== false);
      const models = [...new Set(active.map(task => task.model || 'Unknown model'))];
      const button = action('work-project', () => open(project, project),
        element('span', '', element('strong', '', project.name), caption(project.title || '')),
        element('span', '', projectStatus(project) || 'Status unavailable'),
        element('span', 'work-project-models', count(active.length, 'active task'), caption(models.join(' · '))));
      focus.set(project, button);
      projectPanel.append(button);
    }
    primary.append(projectPanel, modelPanel(work.byModel, totalTasks(), colors));
    page.append(heading(title, 'Workspace / This device', '', highlights),
      element('div', 'work-layout', primary, capacityPanel(work.pools)));
    return focus;
  }

  function totalTasks() {
    return work.byModel.reduce((sum, [, amount]) => sum + amount, 0);
  }

  function heading(title, label, status, extra = '') {
    const h1 = element('h1', '', title);
    h1.tabIndex = -1;
    return element('div', 'work-headline', element('div', '', element('div', 'work-caption', label), h1, caption(status)), extra);
  }

  function projectView(project) {
    const tasks = project.tasks ?? [];
    const buttons = [];
    const timeline = element('section', 'work-panel work-timeline', sectionHeading('Project work', `Last ${timelineMinutes} minutes · UTC`));
    const primary = element('div', 'work-column', timeline);
    const capacity = element('div', 'work-project-capacity');
    const detail = element('div', 'work-route-detail');
    detail.setAttribute('aria-live', 'polite');
    if (tasks.length) timeline.append(timelineAxis(snapshot.observedAt));
    else timeline.append(element('p', 'work-muted', 'No tasks in this snapshot.'));

    function select(task) {
      selections.set(project.id, task);
      buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(tasks[index] === task)));
      const pools = work.pools.filter(pool => pool.projects.includes(project));
      capacity.replaceChildren(capacityPanel(pools, task));
      if (task) detail.replaceChildren(routingPanel(task));
    }

    for (const task of tasks) {
      const span = timelineSpan(task, snapshot.observedAt);
      const track = element('span', 'work-track');
      track.setAttribute('aria-hidden', 'true');
      if (span) {
        const bar = element('span', `work-span ${colors.get(task.model) ?? ''}`);
        bar.style.marginInlineStart = `${span.left}%`;
        bar.style.width = `${span.width}%`;
        track.append(bar);
      }
      const button = action('work-task', () => select(task),
        element('span', '', element('strong', '', task.title), caption(task.model || 'Unknown model')),
        track, element('span', 'work-task-status', task.status || 'Status unavailable'));
      buttons.push(button);
      timeline.append(button);
    }
    if (tasks.length) primary.append(detail);
    if (project.decision) primary.append(decisionPanel(project.decision));
    select(selections.get(project.id) ?? tasks.find(task => task.active !== false) ?? tasks[0]);

    page.append(heading(project.title || project.name, project.name, projectStatus(project)),
      element('div', 'work-layout', primary, capacity));
  }

  function render() {
    const brand = element('span', 'work-brand', 'Upshot');
    const header = element('header', 'work-header', brand);
    if (selectedProject) {
      header.append(action('work-back', () => {
        selectedProject = undefined;
        const buttons = render();
        (buttons.get(returnTo) ?? page.querySelector('h1')).focus();
      }, '← All projects'));
    } else {
      header.append(caption('/ All projects'));
    }
    const observed = timestamp(snapshot.observedAt, 'Snapshot', 'Snapshot time unavailable');
    observed.classList.add('work-snapshot');
    header.append(observed);
    page.replaceChildren(header);

    let buttons;
    if (selectedProject) projectView(selectedProject);
    else buttons = globalView();
    page.append(element('footer', 'work-footer', 'Read only · Changes happen in chat'));
    return buttons;
  }

  render();
}
