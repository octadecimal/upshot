import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const pluginRoot = path.resolve(import.meta.dirname, '../../..');
const script = path.join(pluginRoot, 'scripts', 'claude-session-start.cjs');
const PREAMBLE =
  'Upshot is active in this session (harness: Claude Code). Before acting on development work, use the Skill tool to invoke the relevant `upshot:` skill, starting with `upshot:upshot-start`. Its full text follows.';

test('prints SessionStart context from a different cwd', () => {
  const cwd = fs.mkdtempSync(path.join(tmpdir(), 'wp-cwd-'));
  try {
    const result = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0);
    const output: unknown = JSON.parse(result.stdout);
    assert.ok(output && typeof output === "object" && "hookSpecificOutput" in output);
    const details = output.hookSpecificOutput;
    assert.ok(details && typeof details === "object" && "hookEventName" in details && "additionalContext" in details);
    assert.deepEqual(Object.keys(output), ['hookSpecificOutput']);
    assert.equal(details.hookEventName, 'SessionStart');
    const context = details.additionalContext;
    assert.ok(typeof context === "string" && context.startsWith(PREAMBLE));
    assert.ok(context.includes('# Upshot Start'));
    assert.ok(!context.includes('description:'));
    assert.ok(!context.includes('name: upshot-start'));
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('buildSessionContext returns null when the skill is missing', async () => {
  const hook: unknown = await import(pathToFileURL(script).href);
  assert.ok(hook && typeof hook === "object" && "buildSessionContext" in hook);
  const { buildSessionContext } = hook;
  assert.ok(typeof buildSessionContext === "function");
  const root = fs.mkdtempSync(path.join(tmpdir(), 'wp-root-'));
  try {
    assert.equal(Reflect.apply(buildSessionContext, hook, [root]), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('prints nothing and exits 0 when the skill is missing', () => {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'wp-root-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts'));
    const copy = path.join(root, 'scripts', 'claude-session-start.cjs');
    fs.copyFileSync(script, copy);
    const result = spawnSync(process.execPath, [copy], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, '');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
