const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { spawn } = require('node:child_process');

const serverScript = path.resolve(__dirname, '..', 'skills', 'waypoint-plan', 'scripts', 'server.cjs');
const { createPreviewServer } = require(serverScript);

function newSessionDir(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `waypoint-preview-${label}-`));
}

function pause(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Runs server.cjs as a program and collects the JSON lines it prints.
function runServer(sessionDir, extraEnv = {}) {
  const child = spawn(process.execPath, [serverScript], {
    env: { ...process.env, WAYPOINT_PREVIEW_SESSION_DIR: sessionDir, WAYPOINT_PREVIEW_OPEN: '0', ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
  });
  const run = { child, stdout: '', stderr: '' };
  child.stdout.on('data', chunk => { run.stdout += chunk; });
  child.stderr.on('data', chunk => { run.stderr += chunk; });
  run.exited = new Promise(resolve => child.once('close', code => resolve(code)));
  run.records = () => run.stdout.split('\n').filter(Boolean).map(line => JSON.parse(line));
  run.waitForRecord = async (type, timeoutMs = 5000) => {
    const giveUpAt = Date.now() + timeoutMs;
    for (;;) {
      const found = run.records().find(record => record.type === type);
      if (found) return found;
      if (child.exitCode !== null) throw new Error(`server exited ${child.exitCode}: ${run.stderr}`);
      if (Date.now() >= giveUpAt) throw new Error(`no ${type} record: ${run.stdout}`);
      await pause(20);
    }
  };
  return run;
}

test('a configured port outside the valid range fails the start', { timeout: 10000 }, async () => {
  const sessionDir = newSessionDir('bad-port');
  const run = runServer(sessionDir, { WAYPOINT_PREVIEW_PORT: '65536' });
  const killer = setTimeout(() => run.child.kill(), 4000);
  const code = await run.exited;
  clearTimeout(killer);
  assert.equal(code, 1, `stdout: ${run.stdout} stderr: ${run.stderr}`);
  assert.notEqual(run.stderr.trim(), '');
  assert.equal(run.stdout.includes('server-started'), false, 'the server started on another port');
  assert.equal(fs.existsSync(path.join(sessionDir, 'state', 'server-info')), false);

  const preview = createPreviewServer({ sessionDir: newSessionDir('bad-port-option'), port: -1 });
  try {
    await assert.rejects(preview.start());
  } finally {
    preview.stop('test finished');
  }
});

test('a configured port is used and the stored port does not replace it', { timeout: 10000 }, async () => {
  const sessionDir = newSessionDir('port-option');
  fs.mkdirSync(path.join(sessionDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(sessionDir, 'state', 'port'), '1');
  const preview = createPreviewServer({ sessionDir, port: 0 });
  const info = await preview.start();
  try {
    assert.notEqual(info.port, 1);
    assert.equal(fs.readFileSync(path.join(sessionDir, 'state', 'port'), 'utf8').trim(), String(info.port));
  } finally {
    preview.stop('test finished');
  }
});

test('the reported display host has no brackets and the URL does', { timeout: 10000 }, async () => {
  const preview = createPreviewServer({ sessionDir: newSessionDir('url-host'), port: 0, urlHost: '::1' });
  const info = await preview.start();
  try {
    assert.equal(info.url_host, '::1');
    assert.equal(info.url.startsWith(`http://[::1]:${info.port}/?key=`), true, info.url);
  } finally {
    preview.stop('test finished');
  }
});

test('a screen written several times in quick succession is reported once, after the last write', { timeout: 15000 }, async () => {
  const sessionDir = newSessionDir('settle');
  const run = runServer(sessionDir);
  try {
    const info = await run.waitForRecord('server-started');
    const screen = path.join(info.screen_dir, '01-screen.html');
    let lastWriteAt = 0;
    for (let revision = 1; revision <= 5; revision += 1) {
      fs.writeFileSync(screen, `<h2>Revision ${revision}</h2>`);
      lastWriteAt = Date.now();
      if (revision < 5) await pause(40);
    }
    await run.waitForRecord('screen-added');
    const reportedAfterMs = Date.now() - lastWriteAt;
    await pause(400);
    const screenRecords = run.records().filter(record => record.type.startsWith('screen-'));
    assert.deepEqual(screenRecords.map(record => record.type), ['screen-added'], run.stdout);
    assert.ok(reportedAfterMs >= 60, `reported ${reportedAfterMs} ms after the last write, before the file was quiet`);
  } finally {
    run.child.kill();
    await run.exited;
  }
});
