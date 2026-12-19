export const timelineMinutes = 30;
const timelineDuration = timelineMinutes * 60_000;

export const DEFAULT_UI_PREFS = Object.freeze({
  refreshIntervalSec: 60,
  timeZoneMode: 'local',
  defaultOpenOnly: true,
  defaultView: 'list',
});

/** Return true when a projected task represents an ad-hoc session. */
export function isSessionTask(task) {
  return Boolean(task && typeof task === 'object' && task.kind === 'session');
}

/** Format an allowlisted ad-hoc session source token for display. */
export function formatSessionSource(source) {
  if (typeof source !== 'string') return null;
  const normalized = source.trim().toLowerCase();
  if (normalized === 't3') return 'T3';
  if (normalized === 'claude-hook') return 'Claude Code';
  if (normalized === 'antigravity-hook') return 'Antigravity';
  if (normalized === 'codex-hook') return 'Codex';
  return null;
}

/** Format a harness token for display, preserving other display-safe harness strings. */
export function formatHarnessName(harness) {
  if (typeof harness !== 'string') return null;
  const cleaned = harness.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (lower === 'claude-code') return 'Claude Code';
  if (lower === 'antigravity') return 'Antigravity';
  if (lower === 'codex') return 'Codex';
  return cleaned;
}

/** Resolve CSS color variable for a task row, timeline bar, or status badge. */
export function taskToneColor(task, evidence) {
  if (evidence === 'stale' || evidence === 'unverified') return 'var(--amber)';
  const status = String(task?.status || '').trim().toLowerCase();
  if (status === 'failed' || status === 'cancelled') return 'var(--rose)';
  if (task?.active === false || status === 'completed' || status === 'done') return 'var(--dim)';
  if (isSessionTask(task)) return 'var(--violet)';
  if (String(task?.role || '').toLowerCase().includes('review')) return 'var(--sky)';
  return 'var(--mint)';
}

/** Resolve semantic CSS color variable for a slice state. */
export function sliceToneColor(slice) {
  const state = String(slice?.state || '').trim().toLowerCase();
  if (state === 'merged') return 'var(--merged)';
  if (state === 'in progress') return 'var(--mint)';
  if (state === 'authorized') return slice?.ready === false ? 'var(--amber)' : 'var(--sky)';
  return 'var(--dim)';
}

/** Resolve semantic CSS color variable for a plan rollup row or bar. */
export function planToneColor(plan, planSlices = []) {
  const state = String(plan?.state || '').trim().toLowerCase();
  if (state === 'complete') return 'var(--merged)';
  if (state === 'superseded') return 'var(--dim)';
  const slices = Array.isArray(planSlices) ? planSlices : [];
  const mergedCount = slices.filter(slice => slice?.state === 'merged').length;
  const activeOrMerged = slices.filter(slice => slice?.state !== 'not kept' && slice?.state !== 'superseded');
  if (mergedCount > 0 && activeOrMerged.length === mergedCount) return 'var(--merged)';
  if (state === 'active' || slices.some(slice => slice?.state === 'in progress')) return 'var(--mint)';
  return 'var(--dim)';
}

/** Summarize passive linked Git worktrees for overview, coverage, and drawer headers. */
export function summarizeWorktrees(project) {
  const list = Array.isArray(project?.worktrees) ? project.worktrees : [];
  const count = list.length;
  const dirtyCount = list.filter(wt => wt?.dirty === true).length;
  const truncated = Boolean(project?.sources?.worktreesTruncated);
  const rawTotal = project?.sources?.worktreesTotal;
  const total = Number.isInteger(rawTotal) && rawTotal > count ? rawTotal : null;
  const source = typeof project?.sources?.worktrees === 'string' && project.sources.worktrees.trim()
    ? project.sources.worktrees.trim()
    : null;
  return { count, dirtyCount, truncated, total, source };
}

export function taskEvidence(task, project) {
  if (task.activityEvidence) return task.activityEvidence;
  const source = project.sources?.assignments;
  if (source === 'stale') return 'stale';
  return source && source !== 'available' ? 'unverified' : 'current';
}

export function describeWork(snapshot) {
  const projects = snapshot.projects ?? [];
  const active = [];
  const waiting = [];
  const byModel = new Map();
  const activity = new Map();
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
    const activeTasks = tasks.filter(task => task.active !== false && taskEvidence(task, project) === 'current');
    const age = Date.parse(snapshot.observedAt) - Date.parse(project.sources?.assignmentsObservedAt);
    const complete = project.sources?.assignments === 'available'
      && age >= 0 && age < 60 * 60_000
      && !tasks.some(isSessionTask);
    const count = project.activeCount ?? { coverage: complete ? 'complete' : 'incomplete', verified: activeTasks.length };
    activity.set(project, { activeTasks, count });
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

  const counts = [...activity.values()].map(item => item.count);
  const activeCount = snapshot.activeCount ?? {
    coverage: counts.length && counts.every(count => count.coverage === 'complete') ? 'complete' : 'incomplete',
    verified: counts.reduce((sum, count) => sum + count.verified, 0),
  };
  return {
    projects,
    active,
    waiting,
    activity,
    activeCount,
    defaultFilter: !active.length && activeCount.coverage === 'incomplete' ? 'projects' : 'active',
    byModel: [...byModel].sort((a, b) => b[1] - a[1]),
    pools: [...pools.values()].map(pool => ({ ...pool, projects: poolProjects.get(pool.id) ?? [] })),
  };
}

export function capacityReading({ remaining, unit }) {
  if (!Number.isFinite(remaining) || remaining < 0) return { label: 'Unknown', percent: null };
  if (unit === '%') return { label: `${remaining}%`, percent: Math.min(100, remaining) };
  return { label: [remaining, unit].filter(value => value != null).join(' ').trim(), percent: null };
}

export function timelineSpan(task, observedAt, evidence = task.activityEvidence, assignmentsObservedAt) {
  const end = Date.parse(observedAt);
  const start = end - timelineDuration;
  const taskStart = Math.max(start, Date.parse(task.startedAt));
  const inferredEnd = evidence === 'stale' ? assignmentsObservedAt
    : evidence === 'unverified' ? null : observedAt;
  const taskEnd = Math.min(end, Date.parse(task.endedAt ?? inferredEnd));
  if (!(taskEnd > taskStart)) return null;
  return { left: 100 * (taskStart - start) / timelineDuration, width: 100 * (taskEnd - taskStart) / timelineDuration };
}

const MODEL_WORD_CASE = Object.freeze({
  gpt: 'GPT',
  claude: 'Claude',
  opus: 'Opus',
  sonnet: 'Sonnet',
  haiku: 'Haiku',
  fable: 'Fable',
  gemini: 'Gemini',
  neon: 'Neon',
  hydrogen: 'Hydrogen',
  carbon: 'Carbon',
  codex: 'Codex',
  astra: 'Astra',
  terra: 'Terra',
  luna: 'Luna',
  sol: 'Sol',
  pro: 'Pro',
  flash: 'Flash',
  lite: 'Lite',
  mini: 'Mini',
  max: 'Max',
  nano: 'Nano',
  ultra: 'Ultra',
  thinking: 'Thinking',
  preview: 'Preview',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
});

const PROVIDER_PREFIX = /^(?:openai|anthropic|google|codex|claude|antigravity):/i;
const DATE_STAMP = /^\d{8}$/;
const NUMERIC_PART = /^\d+$/;
const VERSION_PART = /^\d+(?:\.\d+)*[a-z]?$/i;

function formatToken(token) {
  const lower = token.toLowerCase();
  if (Object.hasOwn(MODEL_WORD_CASE, lower)) return MODEL_WORD_CASE[lower];
  if (/^o\d+$/i.test(token)) return token.toUpperCase();
  if (/^\d/.test(token)) return token;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Turn a raw model identifier into a friendly primary display label while
 * retaining the raw identifier for tooltips/metadata.
 */
export function formatModelName(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { label: 'Unknown model', raw: null };
  }
  const trimmed = raw.trim();
  const stripped = trimmed.replace(PROVIDER_PREFIX, '');
  if (!/[-_]/.test(stripped)) {
    const lower = stripped.toLowerCase();
    const label = Object.hasOwn(MODEL_WORD_CASE, lower) && stripped === lower
      ? MODEL_WORD_CASE[lower]
      : stripped;
    return { label, raw: trimmed };
  }
  const tokens = stripped.split(/[-_]+/).filter(Boolean);
  if (tokens.length > 1 && DATE_STAMP.test(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  const out = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const current = tokens[i];
    const lower = current.toLowerCase();
    if (lower === 'gpt' && i + 1 < tokens.length && VERSION_PART.test(tokens[i + 1])) {
      let ver = tokens[i + 1];
      i += 1;
      while (NUMERIC_PART.test(ver) && i + 1 < tokens.length && NUMERIC_PART.test(tokens[i + 1])) {
        ver = `${ver}.${tokens[i + 1]}`;
        i += 1;
      }
      out.push(`GPT-${ver}`);
      continue;
    }
    if (NUMERIC_PART.test(current) && i + 1 < tokens.length && NUMERIC_PART.test(tokens[i + 1])) {
      let ver = current;
      while (i + 1 < tokens.length && NUMERIC_PART.test(tokens[i + 1])) {
        ver = `${ver}.${tokens[i + 1]}`;
        i += 1;
      }
      out.push(ver);
      continue;
    }
    out.push(formatToken(current));
  }
  return { label: out.join(' ') || stripped, raw: trimmed };
}

/** Infer a canonical provider icon key ('codex' | 'claude' | 'antigravity' | 'other'). */
export function inferProvider(input) {
  if (!input) return 'other';
  if (typeof input === 'string') {
    const s = input.toLowerCase();
    if (/\b(?:codex|openai|chatgpt|astra|terra|luna|sol)\b|gpt[-_ ]?\d|codex-chatgpt:/.test(s)) return 'codex';
    if (/\b(?:claude|anthropic|opus|sonnet|haiku|fable)\b|claude-subscription:|claude-code/.test(s)) return 'claude';
    if (/\b(?:antigravity|gemini|google|neon|hydrogen|carbon)\b|antigravity:/.test(s)) return 'antigravity';
    return 'other';
  }
  if (typeof input === 'object') {
    const explicit = typeof input.provider === 'string' ? input.provider.trim().toLowerCase() : '';
    if (explicit === 'codex' || explicit === 'openai') return 'codex';
    if (explicit === 'claude' || explicit === 'anthropic') return 'claude';
    if (explicit === 'antigravity' || explicit === 'gemini' || explicit === 'google') return 'antigravity';
    const fields = [
      input.groupId,
      input.poolId,
      input.id,
      input.harness,
      input.subscription,
      input.model,
      input.modelId,
      input.actualModelId,
      input.name,
    ];
    for (const value of fields) {
      if (typeof value !== 'string' || !value.trim()) continue;
      const inferred = inferProvider(value);
      if (inferred !== 'other') return inferred;
    }
  }
  return 'other';
}

export function providerDisplayName(provider) {
  if (provider === 'codex') return 'Codex';
  if (provider === 'claude') return 'Claude';
  if (provider === 'antigravity') return 'Antigravity';
  return 'Capacity';
}

export function formatWindowLabel(win) {
  if (typeof win !== 'string' || !win.trim()) return '';
  const trimmed = win.trim();
  const lower = trimmed.toLowerCase();
  if (lower === '300 min' || lower === 'five_hour' || lower === '5h') return '5h';
  if (lower === '10080 min' || lower === 'seven_day' || lower === 'weekly' || lower === '7d') return '7d';
  if (lower === 'daily') return '24h';
  return trimmed;
}

/** Aggregate per-plan progress and dropdown labels from a project's slices snapshot. */
export function aggregatePlanProgress(slicesSnapshot) {
  const rawPlans = Array.isArray(slicesSnapshot?.plans) ? slicesSnapshot.plans : [];
  const rawSlices = Array.isArray(slicesSnapshot?.slices) ? slicesSnapshot.slices : [];
  const byPlan = new Map();
  for (const plan of rawPlans) {
    if (!plan || typeof plan.name !== 'string') continue;
    byPlan.set(plan.name, {
      id: plan.name,
      name: plan.name,
      title: plan.title || plan.name,
      merged: 0,
      total: 0,
      inProgress: 0,
      authorized: 0,
      blocked: 0,
      proposed: 0,
      open: 0,
    });
  }
  for (const slice of rawSlices) {
    if (!slice || typeof slice.plan !== 'string') continue;
    let entry = byPlan.get(slice.plan);
    if (!entry) {
      entry = {
        id: slice.plan,
        name: slice.plan,
        title: slice.plan,
        merged: 0,
        total: 0,
        inProgress: 0,
        authorized: 0,
        blocked: 0,
        proposed: 0,
        open: 0,
      };
      byPlan.set(slice.plan, entry);
    }
    entry.total += 1;
    if (slice.state === 'merged') {
      entry.merged += 1;
    } else {
      entry.open += 1;
      if (slice.state === 'in progress') entry.inProgress += 1;
      else if (slice.state === 'authorized') {
        entry.authorized += 1;
        if (!slice.ready) entry.blocked += 1;
      } else if (slice.state === 'proposed') {
        entry.proposed += 1;
      }
    }
  }
  const plans = [...byPlan.values()].map(entry => {
    const pct = entry.total > 0 ? Math.round((entry.merged / entry.total) * 100) : 0;
    return {
      ...entry,
      pct,
      optionLabel: `${entry.title} (${entry.merged}/${entry.total} merged)`,
    };
  });
  const total = plans.reduce((sum, p) => sum + p.total, 0);
  const merged = plans.reduce((sum, p) => sum + p.merged, 0);
  const inProgress = plans.reduce((sum, p) => sum + p.inProgress, 0);
  const open = plans.reduce((sum, p) => sum + p.open, 0);
  const openPlans = plans.filter(p => p.open > 0).length;
  const pct = total > 0 ? Math.round((merged / total) * 100) : 0;
  const allOptionLabel = openPlans > 0
    ? `All plans (${openPlans} open)`
    : `All plans (${plans.length})`;
  return {
    plans,
    summary: {
      totalPlans: plans.length,
      openPlans,
      merged,
      total,
      inProgress,
      open,
      pct,
      allOptionLabel,
    },
  };
}

/** Format time until resetAt relative to now ('4d 11h', '3h 20m', '45m', '< 1m', 'Expired', or null). */
export function formatResetCountdown(resetAt, now = Date.now()) {
  const resetMs = typeof resetAt === 'number' ? resetAt : Date.parse(resetAt);
  const nowMs = typeof now === 'number' ? now : Date.parse(now);
  if (!Number.isFinite(resetMs) || !Number.isFinite(nowMs)) return null;
  const diff = resetMs - nowMs;
  if (diff <= 0) return 'Expired';
  const totalMins = Math.floor(diff / 60_000);
  if (totalMins < 1) return '< 1m';
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return `${mins}m`;
}

/** Compute Study 02 capacity gauge descriptor (threshold color, reserve marker, unknown hatch, tooltip). */
export function describeCapacityGauge(pool, { now = Date.now(), reserveThreshold = null } = {}) {
  const provider = inferProvider(pool);
  const reading = capacityReading(pool ?? {});
  const percent = reading.percent;
  const unknown = percent === null;
  const stale = Boolean(pool?.stale);
  let reservePercent = null;
  if (Number.isFinite(pool?.reservePercent) && pool.reservePercent > 0) {
    reservePercent = Math.min(100, Math.max(0, pool.reservePercent));
  } else if (Number.isFinite(pool?.reserved) && pool.reserved > 0 && pool?.unit === '%') {
    reservePercent = Math.min(100, Math.max(0, pool.reserved));
  } else if (Number.isFinite(reserveThreshold) && reserveThreshold > 0) {
    reservePercent = Math.min(100, Math.max(0, reserveThreshold));
  }

  let tone = 'mint';
  if (unknown) {
    tone = 'unknown';
  } else if (percent <= 10) {
    tone = 'rose';
  } else if (percent <= 25 || stale || (reservePercent !== null && percent <= reservePercent)) {
    tone = 'amber';
  }

  const colorVar = tone === 'rose' ? 'var(--rose)'
    : tone === 'amber' ? 'var(--amber)'
      : tone === 'mint' ? 'var(--mint)'
        : 'var(--dim)';

  const name = (typeof pool?.name === 'string' && pool.name.trim())
    ? pool.name.trim()
    : providerDisplayName(provider);
  const windowLabel = formatWindowLabel(pool?.window);
  const valueLabel = unknown ? (reading.label === 'Unknown' ? '—' : reading.label) : reading.label;
  const resetCountdown = formatResetCountdown(pool?.resetAt, now);

  const parts = [windowLabel ? `${name} (${windowLabel})` : name];
  parts.push(unknown ? (reading.label === 'Unknown' ? 'No reading' : reading.label) : `${percent}% remaining`);
  if (Number.isFinite(pool?.reserved) && pool.reserved > 0 && Number.isFinite(pool?.available)) {
    parts.push(`Available after holds: ${capacityReading({ ...pool, remaining: pool.available }).label}`);
  }
  if (stale) parts.push('Stale reading');
  if (resetCountdown === 'Expired') parts.push('Reset elapsed');
  else if (resetCountdown) parts.push(`Resets in ${resetCountdown}`);

  return {
    id: pool?.id ?? name,
    groupId: pool?.groupId ?? pool?.id ?? name,
    provider,
    name,
    shortName: shortPoolLabel(name, provider),
    window: windowLabel,
    reading,
    percent,
    unknown,
    stale,
    reservePercent,
    tone,
    colorVar,
    valueLabel,
    resetCountdown,
    tooltip: parts.join(' · '),
    projects: Array.isArray(pool?.projects) ? pool.projects : [],
  };
}

function shortPoolLabel(name, provider) {
  if (/^codex chatgpt$/i.test(name)) return 'Codex';
  if (/^claude subscription$/i.test(name)) return 'Claude';
  if (/^antigravity\s*·\s*gemini models$/i.test(name)) return 'Antigravity · Gemini';
  if (/^antigravity\s*·\s*claude & gpt$/i.test(name)) return 'Antigravity · C/G';
  if (name === 'Unknown subscription') return providerDisplayName(provider);
  return name;
}

/**
 * Group pools for the compact telemetry strip so each distinct pool group
 * renders one clear gauge (selecting its most-constrained window when a group
 * has multiple windows, and aggregating window summaries in the tooltip).
 */
export function selectTelemetryGauges(pools, { project = null, now = Date.now() } = {}) {
  const list = Array.isArray(pools) ? pools : [];
  const scoped = project
    ? list.filter(pool => (pool.projects ?? []).some(p => p.id === project.id))
    : list;
  const source = scoped.length ? scoped : list;
  const groups = new Map();
  for (const pool of source) {
    const key = pool.groupId ?? pool.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(pool);
  }
  const gauges = [];
  for (const members of groups.values()) {
    const sorted = [...members].sort((a, b) => {
      const aKnown = Number.isFinite(a.remaining) && a.unit === '%';
      const bKnown = Number.isFinite(b.remaining) && b.unit === '%';
      if (aKnown !== bKnown) return aKnown ? -1 : 1;
      if (aKnown && bKnown && a.remaining !== b.remaining) return a.remaining - b.remaining;
      return String(a.window ?? '').localeCompare(String(b.window ?? ''));
    });
    const primary = describeCapacityGauge(sorted[0], { now });
    if (sorted.length > 1) {
      const windowNotes = sorted.map(member => {
        const g = describeCapacityGauge(member, { now });
        const reset = g.resetCountdown ? ` (${g.resetCountdown === 'Expired' ? 'elapsed' : `resets ${g.resetCountdown}`})` : '';
        return `${g.window || 'Window'}: ${g.valueLabel}${g.stale ? ' stale' : ''}${reset}`;
      });
      primary.tooltip = `${primary.name} — ${windowNotes.join(' · ')}`;
      primary.windows = sorted.map(member => describeCapacityGauge(member, { now }));
    }
    gauges.push(primary);
  }
  const order = { codex: 0, claude: 1, antigravity: 2, other: 3 };
  return gauges.sort((a, b) => (order[a.provider] ?? 9) - (order[b.provider] ?? 9)
    || a.name.localeCompare(b.name));
}

/** Summarize coverage and source health into a compact header pill and detail rows. */
export function summarizeCoverage(snapshot, project = null) {
  const activeCount = project?.activeCount ?? snapshot?.activeCount ?? { coverage: 'incomplete', verified: 0 };
  const capSource = snapshot?.capacitySource ?? 'unavailable';
  const sources = project?.sources;
  const details = [];

  if (snapshot?.observedAt) {
    details.push({ label: 'Snapshot', value: snapshot.observedAt, tone: 'sub' });
  } else {
    details.push({ label: 'Snapshot', value: 'Time unavailable', tone: 'amber' });
  }

  details.push({
    label: 'Active coverage',
    value: activeCount.coverage === 'complete'
      ? `Complete (${activeCount.verified} active)`
      : `Incomplete (${activeCount.verified} verified)`,
    tone: activeCount.coverage === 'complete' ? 'mint' : 'amber',
  });

  if (sources) {
    details.push({
      label: 'Plans',
      value: sources.plans || 'unavailable',
      tone: sources.plans === 'available' ? 'mint' : sources.plans === 'partial' ? 'amber' : 'rose',
    });
    details.push({
      label: 'Assignments',
      value: sources.assignments || 'unavailable',
      tone: sources.assignments === 'available' ? 'mint'
        : sources.assignments === 'partial' || sources.assignments === 'stale' ? 'amber' : 'rose',
    });
    if (sources.assignmentsObservedAt) {
      details.push({ label: 'Assignments observed', value: sources.assignmentsObservedAt, tone: 'sub' });
    }
    if (sources.worktrees) {
      const wt = summarizeWorktrees(project);
      let wtValue = sources.worktrees;
      if (sources.worktrees === 'available') {
        if (wt.count === 0) {
          wtValue = 'None';
        } else if (wt.truncated) {
          wtValue = wt.total ? `${wt.count} of ${wt.total} linked` : `${wt.count}+ linked`;
        } else {
          wtValue = `${wt.count} linked`;
        }
      }
      details.push({
        label: 'Worktrees',
        value: wtValue,
        tone: sources.worktrees === 'available' ? 'sub' : 'dim',
      });
    }
  } else {
    const projectList = snapshot?.projects ?? [];
    const staleCount = projectList.filter(p => p.sources?.assignments === 'stale').length;
    const availCount = projectList.filter(p => p.sources?.plans === 'available').length;
    details.push({
      label: 'Projects',
      value: `${availCount}/${projectList.length} plans available${staleCount ? ` · ${staleCount} stale` : ''}`,
      tone: staleCount > 0 ? 'amber' : 'mint',
    });
  }

  details.push({
    label: 'Capacity',
    value: capSource,
    tone: capSource === 'available' ? 'mint' : capSource === 'partial' ? 'amber' : 'dim',
  });

  const hasUnavailable = sources && (sources.plans === 'unavailable' || sources.assignments === 'unavailable');
  const hasStale = sources?.assignments === 'stale'
    || (!sources && (snapshot?.projects ?? []).some(p => p.sources?.assignments === 'stale'));
  const isComplete = activeCount.coverage === 'complete'
    && (!sources || (sources.plans === 'available' && sources.assignments === 'available'));

  let tone = 'amber';
  let pillLabel = 'Partial coverage';
  if (isComplete) {
    tone = 'mint';
    pillLabel = 'Coverage complete';
  } else if (hasStale) {
    tone = 'amber';
    pillLabel = 'Stale evidence';
  } else if (hasUnavailable && activeCount.verified === 0) {
    tone = 'rose';
    pillLabel = 'Sources unavailable';
  }

  return { tone, pillLabel, details };
}

/** Stable identifier for a task across snapshot refreshes. */
export function taskIdentity(task, index = 0) {
  if (!task || typeof task !== 'object') return `task-${index}`;
  if (typeof task.id === 'string' && task.id.trim()) return task.id;
  return [task.sliceRef || '', task.title || 'task', task.startedAt || String(index)].join('::');
}

/** Filter a slices snapshot for legacy slice-view.js (pre-Slice 4) honoring planFilter and openOnly. */
export function filterSlicesSnapshot(slicesSnapshot, { planFilter = 'all', openOnly = false } = {}) {
  if (!slicesSnapshot || typeof slicesSnapshot !== 'object') return slicesSnapshot;
  const rawPlans = Array.isArray(slicesSnapshot.plans) ? slicesSnapshot.plans : [];
  const rawSlices = Array.isArray(slicesSnapshot.slices) ? slicesSnapshot.slices : [];
  const rawGraph = slicesSnapshot.graph ?? { columns: [], edges: [], cycles: [], independent: [] };

  const plans = planFilter && planFilter !== 'all'
    ? rawPlans.filter(plan => plan.name === planFilter)
    : rawPlans;
  const filtered = rawSlices.filter(slice =>
    (!planFilter || planFilter === 'all' || slice.plan === planFilter)
    && (!openOnly || slice.state !== 'merged'));
  const keptRefs = new Set(filtered.map(slice => slice.ref));

  const slices = filtered.map(slice => {
    const dependsOn = Array.isArray(slice.dependsOn)
      ? slice.dependsOn.map(dep => (dep?.target && !keptRefs.has(dep.target)
        ? { ...dep, target: null, text: `${dep.target} (${dep.resolved ? 'Merged' : 'Hidden'})` }
        : dep))
      : [];
    return { ...slice, dependsOn };
  });

  const edges = (Array.isArray(rawGraph.edges) ? rawGraph.edges : [])
    .filter(edge => keptRefs.has(edge.from) && keptRefs.has(edge.to));
  const columns = (Array.isArray(rawGraph.columns) ? rawGraph.columns : [])
    .map(col => col.filter(ref => keptRefs.has(ref)))
    .filter(col => col.length > 0);
  const cycles = (Array.isArray(rawGraph.cycles) ? rawGraph.cycles : [])
    .map(cyc => cyc.filter(ref => keptRefs.has(ref)))
    .filter(cyc => cyc.length > 0);
  const independent = (Array.isArray(rawGraph.independent) ? rawGraph.independent : [])
    .filter(ref => keptRefs.has(ref));

  return {
    ...slicesSnapshot,
    plans,
    slices,
    graph: { ...rawGraph, columns, edges, cycles, independent },
  };
}

/**
 * Patch dashboard UI state in place when a new snapshot arrives, preserving
 * selected project, active surface/mode, plan filter, open-only toggle, and selection.
 */
export function patchDashboardState(prevState, nextSnapshot, { uiPrefs } = {}) {
  const projects = Array.isArray(nextSnapshot?.projects) ? nextSnapshot.projects : [];
  const nextPrefs = uiPrefs ?? nextSnapshot?.uiPrefs ?? prevState.uiPrefs ?? { ...DEFAULT_UI_PREFS };

  let projectId = prevState.projectId ?? null;
  let project = projectId ? projects.find(item => item.id === projectId) ?? null : null;
  if (projectId && !project) {
    projectId = null;
  }

  let planFilter = prevState.planFilter ?? 'all';
  if (project && planFilter !== 'all') {
    const planIds = new Set((project.slices?.plans ?? []).map(p => p.name));
    if (!planIds.has(planFilter)) planFilter = 'all';
  } else if (!project) {
    planFilter = 'all';
  }

  let selectedSliceRef = prevState.selectedSliceRef ?? null;
  if (project && selectedSliceRef) {
    const hasSlice = (project.slices?.slices ?? []).some(s => s.ref === selectedSliceRef);
    if (!hasSlice) selectedSliceRef = null;
  } else if (!project) {
    selectedSliceRef = null;
  }

  let selectedTaskId = prevState.selectedTaskId ?? null;
  if (project && selectedTaskId) {
    const hasTask = (project.tasks ?? []).some((t, idx) => taskIdentity(t, idx) === selectedTaskId);
    if (!hasTask) selectedTaskId = null;
  } else if (!project) {
    selectedTaskId = null;
  }

  return {
    ...prevState,
    snapshot: nextSnapshot,
    projectId,
    project,
    planFilter,
    uiPrefs: { ...DEFAULT_UI_PREFS, ...nextPrefs },
    selectedSliceRef,
    selectedTaskId,
  };
}

/**
 * Injectable-fetch client for the authenticated loopback dashboard API.
 * Attaches X-Upshot-Poll: 1 on background polls, refreshes X-Upshot-CSRF from
 * GET /api/snapshot responses, and reports stopped/disabled states cleanly.
 */
export function createApiClient({
  fetch: fetchImpl = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null,
  readCsrf = () => null,
  baseUrl = '',
} = {}) {
  let csrfToken = null;
  try {
    const initial = readCsrf?.();
    if (typeof initial === 'string' && initial.trim()) csrfToken = initial.trim();
  } catch {
    csrfToken = null;
  }
  let available = Boolean(csrfToken);
  let status = available ? 'idle' : 'disabled';
  let lastError = null;

  function readHeader(headers, name) {
    if (!headers) return null;
    if (typeof headers.get === 'function') return headers.get(name);
    const target = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === target) return v;
    }
    return null;
  }

  async function parseJson(response) {
    if (typeof response.json === 'function') {
      try {
        return await response.json();
      } catch {
        return null;
      }
    }
    if (typeof response.text === 'function') {
      try {
        return JSON.parse(await response.text());
      } catch {
        return null;
      }
    }
    return null;
  }

  async function fetchSnapshot({ projectId, background = false } = {}) {
    if (!fetchImpl) {
      available = false;
      status = 'disabled';
      return { ok: false, status: 0, disabled: true, error: 'Fetch API unavailable.' };
    }
    const query = projectId ? `?project=${encodeURIComponent(projectId)}` : '';
    const headers = { Accept: 'application/json' };
    if (background) headers['X-Upshot-Poll'] = '1';
    try {
      const response = await fetchImpl(`${baseUrl}/api/snapshot${query}`, {
        method: 'GET',
        credentials: 'same-origin',
        headers,
      });
      const data = await parseJson(response);
      if (response.ok) {
        const freshCsrf = readHeader(response.headers, 'X-Upshot-CSRF');
        if (typeof freshCsrf === 'string' && freshCsrf.trim()) {
          csrfToken = freshCsrf.trim();
        }
        available = true;
        status = 'ok';
        lastError = null;
        return { ok: true, status: response.status, data, csrf: csrfToken };
      }
      if (response.status === 404) {
        available = false;
        status = 'disabled';
        lastError = data?.error || 'Dashboard API is not enabled.';
        return { ok: false, status: 404, disabled: true, error: lastError, data };
      }
      status = 'error';
      lastError = data?.error || `Request failed (${response.status}).`;
      return { ok: false, status: response.status, error: lastError, code: data?.code, data };
    } catch {
      status = 'stopped';
      lastError = 'Live refresh paused (server stopped)';
      return { ok: false, status: 0, stopped: true, error: lastError };
    }
  }

  async function post(path, payload) {
    if (!fetchImpl) {
      return { ok: false, status: 0, disabled: true, error: 'Fetch API unavailable.' };
    }
    if (typeof path !== 'string' || !path.startsWith('/api/')) {
      return { ok: false, status: 400, error: 'API path must start with /api/.' };
    }
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (csrfToken) headers['X-Upshot-CSRF'] = csrfToken;
    try {
      const response = await fetchImpl(`${baseUrl}${path}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify(payload ?? {}),
      });
      const data = await parseJson(response);
      if (response.status === 404) {
        available = false;
        status = 'disabled';
      }
      if (response.ok) {
        status = 'ok';
        lastError = null;
        return { ok: true, status: response.status, data };
      }
      const err = data?.error || `Request failed (${response.status}).`;
      return { ok: false, status: response.status, data, error: err, code: data?.code };
    } catch {
      status = 'stopped';
      lastError = 'Live refresh paused (server stopped)';
      return { ok: false, status: 0, stopped: true, error: lastError };
    }
  }

  return {
    fetchSnapshot,
    post,
    getCsrf: () => csrfToken,
    isAvailable: () => available,
    getStatus: () => ({ available, status, lastError }),
  };
}
