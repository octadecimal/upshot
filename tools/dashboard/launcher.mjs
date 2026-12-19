import { spawn } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import buildHashHelper from './build-hash.cjs';

const { readDashboardBuildInfo } = buildHashHelper;

const DEFAULT_PLUGIN_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BUILD_HASH_PATTERN = /^[a-f0-9]{16}$/;
const DEFAULT_RESTART_TIMEOUT_MS = 3000;
const SUBPROCESS_TIMEOUT_MS = 10_000;
const isPosix = process.platform !== 'win32';

function pause(ms) {
  return new Promise(done => { setTimeout(done, ms); });
}

function parseJsonLine(text) {
  const lines = String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      const parsed = JSON.parse(lines[i]);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      // Ignore non-JSON lines.
    }
  }
  return null;
}

/** Verify `skills/upshot-plan/scripts/start-server.cjs` exists inside this plugin root. */
export function resolveLauncherScript(pluginRoot = DEFAULT_PLUGIN_ROOT) {
  const root = resolve(pluginRoot || DEFAULT_PLUGIN_ROOT);
  const launcherScript = join(root, 'skills', 'upshot-plan', 'scripts', 'start-server.cjs');
  const stat = lstatSync(launcherScript, { throwIfNoEntry: false });
  if (!stat || !stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(
      'Cannot run dashboard server commands from this checkout because skills/upshot-plan/scripts/start-server.cjs is absent (this looks like a repository-pinned npx plan-tools cache). Run upshot dashboard serve, status, or stop from the active installed Upshot plugin root instead.',
    );
  }
  return { pluginRoot: root, launcherScript };
}

/** Read and validate `state/staged-meta.json` if it is a regular single-link private file. */
export function readStagedMeta(sessionDir) {
  const filePath = join(sessionDir, 'state', 'staged-meta.json');
  const stat = lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) return null;
  if (isPosix && (stat.mode & 0o077) !== 0) return null;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.version !== 1) return null;
  const upshotVersion = typeof parsed.upshotVersion === 'string' && parsed.upshotVersion.trim()
    ? parsed.upshotVersion.trim()
    : null;
  const buildHash = typeof parsed.buildHash === 'string' && BUILD_HASH_PATTERN.test(parsed.buildHash)
    ? parsed.buildHash
    : null;
  if (!upshotVersion || !buildHash) return null;
  return { upshotVersion, buildHash };
}

function isStartLockActive(sessionDir) {
  const lockFile = join(sessionDir, 'state', 'start.lock');
  const stat = lstatSync(lockFile, { throwIfNoEntry: false });
  if (!stat) return false;
  try {
    const parsed = JSON.parse(readFileSync(lockFile, 'utf8'));
    if (!Number.isInteger(parsed?.pid) || parsed.pid <= 0) return true;
    try {
      process.kill(parsed.pid, 0);
      return true;
    } catch (error) {
      return error?.code !== 'ESRCH';
    }
  } catch {
    return true;
  }
}

function runStartServerCaptured(launcherScript, args, timeoutMs = SUBPROCESS_TIMEOUT_MS) {
  return new Promise((done, reject) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const child = spawn(process.execPath, [launcherScript, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGTERM');
      } catch {
        // Ignore kill error on timeout.
      }
      reject(new Error('Preview launcher command timed out.'));
    }, timeoutMs);
    child.stdout.on('data', chunk => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', chunk => { stderr += chunk.toString('utf8'); });
    child.on('error', error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      done({
        code: code === null ? 1 : code,
        stdout,
        stderr,
        parsed: parseJsonLine(stdout),
      });
    });
  });
}

function runStartServerInherited(launcherScript, args) {
  return new Promise((done, reject) => {
    let forwarded = false;
    let child;
    const forwardSignal = signal => {
      if (forwarded || !child) return;
      forwarded = true;
      try {
        child.kill(signal);
      } catch {
        // Ignore if child already exited.
      }
    };
    const cleanup = () => {
      process.off('SIGINT', forwardSignal);
      process.off('SIGTERM', forwardSignal);
    };
    try {
      child = spawn(process.execPath, [launcherScript, ...args], {
        stdio: 'inherit',
        windowsHide: true,
      });
    } catch (error) {
      cleanup();
      reject(error);
      return;
    }
    process.on('SIGINT', forwardSignal);
    process.on('SIGTERM', forwardSignal);
    child.on('error', error => {
      cleanup();
      reject(error);
    });
    child.on('exit', code => {
      cleanup();
      done(code === null ? 1 : code);
    });
  });
}

function sanitizeStopResult(parsed, sessionDir) {
  if (!parsed) {
    return { status: 'error', sessionDir, error: 'Preview launcher returned no status record.' };
  }
  const out = {
    status: typeof parsed.status === 'string' ? parsed.status : 'error',
    sessionDir,
  };
  if (typeof parsed.http_status === 'number') out.httpStatus = parsed.http_status;
  if (typeof parsed.field === 'string') out.field = parsed.field;
  if (typeof parsed.host === 'string') out.host = parsed.host;
  if (typeof parsed.record === 'string') out.record = parsed.record;
  if (typeof parsed.error === 'string') out.error = parsed.error;
  return out;
}

async function waitForServerExit(launcherScript, sessionDir, timeoutMs) {
  const stopWaitingAt = Date.now() + timeoutMs;
  let delay = 25;
  for (;;) {
    const check = await runStartServerCaptured(launcherScript, ['status', '--session-dir', sessionDir]);
    if (check.parsed?.status === 'refused') {
      return { status: 'refused', parsed: check.parsed };
    }
    if (check.parsed?.status === 'not_running' && !isStartLockActive(sessionDir)) {
      return { status: 'exited' };
    }
    const remaining = stopWaitingAt - Date.now();
    if (remaining <= 0) {
      return { status: 'restart_timeout' };
    }
    await pause(Math.min(delay, remaining));
    delay = Math.min(delay * 2, 200);
  }
}

/** Non-blocking preflight inspecting running server, active plugin root, and staged assets. */
export async function dashboardStatus(store, options = {}) {
  const { pluginRoot, launcherScript } = resolveLauncherScript(options.pluginRoot);
  const sessionDir = join(store, 'preview');
  const active = readDashboardBuildInfo(pluginRoot);
  const staged = readStagedMeta(sessionDir);
  const res = await runStartServerCaptured(launcherScript, ['status', '--session-dir', sessionDir]);
  const parsed = res.parsed;

  if (parsed?.status === 'refused') {
    return {
      code: 1,
      output: {
        running: false,
        status: 'refused',
        sessionDir,
        activeVersion: active.upshotVersion,
        activeBuildHash: active.buildHash,
        runningVersion: null,
        runningBuildHash: null,
        stagedVersion: staged?.upshotVersion ?? null,
        stagedBuildHash: staged?.buildHash ?? null,
        versionDrift: false,
        driftDirection: 'none',
        ...(typeof parsed.record === 'string' ? { record: parsed.record } : {}),
        ...(typeof parsed.field === 'string' ? { field: parsed.field } : {}),
        ...(typeof parsed.host === 'string' ? { host: parsed.host } : {}),
        ...(typeof parsed.error === 'string' ? { error: parsed.error } : {}),
      },
    };
  }

  if (parsed?.status === 'running') {
    return {
      code: 0,
      output: {
        running: true,
        sessionDir,
        activeVersion: parsed.active_version ?? active.upshotVersion,
        activeBuildHash: parsed.active_build_hash ?? active.buildHash,
        runningVersion: parsed.upshot_version ?? null,
        runningBuildHash: parsed.build_hash ?? null,
        stagedVersion: staged?.upshotVersion ?? null,
        stagedBuildHash: staged?.buildHash ?? null,
        versionDrift: Boolean(parsed.version_drift),
        driftDirection: typeof parsed.drift_direction === 'string' ? parsed.drift_direction : 'none',
        ...(typeof parsed.url === 'string' ? { url: parsed.url } : {}),
      },
    };
  }

  return {
    code: 0,
    output: {
      running: false,
      sessionDir,
      activeVersion: active.upshotVersion,
      activeBuildHash: active.buildHash,
      runningVersion: null,
      runningBuildHash: null,
      stagedVersion: staged?.upshotVersion ?? null,
      stagedBuildHash: staged?.buildHash ?? null,
      versionDrift: false,
      driftDirection: 'none',
    },
  };
}

/** Delegate stop to `start-server.cjs stop` and return its sanitized JSON result. */
export async function dashboardStop(store, options = {}) {
  const { launcherScript } = resolveLauncherScript(options.pluginRoot);
  const sessionDir = join(store, 'preview');
  const res = await runStartServerCaptured(launcherScript, ['stop', '--session-dir', sessionDir]);
  const output = sanitizeStopResult(res.parsed, sessionDir);
  const ok = output.status === 'stopping' || output.status === 'not_running';
  return { code: ok ? 0 : 1, output };
}

/**
 * First-class active-plugin dashboard launcher with strict pre-stage ordering:
 * 1. Check `start-server.cjs status`; refuse immediately without touching `content/` or `state/`.
 * 2. Prevent silent downgrade of a newer server unless `--allow-downgrade` is set.
 * 3. Stop a drifted server and wait up to 3 s for clean exit before staging.
 * 4. Stage fresh snapshot/assets/`state/staged-meta.json` and exec `start-server.cjs start`.
 */
export async function dashboardServe(store, options = {}) {
  const { launcherScript } = resolveLauncherScript(options.pluginRoot);
  const sessionDir = join(store, 'preview');
  const allowDowngrade = options.allowDowngrade === true;
  const open = options.open === true;
  const idleTimeoutMinutes = options.idleTimeoutMinutes;
  if (idleTimeoutMinutes !== undefined && !(/^\d+$/.test(String(idleTimeoutMinutes)) && Number(idleTimeoutMinutes) >= 1)) {
    throw new Error('--idle-timeout-minutes must be a positive integer.');
  }
  const restartTimeoutMs = typeof options.restartTimeoutMs === 'number'
    && Number.isFinite(options.restartTimeoutMs)
    && options.restartTimeoutMs > 0
    ? options.restartTimeoutMs
    : DEFAULT_RESTART_TIMEOUT_MS;

  // Step 1: Non-blocking status preflight before touching content/ or state/.
  const statusRes = await runStartServerCaptured(launcherScript, ['status', '--session-dir', sessionDir]);
  const runningInfo = statusRes.parsed;
  if (runningInfo?.status === 'refused') {
    return { code: 1, output: runningInfo };
  }
  if (runningInfo?.status !== 'running') {
    if (isStartLockActive(sessionDir)) {
      return {
        code: 1,
        output: {
          status: 'busy',
          sessionDir,
          error: 'An existing dashboard server or start lock is active but did not answer /__health; staged files were left unchanged. Retry shortly or stop the running server first.',
        },
      };
    }
    if (runningInfo?.status !== 'not_running') {
      return {
        code: 1,
        output: {
          status: 'error',
          sessionDir,
          error: 'Could not verify dashboard server status; staged files were left unchanged.',
        },
      };
    }
  }

  // Step 2: Refuse silent downgrade of a newer running server (preserving newer staged assets).
  if (runningInfo?.status === 'running' && runningInfo.drift_direction === 'downgrade' && !allowDowngrade) {
    let base = { ...runningInfo, type: 'server-existing' };
    if (open) {
      const reuseRes = await runStartServerCaptured(launcherScript, ['start', '--session-dir', sessionDir, '--open']);
      if (reuseRes.parsed?.status === 'refused') {
        return { code: 1, output: reuseRes.parsed };
      }
      if (reuseRes.parsed && typeof reuseRes.parsed === 'object') {
        base = reuseRes.parsed;
      }
    }
    return {
      code: 0,
      output: {
        ...base,
        downgrade_prevented: true,
        warning: `Running dashboard server (${runningInfo.upshot_version ?? 'unknown'}) is newer than this plugin (${runningInfo.active_version ?? 'unknown'}); skipped staging and kept the newer server running. Pass --allow-downgrade to override.`,
      },
    };
  }

  // Prepare snapshot inputs in memory before stopping any running server so invalid flags fail cleanly.
  const prepared = options.prepareStage ? await options.prepareStage() : undefined;

  // Step 3: Stop a stale or build-drifted server cleanly and wait boundedly before staging.
  const needsRestart = runningInfo?.status === 'running' && (
    runningInfo.drift_direction === 'upgrade'
    || runningInfo.drift_direction === 'same-version-different-build'
    || (runningInfo.drift_direction === 'downgrade' && allowDowngrade)
  );
  if (needsRestart) {
    const stopRes = await runStartServerCaptured(launcherScript, ['stop', '--session-dir', sessionDir]);
    if (stopRes.parsed?.status === 'refused' || stopRes.parsed?.status === 'rejected') {
      return { code: 1, output: sanitizeStopResult(stopRes.parsed, sessionDir) };
    }
    const waited = await waitForServerExit(launcherScript, sessionDir, restartTimeoutMs);
    if (waited.status === 'refused') {
      return { code: 1, output: waited.parsed };
    }
    if (waited.status === 'restart_timeout') {
      return {
        code: 1,
        output: {
          status: 'restart_timeout',
          sessionDir,
          error: `Existing dashboard server did not exit within ${restartTimeoutMs}ms; staged files were left unchanged.`,
        },
      };
    }
  }

  // Step 4: Stage fresh snapshot, assets, and state/staged-meta.json, then launch server.
  if (options.stage) {
    await options.stage(prepared);
  }
  const startArgs = ['start', '--session-dir', sessionDir, '--restart-if-stale'];
  if (allowDowngrade) startArgs.push('--allow-downgrade');
  if (open) startArgs.push('--open');
  if (idleTimeoutMinutes !== undefined) {
    startArgs.push('--idle-timeout-minutes', String(idleTimeoutMinutes));
  }
  const exitCode = await runStartServerInherited(launcherScript, startArgs);
  return { code: exitCode, inherited: true };
}
