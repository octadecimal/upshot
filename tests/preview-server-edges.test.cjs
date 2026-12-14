const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { spawn } = require('node:child_process');

const serverScript = path.resolve(__dirname, '..', 'skills', 'upshot-plan', 'scripts', 'server.cjs');
const { createPreviewServer } = require(serverScript);

function newSessionDir(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `upshot-preview-${label}-`));
}

function pause(ms) {
  return new Promise(wake => { setTimeout(wake, ms); });
}

// Runs server.cjs as a program and collects the JSON lines it prints.
function runServer(sessionDir, extraEnv = {}) {
  const child = spawn(process.execPath, [serverScript], {
    env: { ...process.env, UPSHOT_PREVIEW_SESSION_DIR: sessionDir, UPSHOT_PREVIEW_OPEN: '0', ...extraEnv },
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
  const run = runServer(sessionDir, { UPSHOT_PREVIEW_PORT: '65536' });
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

// ---- Where the launcher's one request goes ---------------------------------

const http = require('node:http');
const { requestServer, runningServer } = require(path.resolve(__dirname, '..', 'skills', 'upshot-plan', 'scripts', 'start-server.cjs'));

// A plain server on the loopback address that records each request it gets.
async function standIn() {
  const seen = [];
  const server = http.createServer((request, response) => {
    seen.push({ method: request.method, url: request.url });
    response.end('ok');
  });
  await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  return { seen, port, close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }) };
}

function removeFolder(folder) {
  fs.rmSync(folder, { recursive: true, force: true });
}

test('a preview started with no host records the loopback address and the launcher reaches it', { timeout: 10000 }, async () => {
  const sessionDir = newSessionDir('loopback-record');
  const preview = createPreviewServer({ sessionDir, port: 0 });
  try {
    await preview.start();
    const record = JSON.parse(fs.readFileSync(path.join(sessionDir, 'state', 'server-info'), 'utf8'));
    assert.equal(record.host, '127.0.0.1');
    const running = await runningServer(sessionDir);
    assert.deepEqual(running, record);
  } finally {
    preview.stop('test finished');
    removeFolder(sessionDir);
  }
});

test('the launcher sends its one request to the host the record names and nowhere else', { timeout: 10000 }, async () => {
  const target = await standIn();
  try {
    const info = { host: '127.0.0.1', port: target.port, url: `http://localhost:${target.port}/?key=abc` };
    const answer = await requestServer(info, 'GET', '/__health');
    assert.equal(answer.status, 200);
    assert.deepEqual(target.seen, [{ method: 'GET', url: '/__health?key=abc' }]);
  } finally {
    await target.close();
  }
});

test('a record with no host, or a wildcard host, goes to the loopback address', { timeout: 10000 }, async () => {
  const target = await standIn();
  try {
    const url = `http://localhost:${target.port}/?key=abc`;
    await requestServer({ port: target.port, url }, 'GET', '/__health');
    await requestServer({ host: '0.0.0.0', port: target.port, url }, 'GET', '/__health');
    assert.deepEqual(target.seen.map(request => request.url), ['/__health?key=abc', '/__health?key=abc']);
  } finally {
    await target.close();
  }
});

test('a record whose host does not answer is reported as not running, with no other address tried', { timeout: 10000 }, async () => {
  const closed = await standIn();
  const { port } = closed;
  await closed.close();
  const other = await standIn();
  const sessionDir = newSessionDir('no-answer');
  try {
    fs.mkdirSync(path.join(sessionDir, 'state'), { recursive: true });
    const record = { host: '127.0.0.1', port, url: `http://localhost:${port}/?key=abc` };
    fs.writeFileSync(path.join(sessionDir, 'state', 'server-info'), JSON.stringify(record));
    assert.equal(await runningServer(sessionDir), null);
    assert.deepEqual(other.seen, []);
  } finally {
    await other.close();
    removeFolder(sessionDir);
  }
});

test('the request goes to the host the record names, with the key, unchecked', { timeout: 10000 }, async () => {
  // http.request is stubbed, so the documentation-only address below is never contacted. A launcher that
  // always called the loopback address would record 127.0.0.1 for it, and fail the first row.
  const { EventEmitter } = require('node:events');
  const original = http.request;
  const calls = [];
  http.request = options => {
    calls.push(options);
    const fake = new EventEmitter();
    fake.end = () => { process.nextTick(() => fake.emit('error', new Error('stubbed request'))); };
    fake.destroy = error => { fake.emit('error', error); };
    return fake;
  };
  try {
    const rows = [
      [{ host: '203.0.113.7' }, '203.0.113.7'],
      [{ host: 'preview.example' }, 'preview.example'],
      [{ host: '0.0.0.0' }, '127.0.0.1'],
      [{ host: '::' }, '::1'],
      [{}, '127.0.0.1']
    ];
    for (const [named, expected] of rows) {
      calls.length = 0;
      const info = { ...named, port: 4321, url: 'http://203.0.113.7:4321/?key=abc' };
      await assert.rejects(requestServer(info, 'POST', '/__stop'), /stubbed request/);
      assert.equal(calls.length, 1, `one request for ${JSON.stringify(named)}`);
      assert.equal(calls[0].host, expected, `host for ${JSON.stringify(named)}`);
      assert.equal(calls[0].port, 4321);
      assert.equal(calls[0].method, 'POST');
      assert.equal(calls[0].path, '/__stop?key=abc');
    }
  } finally {
    http.request = original;
  }
});
