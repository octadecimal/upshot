import assert from "node:assert/strict";
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir as systemTemp } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { openOwnershipLedger, ownershipReleaseDigest } from '../tools/routing/recovery.mjs';
import { reconcileAssignment } from '../tools/routing/assignments.mjs';

const sha = 'a'.repeat(40);
const revision = { commit: sha, branch: 'test-branch', dirty: 'b'.repeat(64), pr: { id: 'pr-1', head: sha },
  design: { id: 'navigation', revision: 3 } };
const constraints = ['No publication', 'Included usage only'];
const assignment = { id: 'task-1', attemptId: 'attempt-1', kind: 'work', state: 'started',
  childHandle: 'child-1', reservations: [] };
const settled = task => reconcileAssignment(task, { attemptId: task.attemptId,
  state: 'cancelled', confirmed: true });

function fixture(t) {
  const dir = mkdtempSync(join(systemTemp(), 'upshot-ownership-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return { dir, ledger: openOwnershipLedger(dir) };
}

function command(operation, owner, expected = null, options = {}) {
  const { task = assignment, snapshot = revision, ...fields } = options;
  const endsOwnership = ['resume', 'release', 'accept'].includes(operation);
  return {
    operation, expected, owner, assignment: endsOwnership && task.state === 'started' ? settled(task) : task,
    live: { revision: snapshot, processesReconciled: true,
      initialOwner: { owner, attempt: task.attemptId, source: 'original-dispatch' } },
    authority: { source: 'original-message', task: task.id, kind: task.kind,
      scope: task.scopeId ?? null, operation, owner, revision: snapshot, constraints },
    ...fields,
  };
}

function stopped(previous, state = 'stopped') {
  return { owner: previous.owner, attempt: previous.attempt, state, source: 'live-harness-status' };
}

test('recovers a failed-test checkpoint only after confirming the owner stopped', t => {
  const { dir, ledger } = fixture(t);
  const edit = join(dir, 'preserved.txt');
  writeFileSync(edit, 'uncommitted fix');
  const changed = ledger.change(command('begin', 'first'));
  const saved = ledger.change(command('checkpoint', 'first', changed.token));
  const task = reconcileAssignment(assignment, { attemptId: assignment.attemptId,
    state: 'failed', confirmed: true, substantiveOutput: true });
  const request = command('resume', 'second', saved.token, { task });
  assert.throws(() => ledger.change(request), /outgoing owner/);
  request.live.outgoing = stopped(saved, 'running');
  assert.throws(() => ledger.change(request), /outgoing owner/);
  request.live.outgoing = stopped(saved);
  const authority = request.authority;
  delete request.authority;
  assert.throws(() => ledger.change(request), /original authority/);
  const resumed = ledger.change({ ...request, authority });
  assert.equal(resumed.owner, 'second');
  assert.deepEqual(resumed.revision, revision);
  assert.equal(readFileSync(edit, 'utf8'), 'uncommitted fix');
  assert.throws(() => ledger.change(command('checkpoint', 'first', saved.token)), /stale/);
});

test('racing harness processes cannot both resume a paused task', async t => {
  const { dir, ledger } = fixture(t);
  const active = ledger.change(command('begin', 'first'));
  const paused = ledger.change(command('pause', 'first', active.token));
  const module = new URL('../tools/routing/recovery.mjs', import.meta.url).href;
  function resume(owner) {
    const request = command('resume', owner, paused.token);
    request.live.outgoing = stopped(paused);
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--input-type=module', '-e', `
        import { openOwnershipLedger } from ${JSON.stringify(module)};
        try {
          openOwnershipLedger(process.argv[1]).change(JSON.parse(process.argv[2]));
        } catch (error) {
          if (!error.message.includes('stale')) throw error;
          process.exitCode = 3;
        }
      `, dir, JSON.stringify(request)], { stdio: 'inherit' });
      child.on('error', reject);
      child.on('exit', resolve);
    });
  }
  assert.deepEqual((await Promise.all([resume('second'), resume('third')])).sort(), [0, 3]);
  assert.match(ledger.read(assignment.id).owner, /^(second|third)$/);
});

test('a changed work revision requires reconciliation and retains no old test approval', t => {
  const { ledger } = fixture(t);
  const first = ledger.change(command('begin', 'first'));
  const changed = { ...revision, pr: { ...revision.pr, head: 'c'.repeat(40) } };
  const request = command('resume', 'second', first.token, { snapshot: changed });
  request.live.outgoing = stopped(first);
  assert.throws(() => ledger.change(request), /revision changed/);
  request.live.reconciledFrom = first.token;
  request.authority.testedRevision = revision.pr.head;
  const recovered = ledger.change(request);
  assert.deepEqual(recovered.revision, changed);
  assert.ok(!JSON.stringify(recovered).includes('testedRevision'));
  const checkpoint = command('checkpoint', 'second', recovered.token, { snapshot: changed });
  checkpoint.authority.constraints = [];
  assert.throws(() => ledger.change(checkpoint), /authority changed/);
});

test('an interrupted review keeps its original scope and cannot adopt a changed revision', t => {
  const { ledger } = fixture(t);
  const task = { ...assignment, kind: 'review', scopeId: 'review-scope' };
  const first = ledger.change(command('begin', 'reviewer', null, { task }));
  const request = command('resume', 'replacement', first.token, {
    task, snapshot: { ...revision, design: { id: 'navigation', revision: 4 } },
  });
  request.live.outgoing = stopped(first);
  request.live.reconciledFrom = first.token;
  assert.throws(() => ledger.change(request), /revision changed/);
  const correct = command('resume', 'replacement', first.token, { task });
  correct.live.outgoing = stopped(first);
  correct.authority.scope = 'other-review';
  assert.throws(() => ledger.change(correct), /original authority/);
  correct.authority.scope = task.scopeId;
  assert.equal(ledger.change(correct).scope, task.scopeId);
});

test('offline release needs explicit evidence and a recipient bound to a validated manifest', t => {
  const source = fixture(t).ledger;
  const destination = fixture(t).ledger;
  const first = source.change(command('begin', 'first'));
  const to = { store: destination.id, owner: 'second' };
  const release = command('release', 'first', first.token, { to });
  release.live.outgoing = stopped(first);
  assert.throws(() => source.change(release), /explicit release/);
  release.live.release = { source: 'original-release-message', token: first.token, to };
  const released = source.change(release);
  const manifest = { version: 1, taskOwnership: { task: assignment.id, owner: 'first' },
    sourceCommit: sha, constraints };
  const accept = command('accept', 'second', null, { manifest, released });
  assert.throws(() => destination.change(accept), /verified release/);
  accept.live.release = { source: 'verified-outgoing-release', token: released.token,
    digest: ownershipReleaseDigest(released), to };
  assert.throws(() => destination.change({ ...accept, manifest: { ...manifest, sourceCommit: 'c'.repeat(40) } }),
    /manifest/);
  assert.throws(() => fixture(t).ledger.change(accept), /recipient/);
  const received = destination.change(accept);
  assert.equal(received.owner, 'second');
  assert.throws(() => destination.change(accept), /stale/);
  assert.throws(() => source.change(command('resume', 'third', released.token)), /released/);
});
