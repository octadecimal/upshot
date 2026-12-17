import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { mountSliceView } from '../assets/work-dashboard/slice-view.js';
import { buildSliceSnapshot, renderSliceBrowser } from '../tools/dashboard/slice-browser.mjs';
import { loadPlans } from '../tools/plans/cli.mjs';

const sliceViewPath = fileURLToPath(new URL('../assets/work-dashboard/slice-view.js', import.meta.url));
const fixtureRepo = fileURLToPath(new URL('./fixtures/slice-browser/', import.meta.url));

test('slice-view.js exports mountSliceView without a DOM and stays zero-import, zero-fetch, and script-safe', () => {
  assert.equal(typeof mountSliceView, 'function');
  const source = readFileSync(sliceViewPath, 'utf8');
  assert.doesNotMatch(source, /\bimport\b/, 'slice-view.js must stay zero-import for standalone embedding');
  assert.doesNotMatch(source, /\bfetch\s*\(/, 'slice-view.js must not call fetch');
  assert.doesNotMatch(source, /<\/script/i, 'slice-view.js must contain no closing script literal');
});

test('renderSliceBrowser embeds slice-view.js safely with no unescaped closing script tags', () => {
  const loaded = loadPlans(fixtureRepo);
  assert.equal(loaded.error, undefined);
  const snapshot = buildSliceSnapshot(loaded, { project: 'Atlas' });
  const html = renderSliceBrowser(snapshot);
  assert.match(html, /mountSliceView/);
  const jsonBlocks = [...html.matchAll(/<script[^>]+type="application\/json"/g)];
  assert.equal(jsonBlocks.length, 1);
});
