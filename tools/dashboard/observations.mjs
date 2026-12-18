import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { privateDirectory, readLocalJson, writePrivate } from './registry.mjs';

const runIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const filePattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/;
const token = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
export const sliceRefPattern = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*$/;
const controlChars = /[\x00-\x1f\x7f-\x9f]/;
const states = ['reserved', 'pending', 'started', 'completed', 'cancelled', 'failed'];
const terminal = state => states.indexOf(state) >= 3;
const matches = (value, pattern) => typeof value === 'string' && pattern.test(value);
const isTime = (value, now) => Number.isSafeInteger(value) && value >= 0 && value <= now;

function printableField(value, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength || controlChars.test(value)) {
    return undefined;
  }
  return value;
}

export function sanitizeAttempt(record, observedAt, now) {
  if (!matches(record?.id, token) || !matches(record.attemptId, token) || !states.includes(record.state)) {
    throw new Error('Invalid dashboard assignment identity or state.');
  }
  const attempt = { id: record.id, attemptId: record.attemptId, state: record.state, observedAt };
  if (record.kind === 'review') attempt.kind = 'review';
  for (const field of ['modelId', 'actualModelId', 'harness']) {
    if (matches(record[field], token)) attempt[field] = record[field];
  }
  if (matches(record.sliceRef, sliceRefPattern)) attempt.sliceRef = record.sliceRef;
  if (typeof record.title === 'string' && record.title.length <= 160 && !/[\x00-\x1f\x7f]/.test(record.title)) {
    attempt.title = record.title;
  }
  const subscription = printableField(record.subscription, 80);
  if (subscription !== undefined) attempt.subscription = subscription;
  const rationale = printableField(record.rationale, 400);
  if (rationale !== undefined) attempt.rationale = rationale;
  if (record.learning && typeof record.learning === 'object' && !Array.isArray(record.learning)) {
    const summary = printableField(record.learning.summary, 160);
    if (summary !== undefined) {
      const detail = printableField(record.learning.detail, 400);
      attempt.learning = detail !== undefined ? { summary, detail } : { summary };
    }
  }
  for (const field of ['startedAt', 'endedAt']) {
    if (isTime(record[field], now)) attempt[field] = record[field];
  }
  if (Array.isArray(record.poolIds)) attempt.poolIds = record.poolIds.filter(id => matches(id, token));
  return attempt;
}

function readRun(path, projectId, runId, now) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) {
    throw new Error('Unsafe dashboard observation file.');
  }
  const input = readLocalJson(path);
  if (input?.version !== 1 || input.projectId !== projectId || input.runId !== runId
    || !isTime(input.observedAt, now) || !Array.isArray(input.assignments)) {
    throw new Error('Invalid stored dashboard observation.');
  }
  const assignments = input.assignments.map(record => {
    if (!isTime(record?.observedAt, input.observedAt) || !isTime(record.firstObservedAt, record.observedAt)) {
      throw new Error('Invalid stored assignment time.');
    }
    return { ...sanitizeAttempt(record, record.observedAt, now), firstObservedAt: record.firstObservedAt };
  });
  return { observedAt: input.observedAt, assignments };
}

export function mergeAttempt(attempts, next) {
  const previous = attempts.get(next.attemptId);
  if (!previous) {
    attempts.set(next.attemptId, next);
    return;
  }
  if (previous.id !== next.id) throw new Error('Dashboard attempt ID was reused for another task.');
  const advances = next.observedAt >= previous.observedAt && states.indexOf(next.state) >= states.indexOf(previous.state);
  const selected = terminal(previous.state) ? previous : terminal(next.state) || advances ? next : previous;
  attempts.set(next.attemptId, {
    ...selected, firstObservedAt: Math.min(previous.firstObservedAt, next.firstObservedAt),
  });
}

function projectDirectory(store, projectId, create = false) {
  const root = privateDirectory(store, create);
  const observations = root && privateDirectory(join(root, 'observations'), create);
  return observations && privateDirectory(join(observations, projectId), create);
}

export function publishObservation(registry, input, now) {
  if (input?.version !== 1 || !matches(input.runId, runIdPattern) || !isTime(input.observedAt, now)
    || !Array.isArray(input.assignments)) {
    throw new Error('Invalid dashboard publication.');
  }
  const project = registry.list().find(entry => entry.id === input.projectId);
  if (!project) throw new Error('Dashboard publication requires a registered project ID.');
  const updates = input.assignments.map(record => sanitizeAttempt(record, input.observedAt, now));
  const path = join(projectDirectory(registry.store, project.id, true), input.runId + '.json');
  const previous = readRun(path, project.id, input.runId, now);
  const attempts = new Map(previous?.assignments.map(record => [record.attemptId, record]));
  for (const update of updates) mergeAttempt(attempts, { ...update, firstObservedAt: update.observedAt });
  const observedAt = Math.max(input.observedAt, previous?.observedAt ?? 0);
  writePrivate(path, JSON.stringify({
    version: 1, projectId: project.id, runId: input.runId, observedAt, assignments: [...attempts.values()],
  }));
  return { projectId: project.id, runId: input.runId, observedAt };
}

function readProject(store, projectId, now) {
  const directory = projectDirectory(store, projectId);
  if (!directory) return undefined;
  const attempts = new Map();
  let observedAt;
  for (const name of readdirSync(directory).filter(name => filePattern.test(name)).sort()) {
    try {
      const run = readRun(join(directory, name), projectId, name.slice(0, -5), now);
      if (!run) continue;
      if (run.assignments.some(record => attempts.has(record.attemptId)
        && attempts.get(record.attemptId).id !== record.id)) continue;
      for (const record of run.assignments) mergeAttempt(attempts, record);
      observedAt = Math.max(observedAt ?? 0, run.observedAt);
    } catch {
      // A missing, unreadable or incompatible run cannot verify activity.
    }
  }
  if (observedAt === undefined) return undefined;
  const assignments = [...attempts.values()].sort((a, b) => a.firstObservedAt - b.firstObservedAt);
  return { id: projectId, observedAt, assignments, assignmentsComplete: false };
}

export function readObservations(store, entries, now) {
  return { version: 1, projects: entries.map(entry => readProject(store, entry.id, now)).filter(Boolean) };
}
