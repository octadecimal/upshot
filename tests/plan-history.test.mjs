import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir as tempRoot } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  clearPlanHistoryCache,
  getPlanHistoryCacheStats,
  parseAuthorizedOnUtc,
  prSetKey,
  readPlanHistory,
} from '../tools/dashboard/plan-history.mjs';
import { loadProjectPlans } from '../tools/dashboard/plan-source.mjs';
import {
  mergeAttempt,
  publishObservation,
  readObservations,
  sanitizeAttempt,
  sanitizeMilestone,
} from '../tools/dashboard/observations.mjs';
import { openRegistry } from '../tools/dashboard/registry.mjs';
import { buildSliceSnapshot } from '../tools/dashboard/slice-browser.mjs';
import { buildDashboardSnapshot } from '../tools/dashboard/snapshot.mjs';
import { sanitizeOverlayEvidence, stageDashboard } from '../tools/dashboard/stage.mjs';

const cliPath = fileURLToPath(new URL('../tools/upshot.mjs', import.meta.url));

function git(cwd, args, extraEnv = {}) {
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

function commitAt(cwd, message, isoDate, extraEnv = {}) {
  git(cwd, ['add', '-A']);
  git(cwd, ['commit', '-q', '-m', message], {
    GIT_AUTHOR_DATE: isoDate,
    GIT_COMMITTER_DATE: isoDate,
    ...extraEnv,
  });
  return git(cwd, ['rev-parse', 'HEAD']).trim();
}

function initRepo(t, name = 'atlas') {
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

function writeFiles(root, files) {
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
  const plansByName = new Map(project.slices.plans.map(p => [p.name, p]));
  const slicesByRef = new Map(project.slices.slices.map(s => [s.ref, s]));

  // Atlas Core plan + slices
  const atlasPlan = plansByName.get('atlas-core.md');
  assert.equal(atlasPlan.state, 'complete');
  assert.equal(atlasPlan.startedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(atlasPlan.completedAt, '2026-12-08T12:00:00.000Z');
  assert.equal('mergePr' in atlasPlan, false);

  const s1 = slicesByRef.get('atlas-core/1');
  assert.equal(s1.authorizedAt, '2026-12-02T11:30:00.000Z');
  assert.equal(s1.startedAt, '2026-12-03T09:15:00.000Z');
  assert.equal(s1.mergedAt, '2026-12-05T16:45:00.000Z');
  assert.equal(s1.mergePr, 43);

  const s2 = slicesByRef.get('atlas-core/2');
  assert.equal(s2.authorizedAt, '2026-12-02T11:30:00.000Z');
  assert.equal(s2.startedAt, '2026-12-06T08:00:00.000Z');
  assert.equal(s2.mergedAt, '2026-12-07T18:20:00.000Z');
  assert.equal(s2.mergePr, 44);

  const s3 = slicesByRef.get('atlas-core/3');
  assert.equal(s3.state, 'not kept');
  assert.equal(s3.authorizedAt, null);
  assert.equal(s3.startedAt, null);
  assert.equal(s3.mergedAt, null);
  assert.equal(s3.mergePr, null);

  // Grove Archive (not kept + superseded only) uses its verified **Status:** complete commit timestamp.
  const grovePlan = plansByName.get('grove-archive.md');
  assert.equal(grovePlan.state, 'complete');
  assert.equal(grovePlan.startedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(grovePlan.completedAt, '2026-12-09T13:10:00.000Z');

  // Relay Auto (active plan where all non-not-kept slices are verified merged) falls back to max(slice.mergedAt).
  const relayPlan = plansByName.get('relay-auto.md');
  assert.equal(relayPlan.state, 'active');
  assert.equal(relayPlan.completedAt, '2026-12-10T15:05:00.000Z');
  assert.equal(slicesByRef.get('relay-auto/1').mergedAt, '2026-12-10T15:05:00.000Z');
  assert.equal(slicesByRef.get('relay-auto/1').mergePr, 52);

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
  const branchS1 = branchSnap.slices.slices.find(s => s.ref === 'atlas/1');
  const branchS2 = branchSnap.slices.slices.find(s => s.ref === 'atlas/2');
  const branchPlan = branchSnap.slices.plans[0];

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
  assert.equal(dirtySnap.slices.slices[0].mergedAt, null);
  assert.equal(dirtySnap.slices.slices[0].mergePr, 77);
  assert.equal(dirtySnap.slices.plans[0].completedAt, null);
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
  const shallowS1 = shallowSnap.slices.slices.find(s => s.ref === 'grove/1');
  const shallowS2 = shallowSnap.slices.slices.find(s => s.ref === 'grove/2');
  const shallowEmptyPlan = shallowSnap.slices.plans.find(p => p.name === 'empty-done.md');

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
  assert.equal(nonGitSnap.slices.slices.find(s => s.ref === 'grove/1').mergePr, 21);
  assert.equal(nonGitSnap.slices.slices.find(s => s.ref === 'grove/1').mergedAt, null);
  assert.equal(nonGitSnap.slices.slices.find(s => s.ref === 'grove/2').authorizedAt, '2026-12-14T00:00:00.000Z');
  assert.equal(nonGitSnap.slices.plans.find(p => p.name === 'empty-done.md').completedAt, null);

  // 3. Timed-out Git call degrades cleanly to empty history without throwing.
  const headOid = git(origin, ['rev-parse', 'HEAD']).trim();
  const originRoot = realpathSync.native(origin);
  const timedOut = readPlanHistory(originRoot, headOid, {
    runGitTextImpl: () => 'false\n',
    runGitBufferImpl: () => {
      const err = new Error('Command timed out');
      err.code = 'ETIMEDOUT';
      throw err;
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
  assert.equal(first.projects[0].slices.slices[0].mergedAt, '2026-12-12T10:00:00.000Z');

  // Second snapshot against unchanged commitOid hits cache.
  const second = buildDashboardSnapshot([{ id: 'p1', name: 'Atlas', path: root }], null, 'p1', now + 60_000);
  assert.equal(getPlanHistoryCacheStats().misses, 1);
  assert.equal(getPlanHistoryCacheStats().hits, 1);
  assert.equal(second.projects[0].slices.slices[0].mergedAt, '2026-12-12T10:00:00.000Z');

  // Advancing HEAD causes a cache miss and reads the new commit.
  writeFiles(root, {
    'docs/plans/atlas.md': '# Atlas\n\n**Status:** complete\n\n### Slice 1: One\n\n- **Status:** merged in #12\n\nDone.\n',
  });
  commitAt(root, 'docs: complete atlas', '2026-12-13T10:00:00Z');
  const third = buildDashboardSnapshot([{ id: 'p1', name: 'Atlas', path: root }], null, 'p1', now + 120_000);
  assert.equal(getPlanHistoryCacheStats().misses, 2);
  assert.equal(getPlanHistoryCacheStats().hits, 1);
  assert.equal(third.projects[0].slices.plans[0].completedAt, '2026-12-13T10:00:00.000Z');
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
  const storedAttempt2 = stored.projects[0].assignments.find(a => a.attemptId === 'attempt-2');
  assert.equal(storedAttempt2.state, 'completed');
  assert.equal(storedAttempt2.startedAt, tRetryStart);
  assert.equal(storedAttempt2.ciGreenAt, tCiGreen);

  const snapFromStore = buildDashboardSnapshot([entry], stored, entry.id, now);
  const projFromStore = snapFromStore.projects[0];
  // Slice startedAt aggregates earliest attempt startedAt across retries (t1 < Git commit).
  assert.equal(projFromStore.slices.slices[0].startedAt, '2026-12-16T09:00:00.000Z');
  assert.equal(projFromStore.slices.plans[0].startedAt, '2026-12-16T09:00:00.000Z');
  // Projected task preserves both prOpenedAt from attempt-1 and ciGreenAt from post-terminal attempt-2.
  assert.equal(projFromStore.tasks[0].prOpenedAt, '2026-12-16T09:30:00.000Z');
  assert.equal(projFromStore.tasks[0].ciGreenAt, '2026-12-16T11:45:00.000Z');
  // Milestones include both pr-opened (from retried attempt-1) and ci-green (from attempt-2).
  assert.deepEqual(
    projFromStore.milestones.map(m => ({ kind: m.kind, at: m.at, plan: m.plan, sliceRef: m.sliceRef })),
    [
      { kind: 'pr-opened', at: '2026-12-16T09:30:00.000Z', plan: 'atlas.md', sliceRef: 'atlas/1' },
      { kind: 'ci-green', at: '2026-12-16T11:45:00.000Z', plan: 'atlas.md', sliceRef: 'atlas/1' },
    ],
  );

  // Direct --observations / buildDashboardSnapshot() and stageDashboard() independently strip unsafe milestones.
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

  const sanitizedOverlay = sanitizeOverlayEvidence(overlayInput, [entry], now);
  const overlayMilestones = sanitizedOverlay.projects[0].milestones;
  assert.equal(overlayMilestones.some(m => JSON.stringify(m).includes('UNSAFE')), false);
  assert.equal(overlayMilestones.some(m => JSON.stringify(m).includes('X'.repeat(121))), false);
  assert.equal(overlayMilestones.some(m => m.kind === 'deploy-prod'), false);

  const directSnap = buildDashboardSnapshot([entry], overlayInput, entry.id, now);
  const directProj = directSnap.projects[0];
  assert.equal(directProj.tasks[0].prOpenedAt, undefined);
  assert.equal(directProj.tasks[0].ciGreenAt, undefined);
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

  // Verify direct CLI --observations + --stage produces sanitized dashboard.html and overlay-evidence.json.
  const obsFile = join(scratch, 'direct-obs.json');
  writeFileSync(obsFile, JSON.stringify(overlayInput), 'utf8');
  const cliRes = spawnSync(
    process.execPath,
    [cliPath, 'dashboard', 'snapshot', '--observations', obsFile, '--stage'],
    { cwd: scratch, env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: 'utf8' },
  );
  assert.equal(cliRes.status, 0, cliRes.stderr);
  const parsedOut = JSON.parse(cliRes.stdout);
  const stagedHtml = readFileSync(join(parsedOut.sessionDir, 'content', 'dashboard.html'), 'utf8');
  assert.doesNotMatch(stagedHtml, /UNSAFE|Foreign slice|Foreign plan|deploy-prod/);
  assert.ok(stagedHtml.includes('PR #55 opened'));

  // Unit check sanitizeAttempt & mergeAttempt & sanitizeMilestone directly.
  assert.equal(sanitizeMilestone({ kind: 'pr-opened', at: now + 1 }, now), null);
  assert.equal(sanitizeAttempt({ id: 't', attemptId: 'a', state: 'started', prOpenedAt: now + 5 }, now, now).prOpenedAt, undefined);
  const map = new Map();
  mergeAttempt(map, { id: 't', attemptId: 'a', state: 'completed', observedAt: tCompleted, firstObservedAt: t1, startedAt: t1, prOpenedAt: tPrOpen });
  mergeAttempt(map, { id: 't', attemptId: 'a', state: 'completed', observedAt: tCiGreen, firstObservedAt: tCiGreen, ciGreenAt: tCiGreen });
  assert.equal(map.get('a').startedAt, t1);
  assert.equal(map.get('a').prOpenedAt, tPrOpen);
  assert.equal(map.get('a').ciGreenAt, tCiGreen);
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

  assert.equal(snap.plans[0].state, 'active');
  assert.equal(snap.plans[0].startedAt, '2026-12-15T00:00:00.000Z');
  assert.equal(snap.plans[0].completedAt, null);
  assert.equal('mergePr' in snap.plans[0], false);

  assert.equal(snap.slices[0].mergePr, 12);
  assert.equal(snap.slices[0].mergedAt, null);
  assert.equal(snap.slices[0].startedAt, null);
  assert.equal(snap.slices[1].authorizedAt, '2026-12-15T00:00:00.000Z');
  assert.equal(snap.slices[1].mergePr, null);
  assert.equal(snap.slices[2].authorizedAt, null);
  assert.equal(snap.slices[2].startedAt, null);
  assert.equal(snap.slices[2].mergedAt, null);
  assert.equal(snap.slices[2].mergePr, null);
});
