import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, fstatSync, linkSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';

import { z } from 'zod';

const partySchema = z.object({ store: z.string(), owner: z.string() });
const revisionSchema = z.object({
  commit: z.string(), branch: z.string(), dirty: z.string().nullable(),
  pr: z.object({ id: z.string(), head: z.string() }).nullable(),
  design: z.object({ id: z.string(), revision: z.number() }).nullable(),
});
const grantSchema = z.object({ source: z.string(), constraints: z.array(z.string()) });
const recordSchema = z.looseObject({
  version: z.literal(1), token: z.string(), generation: z.number(),
  store: z.string(), task: z.string(), owner: z.string(), attempt: z.string(),
  kind: z.enum(['work', 'review']), scope: z.string().nullable(), state: z.enum(['active', 'paused', 'released']),
  revision: revisionSchema, grant: grantSchema, to: partySchema.optional(),
});
/** Ownership releases attest to the original JSON key order, including in the nested revision. */
export const ownershipRecordSchema = z.custom<z.infer<typeof recordSchema>>(
  value => recordSchema.safeParse(value).success,
);
export const ownershipManifestSchema = z.looseObject({
  version: z.number(), taskOwnership: z.object({ task: z.string(), owner: z.string() }).optional(),
  sourceCommit: z.string(), assets: z.array(z.object({ path: z.string(), sha256: z.string(), size: z.number() })).optional(),
  constraints: z.array(z.string()),
});
type Party = z.infer<typeof partySchema>;
type Revision = z.infer<typeof revisionSchema>;
type LedgerRecord = z.infer<typeof recordSchema>;
type Operation = 'begin' | 'checkpoint' | 'pause' | 'resume' | 'release' | 'accept';
interface Assignment {
  id: string; kind: 'work' | 'review'; attemptId: string; state: string;
  scopeId?: string | null; replacesAttemptId?: string | null;
}
interface ScopedAction { task: string; owner: string; kind: 'work' | 'review'; scope: string | null; operation: Operation; revision: Revision }
type Authority = ScopedAction & { constraints: readonly string[]; source: string };
interface Observation { state?: string; owner: string; attempt: string; source: string }
interface Live {
  revision: Revision; processesReconciled?: boolean; initialOwner?: Observation;
  outgoing?: Observation; previousAssignment?: Assignment; reconciledFrom?: string;
  release?: { source: string; digest?: string; token: string; to: Party } | null;
}
type Manifest = z.infer<typeof ownershipManifestSchema>;
interface Command {
  operation: Operation; owner: string; assignment?: Assignment; expected?: string | null; live?: Live;
  authority?: Authority; to?: Party | null; released?: LedgerRecord; manifest?: Manifest;
}

const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 2048;
const sha = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(value);
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const stopped = new Set(['completed', 'cancelled', 'failed']);
const operations = new Set(['begin', 'checkpoint', 'pause', 'resume', 'release', 'accept']);

function requireEvidence(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// Publish a complete record without replacing an existing transition. A crash
// before the link leaves an ignored temporary file and the last record intact.
function publish(path: string, contents: string) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, contents, { flag: 'wx', mode: 0o600, flush: true });
  try {
    linkSync(temporary, path);
    return true;
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
    return false;
  } finally {
    unlinkSync(temporary);
  }
}

function latest(directory: string): { record: LedgerRecord | null; index: number } {
  const names = readdirSync(directory).filter(name => /^\d{12}\.json$/.test(name)).sort();
  const filename = names.at(-1);
  if (!filename) return { record: null, index: 0 };
  const index = Number(filename.slice(0, 12));
  const raw: unknown = JSON.parse(readFileSync(join(directory, filename), 'utf8'));
  const { data: record } = ownershipRecordSchema.safeParse(raw);
  requireEvidence(record && index === names.length && named(record.token),
    'Incomplete or unsupported ownership history');
  return { record, index };
}

function verifiedRevision(value: Partial<Revision> | null | undefined): Revision {
  requireEvidence(value != null && sha(value.commit) && named(value.branch)
    && (value.dirty === null || typeof value.dirty === 'string' && /^[0-9a-f]{64}$/.test(value.dirty))
    && (value.pr === null || named(value.pr?.id) && sha(value.pr.head))
    && (value.design === null || named(value.design?.id) && Number.isSafeInteger(value.design.revision)
      && value.design.revision > 0), 'Git, dirty files, pull request or design revision unverified');
  return { commit: value.commit, branch: value.branch, dirty: value.dirty,
    pr: value.pr && { id: value.pr.id, head: value.pr.head },
    design: value.design && { id: value.design.id, revision: value.design.revision } };
}

function verifyAuthority(authority: Authority | undefined, { task, owner, kind, scope, operation, revision }: ScopedAction) {
  requireEvidence(authority && named(authority.source) && authority.task === task
    && authority.owner === owner && authority.kind === kind && authority.scope === scope
    && authority.operation === operation && equal(authority.revision, revision)
    && Array.isArray(authority.constraints) && authority.constraints.length <= 32
    && authority.constraints.every(named), 'Expected verified original authority for this action');
  return { source: authority.source, constraints: [...authority.constraints] };
}

function verifyStopped(current: LedgerRecord, assignment: Assignment, observation?: Observation) {
  requireEvidence(observation?.state === 'stopped' && observation.owner === current.owner
    && observation.attempt === current.attempt && named(observation.source)
    && stopped.has(assignment.state), 'Confirm the outgoing owner and assigned child stopped');
}

// The original release channel can attest to these bytes independently of the bundle.
export function ownershipReleaseDigest(record: unknown) {
  return digest(JSON.stringify(record));
}

function verifyIncoming(current: LedgerRecord | null, command: Command, live: Live, assignment: Assignment, store: string, revision: Revision) {
  const { released, manifest, owner } = command;
  const to = { store, owner };
  requireEvidence(released?.version === 1 && released.state === 'released' && equal(released.to, to)
    && released.store !== store, 'Expected a release addressed to this recipient');
  const releaseDigest = ownershipReleaseDigest(released);
  requireEvidence(named(live.release?.source) && live.release.digest === releaseDigest
    && live.release.token === released.token && equal(live.release.to, to), 'Expected a verified release');
  requireEvidence(manifest?.version === 1 && manifest.taskOwnership?.task === released.task
    && manifest.taskOwnership.owner === released.owner && manifest.sourceCommit === revision.commit
    && manifest.assets?.some(asset => asset.path === 'ownership.json' && asset.sha256 === releaseDigest
      && asset.size === Buffer.byteLength(JSON.stringify(released)))
    && equal(manifest.constraints, released.grant.constraints), 'Portable manifest disagrees with the release');
  requireEvidence(equal(released.revision, revision), 'Portable handoff revision changed');
  requireEvidence(stopped.has(assignment.state), 'Confirm the outgoing owner and assigned child stopped');
  requireEvidence(Number.isSafeInteger(released.generation) && released.generation > 0
    && (!current || current.state === 'released' && released.generation > current.generation),
    'Stale or already consumed release');
  return released;
}

function verifyAssignment(prior: LedgerRecord, assignment: Assignment, operation: Operation, live: Live) {
  const { id, kind, attemptId, scopeId = null, replacesAttemptId } = assignment;
  const previous = live.previousAssignment;
  const replacement = operation === 'checkpoint' && prior.kind === 'review'
    && replacesAttemptId === prior.attempt && previous?.attemptId === prior.attempt
    && previous.id === id && previous.scopeId === scopeId && previous.state === 'failed';
  requireEvidence(prior.task === id && prior.kind === kind && prior.scope === scopeId
    && (prior.attempt === attemptId || replacement), 'Reconcile the latest live assignment and scope first');
}

function nextRecord(current: LedgerRecord | null, command: Command, store: string): LedgerRecord {
  const { operation, owner, assignment, expected, live, authority, to } = command;
  requireEvidence(assignment, 'Invalid ownership request');
  const { id: task, attemptId: attempt, kind, scopeId: scope = null } = assignment;
  requireEvidence(named(task) && named(attempt) && named(owner) && operations.has(operation)
    && (kind === 'work' && scope === null || kind === 'review' && named(scope)), 'Invalid ownership request');
  requireEvidence(expected === (current?.token ?? null), 'Ownership checkpoint is stale');
  requireEvidence(live?.processesReconciled === true, 'Reconcile runtime and harness processes first');
  const revision = verifiedRevision(live.revision);
  const grant = verifyAuthority(authority, { task, owner, kind, scope, operation, revision });
  const prior = operation === 'accept' ? verifyIncoming(current, command, live, assignment, store, revision) : current;

  if (operation === 'begin') {
    const initial = live.initialOwner;
    requireEvidence(!prior && ['reserved', 'pending', 'started'].includes(assignment.state)
      && initial?.owner === owner && initial.attempt === attempt && named(initial.source),
      'Verify the original owner of the live assignment');
  } else {
    requireEvidence(prior, 'No existing owner to reconcile');
    verifyAssignment(prior, assignment, operation, live);
    requireEvidence(equal(prior.grant, grant), 'Original authority changed');
  }

  if (operation === 'checkpoint' || operation === 'pause') {
    requireEvidence(prior?.state === 'active' && prior.owner === owner, 'Expected the active owner');
  }
  if (operation === 'resume' || operation === 'release') {
    requireEvidence(prior !== null && prior.state !== 'released', 'Ownership has already been released');
    verifyStopped(prior, assignment, live.outgoing);
  }
  if (operation === 'resume') {
    requireEvidence(prior !== null && prior.owner !== owner, 'Resume with a fresh owner identity');
  }
  if (prior && !equal(prior.revision, revision)) {
    requireEvidence(kind === 'work' && (operation === 'checkpoint' || operation === 'pause'
      || operation === 'resume' && live.reconciledFrom === prior.token), 'Checkpoint revision changed');
  }
  if (operation === 'release') {
    requireEvidence(prior?.owner === owner && named(to?.store) && named(to.owner) && to.store !== store
      && named(live.release?.source) && live.release.token === prior.token && equal(live.release.to, to),
      'Expected an explicit release to the new owner for this checkpoint');
  }
  const state = operation === 'pause' ? 'paused' : operation === 'release' ? 'released' : 'active';
  return {
    version: 1, token: randomUUID(), generation: (prior?.generation ?? 0) + 1, store, task, attempt,
    owner, kind, scope, state, revision, grant,
    ...(operation === 'release' && to != null && { to: { store: to.store, owner: to.owner } }),
  };
}

/** One UUID. The opened file is measured and read, so a path replaced meanwhile adds nothing. */
function readIdentity(path: string) {
  const file = openSync(path, 'r');
  try {
    const stat = fstatSync(file);
    const bytes = Buffer.alloc(37);
    const id = stat.isFile() && stat.size === 36 ? bytes.toString('utf8', 0, readSync(file, bytes, 0, bytes.length, 0)) : '';
    requireEvidence(/^[0-9a-f-]{36}$/.test(id), 'Invalid ownership ledger identity');
    return id;
  } finally {
    closeSync(file);
  }
}

/**
 * The caller supplies the trusted Git common directory and live observations.
 * A caller that only checks an existing ledger passes `create: false`.
 */
export function openOwnershipLedger(gitCommonDir: string, { create = true } = {}) {
  const root = join(realpathSync(gitCommonDir), 'upshot', 'ownership');
  if (create) mkdirSync(root, { recursive: true, mode: 0o700 });
  const identity = join(root, 'identity');
  let id;
  try {
    id = readIdentity(identity);
  } catch (error) {
    if (!(create && error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    publish(identity, randomUUID());
    id = readIdentity(identity);
  }
  const directoryFor = (task: unknown) => {
    requireEvidence(named(task), 'Expected a task ID');
    return join(root, digest(task));
  };
  return {
    id,
    read(task: unknown) {
      try {
        return latest(directoryFor(task)).record;
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
        // An absent task directory has no ownership history.
        if ('syscall' in error && error.syscall === 'scandir') return null;
        throw error;
      }
    },
    change(command: Command) {
      const directory = directoryFor(command.assignment?.id);
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      const { record, index } = latest(directory);
      const next = nextRecord(record, command, id);
      const filename = `${String(index + 1).padStart(12, '0')}.json`;
      requireEvidence(publish(join(directory, filename), JSON.stringify(next)), 'Ownership checkpoint is stale');
      return next;
    },
  };
}
