import { createHash, randomUUID } from 'node:crypto';
import {
  linkSync, mkdirSync, readFileSync, readdirSync, realpathSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';

const named = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 2048;
const sha = value => typeof value === 'string' && /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(value);
const digest = value => createHash('sha256').update(value).digest('hex');
const stopped = new Set(['completed', 'cancelled', 'failed']);
const operations = new Set(['begin', 'checkpoint', 'pause', 'resume', 'release', 'accept']);

function requireEvidence(condition, message) {
  if (!condition) throw new Error(message);
}

// Publish a complete record without replacing an existing transition. A crash
// before the link leaves an ignored temporary file and the last record intact.
function publish(path, contents) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, contents, { flag: 'wx', mode: 0o600, flush: true });
  try {
    linkSync(temporary, path);
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return false;
  } finally {
    unlinkSync(temporary);
  }
}

function latest(directory) {
  const names = readdirSync(directory).filter(name => /^\d{12}\.json$/.test(name)).sort();
  const filename = names.at(-1);
  if (!filename) return { record: null, index: 0 };
  const index = Number(filename.slice(0, 12));
  const record = JSON.parse(readFileSync(join(directory, filename), 'utf8'));
  requireEvidence(index === names.length && record.version === 1 && named(record.token),
    'Incomplete or unsupported ownership history');
  return { record, index };
}

function verifiedRevision(value) {
  requireEvidence(value && sha(value.commit) && named(value.branch)
    && (value.dirty === null || typeof value.dirty === 'string' && /^[0-9a-f]{64}$/.test(value.dirty))
    && (value.pr === null || named(value.pr?.id) && sha(value.pr.head))
    && (value.design === null || named(value.design?.id) && Number.isSafeInteger(value.design.revision)
      && value.design.revision > 0), 'Git, dirty files, pull request or design revision unverified');
  return { commit: value.commit, branch: value.branch, dirty: value.dirty,
    pr: value.pr && { id: value.pr.id, head: value.pr.head },
    design: value.design && { id: value.design.id, revision: value.design.revision } };
}

function verifyAuthority(authority, { task, owner, kind, scope, operation, revision }) {
  requireEvidence(authority && named(authority.source) && authority.task === task
    && authority.owner === owner && authority.kind === kind && authority.scope === scope
    && authority.operation === operation && equal(authority.revision, revision)
    && Array.isArray(authority.constraints) && authority.constraints.length <= 32
    && authority.constraints.every(named), 'Expected verified original authority for this action');
  return { source: authority.source, constraints: [...authority.constraints] };
}

function verifyStopped(current, assignment, observation) {
  requireEvidence(observation?.state === 'stopped' && observation.owner === current.owner
    && observation.attempt === current.attempt && named(observation.source)
    && stopped.has(assignment.state), 'Confirm the outgoing owner and assigned child stopped');
}

// The original release channel can attest to these bytes independently of the bundle.
export function ownershipReleaseDigest(record) {
  return digest(JSON.stringify(record));
}

function verifyIncoming(current, command, store, revision) {
  const { released, manifest, owner, live, assignment } = command;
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

function verifyAssignment(prior, assignment, operation, live) {
  const { id, kind, attemptId, scopeId = null, replacesAttemptId } = assignment;
  const previous = live.previousAssignment;
  const replacement = operation === 'checkpoint' && prior.kind === 'review'
    && replacesAttemptId === prior.attempt && previous?.attemptId === prior.attempt
    && previous.id === id && previous.scopeId === scopeId && previous.state === 'failed';
  requireEvidence(prior.task === id && prior.kind === kind && prior.scope === scopeId
    && (prior.attempt === attemptId || replacement), 'Reconcile the latest live assignment and scope first');
}

function nextRecord(current, command, store) {
  const { operation, owner, assignment, expected, live, authority, to } = command;
  const { id: task, attemptId: attempt, kind, scopeId: scope = null } = assignment ?? {};
  requireEvidence(named(task) && named(attempt) && named(owner) && operations.has(operation)
    && (kind === 'work' && scope === null || kind === 'review' && named(scope)), 'Invalid ownership request');
  requireEvidence(expected === (current?.token ?? null), 'Ownership checkpoint is stale');
  requireEvidence(live?.processesReconciled === true, 'Reconcile runtime and harness processes first');
  const revision = verifiedRevision(live.revision);
  const grant = verifyAuthority(authority, { task, owner, kind, scope, operation, revision });
  const prior = operation === 'accept' ? verifyIncoming(current, command, store, revision) : current;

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
    requireEvidence(prior.state === 'active' && prior.owner === owner, 'Expected the active owner');
  }
  if (operation === 'resume' || operation === 'release') {
    requireEvidence(prior.state !== 'released', 'Ownership has already been released');
    verifyStopped(prior, assignment, live.outgoing);
  }
  if (operation === 'resume') {
    requireEvidence(prior.owner !== owner, 'Resume with a fresh owner identity');
  }
  if (prior && !equal(prior.revision, revision)) {
    requireEvidence(kind === 'work' && (operation === 'checkpoint' || operation === 'pause'
      || operation === 'resume' && live.reconciledFrom === prior.token), 'Checkpoint revision changed');
  }
  if (operation === 'release') {
    requireEvidence(prior.owner === owner && named(to?.store) && named(to?.owner) && to.store !== store
      && named(live.release?.source) && live.release.token === prior.token && equal(live.release.to, to),
      'Expected an explicit release to the new owner for this checkpoint');
  }
  const state = { pause: 'paused', release: 'released' }[operation] ?? 'active';
  return {
    version: 1, token: randomUUID(), generation: (prior?.generation ?? 0) + 1, store, task, attempt,
    owner, kind, scope, state, revision, grant,
    ...(operation === 'release' && { to: { store: to.store, owner: to.owner } }),
  };
}

/** The caller supplies the trusted Git common directory and live observations. */
export function openOwnershipLedger(gitCommonDir) {
  const root = join(realpathSync(gitCommonDir), 'upshot', 'ownership');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const identity = join(root, 'identity');
  const readIdentity = () => readFileSync(identity, 'utf8');
  let id;
  try {
    id = readIdentity();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    publish(identity, randomUUID());
    id = readIdentity();
  }
  requireEvidence(/^[0-9a-f-]{36}$/.test(id), 'Invalid ownership ledger identity');
  const directoryFor = task => {
    requireEvidence(named(task), 'Expected a task ID');
    return join(root, digest(task));
  };
  return {
    id,
    read(task) {
      try {
        return latest(directoryFor(task)).record;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        // An absent task directory has no ownership history.
        if (error.syscall === 'scandir') return null;
        throw error;
      }
    },
    change(command) {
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
