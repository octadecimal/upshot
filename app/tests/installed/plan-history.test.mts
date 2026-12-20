import type { ObservedAttempt } from "../../server/library/observations.ts";
import { present } from './assertions.mts';
import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir as tempRoot } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import test, { type TestContext } from 'node:test';

import {
  clearPlanHistoryCache,
  getPlanHistoryCacheStats,
  parseAuthorizedOnUtc,
  prSetKey,
  readPlanHistory,
} from '../../../dist/cli.mjs';
import { loadProjectPlans } from '../../../dist/cli.mjs';
import {
  mergeAttempt,
  publishObservation,
  readObservations,
  sanitizeAttempt,
  sanitizeMilestone,
} from '../../../dist/cli.mjs';
import { openRegistry } from '../../../dist/cli.mjs';
import { buildSliceSnapshot } from '../../../dist/cli.mjs';
import { buildDashboardSnapshot } from '../../../dist/cli.mjs';

const cliPath = fileURLToPath(new URL('../../../tools/upshot.mjs', import.meta.url));

function git(cwd: string, args: string[], extraEnv: NodeJS.ProcessEnv = {}) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Atlas Maintainer',
      GIT_AUTHOR_EMAIL: 'maintainer@atlas.example',
      GIT_COMMITTER_NAME: 'Atlas Maintainer',
      GIT_COMMITTER_EMAIL: 'maintainer@atlas.example',
      ...extraEnv,
    },
  });
}

function commitAt(cwd: string, message: string, isoDate: string, extraEnv: NodeJS.ProcessEnv = {}) {
  git(cwd, ['add', '-A']);
  git(cwd, ['commit', '-q', '-m', message], {
    GIT_AUTHOR_DATE: isoDate,
    GIT_COMMITTER_DATE: isoDate,
    ...extraEnv,
  });
  return git(cwd, ['rev-parse', 'HEAD']).trim();
}

function initRepo(t: TestContext, name = 'atlas') {
  const scratch = mkdtempSync(join(tempRoot(), 'upshot-plan-history-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const root = join(scratch, name);
  mkdirSync(join(root, 'docs', 'plans'), { recursive: true });
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'core.autocrlf', 'false']);
  git(root, ['config', 'user.name', 'Atlas Maintainer']);
  git(root, ['config', 'user.email', 'maintainer@atlas.example']);
  return { scratch, root: realpathSync.native(root) };
}

function writeFiles(root: string, files: Record<string, string>) {
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
}

test('derives exact plan and slice lifecycle timestamps across ##/### headings, fences, multi-PR merges, merge commits, and complete plans', (t) => {
  clearPlanHistoryCache();
  const { root } = initRepo(t, 'atlas-lifecycle');

  const indexMd = [
    '# Planning index',
    '',
    '| Document | Read when |',
    '| --- | --- |',
    '| [Atlas Core](plans/atlas-core.md) | Core plan |',
    '| [Grove Archive](plans/grove-archive.md) | Dropped-only plan |',
    '| [Relay Auto](plans/relay-auto.md) | All-merged active plan |',
    '',
    '## Slice fields',
    '',
    '- **Tier:** `^T\\d+$`',
    '',
  ].join('\n');

  const tCreate = '2026-12-01T10:00:00Z';
  const tAuth = '2026-12-02T11:30:00Z';
  const tStart1 = '2026-12-03T09:15:00Z';
  const tMerge1First = '2026-12-04T14:00:00Z';
  const tMerge1Multi = '2026-12-05T16:45:00Z';
  const tStart2 = '2026-12-06T08:00:00Z';
  const tMerge2 = '2026-12-07T18:20:00Z';
  const tComplete = '2026-12-08T12:00:00Z';
  const tArchiveComplete = '2026-12-09T13:10:00Z';
  const tRelayMerge = '2026-12-10T15:05:00Z';

  // Commit 1: Create plans with both ## and ### slice headings, extra blank lines, and fenced fake slices.
  writeFiles(root, {
    'docs/plans.md': indexMd,
    'docs/plans/atlas-core.md': [
      '# Atlas Core',
      '',
      '**Status:** active',
      '',
      '```markdown',
      '### Slice 1: Fake Fenced Slice',
      '',
      '- **Status:** merged in #999',
      '```',
      '',
      '## Slice 1: First capability',
      '',
      '',
      '- **Status:** proposed',
      '- **Tier:** T1',
      '',
      '**Outcome** Build first capability.',
      '',
      '### Slice 2: Second capability',
      '',
      '- **Status:** proposed',
      '',
      '**Outcome** Build second capability.',
      '',
      '### Slice 3: Still proposed',
      '',
      '- **Status:** proposed',
      '',
      '**Outcome** Later work.',
      '',
    ].join('\n'),
    'docs/plans/grove-archive.md': [
      '# Grove Archive',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Not kept item',
      '',
      '- **Status:** not kept',
      '',
      'Dropped.',
      '',
      '### Slice 2: Superseded item',
      '',
      '- **Status:** superseded by atlas-core/1',
      '',
      'Replaced.',
      '',
    ].join('\n'),
    'docs/plans/relay-auto.md': [
      '# Relay Auto',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Relay core',
      '',
      '- **Status:** authorized on Dec 1, 2026',
      '',
      '**Outcome** Ship relay.',
      '',
      '### Slice 2: Dropped relay item',
      '',
      '- **Status:** not kept',
      '',
      'Not needed.',
      '',
    ].join('\n'),
  });
  commitAt(root, 'SECRET-COMMIT-MSG-999 create initial plans', tCreate, {
    GIT_AUTHOR_NAME: 'Private Author Person',
    GIT_AUTHOR_EMAIL: 'private-author@secret.example',
  });

  // Commit 2: Authorize Slice 1 & 2.
  writeFiles(root, {
    'docs/plans/atlas-core.md': [
      '# Atlas Core',
      '',
      '**Status:** active',
      '',
      '```markdown',
      '### Slice 1: Fake Fenced Slice',
      '',
      '- **Status:** merged in #999',
      '```',
      '',
      '## Slice 1: First capability',
      '',
      '',
      '- **Status:** authorized on Dec 2, 2026',
      '- **Tier:** T1',
      '',
      '**Outcome** Build first capability.',
      '',
      '### Slice 2: Second capability',
      '',
      '- **Status:** authorized on Dec 2, 2026',
      '',
      '**Outcome** Build second capability.',
      '',
      '### Slice 3: Still proposed',
      '',
      '- **Status:** proposed',
      '',
      '**Outcome** Later work.',
      '',
    ].join('\n'),
  });
  commitAt(root, 'docs: authorize atlas slices', tAuth);

  // Commit 3: Slice 1 in progress.
  writeFiles(root, {
    'docs/plans/atlas-core.md': readFileSync(join(root, 'docs/plans/atlas-core.md'), 'utf8')
      .replace('- **Status:** authorized on Dec 2, 2026\n- **Tier:** T1', '- **Status:** in progress\n- **Tier:** T1'),
  });
  commitAt(root, 'docs: mark slice 1 in progress', tStart1);

  // Commit 4: Slice 1 merged in #41.
  writeFiles(root, {
    'docs/plans/atlas-core.md': readFileSync(join(root, 'docs/plans/atlas-core.md'), 'utf8')
      .replace('- **Status:** in progress\n- **Tier:** T1', '- **Status:** merged in #41\n- **Tier:** T1'),
  });
  commitAt(root, 'feat: deliver slice 1 (#41)', tMerge1First);

  // Commit 5: Slice 1 updated to multi-PR #41 and #43.
  writeFiles(root, {
    'docs/plans/atlas-core.md': readFileSync(join(root, 'docs/plans/atlas-core.md'), 'utf8')
      .replace('- **Status:** merged in #41', '- **Status:** merged in #41 and #43'),
  });
  commitAt(root, 'feat: follow-up slice 1 (#43)', tMerge1Multi);

  // Commit 6: Slice 2 in progress.
  writeFiles(root, {
    'docs/plans/atlas-core.md': readFileSync(join(root, 'docs/plans/atlas-core.md'), 'utf8')
      .replace('- **Status:** authorized on Dec 2, 2026', '- **Status:** in progress'),
  });
  commitAt(root, 'docs: mark slice 2 in progress', tStart2);

  // Commit 7: Merge Slice 2 via a real non-fast-forward merge commit to test -m --first-parent.
  git(root, ['checkout', '-q', '-b', 'atlas-core-2']);
  writeFiles(root, {
    'docs/plans/atlas-core.md': readFileSync(join(root, 'docs/plans/atlas-core.md'), 'utf8')
      .replace('- **Status:** in progress', '- **Status:** merged in #44'),
  });
  commitAt(root, 'feat: slice 2 branch commit', '2026-12-07T17:00:00Z');
  git(root, ['checkout', '-q', 'main']);
  git(root, ['merge', '-q', '--no-ff', 'atlas-core-2', '-m', 'Merge pull request #44'], {
    GIT_AUTHOR_DATE: tMerge2,
    GIT_COMMITTER_DATE: tMerge2,
  });

  // Commit 8: Mark atlas-core complete (Slice 3 dropped) and edit summary without changing Slice 1/2 PRs.
  writeFiles(root, {
    'docs/plans/atlas-core.md': readFileSync(join(root, 'docs/plans/atlas-core.md'), 'utf8')
      .replace('**Status:** active', '**Status:** complete')
      .replace('- **Status:** proposed\n\n**Outcome** Later work.', '- **Status:** not kept\n\nDropped.'),
  });
  commitAt(root, 'docs: finish atlas-core', tComplete);

  // Commit 9: Mark grove-archive (all not kept / superseded) complete.
  writeFiles(root, {
    'docs/plans/grove-archive.md': readFileSync(join(root, 'docs/plans/grove-archive.md'), 'utf8')
      .replace('**Status:** active', '**Status:** complete'),
  });
  commitAt(root, 'docs: complete grove-archive', tArchiveComplete);

  // Commit 10: Merge Relay Auto slice 1 while keeping plan **Status:** active (tests max(slice.mergedAt) fallback).
  writeFiles(root, {
    'docs/plans/relay-auto.md': readFileSync(join(root, 'docs/plans/relay-auto.md'), 'utf8')
      .replace('- **Status:** authorized on Dec 1, 2026', '- **Status:** merged in #52'),
  });
  commitAt(root, 'feat: ship relay slice 1 (#52)', tRelayMerge);

  const now = Date.parse('2026-12-18T12:00:00Z');
  const snapshot = buildDashboardSnapshot(
    [{ id: 'atlas', name: 'Atlas', path: root }],
    null,
    'atlas',
    now,
  );
  const project = snapshot.projects[0];
  assert.ok(project);
  const plansByName = new Map(present(project.slices).plans.map(p => [p.name, p]));
  const slicesByRef = new Map(present(project.slices).slices.map(s => [s.ref, s]));

  // Atlas Core plan + slices
  const atlasPlan = plansByName.get('atlas-core.md');
  assert.ok(atlasPlan);
  assert.equal(atlasPlan.state, 'complete');
  assert.equal(atlasPlan.startedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(atlasPlan.completedAt, '2026-12-08T12:00:00.000Z');
  assert.equal('mergePr' in atlasPlan, false);

  const s1 = slicesByRef.get('atlas-core/1');
  assert.ok(s1);
  assert.equal(s1.authorizedAt, '2026-12-02T11:30:00.000Z');
  assert.equal(s1.startedAt, '2026-12-03T09:15:00.000Z');
  assert.equal(s1.mergedAt, '2026-12-05T16:45:00.000Z');
  assert.equal(s1.mergePr, 43);

  const s2 = slicesByRef.get('atlas-core/2');
  assert.ok(s2);
  assert.equal(s2.authorizedAt, '2026-12-02T11:30:00.000Z');
  assert.equal(s2.startedAt, '2026-12-06T08:00:00.000Z');
  assert.equal(s2.mergedAt, '2026-12-07T18:20:00.000Z');
  assert.equal(s2.mergePr, 44);

  const s3 = slicesByRef.get('atlas-core/3');
  assert.ok(s3);
  assert.equal(s3.state, 'not kept');
  assert.equal(s3.authorizedAt, null);
  assert.equal(s3.startedAt, null);
  assert.equal(s3.mergedAt, null);
  assert.equal(s3.mergePr, null);

  // Grove Archive (not kept + superseded only) uses its verified **Status:** complete commit timestamp.
  const grovePlan = plansByName.get('grove-archive.md');
  assert.ok(grovePlan);
  assert.equal(grovePlan.state, 'complete');
  assert.equal(grovePlan.startedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(grovePlan.completedAt, '2026-12-09T13:10:00.000Z');

  // Relay Auto (active plan where all non-not-kept slices are verified merged) falls back to max(slice.mergedAt).
  const relayPlan = plansByName.get('relay-auto.md');
  assert.ok(relayPlan);
  assert.equal(relayPlan.state, 'active');
  assert.equal(relayPlan.completedAt, '2026-12-10T15:05:00.000Z');
  assert.equal(present(slicesByRef.get('relay-auto/1')).mergedAt, '2026-12-10T15:05:00.000Z');
  assert.equal(present(slicesByRef.get('relay-auto/1')).mergePr, 52);

  // Milestones are chronological, deduplicated, and standardized to canonical plan filenames.
  assert.deepEqual(
    project.milestones.map(m => ({ kind: m.kind, at: m.at, plan: m.plan, sliceRef: m.sliceRef, prNumber: m.prNumber })),
    [
      { kind: 'pr-merged', at: '2026-12-05T16:45:00.000Z', plan: 'atlas-core.md', sliceRef: 'atlas-core/1', prNumber: 43 },
      { kind: 'pr-merged', at: '2026-12-07T18:20:00.000Z', plan: 'atlas-core.md', sliceRef: 'atlas-core/2', prNumber: 44 },
      { kind: 'plan-finished', at: '2026-12-08T12:00:00.000Z', plan: 'atlas-core.md', sliceRef: null, prNumber: null },
      { kind: 'plan-finished', at: '2026-12-09T13:10:00.000Z', plan: 'grove-archive.md', sliceRef: null, prNumber: null },
      { kind: 'pr-merged', at: '2026-12-10T15:05:00.000Z', plan: 'relay-auto.md', sliceRef: 'relay-auto/1', prNumber: 52 },
      { kind: 'plan-finished', at: '2026-12-10T15:05:00.000Z', plan: 'relay-auto.md', sliceRef: null, prNumber: null },
    ],
  );

  // Zero commit messages, author names, author emails, or local filesystem paths leak into the snapshot.
  const serialized = JSON.stringify(snapshot);
  assert.doesNotMatch(serialized, /SECRET-COMMIT-MSG-999/);
  assert.doesNotMatch(serialized, /Private Author Person/);
  assert.doesNotMatch(serialized, /private-author@secret\.example/);
  assert.equal(serialized.includes(root), false);
});

test('feature-branch commits ahead of origin/main and dirty working-tree edits never fabricate mergedAt or completedAt, and diff.*.textconv never runs', (t) => {
  clearPlanHistoryCache();
  const scratch = mkdtempSync(join(tempRoot(), 'upshot-plan-history-remote-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  const origin = join(scratch, 'origin.git');
  const seed = join(scratch, 'seed');
  const clone = join(scratch, 'clone');
  mkdirSync(origin, { recursive: true });
  git(origin, ['init', '-q', '--bare']);

  mkdirSync(join(seed, 'docs', 'plans'), { recursive: true });
  git(seed, ['init', '-q', '-b', 'main']);
  git(seed, ['config', 'user.name', 'Atlas Maintainer']);
  git(seed, ['config', 'user.email', 'maintainer@atlas.example']);

  const indexMd = [
    '# Planning index',
    '',
    '| Document | Read when |',
    '| --- | --- |',
    '| [Atlas](plans/atlas.md) | Main plan |',
    '',
  ].join('\n');

  writeFiles(seed, {
    'docs/plans.md': indexMd,
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Merged on main',
      '',
      '- **Status:** merged in #10',
      '',
      'Merged cleanly.',
      '',
      '### Slice 2: Still in progress on main',
      '',
      '- **Status:** in progress',
      '',
      'Active work.',
      '',
    ].join('\n'),
  });
  commitAt(seed, 'feat: merge slice 1 on main', '2026-12-10T10:00:00Z');
  git(seed, ['remote', 'add', 'origin', origin]);
  git(seed, ['push', '-q', '-u', 'origin', 'main']);
  git(origin, ['symbolic-ref', 'HEAD', 'refs/heads/main']);

  git(scratch, ['clone', '-q', origin, clone]);
  const cloneRoot = realpathSync.native(clone);
  git(cloneRoot, ['config', 'user.name', 'Atlas Maintainer']);
  git(cloneRoot, ['config', 'user.email', 'maintainer@atlas.example']);

  // Configure a malicious diff.*.textconv driver and .gitattributes for *.md.
  const marker = join(scratch, 'textconv-ran.txt');
  const textconvScript = join(scratch, 'textconv.mjs');
  writeFileSync(
    textconvScript,
    `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'ran');\n`,
    'utf8',
  );
  git(cloneRoot, ['config', 'diff.evil.textconv', `"${process.execPath.replace(/\\/g, '/')}" "${textconvScript.replace(/\\/g, '/')}"`]);
  writeFileSync(join(cloneRoot, '.gitattributes'), '*.md diff=evil\n', 'utf8');

  // 1. Switch to feature branch ahead of origin/main and commit Slice 2 merged in #99 + plan complete.
  git(cloneRoot, ['checkout', '-q', '-b', 'atlas-2']);
  writeFiles(cloneRoot, {
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** complete',
      '',
      '### Slice 1: Merged on main',
      '',
      '- **Status:** merged in #10',
      '',
      'Merged cleanly.',
      '',
      '### Slice 2: Still in progress on main',
      '',
      '- **Status:** merged in #99',
      '',
      'Committed only on feature branch.',
      '',
    ].join('\n'),
  });
  commitAt(cloneRoot, 'feat: unmerged branch commit', '2026-12-12T12:00:00Z');

  const now = Date.parse('2026-12-18T12:00:00Z');
  const branchSnap = buildDashboardSnapshot([{ id: 'atlas', name: 'Atlas', path: cloneRoot }], null, 'atlas', now).projects[0];
  assert.ok(branchSnap);
  const branchS1 = present(branchSnap.slices).slices.find(s => s.ref === 'atlas/1');
  assert.ok(branchS1);
  const branchS2 = present(branchSnap.slices).slices.find(s => s.ref === 'atlas/2');
  assert.ok(branchS2);
  const branchPlan = present(branchSnap.slices).plans[0];
  assert.ok(branchPlan);

  assert.equal(branchS1.mergedAt, '2026-12-10T10:00:00.000Z');
  assert.equal(branchS1.mergePr, 10);
  // Feature-branch commit ahead of origin/main never fabricates mergedAt, completedAt, or milestones.
  assert.equal(branchS2.mergedAt, null);
  assert.equal(branchS2.mergePr, 99);
  assert.equal(branchPlan.completedAt, null);
  assert.deepEqual(
    branchSnap.milestones.map(m => [m.kind, m.sliceRef, m.prNumber]),
    [['pr-merged', 'atlas/1', 10]],
  );
  assert.equal(existsSync(marker), false, 'diff.*.textconv must never execute');

  // 2. Dirty working-tree edits on local-only main skip history completely.
  const local = initRepo(t, 'local-dirty');
  writeFiles(local.root, {
    'docs/plans.md': indexMd,
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Active slice',
      '',
      '- **Status:** in progress',
      '',
      'Working.',
      '',
    ].join('\n'),
  });
  commitAt(local.root, 'docs: start atlas', '2026-12-10T10:00:00Z');
  // Dirty edit marking Slice 1 merged and plan complete without committing.
  writeFiles(local.root, {
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** complete',
      '',
      '### Slice 1: Active slice',
      '',
      '- **Status:** merged in #77',
      '',
      'Dirty working-tree edit.',
      '',
    ].join('\n'),
  });
  const dirtyLoaded = loadProjectPlans(local.root);
  assert.equal(dirtyLoaded.historyAnchor, null);
  const dirtySnap = buildDashboardSnapshot([{ id: 'local', name: 'Local', path: local.root }], null, 'local', now).projects[0];
  assert.ok(dirtySnap);
  assert.equal(present(present(dirtySnap.slices).slices[0]).mergedAt, null);
  assert.equal(present(present(dirtySnap.slices).slices[0]).mergePr, 77);
  assert.equal(present(present(dirtySnap.slices).plans[0]).completedAt, null);
  assert.deepEqual(dirtySnap.milestones, []);
});

test('shallow clone, non-Git directory, missing partial-clone blobs, and timeouts degrade cleanly', (t) => {
  clearPlanHistoryCache();
  const scratch = mkdtempSync(join(tempRoot(), 'upshot-plan-history-degrade-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  const origin = join(scratch, 'origin');
  mkdirSync(join(origin, 'docs', 'plans'), { recursive: true });
  git(origin, ['init', '-q', '-b', 'main']);
  git(origin, ['config', 'user.name', 'Atlas Maintainer']);
  git(origin, ['config', 'user.email', 'maintainer@atlas.example']);

  const indexMd = [
    '# Planning index',
    '',
    '| Document | Read when |',
    '| --- | --- |',
    '| [Grove](plans/grove.md) | Grove plan |',
    '| [EmptyDone](plans/empty-done.md) | Dropped-only complete plan |',
    '',
  ].join('\n');

  writeFiles(origin, {
    'docs/plans.md': indexMd,
    'docs/plans/grove.md': [
      '# Grove',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Merged earlier',
      '',
      '- **Status:** merged in #21',
      '',
      'Done.',
      '',
      '### Slice 2: Authorized',
      '',
      '- **Status:** authorized on Dec 14, 2026',
      '',
      'Queued.',
      '',
    ].join('\n'),
    'docs/plans/empty-done.md': [
      '# EmptyDone',
      '',
      '**Status:** complete',
      '',
      '### Slice 1: Dropped',
      '',
      '- **Status:** not kept',
      '',
      'Not kept.',
      '',
    ].join('\n'),
  });
  commitAt(origin, 'feat: initial commit', '2026-12-14T10:00:00Z');
  writeFiles(origin, { 'README.md': '# Grove\n' });
  commitAt(origin, 'docs: add readme', '2026-12-15T10:00:00Z');

  // 1. Shallow clone (--depth 1) via file:// URL.
  const shallowDir = join(scratch, 'shallow');
  git(scratch, ['clone', '-q', '--depth', '1', pathToFileURL(origin).href, shallowDir]);
  const shallowRoot = realpathSync.native(shallowDir);
  const now = Date.parse('2026-12-18T12:00:00Z');
  const shallowSnap = buildDashboardSnapshot([{ id: 'grove', name: 'Grove', path: shallowRoot }], null, 'grove', now).projects[0];
  assert.ok(shallowSnap);
  const shallowS1 = present(shallowSnap.slices).slices.find(s => s.ref === 'grove/1');
  assert.ok(shallowS1);
  const shallowS2 = present(shallowSnap.slices).slices.find(s => s.ref === 'grove/2');
  assert.ok(shallowS2);
  const shallowEmptyPlan = present(shallowSnap.slices).plans.find(p => p.name === 'empty-done.md');
  assert.ok(shallowEmptyPlan);

  assert.equal(shallowS1.mergePr, 21);
  assert.equal(shallowS1.mergedAt, null);
  assert.equal(shallowS1.startedAt, null);
  assert.equal(shallowS2.authorizedAt, '2026-12-14T00:00:00.000Z');
  assert.equal(shallowS2.startedAt, null);
  assert.equal(shallowEmptyPlan.completedAt, null);
  assert.deepEqual(shallowSnap.milestones, []);

  // 2. Non-Git directory degrades cleanly with authorizedOn fallback and mergePr.
  const nonGit = join(scratch, 'non-git');
  mkdirSync(join(nonGit, 'docs', 'plans'), { recursive: true });
  writeFiles(nonGit, {
    'docs/plans.md': indexMd,
    'docs/plans/grove.md': readFileSync(join(origin, 'docs/plans/grove.md'), 'utf8'),
    'docs/plans/empty-done.md': readFileSync(join(origin, 'docs/plans/empty-done.md'), 'utf8'),
  });
  const nonGitRoot = realpathSync.native(nonGit);
  const nonGitSnap = buildDashboardSnapshot([{ id: 'ng', name: 'NonGit', path: nonGitRoot }], null, 'ng', now).projects[0];
  assert.ok(nonGitSnap);
  assert.equal(present(present(nonGitSnap.slices).slices.find(s => s.ref === 'grove/1')).mergePr, 21);
  assert.equal(present(present(nonGitSnap.slices).slices.find(s => s.ref === 'grove/1')).mergedAt, null);
  assert.equal(present(present(nonGitSnap.slices).slices.find(s => s.ref === 'grove/2')).authorizedAt, '2026-12-14T00:00:00.000Z');
  assert.equal(present(present(nonGitSnap.slices).plans.find(p => p.name === 'empty-done.md')).completedAt, null);

  // 3. Timed-out Git call degrades cleanly to empty history without throwing.
  const headOid = git(origin, ['rev-parse', 'HEAD']).trim();
  const originRoot = realpathSync.native(origin);
  const timedOut = readPlanHistory(originRoot, headOid, {
    runGitTextImpl: () => 'false\n',
    runGitBufferImpl: () => {
      throw Object.assign(new Error('Command timed out'), { code: 'ETIMEDOUT' });
    },
  });
  assert.equal(timedOut.plans.size, 0);

  // 4. Missing blob in partial clone skips transition without fabricating history.
  const fakeOldOid = 'a'.repeat(40);
  const fakeNewOid = 'b'.repeat(40);
  const fakeCommitOid = 'c'.repeat(40);
  const rawLog = `\x1e${fakeCommitOid}\x1f2026-12-15T10:00:00Z\x1f\0\n:100644 100644 ${fakeOldOid} ${fakeNewOid} M\0docs/plans/grove.md\0`;
  const missingBlobHist = readPlanHistory(originRoot, fakeCommitOid, {
    runGitTextImpl: () => 'false\n',
    runGitBufferImpl: (_root, args) => {
      if (args[0] === 'log') return Buffer.from(rawLog, 'utf8');
      return Buffer.from(`${fakeNewOid} missing\n${fakeOldOid} missing\n`, 'utf8');
    },
  });
  assert.equal(missingBlobHist.plans.size, 0);

  // 5. Symlink (120000) and submodule (160000) entries in raw log are refused without reading blobs.
  const symLog = `\x1e${fakeCommitOid}\x1f2026-12-15T10:00:00Z\x1f\0\n:000000 120000 ${'0'.repeat(40)} ${fakeNewOid} A\0docs/plans/symlink.md\0:000000 160000 ${'0'.repeat(40)} ${fakeOldOid} A\0docs/plans/submod.md\0`;
  let catFileCalled = false;
  const symHist = readPlanHistory(originRoot, fakeCommitOid, {
    runGitTextImpl: () => 'false\n',
    runGitBufferImpl: (_root, args) => {
      if (args[0] === 'log') return Buffer.from(symLog, 'utf8');
      catFileCalled = true;
      return Buffer.alloc(0);
    },
  });
  assert.equal(symHist.plans.size, 0);
  assert.equal(catFileCalled, false, 'symlinks and submodules must never be queried via cat-file');

  // 6. UNC path is rejected immediately.
  assert.equal(readPlanHistory('\\\\server\\share\\repo', headOid).plans.size, 0);
  assert.equal(parseAuthorizedOnUtc('Feb 30, 2026'), null);
  assert.equal(parseAuthorizedOnUtc('Dec 2, 2026'), '2026-12-02T00:00:00.000Z');
  assert.equal(prSetKey([43, 41, 43]), '41,43');
});

test('in-memory LRU cache avoids rescanning unchanged commitOid across repeat snapshot calls', (t) => {
  clearPlanHistoryCache();
  const { root } = initRepo(t, 'cache-repo');
  writeFiles(root, {
    'docs/plans.md': '# Planning index\n\n| Document | Read when |\n| --- | --- |\n| [Atlas](plans/atlas.md) | Plan |\n',
    'docs/plans/atlas.md': '# Atlas\n\n**Status:** active\n\n### Slice 1: One\n\n- **Status:** merged in #12\n\nDone.\n',
  });
  commitAt(root, 'feat: ship slice 1', '2026-12-12T10:00:00Z');

  const now = Date.parse('2026-12-18T12:00:00Z');
  const first = buildDashboardSnapshot([{ id: 'p1', name: 'Atlas', path: root }], null, 'p1', now);
  assert.equal(getPlanHistoryCacheStats().misses, 1);
  assert.equal(getPlanHistoryCacheStats().hits, 0);
  assert.equal(present(present(present(first.projects[0]).slices).slices[0]).mergedAt, '2026-12-12T10:00:00.000Z');

  // Second snapshot against unchanged commitOid hits cache.
  const second = buildDashboardSnapshot([{ id: 'p1', name: 'Atlas', path: root }], null, 'p1', now + 60_000);
  assert.equal(getPlanHistoryCacheStats().misses, 1);
  assert.equal(getPlanHistoryCacheStats().hits, 1);
  assert.equal(present(present(present(second.projects[0]).slices).slices[0]).mergedAt, '2026-12-12T10:00:00.000Z');

  // Advancing HEAD causes a cache miss and reads the new commit.
  writeFiles(root, {
    'docs/plans/atlas.md': '# Atlas\n\n**Status:** complete\n\n### Slice 1: One\n\n- **Status:** merged in #12\n\nDone.\n',
  });
  commitAt(root, 'docs: complete atlas', '2026-12-13T10:00:00Z');
  const third = buildDashboardSnapshot([{ id: 'p1', name: 'Atlas', path: root }], null, 'p1', now + 120_000);
  assert.equal(getPlanHistoryCacheStats().misses, 2);
  assert.equal(getPlanHistoryCacheStats().hits, 1);
  assert.equal(present(present(present(third.projects[0]).slices).plans[0]).completedAt, '2026-12-13T10:00:00.000Z');
});

test('monotonic preservation across partial, post-terminal, and retry attempts plus independent milestone sanitization', (t) => {
  clearPlanHistoryCache();
  const { scratch, root } = initRepo(t, 'atlas-milestones');
  writeFiles(root, {
    'docs/plans.md': '# Planning index\n\n| Document | Read when |\n| --- | --- |\n| [Atlas](plans/atlas.md) | Plan |\n',
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Active slice',
      '',
      '- **Status:** in progress',
      '',
      'Building.',
      '',
    ].join('\n'),
  });
  commitAt(root, 'docs: start atlas', '2026-12-16T10:00:00Z');

  const home = join(scratch, 'home');
  mkdirSync(home, { recursive: true });
  const registry = openRegistry(home);
  const entry = registry.register(root, 'Atlas');
  const runId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';

  const t1 = Date.parse('2026-12-16T09:00:00Z'); // earlier than Git commit -> earliest slice.startedAt
  const tPrOpen = Date.parse('2026-12-16T09:30:00Z');
  const tRetryStart = Date.parse('2026-12-16T11:00:00Z');
  const tCompleted = Date.parse('2026-12-16T11:30:00Z');
  const tCiGreen = Date.parse('2026-12-16T11:45:00Z');
  const now = Date.parse('2026-12-16T12:00:00Z');

  // Attempt 1 fails after opening a PR.
  publishObservation(registry, {
    version: 1,
    projectId: entry.id,
    runId,
    observedAt: tPrOpen,
    assignments: [{
      id: 'slice-1-task',
      attemptId: 'attempt-1',
      state: 'failed',
      sliceRef: 'atlas/1',
      startedAt: t1,
      endedAt: tPrOpen,
      prOpenedAt: tPrOpen,
    }],
  }, now);

  // Attempt 2 starts, then partial update omits startedAt, then completes, then post-terminal update adds ciGreenAt.
  publishObservation(registry, {
    version: 1,
    projectId: entry.id,
    runId,
    observedAt: tRetryStart,
    assignments: [{
      id: 'slice-1-task',
      attemptId: 'attempt-2',
      state: 'started',
      sliceRef: 'atlas/1',
      startedAt: tRetryStart,
    }],
  }, now);
  publishObservation(registry, {
    version: 1,
    projectId: entry.id,
    runId,
    observedAt: tCompleted,
    assignments: [{
      id: 'slice-1-task',
      attemptId: 'attempt-2',
      state: 'completed',
      sliceRef: 'atlas/1',
      endedAt: tCompleted,
    }],
  }, now);
  // Post-terminal update arrives with ciGreenAt (and even attempts a non-terminal state, which terminal lock ignores).
  publishObservation(registry, {
    version: 1,
    projectId: entry.id,
    runId,
    observedAt: tCiGreen,
    assignments: [{
      id: 'slice-1-task',
      attemptId: 'attempt-2',
      state: 'started',
      sliceRef: 'atlas/1',
      ciGreenAt: tCiGreen,
    }],
  }, now);

  const stored = readObservations(registry.store, [entry], now);
  const storedAttempt2 = present(stored.projects[0]).assignments.find(a => a.attemptId === 'attempt-2');
  assert.ok(storedAttempt2);
  assert.equal(storedAttempt2.state, 'completed');
  assert.equal(storedAttempt2.startedAt, tRetryStart);
  assert.equal(storedAttempt2.ciGreenAt, tCiGreen);

  const snapFromStore = buildDashboardSnapshot([entry], stored, entry.id, now);
  const projFromStore = snapFromStore.projects[0];
  assert.ok(projFromStore);
  // Slice startedAt aggregates earliest attempt startedAt across retries (t1 < Git commit).
  assert.equal(present(present(projFromStore.slices).slices[0]).startedAt, '2026-12-16T09:00:00.000Z');
  assert.equal(present(present(projFromStore.slices).plans[0]).startedAt, '2026-12-16T09:00:00.000Z');
  // Projected task preserves both prOpenedAt from attempt-1 and ciGreenAt from post-terminal attempt-2.
  assert.equal(present(projFromStore.tasks[0]).prOpenedAt, '2026-12-16T09:30:00.000Z');
  assert.equal(present(projFromStore.tasks[0]).ciGreenAt, '2026-12-16T11:45:00.000Z');
  // Milestones include both pr-opened (from retried attempt-1) and ci-green (from attempt-2).
  assert.deepEqual(
    projFromStore.milestones.map(m => ({ kind: m.kind, at: m.at, plan: m.plan, sliceRef: m.sliceRef })),
    [
      { kind: 'pr-opened', at: '2026-12-16T09:30:00.000Z', plan: 'atlas.md', sliceRef: 'atlas/1' },
      { kind: 'ci-green', at: '2026-12-16T11:45:00.000Z', plan: 'atlas.md', sliceRef: 'atlas/1' },
    ],
  );

  // Direct --observations / buildDashboardSnapshot() strip unsafe milestones.
  const overlayInput = {
    version: 1,
    observedAt: now,
    projects: [{
      id: entry.id,
      observedAt: now,
      assignments: [{
        id: 'direct-task',
        attemptId: 'direct-1',
        state: 'started',
        sliceRef: 'atlas/1',
        startedAt: tRetryStart,
        prOpenedAt: now + 60_000, // future -> rejected
        ciGreenAt: -10, // negative -> rejected
      }],
      milestones: [
        // Valid with extensionless plan -> standardized to atlas.md
        { kind: 'pr-opened', at: tPrOpen, plan: 'atlas', sliceRef: 'atlas/1', prNumber: 55, label: 'PR #55 opened' },
        // Unsafe label with control char -> unsafe label stripped, falls back to clean default label
        { kind: 'ci-green', at: tCiGreen, sliceRef: 'atlas/1', prNumber: -2, label: 'UNSAFE\x00CTRL' },
        // Too-long label (> 120 chars) -> stripped
        { kind: 'ci-green', at: tCiGreen - 1000, sliceRef: 'atlas/1', label: 'X'.repeat(125) },
        // Unknown kind -> dropped
        { kind: 'deploy-prod', at: tPrOpen, sliceRef: 'atlas/1', label: 'Unknown' },
        // Future timestamp -> dropped
        { kind: 'pr-opened', at: now + 1000, sliceRef: 'atlas/1', label: 'Future' },
        // Invalid calendar date -> dropped
        { kind: 'pr-opened', at: '2026-02-30T10:00:00Z', sliceRef: 'atlas/1', label: 'Invalid date' },
        // Foreign sliceRef -> dropped
        { kind: 'pr-opened', at: tPrOpen, sliceRef: 'foreign/1', label: 'Foreign slice' },
        // Foreign plan -> dropped
        { kind: 'plan-finished', at: tPrOpen, plan: 'foreign.md', label: 'Foreign plan' },
        // Mismatched plan and sliceRef -> dropped
        { kind: 'pr-opened', at: tPrOpen, plan: 'other.md', sliceRef: 'atlas/1', label: 'Mismatched' },
      ],
    }],
  };

  const directSnap = buildDashboardSnapshot([entry], overlayInput, entry.id, now);
  const directProj = directSnap.projects[0];
  assert.ok(directProj);
  assert.equal(present(directProj.tasks[0]).prOpenedAt, undefined);
  assert.equal(present(directProj.tasks[0]).ciGreenAt, undefined);
  assert.deepEqual(
    directProj.milestones.map(m => ({ kind: m.kind, at: m.at, plan: m.plan, sliceRef: m.sliceRef, prNumber: m.prNumber, label: m.label })),
    [
      { kind: 'pr-opened', at: '2026-12-16T09:30:00.000Z', plan: 'atlas.md', sliceRef: 'atlas/1', prNumber: 55, label: 'PR #55 opened' },
      { kind: 'ci-green', at: '2026-12-16T11:44:59.000Z', plan: 'atlas.md', sliceRef: 'atlas/1', prNumber: null, label: 'CI green · atlas/1' },
      { kind: 'ci-green', at: '2026-12-16T11:45:00.000Z', plan: 'atlas.md', sliceRef: 'atlas/1', prNumber: null, label: 'CI green · atlas/1' },
    ],
  );
  const directJson = JSON.stringify(directSnap);
  assert.doesNotMatch(directJson, /UNSAFE|Foreign slice|Foreign plan|Mismatched|deploy-prod|Future/);

  // Verify direct CLI --observations produces sanitized JSON.
  const obsFile = join(scratch, 'direct-obs.json');
  writeFileSync(obsFile, JSON.stringify(overlayInput), 'utf8');
  const cliRes = spawnSync(
    process.execPath,
    [cliPath, 'dashboard', 'snapshot', '--observations', obsFile],
    { cwd: scratch, env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: 'utf8' },
  );
  assert.equal(cliRes.status, 0, cliRes.stderr);
  const snapshotText = cliRes.stdout;
  assert.doesNotMatch(snapshotText, /UNSAFE|Foreign slice|Foreign plan|deploy-prod/);
  assert.ok(snapshotText.includes('PR #55 opened'));

  // Unit check sanitizeAttempt & mergeAttempt & sanitizeMilestone directly.
  assert.equal(sanitizeMilestone({ kind: 'pr-opened', at: now + 1 }, now), null);
  assert.equal(sanitizeAttempt({ id: 't', attemptId: 'a', state: 'started', prOpenedAt: now + 5 }, now, now).prOpenedAt, undefined);
  const map = new Map<string, ObservedAttempt>();
  mergeAttempt(map, { id: 't', attemptId: 'a', state: 'completed', observedAt: tCompleted, firstObservedAt: t1, startedAt: t1, prOpenedAt: tPrOpen });
  mergeAttempt(map, { id: 't', attemptId: 'a', state: 'completed', observedAt: tCiGreen, firstObservedAt: tCiGreen, ciGreenAt: tCiGreen });
  assert.equal(present(map.get('a')).startedAt, t1);
  assert.equal(present(map.get('a')).prOpenedAt, tPrOpen);
  assert.equal(present(map.get('a')).ciGreenAt, tCiGreen);
});

test('buildSliceSnapshot remains backwards-compatible without history and omits plan mergePr', () => {
  const snap = buildSliceSnapshot({
    indexText: '# Plans\n\n| Plan | Read when |\n| --- | --- |\n| [Atlas](plans/atlas.md) | Plan |\n',
    plans: [{
      name: 'atlas.md',
      text: [
        '# Atlas',
        '',
        '**Status:** active',
        '',
        '### Slice 1: Done',
        '',
        '- **Status:** merged in #12',
        '',
        'Shipped.',
        '',
        '### Slice 2: Authorized',
        '',
        '- **Status:** authorized on Dec 15, 2026',
        '',
        'Ready.',
        '',
        '### Slice 3: Proposed',
        '',
        '- **Status:** proposed',
        '',
        'Later.',
        '',
      ].join('\n'),
    }],
  }, { project: 'Atlas' });

  assert.equal(present(snap.plans[0]).state, 'active');
  assert.equal(present(snap.plans[0]).startedAt, '2026-12-15T00:00:00.000Z');
  assert.equal(present(snap.plans[0]).completedAt, null);
  assert.equal('mergePr' in present(snap.plans[0]), false);

  assert.equal(present(snap.slices[0]).mergePr, 12);
  assert.equal(present(snap.slices[0]).mergedAt, null);
  assert.equal(present(snap.slices[0]).startedAt, null);
  assert.equal(present(snap.slices[1]).authorizedAt, '2026-12-15T00:00:00.000Z');
  assert.equal(present(snap.slices[1]).mergePr, null);
  assert.equal(present(snap.slices[2]).authorizedAt, null);
  assert.equal(present(snap.slices[2]).startedAt, null);
  assert.equal(present(snap.slices[2]).mergedAt, null);
  assert.equal(present(snap.slices[2]).mergePr, null);
});

test('git log disables log.showSignature, enables log.showRoot, and clears diff.orderFile', (t) => {
  clearPlanHistoryCache();
  const { scratch, root } = initRepo(t, 'atlas-git-config-hardening');

  const indexMd = [
    '# Planning index',
    '',
    '| Document | Read when |',
    '| --- | --- |',
    '| [Atlas](plans/atlas.md) | Hardening plan |',
    '',
  ].join('\n');

  const tRoot = '2026-12-01T10:00:00Z';
  const tMerge = '2026-12-02T14:30:00Z';

  // Root commit adds the plan (tests log.showRoot=true when repo configures log.showRoot=false).
  writeFiles(root, {
    'docs/plans.md': indexMd,
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** active',
      '',
      '### Slice 1: First slice',
      '',
      '- **Status:** in progress',
      '',
      'Building.',
      '',
    ].join('\n'),
  });
  commitAt(root, 'docs: root plan commit', tRoot);

  // Second commit merges Slice 1, then rewrite the commit object to include a gpgsig header
  // so Git would invoke gpg.program if log.showSignature=false were omitted.
  writeFiles(root, {
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** complete',
      '',
      '### Slice 1: First slice',
      '',
      '- **Status:** merged in #14',
      '',
      'Shipped.',
      '',
    ].join('\n'),
  });
  const unsignedOid = commitAt(root, 'feat: ship slice 1', tMerge);
  const rawCommit = git(root, ['cat-file', 'commit', unsignedOid]);
  const splitIdx = rawCommit.indexOf('\n\n');
  assert.ok(splitIdx > 0);
  const signedCommit = [
    rawCommit.slice(0, splitIdx),
    '\ngpgsig -----BEGIN PGP SIGNATURE-----\n',
    ' \n',
    ' iQIzBAABCAAdFiEE000000000000000000000000000000000000000000000000\n',
    ' -----END PGP SIGNATURE-----',
    rawCommit.slice(splitIdx),
  ].join('');
  const signedOid = execFileSync('git', ['hash-object', '-t', 'commit', '-w', '--stdin'], {
    cwd: root,
    input: signedCommit,
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
  git(root, ['update-ref', 'refs/heads/main', signedOid]);

  // Configure hostile Git settings: log.showSignature=true + fake gpg.program, log.showRoot=false, missing diff.orderFile.
  const gpgMarker = join(scratch, 'gpg-ran.txt');
  const gpgNodeScript = join(scratch, 'fake-gpg.mjs');
  writeFileSync(
    gpgNodeScript,
    `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(gpgMarker)}, 'ran');\n`,
    'utf8',
  );
  let gpgProgram;
  if (process.platform === 'win32') {
    gpgProgram = join(scratch, 'fake-gpg.cmd');
    writeFileSync(gpgProgram, `@echo off\r\n"${process.execPath}" "${gpgNodeScript}"\r\n`, 'utf8');
  } else {
    gpgProgram = join(scratch, 'fake-gpg.sh');
    writeFileSync(gpgProgram, `#!/bin/sh\n"${process.execPath}" "${gpgNodeScript}"\n`, 'utf8');
    chmodSync(gpgProgram, 0o755);
  }

  git(root, ['config', 'log.showSignature', 'true']);
  git(root, ['config', 'gpg.program', gpgProgram.replace(/\\/g, '/')]);
  git(root, ['config', 'log.showRoot', 'false']);
  git(root, ['config', 'diff.orderFile', join(scratch, 'missing-order-file.txt').replace(/\\/g, '/')]);

  const now = Date.parse('2026-12-18T12:00:00Z');
  const snapshot = buildDashboardSnapshot(
    [{ id: 'atlas', name: 'Atlas', path: root }],
    null,
    'atlas',
    now,
  );
  const project = snapshot.projects[0];
  assert.ok(project);
  const plan = present(project.slices).plans[0];
  assert.ok(plan);
  const slice = present(project.slices).slices[0];
  assert.ok(slice);

  assert.equal(existsSync(gpgMarker), false, 'gpg.program must never execute');
  assert.equal(plan.startedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(plan.completedAt, '2026-12-02T14:30:00.000Z');
  assert.equal(slice.startedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(slice.mergedAt, '2026-12-02T14:30:00.000Z');
  assert.equal(slice.mergePr, 14);

  // Confirm the test fixture genuinely triggers gpg.program when log.showSignature is NOT overridden.
  git(root, ['-c', 'diff.orderFile=/dev/null', 'log', '-n', '1']);
  assert.equal(existsSync(gpgMarker), true, 'control check: unguarded git log should invoke fake gpg.program');
});

test('never fabricates completedAt or plan-finished when verified default-branch history is unfinished or reopened', (t) => {
  clearPlanHistoryCache();
  const scratch = mkdtempSync(join(tempRoot(), 'upshot-plan-history-anchor-complete-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  const origin = join(scratch, 'origin.git');
  const seed = join(scratch, 'seed');
  const clone = join(scratch, 'clone');
  mkdirSync(origin, { recursive: true });
  git(origin, ['init', '-q', '--bare']);

  mkdirSync(join(seed, 'docs', 'plans'), { recursive: true });
  git(seed, ['init', '-q', '-b', 'main']);
  git(seed, ['config', 'core.autocrlf', 'false']);
  git(seed, ['config', 'user.name', 'Atlas Maintainer']);
  git(seed, ['config', 'user.email', 'maintainer@atlas.example']);

  const indexMd = [
    '# Planning index',
    '',
    '| Document | Read when |',
    '| --- | --- |',
    '| [Atlas](plans/atlas.md) | Active plan |',
    '| [Grove](plans/grove.md) | Reopened plan |',
    '| [Relay](plans/relay.md) | Reopened dropped-only plan |',
    '',
  ].join('\n');

  // Commit 1 on main: Atlas has only Slice 1 merged; Grove is complete; Relay (dropped-only) is complete.
  writeFiles(seed, {
    'docs/plans.md': indexMd,
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Shipped on main',
      '',
      '- **Status:** merged in #10',
      '',
      'Merged.',
      '',
    ].join('\n'),
    'docs/plans/grove.md': [
      '# Grove',
      '',
      '**Status:** complete',
      '',
      '### Slice 1: Shipped on main',
      '',
      '- **Status:** merged in #20',
      '',
      'Merged.',
      '',
    ].join('\n'),
    'docs/plans/relay.md': [
      '# Relay',
      '',
      '**Status:** complete',
      '',
      '### Slice 1: Dropped item',
      '',
      '- **Status:** not kept',
      '',
      'Dropped.',
      '',
    ].join('\n'),
  });
  const baseOid = commitAt(seed, 'feat: initial plans', '2026-12-01T10:00:00Z');
  git(seed, ['branch', 'older-cut', baseOid]);

  // Commit 2 on main: Atlas adds Slice 2 in progress; Grove reopens with Slice 2 proposed; Relay reopens to active.
  writeFiles(seed, {
    'docs/plans/atlas.md': [
      '# Atlas',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Shipped on main',
      '',
      '- **Status:** merged in #10',
      '',
      'Merged.',
      '',
      '### Slice 2: Added on main',
      '',
      '- **Status:** in progress',
      '',
      'Still running on main.',
      '',
    ].join('\n'),
    'docs/plans/grove.md': [
      '# Grove',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Shipped on main',
      '',
      '- **Status:** merged in #20',
      '',
      'Merged.',
      '',
      '### Slice 2: Follow-up added on reopen',
      '',
      '- **Status:** proposed',
      '',
      'Reopened.',
      '',
    ].join('\n'),
    'docs/plans/relay.md': [
      '# Relay',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Dropped item',
      '',
      '- **Status:** not kept',
      '',
      'Reopened.',
      '',
    ].join('\n'),
  });
  commitAt(seed, 'docs: add slice 2 and reopen grove/relay', '2026-12-05T10:00:00Z');

  git(seed, ['remote', 'add', 'origin', origin]);
  git(seed, ['push', '-q', '-u', 'origin', 'main']);
  git(seed, ['push', '-q', 'origin', 'older-cut']);
  git(origin, ['symbolic-ref', 'HEAD', 'refs/heads/main']);

  git(scratch, ['clone', '-q', origin, clone]);
  const cloneRoot = realpathSync.native(clone);
  git(cloneRoot, ['config', 'core.autocrlf', 'false']);
  git(cloneRoot, ['config', 'user.name', 'Atlas Maintainer']);
  git(cloneRoot, ['config', 'user.email', 'maintainer@atlas.example']);
  const now = Date.parse('2026-12-18T12:00:00Z');

  // Case (a): Uncommitted local edit drops Atlas Slice 2 to not kept while origin/main has Slice 2 in progress.
  writeFiles(cloneRoot, {
    'docs/plans/atlas.md': readFileSync(join(cloneRoot, 'docs/plans/atlas.md'), 'utf8')
      .replace('- **Status:** in progress', '- **Status:** not kept'),
  });
  // Case (c): Uncommitted local edit marks reopened Grove and Relay back to complete.
  writeFiles(cloneRoot, {
    'docs/plans/grove.md': readFileSync(join(cloneRoot, 'docs/plans/grove.md'), 'utf8')
      .replace('**Status:** active', '**Status:** complete'),
    'docs/plans/relay.md': readFileSync(join(cloneRoot, 'docs/plans/relay.md'), 'utf8')
      .replace('**Status:** active', '**Status:** complete'),
  });
  const dirtyProj = buildDashboardSnapshot([{ id: 'p', name: 'Atlas', path: cloneRoot }], null, 'p', now).projects[0];
  assert.ok(dirtyProj);
  const dirtyPlans = new Map(present(dirtyProj.slices).plans.map(p => [p.name, p]));
  assert.equal(present(dirtyPlans.get('atlas.md')).completedAt, null, 'uncommitted drop of slice 2 must not fabricate completedAt');
  assert.equal(present(dirtyPlans.get('grove.md')).completedAt, null, 'reopened plan edited locally to complete must not reuse old completedAt');
  assert.equal(present(dirtyPlans.get('relay.md')).completedAt, null, 'reopened dropped-only plan edited locally to complete must not reuse old completedAt');
  assert.equal(dirtyProj.milestones.some(m => m.kind === 'plan-finished'), false);

  // Also test Case (a) & (c) committed on a feature branch ahead of origin/main.
  git(cloneRoot, ['checkout', '-q', '-b', 'local-drop-and-complete']);
  commitAt(cloneRoot, 'docs: drop slice 2 and mark complete locally', '2026-12-06T10:00:00Z');
  const featureProj = buildDashboardSnapshot([{ id: 'p', name: 'Atlas', path: cloneRoot }], null, 'p', now).projects[0];
  assert.ok(featureProj);
  const featurePlans = new Map(present(featureProj.slices).plans.map(p => [p.name, p]));
  assert.equal(present(featurePlans.get('atlas.md')).completedAt, null, 'feature-branch drop of slice 2 must not fabricate completedAt');
  assert.equal(present(featurePlans.get('grove.md')).completedAt, null, 'feature-branch complete on reopened plan must not reuse old completedAt');
  assert.equal(present(featurePlans.get('relay.md')).completedAt, null, 'feature-branch complete on reopened dropped-only plan must not reuse old completedAt');
  assert.equal(featureProj.milestones.some(m => m.kind === 'plan-finished'), false);

  // Case (b): Older feature branch cut before origin/main added Atlas Slice 2 and reopened Grove/Relay.
  git(cloneRoot, ['checkout', '-q', '-b', 'older-feature', 'origin/older-cut']);
  const olderProj = buildDashboardSnapshot([{ id: 'p', name: 'Atlas', path: cloneRoot }], null, 'p', now).projects[0];
  assert.ok(olderProj);
  const olderPlans = new Map(present(olderProj.slices).plans.map(p => [p.name, p]));
  assert.equal(present(olderPlans.get('atlas.md')).completedAt, null, 'older branch missing slice 2 on main must not report finished');
  assert.equal(present(olderPlans.get('grove.md')).completedAt, null, 'older branch before main reopened grove must not report finished');
  assert.equal(present(olderPlans.get('relay.md')).completedAt, null, 'older branch before main reopened relay must not report finished');
  assert.equal(olderProj.milestones.some(m => m.kind === 'plan-finished'), false);
  // Verified mergedAt on Slice 1 still survives cleanly.
  assert.equal(present(present(olderProj.slices).slices.find(s => s.ref === 'atlas/1')).mergedAt, '2026-12-01T10:00:00.000Z');
});

test('preserves mergedAt across status typo fixes and same-commit renames, isolates delete/re-add, and picks highest mergePr', (t) => {
  clearPlanHistoryCache();
  const { root } = initRepo(t, 'atlas-history-edges');

  const t1 = '2026-12-01T10:00:00Z';
  const t2 = '2026-12-02T10:00:00Z';
  const t3 = '2026-12-03T10:00:00Z';
  const t4 = '2026-12-04T10:00:00Z';

  // Commit 1: Create typo-plan, rename-old, and ephemeral plans.
  writeFiles(root, {
    'docs/plans.md': [
      '# Planning index',
      '',
      '| Document | Read when |',
      '| --- | --- |',
      '| [Typo Plan](plans/typo-plan.md) | Typo test |',
      '| [Rename Plan](plans/rename-old.md) | Rename test |',
      '| [Ephemeral Plan](plans/ephemeral.md) | Delete/re-add test |',
      '',
    ].join('\n'),
    'docs/plans/typo-plan.md': [
      '# Typo Plan',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Multi-PR slice',
      '',
      '- **Status:** merged in #9 and #4',
      '',
      'Merged cleanly.',
      '',
    ].join('\n'),
    'docs/plans/rename-old.md': [
      '# Rename Plan',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Kept across rename',
      '',
      '- **Status:** merged in #31',
      '',
      'Shipped before rename.',
      '',
      '### Slice 2: Running across rename',
      '',
      '- **Status:** in progress',
      '',
      'Active.',
      '',
    ].join('\n'),
    'docs/plans/ephemeral.md': [
      '# Ephemeral Plan',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Original incarnation',
      '',
      '- **Status:** merged in #1',
      '',
      'Original.',
      '',
    ].join('\n'),
  });
  commitAt(root, 'feat: seed edge-case plans', t1);

  // Commit 2: Introduce trailing-period typo on typo-plan, delete ephemeral.md, and rename rename-old -> rename-new with heading edit.
  writeFiles(root, {
    'docs/plans.md': [
      '# Planning index',
      '',
      '| Document | Read when |',
      '| --- | --- |',
      '| [Typo Plan](plans/typo-plan.md) | Typo test |',
      '| [Renamed Plan](plans/rename-new.md) | Rename test |',
      '',
    ].join('\n'),
    'docs/plans/typo-plan.md': [
      '# Typo Plan',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Multi-PR slice',
      '',
      '- **Status:** merged in #9 and #4.',
      '',
      'Accidental trailing period.',
      '',
    ].join('\n'),
    'docs/plans/rename-new.md': [
      '# Renamed Plan',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Kept across rename',
      '',
      '- **Status:** merged in #31',
      '',
      'Shipped before rename, title updated.',
      '',
      '### Slice 2: Running across rename',
      '',
      '- **Status:** in progress',
      '',
      'Active.',
      '',
    ].join('\n'),
  });
  unlinkSync(join(root, 'docs/plans/rename-old.md'));
  unlinkSync(join(root, 'docs/plans/ephemeral.md'));
  commitAt(root, 'docs: typo, rename, and delete ephemeral', t2);

  // Commit 3: Fix trailing-period typo on typo-plan and re-add a brand-new ephemeral.md with Slice 1 merged in #1.
  writeFiles(root, {
    'docs/plans.md': [
      '# Planning index',
      '',
      '| Document | Read when |',
      '| --- | --- |',
      '| [Typo Plan](plans/typo-plan.md) | Typo test |',
      '| [Renamed Plan](plans/rename-new.md) | Rename test |',
      '| [Ephemeral Plan](plans/ephemeral.md) | Delete/re-add test |',
      '',
    ].join('\n'),
    'docs/plans/typo-plan.md': [
      '# Typo Plan',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Multi-PR slice',
      '',
      '- **Status:** merged in #9 and #4',
      '',
      'Fixed typo.',
      '',
    ].join('\n'),
    'docs/plans/ephemeral.md': [
      '# Ephemeral Plan (New)',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Brand new incarnation',
      '',
      '- **Status:** merged in #1',
      '',
      'Fresh plan at reused filename.',
      '',
    ].join('\n'),
  });
  commitAt(root, 'docs: fix typo and re-add ephemeral', t3);

  // Commit 4: Delete an unrelated plan and add a different plan in the same commit to verify non-renames do not carry history.
  writeFiles(root, {
    'docs/plans.md': [
      '# Planning index',
      '',
      '| Document | Read when |',
      '| --- | --- |',
      '| [Typo Plan](plans/typo-plan.md) | Typo test |',
      '| [Renamed Plan](plans/rename-new.md) | Rename test |',
      '| [Fresh Plan](plans/fresh-plan.md) | Unrelated add |',
      '',
    ].join('\n'),
    'docs/plans/fresh-plan.md': [
      '# Fresh Plan',
      '',
      '**Status:** active',
      '',
      '### Slice 1: Completely different work',
      '',
      '- **Status:** merged in #88',
      '',
      'Brand new.',
      '',
    ].join('\n'),
  });
  unlinkSync(join(root, 'docs/plans/ephemeral.md'));
  commitAt(root, 'docs: replace ephemeral with unrelated fresh-plan', t4);

  const now = Date.parse('2026-12-18T12:00:00Z');
  const projAtT3 = buildDashboardSnapshot([{ id: 'p', name: 'Atlas', path: root }], null, 'p', now).projects[0];
  assert.ok(projAtT3);
  const plansAtT4 = new Map(present(projAtT3.slices).plans.map(p => [p.name, p]));
  const slicesAtT4 = new Map(present(projAtT3.slices).slices.map(s => [s.ref, s]));

  // Typo fix preserved original T1 mergedAt and highest PR number (#9 over #4).
  assert.equal(present(slicesAtT4.get('typo-plan/1')).mergedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(present(slicesAtT4.get('typo-plan/1')).mergePr, 9);
  assert.equal(present(plansAtT4.get('typo-plan.md')).completedAt, '2026-12-01T10:00:00.000Z');

  // Same-commit rename preserved original T1 createdAt, Slice 1 mergedAt, and Slice 2 startedAt.
  assert.equal(present(plansAtT4.get('rename-new.md')).startedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(present(slicesAtT4.get('rename-new/1')).mergedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(present(slicesAtT4.get('rename-new/1')).mergePr, 31);
  assert.equal(present(slicesAtT4.get('rename-new/2')).startedAt, '2026-12-01T10:00:00.000Z');

  // Unrelated same-commit D+A started fresh at T4.
  assert.equal(present(plansAtT4.get('fresh-plan.md')).startedAt, '2026-12-04T10:00:00.000Z');
  assert.equal(present(slicesAtT4.get('fresh-plan/1')).mergedAt, '2026-12-04T10:00:00.000Z');

  // Verify delete/re-add isolation directly at commit 3's OID: ephemeral.md gets T3 (not stale T1).
  const t3Oid = git(root, ['rev-parse', 'HEAD~1']).trim();
  const histAtT3 = readPlanHistory(root, t3Oid);
  const ephemeralHist = histAtT3.plans.get('ephemeral.md');
  assert.ok(ephemeralHist);
  assert.equal(ephemeralHist.createdAt, '2026-12-03T10:00:00.000Z');
  assert.equal(present(ephemeralHist.slices.get('1')).mergedByPrSet.get('1'), '2026-12-03T10:00:00.000Z');
});
