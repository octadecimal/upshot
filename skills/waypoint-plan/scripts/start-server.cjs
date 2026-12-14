'use strict';

// Launcher for the preview server: starts it in the foreground, reports its
// status, and stops it through its keyed endpoint.

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { browserLauncherForPlatform } = require('./server.cjs');

const SERVER_SCRIPT = path.join(__dirname, 'server.cjs');
const REQUEST_TIMEOUT_MS = 1500;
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
  node start-server.cjs start --session-dir PATH [--open] [--host HOST] [--url-host HOST] [--idle-timeout-minutes N]
  node start-server.cjs status --session-dir PATH
  node start-server.cjs stop --session-dir PATH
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

  const options = { command, open: false };
  while (rest.length > 0) {
    const flag = rest.shift();
    if (flag === '--open') {
      options.open = true;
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

function requestServer(info, method, route) {
  return new Promise((resolve, reject) => {
    const key = new URL(info.url).searchParams.get('key') || '';
    const host = info.host ? WILDCARD_TO_LOOPBACK.get(info.host) || info.host : '127.0.0.1';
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

async function runningServer(sessionDir) {
  const info = readServerInfo(sessionDir);
  if (!info) return null;
  try {
    const answer = await requestServer(info, 'GET', '/__health');
    return answer.status === 200 ? info : null;
  } catch {
    return null;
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
    WAYPOINT_PREVIEW_SESSION_DIR: sessionDir,
    WAYPOINT_PREVIEW_OWNER_PID: String(process.pid),
    WAYPOINT_PREVIEW_OPEN: options.open ? '1' : '0'
  };
  if (options.host !== undefined) env.WAYPOINT_PREVIEW_HOST = options.host;
  if (options.urlHost !== undefined) env.WAYPOINT_PREVIEW_URL_HOST = options.urlHost;
  if (options.idleTimeoutMinutes !== undefined) {
    env.WAYPOINT_PREVIEW_IDLE_TIMEOUT_MS = String(Number(options.idleTimeoutMinutes) * 60 * 1000);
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

async function start(options, launchOptions = {}) {
  const sessionDir = path.resolve(options.sessionDir);
  const existing = await runningServer(sessionDir);
  if (existing) {
    const report = { ...existing, type: 'server-existing' };
    if (options.open) {
      report.browser = await launchBrowser(existing.url, { ...launchOptions, host: existing.host });
    }
    printLine(report);
    return report;
  }

  fs.mkdirSync(sessionDir, { recursive: true, mode: 0o700 });
  const release = acquireStartLock(sessionDir);
  return runServerProcess(sessionDir, options, release);
}

async function status(options) {
  const info = await runningServer(options.sessionDir);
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
    answer = await requestServer(info, 'POST', '/__stop');
  } catch (error) {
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
  start
};
