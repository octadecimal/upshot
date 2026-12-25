import { z } from 'zod';
import { activityPlanSchema } from '../../shared/activity-report.ts';
import { sliceReportSchema } from '../../shared/project.ts';
import { executionEnvironmentSchema } from '../../shared/values.ts';

import { pull, pulls } from "../../shared/checks.ts";
import { homedir } from 'node:os';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import {
  clearCapacity,
  listCapacity,
  mergeCapacityEvidence,
  readPersistedCapacity,
  saveCapacity,
} from './capacity-store.ts';
import { codexCapacity } from '../routing/index.ts';
import { resolveHooksStatus, setActivityHooks } from './hooks-config.ts';
import {
  assignmentStates,
  type Attempt,
  MAX_NOTE_LENGTH,
  printableField,
  publishObservation,
  readObservations,
  runIdPattern,
  sliceRefPattern,
  t3AttemptPattern,
  tokenPattern,
} from './observations.ts';
import { arraySchema, errorCode, errorMessage, recordSchema } from './input.ts';
import { openRegistry, readLocalJson, type Registry } from './registry.ts';
import { buildDashboardInsights, buildDashboardSnapshot } from './snapshot.ts';
import { publishT3Sessions } from './t3-reconciliation.ts';

const usage = [
  'Usage: upshot dashboard register ROOT [--name NAME]',
  '       upshot dashboard list',
  '       upshot dashboard resolve [PATH]',
  '       upshot dashboard move ID_OR_OLD_ROOT NEW_ROOT [--confirm]',
  '       upshot dashboard remove ID_OR_ROOT',
  '       upshot dashboard publish --run RUN_UUID --slice PLAN/ID --report queued|dependency|ci|approval|resumed|cancelled|reset [--observed-at MS] [--project ID | --project-path PATH]',
  '       upshot dashboard publish --run RUN_UUID --slice PLAN/ID[,PLAN/ID] --pull-request OWNER/REPO#NUMBER [--withdraw] [--project ID | --project-path PATH]',
  '       upshot dashboard publish FILE [--worktree PATH]',
  '       upshot dashboard publish --run RUN_UUID --id TASK_ID --attempt ATTEMPT_ID --state STATE [--project ID | --project-path PATH] [--kind plan|review] [--slice PLAN/ID | --plan PLAN] [--execution-environment ID] [--t3-attempt DIGEST] [--verified-child DIGEST] [--title TEXT] [--model MODEL_ID] [--actual-model MODEL_ID] [--harness HARNESS] [--worktree PATH] [--started-at MS] [--ended-at MS] [--observed-at MS] [--note TEXT] [--rationale TEXT] [--subscription TEXT] [--pool POOL_ID]...',
  '       upshot dashboard t3-publish FILE',
  '       upshot dashboard capacity save --provider <codex|claude|antigravity|manual> FILE',
  '       upshot dashboard capacity list',
  '       upshot dashboard capacity clear [--provider <codex|claude|antigravity|manual>] [--scope SCOPE | --all]',
  '       upshot dashboard hooks status [--harness <claude|antigravity|codex|all>]',
  '       upshot dashboard hooks enable [--harness <claude|antigravity|codex|all>]',
  '       upshot dashboard hooks disable [--harness <claude|antigravity|codex|all>]',
  '       upshot dashboard snapshot [--project ID_OR_ROOT] [--observations FILE | --codex-capacity FILE] [--demo] [--insights]',
  '       upshot dashboard serve [--demo] [--open | --no-open]',
  '       upshot dashboard status',
  '       upshot dashboard stop',
].join('\n');

const options: Readonly<Record<string, ParseArgsOptionsConfig>> = {
  register: { name: { type: 'string' } },
  move: { confirm: { type: 'boolean' } },
  resolve: {},
  publish: {
    'pull-request': { type: 'string' }, withdraw: { type: 'boolean' },
    project: { type: 'string' },
    'project-path': { type: 'string' },
    report: { type: 'string' },
    run: { type: 'string' },
    id: { type: 'string' },
    attempt: { type: 'string' },
    state: { type: 'string' },
    kind: { type: 'string' },
    slice: { type: 'string' },
    plan: { type: 'string' },
    'execution-environment': { type: 'string' },
    't3-attempt': { type: 'string' },
    'verified-child': { type: 'string' },
    title: { type: 'string' },
    model: { type: 'string' },
    'actual-model': { type: 'string' },
    harness: { type: 'string' },
    worktree: { type: 'string' },
    'started-at': { type: 'string' },
    'ended-at': { type: 'string' },
    'observed-at': { type: 'string' },
    note: { type: 'string' },
    rationale: { type: 'string' },
    subscription: { type: 'string' },
    pool: { type: 'string', multiple: true },
  },
  't3-publish': {},
  snapshot: {
    project: { type: 'string' },
    observations: { type: 'string' },
    'codex-capacity': { type: 'string' },
    demo: { type: 'boolean' },
    synthetic: { type: 'boolean' },
    insights: { type: 'boolean' },
    stage: { type: 'boolean' },
  },
};

const capacityOptions: Readonly<Record<string, ParseArgsOptionsConfig>> = {
  save: { provider: { type: 'string' } },
  list: {},
  clear: {
    provider: { type: 'string' },
    scope: { type: 'string' },
    all: { type: 'boolean' },
  },
};

const valuesSchema = z.object({
  provider: z.string().optional(), scope: z.string().optional(), all: z.boolean().optional(),
  name: z.string().optional(), confirm: z.boolean().optional(), project: z.string().optional(), 'project-path': z.string().optional(),
  observations: z.string().optional(), 'codex-capacity': z.string().optional(), demo: z.boolean().optional(),
  synthetic: z.boolean().optional(), insights: z.boolean().optional(), stage: z.boolean().optional(),
  'pull-request': z.string().optional(), withdraw: z.boolean().optional(),
  report: z.string().optional(), run: z.string().optional(), id: z.string().optional(), attempt: z.string().optional(), state: z.string().optional(),
  kind: z.string().optional(), slice: z.string().optional(), title: z.string().optional(), model: z.string().optional(),
  plan: z.string().optional(), 'execution-environment': z.string().optional(), 't3-attempt': z.string().optional(),
  'verified-child': z.string().optional(),
  'actual-model': z.string().optional(), harness: z.string().optional(), worktree: z.string().optional(),
  'started-at': z.string().optional(), 'ended-at': z.string().optional(), 'observed-at': z.string().optional(),
  note: z.string().optional(), rationale: z.string().optional(), subscription: z.string().optional(), pool: z.array(z.string()).optional(),
});
type Values = z.infer<typeof valuesSchema>;

function runCapacity(registry: Registry, [action, ...rest]: readonly string[], now: number) {
  const flags = action !== undefined && Object.hasOwn(capacityOptions, action) ? capacityOptions[action] : undefined;
  if (!flags) {
    throw new Error('Invalid dashboard capacity command.');
  }
  const parsed = parseArgs({ args: rest, allowPositionals: action === 'save', options: flags });
  const values = valuesSchema.parse(parsed.values);
  const [file] = parsed.positionals;
  const { positionals } = parsed;
  if (action === 'save' && positionals.length === 1 && file !== undefined) {
    if (!values.provider) throw new Error('Capacity save requires --provider.');
    return saveCapacity(registry.store, values.provider, readLocalJson(file), now);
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

function runHooks(registry: Registry, [action, ...rest]: readonly string[]) {
  if (action === undefined || !hooksActions.has(action)) {
    throw new Error('Invalid dashboard hooks command.');
  }
  const { values } = parseArgs({
    args: rest,
    allowPositionals: false,
    options: { harness: { type: 'string' } },
  });
  const harness = values.harness ?? 'all';
  if (action === 'status') return resolveHooksStatus(registry.store, { harness });
  return setActivityHooks(registry.store, action === 'enable', { harness });
}

const PUBLISH_FLAG_KEYS: readonly (keyof Values)[] = [
  'project',
  'project-path',
  'report', 'pull-request', 'withdraw',
  'run',
  'id',
  'attempt',
  'state',
  'kind',
  'slice',
  'plan',
  'execution-environment',
  't3-attempt',
  'verified-child',
  'title',
  'model',
  'actual-model',
  'harness',
  'started-at',
  'ended-at',
  'observed-at',
  'note',
  'rationale',
  'subscription',
  'pool',
];

function parseTimestampFlag(raw: unknown, flagName: string, maxBound: number) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new Error(`Invalid ${flagName}: expected non-negative integer epoch milliseconds.`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0 || value > maxBound) {
    throw new Error(`Invalid ${flagName}: timestamp must be between 0 and now.`);
  }
  return value;
}

function publishProject(registry: Registry, values: Values) {
  if (values['project-path'] !== undefined) {
    const projectPath = values['project-path'];
    if (!projectPath.trim() || projectPath.startsWith('\\\\') || /^[\\/]{2}/.test(projectPath)) {
      throw new Error('Invalid --project-path: expected a local non-UNC path.');
    }
  }
  if (values.worktree !== undefined) {
    const precheck = registry.inspectWorktree(values.worktree);
    if (!precheck.ok) {
      throw new Error(
        precheck.reason === 'unc'
          ? 'Invalid --worktree: expected a local non-UNC path.'
          : 'Invalid --worktree: expected an existing local Git checkout.',
      );
    }
  }

  let projectId;
  if (values.project !== undefined) {
    if (!values.project.trim()) {
      throw new Error('Invalid --project: expected a registered project ID.');
    }
    const entry = registry.list().find(item => item.id === values.project);
    if (!entry) {
      throw new Error('Invalid --project: project is not registered.');
    }
    projectId = entry.id;
  } else {
    const resolved = registry.resolve(values['project-path'] ?? values.worktree ?? process.cwd());
    if (resolved.ambiguous) {
      throw new Error('Ambiguous dashboard project registration for path; pass --project ID explicitly.');
    }
    if (!resolved.registered || !resolved.project) {
      return null;
    }
    projectId = resolved.project.id;
  }
  return projectId;
}

function runPublish(registry: Registry, values: Values, positionals: string[], now: number) {
  if (positionals.length > 1) {
    throw new Error('Invalid dashboard publish command.');
  }
  if (positionals.length === 1) {
    if (PUBLISH_FLAG_KEYS.some(key => values[key] !== undefined)) {
      throw new Error('Cannot combine positional FILE with single-line publish flags.');
    }
    const [file] = positionals;
    if (file === undefined) throw new Error('Invalid dashboard publish command.');
    const payload = readLocalJson(file);
    const publication = recordSchema.safeParse(payload).data;
    if (values.worktree !== undefined && publication) {
      const derivedKey = registry.linkedWorktreeKey(values.worktree, publication['projectId']);
      const assignments = arraySchema.safeParse(publication['assignments']).data;
      if (derivedKey && assignments) {
        publication['assignments'] = assignments.map(value => {
          const record = recordSchema.safeParse(value).data;
          return record && record['worktreeKey'] === undefined ? { ...record, worktreeKey: derivedKey } : value;
        });
      }
    }
    return publishObservation(registry, payload, now);
  }

  if (typeof values.run !== 'string' || !runIdPattern.test(values.run)) {
    throw new Error('Invalid --run: expected a lowercase UUID.');
  }
  const observedAt = values['observed-at'] !== undefined
    ? parseTimestampFlag(values['observed-at'], '--observed-at', now)
    : now;
  const unregistered = { published: false, skipped: true, reason: 'unregistered' };
  if (values['pull-request'] !== undefined || values.withdraw) {
    const allowed = new Set(['project', 'project-path', 'run', 'slice', 'pull-request', 'withdraw']);
    const match = /^([^#]+)#([1-9]\d*)$/.exec(values['pull-request'] ?? '');
    const item = pull.safeParse({ repository: match?.[1], number: Number(match?.[2]), run: values.run,
      refs: values.slice?.split(','), published: now });
    if (!item.success || !pulls.safeParse([item.data]).success || Object.keys(values).some(key => !allowed.has(key))) {
      throw new Error('Invalid pull request association.');
    }
    const id = publishProject(registry, values);
    if (!id) return unregistered;
    registry.publishPull(id, item.data, values.withdraw === true);
    return { published: true };
  }
  if (values.report !== undefined) {
    const allowed = new Set(['project', 'project-path', 'run', 'report', 'slice', 'observed-at']);
    if (Object.keys(values).some(key => !allowed.has(key)) || !values.slice || !sliceRefPattern.test(values.slice)) {
      throw new Error('A --report requires --slice and cannot include assignment flags.');
    }
    if (!sliceReportSchema.shape.state.safeParse(values.report).success) throw new Error('Invalid --report.');
    const projectId = publishProject(registry, values);
    if (!projectId) return unregistered;
    const reports = [{ sliceRef: values.slice, at: observedAt, state: values.report }];
    return { published: true, ...publishObservation(registry, {
      version: 1, projectId, runId: values.run, observedAt, assignments: [], reports,
    }, now) };
  }
  if (typeof values.id !== 'string' || !tokenPattern.test(values.id)) {
    throw new Error('Invalid --id: expected a valid token.');
  }
  if (typeof values.attempt !== 'string' || !tokenPattern.test(values.attempt)) {
    throw new Error('Invalid --attempt: expected a valid token.');
  }
  if (typeof values.state !== 'string' || !assignmentStates.includes(values.state)) {
    throw new Error(`Invalid --state: expected one of ${assignmentStates.join(', ')}.`);
  }
  if (values.kind !== undefined && values.kind !== 'plan' && values.kind !== 'review') {
    throw new Error('Invalid --kind: expected "plan" or "review" (omit for implementation).');
  }
  if (values.slice !== undefined && !sliceRefPattern.test(values.slice)) {
    throw new Error('Invalid --slice: expected <plan>/<id>.');
  }
  if (values.plan !== undefined && (values.kind !== 'plan' || values.slice !== undefined || !activityPlanSchema.safeParse(values.plan).success)) {
    throw new Error('Invalid --plan: expected a plan key with --kind plan and no --slice.');
  }
  if (values['execution-environment'] !== undefined && !executionEnvironmentSchema.safeParse(values['execution-environment']).success) {
    throw new Error('Invalid --execution-environment: expected a verified environment ID.');
  }
  if (values['t3-attempt'] !== undefined && !t3AttemptPattern.test(values['t3-attempt'])) {
    throw new Error('Invalid --t3-attempt: expected the T3 thread/run digest.');
  }
  if (values['verified-child'] !== undefined && (!/^[a-f0-9]{64}$/.test(values['verified-child']) || values.state !== 'started'
    || (values['t3-attempt'] !== undefined && values['execution-environment'] === undefined))) {
    throw new Error('Invalid --verified-child: expected a digest for a confirmed running child with its verified T3 environment when applicable.');
  }
  if (values.title !== undefined && printableField(values.title, 160) === undefined) {
    throw new Error('Invalid --title: expected printable text (1-160 chars, no control characters).');
  }
  if (values.model !== undefined && !tokenPattern.test(values.model)) {
    throw new Error('Invalid --model: expected a valid token.');
  }
  if (values['actual-model'] !== undefined && !tokenPattern.test(values['actual-model'])) {
    throw new Error('Invalid --actual-model: expected a valid token.');
  }
  if (values.harness !== undefined && !tokenPattern.test(values.harness)) {
    throw new Error('Invalid --harness: expected a valid token.');
  }
  if (values.subscription !== undefined && printableField(values.subscription, 80) === undefined) {
    throw new Error('Invalid --subscription: expected printable text (1-80 chars, no control characters).');
  }
  if (values.note !== undefined && printableField(values.note, MAX_NOTE_LENGTH) === undefined) {
    throw new Error('Invalid --note: expected printable text (1-120 chars, no control characters).');
  }
  if (values.rationale !== undefined && printableField(values.rationale, 400) === undefined) {
    throw new Error('Invalid --rationale: expected printable text (1-400 chars, no control characters).');
  }
  if (values.pool !== undefined) {
    for (const poolId of values.pool) {
      if (!tokenPattern.test(poolId)) {
        throw new Error('Invalid --pool: expected valid pool token(s).');
      }
    }
  }
  const startedAt = values['started-at'] !== undefined
    ? parseTimestampFlag(values['started-at'], '--started-at', now)
    : undefined;
  const isTerminal = assignmentStates.indexOf(values.state) >= 3;
  const endedAt = values['ended-at'] !== undefined
    ? parseTimestampFlag(values['ended-at'], '--ended-at', now)
    : isTerminal ? observedAt : undefined;
  if (startedAt !== undefined && endedAt !== undefined && endedAt < startedAt) {
    throw new Error('Invalid --ended-at: cannot be earlier than --started-at.');
  }
  const projectId = publishProject(registry, values);
  if (!projectId) return unregistered;
  let worktreeKey;
  if (values.worktree !== undefined) {
    const inspected = registry.inspectWorktree(values.worktree, projectId);
    if (!inspected.ok) {
      throw new Error('Invalid --worktree: checkout does not belong to the target registered project.');
    }
    worktreeKey = inspected.worktreeKey;
  }

  const assignment: Attempt = {
    id: values.id,
    attemptId: values.attempt,
    state: values.state,
    observedAt,
  };
  if (values.kind !== undefined) assignment.kind = values.kind;
  if (values.slice !== undefined) assignment.sliceRef = values.slice;
  if (values.plan !== undefined) assignment.planKey = values.plan;
  if (values['execution-environment'] !== undefined) assignment.executionEnvironment = values['execution-environment'];
  if (values['t3-attempt'] !== undefined) assignment.t3AttemptId = values['t3-attempt'];
  if (values['verified-child'] !== undefined) assignment.verifiedChild = values['verified-child'];
  if (values.title !== undefined) assignment.title = values.title;
  if (values.model !== undefined) assignment.modelId = values.model;
  if (values['actual-model'] !== undefined) assignment.actualModelId = values['actual-model'];
  if (values.harness !== undefined) assignment.harness = values.harness;
  if (values.subscription !== undefined) assignment.subscription = values.subscription;
  if (values.note !== undefined) assignment.note = values.note;
  if (values.rationale !== undefined) assignment.rationale = values.rationale;
  if (values.pool !== undefined) assignment.poolIds = values.pool;
  if (worktreeKey !== undefined) assignment.worktreeKey = worktreeKey;
  if (startedAt !== undefined) assignment.startedAt = startedAt;
  if (endedAt !== undefined) assignment.endedAt = endedAt;

  const result = publishObservation(
    registry,
    { version: 1, projectId, runId: values.run, observedAt, assignments: [assignment] },
    now,
    {
      ...(values.state === 'started' && startedAt === undefined ? { defaultStartedAt: true } : {}),
      validateEndedAfterStarted: true,
    },
  );
  return { published: true, ...result };
}

/** The registration has another form of ID after a move, which a version from before this command refuses for every project. */
const MOVE_NOTICE = 'After a move, an Upshot of version 5.2.0 or older on this PC stops reading every project, not only this one. '
  + 'Its Dashboard commands, activity hooks, inbox and sharing all stop until it is updated.';

function runMove(registry: Registry, project: string, to: string, confirmed: boolean) {
  const result = registry.move(project, to, confirmed);
  if (confirmed) return { code: 0, stdout: JSON.stringify(result, null, 2), stderr: '' };
  return {
    code: 2,
    stdout: JSON.stringify({ ...result, notice: MOVE_NOTICE }, null, 2),
    stderr: 'Nothing was changed. Check both folders and the notice, then run the same command with --confirm.',
  };
}

async function prepareSnapshotForCli(registry: Registry, values: Values, now: number) {
  const isSynthetic = values.demo === true || values.synthetic === true;
  const includeInsights = values.insights === true;
  if (isSynthetic && includeInsights) {
    throw new Error('Cannot combine --insights with --demo.');
  }
  const entries = registry.list();
  const selected = values.project === undefined ? undefined : registry.find(values.project, entries);
  const input = values.observations === undefined
    ? readObservations(registry.store, entries, now)
    : readLocalJson(values.observations);
  const evidence = recordSchema.safeParse(input).data;
  if (evidence?.['version'] !== 1) throw new Error('Unsupported dashboard observations.');

  let persisted = null;
  if (!isSynthetic) {
    try {
      persisted = readPersistedCapacity(registry.store, now);
    } catch {
      persisted = null;
    }
  }
  let overlay: Record<string, unknown> | null = null;
  let overlayIds: string[] = [];
  if (values.observations === undefined && values['codex-capacity'] !== undefined) {
    const converted = codexCapacity(readLocalJson(values['codex-capacity']), now);
    overlay = { ...converted, overlay: true };
    overlayIds = converted.pools.map(pool => pool.id);
  } else if (values.observations !== undefined) {
    if (evidence['capacity']) {
      overlay = { ...recordSchema.safeParse(evidence['capacity']).data, overlay: true };
    }
  }

  if (persisted || overlay) {
    const merged = mergeCapacityEvidence(persisted, overlay);
    evidence['capacity'] = merged;
    const mergedIds = new Set(merged.pools.map(pool => pool.id));
    const extraPools = [
      ...(persisted ? persisted.pools.map(pool => pool.id).filter(id => mergedIds.has(id)) : []),
      ...overlayIds.filter(id => mergedIds.has(id)),
    ];
    if (extraPools.length > 0) {
      evidence['workspacePoolIds'] = [...new Set([...(arraySchema.safeParse(evidence['workspacePoolIds']).data ?? []), ...extraPools])];
    }
  }

  const snapshot = buildDashboardSnapshot(entries, evidence, selected?.id, now);
  return { snapshot: includeInsights ? { ...snapshot, insights: await buildDashboardInsights(entries, homedir(), now) } : snapshot };
}

export async function runDashboard([command, ...args]: readonly string[]) {
  try {
    const registry = openRegistry();
    const now = Date.now();
    let output;
    let stderr = '';
    if (command === 'capacity') {
      output = runCapacity(registry, args, now);
    } else if (command === 'hooks') {
      output = runHooks(registry, args);
      const hooksAction = args[0];
      const status = recordSchema.safeParse(output).data;
      const hooksError = hooksAction === 'disable'
        ? status?.['deregistrationError']
        : hooksAction === 'enable'
          ? status?.['registrationError']
          : null;
      if (typeof hooksError === 'string' && hooksError) {
        return {
          code: 2,
          stdout: JSON.stringify(output, null, 2),
          stderr: hooksError + '\n',
        };
      }
    } else {
      const parsed = parseArgs({
        args,
        allowPositionals: true,
        options: command !== undefined && Object.hasOwn(options, command) ? options[command] ?? {} : {},
      });
      const values = valuesSchema.parse(parsed.values);
      const { positionals } = parsed;
      const [project, folder] = positionals;
      if (command === 'list' && positionals.length === 0) output = registry.list();
      else if (command === 'resolve' && positionals.length <= 1) output = registry.resolve(project);
      else if (command === 'register' && positionals.length === 1 && project !== undefined) output = registry.register(project, values.name);
      else if (command === 'move' && positionals.length === 2 && project !== undefined && folder !== undefined) {
        return runMove(registry, project, folder, values.confirm === true);
      } else if (command === 'remove' && positionals.length === 1 && project !== undefined) output = registry.remove(project);
      else if (command === 'publish') {
        output = runPublish(registry, values, positionals, now);
      } else if (command === 't3-publish' && positionals.length === 1 && project !== undefined) {
        output = publishT3Sessions(registry, readLocalJson(project), now);
      } else if (command === 'snapshot' && positionals.length === 0) {
        if (values.stage) throw new Error('--stage was removed. Use upshot dashboard serve for the live page.');
        if (values.synthetic) stderr = 'Use --demo in place of --synthetic.\n';
        output = await prepareSnapshotForCli(registry, values, now);
      } else {
        throw new Error('Invalid dashboard command.');
      }
    }
    return { code: 0, stdout: JSON.stringify(output, null, 2), stderr };
  } catch (error) {
    return {
      code: 2,
      stdout: '',
      stderr: (errorCode(error) ? 'Could not read or update local dashboard files.' : errorMessage(error)) + '\n' + usage,
    };
  }
}
