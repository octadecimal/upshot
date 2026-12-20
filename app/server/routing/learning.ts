import { lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { z } from 'zod';

const recordSchema = z.custom<Record<string, unknown>>(value => value !== null && typeof value === 'object');
const resultSchema = z.enum(['accepted', 'rejected', 'cancelled', 'infrastructure-failure']);
const confidenceSchema = z.enum(['low', 'medium', 'high']);
const storedOutcomeSchema = z.string();

interface WorkClass { role?: unknown; taskClass?: unknown; difficulty?: unknown }
type Outcome = ReturnType<typeof outcomeRecord>;

const MIN_SAMPLES = 10;
const Z_95 = 1.96;
const APPLICATION_ID = 0x5550534c; // UPSL

const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/;
export const EFFORT_SUFFIXES = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const OPEN_STATES = new Set(['reserved', 'pending', 'started']);

function identifier(value: unknown, field: string) {
  if (typeof value !== 'string' || !IDENTIFIER.test(value)) {
    throw new TypeError(`Expected an opaque identifier for ${field}`);
  }
  return value;
}

/** The provider-qualified revision for a dispatched model, or null when it is not a safe identifier. */
export function modelRevision({ modelProvider, modelId }: { modelProvider?: unknown; modelId?: unknown } = {}) {
  if (typeof modelProvider !== 'string' || typeof modelId !== 'string') return null;
  const revision = `${modelProvider}:${modelId}`;
  return IDENTIFIER.test(revision) ? revision : null;
}

function withoutEffort(id: string) {
  const suffix = EFFORT_SUFFIXES.find((value) => id.endsWith(`-${value}`));
  return suffix ? id.slice(0, -(suffix.length + 1)) : id;
}

/** True when the executed model is the dispatched model, ignoring one trailing effort suffix on either. */
export function sameDispatchedModel(dispatchedModelId: unknown, executedModelId: unknown) {
  return typeof dispatchedModelId === 'string' && typeof executedModelId === 'string'
    && withoutEffort(dispatchedModelId) === withoutEffort(executedModelId);
}

function count(value: unknown, field: string, minimum = 0) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum) {
    throw new TypeError(`Expected an integer of at least ${String(minimum)} for ${field}`);
  }
  return value;
}

function workClass({ role, taskClass, difficulty }: WorkClass) {
  return {
    role: identifier(role, 'role'),
    taskClass: identifier(taskClass, 'taskClass'),
    difficulty: identifier(difficulty, 'difficulty'),
  };
}

function measuredUsage(input: unknown) {
  if (input === null) {
    throw new TypeError("Cannot destructure property 'amount' of 'object null' as it is null.");
  }
  const record = recordSchema.safeParse(input);
  if (!record.success) throw new TypeError('Expected nonnegative measured usage and a confidence level');
  const { amount, unit, confidence } = record.data;
  const level = confidenceSchema.safeParse(confidence);
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || !level.success) {
    throw new TypeError('Expected nonnegative measured usage and a confidence level');
  }
  return { amount, unit: identifier(unit, 'usage.unit'), confidence: level.data };
}

function outcomeRecord(input: unknown) {
  if (input == null) {
    throw new TypeError(`Cannot destructure property 'result' of 'input' as it is ${String(input)}.`);
  }
  const record = recordSchema.safeParse(input);
  if (!record.success) throw new TypeError('Expected a terminal task result');
  const { result: rawResult, elapsedMs, usage } = record.data;
  const parsed = resultSchema.safeParse(rawResult);
  if (!parsed.success) throw new TypeError('Expected a terminal task result');
  const result = parsed.data;
  const attemptedWork = result === 'accepted' || result === 'rejected';
  const attempts = count(record.data['attempts'], 'attempts', attemptedWork ? 1 : 0);
  const rework = count(record.data['rework'], 'rework');
  const entry = {
    ...workClass(record.data),
    projectId: identifier(record.data['projectId'], 'projectId'),
    taskId: identifier(record.data['taskId'], 'taskId'),
    modelRevision: identifier(record.data['modelRevision'], 'modelRevision'),
    result,
    attempts,
    rework,
    firstPassAccepted: result === 'accepted' && attempts === 1 && rework === 0,
  };
  return {
    ...entry,
    ...(elapsedMs === undefined ? {} : { elapsedMs: count(elapsedMs, 'elapsedMs') }),
    ...(usage === undefined ? {} : { usage: measuredUsage(usage) }),
  };
}

function enabled(db: DatabaseSync) {
  return db.prepare('SELECT enabled FROM settings WHERE id = 1').get()?.['enabled'] === 1;
}

function outcomes(db: DatabaseSync) {
  return db.prepare('SELECT outcome FROM outcomes ORDER BY project, task').all()
    .map(({ outcome }) => outcomeRecord(JSON.parse(storedOutcomeSchema.parse(outcome))));
}

function interval95(successes: number, samples: number) {
  if (samples === 0) return null;
  const rate = successes / samples;
  const variance = (Z_95 * Z_95) / samples;
  const center = rate + variance / 2;
  const margin = Z_95 * Math.sqrt((rate * (1 - rate) + variance / 4) / samples);
  return {
    lower: Math.max(0, (center - margin) / (1 + variance)),
    upper: Math.min(1, (center + margin) / (1 + variance)),
  };
}

function comparison(history: readonly Outcome[], request: WorkClass & { modelRevisions?: unknown }) {
  const { role, taskClass, difficulty } = workClass(request);
  const { modelRevisions } = request;
  if (!Array.isArray(modelRevisions)) throw new TypeError('Expected a list of model revisions');
  const candidates = new Map(modelRevisions.map((value) => {
    const modelRevision = identifier(value, 'modelRevision');
    return [modelRevision, {
      modelRevision, samples: 0, firstPassAccepted: 0, cancellations: 0, infrastructureFailures: 0,
    }];
  }));
  for (const entry of history) {
    const candidate = candidates.get(entry.modelRevision);
    if (!candidate || entry.role !== role || entry.taskClass !== taskClass || entry.difficulty !== difficulty) {
      continue;
    }
    if (entry.result === 'cancelled') candidate.cancellations += 1;
    else if (entry.result === 'infrastructure-failure') candidate.infrastructureFailures += 1;
    else {
      candidate.samples += 1;
      if (entry.firstPassAccepted) candidate.firstPassAccepted += 1;
    }
  }
  const statistics = [...candidates.values()].map((candidate) => ({
    ...candidate,
    interval: interval95(candidate.firstPassAccepted, candidate.samples),
  }));
  const undecided = { preferredModelRevision: null, candidates: statistics };
  if (statistics.length < 2) return { ...undecided, reason: 'fewer-than-two-candidates' };
  if (statistics.some(({ samples }) => samples < MIN_SAMPLES)) {
    return { ...undecided, reason: 'insufficient-samples' };
  }
  const preferred = statistics.find((candidate) => statistics.every((other) =>
    candidate === other || (candidate.interval?.lower ?? -Infinity) > (other.interval?.upper ?? Infinity)));
  if (!preferred) return { ...undecided, reason: 'overlapping-intervals' };
  return { ...undecided, preferredModelRevision: preferred.modelRevision, reason: 'higher-first-pass-acceptance' };
}

function fileState(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

function rejectLinkedFile(path: string) {
  const state = fileState(path);
  if (state && (!state.isFile() || state.nlink !== 1)) throw new Error('Unsafe learning database path');
  return state;
}

function ensureSchema(db: DatabaseSync, create: boolean) {
  const version = db.prepare('PRAGMA user_version').get()?.['user_version'];
  const applicationId = db.prepare('PRAGMA application_id').get()?.['application_id'];
  if (applicationId === APPLICATION_ID && version === 1) return;
  const existing = db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get();
  if (!create || applicationId !== 0 || version !== 0 || existing) {
    throw new Error('Unsupported learning database schema');
  }
  db.exec(`
    CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL);
    INSERT INTO settings VALUES (1, 0);
    CREATE TABLE outcomes (
      project TEXT NOT NULL,
      task TEXT NOT NULL,
      outcome TEXT NOT NULL,
      PRIMARY KEY (project, task)
    ) WITHOUT ROWID;
    PRAGMA application_id = ${String(APPLICATION_ID)};
    PRAGMA user_version = 1;
  `);
}

/**
 * Open the learner under the current user home, or a trusted home supplied by
 * the caller. Model revisions are stable, provider-qualified revision IDs.
 * Supply one attributable terminal outcome per opaque project/task pair,
 * with the total attempt count and the number of rework rounds. Missing
 * time and measured usage stay absent.
 *
 * Compare already-eligible revisions within one exact role, task class and
 * difficulty. At least ten accepted or rejected tasks per revision and
 * nonoverlapping 95% Wilson intervals are needed to recommend a revision.
 * Cancellations and infrastructure failures remain visible in the counts.
 *
 * Nothing is stored until the user chooses: setEnabled(true) opts in, and
 * setEnabled(false) records an opt-out. settle() turns a task's assignment
 * attempts into one outcome, skipping work it cannot attribute to a revision.
 */
export function openLearningStore(homeDirectory = homedir()) {
  if (!isAbsolute(homeDirectory)) throw new TypeError('Expected an absolute user home directory');
  const directory = join(realpathSync(homeDirectory), '.upshot-learning');
  const file = join(directory, 'outcomes.sqlite');

  function access<T, E>(action: (db: DatabaseSync) => T, empty: E, { write = false, create = false } = {}): T | E {
    if (create) mkdirSync(directory, { recursive: true, mode: 0o700 });
    const root = fileState(directory);
    if (root && (!root.isDirectory() || (process.platform !== 'win32' && (root.mode & 0o077) !== 0))) {
      throw new Error('Expected a private learning directory');
    }
    if (!rejectLinkedFile(file) && !create) return empty;
    for (const suffix of ['-journal', '-wal', '-shm']) rejectLinkedFile(file + suffix);
    const db = new DatabaseSync(file, { readOnly: !write });
    try {
      db.exec('PRAGMA busy_timeout = 5000');
      if (write) db.exec('PRAGMA secure_delete = ON; BEGIN IMMEDIATE');
      else db.exec('BEGIN');
      ensureSchema(db, create);
      const result = action(db);
      db.exec('COMMIT');
      return result;
    } finally {
      db.close();
    }
  }

  function save(input: unknown) {
    return access((db) => {
      if (!enabled(db)) return 'disabled';
      const entry = outcomeRecord(input);
      const { changes } = db.prepare('INSERT INTO outcomes VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
        .run(entry.projectId, entry.taskId, JSON.stringify(entry));
      return changes === 1 ? 'recorded' : 'duplicate';
    }, 'disabled', { write: true });
  }

  return {
    setEnabled(value: unknown) {
      if (typeof value !== 'boolean') throw new TypeError('Expected a boolean learning preference');
      access((db) => db.prepare('UPDATE settings SET enabled = ? WHERE id = 1').run(Number(value)),
        undefined, { write: true, create: true });
    },
    inspect() {
      return access((db) => ({ enabled: enabled(db), chosen: true, outcomes: outcomes(db) }),
        { enabled: false, chosen: false, outcomes: [] });
    },
    record: save,
    settle({ assignments, ...input }: { assignments?: unknown; taskId?: unknown; result?: unknown } & Record<string, unknown>) {
      if (!Array.isArray(assignments)) throw new TypeError('Expected the run assignment ledger');
      const records: unknown[] = assignments;
      const attempts = records.map(record => {
        if (record == null) throw new TypeError(`Cannot read properties of ${String(record)} (reading 'id')`);
        return recordSchema.safeParse(record).data ?? {};
      }).filter(record => record['id'] === input.taskId);
      if (attempts.some((record) => typeof record['state'] === 'string' && OPEN_STATES.has(record['state']))) {
        throw new Error('Settle a task only after its attempts settle');
      }
      const final = attempts.at(-1);
      if ((input.result === 'accepted' || input.result === 'rejected') && final?.['state'] !== 'completed') {
        throw new Error(`Settle a ${input.result} task only when its last attempt completed`);
      }
      if (!final) return { status: 'skipped', reason: 'no-attempt' };
      const revision = modelRevision(final);
      if (revision === null) return { status: 'skipped', reason: 'model-revision-unknown' };
      if (typeof final['actualModelId'] !== 'string') return { status: 'skipped', reason: 'executed-model-unknown' };
      if (!sameDispatchedModel(final['modelId'], final['actualModelId'])) {
        return { status: 'skipped', reason: 'executed-model-differs' };
      }
      const outcome = { ...input, modelRevision: revision, attempts: attempts.length };
      return { status: save(outcome) };
    },
    correct(input: unknown) {
      const entry = outcomeRecord(input);
      return access((db) => db.prepare('UPDATE outcomes SET outcome = ? WHERE project = ? AND task = ?')
        .run(JSON.stringify(entry), entry.projectId, entry.taskId).changes === 1, false, { write: true });
    },
    forgetProject(value: unknown) {
      const projectId = identifier(value, 'projectId');
      return access((db) => db.prepare('DELETE FROM outcomes WHERE project = ?').run(projectId).changes,
        0, { write: true });
    },
    reset() {
      return access((db) => db.prepare('DELETE FROM outcomes').run().changes, 0, { write: true });
    },
    compare(request: WorkClass & { modelRevisions?: unknown }) {
      const off = { preferredModelRevision: null, reason: 'disabled', candidates: [] };
      return access((db) => enabled(db) ? comparison(outcomes(db), request) : off, off);
    },
  };
}
