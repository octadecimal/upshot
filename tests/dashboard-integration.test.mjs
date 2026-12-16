import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir as temporaryDirectory } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../tools/upshot.mjs', import.meta.url));

function setup(t) {
  const scratch = mkdtempSync(join(temporaryDirectory(), 'upshot-dashboard-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const home = join(scratch, 'home');
  mkdirSync(home);
  const command = (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'dashboard', ...args], {
      cwd: scratch, env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: 'utf8',
    });
    return { code: status, stdout, stderr };
  };
  const json = (...args) => {
    const result = command(...args);
    assert.equal(result.code, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  function project(name) {
    const root = join(scratch, name);
    cpSync(new URL('./fixtures/slice-browser/', import.meta.url), root, { recursive: true });
    execFileSync('git', ['init', '-q', root]);
    return realpathSync(root);
  }
  return { command, json, project, scratch };
}

test('registers a canonical Git root once and removes only its registration', (t) => {
  const { command, json, project } = setup(t);
  const root = project('atlas');
  const unregistered = project('neighbor');
  const plan = join(root, 'docs', 'plans.md');
  const before = readFileSync(plan);
  assert.equal(command('register', join(root, 'docs')).code, 2);
  const entry = json('register', root, '--name', 'Atlas');
  assert.equal(entry.path, root);
  assert.deepEqual(json('register', root), entry);
  assert.deepEqual(json('list'), [entry]);
  assert.equal(command('remove', unregistered).code, 2);
  assert.deepEqual(json('remove', entry.id), entry);
  assert.deepEqual(json('list'), []);
  assert.deepEqual(readFileSync(plan), before);
});
