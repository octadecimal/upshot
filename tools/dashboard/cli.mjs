import { parseArgs } from 'node:util';
import { openRegistry, readLocalJson } from './registry.mjs';
import { publishObservation, readObservations } from './observations.mjs';
import { buildDashboardSnapshot } from './snapshot.mjs';
import { stageDashboard } from './stage.mjs';
import { codexCapacity } from './codex-capacity.mjs';

const usage = [
  'Usage: upshot dashboard register ROOT [--name NAME]',
  '       upshot dashboard list',
  '       upshot dashboard remove ID_OR_ROOT',
  '       upshot dashboard publish FILE',
  '       upshot dashboard snapshot [--project ID_OR_ROOT] [--observations FILE | --codex-capacity FILE] [--stage]',
].join('\n');

const options = {
  register: { name: { type: 'string' } },
  snapshot: {
    project: { type: 'string' }, observations: { type: 'string' },
    'codex-capacity': { type: 'string' }, stage: { type: 'boolean' },
  },
};

export function runDashboard([command, ...args]) {
  try {
    const registry = openRegistry();
    const { values, positionals } = parseArgs({
      args, allowPositionals: true, options: Object.hasOwn(options, command) ? options[command] : {},
    });
    const [project] = positionals;
    let output;
    if (command === 'list' && positionals.length === 0) output = registry.list();
    else if (command === 'register' && positionals.length === 1) output = registry.register(project, values.name);
    else if (command === 'remove' && positionals.length === 1) output = registry.remove(project);
    else if (command === 'publish' && positionals.length === 1) {
      output = publishObservation(registry, readLocalJson(project), Date.now());
    }
    else if (command === 'snapshot' && positionals.length === 0) {
      const entries = registry.list();
      const selected = values.project === undefined ? undefined : registry.find(values.project, entries);
      const now = Date.now();
      const evidence = values.observations === undefined
        ? readObservations(registry.store, entries, now) : readLocalJson(values.observations);
      if (evidence?.version !== 1) throw new Error('Unsupported dashboard observations.');
      if (values.observations === undefined && values['codex-capacity'] !== undefined) {
        evidence.capacity = codexCapacity(readLocalJson(values['codex-capacity']), now);
        evidence.workspacePoolIds = evidence.capacity.pools.map(pool => pool.id);
      }
      const snapshot = buildDashboardSnapshot(entries, evidence, selected?.id, now);
      output = { snapshot };
      if (values.stage) output.sessionDir = stageDashboard(registry.store, snapshot);
    }
    else throw new Error('Invalid dashboard command.');
    return { code: 0, stdout: JSON.stringify(output, null, 2), stderr: '' };
  } catch (error) {
    return { code: 2, stdout: '', stderr: (error.code ? 'Could not read or update local dashboard files.' : error.message) + '\n' + usage };
  }
}
