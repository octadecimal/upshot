import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import {
  clearCapacity,
  listCapacity,
  mergeCapacityEvidence,
  readPersistedCapacity,
  saveCapacity,
} from './capacity-store.mjs';
import { codexCapacity } from './codex-capacity.mjs';
import { resolveHooksStatus, setActivityHooks } from './hooks-config.mjs';
import { publishObservation, readObservations } from './observations.mjs';
import { openRegistry, readLocalJson } from './registry.mjs';
import { buildDashboardInsights, buildDashboardSnapshot } from './snapshot.mjs';
import { stageDashboard } from './stage.mjs';
import { publishT3Sessions } from './t3-reconciliation.mjs';

const usage = [
  'Usage: upshot dashboard register ROOT [--name NAME]',
  '       upshot dashboard list',
  '       upshot dashboard resolve [PATH]',
  '       upshot dashboard remove ID_OR_ROOT',
  '       upshot dashboard publish FILE [--worktree PATH]',
  '       upshot dashboard t3-publish FILE',
  '       upshot dashboard capacity save --provider <codex|claude|antigravity|manual> FILE',
  '       upshot dashboard capacity list',
  '       upshot dashboard capacity clear [--provider <codex|claude|antigravity|manual>] [--scope SCOPE | --all]',
  '       upshot dashboard hooks status [--harness <claude|antigravity|codex|all>]',
  '       upshot dashboard hooks enable [--harness <claude|antigravity|codex|all>]',
  '       upshot dashboard hooks disable [--harness <claude|antigravity|codex|all>]',
  '       upshot dashboard snapshot [--project ID_OR_ROOT] [--observations FILE | --codex-capacity FILE] [--synthetic] [--insights] [--stage]',
].join('\n');

const options = {
  register: { name: { type: 'string' } },
  resolve: {},
  publish: { worktree: { type: 'string' } },
  't3-publish': {},
  snapshot: {
    project: { type: 'string' },
    observations: { type: 'string' },
    'codex-capacity': { type: 'string' },
    synthetic: { type: 'boolean' },
    insights: { type: 'boolean' },
    stage: { type: 'boolean' },
  },
};

const capacityOptions = {
  save: { provider: { type: 'string' } },
  list: {},
  clear: {
    provider: { type: 'string' },
    scope: { type: 'string' },
    all: { type: 'boolean' },
  },
};

function runCapacity(registry, [action, ...rest], now) {
  if (!Object.hasOwn(capacityOptions, action)) {
    throw new Error('Invalid dashboard capacity command.');
  }
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: action === 'save',
    options: capacityOptions[action],
  });
  if (action === 'save' && positionals.length === 1) {
    if (!values.provider) throw new Error('Capacity save requires --provider.');
    return saveCapacity(registry.store, values.provider, readLocalJson(positionals[0]), now);
  }
  if (action === 'list' && positionals.length === 0) {
    return listCapacity(registry.store, now);
  }
  if (action === 'clear' && positionals.length === 0) {
    return clearCapacity(registry.store, {
      provider: values.provider,
      scope: values.scope,
      all: values.all === true,
    }, now);
  }
  throw new Error('Invalid dashboard capacity command.');
}

const hooksActions = new Set(['status', 'enable', 'disable']);

function runHooks(registry, [action, ...rest]) {
  if (!hooksActions.has(action)) {
    throw new Error('Invalid dashboard hooks command.');
  }
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: false,
    options: { harness: { type: 'string' } },
  });
  if (positionals.length !== 0) {
    throw new Error('Invalid dashboard hooks command.');
  }
  const harness = values.harness === undefined ? 'all' : values.harness;
  if (action === 'status') return resolveHooksStatus(registry.store, { harness });
  return setActivityHooks(registry.store, action === 'enable', { harness });
}

export async function runDashboard([command, ...args]) {
  try {
    const registry = openRegistry();
    const now = Date.now();
    let output;
    if (command === 'capacity') {
      output = runCapacity(registry, args, now);
    } else if (command === 'hooks') {
      output = runHooks(registry, args);
    } else {
      const { values, positionals } = parseArgs({
        args,
        allowPositionals: true,
        options: Object.hasOwn(options, command) ? options[command] : {},
      });
      const [project] = positionals;
      if (command === 'list' && positionals.length === 0) output = registry.list();
      else if (command === 'resolve' && positionals.length <= 1) output = registry.resolve(project);
      else if (command === 'register' && positionals.length === 1) output = registry.register(project, values.name);
      else if (command === 'remove' && positionals.length === 1) output = registry.remove(project);
      else if (command === 'publish' && positionals.length === 1) {
        const payload = readLocalJson(project);
        if (values.worktree !== undefined && payload && typeof payload === 'object' && !Array.isArray(payload)) {
          const derivedKey = registry.linkedWorktreeKey(values.worktree, payload.projectId);
          if (derivedKey && Array.isArray(payload.assignments)) {
            payload.assignments = payload.assignments.map(record => (
              record && typeof record === 'object' && !Array.isArray(record) && record.worktreeKey === undefined
                ? { ...record, worktreeKey: derivedKey }
                : record
            ));
          }
        }
        output = publishObservation(registry, payload, now);
      } else if (command === 't3-publish' && positionals.length === 1) {
        output = publishT3Sessions(registry, readLocalJson(project), now);
      } else if (command === 'snapshot' && positionals.length === 0) {
        const isSynthetic = values.synthetic === true;
        const includeInsights = values.insights === true;
        if (isSynthetic && includeInsights) {
          throw new Error('Cannot combine --insights with --synthetic.');
        }
        const entries = registry.list();
        const selected = values.project === undefined ? undefined : registry.find(values.project, entries);
        const evidence = values.observations === undefined
          ? readObservations(registry.store, entries, now)
          : readLocalJson(values.observations);
        if (evidence?.version !== 1) throw new Error('Unsupported dashboard observations.');

        let persisted = null;
        if (!isSynthetic) {
          try {
            persisted = readPersistedCapacity(registry.store, now);
          } catch {
            persisted = null;
          }
        }
        let overlay = null;
        let stageOverlay = null;
        if (values.observations === undefined && values['codex-capacity'] !== undefined) {
          overlay = { ...codexCapacity(readLocalJson(values['codex-capacity']), now), overlay: true };
          if (!isSynthetic) {
            stageOverlay = {
              observedAt: now,
              capacity: overlay,
              workspacePoolIds: overlay.pools.map(pool => pool.id),
            };
          }
        } else if (values.observations !== undefined) {
          if (evidence.capacity) {
            overlay = { ...evidence.capacity, overlay: true };
          }
          if (!isSynthetic) {
            stageOverlay = {
              observedAt: now,
              projects: evidence.projects,
              ...(overlay ? { capacity: overlay } : {}),
              ...(Array.isArray(evidence.workspacePoolIds) ? { workspacePoolIds: evidence.workspacePoolIds } : {}),
            };
          }
        }

        if (persisted || overlay) {
          const merged = mergeCapacityEvidence(persisted, overlay);
          evidence.capacity = merged;
          const mergedIds = new Set(merged.pools.map(pool => pool.id));
          const extraPools = [
            ...(persisted ? persisted.pools.map(pool => pool.id).filter(id => mergedIds.has(id)) : []),
            ...(values.observations === undefined && overlay
              ? overlay.pools.map(pool => pool.id).filter(id => mergedIds.has(id)) : []),
          ];
          if (extraPools.length > 0) {
            evidence.workspacePoolIds = [...new Set([...(evidence.workspacePoolIds ?? []), ...extraPools])];
          }
        }

        const snapshot = buildDashboardSnapshot(entries, evidence, selected?.id, now);
        if (includeInsights) {
          snapshot.insights = await buildDashboardInsights(entries, homedir(), now);
        }
        output = { snapshot };
        if (values.stage) {
          output.sessionDir = stageDashboard(registry.store, snapshot, {
            synthetic: isSynthetic,
            overlay: stageOverlay,
            entries,
            now,
          });
        }
      } else {
        throw new Error('Invalid dashboard command.');
      }
    }
    return { code: 0, stdout: JSON.stringify(output, null, 2), stderr: '' };
  } catch (error) {
    return {
      code: 2,
      stdout: '',
      stderr: (error.code ? 'Could not read or update local dashboard files.' : error.message) + '\n' + usage,
    };
  }
}
