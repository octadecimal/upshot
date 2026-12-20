import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir as tempDirectory } from 'node:os';
import { join, resolve } from 'node:path';
import strictAssert from 'node:assert/strict';
import { pathToFileURL as fileUrl } from 'node:url';

const [basePath, headPath] = process.argv.slice(2);
strictAssert.ok(basePath && headPath, 'Pass the baseline and candidate checkouts');
const base = resolve(basePath);
const head = resolve(headPath);
const scratch = mkdtempSync(join(tempDirectory(), 'upshot-tool-parity-'));
const home = () => {
  const name = mkdtempSync(join(scratch, 'home-'));
  return { ...process.env, HOME: name, USERPROFILE: name };
};

const cli = ({ checkout, cwd, args, env }) => {
  const run = spawnSync(process.execPath, [join(checkout, 'tools/upshot.mjs'), ...args], { cwd, env });
  if (run.error) throw run.error;
  return { stdout: run.stdout, stderr: run.stderr, status: run.status };
};

try {
  const fixture = join(scratch, 'v2');
  mkdirSync(join(fixture, 'docs/plans/mockups/one'), { recursive: true });
  writeFileSync(join(fixture, 'docs/plans.md'),
    '# Plans\n\n| Document | Read when |\n| --- | --- |\n| [One](plans/one.md) | Always |\n| [Catalog](plans/catalog.md) | Always |\n\n## Slice fields\n\n- **Tier:** \x60^T\\d+$\x60\n');
  writeFileSync(join(fixture, 'docs/plans/catalog.md'), '# Catalog\n\n**Status:** active\n\n## Slice 1: Catalog\n\n- **Status:** merged in #17\n');
  writeFileSync(join(fixture, 'docs/plans/one.md'),
    '# One\n\n**Status:** active\n\n## Slice 1: Browse\n\n- **Status:** authorized on Dec 13, 2026\n- **Depends on:** [Catalog](catalog.md#slice-1-catalog)\n- **Tier:** T1, T2\n- **Merge:** on green\n\nMockup: [Browse](mockups/one/1.html)\n\n## Slice 2: Filter\n\n- **Status:** authorized on Dec 13, 2026\n- **Gates:** mockup review\n');
  writeFileSync(join(fixture, 'docs/plans/mockups/one/1.html'), '<!doctype html><title>Browse</title>\n');
  const missing = join(scratch, 'missing');
  mkdirSync(missing);
  const invalid = join(scratch, 'invalid');
  cpSync(fixture, invalid, { recursive: true });
  const invalidPlan = join(invalid, 'docs/plans/one.md');
  writeFileSync(invalidPlan, readFileSync(invalidPlan, 'utf8').replace('authorized on Dec 13, 2026', 'done'));

  let total = 0;
  for (const cwd of [base, join(base, 'tests/fixtures/sample-repo'), fixture, missing, invalid]) {
    const baseEnv = home();
    const headEnv = home();
    const cases = [[], ['unknown'], ['plans'], ['plans', 'bad']];
    for (const args of [
      ['check'], ['check', 'extra'], ['check', '--json'], ['status'], ['status', '--json'],
      ['ready'], ['ready', '--all'], ['ready', '--json'], ['ready', '--all', '--json'],
      ['status', '--bad'], ['ready', '--bad'], ['ready', 'x'], ['status', 'x', 'y'],
      ['status', '--all'], ['status', 'nonexistent'], ['status', 'nonexistent/1'],
    ]) cases.push(['plans', ...args]);
    if (cwd !== missing && cwd !== invalid) {
      const current = cli({ checkout: base, cwd, args: ['plans', 'status', '--json'], env: baseEnv });
      strictAssert.equal(current.status, 0, current.stderr.toString());
      const rows = JSON.parse(current.stdout);
      for (const name of readdirSync(join(cwd, 'docs/plans')).filter(name => name.endsWith('.md'))) {
        for (const key of [name, name.slice(0, -3)]) for (const flags of [[], ['--json']]) cases.push(['plans', 'status', key, ...flags]);
      }
      for (const { ref } of rows) for (const flags of [[], ['--json']]) cases.push(['plans', 'status', ref, ...flags]);
    }
    for (const args of [[], ['bad'], ['on', 'extra'], ['forget'], ['forget', 'a', 'b'], ['inspect'], ['on'], ['inspect'], ['off'], ['inspect'], ['forget', 'demo'], ['reset']]) {
      cases.push(['learning', ...args]);
    }
    for (const args of cases) {
      const expected = cli({ checkout: base, cwd, args, env: baseEnv });
      const actual = cli({ checkout: head, cwd, args, env: headEnv });
      strictAssert.deepEqual(actual, expected, cwd + ' ' + args.join(' '));
      total++;
    }
  }

  const [before, after] = [base, head].map(checkout => {
    const env = home();
    const times = Array.from({ length: 24 }, () => {
      const start = performance.now();
      const result = cli({ checkout, cwd: base, args: ['plans', 'check'], env });
      strictAssert.equal(result.status, 0, result.stderr.toString());
      return performance.now() - start;
    }).sort((left, right) => left - right);
    return (times[11] + times[12]) / 2;
  });
  console.log(process.platform + ': ' + total + ' command results matched byte for byte.');
  console.log('Median over 24 launches: ' + before.toFixed(1) + ' ms before, ' + after.toFixed(1) + ' ms after.');
  strictAssert.ok(after - before <= 100, 'Startup increased by more than 100 ms');

  // Run exactly the same tests with each implementation and record every selector result.
  const installed = join(scratch, 'installed');
  mkdirSync(installed);
  for (const part of ['docs', 'references', 'scripts', 'tests']) cpSync(join(base, part), join(installed, part), { recursive: true });
  for (const part of ['tools', 'dist']) cpSync(join(head, part), join(installed, part), { recursive: true });
  const cases = readdirSync(join(base, 'tests')).filter(name => /^(routing-.*|capacity|learning-cli)\.test\.mjs$/.test(name));
  const outputs = [base, installed].map((cwd, index) => {
    const capture = join(scratch, 'capture-' + index + '.mjs');
    const output = join(scratch, 'selection-' + index + '.jsonl');
    const file = index === 0 ? '/tools/routing/selector.mjs' : '/dist/library.mjs';
    const definition = index === 0 ? 'export function selectAssignment(' : 'function selectAssignment(';
    writeFileSync(capture, [
      "import { registerHooks } from 'node:module';",
      "import { readFileSync } from 'node:fs';",
      "registerHooks({ load(url, context, next) {",
      "  if (!url.endsWith(" + JSON.stringify(file) + ")) return next(url, context);",
      "  const code = readFileSync(new URL(url), 'utf8');",
      "  const definition = " + JSON.stringify(definition) + ";",
      "  if (!code.includes(definition)) throw Error('Missing selector to record');",
      "  const source = code.replace(definition, 'function originalSelectAssignment(') + '\\n' + " + JSON.stringify([
        "import { appendFileSync } from 'node:fs';",
        (index === 0 ? 'export ' : '') + 'function selectAssignment(...args) {',
        '  let row;',
        '  try { const value = originalSelectAssignment(...args); row = { value }; return value; }',
        '  catch (error) { row = { name: error.name, message: error.message }; throw error; }',
        "  finally { appendFileSync(process.env.UPSHOT_PARITY_OUTPUT, JSON.stringify(row) + '\\n'); }",
        '}',
      ].join('\n')) + ";",
      "  return { source, format: 'module', shortCircuit: true };",
      "}});",
    ].join('\n'));
    const args = ['--import', fileUrl(capture).href, '--test', '--test-concurrency=1', ...cases.map(name => join('tests', name))];
    const result = spawnSync(process.execPath, args, { cwd, env: { ...home(), UPSHOT_PARITY_OUTPUT: output } });
    strictAssert.equal(result.status, 0, result.stdout.toString() + result.stderr.toString());
    return readFileSync(output);
  });
  strictAssert.deepEqual(outputs[1], outputs[0]);
  console.log(outputs[0].toString().trimEnd().split('\n').length + ' selector results matched byte for byte.');
} finally {
  rmSync(scratch, { recursive: true });
}

