import { randomUUID } from "node:crypto";

import { CHANGE_AGE, CHANGE_PAGE, type Change, type ChangeFact, type ChangeLane, type ChangePage } from "../../shared/companion-changes.ts";

type Entry =
  | { scope: string; position: string; created: number; data: Change; identity: string | null }
  | { scope: null; position: string; created: number; data: null };
interface Baseline { facts: Map<string, ChangeFact>; started: number }
interface ProjectLog {
  rows: Entry[];
  scopes: Map<string, Baseline>;
  floor: string;
  partial: boolean;
}

const MAX_PROJECTS = 32;
const MAX_VIEWERS = 32;
const MAX_EVENTS = 96;
const MAX_GAPS = 96;
const MAX_FACTS = 512;
const MAX_LANES = 96;
const key = (fact: ChangeFact) => fact.kind + "/" + (fact.kind === "action" ? fact.action : fact.ref);

function recordGap(log: ProjectLog, now: number) {
  // Keep earlier gap cursors usable without taking space from observed changes.
  let surplus = log.rows.filter(row => row.data === null).length - MAX_GAPS + 1;
  if (surplus > 0) log.rows = log.rows.filter(row => {
    if (row.data !== null || surplus <= 0) return true;
    surplus--;
    return false;
  });
  log.rows.push({ scope: null, position: randomUUID(), created: now, data: null });
}

function retain(log: ProjectLog, now: number) {
  const expired = log.rows.findLastIndex(row => row.created <= now - CHANGE_AGE) + 1;
  let excess = log.rows.slice(expired).filter(row => row.data !== null).length - MAX_EVENTS;
  let drop = expired;
  while (excess > 0) {
    if (log.rows[drop]?.data) excess--;
    drop++;
  }
  if (drop > 0) {
    log.floor = log.rows[drop - 1]?.position ?? log.floor;
    log.rows = log.rows.slice(drop);
  }
}

function transition(fact: ChangeFact, prior: ChangeFact | undefined, started: number): Change | null {
  if (fact.kind === "action") {
    if (fact.state === "ended" || (prior?.kind === "action" && prior.revision === fact.revision && prior.state === fact.state)) return null;
    if (prior?.kind !== "action" && fact.askedAt < started) return null;
    return { kind: fact.state, action: fact.action, ref: fact.ref, at: fact.at };
  }
  if (fact.kind === "slice" && prior?.kind === "slice" && fact.state !== prior.state) {
    return { kind: "slice", ref: fact.ref, from: prior.state, to: fact.state, at: fact.at };
  }
  if (fact.kind === "checks" && prior?.kind === "checks" && fact.observation !== prior.observation) {
    return { kind: "checks", ref: fact.ref, state: fact.state, at: fact.at };
  }
  return null;
}

/** Per paired viewer, with no retained payloads and no connection to work records. */
export class CompanionChanges {
  readonly #viewers = new Map<string, Map<string, ProjectLog>>();

  clear() { this.#viewers.clear(); }
  forget(viewer: string) { this.#viewers.delete(viewer); }
  retainViewers(allowed: ReadonlySet<string>) {
    for (const viewer of this.#viewers.keys()) if (!allowed.has(viewer)) this.forget(viewer);
  }

  noteGap(now: number) {
    for (const logs of this.#viewers.values()) for (const log of logs.values()) {
      recordGap(log, now);
    }
  }

  sample(viewer: string, lanes: readonly ChangeLane[], now: number) {
    const projects = Map.groupBy(lanes, row => row.project);
    let logs = this.#viewers.get(viewer);
    if (!logs) {
      if (this.#viewers.size >= MAX_VIEWERS || !projects.size) return;
      logs = new Map<string, ProjectLog>();
      this.#viewers.set(viewer, logs);
    }
    for (const project of logs.keys()) if (!projects.has(project)) logs.delete(project);
    for (const [project, allLanes] of [...projects].slice(0, MAX_PROJECTS)) {
      const entries = allLanes.slice(0, MAX_LANES);
      const log: ProjectLog = logs.get(project) ?? { rows: [], scopes: new Map(), floor: randomUUID(), partial: false };
      logs.set(project, log);
      const allowed = new Set(entries.map(row => row.scope));
      const revoked = log.rows.some(row => row.scope !== null && !allowed.has(row.scope));
      log.rows = log.rows.filter(row => row.scope === null || allowed.has(row.scope));
      for (const scope of log.scopes.keys()) if (!allowed.has(scope)) log.scopes.delete(scope);
      const identities = new Set(log.rows.flatMap(row => row.data && row.identity ? [row.identity] : []));
      log.partial = allLanes.length > entries.length;
      for (const { scope, complete, facts } of entries) {
        const prior = log.scopes.get(scope);
        const observed = new Map([...prior?.facts ?? []].filter(([, fact]) => fact.at > now - CHANGE_AGE));
        log.partial ||= !complete || facts.length > MAX_FACTS;
        for (const fact of facts.slice(0, MAX_FACTS)) {
          if (fact.at <= now - CHANGE_AGE || fact.at > now) continue;
          const id = key(fact);
          const before = prior?.facts.get(id);
          const data = prior && (!before || fact.at >= before.at) ? transition(fact, before, prior.started) : null;
          const identity = fact.kind === "action" ? JSON.stringify([fact.action, fact.revision, fact.state]) : null;
          if (data && (identity === null || !identities.has(identity))) {
            log.rows.push({ scope, position: randomUUID(), created: now, data, identity });
            if (identity !== null) identities.add(identity);
          }
          if ((!before || fact.at >= before.at) && (observed.has(id) || observed.size < MAX_FACTS)) observed.set(id, fact);
          else if (!observed.has(id)) log.partial = true;
        }
        log.scopes.set(scope, { facts: observed, started: prior?.started ?? now });
      }
      if (revoked) recordGap(log, now);
      // Preserve order of observation, even when source clocks or reports interleave.
      retain(log, now);
    }
  }

  read(viewer: string, project: string, cursor: string | null): ChangePage | null {
    const log = this.#viewers.get(viewer)?.get(project);
    if (!log) return null;
    const { floor, rows, partial } = log;
    const index = cursor === floor ? -1 : rows.findIndex(row => row.position === cursor);
    if (cursor === null) return { rows: [], cursor: rows.at(-1)?.position ?? floor, gap: false, partial, more: false };
    const page = rows.slice(index + 1, index + 1 + CHANGE_PAGE);
    return { rows: page.flatMap(row => row.data ? [row.data] : []), cursor: page.at(-1)?.position ?? floor,
      gap: (cursor !== floor && index === -1) || page.some(row => row.data === null),
      partial, more: rows.length > index + 1 + page.length };
  }
}
