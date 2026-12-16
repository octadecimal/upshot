import { execFileSync } from 'node:child_process';
import { isAbsolute } from 'node:path';
import { mergeAttempt, readObservations, sanitizeAttempt } from './observations.mjs';
import { canonicalPath } from './registry.mjs';

const hour = 3_600_000;
const pending = ['preparing', 'queued', 'starting'];
const active = ['running', 'waiting'];
const terminal = new Map([
  ['completed', 'completed'], ['cancelled', 'cancelled'], ['failed', 'failed'],
  ['interrupted', 'cancelled'], ['rolled_back', 'cancelled'],
]);
const opaque = value => typeof value === 'string' && value.length > 0;
const localPath = value => opaque(value) && isAbsolute(value) && !/^[\\/]{2}/.test(value);
const time = value => typeof value === 'string' ? Date.parse(value) : NaN;

function gitIdentity(root) {
  if (!localPath(root)) return;
  try {
    const path = canonicalPath(root);
    if (!localPath(path)) return;
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
    const [top, common] = execFileSync('git', [
      '-C', path, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir',
    ], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trimEnd().split(/\r?\n/);
    if (localPath(top) && canonicalPath(top) === path && localPath(common)) {
      const identity = canonicalPath(common);
      if (localPath(identity)) return identity;
    }
  } catch {
    // Unavailable or non-local Git evidence cannot verify identity.
  }
}

function uniqueIndex(items, keyFor) {
  const result = new Map();
  for (const item of items) {
    const key = keyFor(item);
    if (opaque(key)) result.set(key, result.has(key) ? undefined : item);
  }
  return result;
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

/** Join coordinator bindings to fresh, same-environment T3 reads for one refresh. */
export function reconcileT3Observations(registry, input, now = Date.now()) {
  if (input?.version !== 1 || ![input.bindings, input.projects, input.reads].every(Array.isArray)) {
    throw new Error('Invalid T3 dashboard evidence.');
  }
  const entries = registry.list();
  const evidence = readObservations(registry.store, entries, now);
  const projects = new Map(evidence.projects.map(project => [project.id, {
    ...project, attempts: new Map(project.assignments.map(record => [record.attemptId, record])),
  }]));
  const identities = new Map();
  function identity(path) {
    if (!identities.has(path)) identities.set(path, gitIdentity(path));
    return identities.get(path);
  }
  const registered = uniqueIndex(entries, entry => identity(entry.path));
  const environments = uniqueIndex(input.projects, project => project?.id);
  const reads = uniqueIndex(input.reads, read => read?.thread?.threadId);
  const fresh = read => read && Number.isSafeInteger(read.checkedAt)
    && read.checkedAt > now - hour && read.checkedAt <= now;
  const threadIdentity = thread => identity(thread.worktreePath === null
    ? environments.get(thread.projectId)?.workspaceRoot : thread.worktreePath);
  const bindings = [...new Map(input.bindings.filter(binding => binding && [
    binding.id, binding.attemptId, binding.childThreadId, binding.childRunId, binding.coordinatorThreadId,
  ].every(opaque)).map(binding => [
    JSON.stringify([binding.id, binding.attemptId, binding.childThreadId,
      binding.childRunId, binding.coordinatorThreadId]), binding,
  ])).values()];
  const projectFor = binding => {
    const owner = reads.get(binding.coordinatorThreadId);
    if (fresh(owner)) return registered.get(threadIdentity(owner.thread));
  };
  const attemptKey = binding => {
    const project = projectFor(binding);
    if (project) return JSON.stringify([project.id, binding.attemptId]);
  };
  const byAttempt = uniqueIndex(bindings, attemptKey);
  const byChild = uniqueIndex(bindings, binding => binding.childThreadId);

  for (const binding of bindings) {
    if (byAttempt.get(attemptKey(binding)) !== binding || byChild.get(binding.childThreadId) !== binding) continue;
    const owner = reads.get(binding.coordinatorThreadId);
    const child = reads.get(binding.childThreadId);
    if (!fresh(owner) || !fresh(child) || !isOwned(owner.thread, child.thread, input.environmentId)) continue;
    const common = threadIdentity(owner.thread);
    const entry = projectFor(binding);
    if (!entry || threadIdentity(child.thread) !== common) continue;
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
    let record;
    try {
      record = sanitizeAttempt({
        ...previous, id: binding.id, attemptId: binding.attemptId, state,
        kind: previous?.kind ?? binding.kind, sliceRef: previous?.sliceRef ?? binding.sliceRef,
        harness: previous?.harness ?? 'T3', modelId: previous?.modelId ?? run.model,
        actualModelId: run.executedModel ?? previous?.actualModelId,
        startedAt: time(run.startedAt), endedAt: time(run.completedAt),
      }, observedAt, observedAt);
    } catch {
      continue;
    }
    mergeAttempt(project.attempts, { ...record, firstObservedAt: previous?.firstObservedAt ?? requestedAt });
    project.observedAt = Math.max(project.observedAt, observedAt);
    projects.set(entry.id, project);
  }
  return { version: 1, projects: [...projects.values()].map(({ id, observedAt, attempts }) => ({
    id, observedAt, assignmentsComplete: false,
    assignments: [...attempts.values()].sort((a, b) => a.firstObservedAt - b.firstObservedAt),
  })) };
}
