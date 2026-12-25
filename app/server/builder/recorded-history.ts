import type { AvailableProject, SliceReport } from "../../shared/project.ts";
import { HISTORY_AGE, type HistoryEvent, type HistoryEvidence, historyEvidence } from "../../shared/timeline-history.ts";
import { checkoutName, HOOK_HARNESS_CONFIG, HOOK_HARNESSES, type ObservedAttempt, readHistoryRuns, readHooksConfig } from "../library/index.ts";
import { activityKey } from "./activity-report.ts";
import type { HistorySamples } from "./history-samples.ts";

type Runs = Awaited<ReturnType<typeof readHistoryRuns>>;
interface LocalTitles {
  plans: readonly Pick<AvailableProject["plans"][number], "name" | "title">[];
  slices: readonly Pick<AvailableProject["slices"][number], "ref" | "title">[];
}

interface Source {
  store: string;
  project: string;
  /** The registered folder, or null when the registration cannot be read. */
  root: string | null;
  key: Uint8Array;
  now: number;
  titles?: LocalTitles;
  samples?: ReturnType<HistorySamples["read"]>;
  signal: AbortSignal;
}

function plainTitle(title: string | undefined): string | null {
  const text = title?.replace(/\p{C}/gu, " ").trim().slice(0, 160).toWellFormed().trimEnd();
  return text === "" ? null : text ?? null;
}

function titleLookup(titles: LocalTitles | undefined) {
  const plans = new Map(titles?.plans.map(plan => [plan.name, plainTitle(plan.title)]));
  const slices = new Map(titles?.slices.map(slice => [slice.ref, plainTitle(slice.title)]));
  return (plan: string | undefined, ref: string | undefined): Pick<HistoryEvidence, "plan" | "slice"> => {
    const [planKey, sliceKey] = ref?.split("/") ?? [plan];
    return { plan: planKey ? [planKey, plans.get(`${planKey}.md`) ?? null] : null,
      slice: planKey && sliceKey && ref ? [sliceKey, slices.get(ref) ?? null] : null };
  };
}

function endState(state: string) {
  return state === "completed" || state === "cancelled" || state === "failed" ? state : undefined;
}

function assignmentEvents(record: ObservedAttempt, before: number, cutoff: number): HistoryEvent[] {
  const events: HistoryEvent[] = [];
  const { queuedAt, startedAt, endedAt, observedAt, state } = record;
  const eligible = (at: number | undefined): at is number => at !== undefined && at <= observedAt && at <= before && at > cutoff;
  if (eligible(queuedAt) && queuedAt <= (startedAt ?? Infinity)) events.push(["transition", queuedAt, "queued"]);
  if (eligible(startedAt) && startedAt <= (endedAt ?? Infinity)) events.push(["start", startedAt]);
  if ((state === "started" || state === "pending") && eligible(observedAt)) events.push(["sample", observedAt, observedAt, state]);
  const end = endState(state);
  if (end && eligible(endedAt) && endedAt >= (startedAt ?? 0)) events.push(["end", endedAt, end]);
  return events;
}

/** A slice's coordinator events belong to its current reporting run until the next run takes over. */
function coordinatorReports(runs: Runs["runs"]) {
  const bySlice = new Map<string, { run: string; events: SliceReport[]; first: number }[]>();
  for (const run of runs) for (const [ref, reports] of Map.groupBy(run.reports, row => row.sliceRef)) {
    const events = reports.toSorted((a, b) => a.at - b.at);
    const entry = { run: run.runId, events, first: events[0]?.at ?? 0 };
    const groups = bySlice.get(ref);
    if (groups) groups.push(entry);
    else bySlice.set(ref, [entry]);
  }
  return [...bySlice].flatMap(([ref, groups]) => {
    groups.sort((a, b) => a.first - b.first || a.run.localeCompare(b.run));
    return groups.map(({ run, events }, i) => ({ ref, run, events: events.filter(event => event.at < (groups[i + 1]?.first ?? Infinity)) }));
  });
}

interface Candidate {
  row: HistoryEvidence;
  record: ObservedAttempt;
  before: number;
}

function withinAttempt(candidate: Candidate, at: number): boolean {
  return at >= candidate.record.firstObservedAt && at <= candidate.before;
}

function matchesT3Hints(record: ObservedAttempt, sessionKey: string | undefined, checkout: string, checkoutOf: (record: ObservedAttempt) => string): boolean {
  // The CLI can publish the exact attempt before reconciliation supplies checkout and session hints.
  return (record.sessionKey === undefined || record.sessionKey === sessionKey)
    && (record.worktreeKey === undefined || checkoutOf(record) === checkout);
}

/** Construct the feed from project-local records and verified sample spans only. */
export async function readLocalHistory({ store, project, root, key, now, titles, samples, signal }: Source) {
  const input = await readHistoryRuns(store, project, now, signal);
  signal.throwIfAborted();
  const checkoutOf = ({ worktreeKey }: ObservedAttempt) => checkoutName({ id: project, path: root ?? "" }, worktreeKey);
  let { rejected, missing } = input;
  missing += samples?.missing ?? 0;
  let omittedEvents = samples?.omittedEvents ?? 0;
  let omittedGroups = samples?.omittedGroups ?? 0;
  const cutoff = now - HISTORY_AGE;
  const reference = titleLookup(titles);
  const evidence: HistoryEvidence[] = [];
  const config = readHooksConfig(store);
  const hooks = new Set(HOOK_HARNESSES.filter(harness => {
    const { key, envVar } = HOOK_HARNESS_CONFIG[harness];
    const override = process.env[envVar];
    return override !== "0" && (override === "1" || config[key]);
  }).map(harness => `${harness}-hook`));
  const reports = coordinatorReports(input.runs);
  const resets = new Map<string, number[]>();
  const seen = new Map<string, HistoryEvidence>();
  function add(row: HistoryEvidence) {
    if (!row.events.length) return;
    row.events = [...new Map(row.events.map(event => [JSON.stringify(event), event])).values()];
    if (row.events.length > 1024) {
      omittedGroups++;
      omittedEvents += row.events.length;
      return;
    }
    if (!historyEvidence.safeParse(row).success) { rejected++; return; }
    const prior = seen.get(row.attempt);
    if (prior) {
      if (prior.role !== row.role || prior.execution !== row.execution || JSON.stringify(prior.slice) !== JSON.stringify(row.slice)
        || JSON.stringify(prior.plan) !== JSON.stringify(row.plan)) { rejected++; return; }
      const unique = new Map([...prior.events, ...row.events].map(event => [JSON.stringify(event), event]));
      if (unique.size <= 1024) prior.events = [...unique.values()];
      else omittedEvents += unique.size - prior.events.length;
      return;
    }
    seen.set(row.attempt, row);
    evidence.push(row);
  }

  for (const { ref, run, events } of reports) {
    const boundaries = events.filter(row => row.state === "reset").map(row => row.at);
    if (boundaries.length) resets.set(ref, [...resets.get(ref) ?? [], ...boundaries]);
    const transitions = events.filter(row => row.at > cutoff).map(({ at, state }): HistoryEvent => ["transition", at, state]);
    add({ ...reference(undefined, ref), attempt: activityKey(key, "history-transition", run, ref),
      run: activityKey(key, "coordinator-run", run), role: "coordinator", execution: "unknown", events: transitions });
  }

  const candidates = new Map<string, Candidate[]>();
  const records: HistoryEvidence[] = [];
  const nativeTurns = new Map<string, HistoryEvidence>();
  for (const run of input.runs.toSorted((a, b) => a.runId.localeCompare(b.runId))) {
    const runKey = activityKey(key, "coordinator-run", run.runId);
    for (const record of run.assignments) {
      const { kind, source, id, attemptId, sessionKey, t3AttemptId, executionEnvironment, sliceRef, planKey } = record;
      if (kind === "session" && (source === "t3" ? !sessionKey : !source || !hooks.has(source))) continue;
      const reset = sliceRef === undefined ? undefined : resets.get(sliceRef)?.find(at => at >= record.firstObservedAt);
      const before = Math.min(reset ?? Infinity, endState(record.state) ? record.endedAt ?? record.observedAt : Infinity);
      const execution = kind === "session" ? "reporter" : executionEnvironment === undefined ? "unknown" : activityKey(key, "environment", executionEnvironment);
      // Native turns use the exact assignment identity that the live report emits.
      const attempt = source === "t3" ? activityKey(key, "t3-attempt", attemptId) : activityKey(key, "assignment", run.runId, id, attemptId);
      const role = kind === "session" ? "session" : kind === "plan" ? "planning" : kind === "review" ? "review" : "implementation";
      if (record.observedAt > cutoff && ((record.startedAt ?? 0) > record.observedAt || (record.endedAt ?? 0) > record.observedAt ||
        (record.endedAt ?? Infinity) < (record.startedAt ?? 0))) rejected++;
      const row = { ...reference(planKey, sliceRef), attempt, run: runKey, role, execution, events: assignmentEvents(record, before, cutoff) } satisfies HistoryEvidence;
      if (kind === "session" && source !== "t3" && sessionKey) {
        const identity = JSON.stringify([source, sessionKey, id, attemptId, checkoutOf(record)]);
        const prior = nativeTurns.get(identity);
        if (prior) { prior.events.push(...row.events); continue; }
        nativeTurns.set(identity, row);
      }
      records.push(row);
      const binding = kind === "session" && source === "t3" ? attemptId : t3AttemptId;
      if (binding && before > cutoff) {
        const candidate = { record, row, before };
        const existing = candidates.get(binding);
        if (existing) existing.push(candidate);
        else candidates.set(binding, [candidate]);
      }
    }
  }

  const sampled = Map.groupBy(samples?.samples ?? [], row => row.sample.attemptId);
  const joinedSessions = new Set<HistoryEvidence>();
  for (const group of candidates.values()) {
    const sessions = group.filter(candidate => candidate.record.source === "t3");
    const [session] = sessions;
    if (!session || sessions.length > 1) continue;
    const checkout = checkoutOf(session.record);
    const owners = group.filter(owner => owner.record.kind !== "session"
      && matchesT3Hints(owner.record, session.record.sessionKey, checkout, checkoutOf));
    const [owner] = owners;
    if (!owner || owners.length > 1) continue;
    const environments = new Set(sampled.get(session.record.attemptId)?.filter(({ sample }) => !sample.crossEnvironmentParent
      && sample.sessionKey === session.record.sessionKey && sample.checkout === checkout)
      .flatMap(({ sample }) => sample.executionEnvironment ?? []));
    if (environments.size > 1 || (environments.size > 0 && owner.record.executionEnvironment !== undefined
      && !environments.has(owner.record.executionEnvironment))) continue;
    const events = session.row.events.filter(event => withinAttempt(owner, event[1])
      && (event[0] !== "sample" || withinAttempt(owner, event[2])));
    if (!events.length) continue;
    joinedSessions.add(session.row);
    if (events.length < session.row.events.length) missing++;
    const hasStart = owner.row.events.some(event => event[0] === "start");
    const hasEnd = owner.row.events.some(event => event[0] === "end");
    owner.row.events.push(...events.filter(event => !(event[0] === "start" && hasStart) && !(event[0] === "end" && hasEnd)));
  }
  for (const { sample, spans } of samples?.samples ?? []) {
    const { attemptId, sessionKey, checkout, executionEnvironment, crossEnvironmentParent } = sample;
    const execution = executionEnvironment === undefined ? "reporter" : activityKey(key, "environment", executionEnvironment);
    const possible = candidates.get(attemptId) ?? [];
    const matches = possible.filter(({ record }) => {
      if (!matchesT3Hints(record, sessionKey, checkout, checkoutOf)) return false;
      return record.kind === "session" ? !crossEnvironmentParent && checkoutOf(record) === checkout
        : record.executionEnvironment === undefined || record.executionEnvironment === executionEnvironment;
    });
    const owned = matches.filter(({ record }) => record.kind !== "session");
    const eligible = owned.length ? owned : matches;
    if (eligible.length > 1 || (crossEnvironmentParent && !owned.length)) { missing++; continue; }
    const match = eligible[0];
    if (match) {
      const executions = new Set(sampled.get(attemptId)?.map(row => row.sample.executionEnvironment));
      if (!match.record.executionEnvironment && executions.size > 1) { missing++; continue; }
      const before = match.row.events.length;
      const within = (at: number) => withinAttempt(match, at);
      for (const [, first, last, state] of spans) {
        if (within(first) && within(last)) match.row.events.push(["sample", first, last, state]);
        else {
          if (within(first)) match.row.events.push(["sample", first, first, state]);
          if (last !== first && within(last)) match.row.events.push(["sample", last, last, state]);
          missing++;
        }
      }
      if (before < match.row.events.length && match.row.execution === "unknown") match.row.execution = execution;
    } else if (!possible.length) {
      const attempt = activityKey(key, "t3-attempt", attemptId);
      add({ attempt, run: attempt, plan: null, slice: null, role: "session", execution, events: [...spans] });
    } else missing++;
  }
  for (const row of records) if (!joinedSessions.has(row)) add(row);
  return { kind: "history" as const, readAt: now, evidence, missing, rejected, omittedEvents, omittedGroups };
}
