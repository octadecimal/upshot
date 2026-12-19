'use strict';

// Pure-Node helper for dashboard version/build identity and directional SemVer comparison.
// Callable from both CommonJS (skills/upshot-plan/scripts/*.cjs) and ESM (tools/dashboard/*.mjs).

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_PLUGIN_ROOT = path.resolve(__dirname, '..', '..');
const TEXT_EXTENSIONS = new Set(['.json', '.js', '.mjs', '.cjs', '.css', '.html', '.md', '.txt', '.svg']);
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const NUMERIC_ID_RE = /^(0|[1-9]\d*)$/;
const DIGITS_ONLY_RE = /^\d+$/;

function parseSemver(value) {
  if (typeof value !== 'string') return null;
  const match = SEMVER_RE.exec(value.trim());
  if (!match) return null;
  const major = BigInt(match[1]);
  const minor = BigInt(match[2]);
  const patch = BigInt(match[3]);
  const prerelease = match[4] ? match[4].split('.') : [];
  for (const id of prerelease) {
    if (DIGITS_ONLY_RE.test(id) && !NUMERIC_ID_RE.test(id)) return null;
  }
  return { major, minor, patch, prerelease };
}

/**
 * Strict SemVer 2.0.0 precedence comparison (`major.minor.patch` + pre-release ordering).
 * Returns -1 when a < b, 0 when a == b, 1 when a > b, or null if either is invalid SemVer.
 */
function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;

  for (const field of ['major', 'minor', 'patch']) {
    if (pa[field] < pb[field]) return -1;
    if (pa[field] > pb[field]) return 1;
  }

  const aPre = pa.prerelease;
  const bPre = pb.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1;
  if (bPre.length === 0) return -1;

  const limit = Math.min(aPre.length, bPre.length);
  for (let i = 0; i < limit; i += 1) {
    const idA = aPre[i];
    const idB = bPre[i];
    if (idA === idB) continue;
    const numA = DIGITS_ONLY_RE.test(idA);
    const numB = DIGITS_ONLY_RE.test(idB);
    if (numA && numB) {
      const biA = BigInt(idA);
      const biB = BigInt(idB);
      return biA < biB ? -1 : 1;
    }
    if (numA !== numB) return numA ? -1 : 1;
    return idA < idB ? -1 : 1;
  }

  if (aPre.length < bPre.length) return -1;
  if (aPre.length > bPre.length) return 1;
  return 0;
}

function asciiCompare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isRegularFile(filePath) {
  const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
  return Boolean(stat && stat.isFile() && !stat.isSymbolicLink());
}

function collectSortedFiles(rootDir, relDir, out) {
  const absDir = path.join(rootDir, relDir);
  const dirStat = fs.lstatSync(absDir, { throwIfNoEntry: false });
  if (!dirStat || !dirStat.isDirectory() || dirStat.isSymbolicLink()) return;
  let entries;
  try {
    entries = fs.readdirSync(absDir);
  } catch {
    return;
  }
  entries.sort(asciiCompare);
  for (const name of entries) {
    if (name === '.git') continue;
    const childRel = relDir ? `${relDir}/${name}` : name;
    const childAbs = path.join(absDir, name);
    const stat = fs.lstatSync(childAbs, { throwIfNoEntry: false });
    if (!stat || stat.isSymbolicLink()) continue;
    if (stat.isDirectory()) {
      collectSortedFiles(rootDir, childRel, out);
    } else if (stat.isFile()) {
      out.push(childRel);
    }
  }
}

function readPackageVersion(pkgPath) {
  if (!isRegularFile(pkgPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const version = typeof parsed?.version === 'string' ? parsed.version.trim() : '';
    return version || null;
  } catch {
    return null;
  }
}

function normalizeForHash(rel, bytes) {
  const ext = path.extname(rel).toLowerCase();
  if (!TEXT_EXTENSIONS.has(ext)) return bytes;
  return Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
}

/**
 * Compute `{ upshotVersion, buildHash }` for a plugin root without reading `.git`.
 * `buildHash` is a 16-character lowercase SHA-256 hex digest over `package.json`,
 * sorted regular files under `tools/dashboard/` and `assets/work-dashboard/`,
 * and `skills/upshot-plan/scripts/server.cjs` (skipped cleanly when absent in npx caches).
 * Text files normalize CRLF to LF before hashing so LF and CRLF checkouts match.
 */
function readDashboardBuildInfo(pluginRoot = DEFAULT_PLUGIN_ROOT) {
  const root = path.resolve(pluginRoot || DEFAULT_PLUGIN_ROOT);
  const pkgPath = path.join(root, 'package.json');
  const upshotVersion = readPackageVersion(pkgPath);

  const relFiles = [];
  if (isRegularFile(pkgPath)) relFiles.push('package.json');
  collectSortedFiles(root, 'tools/dashboard', relFiles);
  collectSortedFiles(root, 'assets/work-dashboard', relFiles);

  const serverRel = 'skills/upshot-plan/scripts/server.cjs';
  if (isRegularFile(path.join(root, serverRel))) relFiles.push(serverRel);

  relFiles.sort(asciiCompare);

  const hash = crypto.createHash('sha256');
  for (const rel of relFiles) {
    const abs = path.join(root, ...rel.split('/'));
    const bytes = normalizeForHash(rel, fs.readFileSync(abs));
    hash.update(rel);
    hash.update('\0');
    hash.update(String(bytes.length));
    hash.update('\0');
    hash.update(bytes);
    hash.update('\0');
  }

  return {
    upshotVersion,
    buildHash: hash.digest('hex').slice(0, 16),
  };
}

/**
 * Classify drift between a running server and the active plugin root.
 * A legacy server omitting `upshotVersion` or `buildHash` classifies as `'upgrade'`.
 */
function classifyVersionDrift({ runningVersion, runningBuildHash, activeVersion, activeBuildHash }) {
  const rVer = typeof runningVersion === 'string' && runningVersion.trim() ? runningVersion.trim() : null;
  const rHash = typeof runningBuildHash === 'string' && runningBuildHash.trim() ? runningBuildHash.trim() : null;
  const aVer = typeof activeVersion === 'string' && activeVersion.trim() ? activeVersion.trim() : null;
  const aHash = typeof activeBuildHash === 'string' && activeBuildHash.trim() ? activeBuildHash.trim() : null;

  if (!rVer || !rHash) {
    return { versionDrift: true, driftDirection: 'upgrade' };
  }
  const cmp = compareSemver(aVer, rVer);
  if (cmp === null) {
    const drifted = aVer !== rVer || aHash !== rHash;
    return { versionDrift: drifted, driftDirection: drifted ? 'upgrade' : 'none' };
  }
  if (cmp > 0) return { versionDrift: true, driftDirection: 'upgrade' };
  if (cmp < 0) return { versionDrift: true, driftDirection: 'downgrade' };
  if (aHash && rHash !== aHash) {
    return { versionDrift: true, driftDirection: 'same-version-different-build' };
  }
  return { versionDrift: false, driftDirection: 'none' };
}

module.exports = {
  readDashboardBuildInfo,
  compareSemver,
  classifyVersionDrift,
};
