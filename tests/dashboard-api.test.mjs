import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { saveCapacity } from '../tools/dashboard/capacity-store.mjs';
import { publishObservation } from '../tools/dashboard/observations.mjs';
import { openRegistry } from '../tools/dashboard/registry.mjs';
import { openLearningStore } from '../tools/routing/learning.mjs';
import { readRoutingPreferences } from '../tools/routing/preferences.mjs';
import { handleDashboardApiRequest } from '../tools/dashboard/api.mjs';

const require = createRequire(import.meta.url);
const { createPreviewServer } = require('../skills/upshot-plan/scripts/server.cjs');
const cli = fileURLToPath(new URL('../tools/upshot.mjs', import.meta.url));
const isPosix = process.platform !== 'win32';

function setupEnv(t) {
  const scratch = mkdtempSync(join(temporaryDirectory(), 'upshot-dash-api-'));
  const cleanups = [];
  t.after(async () => {
    for (const fn of cleanups.reverse()) await fn();
    rmSync(scratch, { recursive: true, force: true });
  });
  const onCleanup = fn => cleanups.push(fn);
  const home = join(scratch, 'home');
  mkdirSync(home, { mode: 0o700 });
  const canonicalHome = realpathSync.native(home);
  const env = { ...process.env, HOME: canonicalHome, USERPROFILE: canonicalHome };

  function runCli(...args) {
    const result = spawnSync(process.execPath, [cli, 'dashboard', ...args], {
      cwd: scratch, env, encoding: 'utf8',
    });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  function cliJson(...args) {
    const res = runCli(...args);
    assert.equal(res.code, 0, res.stderr);
    return JSON.parse(res.stdout);
  }

  function createProject(name) {
    const root = join(scratch, name);
    cpSync(new URL('./fixtures/slice-browser/', import.meta.url), root, { recursive: true });
    execFileSync('git', ['init', '-q', root]);
    return realpathSync.native(root);
  }

  const registry = openRegistry(canonicalHome);
  return { scratch, home: canonicalHome, env, runCli, cliJson, createProject, registry, onCleanup };
}

function httpRequest(info, reqPath, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const host = info.host === '::1' ? '::1' : info.host;
    const req = http.request({
      host,
      port: info.port,
      path: reqPath,
      method,
      headers,
      agent: false,
      timeout: 5000,
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          // non-JSON response
        }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('timeout', () => req.destroy(new Error('request timed out')));
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function rawSocketRequest(info, rawHttp) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(info.port, info.host);
    let data = '';
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('raw socket timed out'));
    }, 5000);
    socket.on('connect', () => socket.write(rawHttp));
    socket.on('data', chunk => { data += chunk.toString('utf8'); });
    socket.on('end', () => {
      clearTimeout(timer);
      const sep = data.indexOf('\r\n\r\n');
      const head = sep >= 0 ? data.slice(0, sep) : data;
      const body = sep >= 0 ? data.slice(sep + 4) : '';
      const statusMatch = head.match(/^HTTP\/1\.\d\s+(\d+)/);
      resolve({ status: statusMatch ? Number(statusMatch[1]) : 0, head, body });
    });
    socket.on('error', err => { clearTimeout(timer); reject(err); });
  });
}

async function authenticate(info) {
  const key = new URL(info.url).searchParams.get('key');
  const boot = await httpRequest(info, `/?key=${encodeURIComponent(key)}`);
  assert.equal(boot.status, 200);
  const cookie = boot.headers['set-cookie'][0].split(';')[0];
  const page = await httpRequest(info, '/', { headers: { Cookie: cookie } });
  assert.equal(page.status, 200);
  const metaMatch = page.text.match(/<meta\s+name="upshot-csrf"\s+content="([a-f0-9]{64})">/);
  return { key, cookie, boot, page, csrf: metaMatch ? metaMatch[1] : null };
}

function originOf(info) {
  const host = info.url_host.includes(':') && !info.url_host.startsWith('[')
    ? `[${info.url_host}]` : info.url_host;
  return `http://${host}:${info.port}`;
}

function hostOf(info) {
  const host = info.url_host.includes(':') && !info.url_host.startsWith('[')
    ? `[${info.url_host}]` : info.url_host;
  return `${host}:${info.port}`;
}

function apiPostHeaders(info, cookie, csrf, extra = {}) {
  return {
    Cookie: cookie,
    Host: hostOf(info),
    Origin: originOf(info),
    'Sec-Fetch-Site': 'same-origin',
    'X-Upshot-CSRF': csrf,
    'Content-Type': 'application/json',
    ...extra,
  };
}

test('loopback enforcement, strict CSP, nonce bootstrap, external boot script, and live --synthetic flag flip', async (t) => {
  const { home, cliJson, createProject, scratch, onCleanup } = setupEnv(t);
  const atlasRoot = createProject('atlas');
  cliJson('register', atlasRoot, '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');

  // Staged HTML has no inline <style> and no executable inline <script>; work-boot.js is staged.
  const stagedHtml = readFileSync(join(sessionDir, 'content', 'dashboard.html'), 'utf8');
  assert.doesNotMatch(stagedHtml, /<style\b/i);
  assert.match(stagedHtml, /<script type="module" src="\/files\/work-boot\.js"><\/script>/);
  assert.equal(existsSync(join(sessionDir, 'content', 'work-boot.js')), true);
  assert.equal(readFileSync(join(sessionDir, 'state', 'dashboard-api'), 'utf8').trim(), '1');

  // Non-loopback bind or urlHost refused when dashboard-api or dashboard-read-only exists.
  assert.throws(() => createPreviewServer({ sessionDir, host: '0.0.0.0', home }), /loopback/i);
  assert.throws(() => createPreviewServer({ sessionDir, host: '127.0.0.1', urlHost: 'preview.example', home }), /loopback/i);

  // Also refused when ONLY dashboard-api flag exists (no dashboard-read-only).
  const apiOnlySession = join(scratch, 'api-only');
  mkdirSync(join(apiOnlySession, 'state'), { recursive: true });
  writeFileSync(join(apiOnlySession, 'state', 'dashboard-api'), '1');
  assert.throws(() => createPreviewServer({ sessionDir: apiOnlySession, host: '0.0.0.0', home }), /loopback/i);

  const preview = createPreviewServer({ sessionDir, home });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));

  const { key, cookie, boot, page, csrf } = await authenticate(info);
  assert.ok(csrf, 'expected upshot-csrf meta tag on live dashboard');
  assert.notEqual(csrf, key, 'CSRF token must be distinct from session key');

  // Bootstrap page uses per-response nonce CSP.
  const bootCsp = boot.headers['content-security-policy'];
  const nonceMatch = bootCsp.match(/script-src 'nonce-([^']+)'/);
  assert.ok(nonceMatch, `expected nonce CSP on bootstrapPage, got: ${bootCsp}`);
  assert.ok(boot.text.includes(`<script nonce="${nonceMatch[1]}">`));
  const boot2 = await httpRequest(info, `/?key=${encodeURIComponent(key)}`);
  const nonce2 = boot2.headers['content-security-policy'].match(/script-src 'nonce-([^']+)'/)?.[1];
  assert.ok(nonce2 && nonce2 !== nonceMatch[1], 'bootstrap nonce must be unique per response');

  // API-enabled GET / uses strict zero-unsafe-inline CSP.
  const pageCsp = page.headers['content-security-policy'];
  assert.equal(
    pageCsp,
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );

  // work-boot.js is served under /files/work-boot.js.
  const bootAsset = await httpRequest(info, '/files/work-boot.js', { headers: { Cookie: cookie } });
  assert.equal(bootAsset.status, 200);
  assert.match(bootAsset.text, /mountWorkView/);

  // GET /api/snapshot returns live snapshot + X-Upshot-CSRF header.
  const snap = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info), 'Sec-Fetch-Site': 'same-origin' },
  });
  assert.equal(snap.status, 200);
  assert.equal(snap.headers['x-upshot-csrf'], csrf);
  assert.equal(snap.json.projects.length, 1);
  assert.ok(snap.json.insights);
  assert.ok(snap.json.uiPrefs);

  // Live flag flip: re-staging with --synthetic over the RUNNING server immediately disables /api/* and CSRF meta.
  cliJson('snapshot', '--synthetic', '--stage');
  assert.equal(existsSync(join(sessionDir, 'state', 'dashboard-api')), false);

  const synthPage = await httpRequest(info, '/', { headers: { Cookie: cookie } });
  assert.equal(synthPage.status, 200);
  assert.doesNotMatch(synthPage.text, /upshot-csrf/);

  const synthApi = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(synthApi.status, 404);
  assert.match(synthApi.headers['content-type'], /^application\/json/i);
  assert.ok(synthApi.json?.error);

  const synthPost = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'ui-prefs', payload: { defaultView: 'board' }, expectedRevision: null }),
  });
  assert.equal(synthPost.status, 404);
  assert.match(synthPost.headers['content-type'], /^application\/json/i);

  // Hardlinked state/dashboard-api flag must NOT re-enable /api/*.
  const extFlag = join(scratch, 'ext-flag');
  writeFileSync(extFlag, '1');
  linkSync(extFlag, join(sessionDir, 'state', 'dashboard-api'));
  const linkedApi = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(linkedApi.status, 404);
});

test('API security matrix: cookie-only CSRF, ?key=, Host, Origin, IPv6, Sec-Fetch-Site, 415, 413, 405, store check', async (t) => {
  const { home, cliJson, createProject, scratch, onCleanup } = setupEnv(t);
  const atlasRoot = createProject('atlas');
  cliJson('register', atlasRoot, '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');

  const preview = createPreviewServer({ sessionDir, home });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));

  const { key, cookie, csrf } = await authenticate(info);
  const validBody = JSON.stringify({ target: 'ui-prefs', payload: { defaultView: 'board' }, expectedRevision: null });

  // Unauthenticated /api/* returns 403 JSON, NEVER HTML KEY_REQUIRED_PAGE.
  const noAuth = await httpRequest(info, '/api/snapshot', { headers: { Host: hostOf(info) } });
  assert.equal(noAuth.status, 403);
  assert.match(noAuth.headers['content-type'], /^application\/json/i);
  assert.doesNotMatch(noAuth.text, /<html/i);

  // ?key= auth is rejected on /api/* both without and with valid cookie.
  const keyOnly = await httpRequest(info, `/api/snapshot?key=${encodeURIComponent(key)}`, {
    headers: { Host: hostOf(info) },
  });
  assert.equal(keyOnly.status, 403);
  assert.match(keyOnly.headers['content-type'], /^application\/json/i);

  const keyWithCookie = await httpRequest(info, `/api/snapshot?key=${encodeURIComponent(key)}`, {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(keyWithCookie.status, 403);

  // Host validation: DNS-rebinding, trailing dot localhost., wrong port, duplicate Host.
  for (const badHost of ['evil.example:' + info.port, `localhost.:${info.port}`, 'localhost:9999', 'localhost']) {
    const res = await httpRequest(info, '/api/snapshot', {
      headers: { Cookie: cookie, Host: badHost },
    });
    assert.equal(res.status, 403, `expected 403 for Host=${badHost}`);
    assert.match(res.headers['content-type'], /^application\/json/i);
  }
  // Case-insensitive Host accepted.
  const upperHost = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: `LOCALHOST:${info.port}` },
  });
  assert.equal(upperHost.status, 200);

  // Duplicate Host header rejected via raw socket.
  const dupHost = await rawSocketRequest(
    info,
    `GET /api/snapshot HTTP/1.1\r\nHost: localhost:${info.port}\r\nHost: evil.example:${info.port}\r\nCookie: ${cookie}\r\nConnection: close\r\n\r\n`,
  );
  assert.equal(dupHost.status, 403);

  // Origin checks on GET /api/snapshot: missing allowed, exact match allowed, mismatched rejected.
  const badGetOrigin = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info), Origin: `http://evil.example:${info.port}` },
  });
  assert.equal(badGetOrigin.status, 403);
  const wrongPortGetOrigin = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info), Origin: 'http://localhost:9999' },
  });
  assert.equal(wrongPortGetOrigin.status, 403);
  const goodGetOrigin = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info), Origin: originOf(info) },
  });
  assert.equal(goodGetOrigin.status, 200);

  // Origin checks on POST /api/*: missing, null, wrong port, wrong host, trailing dot -> 403.
  const noOriginHeaders = apiPostHeaders(info, cookie, csrf);
  delete noOriginHeaders.Origin;
  assert.equal((await httpRequest(info, '/api/settings', { method: 'POST', headers: noOriginHeaders, body: validBody })).status, 403);

  for (const badOrigin of ['null', 'http://localhost:9999', `http://evil.example:${info.port}`, `http://localhost.:${info.port}`, `https://localhost:${info.port}`]) {
    const res = await httpRequest(info, '/api/settings', {
      method: 'POST',
      headers: apiPostHeaders(info, cookie, csrf, { Origin: badOrigin }),
      body: validBody,
    });
    assert.equal(res.status, 403, `expected 403 for Origin=${badOrigin}`);
  }

  // Sec-Fetch-Site checks.
  for (const badSite of ['cross-site', 'same-site']) {
    const getRes = await httpRequest(info, '/api/snapshot', {
      headers: { Cookie: cookie, Host: hostOf(info), 'Sec-Fetch-Site': badSite },
    });
    assert.equal(getRes.status, 403, `GET should reject Sec-Fetch-Site=${badSite}`);
  }
  const getNone = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info), 'Sec-Fetch-Site': 'none' },
  });
  assert.equal(getNone.status, 200);

  for (const badSite of ['cross-site', 'same-site', 'none']) {
    const postRes = await httpRequest(info, '/api/settings', {
      method: 'POST',
      headers: apiPostHeaders(info, cookie, csrf, { 'Sec-Fetch-Site': badSite }),
      body: validBody,
    });
    assert.equal(postRes.status, 403, `POST should reject Sec-Fetch-Site=${badSite}`);
  }

  // Cookie-only CSRF rejection (missing, wrong, or using session key).
  const noCsrf = apiPostHeaders(info, cookie, csrf);
  delete noCsrf['X-Upshot-CSRF'];
  assert.equal((await httpRequest(info, '/api/settings', { method: 'POST', headers: noCsrf, body: validBody })).status, 403);
  assert.equal((await httpRequest(info, '/api/settings', {
    method: 'POST', headers: apiPostHeaders(info, cookie, '0'.repeat(64)), body: validBody,
  })).status, 403);
  assert.equal((await httpRequest(info, '/api/settings', {
    method: 'POST', headers: apiPostHeaders(info, cookie, key), body: validBody,
  })).status, 403);

  // 415 Content-Type checks (accepting application/json and application/json; charset=utf-8).
  for (const badType of ['text/plain', 'application/x-www-form-urlencoded', 'application/json; charset=latin1']) {
    const res = await httpRequest(info, '/api/settings', {
      method: 'POST',
      headers: apiPostHeaders(info, cookie, csrf, { 'Content-Type': badType }),
      body: validBody,
    });
    assert.equal(res.status, 415, `expected 415 for Content-Type=${badType}`);
  }
  const missingCt = apiPostHeaders(info, cookie, csrf);
  delete missingCt['Content-Type'];
  assert.equal((await httpRequest(info, '/api/settings', { method: 'POST', headers: missingCt, body: validBody })).status, 415);

  const charsetUtf8 = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf, { 'Content-Type': 'Application/JSON; Charset=UTF-8' }),
    body: JSON.stringify({ target: 'routing', action: 'validate', payload: { version: 1, strategy: 'balanced' } }),
  });
  assert.equal(charsetUtf8.status, 200);

  // 413 body cap (> 64 KiB) with explicit Content-Length AND chunked streaming.
  const oversized = JSON.stringify({ target: 'routing', action: 'validate', payload: { version: 1, pad: 'x'.repeat(66_000) } });
  const bigRes = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: oversized,
  });
  assert.equal(bigRes.status, 413);
  assert.match(bigRes.headers['content-type'], /^application\/json/i);

  const chunkedBig = await new Promise((resolve, reject) => {
    const req = http.request({
      host: info.host,
      port: info.port,
      path: '/api/settings',
      method: 'POST',
      headers: apiPostHeaders(info, cookie, csrf, { 'Transfer-Encoding': 'chunked' }),
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.write('{"target":"routing","payload":"');
    req.write('a'.repeat(40_000));
    req.write('b'.repeat(40_000));
    req.end('"}');
  });
  assert.equal(chunkedBig.status, 413);

  // 405 wrong method and 404 unknown route.
  assert.equal((await httpRequest(info, '/api/settings', {
    method: 'GET', headers: { Cookie: cookie, Host: hostOf(info) },
  })).status, 405);
  assert.equal((await httpRequest(info, '/api/snapshot', {
    method: 'POST', headers: apiPostHeaders(info, cookie, csrf), body: '{}',
  })).status, 405);
  assert.equal((await httpRequest(info, '/api/unknown', {
    method: 'GET', headers: { Cookie: cookie, Host: hostOf(info) },
  })).status, 404);

  // Store verification: sessionDir outside home/.upshot-dashboard is refused with 403 JSON.
  const rogueSession = join(scratch, 'rogue-store', 'preview');
  mkdirSync(join(rogueSession, 'state'), { recursive: true });
  mkdirSync(join(rogueSession, 'content'), { recursive: true });
  writeFileSync(join(rogueSession, 'state', 'dashboard-read-only'), '1');
  writeFileSync(join(rogueSession, 'state', 'dashboard-api'), '1');
  writeFileSync(join(rogueSession, 'content', 'dashboard.html'), '<!doctype html><body>Rogue</body>');
  const roguePreview = createPreviewServer({ sessionDir: rogueSession, home });
  const rogueInfo = await roguePreview.start();
  onCleanup(() => roguePreview.stop('test complete'));
  const rogueAuth = await authenticate(rogueInfo);
  const rogueSnap = await httpRequest(rogueInfo, '/api/snapshot', {
    headers: { Cookie: rogueAuth.cookie, Host: hostOf(rogueInfo) },
  });
  assert.equal(rogueSnap.status, 403);
  assert.match(rogueSnap.headers['content-type'], /^application\/json/i);
  assert.equal(rogueSnap.text.includes(scratch), false, 'error must not leak local filesystem paths');

  // IPv6 [::1] Host and Origin enforcement.
  let ipv6Preview;
  try {
    ipv6Preview = createPreviewServer({ sessionDir, host: '::1', urlHost: '::1', home });
    const v6Info = await ipv6Preview.start();
    onCleanup(() => ipv6Preview.stop('test complete'));
    const v6Auth = await authenticate(v6Info);
    assert.ok(v6Auth.csrf);
    const v6Ok = await httpRequest(v6Info, '/api/settings', {
      method: 'POST',
      headers: {
        Cookie: v6Auth.cookie,
        Host: `[::1]:${v6Info.port}`,
        Origin: `http://[::1]:${v6Info.port}`,
        'Sec-Fetch-Site': 'same-origin',
        'X-Upshot-CSRF': v6Auth.csrf,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ target: 'routing', action: 'validate', payload: { version: 1, strategy: 'quality' } }),
    });
    assert.equal(v6Ok.status, 200);
    const v6BadOrigin = await httpRequest(v6Info, '/api/settings', {
      method: 'POST',
      headers: {
        Cookie: v6Auth.cookie,
        Host: `[::1]:${v6Info.port}`,
        Origin: `http://127.0.0.1:${v6Info.port}`,
        'Sec-Fetch-Site': 'same-origin',
        'X-Upshot-CSRF': v6Auth.csrf,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ target: 'routing', action: 'validate', payload: { version: 1, strategy: 'quality' } }),
    });
    assert.equal(v6BadOrigin.status, 403);
  } catch (err) {
    if (err?.code !== 'EADDRNOTAVAIL' && err?.code !== 'EAFNOSUPPORT') throw err;
  }
});

test('POST /api/settings validates, saves with version:1 round-trip, detects 409 conflicts, rejects symlinks/hardlinks and project paths, and handles 503', async (t) => {
  const { home, cliJson, createProject, scratch, onCleanup } = setupEnv(t);
  const atlasRoot = createProject('atlas');
  const planFile = join(atlasRoot, 'docs', 'plans.md');
  const projectPrefsFile = join(atlasRoot, '.upshot-routing.json');
  writeFileSync(projectPrefsFile, JSON.stringify({ version: 1, allow: [{ host: 'codex' }] }) + '\n');
  const planBefore = readFileSync(planFile);
  const projectPrefsBefore = readFileSync(projectPrefsFile);

  cliJson('register', atlasRoot, '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');

  const preview = createPreviewServer({ sessionDir, home });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));
  const { cookie, csrf } = await authenticate(info);

  // Reject project scope or filesystem path parameters.
  const badScope = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'routing', action: 'save', scope: 'project', payload: { version: 1 }, expectedRevision: null }),
  });
  assert.equal(badScope.status, 400);

  const badPath = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'routing', action: 'save', path: projectPrefsFile, payload: { version: 1 }, expectedRevision: null }),
  });
  assert.equal(badPath.status, 400);

  // Validate dry-run does not write to disk.
  const payload = {
    version: 1,
    strategy: 'conserve',
    limits: { allowMetered: false, maxCost: { amount: 4, currency: 'USD' } },
    override: { strategy: 'quality', expiresAt: '2027-01-15T12:00:00Z' },
  };
  const valRes = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'routing', action: 'validate', payload }),
  });
  assert.equal(valRes.status, 200);
  assert.equal(valRes.json.valid, true);
  assert.equal(existsSync(join(home, '.upshot-routing', 'preferences.json')), false);

  // Save personal routing preferences with expectedRevision: null.
  const saveRes = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'routing', action: 'save', payload, expectedRevision: null }),
  });
  assert.equal(saveRes.status, 200);
  assert.match(saveRes.json.revision, /^[a-f0-9]{64}$/);
  const prefsPath = join(home, '.upshot-routing', 'preferences.json');
  if (isPosix) {
    assert.equal(lstatSync(prefsPath).mode & 0o077, 0);
    assert.equal(lstatSync(join(home, '.upshot-routing')).mode & 0o077, 0);
  }

  // Subsequent readRoutingPreferences() call succeeds and preserves version: 1 + ISO expiresAt.
  const loaded = readRoutingPreferences({ home, projectRoot: atlasRoot });
  assert.equal(loaded.personal.strategy, 'conserve');
  assert.equal(loaded.personal.limits.allowMetered, false);
  assert.equal(loaded.personal.override.strategy, 'quality');
  assert.equal(loaded.personal.override.expiresAt, Date.parse('2027-01-15T12:00:00Z'));

  // External edit on disk triggers 409 Conflict with currentRevision.
  const externalRaw = JSON.stringify({ version: 1, strategy: 'utilize' }, null, 2) + '\n';
  writeFileSync(prefsPath, externalRaw);
  const externalRev = createHash('sha256').update(Buffer.from(externalRaw, 'utf8')).digest('hex');

  // Invalid preference rejected with 400 without modifying disk.
  const invalidPref = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({
      target: 'routing', action: 'save',
      payload: { version: 1, strategy: 'not-a-strategy' },
      expectedRevision: externalRev,
    }),
  });
  assert.equal(invalidPref.status, 400);
  assert.equal(readFileSync(prefsPath, 'utf8'), externalRaw);

  const conflictRes = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'routing', action: 'save', payload, expectedRevision: saveRes.json.revision }),
  });
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.json.currentRevision, externalRev);

  // Concurrent in-process writes serialize: exactly one succeeds (200) and the second gets 409.
  const [raceA, raceB] = await Promise.all([
    httpRequest(info, '/api/settings', {
      method: 'POST',
      headers: apiPostHeaders(info, cookie, csrf),
      body: JSON.stringify({ target: 'routing', action: 'save', payload: { version: 1, strategy: 'balanced' }, expectedRevision: externalRev }),
    }),
    httpRequest(info, '/api/settings', {
      method: 'POST',
      headers: apiPostHeaders(info, cookie, csrf),
      body: JSON.stringify({ target: 'routing', action: 'save', payload: { version: 1, strategy: 'quality' }, expectedRevision: externalRev }),
    }),
  ]);
  assert.deepEqual([raceA.status, raceB.status].sort((a, b) => a - b), [200, 409]);
  const currentRevAfterRace = raceA.status === 200 ? raceA.json.revision : raceB.json.revision;
  const externalRevAfterRace = createHash('sha256').update(readFileSync(prefsPath)).digest('hex');
  assert.equal(currentRevAfterRace, externalRevAfterRace);
  // Restore externalRaw for the hardlink & clear checks below.
  writeFileSync(prefsPath, externalRaw);

  // Hardlink rejection on personal preferences file.
  const hardlinkTarget = join(scratch, 'prefs-hardlink.json');
  linkSync(prefsPath, hardlinkTarget);
  const hardlinkRes = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'routing', action: 'save', payload, expectedRevision: externalRev }),
  });
  assert.equal(hardlinkRes.status, 403);
  assert.equal(hardlinkRes.text.includes(home), false);
  assert.equal(readFileSync(hardlinkTarget, 'utf8'), externalRaw);
  rmSync(hardlinkTarget);

  // Clear personal preferences with matching revision.
  const clearRes = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'routing', action: 'clear', expectedRevision: externalRev }),
  });
  assert.equal(clearRes.status, 200);
  assert.equal(clearRes.json.revision, null);
  assert.equal(existsSync(prefsPath), false);

  // Symlink directory rejection for ~/.upshot-routing (when supported).
  const extDir = join(scratch, 'ext-routing-dir');
  mkdirSync(extDir);
  rmSync(join(home, '.upshot-routing'), { recursive: true, force: true });
  let dirSymlinked = false;
  try {
    symlinkSync(extDir, join(home, '.upshot-routing'), 'junction');
    dirSymlinked = true;
  } catch {
    // Platform without symlink privilege
  }
  if (dirSymlinked) {
    const symDirRes = await httpRequest(info, '/api/settings', {
      method: 'POST',
      headers: apiPostHeaders(info, cookie, csrf),
      body: JSON.stringify({ target: 'routing', action: 'save', payload, expectedRevision: null }),
    });
    assert.equal(symDirRes.status, 403);
    assert.equal(existsSync(join(extDir, 'preferences.json')), false);
    rmSync(join(home, '.upshot-routing'), { recursive: true, force: true });
  }

  // UI preferences save + 409 conflict + hardlink rejection.
  const uiSave = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({
      target: 'ui-prefs',
      payload: { refreshIntervalSec: 30, timeZoneMode: 'utc', defaultOpenOnly: false, defaultView: 'timeline' },
      expectedRevision: null,
    }),
  });
  assert.equal(uiSave.status, 200);
  assert.equal(uiSave.json.prefs.refreshIntervalSec, 30);
  assert.match(uiSave.json.revision, /^[a-f0-9]{64}$/);

  const uiConflict = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({
      target: 'ui-prefs',
      payload: { refreshIntervalSec: 300 },
      expectedRevision: '0'.repeat(64),
    }),
  });
  assert.equal(uiConflict.status, 409);
  assert.equal(uiConflict.json.currentRevision, uiSave.json.revision);

  const uiHardlink = join(scratch, 'ui-hardlink.json');
  linkSync(join(home, '.upshot-dashboard', 'ui-prefs.json'), uiHardlink);
  const uiLinkRes = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ target: 'ui-prefs', payload: { defaultView: 'board' }, expectedRevision: uiSave.json.revision }),
  });
  assert.equal(uiLinkRes.status, 403);
  rmSync(uiHardlink);

  // 503 sandbox read-only error path (both via real POSIX permissions and cross-platform EROFS injection).
  if (isPosix) {
    const roDir = join(home, '.upshot-routing');
    mkdirSync(roDir, { recursive: true, mode: 0o700 });
    chmodSync(roDir, 0o500);
    t.after(() => { try { chmodSync(roDir, 0o700); } catch {} });
    const roRes = await httpRequest(info, '/api/settings', {
      method: 'POST',
      headers: apiPostHeaders(info, cookie, csrf),
      body: JSON.stringify({ target: 'routing', action: 'save', payload, expectedRevision: null }),
    });
    assert.equal(roRes.status, 503);
    assert.equal(roRes.json.code, 'READ_ONLY_STORAGE');
    assert.equal(roRes.text.includes(home), false);
    chmodSync(roDir, 0o700);
  }
  const erofsRes = await handleDashboardApiRequest({
    method: 'POST',
    pathname: '/api/settings',
    searchParams: new URLSearchParams(),
    body: { target: 'routing', action: 'save', payload, expectedRevision: null },
    sessionDir,
    home,
    writeFileImpl: () => {
      const err = new Error('EROFS: read-only file system');
      err.code = 'EROFS';
      throw err;
    },
  });
  assert.equal(erofsRes.status, 503);
  assert.equal(erofsRes.body.code, 'READ_ONLY_STORAGE');
  assert.equal(JSON.stringify(erofsRes.body).includes(home), false);

  // Tracked repository files are completely untouched.
  assert.deepEqual(readFileSync(planFile), planBefore);
  assert.deepEqual(readFileSync(projectPrefsFile), projectPrefsBefore);
});

test('POST /api/learning and POST /api/capacity enforce closed allowlists and update live /api/snapshot', async (t) => {
  const { home, cliJson, createProject, onCleanup } = setupEnv(t);
  const atlasRoot = createProject('atlas');
  const atlas = cliJson('register', atlasRoot, '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');

  const preview = createPreviewServer({ sessionDir, home });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));
  const { cookie, csrf } = await authenticate(info);

  // Learning: set-enabled -> true, record outcomes, forget-project, reset (requires confirm: true).
  assert.equal((await httpRequest(info, '/api/learning', {
    method: 'POST', headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ action: 'set-enabled', enabled: 'yes' }),
  })).status, 400);

  const enableRes = await httpRequest(info, '/api/learning', {
    method: 'POST', headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ action: 'set-enabled', enabled: true }),
  });
  assert.equal(enableRes.status, 200);
  assert.equal(enableRes.json.enabled, true);

  const lstore = openLearningStore(home);
  lstore.record({
    projectId: 'proj-one', taskId: 't1', role: 'worker', taskClass: 'implementation',
    difficulty: 'routine', modelRevision: 'openai:gpt-demo', result: 'accepted', attempts: 1, rework: 0,
  });
  lstore.record({
    projectId: 'proj-two', taskId: 't2', role: 'worker', taskClass: 'implementation',
    difficulty: 'routine', modelRevision: 'openai:gpt-demo', result: 'accepted', attempts: 1, rework: 0,
  });

  const forgetRes = await httpRequest(info, '/api/learning', {
    method: 'POST', headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ action: 'forget-project', projectId: 'proj-one' }),
  });
  assert.equal(forgetRes.status, 200);
  assert.equal(forgetRes.json.deleted, 1);

  // Reset without confirm: true -> 400.
  assert.equal((await httpRequest(info, '/api/learning', {
    method: 'POST', headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ action: 'reset', confirm: false }),
  })).status, 400);

  const resetRes = await httpRequest(info, '/api/learning', {
    method: 'POST', headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ action: 'reset', confirm: true }),
  });
  assert.equal(resetRes.status, 200);
  assert.equal(resetRes.json.deleted, 1);

  assert.equal((await httpRequest(info, '/api/learning', {
    method: 'POST', headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ action: 'drop-table' }),
  })).status, 400);

  // Capacity: save manual reading, verify in GET /api/snapshot, then clear.
  const now = Date.now();
  const capSave = await httpRequest(info, '/api/capacity', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({
      action: 'save',
      provider: 'manual',
      reading: {
        version: 1,
        poolId: 'claude-subscription:acct-a',
        source: 'user',
        observedAt: now - 1000,
        windows: [{ window: 'five_hour', remaining: 72, resetsAt: now + 3600_000 }],
      },
    }),
  });
  assert.equal(capSave.status, 200);
  assert.equal(capSave.json.record.scope, 'acct-a');

  // Invalid window rejected.
  assert.equal((await httpRequest(info, '/api/capacity', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({
      action: 'save',
      provider: 'manual',
      reading: {
        version: 1,
        poolId: 'claude-subscription:acct-a',
        observedAt: now - 1000,
        windows: [{ window: '300 min', remaining: 50 }],
      },
    }),
  })).status, 400);

  // Query ?project=<id> succeeds for registered project and returns 400 for invalid id.
  const projSnap = await httpRequest(info, `/api/snapshot?project=${encodeURIComponent(atlas.id)}`, {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(projSnap.status, 200);
  assert.equal(projSnap.json.projectId, atlas.id);
  assert.ok(projSnap.json.pools.some(p => p.groupId === 'claude-subscription:acct-a' && p.remaining === 72));

  const badProjSnap = await httpRequest(info, '/api/snapshot?project=unregistered-id', {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(badProjSnap.status, 400);

  const capClear = await httpRequest(info, '/api/capacity', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({ action: 'clear', provider: 'manual', scope: 'acct-a' }),
  });
  assert.equal(capClear.status, 200);
  assert.equal(capClear.json.cleared, 1);

  const afterClear = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(afterClear.status, 200);
  assert.equal(afterClear.json.pools.some(p => p.groupId === 'claude-subscription:acct-a'), false);
});

test('staging writes sanitized overlay-evidence.json, GET /api/snapshot retains it (<1h) while letting newer store observations win', async (t) => {
  const { home, cliJson, createProject, registry, scratch, onCleanup } = setupEnv(t);
  const atlasRoot = createProject('atlas');
  const atlas = cliJson('register', atlasRoot, '--name', 'Atlas');
  const now = Date.now();
  const resetSec = Math.floor(now / 1000) + 7200;

  // Persist a Claude reading (should survive) and a Codex reading (should be replaced by Codex overlay).
  saveCapacity(registry.store, 'claude', {
    version: 1, subscription: 'acct-a', source: 'telemetry', observedAt: now - 5000,
    rateLimits: { five_hour: { used_percentage: 20, resets_at: resetSec } },
  }, now);
  saveCapacity(registry.store, 'codex', {
    version: 1, subscription: 'demo', observedAt: now - 5000,
    result: { rateLimitsByLimitId: { codex: { limitId: 'codex', primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: resetSec } } } },
  }, now);

  // Stage with --observations containing both overlay observations and overlay Codex capacity + secret fields.
  const obsFile = join(scratch, 't3-overlay.json');
  writeFileSync(obsFile, JSON.stringify({
    version: 1,
    projects: [
      {
        id: atlas.id,
        observedAt: now - 2000,
        assignments: [{
          id: 'task-1', attemptId: 'att-1', state: 'started', modelId: 'Demo',
          observedAt: now - 2000, childHandle: 'secret-handle', prompt: 'secret-prompt',
        }],
      },
      {
        id: 'unregistered-neighbor',
        observedAt: now - 2000,
        assignments: [{ id: 't-n', attemptId: 'a-n', state: 'started', modelId: 'neighbor-secret' }],
      },
    ],
    capacity: {
      maxAgeMs: 3_600_000,
      pools: [{ id: 'codex-chatgpt:demo:codex', name: 'Codex ChatGPT', windows: ['300 min'] }],
      observations: [{
        poolId: 'codex-chatgpt:demo:codex', window: '300 min', source: 'telemetry',
        observedAt: now - 2000, remaining: 33, unit: '%', resetAt: now + 7200_000,
      }],
    },
    workspacePoolIds: ['codex-chatgpt:demo:codex'],
  }));

  const { sessionDir } = cliJson('snapshot', '--observations', obsFile, '--stage');
  const overlayPath = join(sessionDir, 'state', 'overlay-evidence.json');
  assert.equal(existsSync(overlayPath), true);
  if (isPosix) {
    assert.equal(lstatSync(overlayPath).mode & 0o077, 0);
  }
  const overlayText = readFileSync(overlayPath, 'utf8');
  assert.doesNotMatch(overlayText, /secret-handle|secret-prompt|neighbor-secret/);

  const preview = createPreviewServer({ sessionDir, home });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));
  const { cookie } = await authenticate(info);

  // First live poll retains overlay Codex (33%) replacing persisted Codex (90%), keeps persisted Claude (80%), and shows started task-1.
  const poll1 = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(poll1.status, 200);
  assert.equal(poll1.json.pools.find(p => p.groupId === 'codex-chatgpt:demo:codex')?.remaining, 33);
  assert.equal(poll1.json.pools.find(p => p.groupId === 'claude-subscription:acct-a')?.remaining, 80);
  assert.equal(poll1.json.projects[0].tasks[0].status, 'started');

  // Newer store publication for the same attempt wins over staging overlay!
  publishObservation(registry, {
    version: 1, projectId: atlas.id, runId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    observedAt: now,
    assignments: [{ id: 'task-1', attemptId: 'att-1', state: 'completed', modelId: 'Demo' }],
  }, now);
  const poll2 = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(poll2.status, 200);
  assert.equal(poll2.json.projects[0].tasks[0].status, 'completed');
  assert.equal(poll2.json.pools.find(p => p.groupId === 'codex-chatgpt:demo:codex')?.remaining, 33);

  // Expired overlay (>= 1h) is ignored, falling back to persisted Codex (90%).
  const expiredOverlay = JSON.parse(readFileSync(overlayPath, 'utf8'));
  expiredOverlay.observedAt = now - 3_600_000;
  writeFileSync(overlayPath, JSON.stringify(expiredOverlay));
  const poll3 = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(poll3.status, 200);
  assert.equal(poll3.json.pools.find(p => p.groupId === 'codex-chatgpt:demo:codex')?.remaining, 90);

  // Re-staging with --codex-capacity writes sanitized overlay without mutating ~/.upshot-dashboard/capacity/.
  const codexFile = join(scratch, 'codex-cap.json');
  writeFileSync(codexFile, JSON.stringify({
    version: 1,
    subscription: 'codex-only',
    observedAt: now - 1000,
    privateAccount: 'secret-acct-id',
    result: {
      rateLimitsByLimitId: {
        codex: { limitId: 'codex', primary: { usedPercent: 45, windowDurationMins: 300, resetsAt: resetSec } },
      },
    },
  }));
  cliJson('snapshot', '--codex-capacity', codexFile, '--stage');
  assert.equal(existsSync(overlayPath), true);
  assert.doesNotMatch(readFileSync(overlayPath, 'utf8'), /secret-acct-id/);
  const pollCodex = await httpRequest(info, '/api/snapshot', {
    headers: { Cookie: cookie, Host: hostOf(info) },
  });
  assert.equal(pollCodex.status, 200);
  assert.equal(pollCodex.json.pools.find(p => p.groupId === 'codex-chatgpt:codex-only:codex')?.remaining, 55);
  assert.equal(cliJson('capacity', 'list').some(r => r.scope === 'codex-only'), false);

  // Re-staging without overlay removes overlay-evidence.json.
  cliJson('snapshot', '--stage');
  assert.equal(existsSync(overlayPath), false);
});

test('background polls with X-Upshot-Poll: 1 do not reset the idle shutdown timer', { timeout: 10000 }, async (t) => {
  const { home, cliJson, createProject, onCleanup } = setupEnv(t);
  cliJson('register', createProject('atlas'), '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');

  const preview = createPreviewServer({
    sessionDir,
    home,
    idleTimeoutMs: 220,
    lifecycleCheckMs: 40,
  });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));
  const { cookie } = await authenticate(info);

  const stoppedFile = join(sessionDir, 'state', 'server-stopped');
  const start = Date.now();
  let polls = 0;
  while (Date.now() - start < 2000) {
    if (existsSync(stoppedFile)) break;
    try {
      const res = await httpRequest(info, '/api/snapshot', {
        headers: { Cookie: cookie, Host: hostOf(info), 'X-Upshot-Poll': '1' },
      });
      if (res.status === 200) polls += 1;
    } catch {
      // Server closed due to idle timeout
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 60));
  }
  assert.ok(polls >= 1, 'expected at least one background poll to succeed before idle shutdown');
  assert.equal(existsSync(stoppedFile), true, 'background polls must not prevent idle shutdown');
  const stopRecord = JSON.parse(readFileSync(stoppedFile, 'utf8'));
  assert.equal(stopRecord.reason, 'idle timeout');
});

test('interactive GET /api/snapshot without X-Upshot-Poll keeps the server alive past idleTimeoutMs', { timeout: 10000 }, async (t) => {
  const { home, cliJson, createProject, onCleanup } = setupEnv(t);
  cliJson('register', createProject('atlas'), '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');

  // The test owns the clock the idle shutdown reads, so a slow answer or a stalled runner adds no idle time.
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });

  const preview = createPreviewServer({
    sessionDir,
    home,
    idleTimeoutMs: 220,
    lifecycleCheckMs: 40,
  });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));
  const { cookie } = await authenticate(info);

  const stoppedFile = join(sessionDir, 'state', 'server-stopped');
  // Two 150 ms steps pass the 220 ms timeout, so each request has to restart it.
  for (let i = 0; i < 5; i += 1) {
    t.mock.timers.tick(150);
    const res = await httpRequest(info, '/api/snapshot', {
      headers: { Cookie: cookie, Host: hostOf(info) },
    });
    assert.equal(res.status, 200);
  }
  assert.equal(existsSync(stoppedFile), false, 'interactive requests must refresh the idle timer');

  // With no further request the same clock reaches the timeout, so the checks above were live.
  t.mock.timers.tick(300);
  assert.equal(JSON.parse(readFileSync(stoppedFile, 'utf8')).reason, 'idle timeout');
});

test('monotonic read-only floor: deleting or hardlinking state/dashboard-read-only cannot fail open', async (t) => {
  const { home, scratch, onCleanup } = setupEnv(t);
  const sessionDir = join(scratch, 'ro-floor-session');
  mkdirSync(join(sessionDir, 'state'), { recursive: true });
  mkdirSync(join(sessionDir, 'content'), { recursive: true });
  const roFlag = join(sessionDir, 'state', 'dashboard-read-only');
  writeFileSync(roFlag, '1');
  writeFileSync(join(sessionDir, 'content', 'dashboard.html'), '<!doctype html><body>Read-only floor</body>');

  const preview = createPreviewServer({ sessionDir, home });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));
  const { key, cookie } = await authenticate(info);

  const openWs = () => new Promise((resolve, reject) => {
    const socket = net.connect(info.port, info.host);
    const wsKey = createHash('sha256').update('ws-check').digest('base64').slice(0, 24);
    let data = '';
    const timer = setTimeout(() => { socket.destroy(); reject(new Error('timeout')); }, 2000);
    socket.on('connect', () => socket.write(
      `GET /?key=${encodeURIComponent(key)} HTTP/1.1\r\n`
      + `Host: ${hostOf(info)}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n`
      + `Sec-WebSocket-Key: ${wsKey}\r\nSec-WebSocket-Version: 13\r\nOrigin: ${originOf(info)}\r\n\r\n`,
    ));
    socket.on('data', chunk => {
      data += chunk.toString('utf8');
      if (data.includes('\r\n\r\n')) {
        clearTimeout(timer);
        socket.destroy();
        if (data.startsWith('HTTP/1.1 101')) resolve(true);
        else reject(new Error('rejected'));
      }
    });
    socket.on('close', () => { clearTimeout(timer); reject(new Error('closed')); });
    socket.on('error', err => { clearTimeout(timer); reject(err); });
  });

  // Delete state/dashboard-read-only on the running server.
  rmSync(roFlag);
  const pageAfterDelete = await httpRequest(info, '/', { headers: { Cookie: cookie } });
  assert.equal(pageAfterDelete.status, 200);
  assert.doesNotMatch(pageAfterDelete.text, /upshotPreview/);
  await assert.rejects(openWs(), /closed|rejected/);
  assert.equal((await httpRequest(info, '/__stop', { method: 'POST', headers: { Cookie: cookie } })).status, 403);

  // Replace state/dashboard-read-only with a hardlink.
  const externalFlag = join(scratch, 'external-ro-flag');
  writeFileSync(externalFlag, '1');
  linkSync(externalFlag, roFlag);
  const pageAfterHardlink = await httpRequest(info, '/', { headers: { Cookie: cookie } });
  assert.equal(pageAfterHardlink.status, 200);
  assert.doesNotMatch(pageAfterHardlink.text, /upshotPreview/);
  await assert.rejects(openWs(), /closed|rejected/);
  assert.equal((await httpRequest(info, '/__stop', { method: 'POST', headers: { Cookie: cookie } })).status, 403);
});

test('API activation requires both dashboard-read-only and dashboard-api regular flags', async (t) => {
  const { home, cliJson, createProject } = setupEnv(t);
  cliJson('register', createProject('atlas'), '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');
  // Remove dashboard-read-only leaving only dashboard-api = '1'.
  rmSync(join(sessionDir, 'state', 'dashboard-read-only'));

  // Startup still refuses non-loopback hosts when only dashboard-api exists.
  assert.throws(() => createPreviewServer({ sessionDir, host: '0.0.0.0', home }), /loopback/i);

  const preview = createPreviewServer({ sessionDir, home });
  const info = await preview.start();
  try {
    const { cookie, page } = await authenticate(info);
    assert.doesNotMatch(page.text, /upshot-csrf/);
    assert.doesNotMatch(page.text, /upshotPreview/);
    const snap = await httpRequest(info, '/api/snapshot', {
      headers: { Cookie: cookie, Host: hostOf(info) },
    });
    assert.equal(snap.status, 404);
    assert.match(snap.headers['content-type'], /^application\/json/i);
  } finally {
    await preview.stop('test complete');
  }
});

test('raw filesystem and path-bearing errors never leak local or UNC paths in /api/* JSON responses', async (t) => {
  const { home, cliJson, createProject } = setupEnv(t);
  cliJson('register', createProject('atlas'), '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');
  const payload = { version: 1, strategy: 'balanced' };

  const enoentRes = await handleDashboardApiRequest({
    method: 'POST',
    pathname: '/api/settings',
    searchParams: new URLSearchParams(),
    body: { target: 'routing', action: 'save', payload, expectedRevision: null },
    sessionDir,
    home,
    writeFileImpl: () => {
      const err = new Error("ENOENT: no such file or directory, open '/root/.upshot-routing/preferences.json.1.tmp'");
      err.code = 'ENOENT';
      err.syscall = 'open';
      throw err;
    },
  });
  assert.equal(enoentRes.status, 500);
  const enoentText = JSON.stringify(enoentRes.body);
  assert.doesNotMatch(enoentText, /\/root\/|preferences\.json|ENOENT/);

  const uncRes = await handleDashboardApiRequest({
    method: 'POST',
    pathname: '/api/settings',
    searchParams: new URLSearchParams(),
    body: { target: 'routing', action: 'save', payload, expectedRevision: null },
    sessionDir,
    home,
    writeFileImpl: () => {
      throw new Error('Could not write \\\\srv\\share\\preferences.json');
    },
  });
  assert.equal(uncRes.status, 400);
  const uncText = JSON.stringify(uncRes.body);
  assert.doesNotMatch(uncText, /srv|share|preferences\.json/);

  const optRes = await handleDashboardApiRequest({
    method: 'POST',
    pathname: '/api/settings',
    searchParams: new URLSearchParams(),
    body: { target: 'routing', action: 'save', payload, expectedRevision: null },
    sessionDir,
    home,
    writeFileImpl: () => {
      throw new Error('Unexpected failure under /opt/upshot/work');
    },
  });
  assert.equal(optRes.status, 400);
  assert.doesNotMatch(JSON.stringify(optRes.body), /\/opt\//);
});

test('POSIX save tightens an existing 0o755 ~/.upshot-routing directory to 0o700 and writes 0o600 preferences.json', { skip: !isPosix }, async (t) => {
  const { home, cliJson, createProject, onCleanup } = setupEnv(t);
  cliJson('register', createProject('atlas'), '--name', 'Atlas');
  const { sessionDir } = cliJson('snapshot', '--stage');

  const routingDir = join(home, '.upshot-routing');
  mkdirSync(routingDir, { recursive: true, mode: 0o755 });
  chmodSync(routingDir, 0o755);
  assert.equal(lstatSync(routingDir).mode & 0o777, 0o755);

  const preview = createPreviewServer({ sessionDir, home });
  const info = await preview.start();
  onCleanup(() => preview.stop('test complete'));
  const { cookie, csrf } = await authenticate(info);

  const saveRes = await httpRequest(info, '/api/settings', {
    method: 'POST',
    headers: apiPostHeaders(info, cookie, csrf),
    body: JSON.stringify({
      target: 'routing',
      action: 'save',
      payload: { version: 1, strategy: 'balanced' },
      expectedRevision: null,
    }),
  });
  assert.equal(saveRes.status, 200);
  assert.equal(lstatSync(routingDir).mode & 0o777, 0o700);
  assert.equal(lstatSync(join(routingDir, 'preferences.json')).mode & 0o777, 0o600);
});

test('staging overlay-evidence.json and /api/snapshot preserve session metadata, sequence ordering, deduplication, and incomplete coverage', async (t) => {
  const { home, cliJson, createProject, registry, scratch } = setupEnv(t);
  const atlasRoot = createProject('atlas');
  const atlas = cliJson('register', atlasRoot, '--name', 'Atlas');
  const now = Date.now();
  const sha = text => createHash('sha256').update(text).digest('hex');
  const wtKey = sha('linked-wt-1');
  const sessKey = sha('t3:thread-1');

  const obsFile = join(scratch, 'session-overlay.json');
  writeFileSync(obsFile, JSON.stringify({
    version: 1,
    projects: [{
      id: atlas.id,
      observedAt: now - 1000,
      assignmentsComplete: true,
      assignments: [
        {
          id: 't3-multi',
          attemptId: 'zzz-turn-1',
          state: 'completed',
          kind: 'session',
          source: 't3',
          sessionKey: sessKey,
          worktreeKey: wtKey,
          sequence: 1,
          observedAt: now - 2000,
          firstObservedAt: now - 2000,
          title: 'T3 · turn 1',
        },
        {
          id: 't3-multi',
          attemptId: 'aaa-turn-2',
          state: 'started',
          kind: 'session',
          source: 't3',
          sessionKey: sessKey,
          worktreeKey: wtKey,
          sequence: 2,
          observedAt: now - 2000,
          firstObservedAt: now - 2000,
          title: 'T3 · turn 2',
        },
        {
          id: 'bad-session',
          attemptId: 'bad-att',
          state: 'started',
          kind: 'session',
          source: 'unknown-source',
          sessionKey: 'not-a-sha',
          worktreeKey: '/raw/path/leak',
          sequence: -5,
          observedAt: now - 1000,
          firstObservedAt: now - 1000,
          title: 'Unknown source session',
        },
      ],
    }],
  }));

  const { sessionDir } = cliJson('snapshot', '--observations', obsFile, '--stage');
  const overlay = JSON.parse(readFileSync(join(sessionDir, 'state', 'overlay-evidence.json'), 'utf8'));
  const overlayAssignments = overlay.projects[0].assignments;
  const turn2Overlay = overlayAssignments.find(a => a.attemptId === 'aaa-turn-2');
  assert.equal(turn2Overlay.kind, 'session');
  assert.equal(turn2Overlay.source, 't3');
  assert.equal(turn2Overlay.sessionKey, sessKey);
  assert.equal(turn2Overlay.worktreeKey, wtKey);
  assert.equal(turn2Overlay.sequence, 2);

  const badOverlay = overlayAssignments.find(a => a.attemptId === 'bad-att');
  assert.equal(badOverlay.kind, 'session');
  assert.equal(badOverlay.source, undefined);
  assert.equal(badOverlay.sessionKey, undefined);
  assert.equal(badOverlay.worktreeKey, undefined);
  assert.equal(badOverlay.sequence, undefined);

  // Publish a Tier 3 Claude hook session sharing wtKey (must be suppressed by active-current Tier 2 T3 session),
  // plus a distinct Tier 3 Claude hook session on the primary checkout (no worktreeKey -> must survive).
  const apiNow = Date.now();
  publishObservation(registry, {
    version: 1,
    projectId: atlas.id,
    runId: '66666666-6666-4666-8666-666666666666',
    observedAt: apiNow,
    assignments: [
      {
        id: 'claude-dup',
        attemptId: 'claude-dup-1',
        state: 'started',
        kind: 'session',
        source: 'claude-hook',
        worktreeKey: wtKey,
        sequence: 1,
        title: 'Claude Code · dup wt',
      },
      {
        id: 'claude-primary',
        attemptId: 'claude-primary-1',
        state: 'started',
        kind: 'session',
        source: 'claude-hook',
        sequence: 1,
        title: 'Claude Code · main',
      },
    ],
  }, apiNow);

  const res = await handleDashboardApiRequest({
    method: 'GET',
    pathname: '/api/snapshot',
    searchParams: new URLSearchParams(),
    sessionDir,
    home,
    now: apiNow,
  });
  assert.equal(res.status, 200);
  const project = res.body.projects[0];
  assert.equal(project.sources.assignments, 'partial');
  assert.equal(project.activeCount.coverage, 'incomplete');

  const t3Task = project.tasks.find(task => task.id === 't3-multi');
  assert.ok(t3Task, 'expected T3 multi-turn session to survive');
  assert.equal(t3Task.title, 'T3 · turn 2', 'sequence 2 must win over same-millisecond sequence 1');
  assert.equal(t3Task.status, 'started');
  assert.equal(t3Task.kind, 'session');
  assert.equal(t3Task.role, 'Session');
  assert.equal(t3Task.source, 't3');
  assert.equal(Object.hasOwn(t3Task, 'sessionKey'), false);
  assert.equal(Object.hasOwn(t3Task, 'worktreeKey'), false);
  assert.equal(Object.hasOwn(t3Task, 'sequence'), false);

  assert.equal(project.tasks.some(task => task.id === 'claude-dup'), false, 'Tier 3 dup on shared worktreeKey must be suppressed');
  assert.equal(project.tasks.some(task => task.id === 'claude-primary'), true, 'Tier 3 primary checkout session must survive');
});

test('staged-meta.json and /api/snapshot report staged drift only for regular private files at >= server SemVer and clear on --synthetic', async (t) => {
  const { home, cliJson, createProject, scratch } = setupEnv(t);
  const atlasRoot = createProject('atlas');
  cliJson('register', atlasRoot, '--name', 'Atlas');
  const { snapshot, sessionDir } = cliJson('snapshot', '--stage');

  assert.match(snapshot.buildHash, /^[a-f0-9]{16}$/);
  const metaPath = join(sessionDir, 'state', 'staged-meta.json');
  assert.equal(existsSync(metaPath), true);
  const stagedMeta = JSON.parse(readFileSync(metaPath, 'utf8'));
  assert.deepEqual(stagedMeta, {
    version: 1,
    upshotVersion: snapshot.upshotVersion,
    buildHash: snapshot.buildHash,
  });

  // Aligned server and staged-meta -> no stagedUpshotVersion / stagedBuildHash attached.
  const aligned = await handleDashboardApiRequest({
    method: 'GET',
    pathname: '/api/snapshot',
    searchParams: new URLSearchParams(),
    sessionDir,
    home,
    serverBuildInfo: { upshotVersion: snapshot.upshotVersion, buildHash: snapshot.buildHash },
  });
  assert.equal(aligned.status, 200);
  assert.equal(aligned.body.upshotVersion, snapshot.upshotVersion);
  assert.equal(aligned.body.buildHash, snapshot.buildHash);
  assert.equal(aligned.body.stagedUpshotVersion, undefined);
  assert.equal(aligned.body.stagedBuildHash, undefined);
  assert.equal(aligned.body.stagedBehindServer, undefined);

  // Newer staged SemVer -> attaches stagedUpshotVersion & stagedBuildHash while reporting running server version.
  writeFileSync(metaPath, JSON.stringify({ version: 1, upshotVersion: '9.0.0', buildHash: 'bbbbbbbbbbbbbbbb' }));
  const newerSemver = await handleDashboardApiRequest({
    method: 'GET',
    pathname: '/api/snapshot',
    searchParams: new URLSearchParams(),
    sessionDir,
    home,
    serverBuildInfo: { upshotVersion: '3.5.0', buildHash: 'aaaaaaaaaaaaaaaa' },
  });
  assert.equal(newerSemver.status, 200);
  assert.equal(newerSemver.body.upshotVersion, '3.5.0');
  assert.equal(newerSemver.body.buildHash, 'aaaaaaaaaaaaaaaa');
  assert.equal(newerSemver.body.stagedUpshotVersion, '9.0.0');
  assert.equal(newerSemver.body.stagedBuildHash, 'bbbbbbbbbbbbbbbb');
  assert.equal(newerSemver.body.stagedBehindServer, undefined);

  // Same SemVer, different buildHash -> attaches stagedUpshotVersion & stagedBuildHash.
  writeFileSync(metaPath, JSON.stringify({ version: 1, upshotVersion: '3.5.0', buildHash: 'cccccccccccccccc' }));
  const sameSemver = await handleDashboardApiRequest({
    method: 'GET',
    pathname: '/api/snapshot',
    searchParams: new URLSearchParams(),
    sessionDir,
    home,
    serverBuildInfo: { upshotVersion: '3.5.0', buildHash: 'aaaaaaaaaaaaaaaa' },
  });
  assert.equal(sameSemver.status, 200);
  assert.equal(sameSemver.body.stagedUpshotVersion, '3.5.0');
  assert.equal(sameSemver.body.stagedBuildHash, 'cccccccccccccccc');

  // Older staged SemVer -> NEVER attaches staged drift, and signals stagedBehindServer to prevent Reload loops.
  writeFileSync(metaPath, JSON.stringify({ version: 1, upshotVersion: '3.4.0', buildHash: 'dddddddddddddddd' }));
  const olderSemver = await handleDashboardApiRequest({
    method: 'GET',
    pathname: '/api/snapshot',
    searchParams: new URLSearchParams(),
    sessionDir,
    home,
    serverBuildInfo: { upshotVersion: '3.5.0', buildHash: 'aaaaaaaaaaaaaaaa' },
  });
  assert.equal(olderSemver.status, 200);
  assert.equal(olderSemver.body.stagedUpshotVersion, undefined);
  assert.equal(olderSemver.body.stagedBuildHash, undefined);
  assert.equal(olderSemver.body.stagedBehindServer, true);

  // Hardlinked staged-meta.json is rejected.
  rmSync(metaPath);
  const extMeta = join(scratch, 'ext-staged-meta.json');
  writeFileSync(extMeta, JSON.stringify({ version: 1, upshotVersion: '9.0.0', buildHash: 'eeeeeeeeeeeeeeee' }));
  linkSync(extMeta, metaPath);
  const linked = await handleDashboardApiRequest({
    method: 'GET',
    pathname: '/api/snapshot',
    searchParams: new URLSearchParams(),
    sessionDir,
    home,
    serverBuildInfo: { upshotVersion: '3.5.0', buildHash: 'aaaaaaaaaaaaaaaa' },
  });
  assert.equal(linked.status, 200);
  assert.equal(linked.body.stagedUpshotVersion, undefined);
  assert.equal(linked.body.stagedBuildHash, undefined);
  rmSync(metaPath);

  // Re-staging live restores staged-meta.json; --synthetic removes it cleanly.
  cliJson('snapshot', '--stage');
  assert.equal(existsSync(metaPath), true);
  cliJson('snapshot', '--synthetic', '--stage');
  assert.equal(existsSync(metaPath), false);
});
