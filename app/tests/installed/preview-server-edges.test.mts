import { decode, field, invoke, list, present, textValue } from './assertions.mts';
import { strict as assert } from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync, spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const loadModule = createRequire(import.meta.url);
const testFolder = fileURLToPath(new URL('../../../tests/', import.meta.url));

const serverScript = path.resolve(testFolder, '..', 'skills', 'upshot-plan', 'scripts', 'server.cjs');
const serverModule: unknown = loadModule(serverScript);

function createPreviewServer(options: { sessionDir: string; port: number; urlHost?: string }) {
  const server = invoke(serverModule, 'createPreviewServer', options);
  return {
    contentDir: textValue(field(server, 'contentDir')),
    start: () => Promise.resolve(invoke(server, 'start')),
    stop: (reason: string) => { invoke(server, 'stop', reason); },
  };
}

function newSessionDir(label: string) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `upshot-preview-${label}-`));
}

// Runs server.cjs as a program and collects the JSON lines it prints.
function runServer(sessionDir: string, extraEnv: NodeJS.ProcessEnv = {}) {
  const child = spawn(process.execPath, [serverScript], {
    env: { ...process.env, UPSHOT_PREVIEW_SESSION_DIR: sessionDir, UPSHOT_PREVIEW_OPEN: '0', ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
  });
  const exited = new Promise<number | null>(resolve => child.once('close', code => resolve(code)));
  const run = { child, exited, stdout: '', stderr: '' };
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => { run.stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => { run.stderr += chunk; });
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
    assert.notEqual(field(info, "port"), 1);
    assert.equal(fs.readFileSync(path.join(sessionDir, 'state', 'port'), 'utf8').trim(), String(field(info, "port")));
  } finally {
    preview.stop('test finished');
  }
});

test('the reported display host has no brackets and the URL does', { timeout: 10000 }, async () => {
  const preview = createPreviewServer({ sessionDir: newSessionDir('url-host'), port: 0, urlHost: '::1' });
  const info = await preview.start();
  try {
    assert.equal(field(info, "url_host"), '::1');
    assert.equal(textValue(field(info, "url")).startsWith(`http://[::1]:${String(field(info, "port"))}/?key=`), true, textValue(field(info, "url")));
  } finally {
    preview.stop('test finished');
  }
});

test('a screen written several times in quick succession is reported once, after the last write', { timeout: 15000 }, async t => {
  // The test delivers the watch reports and advances the settle clock itself, so a stalled runner
  // cannot stretch the gap between two writes past the settle wait.
  let report: ((event: string, file: string) => void) | undefined;
  t.mock.method(fs, 'watch', (_dir: string, listener: (event: string, file: string) => void) => {
    report = listener;
    return { on() { return; }, close() { return; } };
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const printed: string[] = [];
  const originalWrite = process.stdout.write.bind(process.stdout);
  // Only text is taken, as in capture() below.
  t.mock.method(process.stdout, 'write', new Proxy(originalWrite, {
    apply(target, self: unknown, args: unknown[]) {
    const [chunk] = args;
      if (typeof chunk !== 'string') {
        const wrote: unknown = Reflect.apply(target, self, args);
        return wrote;
      }
    printed.push(chunk);
    return true;
    },
  }));
  const screenRecords = () => printed.map(line => textValue(field(decode(line), 'type'))).filter(type => type.startsWith('screen-'));

  const sessionDir = newSessionDir('settle');
  const preview = createPreviewServer({ sessionDir, port: 0 });
  try {
    await preview.start();
    const screen = path.join(preview.contentDir, '01-screen.html');
    for (let revision = 1; revision <= 5; revision += 1) {
      fs.writeFileSync(screen, `<h2>Revision ${String(revision)}</h2>`);
      present(report)('change', '01-screen.html');
      if (revision < 5) t.mock.timers.tick(40);
    }
    t.mock.timers.tick(59);
    assert.deepEqual(screenRecords(), [], 'reported before the file was quiet');
    t.mock.timers.tick(441);
    assert.deepEqual(screenRecords(), ['screen-added'], printed.join(''));
  } finally {
    preview.stop('test finished');
    removeFolder(sessionDir);
  }
});

// ---- Where the launcher's one request goes ---------------------------------

import http from 'node:http';
const launcher: unknown = loadModule(path.resolve(testFolder, '..', 'skills', 'upshot-plan', 'scripts', 'start-server.cjs'));
const requestServer = (...args: unknown[]) => Promise.resolve(invoke(launcher, 'requestServer', ...args));
const runningServer = (...args: unknown[]) => Promise.resolve(invoke(launcher, 'runningServer', ...args));
const status = (...args: unknown[]) => Promise.resolve(invoke(launcher, 'status', ...args));
const stop = (...args: unknown[]) => Promise.resolve(invoke(launcher, 'stop', ...args));
const start = (...args: unknown[]) => Promise.resolve(invoke(launcher, 'start', ...args));

// A plain server on the loopback address that records each request it gets.
async function standIn() {
  const seen: { method: string | undefined; url: string | undefined }[] = [];
  const server = http.createServer((request, response) => {
    seen.push({ method: request.method, url: request.url });
    response.end('ok');
  });
  await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const { port } = address;
  return { seen, port, close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }) };
}

function removeFolder(folder: string) {
  fs.rmSync(folder, { recursive: true, force: true });
}

test('a preview started with no host records the loopback address and the launcher reaches it', { timeout: 10000 }, async () => {
  const sessionDir = newSessionDir('loopback-record');
  const preview = createPreviewServer({ sessionDir, port: 0 });
  try {
    await preview.start();
    const record = decode(fs.readFileSync(path.join(sessionDir, 'state', 'server-info'), 'utf8'));
    assert.equal(field(record, "host"), '127.0.0.1');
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
    const info = { host: '127.0.0.1', port: target.port, url: `http://localhost:${String(target.port)}/?key=abc` };
    const answer = await requestServer(info, 'GET', '/__health');
    assert.equal(field(answer, "status"), 200);
    assert.deepEqual(target.seen, [{ method: 'GET', url: '/__health?key=abc' }]);
  } finally {
    await target.close();
  }
});

test('a record with no host, or a wildcard host, goes to the loopback address', { timeout: 10000 }, async () => {
  const target = await standIn();
  try {
    const url = `http://localhost:${String(target.port)}/?key=abc`;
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
    const record = { host: '127.0.0.1', port, url: `http://localhost:${String(port)}/?key=abc` };
    fs.writeFileSync(path.join(sessionDir, 'state', 'server-info'), JSON.stringify(record));
    assert.equal(await runningServer(sessionDir), null);
    assert.deepEqual(other.seen, []);
  } finally {
    await other.close();
    removeFolder(sessionDir);
  }
});

// Replaces http.request with a stub that records its options and fails, so no test contacts another machine.
// With passLoopback, a request to 127.0.0.1 goes on to the real function, for tests that use a local stand-in.
function stubRequests({ passLoopback = false } = {}) {
  const original = http.request;
  const calls: unknown[] = [];
  http.request = new Proxy(original, {
    apply(target, self: unknown, args: unknown[]) {
      const [options] = args;
      calls.push(options);
      if (passLoopback && field(options, 'host') === '127.0.0.1') {
        const response: unknown = Reflect.apply(target, self, args);
        return response;
      }
      const fake = new EventEmitter();
      return Object.assign(fake, {
        end() { process.nextTick(() => { fake.emit('error', new Error('stubbed request')); }); },
        destroy(error: Error) { fake.emit('error', error); },
      });
    },
  });
  return { calls, restore: () => { http.request = original; } };
}

// Collects what a command prints and resets the exit code it sets.
async function capture(run: () => unknown) {
  const originalWrite = process.stdout.write.bind(process.stdout);
  const written: string[] = [];
  // Only text is taken: the test runner reports its own results to this stream as bytes.
  process.stdout.write = new Proxy(originalWrite, {
    apply(target, self: unknown, args: unknown[]) {
      const [chunk] = args;
      if (typeof chunk !== 'string') {
        const wrote: unknown = Reflect.apply(target, self, args);
        return wrote;
      }
      written.push(chunk);
      return true;
    },
  });
  try {
    await run();
  } finally {
    process.stdout.write = originalWrite;
  }
  const exitCode = process.exitCode;
  process.exitCode = undefined;
  return { written, exitCode };
}

function forgedSession(host: unknown) {
  const sessionDir = newSessionDir('forged');
  fs.mkdirSync(path.join(sessionDir, 'state'), { recursive: true });
  const record = { host, port: 4321, url: 'http://203.0.113.7:4321/?key=abc' };
  fs.writeFileSync(path.join(sessionDir, 'state', 'server-info'), JSON.stringify(record));
  return sessionDir;
}

test('the launcher refuses a record whose host is not loopback or the address it was told to bind', { timeout: 10000 }, async () => {
  const stub = stubRequests();
  try {
    const refused = [{ host: '203.0.113.7' }, { host: 'preview.example' }, { host: '10.0.0.5' }, { host: 42 }];
    for (const named of refused) {
      stub.calls.length = 0;
      const info = { ...named, port: 4321, url: 'http://203.0.113.7:4321/?key=abc' };
      await assert.rejects(requestServer(info, 'POST', '/__stop'), error => field(error, "code") === 'RECORD_REFUSED' && field(error, "host") === (typeof named.host === 'string' ? named.host : JSON.stringify(named.host)));
      assert.equal(stub.calls.length, 0, `no request for ${JSON.stringify(named)}`);
    }
    const sent: [{ host?: string }, string][] = [
      [{ host: '127.0.0.1' }, '127.0.0.1'],
      [{ host: 'localhost' }, 'localhost'],
      [{ host: '127.0.0.2' }, '127.0.0.2'],
      [{ host: '::1' }, '::1'],
      [{ host: '[::1]' }, '::1'],
      [{ host: '127.1' }, '127.0.0.1'],
      [{ host: 'LocalHost' }, 'localhost'],
      [{ host: '0.0.0.0' }, '127.0.0.1'],
      [{ host: '::' }, '::1'],
      [{}, '127.0.0.1']
    ];
    for (const [named, expected] of sent) {
      stub.calls.length = 0;
      const info = { ...named, port: 4321, url: 'http://localhost:4321/?key=abc' };
      await assert.rejects(requestServer(info, 'POST', '/__stop'), /stubbed request/);
      assert.equal(stub.calls.length, 1, `one request for ${JSON.stringify(named)}`);
      assert.equal(field(stub.calls[0], "host"), expected, `host for ${JSON.stringify(named)}`);
      assert.equal(field(stub.calls[0], "port"), 4321);
      assert.equal(field(stub.calls[0], "method"), 'POST');
      assert.equal(field(stub.calls[0], "path"), '/__stop?key=abc');
    }
  } finally {
    stub.restore();
  }
});

test('the address the launcher was told to bind is allowed, and only that address', { timeout: 10000 }, async () => {
  const stub = stubRequests();
  try {
    const info = { host: '203.0.113.7', port: 4321, url: 'http://203.0.113.7:4321/?key=abc' };
    await assert.rejects(requestServer(info, 'POST', '/__stop', { boundHost: '203.0.113.7' }), /stubbed request/);
    assert.equal(stub.calls.length, 1);
    assert.equal(field(stub.calls[0], "host"), '203.0.113.7');
    stub.calls.length = 0;
    await assert.rejects(requestServer({ ...info, host: '203.0.113.8' }, 'POST', '/__stop', { boundHost: '203.0.113.7' }), error => field(error, "code") === 'RECORD_REFUSED');
    assert.equal(stub.calls.length, 0);
    await assert.rejects(runningServer(forgedSession('203.0.113.8'), { boundHost: '203.0.113.7' }), error => field(error, "code") === 'RECORD_REFUSED');
    assert.equal(stub.calls.length, 0);
  } finally {
    stub.restore();
  }
});

test('equivalent spellings of a loopback address are allowed', { timeout: 10000 }, async () => {
  const stub = stubRequests();
  try {
    const spellings = [['0:0:0:0:0:0:0:1', '::1'], ['127.1', '127.0.0.1'], ['LOCALHOST', 'localhost'], ['127.255.255.254', '127.255.255.254']];
    for (const [host, sentTo] of spellings) {
      stub.calls.length = 0;
      await assert.rejects(requestServer({ host, port: 4321, url: 'http://localhost:4321/?key=abc' }, 'GET', '/__health'), /stubbed request/);
      assert.equal(stub.calls.length, 1, host);
      assert.equal(field(stub.calls[0], "host"), sentTo, host);
    }
  } finally {
    stub.restore();
  }
});

test('status and stop refuse a forged record with one JSON line and send nothing', { timeout: 10000 }, async () => {
  const stub = stubRequests();
  try {
    for (const command of [status, stop]) {
      const sessionDir = forgedSession('203.0.113.7');
      const { written, exitCode } = await capture(() => command({ sessionDir }));
      assert.equal(written.length, 1, written.join(''));
      assert.equal(present(written[0]).endsWith('\n'), true);
      const line = decode(present(written[0]));
      const recordPath = path.join(sessionDir, 'state', 'server-info');
      assert.equal(field(line, "status"), 'refused');
      assert.equal(field(line, "session_dir"), sessionDir);
      assert.equal(field(line, "record"), recordPath);
      assert.equal(field(line, "host"), '203.0.113.7');
      assert.ok(textValue(field(line, "error")).includes(recordPath) && textValue(field(line, "error")).includes('203.0.113.7'), textValue(field(line, "error")));
      assert.match(textValue(field(line, "error")), /nothing was sent/);
      assert.match(textValue(field(line, "error")), /--host 203\.0\.113\.7/);
      assert.match(textValue(field(line, "error")), /delete the record/);
      if (command === stop) assert.match(textValue(field(line, "error")), /keeps running/);
      assert.equal(exitCode, 1);
      assert.equal(stub.calls.length, 0);
      removeFolder(sessionDir);
    }
  } finally {
    stub.restore();
  }
});

test('start refuses a forged record before taking the lock or starting a server', { timeout: 10000 }, async () => {
  const stub = stubRequests();
  // A launcher that did go on would start a server, which fails at once on this port.
  const savedPort = process.env["UPSHOT_PREVIEW_PORT"];
  process.env["UPSHOT_PREVIEW_PORT"] = '65536';
  const sessionDir = forgedSession('203.0.113.7');
  try {
    const { written, exitCode } = await capture(() => start({ sessionDir, open: false }));
    assert.equal(written.length, 1, written.join(''));
    const line = decode(present(written[0]));
    assert.equal(field(line, "status"), 'refused');
    assert.equal(field(line, "record"), path.join(sessionDir, 'state', 'server-info'));
    assert.equal(field(line, "host"), '203.0.113.7');
    assert.match(textValue(field(line, "error")), /nothing was sent/);
    assert.match(textValue(field(line, "error")), /--host 203\.0\.113\.7/);
    assert.equal(exitCode, 1);
    assert.equal(stub.calls.length, 0);
    assert.equal(fs.existsSync(path.join(sessionDir, 'state', 'start.lock')), false);
  } finally {
    if (savedPort === undefined) delete process.env["UPSHOT_PREVIEW_PORT"];
    else process.env["UPSHOT_PREVIEW_PORT"] = savedPort;
    stub.restore();
    removeFolder(sessionDir);
  }
});

test('the --host flag and UPSHOT_PREVIEW_HOST name the address the launcher was told to bind', { timeout: 10000 }, async () => {
  const stub = stubRequests();
  const saved = process.env["UPSHOT_PREVIEW_HOST"];
  try {
    const sessionDir = forgedSession('203.0.113.7');
    await capture(() => stop({ sessionDir, host: '203.0.113.7' }));
    assert.equal(stub.calls.length, 1);
    assert.equal(field(stub.calls[0], "host"), '203.0.113.7');
    assert.equal(field(stub.calls[0], "method"), 'POST');
    assert.equal(field(stub.calls[0], "path"), '/__stop?key=abc');

    stub.calls.length = 0;
    process.env["UPSHOT_PREVIEW_HOST"] = '203.0.113.7';
    await capture(() => status({ sessionDir }));
    assert.equal(stub.calls.length, 1);
    assert.equal(field(stub.calls[0], "host"), '203.0.113.7');
    stub.calls.length = 0;
    await capture(() => stop({ sessionDir }));
    assert.equal(stub.calls.length, 1);

    process.env["UPSHOT_PREVIEW_HOST"] = '203.0.113.8';
    stub.calls.length = 0;
    const { written, exitCode } = await capture(() => status({ sessionDir }));
    assert.equal(field(decode(present(written[0])), "status"), 'refused');
    assert.equal(exitCode, 1);
    assert.equal(stub.calls.length, 0);
    removeFolder(sessionDir);
  } finally {
    if (saved === undefined) delete process.env["UPSHOT_PREVIEW_HOST"];
    else process.env["UPSHOT_PREVIEW_HOST"] = saved;
    process.exitCode = undefined;
    stub.restore();
  }
});

// ---- The link in the record is checked too ---------------------------------

function sessionWithRecord(record: unknown) {
  const sessionDir = newSessionDir('link');
  fs.mkdirSync(path.join(sessionDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(sessionDir, 'state', 'server-info'), JSON.stringify(record));
  return sessionDir;
}

// A loopback server that answers the health check with 200, so a launcher without the link check goes on.
async function healthy() {
  const server = http.createServer((_request, response) => { response.end('ok'); });
  await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return { port: address.port, close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }) };
}

test('a record whose link names another host is refused by start --open, with no request and no browser', { timeout: 10000 }, async () => {
  const target = await healthy();
  const sessionDir = sessionWithRecord({ host: '127.0.0.1', port: target.port, url: `http://203.0.113.7:${String(target.port)}/?key=abc` });
  const opened: { bin: string; args: string[] }[] = [];
  const execFile = (bin: string, args: string[], callback: (error: Error | null) => void) => { opened.push({ bin, args }); callback(null); };
  const stub = stubRequests({ passLoopback: true });
  const seen = stub.calls;
  try {
    const { written, exitCode } = await capture(() => start({ sessionDir, open: true }, { execFile, platform: 'win32', osRelease: '', env: {} }));
    assert.deepEqual(opened, [], 'the browser opener was called');
    assert.equal(seen.length, 0, 'a request went out');
    assert.equal(written.length, 1, written.join(''));
    const line = decode(present(written[0]));
    assert.equal(field(line, "status"), 'refused');
    assert.equal(field(line, "field"), 'url');
    assert.equal(field(line, "host"), '203.0.113.7');
    assert.match(textValue(field(line, "error")), /link host 203\.0\.113\.7/);
    assert.match(textValue(field(line, "error")), /--url-host 203\.0\.113\.7/);
    assert.equal(exitCode, 1);
  } finally {
    stub.restore();
    await target.close();
    removeFolder(sessionDir);
  }
});

test('status refuses a record whose link names another host, and says which field', { timeout: 10000 }, async () => {
  const stub = stubRequests({ passLoopback: true });
  const target = await healthy();
  const sessionDir = sessionWithRecord({ host: '127.0.0.1', port: target.port, url: `http://203.0.113.7:${String(target.port)}/?key=abc` });
  try {
    const { written, exitCode } = await capture(() => status({ sessionDir }));
    assert.equal(written.length, 1, written.join(''));
    const line = decode(present(written[0]));
    assert.equal(field(line, "status"), 'refused');
    assert.equal(field(line, "field"), 'url');
    assert.equal(field(line, "host"), '203.0.113.7');
    assert.equal(exitCode, 1);
    for (const url of [undefined, 'not a url']) {
      const bad = sessionWithRecord({ host: '127.0.0.1', port: target.port, url });
      const result = await capture(() => status({ sessionDir: bad }));
      assert.equal(field(decode(present(result.written[0])), "status"), 'refused', String(url));
      assert.equal(field(decode(present(result.written[0])), "field"), 'url');
      removeFolder(bad);
    }
    const hostRecord = sessionWithRecord({ host: '203.0.113.7', port: target.port, url: `http://localhost:${String(target.port)}/?key=abc` });
    const named = await capture(() => status({ sessionDir: hostRecord }));
    assert.equal(field(decode(present(named.written[0])), "field"), 'host');
    assert.match(textValue(field(decode(present(named.written[0])), "error")), /--host 203\.0\.113\.7/);
    removeFolder(hostRecord);
    assert.deepEqual(stub.calls, [], 'a request went out');
  } finally {
    stub.restore();
    await target.close();
    removeFolder(sessionDir);
  }
});

test('a link host is allowed when it is loopback or the told URL host', { timeout: 10000 }, async () => {
  const stub = stubRequests({ passLoopback: true });
  const target = await healthy();
  const saved = process.env["UPSHOT_PREVIEW_URL_HOST"];
  const dirs = [];
  try {
    const local = sessionWithRecord({ host: '127.0.0.1', port: target.port, url: `http://localhost:${String(target.port)}/?key=abc` });
    const shared = sessionWithRecord({ host: '127.0.0.1', port: target.port, url: `http://preview.example:${String(target.port)}/?key=abc` });
    dirs.push(local, shared);
    let result = await capture(() => status({ sessionDir: local }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'running');
    assert.equal(result.exitCode, undefined);

    result = await capture(() => status({ sessionDir: shared }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'refused');

    result = await capture(() => status({ sessionDir: shared, urlHost: 'preview.example' }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'running');
    assert.equal(result.exitCode, undefined);

    process.env["UPSHOT_PREVIEW_URL_HOST"] = 'preview.example';
    result = await capture(() => status({ sessionDir: shared }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'running');
    process.env["UPSHOT_PREVIEW_URL_HOST"] = 'other.example';
    result = await capture(() => status({ sessionDir: shared }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'refused');
    assert.ok(stub.calls.every(call => field(call, "host") === '127.0.0.1'), 'a request left the loopback address');
  } finally {
    stub.restore();
    if (saved === undefined) delete process.env["UPSHOT_PREVIEW_URL_HOST"];
    else process.env["UPSHOT_PREVIEW_URL_HOST"] = saved;
    process.exitCode = undefined;
    await target.close();
    dirs.forEach(removeFolder);
  }
});

// ---- What the check approves is what is sent -------------------------------

function restoreVariable(name: string, saved: string | undefined) {
  if (saved === undefined) Reflect.deleteProperty(process.env, name);
  else process.env[name] = saved;
}

test('a record host with a path, port, credentials, fragment or space is refused, not trimmed and sent', { timeout: 10000 }, async () => {
  const stub = stubRequests();
  try {
    const hosts = ['localhost/ignored', 'localhost:80', 'user@localhost', 'localhost#x', 'localhost?x', 'local host', '127.0.0.1:80', '[::1]:80', 'localhost%2f'];
    for (const host of hosts) {
      const info = { host, port: 4321, url: 'http://localhost:4321/?key=abc' };
      await assert.rejects(requestServer(info, 'GET', '/__health'), error => field(error, "code") === 'RECORD_REFUSED' && field(error, "field") === 'host', host);
      // A told address spelled the same way does not make it acceptable either.
      await assert.rejects(requestServer(info, 'GET', '/__health', { boundHost: host }), error => field(error, "code") === 'RECORD_REFUSED', host);
    }
    const named = { host: '203.0.113.7', port: 4321, url: 'http://203.0.113.7:4321/?key=abc' };
    for (const told of ['203.0.113.7/x', '203.0.113.7:80', 'user@203.0.113.7']) {
      await assert.rejects(requestServer(named, 'GET', '/__health', { boundHost: told }), error => field(error, "code") === 'RECORD_REFUSED', told);
      await assert.rejects(requestServer({ ...named, host: '127.0.0.1' }, 'GET', '/__health', { urlHost: told }), error => field(error, "code") === 'RECORD_REFUSED', told);
    }
    assert.equal(stub.calls.length, 0);
  } finally {
    stub.restore();
  }
});

test('an empty --host or --url-host replaces the environment variable instead of falling back to it', { timeout: 10000 }, async () => {
  const stub = stubRequests({ passLoopback: true });
  const target = await healthy();
  const savedHost = process.env["UPSHOT_PREVIEW_HOST"];
  const savedUrlHost = process.env["UPSHOT_PREVIEW_URL_HOST"];
  const dirs = [];
  try {
    process.env["UPSHOT_PREVIEW_HOST"] = '203.0.113.7';
    const hostDir = sessionWithRecord({ host: '203.0.113.7', port: 4321, url: 'http://localhost:4321/?key=abc' });
    dirs.push(hostDir);
    let result = await capture(() => status({ sessionDir: hostDir, host: '' }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'refused');
    result = await capture(() => stop({ sessionDir: hostDir, host: '' }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'refused');
    assert.deepEqual(stub.calls, []);

    delete process.env["UPSHOT_PREVIEW_HOST"];
    process.env["UPSHOT_PREVIEW_URL_HOST"] = 'preview.example';
    const urlDir = sessionWithRecord({ host: '127.0.0.1', port: target.port, url: `http://preview.example:${String(target.port)}/?key=abc` });
    dirs.push(urlDir);
    result = await capture(() => status({ sessionDir: urlDir, urlHost: '' }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'refused');
    result = await capture(() => status({ sessionDir: urlDir }));
    assert.equal(field(decode(present(result.written[0])), "status"), 'running', 'the environment variable still applies with no flag');
    assert.ok(stub.calls.every(call => field(call, 'host') === '127.0.0.1'));
  } finally {
    stub.restore();
    restoreVariable('UPSHOT_PREVIEW_HOST', savedHost);
    restoreVariable('UPSHOT_PREVIEW_URL_HOST', savedUrlHost);
    process.exitCode = undefined;
    await target.close();
    dirs.forEach(removeFolder);
  }
});

test('a record whose host or link is not text is refused, never reported as not running', { timeout: 10000 }, async () => {
  const stub = stubRequests();
  try {
    const bodies = [
      '{"host":{"toString":null},"port":4321,"url":"http://localhost:4321/?key=abc"}',
      '{"host":{},"port":4321,"url":"http://localhost:4321/?key=abc"}',
      '{"host":"127.0.0.1","port":4321,"url":{"toString":null}}',
      '{"host":"127.0.0.1","port":4321,"url":{}}',
      '{"host":"127.0.0.1","port":4321}'
    ];
    for (const body of bodies) {
      for (const command of [status, stop]) {
        const sessionDir = newSessionDir('not-text');
        fs.mkdirSync(path.join(sessionDir, 'state'), { recursive: true });
        fs.writeFileSync(path.join(sessionDir, 'state', 'server-info'), body);
        const { written, exitCode } = await capture(() => command({ sessionDir }));
        assert.equal(written.length, 1, `${body}: ${written.join('')}`);
        const line = decode(present(written[0]));
        assert.equal(field(line, "status"), 'refused', body);
        assert.equal(field(line, "record"), path.join(sessionDir, 'state', 'server-info'));
        assert.equal(typeof field(line, "host"), 'string');
        assert.ok(textValue(field(line, "error")).includes(textValue(field(line, "host"))));
        assert.equal(exitCode, 1);
        removeFolder(sessionDir);
      }
    }
    assert.equal(stub.calls.length, 0);
  } finally {
    stub.restore();
  }
});

// Exercise the controls a project can provide. The fixture implements no delivery policy.
const lifecycleService = `
  const fs = require('node:fs');
  const http = require('node:http');
  const [stopFile, control] = process.argv.slice(1);
  const server = http.createServer((_request, response) => response.end('task'));
  const input = control === 'stdin'
    ? require('node:readline').createInterface({ input: process.stdin })
    : undefined;
  const poll = setInterval(() => {
    if (fs.existsSync(stopFile)) stop();
  }, 25);
  const deadline = setTimeout(stop, 20000);
  function stop() {
    clearInterval(poll);
    clearTimeout(deadline);
    input?.close();
    if (input) process.stdin.pause();
    server.close();
    server.closeAllConnections();
  }
  input?.on('line', line => { if (line === 'quit') stop(); });
  server.listen(0, '127.0.0.1', () => console.log(server.address().port));
`;

test('task previews quit after worker exit and recover through a private shutdown file', { timeout: 30000 }, async () => {
  const root = newSessionDir('lifecycle');
  const tree = path.join(root, 'task');
  const tracked = path.join(tree, 'tracked.txt');
  const untracked = path.join(tree, 'untracked.txt');
  const services: { stopFile: string; exited: Promise<unknown[]> }[] = [];
  const gitEnv = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('GIT_'))
  );
  gitEnv["GIT_CONFIG_NOSYSTEM"] = '1';
  gitEnv["GIT_CONFIG_GLOBAL"] = path.join(root, 'fixture.gitconfig');
  let unrelated;
  function git(...args: string[]) {
    return execFileSync('git', [
      '-c', 'user.name=Preview Fixture', '-c', 'user.email=fixture@example.invalid',
      '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=' + path.join(root, 'hooks'),
      ...args
    ], { cwd: root, env: gitEnv, encoding: 'utf8', windowsHide: true });
  }
  function snapshot() {
    return [
      git('show-ref'), git('worktree', 'list', '--porcelain'),
      git('-C', tree, 'status', '--porcelain'),
      fs.readFileSync(tracked, 'utf8'), fs.readFileSync(untracked, 'utf8')
    ];
  }
  async function launch(label: string, control: 'file' | 'stdin') {
    const stopFile = path.join(root, label + '.stop');
    const detached = control === 'file';
    const child = spawn(process.execPath, ['-e', lifecycleService, stopFile, control], {
      cwd: tree, detached, windowsHide: true,
      stdio: [detached ? 'ignore' : 'pipe', 'pipe', 'inherit']
    });
    const exited = once(child, 'exit');
    services.push({ stopFile, exited });
    const readiness: unknown = await Promise.race([
      once(present(child.stdout), 'data', { signal: AbortSignal.timeout(8000) }),
      exited.then(([code, signal]) => {
        assert.fail('service exited before readiness: ' + String(signal ?? code));
      })
    ]);
    const [chunk] = list(readiness);
    assert.ok(Buffer.isBuffer(chunk));
    const port = Number(chunk.toString().trim());
    assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
    return { child, exited, port, stopFile };
  }
  async function reply(port: number) {
    const response = await fetch('http://127.0.0.1:' + String(port), { signal: AbortSignal.timeout(5000) });
    return response.text();
  }

  try {
    git('init', '--quiet', '--template=');
    git('commit', '--quiet', '--allow-empty', '-m', 'fixture base');
    git('worktree', 'add', '--quiet', '-b', 'preview-task', tree);
    fs.writeFileSync(tracked, 'tracked fixture');
    git('-C', tree, 'add', 'tracked.txt');
    git('-C', tree, 'commit', '--quiet', '-m', 'fixture work');
    fs.writeFileSync(untracked, 'untracked fixture');
    const before = snapshot();
    unrelated = await healthy();

    for (const outcome of ['closed-unmerged', 'abandoned']) {
      const service = await launch(outcome, 'stdin');
      const worker = spawn(process.execPath, ['-e', ''], {
        cwd: tree, stdio: 'ignore', windowsHide: true
      });
      assert.deepEqual(await once(worker, 'exit'), [0, null]);
      assert.equal(await reply(service.port), 'task');
      present(service.child.stdin).write('unsupported\n');
      assert.equal(await Promise.race([service.exited, delay(150, 'still running')]), 'still running');
      assert.equal(await reply(service.port), 'task');
      assert.deepEqual(snapshot(), before, outcome + ' while the service is still running');

      present(service.child.stdin).end('quit\n');
      assert.deepEqual(await service.exited, [0, null]);
      assert.equal(await reply(unrelated.port), 'ok');
      assert.deepEqual(snapshot(), before, outcome + ' after verified service exit');
    }

    // In the recovery case the detached service has no input control to recover.
    const detached = await launch('lost-session', 'file');
    assert.equal(detached.child.stdin, null);
    assert.equal(await reply(detached.port), 'task');
    assert.deepEqual(snapshot(), before);
    fs.writeFileSync(detached.stopFile, '');
    assert.deepEqual(await detached.exited, [0, null]);
    assert.equal(await reply(unrelated.port), 'ok');
    assert.deepEqual(snapshot(), before);
  } finally {
    for (const { stopFile } of services) fs.writeFileSync(stopFile, '');
    await Promise.allSettled(services.map(({ exited }) => exited));
    await unrelated?.close();
    assert.equal(path.dirname(root), os.tmpdir());
    removeFolder(root);
  }
});
