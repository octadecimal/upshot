import { z } from 'zod';
import { activityPlanSchema, activitySliceRef } from '../../shared/activity-report.ts';
import { sliceReportSchema, type SliceReport } from '../../shared/project.ts';
import { executionEnvironmentSchema } from '../../shared/values.ts';
import { randomUUID } from 'node:crypto';
import { constants, lstatSync, readdirSync, readFileSync, renameSync, rmSync, type Stats, unlinkSync, writeFileSync } from 'node:fs';
import { lstat, open, opendir } from 'node:fs/promises';
import { join } from 'node:path';
import { arraySchema, errorCode, recordSchema } from './input.ts';
import { privateDirectory, readLocalJson, type Registry, type RegistryEntry, writePrivate } from './registry.ts';

export const runIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const filePattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/;
export const tokenPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
export const sliceRefPattern = activitySliceRef;
export const t3AttemptPattern = /^t3-[a-f0-9]{24}$/;
export const ASSIGNMENT_FRESH_MS = 60 * 60_000;
const sha256Pattern = /^[a-f0-9]{64}$/;
const sessionSources = new Set(['t3', 'claude-hook', 'antigravity-hook', 'codex-hook']);
const controlChars = /[\x00-\x1f\x7f-\x9f]/;
export const assignmentStates = ['reserved', 'pending', 'started', 'completed', 'cancelled', 'failed'];
const terminal = (state: string) => assignmentStates.indexOf(state) >= 3;
const matches = (value: unknown, pattern: RegExp): value is string => typeof value === 'string' && pattern.test(value);
const isTime = (value: unknown, now: number): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= now;

/** A task's last checkpoint in one line. Only the 4.0 dashboard shows it, with the time of its report. */
export const MAX_NOTE_LENGTH = 120;

export const MILESTONE_KINDS = Object.freeze(['pr-opened', 'ci-green', 'pr-merged', 'plan-finished']);
const milestoneKinds = new Set(MILESTONE_KINDS);
export interface Milestone {
  kind: string;
  at: string;
  plan?: string;
  sliceRef?: string;
  prNumber?: number;
  label?: string;
}

export interface Attempt {
  id: string;
  attemptId: string;
  state: string;
  observedAt: number;
  kind?: 'plan' | 'review' | 'session';
  source?: string;
  sessionKey?: string;
  t3AttemptId?: string;
  verifiedChild?: string;
  verifiedChildEnvironment?: string;
  executionEnvironment?: string;
  planKey?: string;
  worktreeKey?: string;
  sequence?: number;
  modelId?: string;
  actualModelId?: string;
  harness?: string;
  sliceRef?: string;
  title?: string;
  subscription?: string;
  rationale?: string;
  note?: string;
  noteAt?: number;
  learning?: { summary: string; detail?: string };
  queuedAt?: number;
  startedAt?: number;
  endedAt?: number;
  prOpenedAt?: number;
  ciGreenAt?: number;
  poolIds?: string[];
}

export interface ObservedAttempt extends Attempt {
  firstObservedAt: number;
}

interface PublicationOptions {
  removeAttemptIds?: Iterable<unknown>;
  skipIfNoop?: boolean;
  defaultStartedAt?: boolean;
  validateEndedAfterStarted?: boolean;
  lockTimeoutMs?: number;
}

interface Publication {
  projectId: string;
  runId: string;
  observedAt: number;
  removed?: number;
  written?: boolean;
}

const planNamePattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const strictIsoPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/;

export function sanitizeOptionalEpochMs(value: unknown, now: number) {
  return isTime(value, now) ? value : undefined;
}

export function sanitizeMilestoneTimestamp(value: unknown, now: number) {
  if (typeof value === 'number') {
    return isTime(value, now) ? new Date(value).toISOString() : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = strictIsoPattern.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (calendarCheck.getUTCFullYear() !== year
    || calendarCheck.getUTCMonth() !== month - 1
    || calendarCheck.getUTCDate() !== day) {
    return null;
  }
  const zone = match[8];
  if (zone && zone !== 'Z') {
    const tzHour = Number(zone.slice(1, 3));
    const tzMinute = Number(zone.slice(4, 6));
    if (tzHour > 23 || tzMinute > 59) return null;
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms) || ms < 0 || ms > now) return null;
  return new Date(ms).toISOString();
}

export function sanitizeMilestoneLabel(value: unknown) {
  return printableField(value, 120);
}

/** Validate one optional overlay milestone entry against closed allowlists and clock bounds. */
export function sanitizeMilestone(input: unknown, now: number): Milestone | null {
  const record = recordSchema.safeParse(input).data;
  if (!record) return null;
  if (typeof record['kind'] !== 'string' || !milestoneKinds.has(record['kind'])) return null;
  const at = sanitizeMilestoneTimestamp(record['at'], now);
  if (at === null) return null;
  const out: Milestone = { kind: record['kind'], at };
  if (record['plan'] !== undefined && record['plan'] !== null) {
    if (typeof record['plan'] !== 'string' || !planNamePattern.test(record['plan']) || record['plan'].includes('..')) {
      return null;
    }
    out.plan = record['plan'];
  }
  if (record['sliceRef'] !== undefined && record['sliceRef'] !== null) {
    if (!matches(record['sliceRef'], sliceRefPattern)) return null;
    out.sliceRef = record['sliceRef'];
  }
  if (typeof record['prNumber'] === 'number' && Number.isSafeInteger(record['prNumber']) && record['prNumber'] > 0) {
    out.prNumber = record['prNumber'];
  }
  const label = sanitizeMilestoneLabel(record['label']);
  if (label !== undefined) {
    out.label = label;
  }
  return out;
}

export function sanitizeMilestones(records: unknown, now: number) {
  return (arraySchema.safeParse(records).data ?? []).map(record => sanitizeMilestone(record, now)).filter(record => record !== null);
}

const CARRY_FORWARD_FIELDS: readonly (keyof ObservedAttempt)[] = [
  'startedAt',
  'kind',
  'source',
  'sessionKey',
  't3AttemptId',
  'executionEnvironment',
  'planKey',
  'worktreeKey',
  'sliceRef',
  'title',
  'modelId',
  'actualModelId',
  'harness',
  'subscription',
  'rationale',
  'learning',
  'poolIds',
  'sequence',
  'note',
  'noteAt',
];

const STALE_LOCK_MS = 30_000;
const LOCK_TIMEOUT_MS = 10_000;
const SESSION_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSION_HISTORICAL = 200;

const sleepCell = new Int32Array(new SharedArrayBuffer(4));

function pauseMs(ms: number) {
  Atomics.wait(sleepCell, 0, 0, ms);
}

export function printableField(value: unknown, maxLength: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength || controlChars.test(value)) {
    return undefined;
  }
  return value;
}

export function compareAttempts(a: Partial<ObservedAttempt>, b: Partial<ObservedAttempt>) {
  const firstA = a.firstObservedAt ?? a.observedAt ?? 0;
  const firstB = b.firstObservedAt ?? b.observedAt ?? 0;
  if (firstA !== firstB) return firstA - firstB;
  const seqA = a.sequence !== undefined && Number.isSafeInteger(a.sequence) ? a.sequence : 0;
  const seqB = b.sequence !== undefined && Number.isSafeInteger(b.sequence) ? b.sequence : 0;
  if (seqA !== seqB) return seqA - seqB;
  const obsA = a.observedAt ?? 0;
  const obsB = b.observedAt ?? 0;
  if (obsA !== obsB) return obsA - obsB;
  return (a.attemptId ?? '').localeCompare((b.attemptId ?? ''));
}

export function sanitizeAttempt(input: unknown, observedAt: number, now: number): Attempt {
  const record = recordSchema.safeParse(input).data;
  if (!matches(record?.['id'], tokenPattern) || !matches(record['attemptId'], tokenPattern) || typeof record['state'] !== 'string' || !assignmentStates.includes(record['state'])) {
    throw new Error('Invalid dashboard assignment identity or state.');
  }
  const attempt: Attempt = { id: record['id'], attemptId: record['attemptId'], state: record['state'], observedAt };
  if (record['kind'] === 'plan' || record['kind'] === 'review' || record['kind'] === 'session') attempt.kind = record['kind'];
  if (attempt.kind === 'session' && typeof record['source'] === 'string' && sessionSources.has(record['source'])) {
    attempt.source = record['source'];
  }
  if (matches(record['t3AttemptId'], t3AttemptPattern)) attempt.t3AttemptId = record['t3AttemptId'];
  if (attempt.state === 'started' && matches(record['verifiedChild'], sha256Pattern)) {
    attempt.verifiedChild = record['verifiedChild'];
    const environment = executionEnvironmentSchema.safeParse(record['verifiedChildEnvironment']).data;
    if (environment !== undefined) attempt.verifiedChildEnvironment = environment;
  }
  if (matches(record['sessionKey'], sha256Pattern)) attempt.sessionKey = record['sessionKey'];
  if (matches(record['worktreeKey'], sha256Pattern)) attempt.worktreeKey = record['worktreeKey'];
  if (typeof record['sequence'] === 'number' && Number.isSafeInteger(record['sequence']) && record['sequence'] >= 0) attempt.sequence = record['sequence'];
  const modelFields: readonly ('modelId' | 'actualModelId' | 'harness')[] = ['modelId', 'actualModelId', 'harness'];
  for (const field of modelFields) {
    const value = record[field];
    if (matches(value, tokenPattern)) attempt[field] = value;
  }
  if (matches(record['sliceRef'], sliceRefPattern)) attempt.sliceRef = record['sliceRef'];
  if (record['executionEnvironment'] !== undefined) {
    const environment = executionEnvironmentSchema.safeParse(record['executionEnvironment']).data;
    if (attempt.kind === 'session' || environment === undefined) {
      throw new Error('Invalid dashboard executionEnvironment.');
    }
    attempt.executionEnvironment = environment;
  }
  if (record['planKey'] !== undefined) {
    const planKey = activityPlanSchema.safeParse(record['planKey']).data;
    if (attempt.kind !== 'plan' || record['sliceRef'] !== undefined || planKey === undefined) {
      throw new Error('Invalid dashboard planKey. Supply a plan key only for planning without a slice.');
    }
    attempt.planKey = planKey;
  }
  if (typeof record['title'] === 'string' && record['title'].length <= 160 && !/[\x00-\x1f\x7f]/.test(record['title'])) {
    attempt.title = record['title'];
  }
  const subscription = printableField(record['subscription'], 80);
  if (subscription !== undefined) attempt.subscription = subscription;
  const rationale = printableField(record['rationale'], 400);
  if (rationale !== undefined) attempt.rationale = rationale;
  const note = printableField(record['note'], MAX_NOTE_LENGTH);
  if (note !== undefined) {
    attempt.note = note;
    attempt.noteAt = isTime(record['noteAt'], observedAt) ? record['noteAt'] : observedAt;
  }
  const learning = recordSchema.safeParse(record['learning']).data;
  if (learning) {
    const summary = printableField(learning['summary'], 160);
    if (summary !== undefined) {
      const detail = printableField(learning['detail'], 400);
      attempt.learning = detail !== undefined ? { summary, detail } : { summary };
    }
  }
  const timeFields: readonly ('startedAt' | 'endedAt' | 'prOpenedAt' | 'ciGreenAt')[] = ['startedAt', 'endedAt', 'prOpenedAt', 'ciGreenAt'];
  for (const field of timeFields) {
    const ts = sanitizeOptionalEpochMs(record[field], now);
    if (ts !== undefined) attempt[field] = ts;
  }
  const poolIds = arraySchema.safeParse(record['poolIds']).data;
  if (poolIds) attempt.poolIds = poolIds.filter(id => matches(id, tokenPattern));
  const queuedAt = record['queuedAt'];
  if (isTime(queuedAt, observedAt)) attempt.queuedAt = queuedAt;
  else if (attempt.state === 'reserved' || attempt.state === 'pending') attempt.queuedAt = observedAt;
  return attempt;
}

function reportsOf(value: unknown, now: number) {
  if (value === undefined) return [];
  const reports = z.array(sliceReportSchema.strict()).parse(value);
  if (reports.some(report => !sliceRefPattern.test(report.sliceRef) || report.at > now)) {
    throw new Error('Invalid slice report.');
  }
  return reports;
}

function readRun(path: string, projectId: string, runId: string, now: number) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) {
    throw new Error('Unsafe dashboard observation file.');
  }
  return parseRun(readLocalJson(path), projectId, runId, now);
}

function parseRun(raw: unknown, projectId: string, runId: string, now: number) {
  const input = recordSchema.safeParse(raw).data;
  const records = arraySchema.safeParse(input?.['assignments']).data;
  if (input?.['version'] !== 1 || input['projectId'] !== projectId || input['runId'] !== runId
    || !isTime(input['observedAt'], now) || !records) {
    throw new Error('Invalid stored dashboard observation.');
  }
  const { observedAt } = input;
  const assignments = records.map(value => {
    const record = recordSchema.safeParse(value).data;
    if (!isTime(record?.['observedAt'], observedAt) || !isTime(record['firstObservedAt'], record['observedAt'])) {
      throw new Error('Invalid stored assignment time.');
    }
    const attempt = sanitizeAttempt(record, record['observedAt'], now);
    if (record['kind'] !== attempt.kind || record['sliceRef'] !== attempt.sliceRef || record['t3AttemptId'] !== attempt.t3AttemptId) {
      throw new Error('Invalid stored dashboard assignment binding.');
    }
    return { ...attempt, firstObservedAt: record['firstObservedAt'] };
  });
  if (new Set(assignments.map(record => record.attemptId)).size !== assignments.length) {
    throw new Error('Duplicate dashboard attempt in a run.');
  }
  return { runId, observedAt, assignments, reports: reportsOf(input['reports'], now) };
}

function earliestEpochMs(a: number | undefined, b: number | undefined) {
  const aOk = a !== undefined && Number.isSafeInteger(a) && a >= 0;
  const bOk = b !== undefined && Number.isSafeInteger(b) && b >= 0;
  if (aOk && bOk) return Math.min(a, b);
  if (aOk) return a;
  if (bOk) return b;
  return undefined;
}

export function mergeAttempt(attempts: Map<string, ObservedAttempt>, next: ObservedAttempt) {
  const previous = attempts.get(next.attemptId);
  if (!previous) {
    attempts.set(next.attemptId, next);
    return;
  }
  if (previous.id !== next.id) throw new Error('Dashboard attempt ID was reused for another task.');
  const advances = next.observedAt >= previous.observedAt
    && assignmentStates.indexOf(next.state) >= assignmentStates.indexOf(previous.state);
  const nextWins = !terminal(previous.state) && (terminal(next.state) || advances);
  const merged = nextWins ? { ...next } : { ...previous };
  if (nextWins) {
    function carry<Field extends keyof ObservedAttempt>(field: Field, value: ObservedAttempt[Field]) {
      if (merged[field] === undefined && value !== undefined && (field !== 'source' || merged.kind === 'session')) {
        merged[field] = value;
      }
    }
    for (const field of CARRY_FORWARD_FIELDS) carry(field, previous[field]);
  }
  const queuedAt = earliestEpochMs(previous.queuedAt, next.queuedAt);
  if (queuedAt !== undefined && queuedAt <= merged.observedAt) merged.queuedAt = queuedAt;
  merged.firstObservedAt = Math.min(previous.firstObservedAt, next.firstObservedAt);
  const milestoneFields: readonly ('prOpenedAt' | 'ciGreenAt')[] = ['prOpenedAt', 'ciGreenAt'];
  for (const field of milestoneFields) {
    const preserved = earliestEpochMs(previous[field], next[field]);
    if (preserved !== undefined) merged[field] = preserved;
  }
  attempts.set(next.attemptId, merged);
}

function withRunLock<Result>(lockPath: string, fn: () => Result, lockTimeoutMs = LOCK_TIMEOUT_MS): Result {
  const timeoutMs = Number.isFinite(lockTimeoutMs) && lockTimeoutMs >= 0 ? lockTimeoutMs : LOCK_TIMEOUT_MS;
  const lockPayload = JSON.stringify({ pid: process.pid, token: randomUUID() });
  const lockDeadline = Date.now() + timeoutMs;
  for (let attempt = 0; ; attempt += 1) {
    try {
      writeFileSync(lockPath, lockPayload, { flag: 'wx', mode: 0o600 });
      break;
    } catch (error) {
      const retryable = errorCode(error) === 'EEXIST'
        || (process.platform === 'win32' && (errorCode(error) === 'EPERM' || errorCode(error) === 'EBUSY'));
      if (!retryable) throw error;
      const stat = lstatSync(lockPath, { throwIfNoEntry: false });
      if (stat && stat.nlink !== 0) {
        if (!stat.isFile() || stat.nlink > 1
          || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) {
          throw new Error('Unsafe dashboard observation lockfile.');
        }
        if (Date.now() - stat.mtimeMs >= STALE_LOCK_MS) {
          const stalePath = lockPath + '.' + randomUUID() + '.stale';
          try {
            renameSync(lockPath, stalePath);
          } catch {
            // Another waiter already reclaimed or released the lock.
          } finally {
            rmSync(stalePath, { force: true });
          }
          continue;
        }
      }
      const remaining = lockDeadline - Date.now();
      if (remaining <= 0) {
        throw new Error('Timed out waiting for dashboard observation lock.');
      }
      const delay = Math.min(remaining, Math.min(50, 5 * (attempt + 1)) + (attempt % 7));
      pauseMs(delay);
    }
  }
  try {
    return fn();
  } finally {
    try {
      const current = readFileSync(lockPath, 'utf8');
      if (current === lockPayload) {
        for (let attempt = 0; ; attempt += 1) {
          try {
            unlinkSync(lockPath);
            break;
          } catch (error) {
            if (errorCode(error) === 'ENOENT') break;
            const transient = process.platform === 'win32' && (errorCode(error) === 'EPERM' || errorCode(error) === 'EBUSY');
            if (!transient || attempt >= 4) break;
            pauseMs(10 * (2 ** attempt));
          }
        }
      }
    } catch {
      // Lock was already removed or replaced after expiry.
    }

  }
}

function boundSessionAttempts(attemptList: ObservedAttempt[], now: number) {
  if (attemptList.length === 0 || !attemptList.every(record => record.kind === 'session')) {
    return attemptList;
  }
  const sorted = [...attemptList].sort(compareAttempts);
  const latestById = new Map<string, ObservedAttempt>();
  for (const record of sorted) {
    latestById.set(record.id, record);
  }
  const cutoff = now - SESSION_RETENTION_MS;
  const live = [];
  const historical = [];
  for (const record of sorted) {
    const isLatestForId = latestById.get(record.id) === record;
    const isLive = isLatestForId && !terminal(record.state) && record.observedAt >= cutoff;
    if (isLive) live.push(record);
    else historical.push(record);
  }
  const keptHistorical = historical.length > MAX_SESSION_HISTORICAL
    ? [...historical].sort((a, b) => (a.observedAt - b.observedAt) || compareAttempts(a, b)).slice(-MAX_SESSION_HISTORICAL)
    : historical;
  return [...live, ...keptHistorical].sort(compareAttempts);
}

function projectDirectory(store: string, projectId: string, create = false) {
  const root = privateDirectory(store, create);
  const observations = root && privateDirectory(join(root, 'observations'), create);
  return observations && privateDirectory(join(observations, projectId), create);
}

export function publishObservation(registry: Registry, value: unknown, now = Date.now(), options: PublicationOptions | null = {}): Publication {
  const input = recordSchema.safeParse(value).data;
  const records = arraySchema.safeParse(input?.['assignments']).data;
  if (input?.['version'] !== 1 || !matches(input['runId'], runIdPattern) || !isTime(input['observedAt'], now)
    || !records) {
    throw new Error('Invalid dashboard publication.');
  }
  const project = registry.list().find(entry => entry.id === input['projectId']);
  if (!project) throw new Error('Dashboard publication requires a registered project ID.');
  const { runId, observedAt: publicationAt } = input;
  const reports = reportsOf(input['reports'], publicationAt);
  const updates = records.map(value => {
    const record = recordSchema.safeParse(value).data;
    if (!record) {
      throw new Error('Invalid dashboard assignment identity or state.');
    }
    const recordObservedAt = record['observedAt'] === undefined ? publicationAt : record['observedAt'];
    if (!isTime(recordObservedAt, publicationAt)) {
      throw new Error('Invalid dashboard assignment time.');
    }
    const recordFirstObservedAt = record['firstObservedAt'] === undefined ? recordObservedAt : record['firstObservedAt'];
    if (!isTime(recordFirstObservedAt, recordObservedAt)) {
      throw new Error('Invalid dashboard assignment time.');
    }
    if (record['t3AttemptId'] !== undefined && !matches(record['t3AttemptId'], t3AttemptPattern)) {
      throw new Error('Invalid dashboard t3AttemptId.');
    }
    if (record['verifiedChild'] !== undefined && !(record['state'] === 'started' && matches(record['verifiedChild'], sha256Pattern))) {
      throw new Error('Invalid dashboard verifiedChild. Supply an opaque digest for a confirmed running child.');
    }
    return { ...sanitizeAttempt(record, recordObservedAt, now), firstObservedAt: recordFirstObservedAt };
  });
  const config = options ?? {};
  const removeIds = config.removeAttemptIds
    ? [...new Set([...config.removeAttemptIds].filter(id => matches(id, tokenPattern)))]
    : [];
  const skipIfNoop = config.skipIfNoop === true;
  const defaultStartedAt = config.defaultStartedAt === true;
  const validateEndedAfterStarted = config.validateEndedAfterStarted === true;
  const lockTimeoutMs = config.lockTimeoutMs;
  const dir = projectDirectory(registry.store, project.id, true);
  if (dir === null) throw new Error('Unsafe dashboard directory.');
  const path = join(dir, runId + '.json');
  const lockPath = join(dir, runId + '.lock');
  return withRunLock(lockPath, () => {
    const previous = readRun(path, project.id, runId, now);
    const attempts = new Map(previous?.assignments.map(record => [record.attemptId, record]));
    let removed = 0;
    const isSessionOnly = (!previous || previous.assignments.every(record => record.kind === 'session'))
      && updates.every(record => record.kind === 'session');
    if (removeIds.length > 0 && isSessionOnly) {
      for (const attemptId of removeIds) {
        if (attempts.delete(attemptId)) removed += 1;
      }
    }
    if (skipIfNoop && updates.length === 0 && removed === 0) {
      return {
        projectId: project.id,
        runId,
        observedAt: previous?.observedAt ?? publicationAt,
        removed: 0,
        written: false,
      };
    }
    for (const update of updates) {
      const before = attempts.get(update.attemptId);
      if (before) {
        const identity = ['executionEnvironment', 't3AttemptId', 'sliceRef', 'planKey'] as const;
        if ((before.kind === 'session' && update.kind !== 'session')
          || (update.kind !== undefined && update.kind !== before.kind)
          || identity.some(field => before[field] !== undefined && update[field] !== undefined && before[field] !== update[field])
          || (before.planKey !== undefined && update.sliceRef !== undefined)
          || (before.sliceRef !== undefined && update.planKey !== undefined)) {
          throw new Error('Conflicting dashboard assignment identity. Publish a new attempt for new work.');
        }
      }
      if (update.kind !== 'session' && update.t3AttemptId !== undefined && [...attempts.values()].some(existing =>
        existing.kind !== 'session' && existing.attemptId !== update.attemptId && existing.t3AttemptId === update.t3AttemptId)) {
        throw new Error('A dashboard T3 run already belongs to another attempt.');
      }
      mergeAttempt(attempts, update);
      let merged = attempts.get(update.attemptId);
      if (defaultStartedAt && merged?.state === 'started' && merged.startedAt === undefined) {
        merged = { ...merged, startedAt: update.observedAt };
        attempts.set(update.attemptId, merged);
      }
      if (validateEndedAfterStarted) {
        const effectiveStart = merged?.startedAt;
        const effectiveEnd = update.endedAt ?? merged?.endedAt;
        if (effectiveStart !== undefined && effectiveEnd !== undefined && effectiveEnd < effectiveStart) {
          throw new Error('Invalid --ended-at: cannot be earlier than startedAt.');
        }
      }
    }
    // A coordinator transition is independent of the worker clock.
    const reportOnly = reports.length > 0 && updates.length === 0;
    const observedAt = reportOnly ? previous?.observedAt ?? 0 : Math.max(publicationAt, previous?.observedAt ?? 0);
    const history = previous?.reports ?? [];
    for (const report of reports) {
      if (!history.some(old => old.sliceRef === report.sliceRef && old.at === report.at && old.state === report.state)) history.push(report);
    }
    const assignments = boundSessionAttempts([...attempts.values()], now);
    writePrivate(path, JSON.stringify({
      version: 1, projectId: project.id, runId, observedAt, assignments, ...(history.length ? { reports: history } : {}),
    }));
    const result: Publication = { projectId: project.id, runId, observedAt: reportOnly ? publicationAt : observedAt };
    if (config.removeAttemptIds || skipIfNoop) {
      result.removed = removed;
      result.written = true;
    }
    return result;
  }, lockTimeoutMs);
}

export function readObservationRuns(store: string, projectId: string, now: number) {
  const runs: NonNullable<ReturnType<typeof readRun>>[] = [];
  let directory: string;
  let names: string[];
  try {
    const path = projectDirectory(store, projectId);
    if (path === null) return { runs, assignmentsReadFailed: false };
    directory = path;
    names = readdirSync(directory).sort();
  } catch {
    return { runs, assignmentsReadFailed: true };
  }
  let assignmentsReadFailed = false;
  for (const name of names) {
    // Publication may briefly leave a lock, reclaimed lock or pending write beside its report.
    const [runId, lock, reclaimId, extension] = name.split('.');
    const reclaimedLock = runId !== undefined && runIdPattern.test(runId) && lock === 'lock'
      && reclaimId !== undefined && runIdPattern.test(reclaimId) && extension === 'stale' && name === `${runId}.lock.${reclaimId}.stale`;
    if (name.endsWith('.lock') || name.endsWith('.tmp') || reclaimedLock) continue;
    try {
      const run = filePattern.test(name) ? readRun(join(directory, name), projectId, name.slice(0, -5), now) : undefined;
      if (run) runs.push(run);
      else assignmentsReadFailed = true;
    } catch {
      assignmentsReadFailed = true;
    }
  }
  return { runs, assignmentsReadFailed };
}

const HISTORY_DIRECTORY_LIMIT = 16_384;
const HISTORY_RUN_LIMIT = 1024;
const HISTORY_STAT_BATCH = 32;
const HISTORY_READ_BYTES = 4 * 1024 * 1024;
const HISTORY_FILE_BYTES = 512 * 1024;

/** Inventory and read a bounded amount of local evidence without blocking the live report lane. */
export async function readHistoryRuns(store: string, projectId: string, now: number, signal: AbortSignal) {
  const runs: ReturnType<typeof parseRun>[] = [];
  let missing = 0;
  let rejected = 0;
  let bytes = 0;
  const path = projectDirectory(store, projectId);
  if (path === null) {
    for (const parent of [store, join(store, 'observations'), join(store, 'observations', projectId)]) {
      if (!lstatSync(parent, { throwIfNoEntry: false })) return { runs, missing, rejected };
      if (!privateDirectory(parent)) throw new Error('Unsafe local history directory.');
    }
    throw new Error('Local history directory changed during the read.');
  }
  const dir = await opendir(path);
  const candidates: { name: string; info: Stats }[] = [];
  const pending: string[] = [];
  async function inspect(directory: string) {
    signal.throwIfAborted();
    const inspected = await Promise.all(pending.splice(0).map(async name => ({ name, info: await lstat(join(directory, name)) })));
    for (const candidate of inspected) {
      const { info } = candidate;
      if (!info.isFile() || info.nlink !== 1 || (process.platform !== 'win32' && (info.mode & 0o077) !== 0)) rejected++;
      else candidates.push(candidate);
    }
  }
  let entries = 0;
  for await (const entry of dir) {
    signal.throwIfAborted();
    if (++entries > HISTORY_DIRECTORY_LIMIT) { missing++; break; }
    if (!filePattern.test(entry.name)) continue;
    pending.push(entry.name);
    if (pending.length === HISTORY_STAT_BATCH) await inspect(path);
  }
  if (pending.length) await inspect(path);
  // Prefer recently written runs. Evidence age still comes from the validated clocks inside each run.
  candidates.sort((a, b) => b.info.mtimeMs - a.info.mtimeMs || a.name.localeCompare(b.name));
  let reads = 0;
  for (const { name, info: before } of candidates) {
    signal.throwIfAborted();
    if (before.size > HISTORY_FILE_BYTES) { missing++; continue; }
    if (reads >= HISTORY_RUN_LIMIT || bytes + before.size + 1 > HISTORY_READ_BYTES) { missing++; continue; }
    reads++;
    const file = join(path, name);
    const handle = await open(file, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NOFOLLOW));
    try {
      const stat = await handle.stat();
      if (stat.dev !== before.dev || stat.ino !== before.ino || !stat.isFile() || stat.nlink !== 1
        || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) {
        rejected++;
        continue;
      }
      const buffer = Buffer.alloc(before.size + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      bytes += buffer.length;
      if (bytesRead !== before.size) throw new Error('Local observation changed during the history read.');
      try {
        const raw: unknown = JSON.parse(buffer.toString('utf8', 0, bytesRead));
        runs.push(parseRun(raw, projectId, name.slice(0, -5), now));
      } catch { rejected++; }
    } finally { await handle.close(); }
  }
  return { runs, missing, rejected };
}

function readProject(store: string, projectId: string, now: number) {
  const evidence = readObservationRuns(store, projectId, now);
  let { assignmentsReadFailed } = evidence;
  const attempts = new Map<string, ObservedAttempt>();
  const histories = new Map<string, SliceReport[][]>();
  let observedAt: number | null = null;
  for (const run of evidence.runs) {
    if (run.assignments.some(({ attemptId, id }) => (attempts.get(attemptId)?.id ?? id) !== id)) {
      assignmentsReadFailed = true;
      continue;
    }
    for (const record of run.assignments) mergeAttempt(attempts, record);
    for (const [ref, events] of Map.groupBy(run.reports, report => report.sliceRef)) {
      histories.set(ref, [...histories.get(ref) ?? [], events.sort((a, b) => a.at - b.at)]);
    }
    observedAt = Math.max(observedAt ?? 0, run.observedAt);
  }
  if (observedAt === null && !assignmentsReadFailed) return undefined;
  const assignments = [...attempts.values()].sort(compareAttempts);
  // Each run owns the slice from its first report until another run takes over.
  const reports = [...histories.values()].flatMap(runs => {
    runs.sort((a, b) => (a[0]?.at ?? 0) - (b[0]?.at ?? 0));
    return runs.flatMap((events, i) => events.filter(event => event.at < (runs[i + 1]?.[0]?.at ?? Infinity)));
  });
  // A run that has only coordinator reports has no assignment observation time.
  if (observedAt === 0 && assignments.length === 0) observedAt = null;
  return { id: projectId, observedAt, assignments, assignmentsComplete: false, assignmentsReadFailed, ...(reports.length ? { reports } : {}) };
}

export function readObservations(store: string, entries: readonly Pick<RegistryEntry, 'id'>[], now: number) {
  return { version: 1, projects: entries.map(entry => readProject(store, entry.id, now)).filter(project => project !== undefined) };
}
