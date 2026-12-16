import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { privateDirectory, writePrivate } from './registry.mjs';
import { renderSliceBrowser } from './slice-browser.mjs';

const assets = new URL('../../assets/work-dashboard/', import.meta.url);
const asset = name => readFileSync(new URL(name, assets), 'utf8');
const serialize = value => JSON.stringify(value).replaceAll('<', '\\u003c');

export function stageDashboard(store, snapshot) {
  privateDirectory(store, true);
  const session = privateDirectory(join(store, 'preview'), true);
  const content = privateDirectory(join(session, 'content'), true);
  const state = privateDirectory(join(session, 'state'), true);
  writePrivate(join(state, 'dashboard-read-only'), '1');

  for (const name of ['work-view.js', 'work-model.js', 'work-view.css']) {
    writePrivate(join(content, name), asset(name));
  }
  const frames = Object.fromEntries(snapshot.projects.filter(project => project.slices)
    .map(project => [project.id, renderSliceBrowser(project.slices, { embedded: true })]));
  const page = asset('work.html')
    .replace('{"projects":[],"pools":[]}', () => serialize(snapshot))
    .replace('<script type="module">', () => '<script id="work-slice-frames" type="application/json">'
      + serialize(frames) + '</script>\n  <script type="module">');
  writePrivate(join(content, 'dashboard.html'), page);
  return session;
}
