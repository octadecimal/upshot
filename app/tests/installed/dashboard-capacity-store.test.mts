import { decode, field, list, present, textValue } from './assertions.mts';
import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync, cpSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync,
  readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import {
  CAPACITY_PRUNE_AGE_MS,
  clearCapacity,
  describePoolIdentity,
  listCapacity,
  mergeCapacityEvidence,
  normalizePoolId,
  readPersistedCapacity,
  saveCapacity,
} from '../../../dist/cli.mjs';
import {
  DEFAULT_UI_PREFS,
  readUiPrefs,
  validateUiPrefs,
  writeUiPrefs,
} from '../../../dist/cli.mjs';
import { sanitizeAttempt } from '../../../dist/cli.mjs';
import { openRegistry } from '../../../dist/cli.mjs';
import {
  buildDashboardInsights,
  buildDashboardSnapshot,
  summarizeLearningOutcomes,
} from '../../../dist/cli.mjs';
import { openLearningStore } from '../../../tools/routing/learning.mjs';
import { PROFILES } from '../../../tools/routing/profiles.mjs';

const cli = fileURLToPath(new URL('../../../tools/upshot.mjs', import.meta.url));
const isPosix = process.platform !== 'win32';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 16, 18, 0, 0);
const RESET_SEC = Math.floor(NOW / 1000) + 7200;

function setup(t: TestContext) {
  const scratch = mkdtempSync(join(temporaryDirectory(), 'upshot-cap-store-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const home = join(scratch, 'home');
  mkdirSync(home);
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const command = (...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', ...args], {
      cwd: scratch, env, encoding: 'utf8',
    });
    return { code: status, stdout, stderr };
  };
  const json = (...args: string[]) => {
    const result = command(...args);
    assert.equal(result.code, 0, result.stderr);
    return decode(result.stdout);
  };
  function project(name: string) {
    const root = join(scratch, name);
    cpSync(new URL('../../../tests/fixtures/slice-browser/', import.meta.url), root, { recursive: true });
    execFileSync('git', ['init', '-q', root]);
    return realpathSync.native(root);
  }
  const registry = openRegistry(home);
  return { scratch, home, env, command, json, project, registry };
}

function codexPayload(subscription = 'demo', observedAt = NOW - 1000, usedPercent = 30) {
  return {
    version: 1,
    subscription,
    observedAt,
    accountId: 'secret-codex-account',
    credentials: 'tok_secret',
    creditBalance: 999.5,
    result: {
      rateLimitsByLimitId: {
        codex: {
          limitId: 'codex',
          creditsSpendable: true,
          primary: { usedPercent, windowDurationMins: 300, resetsAt: RESET_SEC },
          secondary: { usedPercent: 15, windowDurationMins: 10080, resetsAt: RESET_SEC + 86400 },
        },
      },
    },
  };
}

function claudePayload(subscription = 'acct-a', observedAt = NOW - 1000, used = 40) {
  return {
    version: 1,
    subscription,
    source: 'telemetry',
    observedAt,
    usageCreditsSpendable: true,
    account: 'private@example.test',
    creditBalance: 123.45,
    rateLimits: {
      five_hour: { used_percentage: used, resets_at: RESET_SEC },
      seven_day: { used_percentage: 25, resets_at: RESET_SEC + 86400 },
      spend_limit: { used: 50, limit: 200 },
    },
  };
}

function antigravityPayload(account = 'acct-a', observedAt = NOW - 1000) {
  return {
    version: 1,
    account,
    observedAt,
    creditOveragesOff: true,
    credentials: 'ag-secret',
    creditBalance: 500,
    groups: {
      gemini: {
        five_hour: { remainingPercent: 80, resetsAt: RESET_SEC },
        weekly: { remainingPercent: 60, resetsAt: RESET_SEC + 86400 },
      },
      claude_gpt: {
        five_hour: { remainingPercent: 45, resetsAt: RESET_SEC },
        weekly: { remainingPercent: 20, resetsAt: RESET_SEC + 86400 },
      },
    },
  };
}

test('capacity-store saves, strips secrets, lists, and clears all four provider formats', (t) => {
  const { registry } = setup(t);
  const codexSaved = saveCapacity(registry.store, 'codex', codexPayload('demo'), NOW);
  assert.equal(codexSaved.provider, 'codex');
  assert.equal(codexSaved.scope, 'demo');
  assert.equal(codexSaved.pools.length, 1);
  assert.equal(codexSaved.observations.length, 2);

  const claudeSaved = saveCapacity(registry.store, 'claude', claudePayload('acct-a'), NOW);
  assert.equal(claudeSaved.provider, 'claude');
  assert.equal(claudeSaved.scope, 'acct-a');
  assert.equal(present(claudeSaved.pools[0]).id, 'claude-subscription:acct-a');

  const agSaved = saveCapacity(registry.store, 'antigravity', antigravityPayload('acct-a'), NOW);
  assert.equal(agSaved.provider, 'antigravity');
  assert.equal(agSaved.scope, 'acct-a');
  assert.deepEqual(agSaved.pools.map(p => p.name), [
    'Antigravity · Gemini Models',
    'Antigravity · Claude & GPT',
  ]);

  const manualSaved = saveCapacity(registry.store, 'manual', {
    version: 1,
    poolId: 'claude-subscription:acct-b',
    source: 'user',
    observedAt: NOW - 2000,
    accountId: 'manual-secret-acct',
    creditBalance: 77,
    windows: [
      { window: 'five_hour', remaining: 55, resetsAt: NOW + 3600_000 },
      { window: 'seven_day', remaining: 70 },
    ],
  }, NOW);
  assert.equal(manualSaved.provider, 'manual');
  assert.equal(manualSaved.scope, 'acct-b');
  assert.equal(present(manualSaved.pools[0]).id, 'claude-subscription:acct-b');
  assert.deepEqual(manualSaved.observations.map(o => [o.window, o.remaining, o.source]), [
    ['five_hour', 55, 'user'],
    ['seven_day', 70, 'user'],
  ]);

  // Verify atomic files exist with 0o600 permissions (POSIX) and zero secrets persisted on disk.
  const capDir = join(registry.store, 'capacity');
  const files = readdirSync(capDir).sort();
  assert.equal(files.length, 4);
  for (const name of files) {
    assert.match(name, /^(codex|claude|antigravity|manual)-[a-f0-9]{64}\.json$/);
    const full = join(capDir, name);
    const stat = lstatSync(full);
    assert.ok(stat.isFile() && stat.nlink === 1);
    if (isPosix) {
      assert.equal(stat.mode & 0o077, 0);
    }
    const raw = readFileSync(full, 'utf8');
    assert.doesNotMatch(raw, /secret|private@|creditBalance|spend_limit|creditsSpendable|usageCredits|creditOverages/i);
  }
  if (isPosix) {
    assert.equal(lstatSync(capDir).mode & 0o077, 0);
  }

  // Deterministic overwrite for same (provider, scope) creates no extra file.
  saveCapacity(registry.store, 'codex', codexPayload('demo', NOW - 500, 10), NOW);
  assert.equal(readdirSync(capDir).length, 4);

  const listed = listCapacity(registry.store, NOW);
  assert.equal(listed.length, 4);
  const codexRow = listed.find(r => r.provider === 'codex' && r.scope === 'demo');
  assert.ok(codexRow);
  assert.equal(field(codexRow.observations.find(o => field(o, "window") === '300 min'), "remaining"), 90);

  // Scoped clear removes only targeted record.
  assert.equal(clearCapacity(registry.store, { provider: 'claude', scope: 'acct-a' }, NOW).cleared, 1);
  assert.equal(listCapacity(registry.store, NOW).length, 3);

  // Provider clear removes only that provider.
  assert.equal(clearCapacity(registry.store, { provider: 'antigravity' }, NOW).cleared, 1);
  assert.equal(listCapacity(registry.store, NOW).length, 2);

  // Clear all removes remaining records.
  assert.equal(clearCapacity(registry.store, { all: true }, NOW).cleared, 2);
  assert.equal(listCapacity(registry.store, NOW).length, 0);
});

test('capacity-store rejects invalid providers, canonical windows, bounds, and path traversal scopes', (t) => {
  const { registry } = setup(t);
  assert.throws(() => saveCapacity(registry.store, 'unknown', codexPayload(), NOW), /provider/i);
  assert.throws(() => saveCapacity(registry.store, 'codex', codexPayload('../../../escape'), NOW), /Invalid Codex/i);
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, scope: '../../../escape', targetProvider: 'other', observedAt: NOW,
    windows: [{ window: 'daily', remaining: 50 }],
  }, NOW), /scope/i);
  // Invalid canonical window names per provider
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, poolId: 'codex-chatgpt:demo:codex', observedAt: NOW,
    windows: [{ window: 'five_hour', remaining: 50 }],
  }, NOW), /window/i);
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, poolId: 'claude-subscription:demo', observedAt: NOW,
    windows: [{ window: '300 min', remaining: 50 }],
  }, NOW), /window/i);
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, poolId: 'antigravity:acct-a:gemini', observedAt: NOW,
    windows: [{ window: 'seven_day', remaining: 50 }],
  }, NOW), /window/i);
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, targetProvider: 'antigravity', scope: 'acct-a', group: 'unknown_group', observedAt: NOW,
    windows: [{ window: 'five_hour', remaining: 50 }],
  }, NOW), /group/i);
  // Out of bounds remaining, resetsAt <= observedAt, observedAt > now, invalid source
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, poolId: 'claude-subscription:demo', observedAt: NOW,
    windows: [{ window: 'five_hour', remaining: 101 }],
  }, NOW), /remaining/i);
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, poolId: 'claude-subscription:demo', observedAt: NOW,
    windows: [{ window: 'five_hour', remaining: -1 }],
  }, NOW), /remaining/i);
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, poolId: 'claude-subscription:demo', observedAt: NOW,
    windows: [{ window: 'five_hour', remaining: 50, resetsAt: NOW }],
  }, NOW), /resetsAt/i);
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, poolId: 'claude-subscription:demo', observedAt: NOW + 1,
    windows: [{ window: 'five_hour', remaining: 50 }],
  }, NOW), /observedAt/i);
  assert.throws(() => saveCapacity(registry.store, 'manual', {
    version: 1, poolId: 'claude-subscription:demo', source: 'estimate', observedAt: NOW,
    windows: [{ window: 'five_hour', remaining: 50 }],
  }, NOW), /source/i);
});

test('capacity-store retains 1h-7d stale readings and prunes files older than 7 days on save and clear', (t) => {
  const { registry } = setup(t);
  assert.equal(CAPACITY_PRUNE_AGE_MS, 7 * DAY);
  const oldTime = NOW - 8 * DAY;
  const staleTime = NOW - 2 * DAY;

  // Save an old record at oldTime, then a stale record 6 days later (not yet >7d apart).
  saveCapacity(registry.store, 'claude', claudePayload('old-acct', oldTime), oldTime);
  saveCapacity(registry.store, 'claude', claudePayload('stale-acct', staleTime), staleTime);

  // Read at NOW keeps stale (1h-7d) as dated stale evidence, ignores >7d without mutating disk.
  const persistedBefore = readPersistedCapacity(registry.store, NOW);
  assert.ok(persistedBefore);
  assert.deepEqual(persistedBefore.pools.map(p => p.id), ['claude-subscription:stale-acct']);
  assert.equal(readdirSync(join(registry.store, 'capacity')).length, 2);

  // Save a fresh record at NOW -> auto-prunes the 8-day-old file while retaining the 2-day stale file.
  const saved = saveCapacity(registry.store, 'codex', codexPayload('demo', NOW - 1000), NOW);
  assert.equal(saved.pruned, 1);
  const listed = listCapacity(registry.store, NOW);
  assert.equal(listed.length, 2);
  const staleEntry = listed.find(r => r.scope === 'stale-acct');
  assert.ok(staleEntry);
  assert.equal(staleEntry.stale, true);

  // Snapshot renders the 2-day-old reading as dated stale evidence (remaining: null, stale: true).
  const persisted = readPersistedCapacity(registry.store, NOW);
  assert.ok(persisted);
  const snapshot = buildDashboardSnapshot([], {
    version: 1,
    projects: [],
    capacity: persisted,
    workspacePoolIds: persisted.pools.map(p => p.id),
  }, undefined, NOW);
  const stalePools = snapshot.pools.filter(p => p.groupId === 'claude-subscription:stale-acct');
  assert.equal(stalePools.length, 2);
  for (const pool of stalePools) {
    assert.equal(pool.remaining, null);
    assert.equal(pool.stale, true);
    assert.equal(pool.observedAt, new Date(staleTime).toISOString());
  }

  // Clear also auto-prunes >7d files when clearing another provider.
  saveCapacity(registry.store, 'antigravity', antigravityPayload('ancient', oldTime), oldTime);
  const cleared = clearCapacity(registry.store, { provider: 'codex', scope: 'demo' }, NOW);
  assert.equal(cleared.cleared, 1);
  assert.equal(cleared.pruned, 1);
  assert.equal(readdirSync(join(registry.store, 'capacity')).length, 1);
});

test('capacity-store and ui-prefs reject symlinks, hardlinks, and unsafe POSIX permissions', (t) => {
  const { registry, scratch } = setup(t);
  saveCapacity(registry.store, 'codex', codexPayload('demo'), NOW);
  const capDir = join(registry.store, 'capacity');
  const [storedName] = readdirSync(capDir);
  const storedPath = join(capDir, present(storedName));

  // Hardlink rejection on capacity file: reads and target writes reject, snapshot degrades gracefully, clear recovers
  const hardlinkPath = join(scratch, 'hardlink-cap.json');
  const originalContent = readFileSync(storedPath, 'utf8');
  linkSync(storedPath, hardlinkPath);
  assert.throws(() => readPersistedCapacity(registry.store, NOW), /Unsafe|regular/i);
  assert.throws(() => saveCapacity(registry.store, 'codex', codexPayload('demo'), NOW), /Unsafe|regular/i);
  // Unrelated saveCapacity still succeeds while another file is hardlinked
  saveCapacity(registry.store, 'claude', claudePayload('unrelated-acct'), NOW);
  // Targeted clear removes the offending hardlinked entry cleanly without modifying external target
  assert.equal(clearCapacity(registry.store, { provider: 'codex', scope: 'demo' }, NOW).cleared, 1);
  assert.equal(readFileSync(hardlinkPath, 'utf8'), originalContent);
  rmSync(hardlinkPath);
  assert.equal(listCapacity(registry.store, NOW).length, 1);
  clearCapacity(registry.store, { all: true }, NOW);

  // Symlink rejection on capacity file (best-effort on Windows if developer mode disabled)
  saveCapacity(registry.store, 'codex', codexPayload('demo'), NOW);
  const targetFile = join(scratch, 'target.json');
  const targetContent = readFileSync(storedPath, 'utf8');
  writeFileSync(targetFile, targetContent);
  rmSync(storedPath);
  let symlinkCreated = false;
  try {
    symlinkSync(targetFile, storedPath);
    symlinkCreated = true;
  } catch {
    // Windows without symlink privilege
  }
  if (symlinkCreated) {
    assert.throws(() => readPersistedCapacity(registry.store, NOW), /Unsafe|regular/i);
    assert.throws(() => saveCapacity(registry.store, 'codex', codexPayload('demo'), NOW), /Unsafe|regular/i);
    // clear --all recovers by unlinking symlink entry without touching external target
    assert.equal(clearCapacity(registry.store, { all: true }, NOW).cleared, 1);
    assert.equal(readFileSync(targetFile, 'utf8'), targetContent);
  }

  // POSIX permission check: reads reject, clear --all recovers
  if (isPosix) {
    saveCapacity(registry.store, 'codex', codexPayload('demo'), NOW);
    chmodSync(storedPath, 0o644);
    assert.throws(() => readPersistedCapacity(registry.store, NOW), /Unsafe|permission/i);
    assert.equal(clearCapacity(registry.store, { all: true }, NOW).cleared, 1);
  }

  // ui-prefs symlink/hardlink rejection
  const written = writeUiPrefs(registry.store, { refreshIntervalSec: 30, timeZoneMode: 'utc' });
  assert.equal(written.prefs.refreshIntervalSec, 30);
  assert.equal(written.prefs.timeZoneMode, 'utc');
  assert.equal(written.prefs.defaultOpenOnly, true);
  assert.equal(written.prefs.defaultView, 'list');
  assert.match(written.revision, /^[a-f0-9]{64}$/);

  const uiPrefsFile = join(registry.store, 'ui-prefs.json');
  const uiHardlink = join(scratch, 'ui-hardlink.json');
  linkSync(uiPrefsFile, uiHardlink);
  assert.throws(() => readUiPrefs(registry.store), /Unsafe|regular/i);
  assert.throws(() => writeUiPrefs(registry.store, { refreshIntervalSec: 60 }, written.revision), /Unsafe|regular/i);
  rmSync(uiHardlink);

  // Revision conflict detection
  assert.throws(
    () => writeUiPrefs(registry.store, { refreshIntervalSec: 300 }, '0'.repeat(64)),
    error => field(error, "code") === 'REVISION_CONFLICT' && field(error, "currentRevision") === written.revision,
  );
  // Closed allowlist validation
  assert.throws(() => validateUiPrefs({ refreshIntervalSec: 15 }), /refreshIntervalSec/i);
  assert.throws(() => validateUiPrefs({ timeZoneMode: 'est' }), /timeZoneMode/i);
  assert.throws(() => validateUiPrefs({ defaultOpenOnly: 'yes' }), /defaultOpenOnly/i);
  assert.throws(() => validateUiPrefs({ defaultView: 'calendar' }), /defaultView/i);
  assert.throws(() => validateUiPrefs({ extraKey: true }), /unknown/i);
  // Absent ui-prefs returns defaults and null revision
  rmSync(uiPrefsFile);
  assert.deepEqual(readUiPrefs(registry.store), { prefs: { ...DEFAULT_UI_PREFS }, revision: null });
});

test('pool normalization keeps distinct accounts separate, merges duplicates safely, and derives fallback labels', () => {
  // Prefix-only alias normalization preserves opaque account/subscription segment
  assert.equal(normalizePoolId('claude:acct-a'), 'claude-subscription:acct-a');
  assert.equal(normalizePoolId('claude:acct-b'), 'claude-subscription:acct-b');
  assert.equal(normalizePoolId('claude-subscription:acct-a'), 'claude-subscription:acct-a');
  assert.equal(normalizePoolId('codex:demo:codex'), 'codex-chatgpt:demo:codex');
  assert.equal(normalizePoolId('codex:demo'), 'codex:demo');
  assert.equal(normalizePoolId('antigravity:acct-a:gemini'), 'antigravity:acct-a:gemini');
  assert.equal(normalizePoolId('antigravity:acct-b:gemini'), 'antigravity:acct-b:gemini');
  assert.equal(normalizePoolId('shared'), 'shared');
  assert.equal(normalizePoolId('demo-pool'), 'demo-pool');

  // Fallback labels and provider inference
  assert.deepEqual(describePoolIdentity('antigravity:acct-a:gemini'), {
    provider: 'antigravity', scope: 'acct-a', name: 'Antigravity · Gemini Models', subscription: 'Antigravity',
  });
  assert.deepEqual(describePoolIdentity('antigravity:acct-b:claude_gpt'), {
    provider: 'antigravity', scope: 'acct-b', name: 'Antigravity · Claude & GPT', subscription: 'Antigravity',
  });
  assert.deepEqual(describePoolIdentity('claude:acct-a'), {
    provider: 'claude', scope: 'acct-a', name: 'Claude subscription', subscription: 'Claude',
  });
  assert.deepEqual(describePoolIdentity('codex-chatgpt:demo:codex_extra'), {
    provider: 'codex', scope: 'demo', name: 'Codex ChatGPT · codex_extra', subscription: 'Codex ChatGPT',
  });
  assert.deepEqual(describePoolIdentity('shared'), { provider: 'other' });

  // Duplicate pool IDs (including alias collisions) merge without throwing in capacity.mjs
  const duplicateCapacity = {
    maxAgeMs: HOUR,
    pools: [
      { id: 'claude:acct-a', name: 'Claude', subscription: 'Claude', windows: ['five_hour'] },
      { id: 'claude-subscription:acct-a', name: 'Claude subscription', subscription: 'Claude', windows: ['seven_day'] },
      { id: 'antigravity:acct-a:gemini', windows: ['five_hour'] },
      { id: 'antigravity:acct-b:gemini', windows: ['five_hour'] },
    ],
    observations: [
      { poolId: 'claude:acct-a', window: 'five_hour', source: 'telemetry', observedAt: NOW - 1000, remaining: 65, unit: '%' },
      { poolId: 'claude-subscription:acct-a', window: 'seven_day', source: 'telemetry', observedAt: NOW - 1000, remaining: 40, unit: '%' },
      { poolId: 'antigravity:acct-a:gemini', window: 'five_hour', source: 'user', observedAt: NOW - 1000, remaining: 80, unit: '%' },
      { poolId: 'antigravity:acct-b:gemini', window: 'five_hour', source: 'user', observedAt: NOW - 1000, remaining: 25, unit: '%' },
    ],
  };
  const merged = mergeCapacityEvidence(duplicateCapacity);
  assert.equal(merged.pools.length, 3);
  assert.deepEqual(
    present(merged.pools.find(p => p.id === 'claude-subscription:acct-a')).windows,
    ['five_hour', 'seven_day'],
  );

  // Snapshot joins duplicate pools cleanly without blanking, keeps distinct Antigravity accounts separate,
  // and labels unknown-balance pools with readable provider + fallback names.
  const entries = [{ id: 'p1', name: 'Atlas', path: '/nonexistent-pure-test' }];
  const snapshot = buildDashboardSnapshot(entries, {
    version: 1,
    projects: [{
      id: 'p1',
      observedAt: NOW,
      assignments: [
        { id: 't1', attemptId: 'a1', state: 'started', poolIds: ['claude:acct-a', 'antigravity:acct-a:gemini'] },
        { id: 't2', attemptId: 'a2', state: 'started', poolIds: ['antigravity:acct-b:gemini', 'antigravity:acct-c:claude_gpt'] },
      ],
    }],
    capacity: duplicateCapacity,
  }, undefined, NOW);

  assert.equal(snapshot.capacitySource, 'partial');
  const claudePools = snapshot.pools.filter(p => p.groupId === 'claude-subscription:acct-a');
  assert.deepEqual(claudePools.map(p => [p.window, p.remaining, p.provider]), [
    ['five_hour', 65, 'claude'],
    ['seven_day', 40, 'claude'],
  ]);
  const agA = snapshot.pools.find(p => p.groupId === 'antigravity:acct-a:gemini');
  assert.ok(agA);
  const agB = snapshot.pools.find(p => p.groupId === 'antigravity:acct-b:gemini');
  assert.ok(agB);
  const agC = snapshot.pools.find(p => p.groupId === 'antigravity:acct-c:claude_gpt');
  assert.ok(agC);
  assert.equal(agA.remaining, 80);
  assert.equal(agA.name, 'Antigravity · Gemini Models');
  assert.equal(agA.provider, 'antigravity');
  assert.equal(agB.remaining, 25);
  assert.equal(agB.name, 'Antigravity · Gemini Models');
  assert.notEqual(agA.id, agB.id);
  // Unknown-balance pool still gets human-readable fallback name, provider, and subscription.
  assert.equal(agC.remaining, null);
  assert.equal(agC.provider, 'antigravity');
  assert.equal(agC.name, 'Antigravity · Claude & GPT');
  assert.equal(agC.subscription, 'Antigravity');

  // Overlay replaces persisted readings for same (provider, scope) while preserving other scopes.
  const persisted = {
    persisted: true,
    maxAgeMs: HOUR,
    pools: [
      { id: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', subscription: 'Codex ChatGPT', windows: ['300 min'] },
      { id: 'claude-subscription:acct-a', name: 'Claude subscription', subscription: 'Claude', windows: ['five_hour'] },
    ],
    observations: [
      { poolId: 'codex-chatgpt:demo:codex', window: '300 min', source: 'telemetry', observedAt: NOW - 2000, remaining: 90, unit: '%' },
      { poolId: 'claude-subscription:acct-a', window: 'five_hour', source: 'telemetry', observedAt: NOW - 2000, remaining: 50, unit: '%' },
    ],
  };
  const codexOverlay = {
    overlay: true,
    maxAgeMs: HOUR,
    pools: [
      { id: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', subscription: 'Codex ChatGPT', windows: ['300 min'] },
    ],
    observations: [], // empty result -> balance is now unknown, must replace old 90%
  };
  const replaced = mergeCapacityEvidence(persisted, codexOverlay);
  assert.equal(replaced.pools.length, 2);
  assert.equal(replaced.observations.filter(o => o.poolId === 'codex-chatgpt:demo:codex').length, 0);
  assert.equal(replaced.observations.filter(o => o.poolId === 'claude-subscription:acct-a').length, 1);
});

test('sanitizeAttempt retains validated subscription, rationale, and learning while stripping unsafe fields', () => {
  const valid = sanitizeAttempt({
    id: 'task-1',
    attemptId: 'att-1',
    state: 'started',
    subscription: 'Codex ChatGPT',
    rationale: 'Preferred economical route under balanced strategy.',
    learning: {
      summary: '8/10 first-pass (80%)',
      detail: '95% Wilson CI: 49% - 94%, non-overlapping.',
      prompt: 'secret prompt inside learning',
      credentials: 'tok_leak',
    },
    prompt: 'secret user prompt',
    childHandle: 'handle-123',
    credentials: 'api-key-leak',
    unknownField: 'dropped',
  }, NOW - 1000, NOW);

  assert.equal(valid.subscription, 'Codex ChatGPT');
  assert.equal(valid.rationale, 'Preferred economical route under balanced strategy.');
  assert.deepEqual(valid.learning, {
    summary: '8/10 first-pass (80%)',
    detail: '95% Wilson CI: 49% - 94%, non-overlapping.',
  });
  assert.doesNotMatch(JSON.stringify(valid), /secret|handle-123|api-key-leak|unknownField|tok_leak/);

  // Control characters, blank strings, and over-length strings are rejected/omitted.
  const invalid = sanitizeAttempt({
    id: 'task-2',
    attemptId: 'att-2',
    state: 'started',
    subscription: 'A'.repeat(81),
    rationale: 'Line1\nLine2',
    learning: { summary: 'Ok\x00bad', detail: 'Valid detail' },
  }, NOW - 1000, NOW);
  assert.equal(invalid.subscription, undefined);
  assert.equal(invalid.rationale, undefined);
  assert.equal(invalid.learning, undefined);

  // Over-length detail is omitted while valid summary is kept.
  const partialLearning = sanitizeAttempt({
    id: 'task-3',
    attemptId: 'att-3',
    state: 'completed',
    subscription: 'A'.repeat(80),
    rationale: 'B'.repeat(400),
    learning: { summary: 'C'.repeat(160), detail: 'D'.repeat(401) },
  }, NOW - 1000, NOW);
  assert.equal(present(partialLearning.subscription).length, 80);
  assert.equal(present(partialLearning.rationale).length, 400);
  assert.deepEqual(partialLearning.learning, { summary: 'C'.repeat(160) });
});

test('summarizeLearningOutcomes computes 95% Wilson CI, host separation, single-candidate, and cancellations-only', () => {
  const outcomes = [];
  // Group 1 (host: null): model-a 10/10 vs model-b 2/10 -> non-overlapping -> preferred model-a
  for (let idx = 0; idx < 10; idx += 1) {
    outcomes.push({
      projectId: 'proj-alpha', taskId: `a-${String(idx)}`, role: 'worker', taskClass: 'implementation',
      difficulty: 'routine', modelRevision: 'openai:gpt-a', result: 'accepted', attempts: 1, rework: 0,
      firstPassAccepted: true,
    });
    outcomes.push({
      projectId: 'proj-alpha', taskId: `b-${String(idx)}`, role: 'worker', taskClass: 'implementation',
      difficulty: 'routine', modelRevision: 'anthropic:claude-b',
      result: idx < 2 ? 'accepted' : 'rejected', attempts: 1, rework: 0, firstPassAccepted: idx < 2,
    });
  }
  // Group 2 (host: 'codex') vs Group 3 (host: 'antigravity'): same workClass, kept separate by host
  outcomes.push({
    projectId: 'proj-beta', taskId: 'h-1', role: 'worker', taskClass: 'implementation',
    difficulty: 'routine', host: 'codex', modelRevision: 'openai:gpt-a',
    result: 'accepted', attempts: 1, rework: 0, firstPassAccepted: true,
  });
  outcomes.push({
    projectId: 'proj-beta', taskId: 'h-2', role: 'worker', taskClass: 'implementation',
    difficulty: 'routine', host: 'antigravity', modelRevision: 'google:gemini-a',
    result: 'accepted', attempts: 1, rework: 0, firstPassAccepted: true,
  });
  // Group 4: cancellations and infrastructure failures only -> interval: null
  outcomes.push({
    projectId: 'proj-beta', taskId: 'c-1', role: 'review', taskClass: 'review',
    difficulty: 'difficult', modelRevision: 'anthropic:claude-r',
    result: 'cancelled', attempts: 0, rework: 0, firstPassAccepted: false,
  });
  outcomes.push({
    projectId: 'proj-beta', taskId: 'c-2', role: 'review', taskClass: 'review',
    difficulty: 'difficult', modelRevision: 'anthropic:claude-r',
    result: 'infrastructure-failure', attempts: 0, rework: 0, firstPassAccepted: false,
  });

  const summary = summarizeLearningOutcomes(outcomes, { enabled: true, chosen: true });
  assert.equal(summary.enabled, true);
  assert.equal(summary.chosen, true);
  assert.equal(summary.totalOutcomes, 24);
  assert.equal(summary.minSamples, 10);
  assert.equal(summary.error, null);
  assert.deepEqual(summary.projectIds, [
    { projectId: 'proj-alpha', count: 20 },
    { projectId: 'proj-beta', count: 4 },
  ]);

  // Distinct groups for host: null, host: 'codex', host: 'antigravity', and review
  assert.equal(summary.groups.length, 4);
  const gNull = summary.groups.find(g => g.role === 'worker' && g.host === null);
  assert.ok(gNull);
  assert.equal(gNull.preferredModelRevision, 'openai:gpt-a');
  assert.equal(gNull.reason, 'higher-first-pass-acceptance');
  const candA = gNull.candidates.find(c => c.modelRevision === 'openai:gpt-a');
  assert.ok(candA);
  const candB = gNull.candidates.find(c => c.modelRevision === 'anthropic:claude-b');
  assert.ok(candB);
  assert.equal(candA.samples, 10);
  assert.equal(candA.firstPassAccepted, 10);
  assert.ok(present(candA.interval).lower > present(candB.interval).upper);

  // Single-candidate groups separated by host
  const gCodex = summary.groups.find(g => g.host === 'codex');
  assert.ok(gCodex);
  const gAg = summary.groups.find(g => g.host === 'antigravity');
  assert.ok(gAg);
  assert.equal(gCodex.reason, 'fewer-than-two-candidates');
  assert.equal(gAg.reason, 'fewer-than-two-candidates');
  assert.equal(gCodex.preferredModelRevision, null);

  // Cancellations / infrastructure failures only -> interval: null
  const gCancel = summary.groups.find(g => g.role === 'review');
  assert.ok(gCancel);
  assert.equal(present(gCancel.candidates[0]).samples, 0);
  assert.equal(present(gCancel.candidates[0]).cancellations, 1);
  assert.equal(present(gCancel.candidates[0]).infrastructureFailures, 1);
  assert.equal(present(gCancel.candidates[0]).interval, null);
});

test('buildDashboardInsights reads learning DB, handles corrupt DB rows, merges routing, rejects symlinked project prefs, and exposes profiles', async (t) => {
  const { home, project, registry, scratch } = setup(t);
  const atlasRoot = project('atlas');
  const groveRoot = project('grove');
  const atlas = registry.register(atlasRoot, 'Atlas');
  const grove = registry.register(groveRoot, 'Grove');
  const entries = registry.list();

  // Populate local learning store
  const store = openLearningStore(home);
  store.setEnabled(true);
  store.record({
    projectId: 'atlas-learning', taskId: 't1', role: 'worker', taskClass: 'implementation',
    difficulty: 'routine', modelRevision: 'openai:gpt-demo', result: 'accepted', attempts: 1, rework: 0,
  });

  // Write personal preferences and project preferences
  const personalDir = join(home, '.upshot-routing');
  mkdirSync(personalDir, { recursive: true });
  const personalObj = {
    version: 1,
    strategy: 'conserve',
    limits: { allowMetered: false, maxCost: { amount: 5, currency: 'USD' } },
  };
  writeFileSync(join(personalDir, 'preferences.json'), JSON.stringify(personalObj));
  writeFileSync(join(atlasRoot, '.upshot-routing.json'), JSON.stringify({
    version: 1,
    allow: [{ host: 'codex' }],
    limits: { maxCost: { amount: 2, currency: 'USD' } },
  }));

  // Hardlink on grove's .upshot-routing.json must be rejected with clear projectError
  const externalPrefs = join(scratch, 'external-routing.json');
  writeFileSync(externalPrefs, JSON.stringify({ version: 1, strategy: 'quality' }));
  linkSync(externalPrefs, join(groveRoot, '.upshot-routing.json'));

  const insights = await buildDashboardInsights(entries, home, NOW);
  assert.equal(insights.learning.enabled, true);
  assert.equal(insights.learning.chosen, true);
  assert.equal(insights.learning.totalOutcomes, 1);
  assert.equal(insights.learning.error, null);
  assert.deepEqual(insights.learning.projectIds, [{ projectId: 'atlas-learning', count: 1 }]);

  assert.deepEqual(insights.routing.personalRaw, personalObj);
  assert.match(present(insights.routing.personalRevision), /^[a-f0-9]{64}$/);
  assert.equal(insights.routing.personalError, null);
  assert.equal(present(insights.routing.personal).strategy, 'conserve');

  const atlasRouting = insights.routing.projects.find(p => p.id === atlas.id);
  assert.ok(atlasRouting);
  assert.equal(atlasRouting.projectError, null);
  assert.deepEqual(atlasRouting.effective.limits, { allowMetered: false, maxCost: { amount: 2, currency: 'USD' } });
  assert.deepEqual(present(atlasRouting.effective.preferences.project).allow, [{ host: 'codex' }]);

  const groveRouting = insights.routing.projects.find(p => p.id === grove.id);
  assert.ok(groveRouting);
  assert.equal(groveRouting.project, null);
  assert.match(present(groveRouting.projectError), /symlink|hardlink/i);

  assert.deepEqual(insights.profiles, PROFILES.map(row => ({ ...row })));

  // Corrupt DB row is caught into insights.learning.error without crashing
  const dbPath = join(home, '.upshot-learning', 'outcomes.sqlite');
  const db = new DatabaseSync(dbPath);
  db.prepare('INSERT INTO outcomes VALUES (?, ?, ?)').run('corrupt-proj', 'bad-row', '{not valid json');
  db.close();

  const corruptInsights = await buildDashboardInsights(entries, home, NOW);
  assert.equal(corruptInsights.learning.totalOutcomes, 0);
  assert.ok(typeof corruptInsights.learning.error === 'string' && corruptInsights.learning.error.length > 0);
  // Routing and profiles still succeed even when learning DB has a corrupt row
  assert.equal(present(corruptInsights.routing.personal).strategy, 'conserve');
  assert.equal(corruptInsights.profiles.length, PROFILES.length);
});

test('CLI supports capacity save/list/clear, isolates --insights opt-in, and separates --synthetic from --observations', (t) => {
  const { command, json, project, scratch, home } = setup(t);
  const atlasRoot = project('atlas');
  const atlas = json('register', atlasRoot, '--name', 'Atlas');
  const now = Date.now();
  const resetSec = Math.floor(now / 1000) + 7200;

  // Save persisted Claude and Antigravity capacity via CLI
  const claudeFile = join(scratch, 'claude.json');
  writeFileSync(claudeFile, JSON.stringify({
    version: 1, subscription: 'acct-a', source: 'telemetry', observedAt: now - 1000,
    rateLimits: { five_hour: { used_percentage: 35, resets_at: resetSec }, seven_day: { used_percentage: 20, resets_at: resetSec + 86400 } },
  }));
  const agFile = join(scratch, 'ag.json');
  writeFileSync(agFile, JSON.stringify({
    version: 1, account: 'acct-a', observedAt: now - 1000,
    groups: { gemini: { five_hour: { remainingPercent: 85, resetsAt: resetSec } } },
  }));

  // Missing --provider fails
  assert.equal(command('capacity', 'save', claudeFile).code, 2);

  json('capacity', 'save', '--provider', 'claude', claudeFile);
  json('capacity', 'save', '--provider', 'antigravity', agFile);
  assert.equal(list(json('capacity', 'list')).length, 2);

  // Set personal routing prefs so we can verify --insights opt-in isolation
  mkdirSync(join(home, '.upshot-routing'), { recursive: true });
  writeFileSync(join(home, '.upshot-routing', 'preferences.json'), JSON.stringify({
    version: 1, strategy: 'quality', pin: { subscriptionId: 'private-sub-marker' },
  }));

  // Ordinary snapshot includes persisted capacity but NEVER includes personal insights
  assert.match(command('snapshot', '--stage').stderr, /upshot dashboard serve/);
  const ordinary = json('snapshot');
  assert.equal(field(ordinary, "snapshot", "insights"), undefined);
  assert.ok(list(field(ordinary, "snapshot", "pools")).some(p => field(p, "groupId") === 'claude-subscription:acct-a' && field(p, "remaining") === 65));
  assert.ok(list(field(ordinary, "snapshot", "pools")).some(p => field(p, "groupId") === 'antigravity:acct-a:gemini' && field(p, "remaining") === 85));
  assert.doesNotMatch(JSON.stringify(ordinary), /private-sub-marker/);

  // Explicit --insights opts in to insights on CLI snapshot
  const withInsights = json('snapshot', '--insights');
  assert.equal(field(field(withInsights, "snapshot"), "insights", "routing", "personal", "strategy"), 'quality');
  assert.equal(field(field(withInsights, "snapshot"), "insights", "profiles", "length"), PROFILES.length);

  // Live --observations merges persisted capacity while replacing matching (provider, scope)
  const liveObs = join(scratch, 'live-obs.json');
  writeFileSync(liveObs, JSON.stringify({
    version: 1,
    projects: [{ id: field(atlas, "id"), observedAt: now, assignments: [] }],
  }));
  const liveMerged = json('snapshot', '--observations', liveObs);
  assert.ok(list(field(liveMerged, "snapshot", "pools")).some(p => field(p, "groupId") === 'claude-subscription:acct-a' && field(p, "remaining") === 65));
  assert.ok(list(field(liveMerged, "snapshot", "pools")).some(p => field(p, "groupId") === 'antigravity:acct-a:gemini' && field(p, "remaining") === 85));

  // Explicit --synthetic isolates demo snapshot from persisted capacity and rejects --insights
  assert.match(command('snapshot', '--synthetic').stderr, /Use --demo/);
  const synthetic = json('snapshot', '--observations', liveObs, '--demo');
  assert.deepEqual(field(synthetic, "snapshot", "pools"), []);
  assert.equal(field(synthetic, "snapshot", "capacitySource"), 'unavailable');
  assert.equal(field(synthetic, "snapshot", "insights"), undefined);
  assert.equal(command('snapshot', '--observations', liveObs, '--synthetic', '--insights').code, 2);

  // --codex-capacity on snapshot stays non-mutating
  const codexFile = join(scratch, 'codex.json');
  writeFileSync(codexFile, JSON.stringify({
    version: 1, subscription: 'demo', observedAt: now - 1000,
    result: { rateLimitsByLimitId: { codex: { limitId: 'codex', primary: { usedPercent: 20, windowDurationMins: 300, resetsAt: resetSec } } } },
  }));
  const withCodexOverlay = json('snapshot', '--codex-capacity', codexFile);
  assert.ok(list(field(withCodexOverlay, "snapshot", "pools")).some(p => field(p, "groupId") === 'codex-chatgpt:demo:codex' && field(p, "remaining") === 80));
  assert.ok(list(field(withCodexOverlay, "snapshot", "pools")).some(p => field(p, "groupId") === 'claude-subscription:acct-a' && field(p, "remaining") === 65));
  // Codex was NOT persisted by snapshot --codex-capacity
  assert.equal(list(json('capacity', 'list')).length, 2);

  // CLI capacity clear
  assert.equal(field(json('capacity', 'clear', '--provider', 'claude', '--scope', 'acct-a'), "cleared"), 1);
  assert.equal(list(json('capacity', 'list')).length, 1);
  assert.equal(field(json('capacity', 'clear', '--all'), "cleared"), 1);
  assert.equal(list(json('capacity', 'list')).length, 0);
});

test('buildDashboardSnapshot stays pure and HOME-free and plans commands never load node:sqlite', (t) => {
  const { registry, scratch } = setup(t);
  saveCapacity(registry.store, 'claude', claudePayload('acct-a'), NOW);
  // Direct buildDashboardSnapshot with no capacity evidence never reads persisted $HOME capacity.
  const pure = buildDashboardSnapshot([], { version: 1, projects: [] }, undefined, NOW);
  assert.deepEqual(pure.pools, []);
  assert.equal(pure.capacitySource, 'unavailable');
  assert.equal(field(pure, "insights"), undefined);

  // Merging two non-persisted sources combines window lists without throwing.
  const combined = mergeCapacityEvidence(
    {
      maxAgeMs: HOUR,
      pools: [{ id: 'claude:acct-a', windows: ['five_hour'] }],
      observations: [{ poolId: 'claude:acct-a', window: 'five_hour', source: 'telemetry', observedAt: NOW - 1000, remaining: 50, unit: '%' }],
    },
    {
      maxAgeMs: HOUR,
      pools: [{ id: 'claude-subscription:acct-a', windows: ['seven_day'] }],
      observations: [{ poolId: 'claude-subscription:acct-a', window: 'seven_day', source: 'telemetry', observedAt: NOW - 1000, remaining: 30, unit: '%' }],
    },
  );
  assert.equal(combined.pools.length, 1);
  assert.deepEqual(present(combined.pools[0]).windows, ['five_hour', 'seven_day']);
  assert.equal(combined.observations.length, 2);

  // Verify plans commands do not eagerly load tools/routing/learning.mjs or node:sqlite.
  const coverageDir = join(scratch, 'cov');
  mkdirSync(coverageDir);
  const sampleRepo = fileURLToPath(new URL('../../../tests/fixtures/sample-repo/', import.meta.url));
  const check = spawnSync(process.execPath, [cli, 'plans', 'check'], {
    cwd: sampleRepo,
    env: { ...process.env, NODE_V8_COVERAGE: coverageDir },
    encoding: 'utf8',
  });
  assert.equal(check.status, 0, check.stderr);
  const loadedUrls = readdirSync(coverageDir)
    .filter(name => name.endsWith('.json'))
    .flatMap(name => list(field(decode(readFileSync(join(coverageDir, name), 'utf8')), "result")))
    .map(entry => textValue(field(entry, 'url')));
  assert.ok(!loadedUrls.some(url => url.includes('learning.mjs') || url.includes('sqlite')),
    `Unexpected sqlite/learning load during plans check: ${loadedUrls.filter(u => u.includes('learning') || u.includes('sqlite')).join(', ')}`);
});

test('corrupt, future-version, or unsafe capacity files do not break listCapacity or dashboard snapshot', (t) => {
  const { json, project, registry, scratch } = setup(t);
  const atlasRoot = project('atlas');
  json('register', atlasRoot, '--name', 'Atlas');
  const now = Date.now();
  const resetSec = Math.floor(now / 1000) + 7200;

  saveCapacity(registry.store, 'claude', {
    version: 1, subscription: 'acct-a', source: 'telemetry', observedAt: now - 1000,
    rateLimits: { five_hour: { used_percentage: 25, resets_at: resetSec } },
  }, now);

  const capDir = join(registry.store, 'capacity');
  // Corrupt JSON file matching the capacity filename pattern
  writeFileSync(join(capDir, `codex-${'a'.repeat(64)}.json`), '{not valid json', { mode: 0o600 });
  // Future version: 2 file matching the capacity filename pattern
  writeFileSync(join(capDir, `codex-${'b'.repeat(64)}.json`), JSON.stringify({
    version: 2, provider: 'codex', scope: 'future', observedAt: now - 1000, pools: [], observations: [],
  }), { mode: 0o600 });

  const listed = listCapacity(registry.store, now);
  assert.equal(listed.length, 1);
  assert.equal(present(listed[0]).scope, 'acct-a');

  const persisted = readPersistedCapacity(registry.store, now);
  assert.ok(persisted);
  assert.deepEqual(persisted.pools.map(p => p.id), ['claude-subscription:acct-a']);

  const snap = field(json('snapshot'), "snapshot");
  assert.equal(field(snap, "projects", "length"), 1);
  assert.equal(field(field(snap, "projects"), 0, "sources", "plans"), 'available');
  assert.ok(list(field(snap, "pools")).some(p => field(p, "groupId") === 'claude-subscription:acct-a' && field(p, "remaining") === 75));

  // Even an unsafe hardlinked capacity file does not crash dashboard snapshot; capacity clear --all recovers it
  const validName = readdirSync(capDir).find(name => name.startsWith('claude-'));
  assert.ok(validName);
  const hardlinkPath = join(scratch, 'external-link.json');
  linkSync(join(capDir, validName), hardlinkPath);
  const degraded = field(json('snapshot'), "snapshot");
  assert.equal(field(degraded, "projects", "length"), 1);
  assert.equal(field(field(degraded, "projects"), 0, "sources", "plans"), 'available');
  assert.equal(field(json('capacity', 'clear', '--all'), "cleared"), 3);
  assert.equal(listCapacity(registry.store, now).length, 0);
  rmSync(hardlinkPath);
});

test('clearCapacity clears opaque-scope manual readings by targeted pool provider and scope, including partial removal', (t) => {
  const { registry } = setup(t);

  // Single-pool manual reading with opaque scope cleared by provider + targeted scope
  saveCapacity(registry.store, 'manual', {
    version: 1,
    scope: 'phone-note',
    observedAt: NOW - 1000,
    pools: [{
      poolId: 'claude-subscription:acct-b',
      windows: [{ window: 'five_hour', remaining: 40 }],
    }],
  }, NOW);
  assert.equal(clearCapacity(registry.store, { provider: 'claude', scope: 'acct-b' }, NOW).cleared, 1);
  assert.equal(readPersistedCapacity(registry.store, NOW), null);

  // Single-pool manual reading cleared by targeted --scope alone
  saveCapacity(registry.store, 'manual', {
    version: 1,
    scope: 'phone-note-2',
    observedAt: NOW - 1000,
    pools: [{
      poolId: 'claude-subscription:acct-b',
      windows: [{ window: 'five_hour', remaining: 40 }],
    }],
  }, NOW);
  assert.equal(clearCapacity(registry.store, { scope: 'acct-b' }, NOW).cleared, 1);
  assert.equal(readPersistedCapacity(registry.store, NOW), null);

  // Multi-pool manual reading: partial removal rewrites file keeping non-matching pools and observations
  saveCapacity(registry.store, 'manual', {
    version: 1,
    scope: 'multi-note',
    observedAt: NOW - 1000,
    pools: [
      { poolId: 'claude-subscription:acct-b', windows: [{ window: 'five_hour', remaining: 40 }] },
      { poolId: 'antigravity:acct-a:gemini', windows: [{ window: 'five_hour', remaining: 85 }] },
    ],
  }, NOW);
  assert.equal(clearCapacity(registry.store, { provider: 'claude', scope: 'acct-b' }, NOW).cleared, 1);
  const afterPartial = readPersistedCapacity(registry.store, NOW);
  assert.ok(afterPartial);
  assert.deepEqual(afterPartial.pools.map(p => p.id), ['antigravity:acct-a:gemini']);
  assert.deepEqual(afterPartial.observations.map(o => [o.poolId, o["remaining"]]), [['antigravity:acct-a:gemini', 85]]);

  // Removing the last remaining pool deletes the manual file
  assert.equal(clearCapacity(registry.store, { provider: 'antigravity', scope: 'acct-a' }, NOW).cleared, 1);
  assert.equal(readPersistedCapacity(registry.store, NOW), null);
});
