import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { mergeAttempt, publishObservation, readObservations, sanitizeAttempt } from './observations.mjs';
import { canonicalPath } from './registry.mjs';

const hour = 3_600_000;
const pending = ['preparing', 'queued', 'starting'];
const active = ['running', 'waiting'];
const activeAttemptStates = new Set(['reserved', 'pending', 'started']);
const terminal = new Map([
  ['completed', 'completed'], ['cancelled', 'cancelled'], ['failed', 'failed'],
  ['interrupted', 'cancelled'], ['rolled_back', 'cancelled'],
]);
const controlChars = /[\x00-\x1f\x7f-\x9f]/;
const BASE_GIT_ARGS = [
  '--no-optional-locks',
  '-c', 'core.fsmonitor=false',
  '-c', 'protocol.allow=never',
  '-c', 'core.pager=cat',
];
const MAX_GIT_BUFFER = 1024 * 1024;
const opaque = value => typeof value === 'string' && value.length > 0;
const localPath = value => opaque(value) && isAbsolute(value) && !/^[\\/]{2}/.test(value);
const time = value => typeof value === 'string' ? Date.parse(value) : NaN;
const sha256 = value => createHash('sha256').update(value).digest('hex');
const t3SessionKey = threadId => sha256('t3:' + threadId);
const t3SessionId = threadId => 't3-' + t3SessionKey(threadId).slice(0, 16);
const t3AttemptId = (threadId, runId) => 't3-' + sha256('t3:' + threadId + ':' + runId).slice(0, 24);

function t3SessionsRunId(projectId) {
  const hex = sha256('upshot-t3-sessions-v1:' + projectId).slice(0, 32);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '5' + hex.slice(13, 16),
    ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16) + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-');
}

function sanitizedGitEnv() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  env.GIT_NO_LAZY_FETCH = '1';
  env.GIT_OPTIONAL_LOCKS = '0';
  env.GIT_TERMINAL_PROMPT = '0';
  return env;
}

function gitIdentity(root) {
  if (!localPath(root)) return;
  try {
    const path = canonicalPath(root);
    if (!localPath(path)) return;
    const output = execFileSync('git', [
      ...BASE_GIT_ARGS,
      '-C', path,
      'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir',
    ], {
      env: sanitizedGitEnv(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
      maxBuffer: MAX_GIT_BUFFER,
    });
    const lines = output.trimEnd().split(/\r?\n/);
    if (lines.length !== 3) return;
    const [rawTop, rawGitDir, rawCommon] = lines;
    if (!localPath(rawTop) || !localPath(rawGitDir) || !localPath(rawCommon)) return;
    const top = canonicalPath(rawTop);
    const gitDir = canonicalPath(rawGitDir);
    const common = canonicalPath(rawCommon);
    if (!localPath(top) || top !== path || !localPath(gitDir) || !localPath(common)) return;
    return { top, gitDir, common, isLinkedWorktree: gitDir !== common };
  } catch {
    // Unavailable or non-local Git evidence cannot verify identity.
  }
}

function gitShortBranch(root) {
  if (!localPath(root)) return undefined;
  try {
    const raw = execFileSync('git', [
      ...BASE_GIT_ARGS,
      '-C', root,
      'symbolic-ref', '--quiet', '--short', 'HEAD',
    ], {
      env: sanitizedGitEnv(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
      maxBuffer: MAX_GIT_BUFFER,
    }).replace(/\r?\n$/, '');
    return raw || undefined;
  } catch {
    return undefined;
  }
}

function sanitizeLabelPart(value, maxLength = 80) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || controlChars.test(trimmed)) return undefined;
  const clipped = trimmed.slice(0, maxLength).trimEnd();
  return clipped || undefined;
}

function sanitizeWorktreeLabel(top) {
  const name = basename(top);
  if (!name || name === '.' || name === '..' || /[\\/:]/.test(name)) return undefined;
  return sanitizeLabelPart(name, 80);
}

function synthesizeT3Title(info, branchFor) {
  const branch = sanitizeLabelPart(branchFor(info.top), 80);
  if (branch) return `T3 \u00b7 ${branch}`;
  if (info.isLinkedWorktree) {
    const label = sanitizeWorktreeLabel(info.top);
    if (label) return `T3 \u00b7 ${label}`;
  }
  return 'T3 session';
}

function uniqueIndex(items, keyFor) {
  const result = new Map();
  for (const item of items) {
    const key = keyFor(item);
    if (opaque(key)) result.set(key, result.has(key) ? undefined : item);
  }
  return result;
}

function isSameEnvironment(read, project, environmentId) {
  const thread = read?.thread;
  if (!thread) return false;
  if (read.environmentId && read.environmentId !== environmentId) return false;
  if (thread.environmentId && thread.environmentId !== environmentId) return false;
  if (thread.delegatedFrom?.environmentId && thread.delegatedFrom.environmentId !== environmentId) return false;
  if (project?.environmentId && project.environmentId !== environmentId) return false;
  return true;
}

function isOwned(parent, child, environmentId) {
  if (!parent || parent.threadId === child.threadId) return false;
  if (child.delegatedFrom?.environmentId && child.delegatedFrom.environmentId !== environmentId) return false;
  const source = child.delegatedFrom?.threadId;
  if ((source && source !== parent.threadId) || (child.parentThreadId && child.parentThreadId !== parent.threadId)
    || child.relationshipToParent === 'fork') return false;
  return source === parent.threadId
    || (child.parentThreadId === parent.threadId && child.relationshipToParent === 'subagent')
    || (Array.isArray(parent.pendingBackgroundTasks) && parent.pendingBackgroundTasks.some(task =>
      task?.kind === 'subagent' && task.childThreadId === child.threadId));
}

function pendingSubagentIds(thread) {
  if (!Array.isArray(thread?.pendingBackgroundTasks)) return [];
  const ids = [];
  for (const task of thread.pendingBackgroundTasks) {
    if (task?.kind === 'subagent' && opaque(task.childThreadId) && task.childThreadId !== thread.threadId) {
      ids.push(task.childThreadId);
    }
  }
  return ids;
}

function runState(thread, run, observedAt) {
  if (thread.latestRunId !== run.runId || thread.status !== run.status) return;
  if (terminal.has(run.status)) {
    const endedAt = time(run.completedAt);
    if (thread.activeRunId === null && endedAt >= 0 && endedAt <= observedAt) return terminal.get(run.status);
  } else if (run.completedAt === null) {
    if (pending.includes(run.status) && (thread.activeRunId === null || thread.activeRunId === run.runId)) {
      return 'pending';
    }
    const startedAt = time(run.startedAt);
    if (active.includes(run.status) && thread.activeRunId === run.runId && startedAt >= 0 && startedAt <= observedAt) {
      return 'started';
    }
  }
}

function analyzeT3Evidence(registry, input, now, { includeUnbound }) {
  const entries = registry.list();
  const evidence = readObservations(registry.store, entries, now);
  const projects = new Map(evidence.projects.map(project => [project.id, {
    ...project, attempts: new Map(project.assignments.map(record => [record.attemptId, record])),
  }]));
  const identities = new Map();
  const branches = new Map();
  function gitInfo(path) {
    if (!identities.has(path)) identities.set(path, gitIdentity(path));
    return identities.get(path);
  }
  function branchFor(top) {
    if (!branches.has(top)) branches.set(top, gitShortBranch(top));
    return branches.get(top);
  }
  const registered = uniqueIndex(entries, entry => gitInfo(entry.path)?.common);
  const environments = uniqueIndex(input.projects, project => project?.id);
  const reads = uniqueIndex(input.reads, read => read?.thread?.threadId);
  const fresh = read => read && Number.isSafeInteger(read.checkedAt)
    && read.checkedAt > now - hour && read.checkedAt <= now;
  const threadProject = thread => (thread?.worktreePath == null ? environments.get(thread?.projectId) : undefined);
  const threadGitInfo = thread => gitInfo(thread?.worktreePath == null
    ? environments.get(thread?.projectId)?.workspaceRoot : thread.worktreePath);
  const rawBindings = Array.isArray(input.bindings) ? input.bindings : [];
  const bindings = [...new Map(rawBindings.filter(binding => binding && [
    binding.id, binding.attemptId, binding.childThreadId, binding.childRunId, binding.coordinatorThreadId,
  ].every(opaque)).map(binding => [
    JSON.stringify([binding.id, binding.attemptId, binding.childThreadId,
      binding.childRunId, binding.coordinatorThreadId]), binding,
  ])).values()];
  const projectFor = binding => {
    const owner = reads.get(binding.coordinatorThreadId);
    if (fresh(owner)) return registered.get(threadGitInfo(owner.thread)?.common);
  };
  const attemptKey = binding => {
    const project = projectFor(binding);
    if (project) return JSON.stringify([project.id, binding.attemptId]);
  };
  const byAttempt = uniqueIndex(bindings, attemptKey);
  const byChild = uniqueIndex(bindings, binding => binding.childThreadId);

  const boundRunKeys = new Set(bindings.map(binding => JSON.stringify([binding.childThreadId, binding.childRunId])));
  const boundAttemptIds = new Set(bindings.map(binding => t3AttemptId(binding.childThreadId, binding.childRunId)));
  const reconciledBoundChildrenByProject = new Map();
  const activeBoundCoordinators = new Set();

  for (const binding of bindings) {
    if (byAttempt.get(attemptKey(binding)) !== binding || byChild.get(binding.childThreadId) !== binding) continue;
    const owner = reads.get(binding.coordinatorThreadId);
    const child = reads.get(binding.childThreadId);
    if (!fresh(owner) || !fresh(child) || !isOwned(owner.thread, child.thread, input.environmentId)) continue;
    if (!isSameEnvironment(owner, threadProject(owner.thread), input.environmentId)
      || !isSameEnvironment(child, threadProject(child.thread), input.environmentId)) continue;
    const ownerInfo = threadGitInfo(owner.thread);
    const childInfo = threadGitInfo(child.thread);
    const entry = projectFor(binding);
    if (!entry || !ownerInfo || !childInfo || childInfo.common !== ownerInfo.common) continue;
    const runs = Array.isArray(child.recentRuns) && child.recentRuns.filter(row => row?.runId === binding.childRunId);
    if (runs?.length !== 1) continue;
    const [run] = runs;
    const observedAt = child.checkedAt;
    const state = runState(child.thread, run, observedAt);
    const requestedAt = time(run.requestedAt);
    if (!state || !(requestedAt >= 0 && requestedAt <= observedAt)) continue;

    const project = projects.get(entry.id) ?? { id: entry.id, observedAt, attempts: new Map() };
    const previous = project.attempts.get(binding.attemptId);
    if (previous && previous.id !== binding.id) continue;
    const sessionKey = t3SessionKey(binding.childThreadId);
    const worktreeKey = childInfo.isLinkedWorktree ? sha256(childInfo.top) : undefined;
    const boundKind = previous?.kind ?? (binding.kind === 'review' ? 'review' : undefined);
    let record;
    try {
      record = sanitizeAttempt({
        ...previous,
        id: binding.id,
        attemptId: binding.attemptId,
        state,
        kind: boundKind,
        sliceRef: previous?.sliceRef ?? binding.sliceRef,
        sessionKey,
        ...(worktreeKey ? { worktreeKey } : {}),
        harness: previous?.harness ?? 'T3',
        modelId: previous?.modelId ?? run.model,
        actualModelId: run.executedModel ?? previous?.actualModelId,
        startedAt: time(run.startedAt),
        endedAt: time(run.completedAt),
      }, observedAt, observedAt);
    } catch {
      continue;
    }
    mergeAttempt(project.attempts, { ...record, firstObservedAt: previous?.firstObservedAt ?? requestedAt });
    project.observedAt = Math.max(project.observedAt, observedAt);
    projects.set(entry.id, project);

    let boundChildren = reconciledBoundChildrenByProject.get(entry.id);
    if (!boundChildren) {
      boundChildren = new Set();
      reconciledBoundChildrenByProject.set(entry.id, boundChildren);
    }
    boundChildren.add(binding.childThreadId);
    const merged = project.attempts.get(binding.attemptId);
    if (merged && activeAttemptStates.has(merged.state)) {
      activeBoundCoordinators.add(binding.coordinatorThreadId);
    }
  }

  const unboundByProject = new Map();
  if (includeUnbound) {
    const candidatesByProject = new Map();
    for (const read of reads.values()) {
      if (!fresh(read)) continue;
      const thread = read.thread;
      if (!opaque(thread?.threadId) || !opaque(thread.latestRunId)) continue;
      if (!isSameEnvironment(read, threadProject(thread), input.environmentId)) continue;
      const info = threadGitInfo(thread);
      if (!info) continue;
      const entry = registered.get(info.common);
      if (!entry) continue;
      if (boundRunKeys.has(JSON.stringify([thread.threadId, thread.latestRunId]))) continue;
      if (thread.status === 'waiting' && activeBoundCoordinators.has(thread.threadId)) continue;
      const runs = Array.isArray(read.recentRuns) && read.recentRuns.filter(row => row?.runId === thread.latestRunId);
      if (runs?.length !== 1) continue;
      const [run] = runs;
      const observedAt = read.checkedAt;
      const state = runState(thread, run, observedAt);
      const requestedAt = time(run.requestedAt);
      if (!state || !(requestedAt >= 0 && requestedAt <= observedAt)) continue;
      let list = candidatesByProject.get(entry.id);
      if (!list) {
        list = [];
        candidatesByProject.set(entry.id, list);
      }
      list.push({ entry, read, thread, run, info, observedAt, state, requestedAt });
    }

    for (const [projectId, candidates] of candidatesByProject) {
      const boundChildren = reconciledBoundChildrenByProject.get(projectId) ?? new Set();
      const candidateIds = new Set(candidates.map(item => item.thread.threadId));
      const covered = new Set(boundChildren);
      for (const item of candidates) {
        if (item.thread.status !== 'waiting') {
          covered.add(item.thread.threadId);
        } else {
          const subagents = pendingSubagentIds(item.thread);
          if (!subagents.some(childId => boundChildren.has(childId) || candidateIds.has(childId))) {
            covered.add(item.thread.threadId);
          }
        }
      }
      const excluded = new Set();
      let changed = true;
      while (changed) {
        changed = false;
        for (const item of candidates) {
          if (item.thread.status !== 'waiting' || excluded.has(item.thread.threadId)) continue;
          if (pendingSubagentIds(item.thread).some(childId => covered.has(childId))) {
            excluded.add(item.thread.threadId);
            covered.add(item.thread.threadId);
            changed = true;
          }
        }
      }

      const project = projects.get(projectId);
      const batchMaxSeq = new Map();
      const emitted = [];
      for (const item of candidates) {
        if (excluded.has(item.thread.threadId)) continue;
        const { thread, run, info, observedAt, state, requestedAt } = item;
        const id = t3SessionId(thread.threadId);
        const attemptId = t3AttemptId(thread.threadId, run.runId);
        const previous = project?.attempts.get(attemptId);
        if (previous && previous.id !== id) continue;

        let sequence;
        if (previous && Number.isSafeInteger(previous.sequence) && previous.sequence >= 0) {
          sequence = previous.sequence;
        } else {
          let maxSeq = batchMaxSeq.get(id) ?? 0;
          if (project) {
            for (const existing of project.attempts.values()) {
              if (existing.id === id && Number.isSafeInteger(existing.sequence) && existing.sequence > maxSeq) {
                maxSeq = existing.sequence;
              }
            }
          }
          sequence = maxSeq + 1;
        }
        batchMaxSeq.set(id, Math.max(batchMaxSeq.get(id) ?? 0, sequence));

        const sessionKey = t3SessionKey(thread.threadId);
        const worktreeKey = info.isLinkedWorktree ? sha256(info.top) : undefined;
        const title = synthesizeT3Title(info, branchFor);
        let record;
        try {
          record = sanitizeAttempt({
            id,
            attemptId,
            state,
            kind: 'session',
            source: 't3',
            sessionKey,
            ...(worktreeKey ? { worktreeKey } : {}),
            sequence,
            title,
            harness: 'T3',
            modelId: previous?.modelId ?? run.model,
            actualModelId: run.executedModel ?? previous?.actualModelId,
            startedAt: time(run.startedAt),
            endedAt: time(run.completedAt),
          }, observedAt, observedAt);
        } catch {
          continue;
        }
        const firstObservedAt = previous ? Math.min(previous.firstObservedAt, requestedAt) : requestedAt;
        emitted.push({ ...record, firstObservedAt });
      }
      if (emitted.length > 0) unboundByProject.set(projectId, emitted);
    }
  }

  return { entries, projects, unboundByProject, boundAttemptIds };
}

/** Join coordinator bindings (and optional unbound ad-hoc sessions) to fresh, same-environment T3 reads. */
export function reconcileT3Observations(registry, input, now = Date.now(), options = {}) {
  if (input?.version !== 1 || ![input.bindings, input.projects, input.reads].every(Array.isArray)) {
    throw new Error('Invalid T3 dashboard evidence.');
  }
  const includeUnbound = options?.includeUnbound === true || input.includeUnbound === true;
  const { projects, unboundByProject, boundAttemptIds } = analyzeT3Evidence(registry, input, now, { includeUnbound });

  if (includeUnbound) {
    if (boundAttemptIds.size > 0) {
      for (const project of projects.values()) {
        for (const attemptId of boundAttemptIds) {
          const existing = project.attempts.get(attemptId);
          if (existing?.kind === 'session' && existing.source === 't3') {
            project.attempts.delete(attemptId);
          }
        }
      }
    }
    for (const [projectId, sessions] of unboundByProject) {
      for (const record of sessions) {
        const project = projects.get(projectId) ?? { id: projectId, observedAt: record.observedAt, attempts: new Map() };
        mergeAttempt(project.attempts, record);
        project.observedAt = Math.max(project.observedAt, record.observedAt);
        projects.set(projectId, project);
      }
    }
  }

  return {
    version: 1,
    projects: [...projects.values()].map(({ id, observedAt, attempts }) => ({
      id,
      observedAt,
      assignmentsComplete: false,
      assignments: [...attempts.values()].sort((a, b) =>
        (a.firstObservedAt - b.firstObservedAt) || ((a.sequence ?? 0) - (b.sequence ?? 0))),
    })),
  };
}

/** Persist sanitized unbound T3 sessions to each affected project's deterministic T3 sessions run file. */
export function publishT3Sessions(registry, input, now = Date.now()) {
  if (input?.version !== 1 || !Array.isArray(input.projects) || !Array.isArray(input.reads)
    || (input.bindings !== undefined && !Array.isArray(input.bindings))) {
    throw new Error('Invalid T3 dashboard evidence.');
  }
  const { entries, unboundByProject, boundAttemptIds } = analyzeT3Evidence(registry, input, now, {
    includeUnbound: true,
  });

  const publishedProjects = [];
  let sessionsPublished = 0;
  let sessionsCleared = 0;

  for (const projectEntry of entries) {
    const projectId = projectEntry.id;
    const sessions = unboundByProject.get(projectId) ?? [];
    const runId = t3SessionsRunId(projectId);
    const runPath = join(registry.store, 'observations', projectId, runId + '.json');
    const hasExistingFile = Boolean(lstatSync(runPath, { throwIfNoEntry: false }));
    if (sessions.length === 0 && (boundAttemptIds.size === 0 || !hasExistingFile)) continue;

    const observedAt = sessions.length > 0
      ? Math.max(...sessions.map(record => record.observedAt))
      : 0;
    const result = publishObservation(
      registry,
      { version: 1, projectId, runId, observedAt, assignments: sessions },
      now,
      { removeAttemptIds: boundAttemptIds, skipIfNoop: sessions.length === 0 },
    );
    if (!result.written) continue;

    const cleared = result.removed ?? 0;
    sessionsPublished += sessions.length;
    sessionsCleared += cleared;
    publishedProjects.push({
      projectId,
      runId,
      observedAt: result.observedAt,
      sessionsPublished: sessions.length,
      sessionsCleared: cleared,
    });
  }

  return {
    version: 1,
    projectsUpdated: publishedProjects.length,
    sessionsPublished,
    sessionsCleared,
    projects: publishedProjects,
  };
}
