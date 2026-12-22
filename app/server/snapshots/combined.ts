import type { ActivityAssignment, ActivityReport, ActivitySample, ActivityTransition } from "../../shared/activity-report.ts";
import type { MachineWait, SubagentCount } from "../../shared/project.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
type Reference = Extract<ActivityAssignment, { kind: "current" }>["reference"];
type Phase = Extract<ActivityAssignment, { kind: "current" }>["role"];
type Sample = ActivitySample & { machine: string; expiresAt: number; source: string };

export interface ActivitySource {
  id: string;
  name: string;
  report: ActivityReport;
  deadline: number;
  clockTolerance?: number;
}

interface Evidence {
  source: ActivitySource;
  row: ActivityAssignment;
}

export interface CombinedWork {
  key: string;
  source: string;
  reporter: string;
  group: string | undefined;
  reference: Reference;
  role: Phase;
  sampled?: true;
  attributionConflict?: true;
  state: "reserved" | "pending" | "started";
  machine: string | null;
  observedAt: number;
  startedAt: number | undefined;
  expiresAt: number;
  machineExpiresAt?: number | undefined;
}

function owner({ source, row }: Evidence): string {
  return JSON.stringify([source.id, row.runKey, row.assignmentKey]);
}

function group(source: string, row: Pick<ActivityTransition, "runKey" | "sliceRef">): string {
  return JSON.stringify([source, row.runKey, row.sliceRef]);
}

function assignmentGroup({ source, row }: Evidence): string | undefined {
  return row.kind !== "suppression" && row.reference.kind === "slice"
    ? group(source.id, { runKey: row.runKey, sliceRef: row.reference.key }) : undefined;
}

function matches({ source, row }: Evidence, sample: Sample): boolean {
  if (row.t3Key !== sample.t3Key) return false;
  if (row.execution.source === "reporter") return source.id === sample.source;
  if (row.execution.source === "environment") {
    return sample.execution.source === "environment" && sample.execution.key === row.execution.key;
  }
  return true;
}

function deadline(source: ActivitySource, observedAt: number, lifetime: number): number {
  return Math.min(source.deadline, observedAt + lifetime - (source.clockTolerance ?? 0));
}

/** Only validated, authenticated sources enter here. It owns no Git state and never writes observations. */
export class CombinedActivity {
  readonly #published = new Map<string, Evidence>();
  readonly #terminals = new Map<string, Evidence & { until: number }>();
  readonly #resets = new Map<string, { source: string; at: number; until: number }>();
  #wall: number | undefined;
  #tick = 0;

  /** Clear ownership only against a successfully read list of current grants. */
  forgetRevoked(allowed: ReadonlySet<string>): void {
    for (const [key, reset] of this.#resets) if (!allowed.has(reset.source)) this.#resets.delete(key);
    for (const [key, terminal] of this.#terminals) if (!allowed.has(terminal.source.id)) this.#terminals.delete(key);
    for (const [key, evidence] of this.#published) if (!allowed.has(evidence.source.id)) this.#published.delete(key);
  }

  collect(sources: readonly ActivitySource[], now: number, tick: number, allowed: ReadonlySet<string> | null = new Set(sources.map(source => source.id))) {
    const at = this.#wall = this.#wall === undefined ? now : Math.max(now, this.#wall + Math.max(0, tick - this.#tick));
    this.#tick = tick;
    if (allowed) this.forgetRevoked(allowed);
    const fresh = sources.filter(source => source.deadline > at);
    const correlationIncomplete = fresh.some(source => source.report.correlationIncomplete);
    const rows = fresh.flatMap(source => source.report.assignments.map(row => ({ source, row })));
    const transitions = fresh.flatMap(source => source.report.transitions.map(row => ({ source, row })));
    const observations = Map.groupBy(rows, assignmentGroup);
    for (const { source, row } of transitions) {
      const reset = row.state === "reset" ? row.at : row.lastResetAt;
      if (reset === undefined) continue;
      const key = group(source.id, row);
      const previous = this.#resets.get(key);
      if (reset < (previous?.at ?? -1)) continue;
      const until = Math.max(reset + 2 * HOUR, previous?.until ?? 0,
        ...((observations.get(key) ?? []).flatMap(({ row }) =>
          row.kind !== "suppression" && row.firstObservedAt <= reset ? [row.observedAt + 2 * HOUR] : [])));
      if (until > at) this.#resets.set(key, { source: source.id, at: reset, until });
    }
    for (const row of rows) {
      const key = assignmentGroup(row);
      const reset = key === undefined ? undefined : this.#resets.get(key);
      if (reset && row.row.kind !== "suppression" && row.row.firstObservedAt <= reset.at) {
        reset.until = Math.max(reset.until, row.row.observedAt + 2 * HOUR);
      }
    }
    for (const [key, reset] of this.#resets) if (reset.until <= at) this.#resets.delete(key);
    for (const [key, terminal] of this.#terminals) {
      if (terminal.until <= at) this.#terminals.delete(key);
    }
    for (const [key, evidence] of this.#published) {
      if (evidence.row.observedAt + 2 * HOUR <= at) this.#published.delete(key);
    }
    for (const evidence of rows) {
      if (evidence.row.kind !== "suppression") this.#published.set(owner(evidence), evidence);
    }
    for (const evidence of rows) {
      const { row } = evidence;
      const key = owner(evidence);
      const previous = this.#published.get(key);
      const until = row.observedAt + HOUR - (evidence.source.clockTolerance ?? 0);
      if (row.kind === "suppression" && until > at && !this.#terminals.has(key)
          && (!previous || (previous.row.t3Key === row.t3Key && previous.row.observedAt <= row.observedAt))) {
        this.#terminals.set(key, { ...evidence, until });
      }
    }

    const assignments = rows.flatMap(evidence => {
      const { row, source } = evidence;
      if (row.kind === "suppression" || deadline(source, row.observedAt, 2 * HOUR) <= at || this.#terminals.has(owner(evidence))) return [];
      const key = assignmentGroup(evidence);
      const reset = key === undefined ? undefined : this.#resets.get(key)?.at;
      return [{ source, row, retired: reset !== undefined && row.firstObservedAt <= reset }];
    });
    const samples = fresh.flatMap(source => source.report.samples.flatMap(row => {
      const expiresAt = deadline(source, row.observedAt, MINUTE);
      return expiresAt <= at ? [] : [{ ...row, expiresAt, machine: source.name, source: source.id }];
    }));
    const byAttempt = Map.groupBy(samples, row => row.t3Key);
    const candidates = Map.groupBy(assignments, ({ row }) => row.t3Key);
    const endings = Map.groupBy(this.#terminals.values(), ({ row }) => row.t3Key);
    const published = Map.groupBy(this.#published.values(), ({ row }) => row.t3Key);
    const environment = Map.groupBy(fresh.flatMap(source => source.report.environments.flatMap(row => {
      const expiresAt = deadline(source, row.observedAt, MINUTE);
      return expiresAt > at ? [{ key: row.key, source, expiresAt }] : [];
    })), row => row.key);
    const claimed = new Set<Sample>();
    const work: CombinedWork[] = [];
    for (const evidence of assignments) {
      const { source, row, retired } = evidence;
      const peers = row.t3Key === undefined ? [] : byAttempt.get(row.t3Key) ?? [];
      const matching = peers.filter(sample => matches(evidence, sample));
      const [sample] = matching;
      const bound = row.execution.source === "environment" ? environment.get(row.execution.key) ?? [] : [];
      const match = sample && matching.length === 1 && bound.length <= 1
        && candidates.get(sample.t3Key)?.filter(candidate => matches(candidate, sample)).length === 1
        && !endings.get(sample.t3Key)?.some(ending => matches(ending, sample)) ? sample : undefined;
      if (match) claimed.add(match);
      if (retired) continue;
      const runGroup = assignmentGroup(evidence);
      const expiry = deadline(source, row.observedAt, HOUR);
      const owners = new Set((row.t3Key === undefined ? [] : candidates.get(row.t3Key) ?? [])
        .filter(candidate => !candidate.retired).map(owner));
      const ambiguous = bound.length > 1 || (!match && (matching.length > 0 || owners.size > 1));
      const verified = !ambiguous && bound.length === 1 ? bound[0] : undefined;
      const machine = ambiguous ? null : row.execution.source === "reporter" ? source.name : match?.machine ?? verified?.source.name ?? null;
      if (row.kind === "current" && expiry > at) {
        work.push({ key: row.assignmentKey, source: source.id, reporter: source.name, group: runGroup, reference: row.reference, role: row.role, state: row.state,
          machine, machineExpiresAt: row.execution.source === "reporter" ? undefined : match?.expiresAt ?? verified?.expiresAt,
          observedAt: row.observedAt, startedAt: row.startedAt, expiresAt: expiry });
      } else if (match) {
        work.push({ key: row.assignmentKey, source: source.id, reporter: source.name, group: runGroup, reference: row.reference, role: row.role, state: match.state,
          machine: match.machine, observedAt: row.observedAt, startedAt: undefined,
          expiresAt: Math.min(match.expiresAt, deadline(source, row.observedAt, 2 * HOUR)) });
      }
    }
    for (const sample of samples) {
      if (sample.boundOnly || claimed.has(sample) || correlationIncomplete) continue;
      const terminal = endings.get(sample.t3Key)?.filter(evidence => matches(evidence, sample));
      const [ended] = terminal ?? [];
      const rivals = published.get(sample.t3Key)?.some(evidence =>
        owner(evidence) !== (ended && owner(ended)) && matches(evidence, sample));
      if (!rivals && ended && terminal?.length === 1 && byAttempt.get(sample.t3Key)?.length === 1
          && this.#published.has(owner(ended))) continue;
      work.push({ key: sample.t3Key, source: sample.source, reporter: sample.machine, group: undefined, reference: { kind: "project" }, role: "session", state: sample.state, sampled: true,
        machine: sample.machine, observedAt: sample.observedAt, startedAt: undefined, expiresAt: sample.expiresAt });
    }
    const waits: MachineWait[] = transitions.flatMap(({ source, row }) => {
      const { state, sliceRef } = row;
      const expiresAt = deadline(source, row.at, HOUR);
      return expiresAt <= at || (state !== "ci" && state !== "approval" && state !== "dependency") ? [] : [{
        id: group(source.id, row), machine: source.name, sliceRef, state, at: row.at, expiresAt,
      }];
    });
    const childUntil = new Map<string, number>();
    const replacements = new Map<CombinedWork, CombinedWork | null>();
    const workByKey = Map.groupBy(work, row => row.key);
    const expires: number[] = [];
    const childSources = fresh.filter(source => source.report.children !== undefined);
    const proofs = childSources.flatMap(source => (source.report.children?.proofs ?? []).flatMap(proof => {
      const until = deadline(source, proof.observedAt, MINUTE);
      return until > at ? [{ ...proof, until, source }] : [];
    }));
    let incomplete = correlationIncomplete || childSources.length < sources.length
      || childSources.some(source => source.report.children?.coverage !== "complete"
        || source.report.children.proofs.some(proof => deadline(source, proof.observedAt, MINUTE) <= at));
    if (!correlationIncomplete) for (const group of Map.groupBy(proofs, proof => proof.key).values()) {
      const [first] = group;
      if (!first) continue;
      const bindings = (first.t3 ? candidates.get(first.key) ?? []
        : assignments.filter(({ source, row }) => group.some(proof => proof.source.id === source.id && proof.assignment === row.assignmentKey
          && row.kind === "current" && row.state === "started" && row.observedAt === proof.observedAt))).filter(evidence => !evidence.retired);
      const matchesEnvironment = (row: ActivityAssignment) => row.execution.source !== "environment" || row.execution.key === first.environment;
      const latestProof = Math.max(...group.map(proof => proof.observedAt));
      const sightings = first.t3 ? byAttempt.get(first.key) ?? [] : [];
      const newerNonrunning = sightings.some(sample => sample.state !== "started" && sample.observedAt >= latestProof);
      const machines = new Set(bindings.flatMap(({ row }) => row.execution.source === "environment" ? [row.execution.key] : []));
      const terminated = first.t3 === true && endings.get(first.key)?.some(({ row }) => matchesEnvironment(row)) === true;
      const conflict = group.some(proof => proof.t3 !== first.t3 || proof.environment !== first.environment)
        || machines.size > 1 || sightings.some(sample => sample.execution.source === "environment" && sample.execution.key !== first.environment)
        || terminated || (first.t3 === true && bindings.some(({ row }) => !matchesEnvironment(row)));
      if (newerNonrunning || conflict || (!first.t3 && !bindings.length)) {
        incomplete = true;
        continue;
      }
      const until = Math.floor(Math.max(...group.map(proof => proof.until)));
      expires.push(until);
      const keys = new Set(bindings.map(({ row }) => row.assignmentKey));
      const related = [...keys, first.key].flatMap(key => workByKey.get(key) ?? []);
      const [selected] = related.toSorted((a, b) => Number(b.state === "started") - Number(a.state === "started")
        || Number(keys.has(b.key)) - Number(keys.has(a.key)) || b.observedAt - a.observedAt);
      if (selected?.state !== "started") continue;
      const conflictingReference = new Set(bindings.map(({ row }) => JSON.stringify(row.reference))).size > 1;
      for (const item of related) replacements.set(item, null);
      replacements.set(selected, conflictingReference
        ? { ...selected, reference: { kind: "project" }, group: undefined, attributionConflict: true }
        : selected);
      childUntil.set(selected.key, until);
    }
    const complete = !incomplete && childSources.length > 0;
    const subagents: SubagentCount = {
      coverage: complete ? "complete" : expires.length ? "partial" : "unknown",
      verified: expires.length,
      expiresAt: expires.length || complete ? Math.floor(Math.min(...expires, ...childSources.map(source => source.deadline), at + MINUTE)) : null,
      ...(expires.length && { deadlines: expires.sort((a, b) => a - b) }),
    };
    const distinct = work.flatMap(row => {
      const replacement = replacements.get(row);
      return replacement === null ? [] : [replacement ?? row];
    });
    const duplicates = work.filter(row => replacements.get(row) === null);
    return { work: distinct, waits, subagents, childUntil, duplicates };
  }
}
