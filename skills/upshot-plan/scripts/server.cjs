'use strict';

// Mockup preview server for one session directory: plain HTTP for pages and
// files, plus a minimal RFC 6455 WebSocket for reloads and browser events.

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { readDashboardBuildInfo } = require('../../../tools/dashboard/build-hash.cjs');

const MEBIBYTE = 1024 * 1024;
const OPCODES = Object.freeze({ TEXT: 1, CLOSE: 8, PING: 9, PONG: 10 });
const MAX_FRAME_PAYLOAD_BYTES = 10 * MEBIBYTE;
const HANDSHAKE_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const ONE_MINUTE_MS = 60 * 1000;
const WATCH_SETTLE_MS = 100;
const CONTENT_MARKER = '<!-- CONTENT -->';
const LOOPBACK_BIND_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const API_MAX_BODY_BYTES = 64 * 1024;
const API_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const JSON_TYPE = 'application/json; charset=utf-8';

// Sent on every HTTP response, next to the content type.
const BASE_HEADERS = Object.fromEntries([
  ['Referrer-Policy', 'no-referrer'],
  ['Cache-Control', 'no-store'],
  ['X-Frame-Options', 'DENY'],
  ['Content-Security-Policy', "frame-ancestors 'none'"],
  ['Cross-Origin-Resource-Policy', 'same-origin']
]);

const TEXT_TYPE = 'text/plain; charset=utf-8';
const HTML_TYPE = 'text/html; charset=utf-8';
const FILE_TYPES = {
  '.html': HTML_TYPE,
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
};

// A small standalone page; `body` is trusted markup.
function simplePage(title, body) {
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>`,
    `<body>\n${body}\n</body>`,
    '</html>',
    ''
  ].join('\n');
}

const WAITING_PAGE = simplePage('Upshot UI Preview',
  '<h1>Upshot UI Preview</h1>\n<p>Waiting for the agent to add a screen.</p>');

const KEY_REQUIRED_PAGE = simplePage('Session key required',
  '<h1>Session key required</h1>\n<p>Open the complete preview URL from your coding agent, '
  + 'including its <code>?key=…</code> value.</p>');

// ---- WebSocket framing -----------------------------------------------------

function computeAcceptKey(secWebSocketKey) {
  return crypto.createHash('sha1').update(secWebSocketKey + HANDSHAKE_GUID).digest('base64');
}

function encodeFrame(opcode, data) {
  const body = Buffer.isBuffer(data) ? data : Buffer.from(data || '');
  let header;
  if (body.length < 126) {
    header = Buffer.alloc(2);
    header[1] = body.length;
  } else if (body.length < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(body.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(body.length), 2);
  }
  header[0] = 0x80 | opcode;
  return Buffer.concat([header, body]);
}

// Accepts a number or a BigInt, so the 64-bit length is checked before conversion.
function rejectOversized(length) {
  if (length > MAX_FRAME_PAYLOAD_BYTES) throw new Error('WebSocket frame payload exceeds maximum');
}

// Returns null until the buffer holds one whole client frame.
function decodeFrame(bytes) {
  const size = bytes.length;
  if (size < 2) return null;
  if ((bytes[1] & 0x80) === 0) throw new Error('Client frames must be masked');
  const opcode = bytes[0] & 0x0f;
  let length = bytes[1] & 0x7f;
  let cursor = 2;
  if (length === 126) {
    if (size < 4) return null;
    length = bytes.readUInt16BE(2);
    cursor = 4;
  } else if (length === 127) {
    if (size < 10) return null;
    const wide = bytes.readBigUInt64BE(2);
    rejectOversized(wide);
    length = Number(wide);
    cursor = 10;
  }
  rejectOversized(length);
  const total = cursor + 4 + length;
  if (size < total) return null;
  const mask = bytes.subarray(cursor, cursor + 4);
  const payload = Buffer.alloc(length);
  for (let i = 0; i < length; i += 1) payload[i] = bytes[cursor + 4 + i] ^ mask[i % 4];
  return { opcode, payload, bytesConsumed: total };
}

// ---- Small helpers ---------------------------------------------------------

function browserLauncherForPlatform(url, options = {}) {
  const platform = options.platform ?? process.platform;
  const osRelease = options.osRelease ?? os.release();
  const env = options.env ?? process.env;
  const isWsl = platform === 'linux' && /microsoft/i.test(osRelease);
  let bin = null;
  let args = [url];
  if (platform === 'darwin') {
    bin = 'open';
  } else if (platform === 'win32' || isWsl) {
    bin = 'rundll32.exe';
    args = ['url.dll,FileProtocolHandler', url];
  } else if (env.DISPLAY || env.WAYLAND_DISPLAY) {
    bin = 'xdg-open';
  }
  return bin ? { bin, args } : null;
}

function isFullDocument(text) {
  return /^(<!doctype|<html)/i.test(String(text).trimStart());
}

function positiveNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function isPortNumber(value) {
  return Number.isInteger(value) && value >= 0 && value <= 65535;
}

function bracketForUrl(host) {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

function normalizeHost(host) {
  if (typeof host !== 'string') return '';
  const lower = host.toLowerCase();
  return lower.startsWith('[') && lower.endsWith(']') ? lower.slice(1, -1) : lower;
}

function isLoopbackHost(host) {
  return LOOPBACK_BIND_HOSTS.has(normalizeHost(host));
}

function headerCount(rawHeaders, lowerName) {
  if (!Array.isArray(rawHeaders)) return 0;
  let count = 0;
  for (let i = 0; i < rawHeaders.length; i += 2) {
    if (String(rawHeaders[i]).toLowerCase() === lowerName) count += 1;
  }
  return count;
}

function isJsonContentType(header) {
  if (typeof header !== 'string') return false;
  const parts = header.split(';').map(part => part.trim()).filter(Boolean);
  if (parts.length === 0 || parts[0].toLowerCase() !== 'application/json') return false;
  for (let i = 1; i < parts.length; i += 1) {
    if (!/^charset\s*=\s*"?utf-8"?$/i.test(parts[i])) return false;
  }
  return true;
}

function injectCsrfMeta(html, csrfToken) {
  const tag = `<meta name="upshot-csrf" content="${csrfToken}">\n`;
  const match = /<\/head\s*>/i.exec(html);
  if (!match) return tag + html;
  return html.slice(0, match.index) + tag + html.slice(match.index);
}

function sameSecret(given, expected) {
  const a = Buffer.from(String(given));
  const b = Buffer.from(String(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readCookie(header, name) {
  for (const part of String(header || '').split(';')) {
    const separator = part.indexOf('=');
    if (separator > 0 && part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return null;
}

function processIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function readTextOrNull(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function writePrivateFile(file, text) {
  fs.writeFileSync(file, text, { mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // Some file systems ignore modes; the write itself succeeded.
  }
}

function emitLine(record) {
  process.stdout.write(`${JSON.stringify(record)}\n`);
}

function isScreenName(name) {
  return typeof name === 'string' && name.endsWith('.html') && !name.startsWith('.');
}

// The stats of a regular, single-link, non-symlink file whose real path stays
// inside dir; null for anything else, including a file that has vanished.
function regularContentStat(dir, file) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1) return null;
    const realDir = fs.realpathSync(dir);
    return fs.realpathSync(file).startsWith(realDir + path.sep) ? stat : null;
  } catch {
    return null;
  }
}

// Places the script just before the last </body>, or at the end without one.
function injectScript(html, source) {
  const tag = `<script>\n${source}\n</script>\n`;
  const closers = [...html.matchAll(/<\/body\s*>/gi)];
  if (closers.length === 0) return html + tag;
  const at = closers[closers.length - 1].index;
  return html.slice(0, at) + tag + html.slice(at);
}

// Moves the key into session storage, then drops it from the address bar.
function bootstrapPage(token, nonce) {
  const literal = JSON.stringify(token).replace(/</g, '\\u003c');
  return simplePage('Upshot UI Preview', `<script nonce="${nonce}">
(function () {
  try { window.sessionStorage.setItem('upshot-preview-session-key', ${literal}); } catch (error) {}
  window.location.replace('/');
}());
</script>`);
}

// ---- The server ------------------------------------------------------------

function createPreviewServer(options) {
  if (!options || !options.sessionDir) throw new Error('sessionDir is required');

  const sessionDir = path.resolve(options.sessionDir);
  const pluginRoot = options.pluginRoot ? path.resolve(options.pluginRoot) : path.resolve(__dirname, '..', '..', '..');
  const buildInfo = readDashboardBuildInfo(pluginRoot);
  const upshotVersion = buildInfo.upshotVersion;
  const buildHash = buildInfo.buildHash;
  const contentDir = path.join(sessionDir, 'content');
  const stateDir = path.join(sessionDir, 'state');
  fs.mkdirSync(contentDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });

  const stateFile = name => path.join(stateDir, name);
  const portFile = stateFile('port');
  const tokenFile = stateFile('token');
  const infoFile = stateFile('server-info');
  const stoppedFile = stateFile('server-stopped');
  const eventsFile = stateFile('events');
  const hasRegularFlag = (name, requireOne = false) => {
    const file = stateFile(name);
    if (!regularContentStat(stateDir, file)) return false;
    if (!requireOne) return true;
    const text = readTextOrNull(file);
    return text !== null && text.trim() === '1';
  };
  const hasDashboardReadOnlyFlag = () => hasRegularFlag('dashboard-read-only', false);
  const hasDashboardApiFlag = () => hasRegularFlag('dashboard-api', true);
  const hasStartupDashboardFlag = fs.existsSync(stateFile('dashboard-read-only'))
    || fs.existsSync(stateFile('dashboard-api'));
  const startupDashboardReadOnly = hasStartupDashboardFlag || hasDashboardReadOnlyFlag() || hasDashboardApiFlag();
  fs.rmSync(stoppedFile, { force: true });

  const bindHost = options.host || '127.0.0.1';
  const displayHost = options.urlHost || (bindHost === '127.0.0.1' ? 'localhost' : bindHost);
  if (hasStartupDashboardFlag && (!isLoopbackHost(bindHost) || !isLoopbackHost(displayHost))) {
    throw new Error('Dashboard previews require a loopback address.');
  }
  const dashboardHome = options.home || os.homedir();
  const idleTimeoutMs = positiveNumber(options.idleTimeoutMs, FOUR_HOURS_MS);
  const lifecycleCheckMs = positiveNumber(options.lifecycleCheckMs, ONE_MINUTE_MS);
  const ownerPid = positiveNumber(options.ownerPid, null);
  const token = (!hasStartupDashboardFlag && options.token) || storedToken() || crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  let apiModulePromise = null;

  const frameTemplate = fs.readFileSync(path.join(__dirname, 'frame-template.html'), 'utf8');
  const helperSource = fs.readFileSync(path.join(__dirname, 'helper.js'), 'utf8');

  const seenScreens = new Set();
  const settleTimers = new Map();
  const browsers = new Set();
  let lastActiveAt = Date.now();
  let watcher = null;
  let lifecycleTimer = null;
  let browserRequested = false;
  let stopping = null;
  let port = null;
  let cookieName = null;
  let previewUrl = null;

  const server = http.createServer(onHttpRequest);
  server.on('upgrade', onUpgradeRequest);

  function storedToken() {
    const text = (readTextOrNull(tokenFile) || '').trim();
    return /^[0-9a-f]{32,}$/i.test(text) ? text : null;
  }

  // A configured port wins over the stored one; a non-integer means any port.
  function requestedPort() {
    const configured = options.port;
    if (configured === undefined) {
      const stored = Number((readTextOrNull(portFile) || '').trim());
      return isPortNumber(stored) ? stored : 0;
    }
    if (!Number.isInteger(configured)) return 0;
    if (!isPortNumber(configured)) throw new Error(`Port ${configured} is outside 0 to 65535`);
    return configured;
  }

  function markActive() {
    lastActiveAt = Date.now();
  }

  // -- screens

  // Every screen now in the content directory, with its modification time.
  function listScreens() {
    let names;
    try {
      names = fs.readdirSync(contentDir);
    } catch {
      return [];
    }
    const screens = [];
    for (const name of names.filter(isScreenName)) {
      const file = path.join(contentDir, name);
      const stat = regularContentStat(contentDir, file);
      if (stat) screens.push({ name, file, modified: stat.mtimeMs });
    }
    return screens;
  }

  function newestScreen() {
    let newest = null;
    for (const screen of listScreens()) {
      if (!newest || screen.modified > newest.modified) newest = screen;
    }
    return newest && newest.file;
  }

  function isDashboardReadOnly() {
    return startupDashboardReadOnly || hasDashboardReadOnlyFlag() || hasDashboardApiFlag();
  }

  function hasBothDashboardApiFlags() {
    return hasDashboardReadOnlyFlag() && hasDashboardApiFlag();
  }

  function isDashboardApiActive() {
    return hasBothDashboardApiFlags() && isLoopbackHost(bindHost) && isLoopbackHost(displayHost);
  }

  function allowedApiHosts() {
    return new Set([
      `${bracketForUrl(normalizeHost(bindHost))}:${port}`,
      `${bracketForUrl(normalizeHost(displayHost))}:${port}`
    ]);
  }

  function allowedApiOrigins() {
    const origins = new Set();
    for (const host of allowedApiHosts()) origins.add(`http://${host}`);
    return origins;
  }

  function renderScreen(apiActive, readOnlyActive) {
    let page = WAITING_PAGE;
    const file = newestScreen();
    const text = file && readTextOrNull(file);
    if (text !== null && text !== undefined) {
      page = isFullDocument(text) ? text : frameTemplate.replace(CONTENT_MARKER, () => text);
    }
    if (apiActive) return injectCsrfMeta(page, csrfToken);
    return readOnlyActive ? page : injectScript(page, helperSource);
  }

  // Each report restarts the name's wait, so only a quiet file is handled.
  function onWatchEvent(_eventType, name) {
    if (!isScreenName(name)) return;
    clearTimeout(settleTimers.get(name));
    settleTimers.set(name, setTimeout(() => {
      settleTimers.delete(name);
      screenChanged(name);
    }, WATCH_SETTLE_MS));
  }

  function screenChanged(name) {
    const file = path.join(contentDir, name);
    if (!fs.existsSync(file)) return;
    markActive();
    if (seenScreens.has(name)) {
      emitLine({ type: 'screen-updated', file });
    } else {
      seenScreens.add(name);
      fs.rmSync(eventsFile, { force: true });
      emitLine({ type: 'screen-added', file });
      openBrowserOnce();
    }
    broadcast(JSON.stringify({ type: 'reload' }));
  }

  function openBrowserOnce() {
    if (browserRequested || !options.openBrowser || browsers.size > 0) return;
    if (!isLoopbackHost(bindHost)) return;
    browserRequested = true;
    const launcher = browserLauncherForPlatform(previewUrl);
    if (!launcher) return;
    try {
      execFile(launcher.bin, launcher.args, () => {});
    } catch {
      // Opening a browser is a convenience; the URL is printed regardless.
    }
  }

  // -- HTTP

  function send(response, status, type, body, extraHeaders = {}) {
    response.writeHead(status, { ...BASE_HEADERS, 'Content-Type': type, ...extraHeaders });
    response.end(body);
  }

  function sendJson(response, status, payload, extraHeaders = {}) {
    send(response, status, JSON_TYPE, JSON.stringify(payload), extraHeaders);
  }

  function hasValidSessionCookie(request) {
    const fromCookie = readCookie(request.headers.cookie, cookieName);
    return fromCookie !== null && sameSecret(fromCookie, token);
  }

  // An explicit `key` parameter decides alone; otherwise the cookie may.
  function isAuthorized(url, request) {
    if (url.searchParams.has('key')) return sameSecret(url.searchParams.get('key'), token);
    return hasValidSessionCookie(request);
  }

  // Requests without an Origin (such as the launcher's) are allowed.
  function originAllowed(request) {
    const { origin, host } = request.headers;
    return origin === undefined || origin === `http://${host}`;
  }

  function parseRequestUrl(request) {
    try {
      return new URL(request.url, 'http://preview.invalid');
    } catch {
      return null;
    }
  }

  function readJsonBody(request) {
    return new Promise((resolve, reject) => {
      const lengthHeader = request.headers['content-length'];
      if (lengthHeader !== undefined) {
        const declared = Number(lengthHeader);
        if (Number.isFinite(declared) && declared > API_MAX_BODY_BYTES) {
          request.pause();
          reject({ status: 413, error: 'Request body exceeds 64 KiB limit.' });
          return;
        }
      }
      const chunks = [];
      let total = 0;
      let settled = false;
      const fail = (status, error) => {
        if (settled) return;
        settled = true;
        reject({ status, error });
      };
      request.on('data', chunk => {
        if (settled) return;
        total += chunk.length;
        if (total > API_MAX_BODY_BYTES) {
          request.pause();
          fail(413, 'Request body exceeds 64 KiB limit.');
          return;
        }
        chunks.push(chunk);
      });
      request.on('error', () => fail(400, 'Could not read request body.'));
      request.on('aborted', () => fail(400, 'Request body aborted.'));
      request.on('end', () => {
        if (settled) return;
        settled = true;
        const text = Buffer.concat(chunks).toString('utf8');
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch {
          reject({ status: 400, error: 'Request body must be valid JSON.' });
          return;
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject({ status: 400, error: 'Request body must be a JSON object.' });
          return;
        }
        resolve(parsed);
      });
    });
  }

  function handleApiRequest(request, response, url) {
    if (url.searchParams.has('key')) {
      return sendJson(response, 403, { error: 'Query-string key authentication is not allowed on API routes.' });
    }
    if (!hasValidSessionCookie(request)) {
      return sendJson(response, 403, { error: 'Session authentication required.' });
    }
    if (!hasBothDashboardApiFlags()) {
      return sendJson(response, 404, { error: 'Dashboard API is not enabled.' });
    }
    if (!isLoopbackHost(bindHost) || !isLoopbackHost(displayHost)) {
      return sendJson(response, 403, { error: 'Dashboard API requires a loopback address.' });
    }

    if (headerCount(request.rawHeaders, 'host') !== 1) {
      return sendJson(response, 403, { error: 'Invalid Host header.' });
    }
    const hostHeader = String(request.headers.host || '').toLowerCase();
    if (!allowedApiHosts().has(hostHeader)) {
      return sendJson(response, 403, { error: 'Invalid Host header.' });
    }

    const originCount = headerCount(request.rawHeaders, 'origin');
    if (originCount > 1) {
      return sendJson(response, 403, { error: 'Invalid Origin header.' });
    }
    const originHeader = request.headers.origin;
    const origins = allowedApiOrigins();
    if (request.method === 'GET') {
      if (originHeader !== undefined && !origins.has(String(originHeader).toLowerCase())) {
        return sendJson(response, 403, { error: 'Origin not allowed.' });
      }
    } else {
      if (typeof originHeader !== 'string' || originHeader === 'null' || !origins.has(originHeader.toLowerCase())) {
        return sendJson(response, 403, { error: 'Origin not allowed.' });
      }
    }

    const fetchSiteCount = headerCount(request.rawHeaders, 'sec-fetch-site');
    if (fetchSiteCount > 1) {
      return sendJson(response, 403, { error: 'Invalid Sec-Fetch-Site header.' });
    }
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite !== undefined) {
      const site = String(fetchSite).toLowerCase();
      const siteOk = request.method === 'GET' ? (site === 'same-origin' || site === 'none') : site === 'same-origin';
      if (!siteOk) {
        return sendJson(response, 403, { error: 'Cross-origin request blocked.' });
      }
    }

    const knownMethods = {
      '/api/snapshot': 'GET',
      '/api/settings': 'POST',
      '/api/learning': 'POST',
      '/api/capacity': 'POST'
    };
    if (!Object.hasOwn(knownMethods, url.pathname)) {
      return sendJson(response, 404, { error: 'Not found.' });
    }
    if (request.method !== knownMethods[url.pathname]) {
      return sendJson(response, 405, { error: 'Method not allowed.' }, { Allow: knownMethods[url.pathname] });
    }

    if (request.method === 'POST') {
      if (headerCount(request.rawHeaders, 'x-upshot-csrf') !== 1
        || !sameSecret(request.headers['x-upshot-csrf'] || '', csrfToken)) {
        return sendJson(response, 403, { error: 'Invalid or missing CSRF token.' });
      }
      if (headerCount(request.rawHeaders, 'content-type') !== 1
        || !isJsonContentType(request.headers['content-type'])) {
        return sendJson(response, 415, { error: 'Content-Type must be application/json.' });
      }
    }

    const isBackgroundPoll = request.method === 'GET'
      && url.pathname === '/api/snapshot'
      && request.headers['x-upshot-poll'] === '1';
    if (!isBackgroundPoll) markActive();

    const execute = async () => {
      let body;
      if (request.method === 'POST') {
        try {
          body = await readJsonBody(request);
        } catch (err) {
          const status = err?.status || 400;
          const extra = status === 413 ? { Connection: 'close' } : {};
          sendJson(response, status, { error: err?.error || 'Invalid request body.' }, extra);
          if (status === 413) request.resume();
          return;
        }
      }
      if (!apiModulePromise) apiModulePromise = import('../../../tools/dashboard/api.mjs');
      const api = await apiModulePromise;
      const result = await api.handleDashboardApiRequest({
        method: request.method,
        pathname: url.pathname,
        searchParams: url.searchParams,
        body,
        sessionDir,
        home: dashboardHome,
        serverBuildInfo: { upshotVersion, buildHash }
      });
      const extraHeaders = { ...(result.headers || {}) };
      if (request.method === 'GET' && url.pathname === '/api/snapshot' && result.status === 200) {
        extraHeaders['X-Upshot-CSRF'] = csrfToken;
      }
      sendJson(response, result.status, result.body, extraHeaders);
    };

    execute().catch(() => {
      if (!response.headersSent) sendJson(response, 500, { error: 'Dashboard API request failed.' });
    });
  }

  function onHttpRequest(request, response) {
    const url = parseRequestUrl(request);
    if (!url) {
      if (typeof request.url === 'string' && request.url.startsWith('/api')) {
        return sendJson(response, 400, { error: 'Bad request.' });
      }
      return send(response, 400, TEXT_TYPE, 'Bad request');
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, response, url);
    }
    if (!isAuthorized(url, request)) return send(response, 403, HTML_TYPE, KEY_REQUIRED_PAGE);

    markActive();
    const cookie = { 'Set-Cookie': `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/` };
    const reply = (status, type, body, extraHeaders = {}) => send(response, status, type, body, { ...cookie, ...extraHeaders });
    const route = `${request.method} ${url.pathname}`;

    if (route === 'GET /') {
      if (url.searchParams.has('key')) {
        const nonce = crypto.randomBytes(16).toString('base64');
        const bootCsp = `default-src 'none'; script-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`;
        return reply(200, HTML_TYPE, bootstrapPage(token, nonce), { 'Content-Security-Policy': bootCsp });
      }
      const apiActive = isDashboardApiActive();
      const readOnlyActive = isDashboardReadOnly() || apiActive;
      const extraHeaders = apiActive ? { 'Content-Security-Policy': API_CSP } : {};
      return reply(200, HTML_TYPE, renderScreen(apiActive, readOnlyActive), extraHeaders);
    }
    if (route === 'GET /__health') {
      return reply(200, 'application/json', JSON.stringify({
        status: 'ok',
        port,
        upshot_version: upshotVersion,
        build_hash: buildHash
      }));
    }
    if (route === 'POST /__stop') {
      const readOnlyActive = isDashboardReadOnly();
      if (!originAllowed(request) || (readOnlyActive && (!url.searchParams.has('key') || request.headers.origin !== undefined))) {
        return reply(403, TEXT_TYPE, 'Forbidden');
      }
      response.on('finish', () => stop('authenticated stop'));
      return reply(202, 'application/json', JSON.stringify({ status: 'stopping' }));
    }
    if (request.method === 'GET' && url.pathname.startsWith('/files/')) {
      return serveContentFile(url.pathname.slice('/files/'.length), reply);
    }
    return reply(404, TEXT_TYPE, 'Not found');
  }

  function serveContentFile(encodedName, reply) {
    let name;
    try {
      name = decodeURIComponent(encodedName);
    } catch {
      name = '';
    }
    const file = path.join(contentDir, name);
    const allowed = name && !name.startsWith('.') && !/[\\/]/.test(name);
    const body = allowed && regularContentStat(contentDir, file) ? readBufferOrNull(file) : null;
    if (!body) return reply(404, TEXT_TYPE, 'Not found');
    const type = FILE_TYPES[path.extname(name).toLowerCase()] || 'application/octet-stream';
    return reply(200, type, body);
  }

  function readBufferOrNull(file) {
    try {
      return fs.readFileSync(file);
    } catch {
      return null;
    }
  }

  // -- WebSocket

  function onUpgradeRequest(request, socket, head) {
    const url = parseRequestUrl(request);
    const clientKey = request.headers['sec-websocket-key'];
    const readOnlyActive = isDashboardReadOnly();
    if (readOnlyActive || !url || url.pathname !== '/' || !clientKey || !isAuthorized(url, request) || !originAllowed(request)) {
      socket.destroy();
      return;
    }
    markActive();
    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${computeAcceptKey(clientKey)}`,
      '',
      ''
    ].join('\r\n'));
    attachBrowser(socket, head);
  }

  function attachBrowser(socket, head) {
    browsers.add(socket);
    let unread = Buffer.from(head || []);
    const forget = () => browsers.delete(socket);
    socket.on('close', forget);
    socket.on('error', forget);
    socket.on('data', chunk => {
      unread = Buffer.concat([unread, chunk]);
      unread = consumeFrames(socket, unread);
    });
    if (unread.length) unread = consumeFrames(socket, unread);
  }

  function endWithClose(socket, payload) {
    browsers.delete(socket);
    socket.end(encodeFrame(OPCODES.CLOSE, payload));
  }

  // Handles every complete frame in `unread` and returns what is left over.
  function consumeFrames(socket, unread) {
    let rest = unread;
    while (!socket.writableEnded) {
      let frame;
      try {
        frame = decodeFrame(rest);
      } catch {
        endWithClose(socket, Buffer.alloc(0));
        return Buffer.alloc(0);
      }
      if (!frame) return rest;
      rest = rest.subarray(frame.bytesConsumed);
      handleFrame(socket, frame);
    }
    return Buffer.alloc(0);
  }

  function handleFrame(socket, frame) {
    switch (frame.opcode) {
      case OPCODES.TEXT:
        handleBrowserMessage(frame.payload.toString('utf8'));
        break;
      case OPCODES.PING:
        socket.write(encodeFrame(OPCODES.PONG, frame.payload));
        break;
      case OPCODES.PONG:
        break;
      case OPCODES.CLOSE:
        endWithClose(socket, Buffer.alloc(0));
        break;
      default: {
        const unsupported = Buffer.alloc(2);
        unsupported.writeUInt16BE(1003, 0);
        endWithClose(socket, unsupported);
      }
    }
  }

  function handleBrowserMessage(text) {
    let event;
    try {
      event = JSON.parse(text);
    } catch {
      return;
    }
    markActive();
    if (!event || typeof event !== 'object' || Array.isArray(event)) return;
    const printed = { source: 'user-event', ...event };
    printed.source = 'user-event';
    emitLine(printed);
    if (typeof event.choice === 'string' && event.choice !== '') {
      fs.appendFileSync(eventsFile, `${JSON.stringify(event)}\n`, { mode: 0o600 });
    }
  }

  function broadcast(text) {
    const frame = encodeFrame(OPCODES.TEXT, text);
    for (const socket of browsers) {
      if (!socket.writableEnded) socket.write(frame);
    }
  }

  // -- lifecycle

  function listenOn(portToTry) {
    return new Promise((resolve, reject) => {
      const onError = error => {
        server.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        server.off('error', onError);
        resolve();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(portToTry, bindHost);
    });
  }

  async function listenWithRetry(firstPort) {
    try {
      await listenOn(firstPort);
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
      await listenOn(0);
    }
  }

  function checkLifecycle() {
    if (ownerPid && !processIsAlive(ownerPid)) {
      stop('owner process exited');
    } else if (Date.now() - lastActiveAt > idleTimeoutMs) {
      stop('idle timeout');
    }
  }

  async function start() {
    // Checked first, so a bad port rejects before anything is watched.
    const firstPort = requestedPort();
    for (const screen of listScreens()) seenScreens.add(screen.name);
    if (!hasStartupDashboardFlag) {
      watcher = fs.watch(contentDir, onWatchEvent);
      // A vanished content directory should not crash the server.
      watcher.on('error', () => {});
    }

    try {
      await listenWithRetry(firstPort);
    } catch (error) {
      watcher?.close();
      throw error;
    }

    port = server.address().port;
    cookieName = `upshot-preview-key-${port}`;
    previewUrl = `http://${bracketForUrl(displayHost)}:${port}/?key=${token}`;
    writePrivateFile(portFile, `${port}\n`);
    writePrivateFile(tokenFile, `${token}\n`);

    const info = {
      type: 'server-started',
      port,
      host: bindHost,
      url_host: displayHost,
      url: previewUrl,
      screen_dir: contentDir,
      state_dir: stateDir,
      session_dir: sessionDir,
      idle_timeout_ms: idleTimeoutMs,
      upshot_version: upshotVersion,
      build_hash: buildHash
    };
    writePrivateFile(infoFile, `${JSON.stringify(info)}\n`);
    emitLine(info);

    if (seenScreens.size > 0) openBrowserOnce();
    lifecycleTimer = setInterval(checkLifecycle, lifecycleCheckMs);
    lifecycleTimer.unref();
    return info;
  }

  function stop(reason) {
    if (stopping) return stopping;
    emitLine({ type: 'server-stopped', reason });
    fs.rmSync(infoFile, { force: true });
    writePrivateFile(stoppedFile, `${JSON.stringify({ reason, timestamp: Date.now() })}\n`);
    if (watcher) watcher.close();
    clearInterval(lifecycleTimer);
    for (const timer of settleTimers.values()) clearTimeout(timer);
    settleTimers.clear();
    for (const socket of browsers) socket.destroy();
    browsers.clear();

    stopping = new Promise(resolve => {
      server.close(() => {
        if (options.exitOnStop) process.exit(0);
        resolve();
      });
      server.closeAllConnections();
    });
    return stopping;
  }

  return { start, stop, server, sessionDir, contentDir, stateDir };
}

// ---- Program entry ---------------------------------------------------------

function numberFromEnv(text) {
  return text === undefined || text === '' ? undefined : Number(text);
}

function runFromEnvironment(env) {
  if (!env.UPSHOT_PREVIEW_SESSION_DIR) {
    process.stderr.write('UPSHOT_PREVIEW_SESSION_DIR is required\n');
    process.exit(2);
  }
  let preview;
  try {
    preview = createPreviewServer({
      sessionDir: env.UPSHOT_PREVIEW_SESSION_DIR,
      host: env.UPSHOT_PREVIEW_HOST || undefined,
      urlHost: env.UPSHOT_PREVIEW_URL_HOST || undefined,
      port: numberFromEnv(env.UPSHOT_PREVIEW_PORT),
      token: env.UPSHOT_PREVIEW_TOKEN || undefined,
      ownerPid: numberFromEnv(env.UPSHOT_PREVIEW_OWNER_PID),
      idleTimeoutMs: numberFromEnv(env.UPSHOT_PREVIEW_IDLE_TIMEOUT_MS),
      lifecycleCheckMs: numberFromEnv(env.UPSHOT_PREVIEW_LIFECYCLE_CHECK_MS),
      openBrowser: env.UPSHOT_PREVIEW_OPEN === '1',
      exitOnStop: true
    });
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(2);
  }
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => preview.stop(signal));
  preview.start().catch(error => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
}

if (require.main === module) runFromEnvironment(process.env);

module.exports = {
  computeAcceptKey,
  encodeFrame,
  decodeFrame,
  browserLauncherForPlatform,
  createPreviewServer,
  isFullDocument,
  OPCODES,
  MAX_FRAME_PAYLOAD_BYTES
};
