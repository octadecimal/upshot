import { parseArgs } from 'node:util';
import { openRegistry } from './registry.mjs';

const usage = [
  'Usage: upshot dashboard register ROOT [--name NAME]',
  '       upshot dashboard list',
  '       upshot dashboard remove ID_OR_ROOT',
].join('\n');

export function runDashboard([command, ...args]) {
  try {
    const registry = openRegistry();
    const { values, positionals } = parseArgs({
      args, allowPositionals: true, options: command === 'register' ? { name: { type: 'string' } } : {},
    });
    const [project] = positionals;
    let output;
    if (command === 'list' && positionals.length === 0) output = registry.list();
    else if (command === 'register' && positionals.length === 1) output = registry.register(project, values.name);
    else if (command === 'remove' && positionals.length === 1) output = registry.remove(project);
    else throw new Error('Invalid dashboard command.');
    return { code: 0, stdout: JSON.stringify(output, null, 2), stderr: '' };
  } catch (error) {
    return { code: 2, stdout: '', stderr: (error.code ? 'Could not read or update local dashboard files.' : error.message) + '\n' + usage };
  }
}
