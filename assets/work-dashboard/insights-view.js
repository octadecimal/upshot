import {
  formatModelName,
  formatResetCountdown,
  inferProvider,
} from './work-model.js';
import { createProviderIcon } from './work-icons.js';

export const ready = true;

const HOST_LABELS = Object.freeze({
  'claude-code': 'Claude Code',
  codex: 'Codex',
  antigravity: 'Antigravity',
});

const HOST_ORDER = Object.freeze({
  'claude-code': 0,
  codex: 1,
  antigravity: 2,
});

const ROLE_KEY_LABELS = Object.freeze({
  planner: 'Planner',
  'planner.deep': 'Deep planner',
  'worker.narrow': 'Narrow worker',
  'worker.routine': 'Routine worker',
  'worker.difficult': 'Difficult worker',
});

const ROLE_KEY_ORDER = Object.freeze({
  planner: 0,
  'planner.deep': 1,
  'worker.narrow': 2,
  'worker.routine': 3,
  'worker.difficult': 4,
});

function el(doc, tag, className, ...children) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function titleCaseWord(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const trimmed = value.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function formatHostLabel(host) {
  if (typeof host !== 'string' || !host.trim()) return 'Any host';
  const trimmed = host.trim();
  return HOST_LABELS[trimmed.toLowerCase()] ?? trimmed;
}

export function formatRoleKeyLabel(key) {
  if (typeof key !== 'string' || !key.trim()) return 'Role';
  return ROLE_KEY_LABELS[key] ?? key;
}

export function formatFilterSummary(filter) {
  if (!filter || typeof filter !== 'object' || Array.isArray(filter)) return '';
  return Object.entries(filter)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

export function formatFilterListSummary(list) {
  if (!Array.isArray(list) || list.length === 0) return '';
  return list.map(formatFilterSummary).filter(Boolean).join(' ; ');
}

export function formatLearningStatus(learning) {
  if (!learning || typeof learning !== 'object') {
    return {
      label: 'Unavailable',
      tagClass: 't-prop',
      tone: 'dim',
      error: null,
    };
  }
  if (learning.error) {
    return {
      label: 'Read error',
      tagClass: 't-blk',
      tone: 'amber',
      error: learning.error,
    };
  }
  if (learning.enabled) {
    return {
      label: 'Collecting',
      tagClass: 't-prog',
      tone: 'mint',
      error: null,
    };
  }
  if (learning.chosen) {
    return {
      label: 'Paused',
      tagClass: 't-prop',
      tone: 'sub',
      error: null,
    };
  }
  return {
    label: 'Not enabled',
    tagClass: 't-prop',
    tone: 'dim',
    error: null,
  };
}

/**
 * Pure formatter for one candidate row inside a learning group.
 * Handles Preferred, Overlapping, Need 10 samples, Single model,
 * Cancellations / failures only (interval === null), and Paused states.
 */
export function formatWilsonRow(candidate, group = {}, learning = {}, minSamplesOverride) {
  const minSamples = Number.isFinite(minSamplesOverride)
    ? minSamplesOverride
    : Number.isFinite(learning?.minSamples)
      ? learning.minSamples
      : 10;
  const enabled = learning?.enabled !== false;
  const samples = Number.isFinite(candidate?.samples) ? candidate.samples : 0;
  const firstPassAccepted = Number.isFinite(candidate?.firstPassAccepted) ? candidate.firstPassAccepted : 0;
  const cancellations = Number.isFinite(candidate?.cancellations) ? candidate.cancellations : 0;
  const infrastructureFailures = Number.isFinite(candidate?.infrastructureFailures)
    ? candidate.infrastructureFailures
    : 0;
  const rate = Number.isFinite(candidate?.rate) ? candidate.rate : (samples > 0 ? firstPassAccepted / samples : null);
  const ratePercent = rate !== null ? Math.round(rate * 100) : null;

  const model = formatModelName(candidate?.modelRevision);
  let provider = inferProvider(candidate?.modelRevision);
  if (provider === 'other' && group?.host) {
    provider = inferProvider(group.host);
  }

  const rawInterval = candidate?.interval;
  let interval = null;
  let rangeText = '95% CI: No completed samples';
  if (rawInterval && Number.isFinite(rawInterval.lower) && Number.isFinite(rawInterval.upper)) {
    const lower = Math.max(0, Math.min(1, rawInterval.lower));
    const upper = Math.max(lower, Math.min(1, rawInterval.upper));
    const lowerPct = Math.round(lower * 100);
    const upperPct = Math.round(upper * 100);
    const pointVal = rate !== null ? Math.max(0, Math.min(1, rate)) : (lower + upper) / 2;
    interval = {
      lower,
      upper,
      lowerPct,
      upperPct,
      left: `${(lower * 100).toFixed(1)}%`,
      width: `${Math.max(0.5, (upper - lower) * 100).toFixed(1)}%`,
      point: `${(pointVal * 100).toFixed(1)}%`,
    };
    rangeText = `95% CI: ${lowerPct}% – ${upperPct}%`;
  }

  const candidateCount = Array.isArray(group?.candidates) ? group.candidates.length : 1;
  const isPreferred = Boolean(group?.preferredModelRevision && group.preferredModelRevision === candidate?.modelRevision);
  const hasWinner = Boolean(group?.preferredModelRevision);
  const remainingSamples = Math.max(0, minSamples - samples);

  let badge;
  let statusNote;
  if (!enabled) {
    badge = { label: 'Paused', tagClass: 't-prop', tone: 'sub', colorVar: 'var(--sub)' };
    statusNote = samples === 0
      ? 'Paused · cancellations / failures only'
      : 'Learning paused';
  } else if (interval === null || samples === 0) {
    badge = { label: 'Cancellations / failures only', tagClass: 't-blk', tone: 'amber', colorVar: 'var(--amber)' };
    statusNote = 'No completed first-pass samples yet';
  } else if (isPreferred) {
    badge = { label: 'Preferred', tagClass: 't-prog', tone: 'mint', colorVar: 'var(--mint)' };
    statusNote = 'Non-overlapping 95% CI winner';
  } else if (hasWinner) {
    badge = { label: 'Outranked', tagClass: 't-prop', tone: 'sub', colorVar: 'var(--sub)' };
    statusNote = 'Outranked by preferred model (non-overlapping 95% CI)';
  } else if (group?.reason === 'fewer-than-two-candidates' || candidateCount < 2) {
    badge = { label: 'Single model', tagClass: 't-merg', tone: 'sky', colorVar: 'var(--sky)' };
    statusNote = samples < minSamples
      ? `Single model · needs ${remainingSamples} more samples`
      : 'Single model recorded — needs a second model to compare';
  } else if (samples < minSamples) {
    badge = { label: 'Need 10 samples', tagClass: 't-blk', tone: 'amber', colorVar: 'var(--amber)' };
    statusNote = `Needs ${remainingSamples} more ${remainingSamples === 1 ? 'sample' : 'samples'}`;
  } else if (group?.reason === 'insufficient-samples') {
    badge = { label: 'Need 10 samples', tagClass: 't-merg', tone: 'sky', colorVar: 'var(--mint)' };
    statusNote = 'Ready for comparison (waiting on peer samples)';
  } else {
    badge = { label: 'Overlapping', tagClass: 't-blk', tone: 'amber', colorVar: 'var(--amber)' };
    statusNote = 'Intervals overlap — undecided';
  }

  const acceptanceText = samples > 0
    ? `${firstPassAccepted}/${samples} first-pass (${ratePercent}%)`
    : '0/0 first-pass (—)';
  const sampleProgress = `${samples} / ${minSamples} samples`;

  return {
    modelRevision: candidate?.modelRevision ?? '',
    model,
    provider,
    samples,
    firstPassAccepted,
    cancellations,
    infrastructureFailures,
    rate,
    ratePercent,
    acceptanceText,
    sampleProgress,
    remainingSamples,
    interval,
    rangeText,
    badge,
    statusNote,
    isPreferred,
  };
}

/**
 * Format learning groups keeping `(role, taskClass, difficulty, host)` distinct.
 */
export function formatLearningGroups(learning) {
  const rawGroups = Array.isArray(learning?.groups) ? learning.groups : [];
  return rawGroups.map(group => {
    const roleLabel = titleCaseWord(group.role) || 'Task';
    const classLabel = titleCaseWord(group.taskClass) || 'General';
    const diffLabel = titleCaseWord(group.difficulty) || 'Routine';
    const hostLabel = formatHostLabel(group.host);
    const title = `${diffLabel} ${roleLabel} · ${classLabel}`;
    const candidates = (Array.isArray(group.candidates) ? group.candidates : [])
      .map(candidate => formatWilsonRow(candidate, group, learning));
    return {
      role: group.role ?? null,
      taskClass: group.taskClass ?? null,
      difficulty: group.difficulty ?? null,
      host: group.host ?? null,
      hostLabel,
      title,
      reason: group.reason ?? null,
      preferredModelRevision: group.preferredModelRevision ?? null,
      candidates,
    };
  });
}

function summarizeLayerFields(pref) {
  if (!pref || typeof pref !== 'object') return [];
  const parts = [];
  if (pref.strategy) parts.push(`strategy=${pref.strategy}`);
  if (pref.pin) parts.push(`pin(${formatFilterSummary(pref.pin)})`);
  if (pref.allow?.length) parts.push(`allow[${pref.allow.length}]`);
  if (pref.prefer?.length) parts.push(`prefer[${pref.prefer.length}]`);
  if (pref.override) parts.push('override');
  if (pref.limits?.allowMetered !== undefined) {
    parts.push(`metered=${pref.limits.allowMetered ? 'on' : 'off'}`);
  }
  if (pref.limits?.maxCost) {
    parts.push(`maxCost=${pref.limits.maxCost.amount} ${pref.limits.maxCost.currency}`);
  }
  return parts;
}

function describeOverride(scope, activeOverride, rawOverride, notes, now) {
  if (activeOverride && Number.isFinite(activeOverride.expiresAt)) {
    const countdown = formatResetCountdown(activeOverride.expiresAt, now);
    const expired = countdown === 'Expired';
    const fields = summarizeLayerFields(activeOverride);
    return {
      scope,
      active: !expired,
      expired,
      expiresAt: activeOverride.expiresAt,
      countdown,
      fields,
      summary: expired
        ? `${titleCaseWord(scope)} override expired`
        : `${titleCaseWord(scope)}: ${fields.join(' · ') || 'active'} (expires in ${countdown})`,
    };
  }
  const hasExpiredNote = Array.isArray(notes)
    && notes.some(note => note?.code === 'override-expired' && note?.scope === scope);
  if (hasExpiredNote || (rawOverride && Number.isFinite(rawOverride.expiresAt) && rawOverride.expiresAt <= now)) {
    return {
      scope,
      active: false,
      expired: true,
      expiresAt: rawOverride?.expiresAt ?? null,
      countdown: 'Expired',
      fields: summarizeLayerFields(rawOverride),
      summary: `${titleCaseWord(scope)} timed override expired (dropped from effective policy)`,
    };
  }
  return null;
}

/**
 * Pure formatter for the effective merged routing policy stack (project + personal + override + limits).
 */
export function formatPolicyStack(routing, projectId = null, now = Date.now()) {
  if (!routing || typeof routing !== 'object') {
    return {
      available: false,
      scopeMode: 'none',
      headingTitle: 'Effective routing policy',
      scopeBadge: 'Merged stack',
      projectName: null,
      projectPresent: false,
      projectSummary: '.upshot-routing.json (none)',
      projectError: null,
      personalPresent: false,
      personalSummary: '~/.upshot-routing/preferences.json (none)',
      personalError: null,
      strategy: 'balanced',
      strategySource: 'default',
      pins: [],
      allows: [],
      prefers: [],
      overrides: [],
      allowMetered: false,
      allowMeteredLabel: 'Blocked (included only)',
      maxCostLabel: 'None',
      currencyMismatch: false,
      notes: [],
    };
  }

  const projectList = Array.isArray(routing.projects) ? routing.projects : [];
  const selectedProj = projectId
    ? projectList.find(p => p.id === projectId) ?? null
    : (projectList.length === 1 ? projectList[0] : null);
  const isMultiProjectOverview = !projectId && projectList.length > 1;
  const scopeMode = selectedProj ? 'project' : (isMultiProjectOverview ? 'personal-overview' : 'personal');
  const headingTitle = selectedProj
    ? `Effective routing policy · ${selectedProj.name}`
    : isMultiProjectOverview
      ? 'Personal routing policy (select a project to inspect project overrides)'
      : 'Effective routing policy';
  const scopeBadge = isMultiProjectOverview ? 'Personal only' : 'Merged stack';

  const projectPref = selectedProj?.project ?? null;
  const personalPref = routing.personal ?? null;
  const effective = selectedProj?.effective ?? {
    preferences: personalPref ? { personal: personalPref } : {},
    limits: personalPref?.limits ?? {},
    notes: [],
  };

  const effProj = effective.preferences?.project ?? null;
  const effPers = effective.preferences?.personal ?? null;
  const activeProjOv = effProj?.override && Number.isFinite(effProj.override.expiresAt) && effProj.override.expiresAt > now
    ? effProj.override : null;
  const activePersOv = effPers?.override && Number.isFinite(effPers.override.expiresAt) && effPers.override.expiresAt > now
    ? effPers.override : null;
  const notes = Array.isArray(effective.notes) ? effective.notes : [];

  // Effective strategy precedence: project.override -> project -> personal.override -> personal -> balanced
  let strategy = 'balanced';
  let strategySource = 'default';
  if (activeProjOv?.strategy) {
    strategy = activeProjOv.strategy;
    strategySource = 'project override';
  } else if (effProj?.strategy) {
    strategy = effProj.strategy;
    strategySource = 'project';
  } else if (activePersOv?.strategy) {
    strategy = activePersOv.strategy;
    strategySource = 'personal override';
  } else if (effPers?.strategy) {
    strategy = effPers.strategy;
    strategySource = 'personal';
  }

  // Hard pins (applied together across scopes)
  const pins = [];
  if (activeProjOv?.pin) pins.push({ scope: 'project override', text: formatFilterSummary(activeProjOv.pin) });
  if (effProj?.pin) pins.push({ scope: 'project', text: formatFilterSummary(effProj.pin) });
  if (activePersOv?.pin) pins.push({ scope: 'personal override', text: formatFilterSummary(activePersOv.pin) });
  if (effPers?.pin) pins.push({ scope: 'personal', text: formatFilterSummary(effPers.pin) });

  // Hard allowlists
  const allows = [];
  if (activeProjOv?.allow?.length) {
    allows.push({ scope: 'project override', text: formatFilterListSummary(activeProjOv.allow) });
  }
  if (effProj?.allow?.length) {
    allows.push({ scope: 'project', text: formatFilterListSummary(effProj.allow) });
  }
  if (activePersOv?.allow?.length) {
    allows.push({ scope: 'personal override', text: formatFilterListSummary(activePersOv.allow) });
  }
  if (effPers?.allow?.length) {
    allows.push({ scope: 'personal', text: formatFilterListSummary(effPers.allow) });
  }

  // Soft prefer lists (ordered project then personal)
  const prefers = [];
  if (activeProjOv?.prefer?.length) {
    prefers.push({ scope: 'project override', text: formatFilterListSummary(activeProjOv.prefer) });
  }
  if (effProj?.prefer?.length) {
    prefers.push({ scope: 'project', text: formatFilterListSummary(effProj.prefer) });
  }
  if (activePersOv?.prefer?.length) {
    prefers.push({ scope: 'personal override', text: formatFilterListSummary(activePersOv.prefer) });
  }
  if (effPers?.prefer?.length) {
    prefers.push({ scope: 'personal', text: formatFilterListSummary(effPers.prefer) });
  }

  const overrides = [];
  const projOv = describeOverride('project', effProj?.override, projectPref?.override, notes, now);
  if (projOv) overrides.push(projOv);
  const persOv = describeOverride('personal', effPers?.override, personalPref?.override, notes, now);
  if (persOv) overrides.push(persOv);

  const limits = effective.limits ?? {};
  const currencyMismatch = notes.some(n => n?.code === 'max-cost-currency-mismatch');
  const allowMetered = limits.allowMetered === true;
  const allowMeteredLabel = currencyMismatch
    ? 'Blocked (maxCost currency mismatch)'
    : allowMetered
      ? 'Allowed'
      : 'Blocked (included only)';
  const maxCostLabel = currencyMismatch
    ? 'Currency mismatch (metered blocked)'
    : limits.maxCost
      ? `${limits.maxCost.amount} ${limits.maxCost.currency}`
      : 'None';

  const projectFields = summarizeLayerFields(projectPref);
  const personalFields = summarizeLayerFields(personalPref);

  const projectSummary = selectedProj
    ? (selectedProj.projectError
      ? '.upshot-routing.json (invalid / refused)'
      : projectPref
        ? `.upshot-routing.json (${projectFields.join(', ') || 'configured'})`
        : '.upshot-routing.json (none)')
    : (projectList.length > 1
      ? `${projectList.filter(p => p.project).length}/${projectList.length} projects define .upshot-routing.json`
      : '.upshot-routing.json (none)');

  const personalSummary = routing.personalError
    ? '~/.upshot-routing/preferences.json (invalid / refused)'
    : personalPref
      ? `~/.upshot-routing/preferences.json (${personalFields.join(', ') || 'configured'})`
      : '~/.upshot-routing/preferences.json (none)';

  return {
    available: true,
    scopeMode,
    headingTitle,
    scopeBadge,
    projectName: selectedProj?.name ?? null,
    projectPresent: Boolean(projectPref),
    projectSummary,
    projectError: selectedProj?.projectError ?? null,
    personalPresent: Boolean(personalPref),
    personalSummary,
    personalError: routing.personalError ?? null,
    strategy,
    strategySource,
    pins,
    allows,
    prefers,
    overrides,
    allowMetered,
    allowMeteredLabel,
    maxCostLabel,
    currencyMismatch,
    notes,
  };
}

/**
 * Group curated model profiles by host (`Claude Code`, `Codex`, `Antigravity`) and role key.
 */
export function groupProfilesByHost(profiles) {
  const list = Array.isArray(profiles) ? profiles : [];
  const byHost = new Map();
  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    const hostKey = typeof row.host === 'string' && row.host.trim() ? row.host.trim() : 'other';
    if (!byHost.has(hostKey)) {
      byHost.set(hostKey, {
        host: hostKey,
        hostLabel: formatHostLabel(hostKey),
        provider: inferProvider(hostKey),
        rolesMap: new Map(),
      });
    }
    const hostGroup = byHost.get(hostKey);
    const roleKey = typeof row.key === 'string' && row.key.trim() ? row.key.trim() : 'unknown';
    if (!hostGroup.rolesMap.has(roleKey)) {
      hostGroup.rolesMap.set(roleKey, {
        key: roleKey,
        roleLabel: formatRoleKeyLabel(roleKey),
        entries: [],
      });
    }
    const familyFmt = formatModelName(row.family);
    const entryProvider = inferProvider(row.modelProvider) !== 'other'
      ? inferProvider(row.modelProvider)
      : hostGroup.provider;
    hostGroup.rolesMap.get(roleKey).entries.push({
      family: row.family,
      label: familyFmt.label,
      modelProvider: row.modelProvider,
      provider: entryProvider,
      quality: Number.isFinite(row.quality) ? row.quality : null,
      isDefault: Boolean(row.default),
    });
  }

  return [...byHost.values()]
    .sort((a, b) => (HOST_ORDER[a.host] ?? 99) - (HOST_ORDER[b.host] ?? 99)
      || a.host.localeCompare(b.host))
    .map(group => ({
      host: group.host,
      hostLabel: group.hostLabel,
      provider: group.provider,
      roles: [...group.rolesMap.values()]
        .sort((a, b) => (ROLE_KEY_ORDER[a.key] ?? 99) - (ROLE_KEY_ORDER[b.key] ?? 99)
          || a.key.localeCompare(b.key))
        .map(role => ({
          ...role,
          entries: role.entries.sort((a, b) => Number(b.isDefault) - Number(a.isDefault)
            || (b.quality ?? -1) - (a.quality ?? -1)
            || a.label.localeCompare(b.label)),
        })),
    }));
}

function renderLearningBox(doc, learning) {
  const box = el(doc, 'section', 'box');
  const status = formatLearningStatus(learning);
  const tag = el(doc, 'span', `tag ${status.tagClass}`, status.label);
  box.append(
    el(doc, 'div', 'panel-box-head',
      el(doc, 'h3', '', 'Local learning · Recorded history'),
      tag),
  );

  const minSamples = Number.isFinite(learning?.minSamples) ? learning.minSamples : 10;
  box.append(
    el(doc, 'p', 'panel-note',
      `Recorded outcomes grouped by (role, taskClass, difficulty, host) in ~/.upshot-learning/outcomes.sqlite — distinct from live route eligibility. Requires ≥${minSamples} samples/model and non-overlapping 95% Wilson intervals before auto-preferring.`),
  );

  if (status.error) {
    box.append(el(doc, 'div', 'panel-banner error', status.error));
  }

  if (!learning) {
    box.append(el(doc, 'p', 'panel-empty', 'Personal learning insights are not included in this static snapshot. Run a live loopback dashboard or pass --insights.'));
    return box;
  }

  const totalOutcomes = Number.isFinite(learning.totalOutcomes) ? learning.totalOutcomes : 0;
  const groups = formatLearningGroups(learning);
  const projectCount = Array.isArray(learning.projectIds) ? learning.projectIds.length : 0;
  box.append(
    el(doc, 'div', 'learning-summary',
      el(doc, 'span', '', 'Outcomes: ', el(doc, 'b', '', String(totalOutcomes))),
      el(doc, 'span', '', 'Groups: ', el(doc, 'b', '', String(groups.length))),
      el(doc, 'span', '', 'Projects: ', el(doc, 'b', '', String(projectCount)))),
  );

  if (!groups.length && !status.error) {
    box.append(
      el(doc, 'p', 'panel-empty',
        learning.enabled
          ? 'No completed learning outcomes recorded yet.'
          : 'Local learning has no recorded outcomes. Enable it in Settings to start collecting first-pass acceptance data.'),
    );
    return box;
  }

  for (const group of groups) {
    const groupEl = el(doc, 'div', 'wilson-group');
    groupEl.append(
      el(doc, 'div', 'wilson-group-head',
        el(doc, 'span', 'wilson-group-title',
          el(doc, 'span', '', group.title),
          el(doc, 'span', 'wilson-host-chip', group.hostLabel)),
        el(doc, 'span', 'panel-subhead', `${group.candidates.length} ${group.candidates.length === 1 ? 'model' : 'models'}`)),
    );

    for (const row of group.candidates) {
      const rowEl = el(doc, 'div', 'wilson-row');
      const modelWrap = el(doc, 'span', 'wilson-model',
        createProviderIcon(row.provider, doc),
        el(doc, 'b', '', row.model.label),
        el(doc, 'span', `tag ${row.badge.tagClass}`, row.badge.label));
      if (row.model.raw && row.model.raw !== row.model.label) {
        modelWrap.title = row.model.raw;
      }
      const rateSpan = el(doc, 'span', 'wilson-rate', row.acceptanceText);
      rateSpan.style.setProperty('--c', row.badge.colorVar);
      rowEl.append(el(doc, 'div', 'wilson-head', modelWrap, rateSpan));

      const track = el(doc, 'div', row.interval ? 'ci-track' : 'ci-track empty');
      track.setAttribute('aria-label', `${row.model.label} ${row.rangeText}`);
      if (row.interval) {
        const band = el(doc, 'span', 'ci-band');
        band.style.setProperty('--l', row.interval.left);
        band.style.setProperty('--w', row.interval.width);
        band.style.setProperty('--c', row.badge.colorVar);
        const dot = el(doc, 'span', 'ci-dot');
        dot.style.setProperty('--p', row.interval.point);
        track.append(band, dot);
      }
      rowEl.append(track);

      const extraCounts = [];
      if (row.cancellations > 0) extraCounts.push(`${row.cancellations} cancelled`);
      if (row.infrastructureFailures > 0) extraCounts.push(`${row.infrastructureFailures} infra fail`);
      const leftMeta = [row.rangeText, row.sampleProgress, ...extraCounts].join(' · ');
      const noteSpan = el(doc, 'span', 'wilson-note', row.statusNote);
      noteSpan.style.setProperty('--c', row.badge.tone === 'amber' ? 'var(--amber)' : row.badge.tone === 'mint' ? 'var(--mint)' : 'var(--dim)');
      rowEl.append(el(doc, 'div', 'wilson-foot', el(doc, 'span', 'wilson-counts', leftMeta), noteSpan));
      groupEl.append(rowEl);
    }
    box.append(groupEl);
  }

  return box;
}

function renderPolicyBox(doc, routing, projectId, now) {
  const box = el(doc, 'section', 'box');
  const policy = formatPolicyStack(routing, projectId, now);

  const badgeEl = policy.scopeMode === 'personal-overview'
    ? el(doc, 'span', 'tag t-prop', policy.scopeBadge)
    : el(doc, 'span', 'panel-subhead', policy.scopeBadge);
  box.append(
    el(doc, 'div', 'panel-box-head',
      el(doc, 'h3', '', policy.headingTitle),
      badgeEl),
  );

  if (!policy.available) {
    box.append(el(doc, 'p', 'panel-empty', 'Routing policy details are unavailable in this static snapshot.'));
    return box;
  }

  if (policy.projectError) {
    box.append(el(doc, 'div', 'panel-banner error', `Project config (.upshot-routing.json): ${policy.projectError}`));
  }
  if (policy.personalError) {
    box.append(el(doc, 'div', 'panel-banner error', `Personal config (~/.upshot-routing/preferences.json): ${policy.personalError}`));
  }

  for (const ov of policy.overrides) {
    box.append(el(doc, 'div', ov.active ? 'panel-banner info' : 'panel-banner warn', ov.summary));
  }

  const kv = el(doc, 'div', 'kv-box policy-kv');

  const stratVal = el(doc, 'span', 'kv-val policy-val-cap', `${policy.strategy} (${policy.strategySource})`);
  stratVal.style.setProperty('--c', 'var(--mint)');
  kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Strategy'), stratVal));

  const meteredVal = el(doc, 'span', 'kv-val', policy.allowMeteredLabel);
  meteredVal.style.setProperty('--c', policy.currencyMismatch ? 'var(--rose)' : policy.allowMetered ? 'var(--amber)' : 'var(--ink)');
  kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Metered credits'), meteredVal));

  kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Max cost'), el(doc, 'span', 'kv-val', policy.maxCostLabel)));

  if (policy.pins.length) {
    const pinList = el(doc, 'div', 'kv-list',
      ...policy.pins.map(p => el(doc, 'span', 'kv-val policy-code', `${p.scope}: ${p.text}`)));
    kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Pin'), pinList));
  } else {
    kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Pin'), el(doc, 'span', 'kv-val', 'None')));
  }

  if (policy.allows.length) {
    const allowList = el(doc, 'div', 'kv-list',
      ...policy.allows.map(a => el(doc, 'span', 'kv-val policy-code', `${a.scope}: ${a.text}`)));
    kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Allow'), allowList));
  }

  if (policy.prefers.length) {
    const preferList = el(doc, 'div', 'kv-list',
      ...policy.prefers.map(p => el(doc, 'span', 'kv-val policy-code', `${p.scope}: ${p.text}`)));
    kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Prefer'), preferList));
  }

  const projVal = el(doc, 'div', 'policy-layer-row',
    el(doc, 'span', 'kv-val', policy.projectSummary),
    el(doc, 'span', 'tag t-prop', 'Read-only'));
  kv.append(el(doc, 'div', 'kv', el(doc, 'span', 'kv-label', 'Project layer'), projVal));

  kv.append(el(doc, 'div', 'kv',
    el(doc, 'span', 'kv-label', 'Personal layer'),
    el(doc, 'span', 'kv-val', policy.personalSummary)));

  box.append(kv);
  return box;
}

function renderProfilesBox(doc, profiles) {
  const box = el(doc, 'section', 'box');
  box.append(
    el(doc, 'div', 'panel-box-head',
      el(doc, 'h3', '', 'Curated model profiles'),
      el(doc, 'span', 'panel-subhead', 'By host & role')),
  );

  const grouped = groupProfilesByHost(profiles);
  if (!grouped.length) {
    box.append(el(doc, 'p', 'panel-empty', 'No curated profile table included in this snapshot.'));
    return box;
  }

  for (const hostGroup of grouped) {
    const section = el(doc, 'div', 'prof-host-section');
    section.append(
      el(doc, 'div', 'prof-host-head',
        el(doc, 'span', 'prof-host-label', createProviderIcon(hostGroup.provider, doc), hostGroup.hostLabel),
        el(doc, 'span', 'panel-subhead', hostGroup.host)),
    );
    const table = el(doc, 'table', 'prof-table');
    const thead = el(doc, 'thead', '',
      el(doc, 'tr', '',
        el(doc, 'th', '', 'Role'),
        el(doc, 'th', '', 'Models (Rank · Default)')));
    const tbody = el(doc, 'tbody', '');
    for (const role of hostGroup.roles) {
      const modelsWrap = el(doc, 'div', 'prof-models');
      for (const entry of role.entries) {
        const pill = el(doc, 'span', entry.isDefault ? 'prof-pill is-default' : 'prof-pill',
          createProviderIcon(entry.provider, doc),
          el(doc, 'span', '', entry.label));
        if (entry.quality !== null) {
          pill.append(el(doc, 'span', 'prof-rank', `Q${entry.quality}`));
        }
        if (entry.isDefault) {
          pill.append(el(doc, 'span', 'prof-def', 'Default'));
        }
        modelsWrap.append(pill);
      }
      tbody.append(
        el(doc, 'tr', '',
          el(doc, 'td', '', role.roleLabel),
          el(doc, 'td', '', modelsWrap)),
      );
    }
    table.append(thead, tbody);
    section.append(table);
    box.append(section);
  }

  return box;
}

export function mountPanel(container, initialState, _host) {
  let currentState = initialState ?? {};
  const doc = container?.ownerDocument ?? globalThis.document;
  let countdownTimer = null;
  let destroyed = false;

  function clearCountdownTimer() {
    if (countdownTimer !== null) {
      clearTimeout(countdownTimer);
      countdownTimer = null;
    }
  }

  function currentClockMs(snapshot) {
    const observedMs = Date.parse(snapshot?.observedAt);
    const liveMs = Date.now();
    return Number.isFinite(observedMs) ? Math.max(liveMs, observedMs) : liveMs;
  }

  function scheduleOverrideCountdown(routing, projectId, now) {
    clearCountdownTimer();
    if (destroyed) return;
    const policy = formatPolicyStack(routing, projectId, now);
    const activeExpiries = policy.overrides
      .filter(ov => ov.active && Number.isFinite(ov.expiresAt) && ov.expiresAt > now)
      .map(ov => ov.expiresAt);
    if (!activeExpiries.length) return;
    const earliest = Math.min(...activeExpiries);
    const delay = Math.min(30_000, Math.max(50, earliest - now + 20));
    countdownTimer = setTimeout(() => {
      countdownTimer = null;
      if (!destroyed) render();
    }, delay);
  }

  function render() {
    if (destroyed || !container || !doc) return;
    const snapshot = currentState?.snapshot ?? {};
    const insights = snapshot.insights ?? null;
    const now = currentClockMs(snapshot);
    const effectiveProjectId = currentState?.projectId ?? currentState?.project?.id ?? null;

    const grid = el(doc, 'div', 'ins-grid');
    const leftBox = renderLearningBox(doc, insights?.learning ?? null);
    const rightStack = el(doc, 'div', 'ins-stack',
      renderPolicyBox(doc, insights?.routing ?? null, effectiveProjectId, now),
      renderProfilesBox(doc, insights?.profiles ?? []));

    grid.append(leftBox, rightStack);
    container.replaceChildren(grid);
    scheduleOverrideCountdown(insights?.routing ?? null, effectiveProjectId, now);
  }

  render();

  return {
    update(nextState) {
      currentState = nextState ?? {};
      render();
    },
    destroy() {
      destroyed = true;
      clearCountdownTimer();
      if (container?.replaceChildren) container.replaceChildren();
    },
  };
}
