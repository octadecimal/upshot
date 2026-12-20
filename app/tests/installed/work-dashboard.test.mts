import { decode, field, list, present, textValue } from './assertions.mts';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir as tempRoot } from 'node:os';
import { join } from 'node:path';
import * as url from 'node:url';
import test, { type TestContext } from 'node:test';

import { buildDashboardSnapshot } from '../../../dist/cli.mjs';
import { resolveDisabledFilterConfigArgs } from '../../../dist/cli.mjs';
import { inspectProjectWorktrees, MAX_WORKTREES, parseWorktreePorcelainZ } from '../../../dist/cli.mjs';

import { canonicalPath, linkedWorktreeKey, openRegistry } from '../../../dist/cli.mjs';
import { runDashboard } from '../../../dist/cli.mjs';

function runGit(cwd: string, args: readonly string[], { input, env }: { input?: string; env?: NodeJS.ProcessEnv } = {}) {
  const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  return execFileSync('git', ['-C', cwd, ...args], {
    env: {
      ...cleanEnv,
      GIT_AUTHOR_NAME: 'Test User',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test User',
      GIT_COMMITTER_EMAIL: 'test@example.com',
      GIT_TERMINAL_PROMPT: '0',
      ...env,
    },
    input,
    encoding: 'utf8',
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
}

function writePlanTree(root: string, plans: { slug: string; title: string; sliceTitle: string; sliceStatus?: string; extraBody?: string }[], { crlf = false } = {}) {
  const nl = crlf ? '\r\n' : '\n';
  mkdirSync(join(root, 'docs', 'plans'), { recursive: true });
  const rows = plans.map(({ slug, title }) => `| [${title}](plans/${slug}.md) | active |`).join(nl);
  const index = [
    '# Planning index',
    '',
    '| Plan | Status |',
    '| --- | --- |',
    rows,
    '',
  ].join(nl);
  writeFileSync(join(root, 'docs', 'plans.md'), index, 'utf8');
  for (const plan of plans) {
    const body = [
      `# ${plan.title}`,
      '',
      '**Status:** active',
      '',
      `### Slice 1: ${plan.sliceTitle}`,
      '',
      `- **Status:** ${plan.sliceStatus ?? 'proposed'}`,
      '',
      plan.extraBody ?? '**Outcome** Plan slice outcome.',
      '',
    ].join(nl);
    writeFileSync(join(root, 'docs', 'plans', `${plan.slug}.md`), body, 'utf8');
  }
}

function makeTempDir(t: TestContext, prefix = 'upshot-plan-source-') {
  const dir = realpathSync.native(mkdtempSync(join(tempRoot(), prefix)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function initRemoteAndClone(t: TestContext, { defaultBranch = 'main', partial = false } = {}) {
  const scratch = makeTempDir(t);
  const bare = join(scratch, 'origin.git');
  const seed = join(scratch, 'seed');
  const clone = join(scratch, 'clone');
  mkdirSync(bare);
  mkdirSync(seed);
  runGit(bare, ['init', '--bare', '-b', defaultBranch]);
  if (partial) {
    runGit(bare, ['config', 'uploadpack.allowFilter', 'true']);
    runGit(bare, ['config', 'uploadpack.allowAnySHA1InWant', 'true']);
  }
  runGit(seed, ['init', '-b', defaultBranch]);
  writePlanTree(seed, [{ slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' }]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'chore: initial plans']);
  runGit(seed, ['remote', 'add', 'origin', bare]);
  runGit(seed, ['push', '-u', 'origin', defaultBranch]);

  const cloneUrl = partial ? url.pathToFileURL(bare).href : bare;
  const cloneArgs = partial
    ? ['clone', '--filter=blob:none', cloneUrl, clone]
    : ['clone', cloneUrl, clone];
  runGit(scratch, cloneArgs);

  return {
    scratch,
    bare,
    seed: realpathSync.native(seed),
    clone: realpathSync.native(clone),
  };
}

test('clean default checkout behind origin/main reads fresh plans from local Git ref via linked worktree without touching .git/index', (t) => {
  const { scratch, clone } = initRemoteAndClone(t);
  const worktree = join(scratch, 'wt-build');
  runGit(clone, ['worktree', 'add', '-b', 'wt-feature', worktree, 'origin/main']);
  writePlanTree(worktree, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice', sliceStatus: 'merged in #10' },
    {
      slug: 'beta',
      title: 'Beta — freshness · ✓',
      sliceTitle: 'Fresh remote slice — UTF-8',
      sliceStatus: 'in progress',
      extraBody: '**Outcome** Fresh plan with UTF-8 — ✓ and CRLF.',
    },
  ], { crlf: true });
  runGit(worktree, ['add', '.']);
  runGit(worktree, ['commit', '-m', 'feat: add beta plan']);
  runGit(worktree, ['push', 'origin', 'HEAD:main']);

  // Touch an unchanged tracked plan file to bump mtime before snapshot; .git/index must stay byte-identical.
  const indexPath = join(clone, '.git', 'index');
  const indexBefore = readFileSync(indexPath);
  const future = new Date(Date.now() + 120_000);
  utimesSync(join(clone, 'docs', 'plans.md'), future, future);

  const now = Date.parse('2026-12-17T12:00:00Z');
  const snapshot = buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, now);
  const project = snapshot.projects[0];
  assert.ok(project);

  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, undefined);
  assert.deepEqual(present(project.slices).plans.map(plan => plan.name), ['alpha.md', 'beta.md']);
  assert.equal(present(present(project.slices).plans[1]).title, 'Beta — freshness · ✓');
  assert.equal(present(present(project.slices).slices.find(s => s.ref === 'beta/1')).title, 'Fresh remote slice — UTF-8');
  assert.equal(present(project.progress).completed, 1);
  assert.equal(present(project.progress).inProgress, 1);
  assert.deepEqual(readFileSync(indexPath), indexBefore, '.git/index must remain byte-identical');
});

test('partial clone with missing remote plan blob runs no lazy fetch and falls back to working tree', (t) => {
  const { seed, clone } = initRemoteAndClone(t, { partial: true });
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'remote-only', title: 'Remote only plan', sliceTitle: 'Missing blob slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: remote-only plan']);
  runGit(seed, ['push', 'origin', 'main']);

  // Fetch metadata (commits/trees) into the partial clone without fetching the new blob.
  runGit(clone, ['fetch', 'origin']);
  const missingBlobOid = runGit(clone, ['rev-parse', 'origin/main:docs/plans/remote-only.md']).trim();
  assert.throws(
    () => runGit(clone, ['cat-file', '-e', missingBlobOid], { env: { GIT_NO_LAZY_FETCH: '1' } }),
    'blob should start missing in partial clone',
  );

  const snapshot = buildDashboardSnapshot([{ id: 'p1', name: 'Partial', path: clone }], null, undefined, Date.now());
  const project = snapshot.projects[0];
  assert.ok(project);

  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, undefined);
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.equal(project.sources.plansBehindRef, 'origin/main');
  assert.deepEqual(present(project.slices).plans.map(plan => plan.name), ['alpha.md']);
  assert.throws(
    () => runGit(clone, ['cat-file', '-e', missingBlobOid], { env: { GIT_NO_LAZY_FETCH: '1' } }),
    'snapshot must not lazy-fetch missing blob',
  );
});

test('dirty plans, untracked draft with status.showUntrackedFiles=no, ahead, detached HEAD, and non-default branch keep working tree', (t) => {
  const { seed, clone } = initRemoteAndClone(t);
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'beta', title: 'Beta plan', sliceTitle: 'Remote slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: add beta']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  // 1. Dirty docs/plans.md keeps working tree.
  const originalIndex = readFileSync(join(clone, 'docs', 'plans.md'), 'utf8');
  writeFileSync(join(clone, 'docs', 'plans.md'), originalIndex + '\n', 'utf8');
  let project = buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(present(project).sources.plans, 'available');
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, 'origin/main');
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md']);
  writeFileSync(join(clone, 'docs', 'plans.md'), originalIndex, 'utf8');

  // 2. Untracked docs/plans/draft.md even when status.showUntrackedFiles=no keeps working tree.
  runGit(clone, ['config', 'status.showUntrackedFiles', 'no']);
  const draftPath = join(clone, 'docs', 'plans', 'draft.md');
  writeFileSync(draftPath, '# Draft\n\n**Status:** proposed\n\n### Slice 1: Draft slice\n\n- **Status:** proposed\n', 'utf8');
  project = present(buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, 'origin/main');
  assert.ok(present(present(project).slices).plans.some(plan => plan.name === 'draft.md'));
  rmSync(draftPath);
  runGit(clone, ['config', '--unset', 'status.showUntrackedFiles']);

  // 3. Non-default branch behind origin/main keeps working tree.
  runGit(clone, ['checkout', '-b', 'topic']);
  project = present(buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, 'origin/main');
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md']);

  // 4. Detached HEAD behind origin/main keeps working tree.
  runGit(clone, ['checkout', '--detach', 'HEAD']);
  project = present(buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, 'origin/main');

  // 5. Ahead > 0 on main keeps working tree.
  runGit(clone, ['checkout', 'main']);
  writeFileSync(join(clone, 'local.txt'), 'local commit\n', 'utf8');
  runGit(clone, ['add', 'local.txt']);
  runGit(clone, ['commit', '-m', 'chore: local commit']);
  project = present(buildDashboardSnapshot([{ id: 'p1', name: 'Demo', path: clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, 'origin/main');
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md']);
});

test('default-branch resolution handles unset origin/HEAD on feature and stale origin/HEAD -> origin/master on main', (t) => {
  // Case A: origin/HEAD unset, clean feature branch behind origin/feature keeps working tree with no behind metadata.
  const envA = initRemoteAndClone(t);
  runGit(envA.seed, ['checkout', '-b', 'feature']);
  runGit(envA.seed, ['push', '-u', 'origin', 'feature']);
  runGit(envA.clone, ['fetch', 'origin']);
  runGit(envA.clone, ['checkout', '-b', 'feature', '--track', 'origin/feature']);
  writePlanTree(envA.seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'feature-plan', title: 'Feature plan', sliceTitle: 'Feature slice' },
  ]);
  runGit(envA.seed, ['add', '.']);
  runGit(envA.seed, ['commit', '-m', 'feat: feature plan']);
  runGit(envA.seed, ['push', 'origin', 'feature']);
  runGit(envA.clone, ['fetch', 'origin']);
  runGit(envA.clone, ['symbolic-ref', '-d', 'refs/remotes/origin/HEAD']);

  let project = buildDashboardSnapshot([{ id: 'a', name: 'A', path: envA.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(present(project).sources.plans, 'available');
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, undefined);
  assert.equal(present(project).sources.plansBehindRef, undefined);
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md']);

  // Case B: stale origin/HEAD -> origin/master while on main behind origin/main resolves origin/main.
  const envB = initRemoteAndClone(t, { defaultBranch: 'master' });
  runGit(envB.seed, ['checkout', '-b', 'main']);
  runGit(envB.seed, ['push', '-u', 'origin', 'main']);
  runGit(envB.clone, ['fetch', 'origin']);
  runGit(envB.clone, ['checkout', '-b', 'main', '--track', 'origin/main']);
  // Advance origin/main while origin/HEAD still points to stale origin/master.
  writePlanTree(envB.seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'renamed', title: 'Renamed default plan', sliceTitle: 'Main branch slice' },
  ]);
  runGit(envB.seed, ['add', '.']);
  runGit(envB.seed, ['commit', '-m', 'feat: plan on renamed main']);
  runGit(envB.seed, ['push', 'origin', 'main']);
  runGit(envB.clone, ['fetch', 'origin']);
  assert.equal(
    runGit(envB.clone, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']).trim(),
    'refs/remotes/origin/master',
  );

  project = present(buildDashboardSnapshot([{ id: 'b', name: 'B', path: envB.clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plans, 'available');
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, undefined);
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md', 'renamed.md']);

  // Case C: dangling origin/HEAD while on main behind origin/main ignores dangling ref and resolves origin/main.
  runGit(envB.clone, ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/does-not-exist']);
  project = present(buildDashboardSnapshot([{ id: 'c', name: 'C', path: envB.clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plans, 'available');
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md', 'renamed.md']);
});

test('remote plans exceeding 1 MiB load completely without ENOBUFS', (t) => {
  const { seed, clone } = initRemoteAndClone(t);
  const largeParagraph = 'A'.repeat(4096);
  const largeBody = Array.from({ length: 300 }, (_, i) => `Paragraph ${String(i)}: ${largeParagraph}`).join('\n\n');
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'large', title: 'Large remote plan', sliceTitle: 'Big payload slice', extraBody: `**Outcome** Large plan.\n\n${largeBody}` },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: add >1 MiB plan']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  const project = buildDashboardSnapshot([{ id: 'big', name: 'Big', path: clone }], null, undefined, Date.now()).projects[0];
  assert.ok(project);
  assert.equal(project.sources.plans, 'available');
  assert.equal(project.sources.plansRef, 'origin/main');
  assert.equal(project.sources.plansCheckoutBehind, 1);
  assert.deepEqual(present(project.slices).plans.map(plan => plan.name), ['alpha.md', 'large.md']);
  assert.equal(present(present(project.slices).slices.find(s => s.ref === 'large/1')).title, 'Big payload slice');
});

test('remote ref refuses 120000 symlink and 160000 gitlink, and reports missing docs/plans.md with plansRef', (t) => {
  // 1. Symlink (120000) in docs/plans/ on remote ref refuses the tree.
  const envSym = initRemoteAndClone(t);
  const targetOid = runGit(envSym.seed, ['hash-object', '-w', '--stdin'], { input: '/etc/passwd' }).trim();
  runGit(envSym.seed, ['update-index', '--add', '--cacheinfo', `120000,${targetOid},docs/plans/escape.md`]);
  runGit(envSym.seed, ['commit', '-m', 'test: add symlink plan']);
  runGit(envSym.seed, ['push', 'origin', 'main']);
  runGit(envSym.clone, ['fetch', 'origin']);

  let project = buildDashboardSnapshot([{ id: 's', name: 'Sym', path: envSym.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(present(project).slices, null);
  assert.equal(present(project).sources.plans, 'unavailable');
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, undefined);
  assert.equal(present(project).sources.plansBehindRef, undefined);

  // 2. Gitlink (160000) in docs/plans/ on remote ref refuses the tree.
  const envLink = initRemoteAndClone(t);
  const headOid = runGit(envLink.seed, ['rev-parse', 'HEAD']).trim();
  runGit(envLink.seed, ['update-index', '--add', '--cacheinfo', `160000,${headOid},docs/plans/sub.md`]);
  runGit(envLink.seed, ['commit', '-m', 'test: add gitlink plan']);
  runGit(envLink.seed, ['push', 'origin', 'main']);
  runGit(envLink.clone, ['fetch', 'origin']);

  project = present(buildDashboardSnapshot([{ id: 'g', name: 'Gitlink', path: envLink.clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).slices, null);
  assert.equal(present(project).sources.plans, 'unavailable');
  assert.equal(present(project).sources.plansRef, undefined);

  // 3. Missing docs/plans.md on remote ref returns unavailable with plansRef and plansCheckoutBehind.
  const envMissing = initRemoteAndClone(t);
  runGit(envMissing.seed, ['rm', 'docs/plans.md']);
  runGit(envMissing.seed, ['commit', '-m', 'chore: remove planning index']);
  runGit(envMissing.seed, ['push', 'origin', 'main']);
  runGit(envMissing.clone, ['fetch', 'origin']);

  project = present(buildDashboardSnapshot([{ id: 'm', name: 'Missing', path: envMissing.clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).slices, null);
  assert.equal(present(project).sources.plans, 'unavailable');
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, undefined);

  // 4. Symlink (120000) at docs/plans directory itself on remote ref refuses the tree without setting plansRef.
  const envDirSym = initRemoteAndClone(t);
  runGit(envDirSym.seed, ['rm', '-r', 'docs/plans']);
  const dirTargetOid = runGit(envDirSym.seed, ['hash-object', '-w', '--stdin'], { input: '../../../outside' }).trim();
  runGit(envDirSym.seed, ['update-index', '--add', '--cacheinfo', `120000,${dirTargetOid},docs/plans`]);
  runGit(envDirSym.seed, ['commit', '-m', 'test: symlink docs/plans dir']);
  runGit(envDirSym.seed, ['push', 'origin', 'main']);
  runGit(envDirSym.clone, ['fetch', 'origin']);

  project = present(buildDashboardSnapshot([{ id: 'ds', name: 'DirSym', path: envDirSym.clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).slices, null);
  assert.equal(present(project).sources.plans, 'unavailable');
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, undefined);
  assert.equal(present(project).sources.plansBehindRef, undefined);
});

test('git status never invokes core.fsmonitor daemons/scripts or clean filters on touched plan files', (t) => {
  const { scratch, seed, clone } = initRemoteAndClone(t);
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'fresh', title: 'Fresh plan', sliceTitle: 'Fresh slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: add fresh plan']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  // 1. Built-in core.fsmonitor=true must not start fsmonitor--daemon or create .git/fsmonitor--daemon.
  runGit(clone, ['config', 'core.fsmonitor', 'true']);
  let project = buildDashboardSnapshot([{ id: 'fm1', name: 'FM1', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(existsSync(join(clone, '.git', 'fsmonitor--daemon')), false);

  // 2. External core.fsmonitor script and filter.<x>.clean script must not execute when a tracked plan is touched.
  const spyScript = join(scratch, 'spy.mjs');
  const fsMarker = join(scratch, 'fsmonitor-ran.txt');
  const filterMarker = join(scratch, 'filter-ran.txt');
  writeFileSync(spyScript, "import { writeFileSync } from 'node:fs'; writeFileSync(process.argv[2], 'ran');\n", 'utf8');
  const nodeExe = process.execPath.replace(/\\/g, '/');
  const scriptPosix = spyScript.replace(/\\/g, '/');
  runGit(clone, ['config', 'core.fsmonitor', `"${nodeExe}" "${scriptPosix}" "${fsMarker.replace(/\\/g, '/')}"`]);
  runGit(clone, ['config', 'filter.spy.clean', `"${nodeExe}" "${scriptPosix}" "${filterMarker.replace(/\\/g, '/')}"`]);
  runGit(clone, ['config', 'filter.spy.required', 'true']);
  mkdirSync(join(clone, '.git', 'info'), { recursive: true });
  writeFileSync(join(clone, '.git', 'info', 'attributes'), '*.md filter=spy\n', 'utf8');

  const future = new Date(Date.now() + 180_000);
  utimesSync(join(clone, 'docs', 'plans.md'), future, future);

  project = present(buildDashboardSnapshot([{ id: 'fm2', name: 'FM2', path: clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(existsSync(fsMarker), false, 'core.fsmonitor script must not execute');
  assert.equal(existsSync(filterMarker), false, 'filter.spy.clean script must not execute');
});

test('ignored draft plans, skip-worktree, and assume-unchanged edits keep the working tree', (t) => {
  const { seed, clone } = initRemoteAndClone(t);
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'remote', title: 'Remote plan', sliceTitle: 'Remote slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: remote plan']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  // 1. Draft plan excluded via .git/info/exclude must keep the working tree.
  mkdirSync(join(clone, '.git', 'info'), { recursive: true });
  const excludePath = join(clone, '.git', 'info', 'exclude');
  writeFileSync(excludePath, 'docs/plans/excluded-draft.md\n', 'utf8');
  const draftPath = join(clone, 'docs', 'plans', 'excluded-draft.md');
  writeFileSync(draftPath, '# Excluded draft\n\n**Status:** proposed\n\n### Slice 1: Local draft\n\n- **Status:** proposed\n', 'utf8');
  let project = buildDashboardSnapshot([{ id: 'ig', name: 'Ignored', path: clone }], null, undefined, Date.now()).projects[0];
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, 'origin/main');
  assert.ok(present(present(project).slices).plans.some(plan => plan.name === 'excluded-draft.md'));
  rmSync(draftPath);
  writeFileSync(excludePath, '', 'utf8');

  // 2. Plan file marked --skip-worktree with local edit must keep the working tree.
  const planPath = join(clone, 'docs', 'plans', 'alpha.md');
  const originalPlan = readFileSync(planPath, 'utf8');
  runGit(clone, ['update-index', '--skip-worktree', 'docs/plans/alpha.md']);
  writeFileSync(planPath, originalPlan.replace('Initial slice', 'Local skip-worktree edit'), 'utf8');
  project = present(buildDashboardSnapshot([{ id: 'sw', name: 'SkipWT', path: clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, 'origin/main');
  assert.equal(present(present(project.slices).slices.find(s => s.ref === 'alpha/1')).title, 'Local skip-worktree edit');
  runGit(clone, ['update-index', '--no-skip-worktree', 'docs/plans/alpha.md']);
  writeFileSync(planPath, originalPlan, 'utf8');

  // 3. Plan file marked --assume-unchanged must keep the working tree.
  runGit(clone, ['update-index', '--assume-unchanged', 'docs/plans/alpha.md']);
  writeFileSync(planPath, originalPlan.replace('Initial slice', 'Local assume-unchanged edit'), 'utf8');
  project = present(buildDashboardSnapshot([{ id: 'au', name: 'AssumeUnch', path: clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, undefined);
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.equal(present(project).sources.plansBehindRef, 'origin/main');
  assert.equal(present(present(project.slices).slices.find(s => s.ref === 'alpha/1')).title, 'Local assume-unchanged edit');
  runGit(clone, ['update-index', '--no-assume-unchanged', 'docs/plans/alpha.md']);
  writeFileSync(planPath, originalPlan, 'utf8');
});

test('stale origin/HEAD equal to origin/main after rename and forks tracking upstream/main both resolve origin/main', (t) => {
  // 1. Right after master -> main rename, origin/master == origin/main (same commit), local main is 1 behind.
  const envSame = initRemoteAndClone(t, { defaultBranch: 'master' });
  runGit(envSame.seed, ['checkout', '-b', 'main']);
  runGit(envSame.seed, ['push', '-u', 'origin', 'main']);
  runGit(envSame.clone, ['fetch', 'origin']);
  runGit(envSame.clone, ['checkout', '-b', 'main', '--track', 'origin/main']);
  // Advance BOTH master and main on origin to the same new commit while local main stays behind.
  writePlanTree(envSame.seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'same-commit', title: 'Same commit plan', sliceTitle: 'Post-rename slice' },
  ]);
  runGit(envSame.seed, ['add', '.']);
  runGit(envSame.seed, ['commit', '-m', 'feat: post-rename commit']);
  runGit(envSame.seed, ['push', 'origin', 'HEAD:main']);
  runGit(envSame.seed, ['push', 'origin', 'HEAD:master']);
  runGit(envSame.clone, ['fetch', 'origin']);
  assert.equal(
    runGit(envSame.clone, ['rev-parse', 'refs/remotes/origin/master']).trim(),
    runGit(envSame.clone, ['rev-parse', 'refs/remotes/origin/main']).trim(),
  );

  let project = buildDashboardSnapshot([{ id: 'eq', name: 'Eq', path: envSame.clone }], null, undefined, Date.now()).projects[0];
  assert.equal(present(project).sources.plans, 'available');
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md', 'same-commit.md']);

  // 2. Fork where local main tracks upstream/main while clean and behind origin/main (origin/HEAD set and unset).
  const envFork = initRemoteAndClone(t);
  const upstreamBare = join(envFork.scratch, 'upstream.git');
  mkdirSync(upstreamBare);
  runGit(upstreamBare, ['init', '--bare', '-b', 'main']);
  runGit(envFork.clone, ['remote', 'add', 'upstream', upstreamBare]);
  runGit(envFork.clone, ['push', '-u', 'upstream', 'main']);

  writePlanTree(envFork.seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'fork-plan', title: 'Fork plan', sliceTitle: 'Origin fork slice' },
  ]);
  runGit(envFork.seed, ['add', '.']);
  runGit(envFork.seed, ['commit', '-m', 'feat: advance origin/main']);
  runGit(envFork.seed, ['push', 'origin', 'main']);
  runGit(envFork.clone, ['fetch', 'origin']);
  assert.equal(runGit(envFork.clone, ['rev-parse', '--symbolic-full-name', '@{u}']).trim(), 'refs/remotes/upstream/main');

  // With origin/HEAD set:
  project = present(buildDashboardSnapshot([{ id: 'fk1', name: 'Fork1', path: envFork.clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md', 'fork-plan.md']);

  // With origin/HEAD unset:
  runGit(envFork.clone, ['symbolic-ref', '-d', 'refs/remotes/origin/HEAD']);
  project = present(buildDashboardSnapshot([{ id: 'fk2', name: 'Fork2', path: envFork.clone }], null, undefined, Date.now()).projects[0]);
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md', 'fork-plan.md']);
});

test('up-to-date, remote-less, and non-Git directories stay unchanged, GIT_* env vars are isolated, and sliceRef is strictly validated', (t) => {
  const now = Date.parse('2026-12-17T12:00:00Z');
  const { scratch, seed, clone } = initRemoteAndClone(t);

  // 1. Up-to-date clone omits all freshness fields.
  let project = buildDashboardSnapshot([{ id: 'up', name: 'Up', path: clone }], null, undefined, now).projects[0];
  assert.equal(present(project).sources.plans, 'available');
  assert.equal(Object.hasOwn(present(project).sources, 'plansRef'), false);
  assert.equal(Object.hasOwn(present(project).sources, 'plansCheckoutBehind'), false);
  assert.equal(Object.hasOwn(present(project).sources, 'plansBehindRef'), false);

  // 2. Remote-less Git repo omits all freshness fields.
  const noRemote = join(scratch, 'no-remote');
  mkdirSync(noRemote);
  runGit(noRemote, ['init', '-b', 'main']);
  writePlanTree(noRemote, [{ slug: 'solo', title: 'Solo plan', sliceTitle: 'Solo slice' }]);
  runGit(noRemote, ['add', '.']);
  runGit(noRemote, ['commit', '-m', 'chore: solo']);
  project = present(buildDashboardSnapshot([{ id: 'nr', name: 'NoRemote', path: realpathSync.native(noRemote) }], null, undefined, now).projects[0]);
  assert.equal(present(project).sources.plans, 'available');
  assert.equal(Object.hasOwn(present(project).sources, 'plansRef'), false);
  assert.equal(Object.hasOwn(present(project).sources, 'plansCheckoutBehind'), false);
  assert.equal(Object.hasOwn(present(project).sources, 'plansBehindRef'), false);

  // 3. Non-Git directory falls back unchanged with no freshness fields.
  const nonGit = join(scratch, 'plain-dir');
  mkdirSync(nonGit);
  writePlanTree(nonGit, [{ slug: 'plain', title: 'Plain plan', sliceTitle: 'Plain slice' }]);
  project = present(buildDashboardSnapshot([{ id: 'ng', name: 'NonGit', path: realpathSync.native(nonGit) }], null, undefined, now).projects[0]);
  assert.equal(present(project).sources.plans, 'available');
  assert.equal(Object.hasOwn(present(project).sources, 'plansRef'), false);
  assert.equal(Object.hasOwn(present(project).sources, 'plansCheckoutBehind'), false);
  assert.equal(Object.hasOwn(present(project).sources, 'plansBehindRef'), false);

  // 4. Inherited GIT_* env vars are stripped/isolated during remote-ref reads.
  writePlanTree(seed, [
    { slug: 'alpha', title: 'Alpha plan', sliceTitle: 'Initial slice' },
    { slug: 'isolated', title: 'Isolated plan', sliceTitle: 'Isolated slice' },
  ]);
  runGit(seed, ['add', '.']);
  runGit(seed, ['commit', '-m', 'feat: isolated plan']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  const savedEnv = {
    GIT_DIR: process.env["GIT_DIR"],
    GIT_WORK_TREE: process.env["GIT_WORK_TREE"],
    GIT_INDEX_FILE: process.env["GIT_INDEX_FILE"],
  };
  try {
    process.env["GIT_DIR"] = join(scratch, 'bogus.git');
    process.env["GIT_WORK_TREE"] = scratch;
    process.env["GIT_INDEX_FILE"] = join(scratch, 'bogus-index');
    project = present(buildDashboardSnapshot([{ id: 'iso', name: 'Iso', path: clone }], null, undefined, now).projects[0]);
  } finally {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = value;
    }
  }
  assert.equal(present(project).sources.plansRef, 'origin/main');
  assert.equal(present(project).sources.plansCheckoutBehind, 1);
  assert.deepEqual(present(present(project).slices).plans.map(plan => plan.name), ['alpha.md', 'isolated.md']);

  // 5. Strict sliceRef validation: preserves valid unloaded sliceRef, omits malformed/control-char strings.
  const evidence = {
    projects: [{
      id: 'ng',
      observedAt: now,
      assignments: [
        { id: 't-loaded', state: 'started', sliceRef: 'plain/1' },
        { id: 't-unloaded-valid', state: 'started', title: 'Valid unloaded', sliceRef: 'future-plan/2a' },
        { id: 't-malformed', state: 'started', title: 'Bad ref' },
        { id: 't-traversal', state: 'started', title: 'Traversal ref' },
      ],
      tasks: [
        { id: 't-malformed', title: 'Bad ref', sliceRef: 'not a ref\u0007' },
        { id: 't-traversal', title: 'Traversal ref', sliceRef: '../../../escape/1' },
      ],
    }],
  };
  const snap = buildDashboardSnapshot([{ id: 'ng', name: 'NonGit', path: realpathSync.native(nonGit) }], evidence, undefined, now);
  const byTitle = new Map(present(snap.projects[0]).tasks.map(task => [task.title, task]));
  assert.equal(present(byTitle.get('Plain slice')).sliceRef, 'plain/1');
  assert.equal(present(byTitle.get('Valid unloaded')).sliceRef, 'future-plan/2a');
  assert.equal(present(byTitle.get('Bad ref')).sliceRef, undefined);
  assert.equal(present(byTitle.get('Traversal ref')).sliceRef, undefined);
});

test('docs/work-dashboard.md and PRIVACY.md except local read-only Git instead of claiming no external CLI', () => {
  for (const rel of ['../../../docs/work-dashboard.md', '../../../PRIVACY.md']) {
    const content = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(content, /\bno external CLIs?\b/i, `${rel} must not claim no external CLI unconditionally`);
    assert.match(content, /local read-only Git/i, `${rel} must document local read-only Git`);
    assert.match(content, /no other external CLI/i, `${rel} must state no other external CLI`);
  }
});

test('dashboard resolve maps roots, subdirectories, and linked worktrees without mutating registrations, and remove refuses worktree paths', async () => {
  const scratch = canonicalPath(mkdtempSync(join(tempRoot(), 'upshot-resolve-')));
  const prevHome = process.env["HOME"];
  const prevUserProfile = process.env["USERPROFILE"];
  try {
    const home = join(scratch, 'home');
    const mainRepo = join(scratch, 'repo-main');
    const mainSubdir = join(mainRepo, 'src', 'nested');
    const wtOne = join(scratch, 'wt-one');
    const wtOneSubdir = join(wtOne, 'src', 'nested');
    const wtTwo = join(scratch, 'wt-two');
    const otherRepo = join(scratch, 'repo-other');
    const nonGit = join(scratch, 'plain-dir');
    mkdirSync(home, { recursive: true });
    mkdirSync(mainRepo, { recursive: true });
    mkdirSync(otherRepo, { recursive: true });
    mkdirSync(nonGit, { recursive: true });

    const runGit = (cwd: string, args: readonly string[]) => execFileSync('git', ['-C', cwd, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const initRepo = (dir: string) => {
      runGit(dir, ['init', '-b', 'main']);
      runGit(dir, ['config', 'user.email', 'test@example.com']);
      runGit(dir, ['config', 'user.name', 'Test User']);
      mkdirSync(join(dir, 'src', 'nested'), { recursive: true });
      writeFileSync(join(dir, 'src', 'nested', 'file.txt'), 'hello\n');
      runGit(dir, ['add', '.']);
      runGit(dir, ['commit', '-m', 'init']);
    };

    initRepo(mainRepo);
    initRepo(otherRepo);
    runGit(mainRepo, ['worktree', 'add', '-b', 'wt-1', wtOne]);
    runGit(mainRepo, ['worktree', 'add', '-b', 'wt-2', wtTwo]);

    const registry = openRegistry(home);
    const mainEntry = registry.register(mainRepo, 'Main Repo');

    // Registered repo root and subdirectory.
    assert.deepEqual(registry.resolve(mainRepo), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });
    assert.deepEqual(registry.resolve(mainSubdir), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });

    // Linked worktree root and subdirectory.
    assert.deepEqual(registry.resolve(wtOne), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });
    assert.deepEqual(registry.resolve(wtOneSubdir), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });

    // Unregistered repo and non-Git directory.
    assert.deepEqual(registry.resolve(otherRepo), {
      registered: false,
      ambiguous: false,
      project: null,
    });
    assert.deepEqual(registry.resolve(nonGit), {
      registered: false,
      ambiguous: false,
      project: null,
    });

    // dashboard remove refuses a linked worktree path.
    assert.throws(() => registry.remove(wtOne), /Project is not registered/);
    assert.deepEqual(registry.list(), [mainEntry]);

    // When both main root and one linked worktree are registered, exact root wins for each
    // and a third linked worktree reports ambiguous: true with matches.
    const wtEntry = registry.register(wtOne, 'WT One');
    assert.deepEqual(registry.resolve(mainSubdir), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });
    assert.deepEqual(registry.resolve(wtOneSubdir), {
      registered: true,
      ambiguous: false,
      project: wtEntry,
    });
    const ambiguous = registry.resolve(wtTwo);
    assert.equal(ambiguous.registered, false);
    assert.equal(ambiguous.ambiguous, true);
    assert.equal(ambiguous.project, null);
    assert.deepEqual(
      present(ambiguous.matches).map(m => m.id).sort(),
      [mainEntry.id, wtEntry.id].sort(),
    );

    // CLI subcommand `upshot dashboard resolve [PATH]` returns exit code 0 JSON without mutating registrations.
    process.env["HOME"] = home;
    process.env["USERPROFILE"] = home;
    const res = await runDashboard(['resolve', wtTwo]);
    assert.equal(res.code, 0);
    const parsed = decode(res.stdout);
    assert.equal(field(parsed, "registered"), false);
    assert.equal(field(parsed, "ambiguous"), true);
    assert.equal(registry.list().length, 2);

    // Case 1: Stale inner registration inside an enclosing repo must not match outer repo.
    const outerRepo = join(scratch, 'outer-repo');
    const innerRepo = join(outerRepo, 'inner');
    mkdirSync(outerRepo, { recursive: true });
    initRepo(outerRepo);
    mkdirSync(innerRepo, { recursive: true });
    initRepo(innerRepo);
    const innerEntry = registry.register(innerRepo, 'Inner');
    rmSync(join(innerRepo, '.git'), { recursive: true, force: true });
    assert.deepEqual(registry.resolve(outerRepo), {
      registered: false,
      ambiguous: false,
      project: null,
    });
    registry.remove(innerEntry.id);

    // Case 2: Removed nested linked worktree leaving an empty dir must not cause ambiguity.
    registry.remove(wtEntry.id);
    const nestedWt = join(mainRepo, '.worktrees', 'x');
    runGit(mainRepo, ['worktree', 'add', '-b', 'wt-nested', nestedWt]);
    registry.register(nestedWt, 'Nested WT');
    runGit(mainRepo, ['worktree', 'remove', '--force', nestedWt]);
    mkdirSync(nestedWt, { recursive: true });
    assert.deepEqual(registry.resolve(wtTwo), {
      registered: true,
      ambiguous: false,
      project: mainEntry,
    });
  } finally {
    if (prevHome === undefined) delete process.env["HOME"];
    else process.env["HOME"] = prevHome;
    if (prevUserProfile === undefined) delete process.env["USERPROFILE"];
    else process.env["USERPROFILE"] = prevUserProfile;
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('linkedWorktreeKey classifies linked worktrees via gitDir !== gitCommonDir even when a linked worktree root is registered', () => {
  const scratch = canonicalPath(mkdtempSync(join(tempRoot(), 'upshot-wt-key-')));
  try {
    const home = join(scratch, 'home');
    const mainRepo = join(scratch, 'repo-main');
    const wtOne = join(scratch, 'wt-one');
    const wtOneSub = join(wtOne, 'sub');
    const otherRepo = join(scratch, 'repo-other');
    const otherWt = join(scratch, 'wt-other');
    mkdirSync(home, { recursive: true });
    mkdirSync(mainRepo, { recursive: true });
    mkdirSync(otherRepo, { recursive: true });

    const runGit = (cwd: string, args: readonly string[]) => execFileSync('git', ['-C', cwd, ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    });
    for (const dir of [mainRepo, otherRepo]) {
      runGit(dir, ['init', '-b', 'main']);
      runGit(dir, ['config', 'user.email', 'test@example.com']);
      runGit(dir, ['config', 'user.name', 'Test User']);
      mkdirSync(join(dir, 'sub'), { recursive: true });
      writeFileSync(join(dir, 'sub', 'file.txt'), 'ok\n');
      runGit(dir, ['add', '.']);
      runGit(dir, ['commit', '-m', 'init']);
    }
    runGit(mainRepo, ['worktree', 'add', '-b', 'wt-1', wtOne]);
    runGit(otherRepo, ['worktree', 'add', '-b', 'other-1', otherWt]);

    const registry = openRegistry(home);
    // Register ONLY the linked worktree root itself (not the primary checkout).
    const wtEntry = registry.register(wtOne, 'Linked Root');
    const expectedWtKey = createHash('sha256').update(canonicalPath(wtOne)).digest('hex');

    // Registered linked worktree and its subdirectory return sha256(canonicalTop).
    assert.equal(registry.linkedWorktreeKey(wtOne, wtEntry.id), expectedWtKey);
    assert.equal(registry.linkedWorktreeKey(wtOneSub, wtEntry.id), expectedWtKey);
    assert.equal(linkedWorktreeKey(wtOne, wtEntry.id, home), expectedWtKey);

    // Git's primary checkout returns undefined even though it is NOT the registered entry.path.
    assert.equal(registry.linkedWorktreeKey(mainRepo, wtEntry.id), undefined);

    // Different repository's linked worktree, unregistered ID, and UNC paths return undefined.
    assert.equal(registry.linkedWorktreeKey(otherWt, wtEntry.id), undefined);
    assert.equal(registry.linkedWorktreeKey(wtOne, 'unknown-project'), undefined);
    assert.equal(registry.linkedWorktreeKey('\\\\server\\share\\wt', wtEntry.id), undefined);
    assert.equal(linkedWorktreeKey('//server/share/wt', wtEntry.id, home), undefined);

    // registry.resolve() return shape remains exact.
    assert.deepEqual(Object.keys(registry.resolve(wtOne)).sort(), ['ambiguous', 'project', 'registered']);
    assert.deepEqual(registry.resolve(wtOne), { registered: true, ambiguous: false, project: wtEntry });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('snapshot deduplication, session projection, and incomplete-coverage enforcement follow Decision 5 and tier precedence', (t) => {
  const scratch = canonicalPath(mkdtempSync(join(tempRoot(), 'upshot-dedup-')));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const now = Date.parse('2026-12-18T12:00:00Z');
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  const sBoundActive = sha('t3:bound-active');
  const sBoundDone = sha('t3:bound-done');
  const sBoundStale = sha('t3:bound-stale');
  const wtActive = sha('/wt/active');
  const wtT3 = sha('/wt/t3-only');
  const wtEnded = sha('/wt/ended');
  const wtSameTier = sha('/wt/same-tier');

  const entries = [
    { id: 'p-dedup', name: 'Dedup', path: scratch },
    { id: 'p-stale', name: 'Stale', path: scratch },
    { id: 'p-clean', name: 'Clean', path: scratch },
  ];

  const evidence = {
    projects: [
      {
        id: 'p-dedup',
        observedAt: now,
        assignmentsComplete: true,
        assignments: [
          // Tier 1 active+current with sBoundActive and wtActive: suppresses Tier 2 (sessionKey) and Tier 3 (worktreeKey).
          {
            id: 'upshot-1', state: 'started', observedAt: now - 1000, startedAt: now - 5000,
            sessionKey: sBoundActive, worktreeKey: wtActive, title: 'Planned slice 1',
          },
          {
            id: 't3-suppressed-active', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, startedAt: now - 4000, sessionKey: sBoundActive, title: 'T3 dup active',
          },
          {
            id: 'claude-suppressed-wt', state: 'started', kind: 'session', source: 'claude-hook',
            observedAt: now - 1000, startedAt: now - 4000, worktreeKey: wtActive, title: 'Claude dup wt',
          },
          {
            id: 'antigravity-suppressed-wt', state: 'started', kind: 'session', source: 'antigravity-hook',
            observedAt: now - 1000, startedAt: now - 4000, worktreeKey: wtActive, title: 'Antigravity dup wt',
          },
          {
            id: 'codex-suppressed-wt', state: 'started', kind: 'session', source: 'codex-hook',
            observedAt: now - 1000, startedAt: now - 4000, worktreeKey: wtActive, title: 'Codex dup wt',
          },
          // Tier 1 terminal (endedAt: now - 10_000) with sBoundDone and wtEnded:
          // suppresses overlapping Tier 2 (startedAt <= endedAt), allows newer Tier 2 (startedAt > endedAt),
          // and does NOT suppress Tier 3 sharing wtEnded (terminal never suppresses by worktreeKey).
          {
            id: 'upshot-done', state: 'completed', observedAt: now - 9000, startedAt: now - 20_000, endedAt: now - 10_000,
            sessionKey: sBoundDone, worktreeKey: wtEnded, title: 'Finished slice',
          },
          {
            id: 't3-suppressed-ended', state: 'completed', kind: 'session', source: 't3',
            observedAt: now - 10_000, startedAt: now - 15_000, endedAt: now - 10_000,
            sessionKey: sBoundDone, title: 'T3 old run',
          },
          {
            id: 't3-new-after-done', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, startedAt: now - 5000,
            sessionKey: sBoundDone, title: 'T3 new ad-hoc run',
          },
          {
            id: 'claude-after-ended-wt', state: 'started', kind: 'session', source: 'claude-hook',
            observedAt: now - 1000, startedAt: now - 5000,
            worktreeKey: wtEnded, title: 'Claude in reused wt',
          },
          // Tier 1 active+stale does NOT suppress fresh Tier 2.
          {
            id: 'upshot-stale', state: 'started', observedAt: now - 3_600_000, startedAt: now - 4_000_000,
            sessionKey: sBoundStale, title: 'Stale slice',
          },
          {
            id: 't3-fresh-vs-stale', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 500, startedAt: now - 2000,
            sessionKey: sBoundStale, title: 'T3 fresh vs stale',
          },
          // Tier 2 active+current on wtT3 suppresses Tier 3 on wtT3.
          {
            id: 't3-wt-owner', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, worktreeKey: wtT3, title: 'T3 wt owner',
          },
          {
            id: 'claude-suppressed-by-t3', state: 'started', kind: 'session', source: 'claude-hook',
            observedAt: now - 1000, worktreeKey: wtT3, title: 'Claude dup under T3',
          },
          {
            id: 'antigravity-suppressed-by-t3', state: 'started', kind: 'session', source: 'antigravity-hook',
            observedAt: now - 1000, worktreeKey: wtT3, title: 'Antigravity dup under T3',
          },
          {
            id: 'codex-suppressed-by-t3', state: 'started', kind: 'session', source: 'codex-hook',
            observedAt: now - 1000, worktreeKey: wtT3, title: 'Codex dup under T3',
          },
          // Same-tier records sharing wtSameTier are NEVER suppressed, and primary checkout (no worktreeKey) never suppresses.
          {
            id: 't3-same-a', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, worktreeKey: wtSameTier, title: 'T3 same A',
          },
          {
            id: 't3-same-b', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, worktreeKey: wtSameTier, title: 'T3 same B',
          },
          {
            id: 't3-primary', state: 'started', kind: 'session', source: 't3',
            observedAt: now - 1000, title: 'T3 primary',
          },
          {
            id: 'claude-primary', state: 'started', kind: 'session', source: 'claude-hook',
            observedAt: now - 1000, title: 'Claude primary',
          },
          {
            id: 'antigravity-primary', state: 'started', kind: 'session', source: 'antigravity-hook',
            harness: 'antigravity', sessionKey: 'a'.repeat(64), worktreeKey: 'c'.repeat(64), sequence: 1,
            observedAt: now - 1000, title: 'Antigravity primary',
          },
          {
            id: 'codex-primary', state: 'started', kind: 'session', source: 'codex-hook',
            harness: 'codex', sessionKey: 'b'.repeat(64), worktreeKey: 'c'.repeat(64), sequence: 2,
            observedAt: now - 1000, title: 'Codex primary',
          },
          // Second Tier 1 sharing wtActive is NEVER suppressed.
          {
            id: 'upshot-2', state: 'started', kind: 'review', observedAt: now - 1000,
            worktreeKey: wtActive, title: 'Review in same wt',
          },
          // Tier 4 session with no allowlisted source.
          {
            id: 'other-sess', state: 'started', kind: 'session', source: 'disallowed',
            observedAt: now - 1000, title: 'Other session',
          },
        ],
      },
      {
        id: 'p-stale',
        observedAt: now - 3_600_000,
        assignments: [{ id: 's-stale', state: 'started', kind: 'session', source: 't3', title: 'Old session' }],
      },
      {
        id: 'p-clean',
        observedAt: now,
        assignments: [{ id: 'u-clean', state: 'started', title: 'Clean Upshot task' }],
      },
    ],
  };

  const snap = buildDashboardSnapshot(entries, evidence, undefined, now);
  const dedupProj = snap.projects.find(p => p.id === 'p-dedup');
  assert.ok(dedupProj);
  const staleProj = snap.projects.find(p => p.id === 'p-stale');
  assert.ok(staleProj);
  const cleanProj = snap.projects.find(p => p.id === 'p-clean');
  assert.ok(cleanProj);

  // Coverage enforcement: p-dedup degrades to partial/incomplete despite assignmentsComplete: true;
  // p-stale remains stale/incomplete; p-clean without sessions stays available/complete.
  assert.equal(dedupProj.sources.assignments, 'partial');
  assert.equal(dedupProj.activeCount.coverage, 'incomplete');
  assert.equal(staleProj.sources.assignments, 'stale');
  assert.equal(staleProj.activeCount.coverage, 'incomplete');
  assert.equal(cleanProj.sources.assignments, 'available');
  assert.equal(cleanProj.activeCount.coverage, 'complete');
  assert.equal(snap.activeCount.coverage, 'incomplete');

  const titles = new Set(dedupProj.tasks.map(task => task.title));
  // Suppressed records must be absent.
  assert.equal(titles.has('T3 dup active'), false);
  assert.equal(titles.has('Claude dup wt'), false);
  assert.equal(titles.has('Antigravity dup wt'), false);
  assert.equal(titles.has('Codex dup wt'), false);
  assert.equal(titles.has('T3 old run'), false);
  assert.equal(titles.has('Claude dup under T3'), false);
  assert.equal(titles.has('Antigravity dup under T3'), false);
  assert.equal(titles.has('Codex dup under T3'), false);
  // Surviving records must be present.
  for (const expected of [
    'Planned slice 1', 'Finished slice', 'T3 new ad-hoc run', 'Claude in reused wt',
    'Stale slice', 'T3 fresh vs stale', 'T3 wt owner', 'T3 same A', 'T3 same B',
    'T3 primary', 'Claude primary', 'Antigravity primary', 'Codex primary',
    'Review in same wt', 'Other session',
  ]) {
    assert.equal(titles.has(expected), true, `expected surviving task: ${expected}`);
  }

  // Verify antigravity-hook and codex-hook project cleanly without internal correlation fields.
  const agTask = dedupProj.tasks.find(task => task.title === 'Antigravity primary');
  assert.ok(agTask);
  assert.equal(agTask.kind, 'session');
  assert.equal(agTask.role, 'Session');
  assert.equal(agTask.source, 'antigravity-hook');
  assert.equal(agTask.harness, 'antigravity');
  assert.equal(Object.hasOwn(agTask, 'sessionKey'), false);
  assert.equal(Object.hasOwn(agTask, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(agTask, 'sequence'), false);

  const codexTask = dedupProj.tasks.find(task => task.title === 'Codex primary');
  assert.ok(codexTask);
  assert.equal(codexTask.kind, 'session');
  assert.equal(codexTask.role, 'Session');
  assert.equal(codexTask.source, 'codex-hook');
  assert.equal(codexTask.harness, 'codex');
  assert.equal(Object.hasOwn(codexTask, 'sessionKey'), false);
  assert.equal(Object.hasOwn(codexTask, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(codexTask, 'sequence'), false);

  // Session task projection includes opaque id, kind: 'session', role: 'Session', allowlisted source only,
  // and omits sessionKey, worktreeKey, sequence.
  const t3Task = dedupProj.tasks.find(task => task.title === 'T3 new ad-hoc run');
  assert.ok(t3Task);
  assert.equal(t3Task.id, 't3-new-after-done');
  assert.equal(t3Task.kind, 'session');
  assert.equal(t3Task.role, 'Session');
  assert.equal(t3Task.source, 't3');
  assert.equal(Object.hasOwn(t3Task, 'sessionKey'), false);
  assert.equal(Object.hasOwn(t3Task, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(t3Task, 'sequence'), false);

  const otherSess = dedupProj.tasks.find(task => task.title === 'Other session');
  assert.ok(otherSess);
  assert.equal(otherSess.id, 'other-sess');
  assert.equal(otherSess.kind, 'session');
  assert.equal(otherSess.role, 'Session');
  assert.equal(Object.hasOwn(otherSess, 'source'), false);

  // Non-session tasks stay structurally identical (no id, kind, source, sessionKey, worktreeKey, sequence).
  const upshotTask = dedupProj.tasks.find(task => task.title === 'Planned slice 1');
  assert.ok(upshotTask);
  assert.equal(upshotTask.role, 'Implementation');
  assert.equal(Object.hasOwn(upshotTask, 'id'), false);
  assert.equal(Object.hasOwn(upshotTask, 'kind'), false);
  assert.equal(Object.hasOwn(upshotTask, 'source'), false);
  assert.equal(Object.hasOwn(upshotTask, 'sessionKey'), false);
  assert.equal(Object.hasOwn(upshotTask, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(upshotTask, 'sequence'), false);

  // Even when a project's ONLY session record is suppressed by Tier 1, coverage stays incomplete.
  const suppressedOnly = buildDashboardSnapshot(
    [{ id: 'p-sup', name: 'SupOnly', path: scratch }],
    {
      projects: [{
        id: 'p-sup',
        observedAt: now,
        assignmentsComplete: true,
        assignments: [
          { id: 'u1', state: 'started', observedAt: now, sessionKey: sBoundActive, title: 'Bound' },
          { id: 's1', state: 'started', kind: 'session', source: 't3', observedAt: now, sessionKey: sBoundActive, title: 'Dup' },
        ],
      }],
    },
    undefined,
    now,
  ).projects[0];
  assert.ok(suppressedOnly);
  assert.equal(suppressedOnly.tasks.length, 1);
  assert.equal(suppressedOnly.sources.assignments, 'partial');
  assert.equal(suppressedOnly.activeCount.coverage, 'incomplete');
});

test('passive worktree inventory reports clean, dirty, detached, locked, prunable, ahead/behind, and excludes primary checkout', (t) => {
  const { scratch, seed, clone } = initRemoteAndClone(t);

  // Advance origin/main by 1 commit after creating worktrees so worktrees can be behind as well as ahead.
  const wtClean = join(scratch, 'wt clean space');
  const wtDirty = join(scratch, 'wt-dirty');
  const wtDetached = join(scratch, 'wt-detached');
  const wtLocked = join(scratch, 'wt-locked');
  const wtMissing = join(scratch, 'wt-missing');

  runGit(clone, ['worktree', 'add', '-b', 'feat/clean', wtClean, 'origin/main']);
  runGit(clone, ['worktree', 'add', '-b', 'feat/dirty', wtDirty, 'origin/main']);
  runGit(clone, ['worktree', 'add', '--detach', wtDetached, 'origin/main']);
  runGit(clone, ['worktree', 'add', '-b', 'feat/locked', wtLocked, 'origin/main']);
  runGit(clone, ['worktree', 'lock', '--reason', 'secret lock reason /private/path', wtLocked]);
  runGit(clone, ['worktree', 'add', '-b', 'feat/missing', wtMissing, 'origin/main']);

  // Make wtDirty 2 commits ahead and dirty with an untracked file.
  writeFileSync(join(wtDirty, 'one.txt'), '1\n', 'utf8');
  runGit(wtDirty, ['add', 'one.txt']);
  runGit(wtDirty, ['commit', '-m', 'feat: commit 1']);
  writeFileSync(join(wtDirty, 'two.txt'), '2\n', 'utf8');
  runGit(wtDirty, ['add', 'two.txt']);
  runGit(wtDirty, ['commit', '-m', 'feat: commit 2']);
  writeFileSync(join(wtDirty, 'untracked.txt'), 'wip\n', 'utf8');

  // Advance origin/main by 1 commit and fetch into clone so linked worktrees are 1 behind.
  writeFileSync(join(seed, 'upstream.txt'), 'upstream\n', 'utf8');
  runGit(seed, ['add', 'upstream.txt']);
  runGit(seed, ['commit', '-m', 'chore: upstream advance']);
  runGit(seed, ['push', 'origin', 'main']);
  runGit(clone, ['fetch', 'origin']);

  // Remove wtMissing from disk to make it prunable/missing.
  rmSync(wtMissing, { recursive: true, force: true });

  const now = Date.parse('2026-12-17T12:00:00Z');
  const snapshot = buildDashboardSnapshot(
    [{ id: 'p1', name: 'Demo', path: clone }],
    { projects: [{ id: 'p1', observedAt: now, assignments: [] }] },
    undefined,
    now,
  );
  const project = snapshot.projects[0];
  assert.ok(project);

  assert.equal(project.sources.worktrees, 'available');
  assert.equal(Object.hasOwn(project.sources, 'worktreesTruncated'), false);
  assert.equal(Object.hasOwn(project.sources, 'worktreesTotal'), false);
  // Passive worktrees never alter activeCount.
  assert.deepEqual(project.activeCount, { coverage: 'complete', verified: 0 });
  assert.deepEqual(snapshot.activeCount, { coverage: 'complete', verified: 0 });

  // Primary checkout ('clone') is excluded; all 5 linked worktrees are sorted by label then id.
  assert.deepEqual(
    project.worktrees.map(wt => wt.label),
    ['wt clean space', 'wt-detached', 'wt-dirty', 'wt-locked', 'wt-missing'],
  );

  const byLabel = new Map(project.worktrees.map(wt => [wt.label, wt]));
  const clean = byLabel.get('wt clean space');
  assert.ok(clean);
  assert.match(clean.id, /^[a-f0-9]{64}$/);
  assert.equal(clean.branch, 'feat/clean');
  assert.match(present(clean.head), /^[a-f0-9]{8}$/);
  assert.equal(clean.detached, false);
  assert.equal(clean.locked, false);
  assert.equal(clean.prunable, false);
  assert.equal(clean.dirty, false);
  assert.equal(clean.ahead, 0);
  assert.equal(clean.behind, 1);

  const dirty = byLabel.get('wt-dirty');
  assert.ok(dirty);
  assert.equal(dirty.branch, 'feat/dirty');
  assert.equal(dirty.dirty, true);
  assert.equal(dirty.ahead, 2);
  assert.equal(dirty.behind, 1);

  const detached = byLabel.get('wt-detached');
  assert.ok(detached);
  assert.equal(detached.branch, null);
  assert.equal(detached.detached, true);
  assert.match(present(detached.head), /^[a-f0-9]{8}$/);
  assert.equal(detached.dirty, false);

  const locked = byLabel.get('wt-locked');
  assert.ok(locked);
  assert.equal(locked.locked, true);
  assert.equal(locked.dirty, false);

  const missing = byLabel.get('wt-missing');
  assert.ok(missing);
  assert.equal(missing.prunable, true);
  assert.equal(missing.dirty, null);

  // Never leak raw paths, .git paths, or lock/prune reason text.
  const serialized = JSON.stringify(snapshot);
  assert.doesNotMatch(serialized, /secret lock reason/i);
  assert.doesNotMatch(serialized, /\/private\/path/i);
  assert.equal(serialized.includes(scratch), false);
  assert.equal(serialized.includes(wtDirty), false);
  assert.equal(serialized.includes(clone), false);

  // Even when a linked worktree root itself is registered, Git's primary checkout ('clone') is still excluded.
  const registeredLinked = realpathSync.native(wtClean);
  const fromLinked = inspectProjectWorktrees(registeredLinked);
  assert.equal(fromLinked.sources.worktrees, 'available');
  assert.deepEqual(
    fromLinked.worktrees.map(wt => wt.label),
    ['wt clean space', 'wt-detached', 'wt-dirty', 'wt-locked', 'wt-missing'],
  );
  assert.equal(fromLinked.worktrees.some(wt => wt.label === 'clone'), false);
});

test('passive worktree inventory handles non-Git fallback, 32-worktree cap, GIT_* isolation, and local-only default ref', (t) => {
  const scratch = makeTempDir(t, 'upshot-wt-edges-');

  // 1. Non-Git directory and non-local/UNC root return unavailable without touching UNC.
  const plain = join(scratch, 'plain');
  mkdirSync(plain);
  assert.deepEqual(inspectProjectWorktrees(plain), {
    worktrees: [],
    sources: { worktrees: 'unavailable' },
  });

  let uncFsTouched = false;
  assert.deepEqual(
    inspectProjectWorktrees('\\\\server\\share\\repo', {
      canonicalPath() { uncFsTouched = true; throw new Error('must not canonicalize UNC'); },
      lstatSync() { uncFsTouched = true; throw new Error('must not lstat UNC'); },
    }),
    { worktrees: [], sources: { worktrees: 'unavailable' } },
  );
  assert.equal(uncFsTouched, false);

  // 2. Remote-less local repo computes ahead/behind against refs/heads/main and isolates inherited GIT_* vars.
  const localRepo = join(scratch, 'local-repo');
  mkdirSync(localRepo);
  runGit(localRepo, ['init', '-b', 'main']);
  writeFileSync(join(localRepo, 'base.txt'), 'base\n', 'utf8');
  runGit(localRepo, ['add', '.']);
  runGit(localRepo, ['commit', '-m', 'init']);
  const wtLocal = join(scratch, 'wt-local');
  runGit(localRepo, ['worktree', 'add', '-b', 'topic', wtLocal]);
  writeFileSync(join(wtLocal, 'topic.txt'), 'topic\n', 'utf8');
  runGit(wtLocal, ['add', '.']);
  runGit(wtLocal, ['commit', '-m', 'topic commit']);

  const savedEnv = {
    GIT_DIR: process.env["GIT_DIR"],
    GIT_WORK_TREE: process.env["GIT_WORK_TREE"],
    GIT_INDEX_FILE: process.env["GIT_INDEX_FILE"],
  };
  let localInv;
  try {
    process.env["GIT_DIR"] = join(scratch, 'bogus.git');
    process.env["GIT_WORK_TREE"] = scratch;
    process.env["GIT_INDEX_FILE"] = join(scratch, 'bogus-index');
    localInv = inspectProjectWorktrees(realpathSync.native(localRepo));
  } finally {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) Reflect.deleteProperty(process.env, k);
      else process.env[k] = v;
    }
  }
  assert.equal(localInv.sources.worktrees, 'available');
  assert.equal(localInv.worktrees.length, 1);
  assert.equal(present(localInv.worktrees[0]).ahead, 1);
  assert.equal(present(localInv.worktrees[0]).behind, 0);

  // 3. 32-worktree cap sets worktreesTruncated and worktreesTotal and inspects at most MAX_WORKTREES entries.
  const canonicalLocal = realpathSync.native(localRepo);
  const headOid = runGit(canonicalLocal, ['rev-parse', 'HEAD']).trim();
  const syntheticTotal = MAX_WORKTREES + 3;
  const stanzas = [
    `worktree ${canonicalLocal}\0HEAD ${headOid}\0branch refs/heads/main\0`,
  ];
  for (let i = syntheticTotal; i >= 1; i -= 1) {
    const num = String(i).padStart(2, '0');
    stanzas.push(`worktree ${join(scratch, `missing-wt-${num}`)}\0HEAD ${headOid}\0branch refs/heads/b-${num}\0prunable gone\0`);
  }
  const porcelain = stanzas.join('\0') + '\0\0';
  assert.equal(parseWorktreePorcelainZ(porcelain).length, syntheticTotal + 1);

  const capped = inspectProjectWorktrees(canonicalLocal, {
    runGitText(dir, args) {
      if (args[0] === 'worktree') return porcelain;
      return runGit(dir, args);
    },
  });
  assert.equal(capped.sources.worktrees, 'available');
  assert.equal(capped.sources.worktreesTruncated, true);
  assert.equal(capped.sources.worktreesTotal, syntheticTotal);
  assert.equal(capped.worktrees.length, MAX_WORKTREES);
  assert.equal(present(capped.worktrees[0]).label, 'missing-wt-01');
  assert.equal(present(capped.worktrees[MAX_WORKTREES - 1]).label, `missing-wt-${String(MAX_WORKTREES).padStart(2, '0')}`);
});

test('passive worktree inventory security: rejects unrelated repo replacement, UNC worktrees before fs calls, and fail-closed filter config errors', (t) => {
  const { scratch, clone } = initRemoteAndClone(t);

  // 1. Stale worktree path replaced by an unrelated Git repository with dirty files and a spy filter is NOT inspected.
  const wtReplaced = join(scratch, 'wt-replaced');
  runGit(clone, ['worktree', 'add', '-b', 'feat/replaced', wtReplaced, 'origin/main']);
  rmSync(wtReplaced, { recursive: true, force: true });
  mkdirSync(wtReplaced, { recursive: true });
  runGit(wtReplaced, ['init', '-b', 'main']);
  const spyScript = join(scratch, 'wt-spy.mjs');
  const unrelatedFilterMarker = join(scratch, 'unrelated-filter-ran.txt');
  writeFileSync(spyScript, "import { writeFileSync } from 'node:fs'; writeFileSync(process.argv[2], 'ran');\n", 'utf8');
  const nodeExe = process.execPath.replace(/\\/g, '/');
  const scriptPosix = spyScript.replace(/\\/g, '/');
  runGit(wtReplaced, ['config', 'filter.evil.clean', `"${nodeExe}" "${scriptPosix}" "${unrelatedFilterMarker.replace(/\\/g, '/')}"`]);
  runGit(wtReplaced, ['config', 'filter.evil.required', 'true']);
  writeFileSync(join(wtReplaced, 'dirty.txt'), 'unrelated dirty file\n', 'utf8');

  // 2. Valid linked worktree with worktree-local filter + fsmonitor must never execute filters during git status.
  const wtFiltered = join(scratch, 'wt-filtered');
  const wtFilterMarker = join(scratch, 'wt-filter-ran.txt');
  const wtFsmonMarker = join(scratch, 'wt-fsmon-ran.txt');
  runGit(clone, ['config', 'extensions.worktreeConfig', 'true']);
  runGit(clone, ['worktree', 'add', '-b', 'feat/filtered', wtFiltered, 'origin/main']);
  runGit(wtFiltered, ['config', '--worktree', 'core.fsmonitor', `"${nodeExe}" "${scriptPosix}" "${wtFsmonMarker.replace(/\\/g, '/')}"`]);
  runGit(wtFiltered, ['config', '--worktree', 'filter.wtspy.clean', `"${nodeExe}" "${scriptPosix}" "${wtFilterMarker.replace(/\\/g, '/')}"`]);
  runGit(wtFiltered, ['config', '--worktree', 'filter.wtspy.required', 'true']);
  mkdirSync(join(clone, '.git', 'info'), { recursive: true });
  writeFileSync(join(clone, '.git', 'info', 'attributes'), '*.md filter=wtspy\n', 'utf8');
  const future = new Date(Date.now() + 180_000);
  utimesSync(join(wtFiltered, 'docs', 'plans.md'), future, future);

  // 3. Linked worktree with broken config.worktree (git config exits 128) fails closed (dirty: null).
  const wtBroken = join(scratch, 'wt-broken-config');
  runGit(clone, ['worktree', 'add', '-b', 'feat/broken', wtBroken, 'origin/main']);
  const wtBrokenGitDir = runGit(wtBroken, ['rev-parse', '--path-format=absolute', '--git-dir']).trim();
  writeFileSync(join(wtBrokenGitDir, 'config.worktree'), '[broken\n', 'utf8');

  assert.deepEqual(resolveDisabledFilterConfigArgs(wtBroken), { ok: false, args: [] });

  const result = inspectProjectWorktrees(clone);
  const byLabel = new Map(result.worktrees.map(wt => [wt.label, wt]));

  assert.equal(present(byLabel.get('wt-replaced')).dirty, null);
  assert.equal(present(byLabel.get('wt-replaced')).prunable, true);
  assert.equal(existsSync(unrelatedFilterMarker), false, 'unrelated repo filter must never execute');

  assert.equal(present(byLabel.get('wt-filtered')).dirty, false);
  assert.equal(existsSync(wtFilterMarker), false, 'worktree filter.clean must never execute');
  assert.equal(existsSync(wtFsmonMarker), false, 'worktree core.fsmonitor must never execute');

  assert.equal(present(byLabel.get('wt-broken-config')).dirty, null);

  // 4. UNC worktree paths in porcelain output are rejected BEFORE lstatSync/canonicalPath,
  //    and resolveDisabledFilterConfigArgs returning ok:false skips git status completely.
  const headOid = runGit(clone, ['rev-parse', 'HEAD']).trim();
  const uncPathWin = '\\\\evil-host\\share\\wt-unc-win';
  const uncPathPosix = '//evil-host/share/wt-unc-posix';
  const porcelain = [
    `worktree ${clone}\0HEAD ${headOid}\0branch refs/heads/main\0`,
    `worktree ${uncPathWin}\0HEAD ${headOid}\0branch refs/heads/unc-win\0`,
    `worktree ${uncPathPosix}\0HEAD ${headOid}\0branch refs/heads/unc-posix\0`,
    `worktree ${wtFiltered}\0HEAD ${headOid}\0branch refs/heads/feat/filtered\0`,
  ].join('\0') + '\0\0';

  const fsTouchedPaths: string[] = [];
  const gitCalls: { dir: string; cmd: string | undefined }[] = [];
  const hardened = inspectProjectWorktrees(clone, {
    canonicalPath: new Proxy(realpathSync.native, {
      apply(target, self: unknown, args: unknown[]) {
        fsTouchedPaths.push('canonical:' + String(args[0]));
        const result: unknown = Reflect.apply(target, self, args);
        return result;
      },
    }),
    lstatSync: new Proxy(lstatSync, {
      apply(target, self: unknown, args: unknown[]) {
        fsTouchedPaths.push(`lstat:${String(args[0])}`);
        const result: unknown = Reflect.apply(target, self, args);
        return result;
      },
    }),
    runGitText(dir, args) {
      gitCalls.push({ dir, cmd: args[0] });
      if (args[0] === 'worktree') return porcelain;
      return runGit(dir, args);
    },
    resolveDisabledFilterConfigArgs() {
      return { ok: false, args: [] };
    },
  });

  // UNC paths must never reach lstatSync or canonicalPath.
  assert.equal(
    fsTouchedPaths.some(entry => entry.includes('evil-host')),
    false,
    `UNC path must never reach lstatSync/canonicalPath: ${fsTouchedPaths.join(', ')}`,
  );
  // Fail-closed filter enumeration must prevent git status from ever running.
  assert.equal(
    gitCalls.some(call => call.cmd === 'status'),
    false,
    'git status must not be invoked when resolveDisabledFilterConfigArgs returns ok:false',
  );
  const hardenedByLabel = new Map(hardened.worktrees.map(wt => [wt.label, wt]));
  assert.equal(present(hardenedByLabel.get('wt-unc-win')).dirty, null);
  assert.equal(present(hardenedByLabel.get('wt-unc-win')).ahead, null);
  assert.equal(present(hardenedByLabel.get('wt-unc-win')).behind, null);
  assert.equal(present(hardenedByLabel.get('wt-unc-posix')).dirty, null);
  assert.equal(present(hardenedByLabel.get('wt-unc-posix')).ahead, null);
  assert.equal(present(hardenedByLabel.get('wt-unc-posix')).behind, null);
  assert.equal(present(hardenedByLabel.get('wt-filtered')).dirty, null);
  assert.doesNotMatch(JSON.stringify(hardened), /evil-host/);
});

test('dashboard snapshot includes package upshotVersion', () => {
  const pkg = decode(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
  const now = Date.parse('2026-12-18T12:00:00Z');
  const snapshot = buildDashboardSnapshot([], null, undefined, now);
  assert.equal(snapshot.upshotVersion, field(pkg, "version"));
});

test('dashboard snapshot exposes plan/slice lifecycle fields and chronologically sorted milestones', (t) => {
  const scratch = mkdtempSync(join(tempRoot(), 'upshot-dash-lifecycle-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const repo = join(scratch, 'relay');
  mkdirSync(join(repo, 'docs', 'plans'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo, windowsHide: true });
  execFileSync('git', ['config', 'core.autocrlf', 'false'], { cwd: repo, windowsHide: true });
  execFileSync('git', ['config', 'user.name', 'Relay Maintainer'], { cwd: repo, windowsHide: true });
  execFileSync('git', ['config', 'user.email', 'relay@example.test'], { cwd: repo, windowsHide: true });

  writeFileSync(
    join(repo, 'docs', 'plans.md'),
    '# Plans\n\n| Document | Read when |\n| --- | --- |\n| [Relay](plans/relay.md) | Relay work |\n',
    'utf8',
  );
  writeFileSync(
    join(repo, 'docs', 'plans', 'relay.md'),
    '# Relay\n\n**Status:** active\n\n### Slice 1: Bootstrap\n\n- **Status:** merged in #18\n\nDone.\n',
    'utf8',
  );
  execFileSync('git', ['add', '-A'], { cwd: repo, windowsHide: true });
  execFileSync('git', ['commit', '-q', '-m', 'feat: ship relay slice 1'], {
    cwd: repo,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: '2026-12-17T08:00:00Z',
      GIT_COMMITTER_DATE: '2026-12-17T08:00:00Z',
    },
  });

  const root = realpathSync.native(repo);
  const now = Date.parse('2026-12-18T12:00:00Z');
  const prOpenMs = Date.parse('2026-12-17T07:00:00Z');
  const ciGreenMs = Date.parse('2026-12-17T07:30:00Z');
  const snapshot = buildDashboardSnapshot(
    [{ id: 'relay', name: 'Relay', path: root }],
    {
      version: 1,
      projects: [{
        id: 'relay',
        observedAt: now,
        assignments: [{
          id: 'task-1',
          attemptId: 'att-1',
          state: 'completed',
          sliceRef: 'relay/1',
          startedAt: Date.parse('2026-12-17T06:30:00Z'),
          endedAt: ciGreenMs,
          prOpenedAt: prOpenMs,
          ciGreenAt: ciGreenMs,
        }],
      }],
    },
    'relay',
    now,
  );
  const project = snapshot.projects[0];
  assert.ok(project);
  assert.equal(present(present(project.slices).plans[0]).state, 'active');
  assert.equal(present(present(project.slices).plans[0]).startedAt, '2026-12-17T06:30:00.000Z');
  assert.equal(present(present(project.slices).plans[0]).completedAt, '2026-12-17T08:00:00.000Z');
  assert.equal(present(present(project.slices).slices[0]).startedAt, '2026-12-17T06:30:00.000Z');
  assert.equal(present(present(project.slices).slices[0]).mergedAt, '2026-12-17T08:00:00.000Z');
  assert.equal(present(present(project.slices).slices[0]).mergePr, 18);
  assert.deepEqual(
    project.milestones.map(m => [m.kind, m.at, m.plan, m.sliceRef]),
    [
      ['pr-opened', '2026-12-17T07:00:00.000Z', 'relay.md', 'relay/1'],
      ['ci-green', '2026-12-17T07:30:00.000Z', 'relay.md', 'relay/1'],
      ['pr-merged', '2026-12-17T08:00:00.000Z', 'relay.md', 'relay/1'],
      ['plan-finished', '2026-12-17T08:00:00.000Z', 'relay.md', null],
    ],
  );
});

test('synthetic timeline has verified project-local lifecycle events', () => {
  const fixture = decode(readFileSync(new URL('../../../tests/fixtures/work-dashboard.json', import.meta.url), 'utf8'));
  for (const id of ['atlas', 'grove', 'relay']) {
    const project = list(field(fixture, 'projects')).find(project => field(project, 'id') === id);
    const slices = field(project, 'slices');
    const plans = list(field(slices, 'plans'));
    const milestones = list(field(project, 'milestones'));
    assert.ok(plans.length && milestones.length);
    let last = 0;
    for (const event of milestones) {
      const at = Date.parse(textValue(field(event, 'at')));
      assert.ok(at >= last && at <= Date.parse(textValue(field(fixture, 'observedAt'))));
      last = at;
      const planName = field(event, 'plan');
      const sliceRef = field(event, 'sliceRef');
      assert.ok(plans.some(plan => field(plan, 'name') === planName));
      if (sliceRef) {
        assert.ok(list(field(slices, 'slices')).some(slice => field(slice, 'ref') === sliceRef && field(slice, 'plan') === planName));
      }
    }
    for (const slice of list(field(slices, 'slices')).filter(slice => field(slice, 'state') === 'merged')) {
      assert.ok(Date.parse(textValue(field(slice, 'startedAt'))) <= Date.parse(textValue(field(slice, 'mergedAt'))));
      assert.deepEqual(field(slice, 'prs'), [{ number: field(slice, 'mergePr'), url: null }]);
    }
  }
});
