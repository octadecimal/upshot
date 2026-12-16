export const timelineMinutes = 30;
const timelineDuration = timelineMinutes * 60_000;

export function describeWork(snapshot) {
  const projects = snapshot.projects ?? [];
  const active = [];
  const waiting = [];
  const byModel = new Map();
  const pools = new Map();
  const poolProjects = new Map();

  for (const pool of snapshot.pools ?? []) {
    const existing = pools.get(pool.id);
    if (!existing || (Date.parse(pool.observedAt) || 0) > (Date.parse(existing.observedAt) || 0)) {
      pools.set(pool.id, pool);
    }
  }

  for (const project of projects) {
    const tasks = project.tasks ?? [];
    const activeTasks = tasks.filter(task => task.active !== false);
    if (activeTasks.length) active.push(project);
    if (project.decision) waiting.push(project);

    for (const task of activeTasks) {
      const model = task.model || 'Unknown model';
      byModel.set(model, (byModel.get(model) ?? 0) + 1);
    }

    const ids = new Set([...(project.poolIds ?? []), ...tasks.flatMap(task => task.poolIds ?? [task.poolId])]);
    for (const id of ids) {
      if (!id) continue;
      if (!pools.has(id)) pools.set(id, { id });
      if (!poolProjects.has(id)) poolProjects.set(id, []);
      poolProjects.get(id).push(project);
    }
  }

  return {
    projects,
    active,
    waiting,
    byModel: [...byModel].sort((a, b) => b[1] - a[1]),
    pools: [...pools.values()].map(pool => ({ ...pool, projects: poolProjects.get(pool.id) ?? [] })),
  };
}

export function capacityReading({ remaining, unit }) {
  if (!Number.isFinite(remaining) || remaining < 0) return { label: 'Unknown', percent: null };
  if (unit === '%') return { label: `${remaining}%`, percent: Math.min(100, remaining) };
  return { label: [remaining, unit].filter(value => value != null).join(' ').trim(), percent: null };
}

export function timelineSpan(task, observedAt) {
  const end = Date.parse(observedAt);
  const start = end - timelineDuration;
  const taskStart = Math.max(start, Date.parse(task.startedAt));
  const taskEnd = Math.min(end, Date.parse(task.endedAt ?? observedAt));
  if (!(taskEnd > taskStart)) return null;
  return { left: 100 * (taskStart - start) / timelineDuration, width: 100 * (taskEnd - taskStart) / timelineDuration };
}
