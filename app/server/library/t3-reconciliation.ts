import { createHash } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { basename, join } from 'node:path';
import { z } from 'zod';

import type { SliceReport } from '../../shared/project.ts';
import { runGitText } from '../programs/index.ts';
import { arraySchema, recordSchema } from './input.ts';
import { isLocalPath } from './plan-source.ts';
import { type ObservedAttempt, mergeAttempt, publishObservation, readObservations, sanitizeAttempt } from './observations.ts';
import { canonicalPath, type Registry } from './registry.ts';

const hour = 3_600_000;
const pending = ['preparing', 'queued', 'starting'];
const active = ['running', 'waiting'];
const activeAttemptStates = new Set(['reserved', 'pending', 'started']);
const terminal = new Map([
  ['completed', 'completed'], ['cancelled', 'cancelled'], ['failed', 'failed'],
  ['interrupted', 'cancelled'], ['rolled_back', 'cancelled'],
]);
const controlChars = /[\x00-\x1f\x7f-\x9f]/;
const MAX_GIT_BUFFER = 1024 * 1024;
const opaque = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const time = (value: unknown) => typeof value === 'string' ? Date.parse(value) : NaN;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
export const t3SessionKey = (threadId: string) => sha256('t3:' + threadId);
const t3SessionId = (threadId: string) => 't3-' + t3SessionKey(threadId).slice(0, 16);
export const t3AttemptId = (threadId: string, runId: string) => 't3-' + sha256('t3:' + threadId + ':' + runId).slice(0, 24);

function t3SessionsRunId(projectId: string) {
  const hex = sha256('upshot-t3-sessions-v1:' + projectId).slice(0, 32);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '5' + hex.slice(13, 16),
    ((parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(16) + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-');
}

function gitIdentity(root: unknown): Identity | undefined {
  if (!isLocalPath(root)) return;
  try {
    const path = canonicalPath(root);
    if (!isLocalPath(path)) return;
    const output = runGitText(path, ['rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir'], [], { maxBuffer: MAX_GIT_BUFFER });
    const lines = output.trimEnd().split(/\r?\n/);
    if (lines.length !== 3) return;
    const [rawTop, rawGitDir, rawCommon] = lines;
    if (!isLocalPath(rawTop) || !isLocalPath(rawGitDir) || !isLocalPath(rawCommon)) return;
    const top = canonicalPath(rawTop);
    const gitDir = canonicalPath(rawGitDir);
    const common = canonicalPath(rawCommon);
    if (!isLocalPath(top) || top !== path || !isLocalPath(gitDir) || !isLocalPath(common)) return;
    return { top, gitDir, common, isLinkedWorktree: gitDir !== common };
  } catch {
    // Unavailable or non-local Git evidence cannot verify identity.
    return undefined;
  }
}

function gitShortBranch(root: unknown) {
  if (!isLocalPath(root)) return undefined;
  try {
    const raw = runGitText(root, ['symbolic-ref', '--quiet', '--short', 'HEAD'], [], { maxBuffer: MAX_GIT_BUFFER }).replace(/\r?\n$/, '');
    return raw || undefined;
  } catch {
    return undefined;
  }
}

const bindingSchema = z.object({
  id: z.string().min(1), attemptId: z.string().min(1), childThreadId: z.string().min(1),
  childRunId: z.string().min(1), coordinatorThreadId: z.string().min(1),
  kind: z.unknown().optional(), sliceRef: z.unknown().optional(),
});
const delegationSchema = z.object({ environmentId: z.unknown().optional(), threadId: z.unknown().optional() });
const taskSchema = z.object({ kind: z.unknown().optional(), childThreadId: z.unknown().optional() });
const threadSchema = z.object({
  threadId: z.unknown().optional(), environmentId: z.unknown().optional(), projectId: z.unknown().optional(), worktreePath: z.unknown().optional(),
  status: z.unknown().optional(), latestRunId: z.unknown().optional(), activeRunId: z.unknown().optional(),
  parentThreadId: z.unknown().optional(), relationshipToParent: z.unknown().optional(),
  delegatedFrom: z.unknown().optional(), pendingBackgroundTasks: z.unknown().optional(), blockedOnThreadWait: z.unknown().optional(),
});
const readSchema = z.object({
  thread: threadSchema, checkedAt: z.unknown().optional(), environmentId: z.unknown().optional(), recentRuns: z.unknown().optional(),
});
const runSchema = z.object({
  runId: z.unknown().optional(), status: z.unknown().optional(), completedAt: z.unknown().optional(), startedAt: z.unknown().optional(),
  requestedAt: z.unknown().optional(), model: z.unknown().optional(), executedModel: z.unknown().optional(),
});
const projectSchema = z.object({ id: z.unknown().optional(), environmentId: z.unknown().optional(), workspaceRoot: z.unknown().optional() });

type Binding = z.infer<typeof bindingSchema>;
type Thread = z.infer<typeof threadSchema>;
type Read = z.infer<typeof readSchema>;
type Run = z.infer<typeof runSchema>;
type Project = z.infer<typeof projectSchema>;
interface Identity { top: string; gitDir: string; common: string; isLinkedWorktree: boolean }
interface Evidence {
  environmentId: unknown;
  projects: unknown[];
  reads: unknown[];
  bindings: unknown[];
}
interface ObservedProject {
  reports?: SliceReport[];
  id: string;
  observedAt: number | null;
  assignmentsReadFailed?: boolean;
  attempts: Map<string, ObservedAttempt>;
}
interface Candidate {
  thread: Thread & { threadId: string };
  run: Run & { runId: string };
  info: Identity;
  observedAt: number;
  state: string;
  requestedAt: number;
}

function parseRows<T>(input: unknown, schema: z.ZodType<T>): T[] {
  return (arraySchema.safeParse(input).data ?? []).flatMap(value => {
    const parsed = schema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
}

function matchingRun(read: Read, runId: string): Run & { runId: string } | undefined {
  const matches = parseRows(read.recentRuns, runSchema).filter(row => row.runId === runId);
  const [match] = matches;
  return matches.length === 1 && match ? { ...match, runId } : undefined;
}

function sanitizeLabelPart(value: unknown, maxLength = 80) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || controlChars.test(trimmed)) return undefined;
  const clipped = trimmed.slice(0, maxLength).trimEnd();
  return clipped || undefined;
}

function sanitizeWorktreeLabel(top: string) {
  const name = basename(top);
  if (!name || name === '.' || name === '..' || /[\\/:]/.test(name)) return undefined;
  return sanitizeLabelPart(name, 80);
}

function synthesizeT3Title(info: Pick<Identity, 'top' | 'isLinkedWorktree'>, branchFor: (root: string) => string | undefined) {
  const branch = sanitizeLabelPart(branchFor(info.top), 80);
  if (branch) return `T3 \u00b7 ${branch}`;
  if (info.isLinkedWorktree) {
    const label = sanitizeWorktreeLabel(info.top);
    if (label) return `T3 \u00b7 ${label}`;
  }
  return 'T3 session';
}

/** A poll can verify activity but cannot supply a start time or a stored report. */
export function sampledSession(sessionKey: string, top: string, linked: boolean, branch?: string | null) {
  return {
    id: 't3-' + sessionKey.slice(0, 16), kind: 'session', source: 't3', sessionKey, harness: 'T3',
    ...(linked ? { worktreeKey: sha256(top) } : {}),
    title: synthesizeT3Title({ top, isLinkedWorktree: linked }, () => branch ?? undefined),
  };
}

function uniqueIndex<Item>(items: Item[], keyFor: (item: Item) => unknown) {
  const result = new Map<string, Item | undefined>();
  for (const item of items) {
    const key = keyFor(item);
    if (opaque(key)) result.set(key, result.has(key) ? undefined : item);
  }
  return result;
}

function isSameEnvironment(read: Read, project: Project | undefined, environmentId: unknown) {
  const { thread } = read;
  if (read.environmentId && read.environmentId !== environmentId) return false;
  if (thread.environmentId && thread.environmentId !== environmentId) return false;
  const delegation = delegationSchema.safeParse(thread.delegatedFrom).data;
  if (delegation?.environmentId && delegation.environmentId !== environmentId) return false;
  if (project?.environmentId && project.environmentId !== environmentId) return false;
  return true;
}

function isOwned(parent: Thread | undefined, child: Thread, environmentId: unknown) {
  if (!parent || parent.threadId === child.threadId) return false;
  const delegation = delegationSchema.safeParse(child.delegatedFrom).data;
  if (delegation?.environmentId && delegation.environmentId !== environmentId) return false;
  const source = delegation?.threadId;
  if ((source && source !== parent.threadId) || (child.parentThreadId && child.parentThreadId !== parent.threadId)
    || child.relationshipToParent === 'fork') return false;
  return source === parent.threadId
    || (child.parentThreadId === parent.threadId && child.relationshipToParent === 'subagent')
    || parseRows(parent.pendingBackgroundTasks, taskSchema).some(task =>
      task.kind === 'subagent' && task.childThreadId === child.threadId);
}

/** Discovery via a pending task never establishes a child relationship. */
export function explicitChildParent(child: Thread): string | undefined {
  const delegation = delegationSchema.safeParse(child.delegatedFrom).data;
  const declared = delegation?.threadId;
  const linked = child.parentThreadId;
  if ((child.delegatedFrom != null && !opaque(declared))
    || (linked != null && !opaque(linked))
    || (opaque(declared) && opaque(linked) && declared !== linked)
    || (child.relationshipToParent != null && child.relationshipToParent !== 'subagent')) return;
  const parent = opaque(declared) ? declared : child.relationshipToParent === 'subagent' && opaque(linked) ? linked : undefined;
  return parent !== child.threadId ? parent : undefined;
}

export function supervisesChild(parent: Thread | undefined, childId: string, listed = false): boolean {
  if (!parent || !opaque(parent.latestRunId)) return false;
  if (listed && parent.status === 'running' && parent.activeRunId === undefined) return true;
  if (parent.activeRunId === parent.latestRunId) return parent.status === 'running' || parent.status === 'waiting';
  if (parent.status !== 'waiting' || parent.activeRunId != null) return false;
  // A suspended coordinator can still supervise a separately confirmed child.
  return parent.blockedOnThreadWait === true || pendingSubagentIds(parent).includes(childId);
}

function pendingSubagentIds(thread: Thread) {
  const ids = [];
  for (const task of parseRows(thread.pendingBackgroundTasks, taskSchema)) {
    if (task.kind === 'subagent' && opaque(task.childThreadId) && task.childThreadId !== thread.threadId) {
      ids.push(task.childThreadId);
    }
  }
  return ids;
}

function runState(thread: Thread, run: Run, observedAt: number) {
  if (typeof run.status !== 'string' || thread.latestRunId !== run.runId || thread.status !== run.status) return;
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
  return undefined;
}

function analyzeT3Evidence(registry: Registry, input: Evidence, now: number, { includeUnbound }: { includeUnbound: boolean }) {
  const entries = registry.list();
  const evidence = readObservations(registry.store, entries, now);
  const projects = new Map<string, ObservedProject>(evidence.projects.map(project => [project.id, {
    ...project, attempts: new Map(project.assignments.map(record => [record.attemptId, record])),
  }]));
  const identities = new Map<unknown, Identity | undefined>();
  const branches = new Map<string, string | undefined>();
  function gitInfo(path: unknown) {
    if (!identities.has(path)) identities.set(path, gitIdentity(path));
    return identities.get(path);
  }
  function branchFor(top: string) {
    if (!branches.has(top)) branches.set(top, gitShortBranch(top));
    return branches.get(top);
  }
  const registered = uniqueIndex(entries, entry => gitInfo(entry.path)?.common);
  const environments = uniqueIndex(parseRows(input.projects, projectSchema), project => project.id);
  const reads = uniqueIndex(parseRows(input.reads, readSchema), read => read.thread.threadId);
  const fresh = (read: Read | undefined): read is Read & { checkedAt: number } =>
    read !== undefined && typeof read.checkedAt === 'number' && Number.isSafeInteger(read.checkedAt)
    && read.checkedAt > now - hour && read.checkedAt <= now;
  const projectOf = (thread: Thread) => typeof thread.projectId === 'string' ? environments.get(thread.projectId) : undefined;
  const threadProject = (thread: Thread) => thread.worktreePath == null ? projectOf(thread) : undefined;
  const threadGitInfo = (thread: Thread) => gitInfo(thread.worktreePath ?? projectOf(thread)?.workspaceRoot);
  const bindings = [...new Map(parseRows(input.bindings, bindingSchema).map(binding => [
    JSON.stringify([binding.id, binding.attemptId, binding.childThreadId,
      binding.childRunId, binding.coordinatorThreadId]), binding,
  ])).values()];
  const projectFor = (binding: Binding) => {
    const owner = reads.get(binding.coordinatorThreadId);
    const common = fresh(owner) ? threadGitInfo(owner.thread)?.common : undefined;
    return common === undefined ? undefined : registered.get(common);
  };
  const attemptKey = (binding: Binding) => {
    const project = projectFor(binding);
    return project ? JSON.stringify([project.id, binding.attemptId]) : undefined;
  };
  const byAttempt = uniqueIndex(bindings, attemptKey);
  const byChild = uniqueIndex(bindings, binding => binding.childThreadId);

  const boundRunKeys = new Set(bindings.map(binding => JSON.stringify([binding.childThreadId, binding.childRunId])));
  const boundAttemptIds = new Set(bindings.map(binding => t3AttemptId(binding.childThreadId, binding.childRunId)));
  const reconciledBoundChildrenByProject = new Map<string, Set<string>>();
  const activeBoundCoordinators = new Set();

  for (const binding of bindings) {
    const key = attemptKey(binding);
    if (key === undefined || byAttempt.get(key) !== binding || byChild.get(binding.childThreadId) !== binding) continue;
    const owner = reads.get(binding.coordinatorThreadId);
    const child = reads.get(binding.childThreadId);
    if (!fresh(owner) || !fresh(child) || !isOwned(owner.thread, child.thread, input.environmentId)) continue;
    if (!isSameEnvironment(owner, threadProject(owner.thread), input.environmentId)
      || !isSameEnvironment(child, threadProject(child.thread), input.environmentId)) continue;
    const ownerInfo = threadGitInfo(owner.thread);
    const childInfo = threadGitInfo(child.thread);
    const entry = projectFor(binding);
    if (!entry || !ownerInfo || childInfo?.common !== ownerInfo.common) continue;
    const run = matchingRun(child, binding.childRunId);
    if (!run) continue;
    const observedAt = child.checkedAt;
    const state = runState(child.thread, run, observedAt);
    const requestedAt = time(run.requestedAt);
    if (!state || !(requestedAt >= 0 && requestedAt <= observedAt)) continue;

    const project = projects.get(entry.id) ?? { id: entry.id, observedAt, attempts: new Map<string, ObservedAttempt>() };
    const previous = project.attempts.get(binding.attemptId);
    if (previous && previous.id !== binding.id) continue;
    const sessionKey = t3SessionKey(binding.childThreadId);
    const worktreeKey = childInfo.isLinkedWorktree ? sha256(childInfo.top) : undefined;
    const boundKind = previous?.kind ?? (binding.kind === 'review' ? 'review' : undefined);
    const confirmedChild = explicitChildParent(child.thread) === owner.thread.threadId && run.status === 'running'
      && supervisesChild(owner.thread, binding.childThreadId) && owner.checkedAt > now - 60_000 && observedAt > now - 60_000;
    let record;
    try {
      record = sanitizeAttempt({
        ...previous,
        id: binding.id,
        attemptId: binding.attemptId,
        t3AttemptId: t3AttemptId(binding.childThreadId, binding.childRunId),
        verifiedChild: confirmedChild ? sha256(t3AttemptId(binding.childThreadId, binding.childRunId)) : undefined,
        verifiedChildEnvironment: confirmedChild ? input.environmentId : undefined,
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
    project.observedAt = Math.max(project.observedAt ?? 0, observedAt);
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

  const unboundByProject = new Map<string, ObservedAttempt[]>();
  if (includeUnbound) {
    const candidatesByProject = new Map<string, Candidate[]>();
    for (const read of reads.values()) {
      if (!fresh(read)) continue;
      const thread = read.thread;
      if (!opaque(thread.threadId) || !opaque(thread.latestRunId)) continue;
      if (!isSameEnvironment(read, threadProject(thread), input.environmentId)) continue;
      const info = threadGitInfo(thread);
      if (!info) continue;
      const entry = registered.get(info.common);
      if (!entry) continue;
      if (boundRunKeys.has(JSON.stringify([thread.threadId, thread.latestRunId]))) continue;
      if (thread.status === 'waiting' && activeBoundCoordinators.has(thread.threadId)) continue;
      const run = matchingRun(read, thread.latestRunId);
      if (!run) continue;
      const observedAt = read.checkedAt;
      const state = runState(thread, run, observedAt);
      const requestedAt = time(run.requestedAt);
      if (!state || !(requestedAt >= 0 && requestedAt <= observedAt)) continue;
      let list = candidatesByProject.get(entry.id);
      if (!list) {
        list = [];
        candidatesByProject.set(entry.id, list);
      }
      list.push({ thread: { ...thread, threadId: thread.threadId }, run, info, observedAt, state, requestedAt });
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
      const batchMaxSeq = new Map<string, number>();
      const emitted = [];
      for (const item of candidates) {
        if (excluded.has(item.thread.threadId)) continue;
        const { thread, run, info, observedAt, state, requestedAt } = item;
        const id = t3SessionId(thread.threadId);
        const attemptId = t3AttemptId(thread.threadId, run.runId);
        const previous = project?.attempts.get(attemptId);
        if (previous && previous.id !== id) continue;

        let sequence;
        if (previous?.sequence !== undefined && Number.isSafeInteger(previous.sequence) && previous.sequence >= 0) {
          sequence = previous.sequence;
        } else {
          let maxSeq = batchMaxSeq.get(id) ?? 0;
          if (project) {
            for (const existing of project.attempts.values()) {
              if (existing.id === id && existing.sequence !== undefined && Number.isSafeInteger(existing.sequence) && existing.sequence > maxSeq) {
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
export function reconcileT3Observations(registry: Registry, value: unknown, now = Date.now(), options: { includeUnbound?: boolean } = {}) {
  const { version, projects: rawProjects, reads: rawReads, bindings: rawBindings, environmentId, includeUnbound: embedded } =
    recordSchema.safeParse(value).data ?? {};
  const projectsInput = arraySchema.safeParse(rawProjects).data;
  const reads = arraySchema.safeParse(rawReads).data;
  const bindings = arraySchema.safeParse(rawBindings).data;
  if (version !== 1 || !bindings || !projectsInput || !reads) throw new Error('Invalid T3 dashboard evidence.');
  const includeUnbound = options.includeUnbound === true || embedded === true;
  const { projects, unboundByProject, boundAttemptIds } = analyzeT3Evidence(registry,
    { projects: projectsInput, reads, bindings, environmentId }, now, { includeUnbound });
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
        const project = projects.get(projectId) ?? { id: projectId, observedAt: record.observedAt, attempts: new Map<string, ObservedAttempt>() };
        mergeAttempt(project.attempts, record);
        project.observedAt = Math.max(project.observedAt ?? 0, record.observedAt);
        projects.set(projectId, project);
      }
    }
  }

  return {
    version: 1,
    projects: [...projects.values()].map(({ id, observedAt, assignmentsReadFailed, attempts, reports }) => ({
      ...(reports ? { reports } : {}),
      id,
      observedAt,
      assignmentsComplete: false,
      ...(assignmentsReadFailed === true ? { assignmentsReadFailed } : {}),
      assignments: [...attempts.values()].sort((a, b) =>
        (a.firstObservedAt - b.firstObservedAt) || ((a.sequence ?? 0) - (b.sequence ?? 0))),
    })),
  };
}

/** Persist sanitized unbound T3 sessions to each affected project's deterministic T3 sessions run file. */
export function publishT3Sessions(registry: Registry, value: unknown, now = Date.now()) {
  const { version, projects: rawProjects, reads: rawReads, bindings: rawBindings, environmentId } =
    recordSchema.safeParse(value).data ?? {};
  const projects = arraySchema.safeParse(rawProjects).data;
  const reads = arraySchema.safeParse(rawReads).data;
  const bindings = arraySchema.safeParse(rawBindings).data;
  if (version !== 1 || !projects || !reads || (rawBindings !== undefined && !bindings)) {
    throw new Error('Invalid T3 dashboard evidence.');
  }
  const { entries, unboundByProject, boundAttemptIds } = analyzeT3Evidence(registry,
    { projects, reads, bindings: bindings ?? [], environmentId }, now, { includeUnbound: true });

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
