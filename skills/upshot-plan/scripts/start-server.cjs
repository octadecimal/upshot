'use strict';

// Launcher for the preview server: starts it in the foreground, reports its
// status, and stops it through its keyed endpoint.

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { browserLauncherForPlatform } = require('./server.cjs');
const { readDashboardBuildInfo, classifyVersionDrift } = require('../../../tools/dashboard/build-hash.cjs');

const PLUGIN_ROOT = path.resolve(__dirname, '..', '..', '..');
const SERVER_SCRIPT = path.join(__dirname, 'server.cjs');
const REQUEST_TIMEOUT_MS = 1500;
const DEFAULT_RESTART_TIMEOUT_MS = 3000;
const COMMANDS = new Set(['start', 'status', 'stop']);
const VALUE_FLAGS = new Map([
  ['--session-dir', 'sessionDir'],
  ['--host', 'host'],
  ['--url-host', 'urlHost'],
  ['--idle-timeout-minutes', 'idleTimeoutMinutes']
]);
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const WILDCARD_TO_LOOPBACK = new Map([['0.0.0.0', '127.0.0.1'], ['::', '::1'], ['[::]', '::1']]);

const USAGE = `Usage:
  node start-server.cjs start --session-dir PATH [--open] [--restart-if-stale] [--allow-downgrade] [--host HOST] [--url-host HOST] [--idle-timeout-minutes N]
  node start-server.cjs status --session-dir PATH [--host HOST] [--url-host HOST]
  node start-server.cjs stop --session-dir PATH [--host HOST] [--url-host HOST]
`;

function printLine(record) {
  process.stdout.write(`${JSON.stringify(record)}\n`);
}

// ---- Arguments -------------------------------------------------------------

function parseArguments(argv) {
  const rest = [...argv];
  let command = 'start';
  if (rest.length > 0 && !rest[0].startsWith('--')) {
    command = rest.shift();
    if (!COMMANDS.has(command)) throw new Error(`Unknown command: ${command}`);
  }

  const options = { command, open: false, restartIfStale: false, allowDowngrade: false };
  while (rest.length > 0) {
    const flag = rest.shift();
    if (flag === '--open') {
      options.open = true;
      continue;
    }
    if (flag === '--restart-if-stale') {
      options.restartIfStale = true;
      continue;
    }
    if (flag === '--allow-downgrade') {
      options.allowDowngrade = true;
      continue;
    }
    if (!VALUE_FLAGS.has(flag)) throw new Error(`Unknown argument: ${flag}`);
    if (rest.length === 0) throw new Error(`${flag} requires a value`);
    options[VALUE_FLAGS.get(flag)] = rest.shift();
  }

  if (!options.sessionDir) throw new Error('--session-dir is required');
  options.sessionDir = path.resolve(options.sessionDir);
  const minutes = options.idleTimeoutMinutes;
  if (minutes !== undefined && !(/^\d+$/.test(minutes) && Number(minutes) >= 1)) {
    throw new Error('--idle-timeout-minutes must be a positive integer');
  }
  return options;
}

// ---- Talking to a running server -------------------------------------------

function readServerInfo(sessionDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(sessionDir, 'state', 'server-info'), 'utf8'));
  } catch {
    return null;
  }
}

// The address the launcher was told to bind comes only from its own invocation:
// the --host flag, else UPSHOT_PREVIEW_HOST. A record never supplies it. A flag that is
// given replaces the variable even when empty, as it does for the server it starts, and
// an empty value means no address was told.
function toldValue(flagValue, variable) {
  const value = flagValue !== undefined ? flagValue : process.env[variable];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function boundHostOf(options) {
  return toldValue(options.host, 'UPSHOT_PREVIEW_HOST');
}

// The link host the launcher was told to use comes only from its own invocation too:
// the --url-host flag, else UPSHOT_PREVIEW_URL_HOST.
function urlHostOf(options) {
  return toldValue(options.urlHost, 'UPSHOT_PREVIEW_URL_HOST');
}

function withoutBrackets(host) {
  return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
}

// Returns the canonical form of a host name or address (no brackets), or null when the
// text is anything else: a path, port, credentials, fragment, space and so on.
function canonicalHost(host) {
  if (typeof host !== 'string') return null;
  const bare = withoutBrackets(host.toLowerCase());
  if (bare === '' || !/^[a-z0-9._:-]+$/.test(bare)) return null;
  try {
    const url = new URL(`http://${bare.includes(':') ? `[${bare}]` : bare}/`);
    return withoutBrackets(url.hostname);
  } catch {
    return null;
  }
}

function destinationOf(host) {
  if (host === undefined || host === '') return '127.0.0.1';
  return WILDCARD_TO_LOOPBACK.get(host) || host;
}

function isLoopback(canonical) {
  return canonical === 'localhost' || canonical === '::1' || /^127\.\d+\.\d+\.\d+$/.test(canonical);
}

// Text for a value read from a record, which can be any JSON. It never throws.
function printable(value) {
  if (typeof value === 'string') return value;
  if (value === undefined) return '<missing>';
  try {
    const text = JSON.stringify(value);
    return typeof text === 'string' ? text : '<unprintable>';
  } catch {
    return '<unprintable>';
  }
}

function refuseRecord(field, value) {
  const host = printable(value);
  const error = new Error(`the preview record names a ${field} this launcher was not told to use: ${host}`);
  error.code = 'RECORD_REFUSED';
  error.field = field;
  error.host = host;
  return error;
}

function isTold(canonical, told) {
  const toldCanonical = told === undefined ? null : canonicalHost(destinationOf(told));
  return toldCanonical !== null && toldCanonical === canonical;
}

// Returns the canonical host to send to when the record's host and the host in its link are
// each loopback or an address this launcher was told to use. Throws the refusal otherwise.
function checkRecord(info, told) {
  const recordedHost = info.host;
  if (recordedHost !== undefined && typeof recordedHost !== 'string') throw refuseRecord('host', recordedHost);
  const destination = canonicalHost(destinationOf(recordedHost));
  if (destination === null) throw refuseRecord('host', recordedHost);
  if (!isLoopback(destination) && !isTold(destination, told.boundHost)) throw refuseRecord('host', recordedHost);

  let linkHost = null;
  if (typeof info.url === 'string') {
    try {
      linkHost = new URL(info.url).hostname;
    } catch {
      linkHost = null;
    }
  }
  if (linkHost === null) throw refuseRecord('url', info.url);
  const link = canonicalHost(destinationOf(linkHost));
  if (link === null) throw refuseRecord('url', linkHost);
  if (!isLoopback(link) && !isTold(link, told.boundHost) && !isTold(link, told.urlHost)) {
    throw refuseRecord('url', withoutBrackets(linkHost));
  }
  return destination;
}

function requestServer(info, method, route, told = {}) {
  return new Promise((resolve, reject) => {
    const host = checkRecord(info, told);
    const key = new URL(info.url).searchParams.get('key') || '';
    const req = http.request({
      host,
      port: info.port,
      method,
      path: `${route}?key=${encodeURIComponent(key)}`,
      agent: false
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        clearTimeout(timer);
        resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') });
      });
    });
    const timer = setTimeout(() => req.destroy(new Error('preview request timed out')), REQUEST_TIMEOUT_MS);
    req.on('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    req.end();
  });
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function pause(ms) {
  return new Promise(resolve => { setTimeout(resolve, ms); });
}

async function runningServer(sessionDir, told, buildOptions = {}) {
  const info = readServerInfo(sessionDir);
  if (!info) return null;
  try {
    const answer = await requestServer(info, 'GET', '/__health', told);
    if (answer.status !== 200) return null;
    let health = null;
    try {
      const parsed = JSON.parse(answer.body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) health = parsed;
    } catch {
      health = null;
    }
    const runningVersion = nonEmptyString(health?.upshot_version) ?? nonEmptyString(info.upshot_version) ?? null;
    const runningBuildHash = nonEmptyString(health?.build_hash) ?? nonEmptyString(info.build_hash) ?? null;
    const active = readDashboardBuildInfo(buildOptions.pluginRoot || PLUGIN_ROOT);
    const drift = classifyVersionDrift({
      runningVersion,
      runningBuildHash,
      activeVersion: active.upshotVersion,
      activeBuildHash: active.buildHash
    });
    return {
      ...info,
      upshot_version: runningVersion,
      build_hash: runningBuildHash,
      active_version: active.upshotVersion,
      active_build_hash: active.buildHash,
      version_drift: drift.versionDrift,
      drift_direction: drift.driftDirection
    };
  } catch (error) {
    if (error.code === 'RECORD_REFUSED') throw error;
    return null;
  }
}

async function isStillHealthy(info, told) {
  try {
    const answer = await requestServer(info, 'GET', '/__health', told);
    return answer.status === 200;
  } catch (error) {
    if (error.code === 'RECORD_REFUSED') throw error;
    return false;
  }
}

async function waitForShutdownAndLock(sessionDir, existing, told, timeoutMs) {
  const stopWaitingAt = Date.now() + timeoutMs;
  let delay = 25;
  for (;;) {
    const alive = await isStillHealthy(existing, told);
    if (!alive) {
      try {
        const release = acquireStartLock(sessionDir);
        return { ok: true, release };
      } catch (error) {
        if (!/already in progress/.test(String(error?.message || ''))) throw error;
      }
    }
    const remaining = stopWaitingAt - Date.now();
    if (remaining <= 0) return { ok: false };
    await pause(Math.min(delay, remaining));
    delay = Math.min(delay * 2, 200);
  }
}

// ---- Start lock ------------------------------------------------------------

function processState(pid) {
  try {
    process.kill(pid, 0);
    return 'alive';
  } catch (error) {
    return error.code === 'ESRCH' ? 'gone' : 'unknown';
  }
}

function parseLockRecord(text) {
  try {
    const record = JSON.parse(text);
    const validPid = Number.isInteger(record.pid) && record.pid > 0;
    const validId = typeof record.instance_id === 'string' && record.instance_id !== '';
    return validPid && validId ? record : null;
  } catch {
    return null;
  }
}

// Returns the lock text, or null when the file is gone. Other read failures
// leave the lock's owner unknown.
function readLockText(lockFile, sessionDir) {
  try {
    return fs.readFileSync(lockFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(`preview start lock is ambiguous for ${sessionDir}`);
  }
}

// Removes a lock left by a process that no longer exists; throws otherwise.
function clearStaleLock(lockFile, sessionDir) {
  const before = readLockText(lockFile, sessionDir);
  if (before === null) return;
  const owner = parseLockRecord(before);
  if (!owner) throw new Error(`preview start lock is ambiguous for ${sessionDir}`);

  const state = processState(owner.pid);
  if (state === 'alive') throw new Error(`preview start already in progress for ${sessionDir}`);
  if (state === 'unknown') throw new Error(`preview start lock owner cannot be verified for ${sessionDir}`);

  const after = readLockText(lockFile, sessionDir);
  if (after === null) return;
  if (after !== before) throw new Error(`preview start lock changed while checking ${sessionDir}`);
  fs.rmSync(lockFile, { force: true });
}

function acquireStartLock(sessionDir) {
  const stateDir = path.join(sessionDir, 'state');
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const lockFile = path.join(stateDir, 'start.lock');
  const record = `${JSON.stringify({ pid: process.pid, instance_id: crypto.randomUUID() })}\n`;

  for (;;) {
    try {
      fs.writeFileSync(lockFile, record, { flag: 'wx', mode: 0o600 });
      return () => releaseLock(lockFile, record);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    clearStaleLock(lockFile, sessionDir);
  }
}

function releaseLock(lockFile, record) {
  try {
    if (fs.readFileSync(lockFile, 'utf8') === record) fs.rmSync(lockFile);
  } catch {
    // Releasing is best effort: a missing or replaced lock is left alone.
  }
}

// ---- Browser ---------------------------------------------------------------

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

async function launchBrowser(url, options = {}) {
  const host = options.host || hostOf(url);
  if (!LOOPBACK_HOSTS.has(host)) return { status: 'launch-blocked', reason: 'non-loopback-host' };
  const launcher = browserLauncherForPlatform(url, options);
  if (!launcher) return { status: 'headless' };

  const run = options.execFile || execFile;
  return new Promise(settle => {
    const failed = error => settle({ status: 'launch-failed', error: error.message });
    try {
      run(launcher.bin, launcher.args, error => {
        if (error) failed(error);
        else settle({ status: 'launch-accepted', command: launcher.bin });
      });
    } catch (error) {
      failed(error);
    }
  });
}

// ---- Commands --------------------------------------------------------------

function serverEnvironment(sessionDir, options) {
  const env = {
    ...process.env,
    UPSHOT_PREVIEW_SESSION_DIR: sessionDir,
    UPSHOT_PREVIEW_OWNER_PID: String(process.pid),
    UPSHOT_PREVIEW_OPEN: options.open ? '1' : '0'
  };
  if (options.host !== undefined) env.UPSHOT_PREVIEW_HOST = options.host;
  if (options.urlHost !== undefined) env.UPSHOT_PREVIEW_URL_HOST = options.urlHost;
  if (options.idleTimeoutMinutes !== undefined) {
    env.UPSHOT_PREVIEW_IDLE_TIMEOUT_MS = String(Number(options.idleTimeoutMinutes) * 60 * 1000);
  }
  return env;
}

// Runs the server in the foreground and resolves to its exit status.
function runServerProcess(sessionDir, options, release) {
  return new Promise(settle => {
    let child;
    let killed = false;
    const forwardSignal = () => {
      if (killed) return;
      killed = true;
      child.kill('SIGTERM');
    };
    const finish = status => {
      process.off('SIGINT', forwardSignal);
      process.off('SIGTERM', forwardSignal);
      release();
      process.exitCode = status;
      settle(status);
    };
    const failedToStart = error => {
      process.stderr.write(`${error.message}\n`);
      finish(1);
    };

    try {
      child = spawn(process.execPath, [SERVER_SCRIPT], {
        env: serverEnvironment(sessionDir, options),
        stdio: 'inherit',
        windowsHide: true
      });
    } catch (error) {
      failedToStart(error);
      return;
    }
    process.on('SIGINT', forwardSignal);
    process.on('SIGTERM', forwardSignal);
    // An error after the child has a pid (such as a failed kill) is not a start failure.
    child.on('error', error => {
      if (child.pid === undefined) failedToStart(error);
    });
    child.on('exit', code => finish(code === null ? 1 : code));
  });
}

function toldBy(options) {
  return { boundHost: boundHostOf(options), urlHost: urlHostOf(options) };
}

function printRefusal(options, error, extra) {
  const record = path.join(options.sessionDir, 'state', 'server-info');
  const host = error.host;
  const spelled = host;
  const isLink = error.field === 'url';
  const flag = isLink ? '--url-host' : '--host';
  printLine({
    status: 'refused',
    session_dir: options.sessionDir,
    record,
    field: error.field,
    host,
    error: `${record} names the ${isLink ? 'link host' : 'host'} ${spelled}, which is not loopback or an address this command was told to use, so nothing was sent. `
      + `If this preview was started with ${flag} ${spelled}, run the command again with ${flag} ${spelled}; otherwise delete the record.${extra}`
  });
  process.exitCode = 1;
}

async function start(options, launchOptions = {}) {
  const sessionDir = path.resolve(options.sessionDir);
  const told = toldBy(options);
  let existing;
  try {
    existing = await runningServer(sessionDir, told, { pluginRoot: options.pluginRoot });
  } catch (error) {
    if (error.code !== 'RECORD_REFUSED') throw error;
    printRefusal({ ...options, sessionDir }, error, '');
    return undefined;
  }
  if (existing) {
    const isDowngrade = existing.drift_direction === 'downgrade';
    const shouldRestart = Boolean(options.restartIfStale) && (
      existing.drift_direction === 'upgrade'
      || existing.drift_direction === 'same-version-different-build'
      || (isDowngrade && Boolean(options.allowDowngrade))
    );
    if (!shouldRestart) {
      const report = { ...existing, type: 'server-existing' };
      if (isDowngrade && !options.allowDowngrade) {
        report.downgrade_prevented = true;
      }
      if (options.open) {
        report.browser = await launchBrowser(existing.url, { ...launchOptions, host: existing.host });
      }
      printLine(report);
      return report;
    }

    let stopAnswer;
    try {
      stopAnswer = await requestServer(existing, 'POST', '/__stop', told);
    } catch (error) {
      if (error.code === 'RECORD_REFUSED') {
        printRefusal({ ...options, sessionDir }, error, '');
        return undefined;
      }
      stopAnswer = null;
    }
    if (stopAnswer && stopAnswer.status !== 202) {
      const rejected = {
        status: 'rejected',
        session_dir: sessionDir,
        http_status: stopAnswer.status,
        error: stopAnswer.body.trim() || `server returned ${stopAnswer.status}`
      };
      printLine(rejected);
      process.exitCode = 1;
      return rejected;
    }

    const timeoutMs = typeof options.restartTimeoutMs === 'number'
      && Number.isFinite(options.restartTimeoutMs)
      && options.restartTimeoutMs > 0
      ? options.restartTimeoutMs
      : DEFAULT_RESTART_TIMEOUT_MS;
    const settled = await waitForShutdownAndLock(sessionDir, existing, told, timeoutMs);
    if (!settled.ok) {
      const timedOut = {
        status: 'restart_timeout',
        session_dir: sessionDir,
        error: `Existing preview server did not exit within ${timeoutMs}ms.`
      };
      printLine(timedOut);
      process.exitCode = 1;
      return timedOut;
    }
    return runServerProcess(sessionDir, options, settled.release);
  }

  fs.mkdirSync(sessionDir, { recursive: true, mode: 0o700 });
  const release = acquireStartLock(sessionDir);
  return runServerProcess(sessionDir, options, release);
}

async function status(options) {
  let info;
  try {
    info = await runningServer(options.sessionDir, toldBy(options), { pluginRoot: options.pluginRoot });
  } catch (error) {
    if (error.code !== 'RECORD_REFUSED') throw error;
    printRefusal(options, error, '');
    return;
  }
  if (!info) {
    printLine({ status: 'not_running', session_dir: options.sessionDir });
    process.exitCode = 1;
    return;
  }
  printLine({ status: 'running', ...info });
}

async function stop(options) {
  const sessionDir = options.sessionDir;
  const info = readServerInfo(sessionDir);
  if (!info) {
    printLine({ status: 'not_running', session_dir: sessionDir });
    return;
  }
  let answer;
  try {
    answer = await requestServer(info, 'POST', '/__stop', toldBy(options));
  } catch (error) {
    if (error.code === 'RECORD_REFUSED') {
      printRefusal(options, error, ' If a preview is running, it keeps running until the process that started it ends or it reaches its idle timeout.');
      return;
    }
    printLine({ status: 'stale_session', session_dir: sessionDir, error: error.message });
    process.exitCode = 1;
    return;
  }
  if (answer.status === 202) {
    printLine({ status: 'stopping', session_dir: sessionDir });
    return;
  }
  printLine({
    status: 'rejected',
    session_dir: sessionDir,
    http_status: answer.status,
    error: answer.body.trim() || `server returned ${answer.status}`
  });
  process.exitCode = 1;
}

async function main(argv) {
  const options = parseArguments(argv);
  const commands = { start, status, stop };
  await commands[options.command](options);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    process.stderr.write(`${error.message}\n\n${USAGE}`);
    process.exitCode = 2;
  });
}

module.exports = {
  parseArguments,
  readServerInfo,
  requestServer,
  runningServer,
  acquireStartLock,
  launchBrowser,
  start,
  status,
  stop
};
