import { strict as assert } from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import test from 'node:test';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { Readable } from 'node:stream';
import { decode, field, invoke, numberValue, present, textValue } from './assertions.mts';

const loadModule = createRequire(import.meta.url);
const testFolder = fileURLToPath(new URL('../../../tests/', import.meta.url));

const pluginRoot = path.resolve(testFolder, '..');
const scriptsDir = path.join(pluginRoot, 'skills', 'upshot-plan', 'scripts');
const launcher = path.join(scriptsDir, 'start-server.cjs');
const serverModule: unknown = loadModule(path.join(scriptsDir, 'server.cjs'));
const helper: unknown = loadModule(path.join(scriptsDir, 'helper.js'));
const launcherModule: unknown = loadModule(launcher);

interface ServerInfo {
  host: string;
  port: number;
  url: string;
  screen_dir: string;
  state_dir: string;
}

type PreviewChild = ChildProcess & { stdout: Readable; stderr: Readable };
interface RunningPreview { child: PreviewChild; closed: Promise<void> }
type BrowserCallback = (error: Error | null) => void;

function parseServerInfo(raw: string): ServerInfo {
  const value = decode(raw);
  return {
    host: textValue(field(value, 'host')),
    port: numberValue(field(value, 'port')),
    url: textValue(field(value, 'url')),
    screen_dir: textValue(field(value, 'screen_dir')),
    state_dir: textValue(field(value, 'state_dir')),
  };
}

function waitFor<T>(predicate: () => T | null | false, timeoutMs = 5000) {
  const giveUpAt = Date.now() + timeoutMs;
  return new Promise<T>((resolve, reject) => {
    const check = () => {
      try {
        const value = predicate();
        if (value) { resolve(value); return; }
      } catch { /* Retry or clean up below. */ }
      if (Date.now() >= giveUpAt) { reject(new Error('timed out waiting for condition')); return; }
      setTimeout(check, 25);
    };
    check();
  });
}

function request(info: ServerInfo, requestPath: string, { method = 'GET', cookie }: { method?: string; cookie?: string } = {}) {
  return new Promise<{ status: number | undefined; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = http.request({
      host: info.host === '0.0.0.0' ? '127.0.0.1' : info.host,
      port: info.port,
      path: requestPath,
      method,
      headers: cookie ? { Cookie: cookie } : {},
      timeout: 2000
    }, response => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString()
      }));
    });
    req.on('timeout', () => req.destroy(new Error('request timed out')));
    req.on('error', reject);
    req.end();
  });
}

function waitForExit(child: PreviewChild, timeoutMs = 5000) {
  if (child.exitCode !== null) return Promise.resolve(child.exitCode);
  return Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    new Promise((_, reject) => setTimeout(() => reject(new Error('process did not exit')), timeoutMs))
  ]);
}

async function waitForClose(running: RunningPreview, timeoutMs = 2000) {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      running.closed,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('process pipes did not close')), timeoutMs); })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function stopOwnedPreview(sessionDir: string, running: RunningPreview) {
  if (fs.existsSync(path.join(sessionDir, 'state', 'server-info'))) {
    const stopped = stopPreview(sessionDir);
    if (stopped.status === 0) {
      try { await waitForClose(running); return; } catch { /* Retry or clean up below. */ }
    }
  }
  if (running.child.exitCode === null && running.child.signalCode === null) {
    if (process.platform === 'win32') {
      // By its full path: the out-of-the-box run's search path does not hold the Windows folders.
      const taskkill = path.join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'taskkill.exe');
      spawnSync(taskkill, ['/PID', String(running.child.pid), '/T', '/F'], {
        encoding: 'utf8', timeout: 5000, windowsHide: true
      });
    } else {
      running.child.kill('SIGTERM');
    }
  }
  await waitForClose(running);
}

async function startPreview(sessionDir: string, { args = [launcher, 'start', '--session-dir', sessionDir], timeoutMs = 5000, onSpawn }: { args?: string[]; timeoutMs?: number; onSpawn?: (child: PreviewChild) => void } = {}) {
  const child = spawn(process.execPath, args, {
    cwd: pluginRoot, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
  });
  const running = { child, closed: new Promise<void>(resolve => child.once('close', () => resolve())) };
  if (onSpawn) onSpawn(child);
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
  const infoFile = path.join(sessionDir, 'state', 'server-info');
  try {
    const info = await waitFor(() => {
      if (child.exitCode !== null) throw new Error(`launcher exited ${String(child.exitCode)}: ${stderr}`);
      if (!fs.existsSync(infoFile)) return null;
      return parseServerInfo(fs.readFileSync(infoFile, 'utf8'));
    }, timeoutMs);
    return { ...running, info, output: () => ({ stdout, stderr }) };
  } catch (error) {
    try { await stopOwnedPreview(sessionDir, running); } catch (cleanupError) { if (error instanceof Error) error.cause = cleanupError; }
    throw error;
  }
}

function stopPreview(sessionDir: string) {
  return spawnSync(process.execPath, [launcher, 'stop', '--session-dir', sessionDir], {
    cwd: pluginRoot, encoding: 'utf8', timeout: 5000, windowsHide: true
  });
}

function maskedTextFrame(text: string) {
  const payload = Buffer.from(text);
  const maskKey = crypto.randomBytes(4);
  assert(payload.length < 126);
  const frame = Buffer.alloc(6 + payload.length);
  frame[0] = 0x81;
  frame[1] = 0x80 | payload.length;
  maskKey.copy(frame, 2);
  for (let index = 0; index < payload.length; index += 1) frame[6 + index] = present(payload[index]) ^ present(maskKey[index % 4]);
  return frame;
}

function serverFrameText(buffer: Buffer) {
  const length = present(buffer[1]) & 0x7f;
  const offset = length === 126 ? 4 : length === 127 ? 10 : 2;
  const size = length === 126 ? buffer.readUInt16BE(2) : length === 127 ? Number(buffer.readBigUInt64BE(2)) : length;
  return buffer.subarray(offset, offset + size).toString();
}

function openWebSocket(info: ServerInfo, token: string, origin = `http://${info.host}:${String(info.port)}`) {
  return new Promise<{ socket: net.Socket; remainder: Buffer }>((resolve, reject) => {
    const socket = net.connect(info.port, info.host);
    const key = crypto.randomBytes(16).toString('base64');
    let buffer: Buffer = Buffer.alloc(0);
    let settled = false;
    const timeout = setTimeout(() => { socket.destroy(); reject(new Error('WebSocket handshake timed out')); }, 3000);
    socket.on('connect', () => socket.write(
      `GET /?key=${encodeURIComponent(token)} HTTP/1.1\r\n` +
      `Host: ${info.host}:${String(info.port)}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
      `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\nOrigin: ${origin}\r\n\r\n`
    ));
    const onData = (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      const marker = buffer.indexOf('\r\n\r\n');
      if (marker < 0) return;
      clearTimeout(timeout);
      socket.off('data', onData);
      const header = buffer.subarray(0, marker).toString();
      if (!header.startsWith('HTTP/1.1 101')) {
        socket.destroy();
        settled = true;
        reject(new Error(`WebSocket rejected: ${header}`));
        return;
      }
      settled = true;
      resolve({ socket, remainder: buffer.subarray(marker + 4) });
    };
    socket.on('data', onData);
    socket.once('error', reject);
    socket.once('close', () => {
      if (!settled) {
        clearTimeout(timeout);
        settled = true;
        reject(new Error('WebSocket closed before handshake'));
      }
    });
  });
}

function nextSocketChunk(socket: net.Socket, existing: Buffer = Buffer.alloc(0)) {
  if (existing.length) return Promise.resolve(existing);
  return new Promise<Buffer>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('timed out waiting for WebSocket frame')), 3000);
    socket.once('data', (chunk: Buffer) => { clearTimeout(timeout); resolve(chunk); });
    socket.once('error', error => { clearTimeout(timeout); reject(error); });
  });
}

test('WebSocket helpers preserve RFC framing and bounds', () => {
  assert.equal(invoke(serverModule, 'computeAcceptKey', 'dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
  const payload = Buffer.from('hello');
  const encoded = invoke(serverModule, 'encodeFrame', numberValue(field(serverModule, 'OPCODES', 'TEXT')), payload);
  assert.ok(Buffer.isBuffer(encoded));
  assert.equal(encoded[0], 0x81);
  assert.equal(encoded.subarray(2).toString(), 'hello');
  const decoded = invoke(serverModule, 'decodeFrame', maskedTextFrame('choice'));
  const decodedPayload = field(decoded, 'payload');
  assert.ok(Buffer.isBuffer(decodedPayload));
  assert.equal(decodedPayload.toString(), 'choice');
  const oversized = Buffer.alloc(10);
  oversized[0] = 0x81;
  oversized[1] = 0xff;
  oversized.writeBigUInt64BE(BigInt(numberValue(field(serverModule, 'MAX_FRAME_PAYLOAD_BYTES')) + 1), 2);
  assert.throws(() => invoke(serverModule, 'decodeFrame', oversized), /exceeds maximum/);
});

test('helper reconnect delay is bounded', () => {
  assert.equal(invoke(helper, 'nextReconnectDelay', 500, 30000), 1000);
  assert.equal(invoke(helper, 'nextReconnectDelay', 20000, 30000), 30000);
  assert.equal(field(helper, 'MIN_RECONNECT_MS'), 500);
  assert.equal(field(helper, 'MAX_RECONNECT_MS'), 30000);
});

test('documented custom choice API sends the persisted choice field', () => {
  const sent: unknown[] = [];
  class FakeWebSocket {
    static OPEN = 1;
    static instance: FakeWebSocket;
    readyState: number;
    constructor() { FakeWebSocket.instance = this; this.readyState = FakeWebSocket.OPEN; }
    send(message: string) { sent.push(decode(message)); }
    close() { return; }
  }
  const window = {
    location: { protocol: 'http:', host: 'localhost:5000', replace() { return; }, reload() { return; } },
    sessionStorage: { getItem: () => 'session-key' }
  };
  const document = {
    addEventListener() { return; }, querySelector() { return null; }, body: { appendChild() { return; } }, createElement() { return {}; }
  };
  const source = fs.readFileSync(path.join(scriptsDir, 'helper.js'), 'utf8');
  vm.runInNewContext(source, { window, document, WebSocket: FakeWebSocket, setTimeout, clearTimeout, Date, JSON });
  invoke(FakeWebSocket.instance, "onopen");
  invoke(field(window, 'upshotPreview'), 'choice', 'compact', { revision: 2 });
  assert.equal(field(sent.at(-1), "type"), 'choice');
  assert.equal(field(sent.at(-1), "choice"), 'compact');
  assert.equal(field(sent.at(-1), "revision"), 2);
  const message = sent.at(-1);
  assert.ok(typeof message === 'object' && message !== null);
  assert.equal(Object.hasOwn(message, 'value'), false);
});

test('selection helper keeps native button aria-pressed state in sync', () => {
  class FakeWebSocket { static OPEN = 1; readyState = 1; send() { return; } close() { return; } }
  interface Button {
    dataset: { choice?: string };
    closest?: () => { dataset: object; querySelectorAll(): Button[] };
    getAttribute(name: string): string | undefined;
  }
  const makeButton = (): Button & { classList: Record<string, (name: string) => unknown>; setAttribute(name: string, value: string): void } => {
    const classes = new Set<string>();
    const attributes = new Map([['aria-pressed', 'false']]);
    return {
      classList: {
        add: name => classes.add(name), remove: name => classes.delete(name),
        toggle: name => classes.has(name) ? (classes.delete(name), false) : (classes.add(name), true),
        contains: name => classes.has(name)
      },
      dataset: {},
      setAttribute: (name, value) => attributes.set(name, value),
      getAttribute: name => attributes.get(name)
    };
  };
  const first = makeButton();
  const second = makeButton();
  const container = { dataset: {}, querySelectorAll: () => [first, second] };
  first.dataset.choice = 'first';
  second.dataset.choice = 'second';
  first.closest = second.closest = () => container;
  const window = {
    location: { protocol: 'http:', host: 'localhost:5000', replace() { return; }, reload() { return; } },
    sessionStorage: { getItem: () => 'session-key' }
  };
  const document = {
    addEventListener() { return; }, querySelector() { return null; }, body: { appendChild() { return; } }, createElement() { return {}; }
  };
  vm.runInNewContext(fs.readFileSync(path.join(scriptsDir, 'helper.js'), 'utf8'), {
    window, document, WebSocket: FakeWebSocket, setTimeout, clearTimeout, Date, JSON
  });

  invoke(window, 'toggleSelect', first);
  assert.equal(first.getAttribute('aria-pressed'), 'true');
  assert.equal(second.getAttribute('aria-pressed'), 'false');
  invoke(window, 'toggleSelect', second);
  assert.equal(first.getAttribute('aria-pressed'), 'false');
  assert.equal(second.getAttribute('aria-pressed'), 'true');
});

test('browser launch uses argument arrays and stays headless without a display', () => {
  const url = 'http://localhost:5000/?key=x&unsafe=$(echo nope)';
  const windows = invoke(serverModule, 'browserLauncherForPlatform', url, { platform: 'win32', osRelease: '', env: {} });
  assert.equal(field(windows, 'bin'), 'rundll32.exe');
  assert.deepEqual(field(windows, 'args'), ['url.dll,FileProtocolHandler', url]);
  assert.equal(invoke(serverModule, 'browserLauncherForPlatform', url, { platform: 'linux', osRelease: '', env: {} }), null);
});

test('failed preview startup closes its owned child', { timeout: 10000 }, async () => {
  const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upshot-preview-start-failure-'));
  const spawnedChild: { child?: PreviewChild } = {};
  try {
    await assert.rejects(startPreview(sessionDir, {
      args: ['-e', 'setInterval(() => {}, 1000)'], timeoutMs: 100,
      onSpawn: child => { spawnedChild.child = child; }
    }), /timed out waiting for condition/);
    const child = present(spawnedChild.child);
    assert.ok(child.exitCode !== null || child.signalCode !== null, 'startup failure left child running');
    assert.equal(child.stdout.destroyed, true, 'startup failure left stdout open');
    assert.equal(child.stderr.destroyed, true, 'startup failure left stderr open');
  } finally {
    const child = spawnedChild.child;
    if (child?.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      await waitForExit(child);
    }
  }
});

test('existing preview honors --open without starting another server', { timeout: 10000 }, async t => {
  const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upshot-preview-existing-'));
  const running = await startPreview(sessionDir);
  t.after(() => stopOwnedPreview(sessionDir, running));

  const originalInfo = fs.readFileSync(path.join(sessionDir, 'state', 'server-info'), 'utf8');
  let noOpenCalls = 0;
  const noOpen = await invoke(launcherModule, 'start', { sessionDir, open: false }, {
    execFile() { noOpenCalls += 1; }
  });
  assert.equal(noOpenCalls, 0);
  assert.equal(field(noOpen, 'browser'), undefined);

  const calls: { bin: string; args: string[] }[] = [];
  const reopened = await invoke(launcherModule, 'start', { sessionDir, open: true }, {
    platform: 'win32', osRelease: '', env: {},
    execFile(bin: string, args: string[], callback: BrowserCallback) { calls.push({ bin, args }); callback(null); }
  });
  assert.deepEqual(calls, [{
    bin: 'rundll32.exe', args: ['url.dll,FileProtocolHandler', running.info.url]
  }]);
  assert.equal(field(reopened, 'type'), 'server-existing');
  assert.equal(field(reopened, 'browser', 'status'), 'launch-accepted');
  assert.equal(fs.readFileSync(path.join(sessionDir, 'state', 'server-info'), 'utf8'), originalInfo);
  assert.equal(running.child.exitCode, null);
});

test('existing preview browser launch reports headless, failure, and unsafe hosts', async () => {
  const url = 'http://localhost:5000/?key=safe';
  assert.equal(field(await invoke(launcherModule, 'launchBrowser', url, {
    platform: 'linux', osRelease: '', env: {}
  }), 'status'), 'headless');
  const failed = await invoke(launcherModule, 'launchBrowser', url, {
    platform: 'win32', osRelease: '', env: {},
    execFile(_bin: string, _args: string[], callback: BrowserCallback) { callback(new Error('opener unavailable')); }
  });
  assert.deepEqual(failed, { status: 'launch-failed', error: 'opener unavailable' });
  assert.deepEqual(await invoke(launcherModule, 'launchBrowser', url, {
    host: '0.0.0.0', platform: 'win32',
    execFile() { throw new Error('non-loopback launch must stay blocked'); }
  }), { status: 'launch-blocked', reason: 'non-loopback-host' });
});

test('launcher requires an explicit session and locks concurrent starts', () => {
  assert.throws(() => invoke(launcherModule, 'parseArguments', ['start']), /session-dir is required/);
  const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upshot-preview-lock-'));
  const release = invoke(launcherModule, 'acquireStartLock', sessionDir);
  assert.throws(() => invoke(launcherModule, 'acquireStartLock', sessionDir), /already in progress/);
  assert.equal(typeof release, "function");
  if (typeof release === "function") Reflect.apply(release, undefined, []);
  const secondRelease = invoke(launcherModule, 'acquireStartLock', sessionDir);
  assert.equal(typeof secondRelease, "function");
  if (typeof secondRelease === "function") Reflect.apply(secondRelease, undefined, []);
});

test('launcher reclaims a lock owned by an exited process', () => {
  const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upshot-preview-stale-lock-'));
  const child = spawnSync(process.execPath, [
    '-e',
    `require(${JSON.stringify(launcher)}).acquireStartLock(${JSON.stringify(sessionDir)})`
  ], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  assert.equal(child.status, 0, child.stderr);

  const release = invoke(launcherModule, 'acquireStartLock', sessionDir);
  assert.equal(typeof release, "function");
  if (typeof release === "function") Reflect.apply(release, undefined, []);
  assert.equal(fs.existsSync(path.join(sessionDir, 'state', 'start.lock')), false);
});

test('live companion authenticates, serves safely, records events, reloads, and restarts stably', { timeout: 30000 }, async t => {
  const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upshot-preview-'));
  const started: Awaited<ReturnType<typeof startPreview>>[] = [];
  t.after(async () => {
    for (const running of started) {
      if (running.child.exitCode === null && running.child.signalCode === null) {
        await stopOwnedPreview(sessionDir, running);
      }
    }
  });

  const first = await startPreview(sessionDir);
  started.push(first);
  const token = present(new URL(first.info.url).searchParams.get('key'));
  assert.match(token, /^[0-9a-f]{64}$/);

  const forbidden = await request(first.info, '/');
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.headers['x-frame-options'], 'DENY');

  const bootstrap = await request(first.info, `/?key=${token}`);
  assert.equal(bootstrap.status, 200);
  assert.match(bootstrap.body, /upshot-preview-session-key/);
  assert.match(present(present(bootstrap.headers['set-cookie'])[0]), /HttpOnly/);
  assert.match(present(present(bootstrap.headers['set-cookie'])[0]), /SameSite=Strict/);
  const cookie = present(present(bootstrap.headers['set-cookie'])[0]).split(';')[0];
  assert.ok(cookie);

  const contentDir = first.info.screen_dir;
  fs.writeFileSync(path.join(contentDir, '01-fragment.html'), '<h2>Choose</h2><div data-choice="a">A</div>');
  await waitFor(() => present(first).output().stdout.includes('screen-added'));
  const fragment = await request(first.info, '/', { cookie });
  assert.equal(fragment.status, 200);
  assert.match(fragment.body, /Upshot preview/);
  assert.match(fragment.body, /window\.upshotPreview/);

  fs.writeFileSync(path.join(contentDir, 'asset.txt'), 'local asset');
  assert.equal((await request(first.info, `/files/asset.txt?key=${token}`)).body, 'local asset');
  fs.writeFileSync(path.join(contentDir, '.secret'), 'hidden');
  assert.equal((await request(first.info, `/files/.secret?key=${token}`)).status, 404);
  assert.equal((await request(first.info, `/files/..%2F.secret?key=${token}`)).status, 404);
  const outside = path.join(sessionDir, 'outside.txt');
  const hardLink = path.join(contentDir, 'hard-link.txt');
  fs.writeFileSync(outside, 'outside');
  fs.linkSync(outside, hardLink);
  assert.equal((await request(first.info, `/files/hard-link.txt?key=${token}`)).status, 404);
  assert.equal((await request(first.info, `/?key=wrong`, { cookie })).status, 403);

  await assert.rejects(openWebSocket(first.info, token, 'http://evil.example'), /closed|rejected/);
  const ws = await openWebSocket(first.info, token);
  ws.socket.write(maskedTextFrame(JSON.stringify({ type: 'choice', choice: 'compact', revision: 2 })));
  const eventsFile = path.join(first.info.state_dir, 'events');
  await waitFor(() => fs.existsSync(eventsFile) && fs.readFileSync(eventsFile, 'utf8').includes('"choice":"compact"'));
  assert.match(fs.readFileSync(eventsFile, 'utf8'), /"revision":2/);

  await new Promise(resolve => setTimeout(resolve, 20));
  fs.writeFileSync(path.join(contentDir, '02-full.html'), '<!DOCTYPE html><html><head><title>Full</title></head><body><main>Full document</main></body></html>');
  const reloadFrame = await nextSocketChunk(ws.socket, ws.remainder);
  assert.equal(field(decode(serverFrameText(reloadFrame)), 'type'), 'reload');
  await waitFor(() => !fs.existsSync(eventsFile));
  const full = await request(first.info, '/', { cookie });
  assert.match(full.body, /<title>Full<\/title>/);
  assert.doesNotMatch(full.body, /Upshot preview/);
  assert.match(full.body, /window\.upshotPreview/);
  ws.socket.destroy();

  const infoFile = path.join(first.info.state_dir, 'server-info');
  const originalInfoText = fs.readFileSync(infoFile, 'utf8');
  const rawInfo = decode(originalInfoText);
  assert.ok(typeof rawInfo === 'object' && rawInfo !== null);
  const poisoned = { ...rawInfo, url: first.info.url.replace(token, '0'.repeat(64)) };
  fs.writeFileSync(infoFile, JSON.stringify(poisoned));
  const rejectedStop = stopPreview(sessionDir);
  assert.equal(rejectedStop.status, 1);
  assert.match(rejectedStop.stdout, /"status":"rejected"/);
  assert.equal((await request(first.info, `/__health?key=${token}`)).status, 200);
  fs.writeFileSync(infoFile, originalInfoText);

  const duplicateStart = spawnSync(process.execPath, [launcher, 'start', '--session-dir', sessionDir], {
    cwd: pluginRoot, encoding: 'utf8', timeout: 5000, windowsHide: true
  });
  assert.equal(duplicateStart.status, 0, duplicateStart.stderr);
  assert.match(duplicateStart.stdout, /"type":"server-existing"/);

  const stopped = stopPreview(sessionDir);
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.match(stopped.stdout, /"status":"stopping"/);
  await waitForExit(first.child);

  const second = await startPreview(sessionDir);
  started.push(second);
  const restartedToken = new URL(second.info.url).searchParams.get('key');
  assert.equal(second.info.port, first.info.port);
  assert.equal(restartedToken, token);
  assert.equal(stopPreview(sessionDir).status, 0);
  await waitForExit(second.child);
});
