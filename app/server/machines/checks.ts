import { OPEN_FOR, summarizeChecks, type CheckSummary, type CheckView, type Observation, type Pull } from "../../shared/checks.ts";
import type { ChangeFact, ChangeLane } from "../../shared/companion-changes.ts";
import { defaultDetail } from "../../shared/plan-detail.ts";
import { SNAPSHOT_BYTES, SNAPSHOT_SKEW } from "../../shared/receiver-workspace.ts";
import { openRegistry } from "../library/index.ts";
import { GitHub } from "./github.ts";
import { historySource } from "./history.ts";
import { originFingerprint } from "./projects.ts";
import { type MachineStore, peerId, type SavedChecks, type State, validChecks } from "./state.ts";
import { type PullPublication, pullScope } from "./wire.ts";

interface Target { project: string; scope: string; item: Pull; viewers?: string[]; changesScope?: string }
interface Cache {
  due: number;
  failures: number;
  direct?: Observation;
  forwarded?: Observation;
}

function key({ project, scope, item }: Target) {
  return JSON.stringify([project, scope, item.repository, item.number, item.run, item.published, item.refs]);
}
// A refresh may change the timestamp or the slice list, never the original audience.
function binding(item: Pull) {
  return peerId(JSON.stringify([item.repository.toLowerCase(), item.number, item.run]));
}

function retain(scope: SavedChecks, keep: (row: SavedChecks["rows"][number]) => boolean) {
  scope.rows = scope.rows.filter(row => {
    if (keep(row)) return true;
    (scope.retired ??= []).push(binding(row.item));
    return false;
  });
}
function remoteTarget(scope: SavedChecks, row: SavedChecks["rows"][number]): Target {
  return { scope: scope.generation, project: scope.receiver.id, item: row.item, viewers: row.viewers,
    changesScope: changeGrant(scope) };
}
function changeGrant(scope: SavedChecks) {
  return peerId(JSON.stringify([scope.grant, scope.approval, scope.generation, scope.detailRevision]));
}
const fresh = 5 * 60_000;

/** Only an authenticated sender or the local publisher can introduce a target. Viewer reads never initiate HTTP. */
export class Checks {
  readonly #store: MachineStore;
  readonly #now: () => number;
  readonly #viewers: (() => string[]) | undefined;
  readonly #reader: GitHub;
  readonly #cache = new Map<string, Cache>();
  readonly #stop = new AbortController();
  #timer?: NodeJS.Timeout;
  #running: Promise<void> | undefined;
  #next = 0;
  #ready = () => true;

  constructor(store: MachineStore, now: () => number, viewers?: () => string[], reader = new GitHub(now)) {
    this.#store = store;
    this.#now = now;
    this.#viewers = viewers;
    this.#reader = reader;
  }

  start(ready = () => true) {
    this.#ready = ready;
    this.#timer ??= setInterval(() => { void this.poll(); }, 5_000).unref();
  }

  clear() { this.#cache.clear(); }

  close() {
    clearInterval(this.#timer);
    this.#stop.abort();
    this.clear();
    return this.#running;
  }

  publication(scope: Omit<PullPublication, "pulls" | "action" | "version" | "sentAt" | "observed">) {
    const sentAt = this.#now();
    const targets = scope.enabled ? this.#targets(scope.project.id) : [];
    const message: PullPublication = { ...scope, sentAt, action: "pull-checks", version: 1,
      pulls: targets.map(row => row.item), observed: [] };
    if (Buffer.byteLength(JSON.stringify(message)) > SNAPSHOT_BYTES) message.pulls = [];
    else for (const target of targets) {
      const entry = this.#cache.get(key(target));
      const result = !entry?.failures && entry?.direct;
      if (!result || result.readAt > sentAt) continue;
      const copy = { ...result, jobs: [...result.jobs] };
      message.observed.push({ number: target.item.number, result: copy });
      while (Buffer.byteLength(JSON.stringify(message)) > SNAPSHOT_BYTES) {
        copy.incomplete = true;
        if (!copy.jobs.pop()) { message.observed.pop(); break; }
      }
    }
    return message;
  }

  current(message: PullPublication) {
    return !message.enabled || JSON.stringify(this.#targets(message.project.id).map(row => row.item)) === JSON.stringify(message.pulls);
  }

  accept(peer: string, message: PullPublication) {
    const { pulls, observed } = message;
    const scope = pullScope.strip().parse(message);
    const now = this.#now();
    if (!this.#viewers || (!message.enabled && pulls.length > 0) || Math.abs(now - scope.sentAt) > SNAPSHOT_SKEW || Buffer.byteLength(JSON.stringify(message)) > SNAPSHOT_BYTES
      || pulls.some(item => item.published > scope.sentAt || originFingerprint("https://github.com/" + item.repository) !== scope.project.fingerprint)
      || observed.some(row => row.result.readAt > scope.sentAt || !pulls.some(item => item.number === row.number && item.published <= row.result.readAt))
      || new Set(observed.map(row => row.number)).size !== observed.length) return false;
    const viewers = this.#viewers();
    const saved = this.#store.change(state => {
      const grant = historySource(state, peer, scope.relationship, scope)?.grant;
      if (!grant) return;
      const previousPermission = grant.detailPermission ?? defaultDetail;
      if (scope.detailRevision > previousPermission.revision) {
        grant.detailPermission = { enabled: message.enabled, revision: scope.detailRevision };
      }
      if (!message.enabled) return grant.detailPermission?.enabled === false ? "withdrawn" : undefined;
      if (!validChecks(state, scope)) return;
      const list = state.checks ??= [];
      const previous = list.find(row => row.grant === scope.grant);
      if (previous && previous.sentAt >= scope.sentAt) return;
      const next: SavedChecks = { ...scope, rows: [] };
      for (const item of pulls) {
        const identity = binding(item);
        const prior = previous?.rows.find(row => binding(row.item) === identity);
        const result = observed.find(row => row.number === item.number)?.result;
        const confirmed = Math.min(now, Math.max(prior?.confirmed ?? 0, result?.readAt ?? item.published));
        const audience = prior ? prior.viewers.filter(id => viewers.includes(id)) : viewers;
        if (previous?.retired?.includes(identity) || (prior && prior.confirmed + OPEN_FOR <= now)
          || confirmed + OPEN_FOR <= now || !audience.length) (next.retired ??= []).push(identity);
        else next.rows.push({ item, confirmed, viewers: audience });
      }
      state.checks = [...list.filter(row => row.grant !== scope.grant), next];
      return next;
    });
    if (!saved) return false;
    if (saved === "withdrawn") {
      this.#prune(this.#targets());
      return true;
    }
    for (const row of saved.rows) {
      const id = key(remoteTarget(saved, row));
      const entry = this.#cache.get(id) ?? { due: 0, failures: 0 };
      const result = observed.find(one => one.number === row.item.number)?.result;
      if (result && (!entry.direct || entry.direct.readAt < result.readAt)) {
        entry.forwarded = result;
        if (entry.direct) {
          delete entry.direct;
          entry.due = 0;
        }
      } else delete entry.forwarded;
      this.#cache.set(id, entry);
    }
    this.#prune(this.#targets());
    return true;
  }

  #targets(project?: string): Target[] {
    const now = this.#now();
    if (!this.#viewers) {
      const registry = openRegistry(this.#store.home);
      return (project ? [project] : registry.list().map(row => row.id)).flatMap(id => {
        try { return registry.currentPulls(id, now).map(item => ({ project: id, scope: "local", item })); }
        catch { return []; }
      });
    }
    return this.#remoteTargets(this.#store.read(), new Set(this.#viewers()), project);
  }

  #remoteTargets(state: State, current: ReadonlySet<string>, project?: string): Target[] {
    const now = this.#now();
    return (state.checks ?? []).flatMap(scope => {
      if ((project && scope.receiver.id !== project) || !validChecks(state, scope)) return [];
      return scope.rows.filter(row => row.confirmed <= now && row.confirmed + OPEN_FOR > now
        && row.viewers.some(id => current.has(id)) && originFingerprint("https://github.com/" + row.item.repository) === scope.project.fingerprint)
        .map(row => remoteTarget(scope, row));
    });
  }

  forget(viewer: string) {
    this.#store.change(state => {
      for (const scope of state.checks ?? []) {
        for (const row of scope.rows) row.viewers = row.viewers.filter(id => id !== viewer);
        retain(scope, row => row.viewers.length > 0);
      }
    });
    this.#prune(this.#targets());
  }

  #prune(targets: Target[]) {
    const live = new Set(targets.map(key));
    for (const id of this.#cache.keys()) if (!live.has(id)) this.#cache.delete(id);
  }

  view(project: string, ref: string, viewer?: string): CheckView {
    if (this.#viewers && (!viewer || !this.#viewers().includes(viewer))) return null;
    const rows = this.#targets(project).filter(row => row.item.refs.includes(ref));
    const target = rows[0];
    return rows.length === 1 && target && this.#allowed(target, viewer) ? this.#view(target) : null;
  }

  summaries(viewer?: string): CheckSummary[] {
    if (this.#viewers && (!viewer || !this.#viewers().includes(viewer))) return [];
    const seen = new Map<string, CheckSummary | null>();
    for (const target of this.#targets()) {
      const view = this.#view(target);
      for (const ref of target.item.refs) {
        const key = target.project + "/" + ref;
        // The individual read also rejects an ambiguous binding, even if one match is hidden.
        seen.set(key, seen.has(key) || !this.#allowed(target, viewer) ? null : summarizeChecks({ project: target.project, ref }, view));
      }
    }
    return [...seen.values()].filter(row => row !== null).slice(0, 8192);
  }

  changeLanes(state: State, authorized: ReadonlySet<string>, viewers: ReadonlySet<string>) {
    const targets = this.#remoteTargets(state, authorized);
    const refs = Map.groupBy(targets.flatMap(target => target.item.refs.map(ref => ({ target, ref }))),
      ({ target, ref }) => target.project + "/" + ref);
    const lanes = targets.flatMap(target => {
      if (!target.changesScope) return [];
      const { result, stale } = this.#view(target);
      const unique = target.item.refs.filter(ref => refs.get(target.project + "/" + ref)?.length === 1);
      const pending = result?.jobs.some(job => job.outcome === "pending") ?? false;
      const state = result?.jobs.some(job => job.outcome === "failed") ? "failed"
        : pending ? "pending"
          : result && !result.incomplete && result.jobs.some(job => job.outcome === "passed")
            && result.jobs.every(job => job.outcome === "passed" || job.outcome === "skipped") ? "passed" : "other";
      const complete = !!result && !stale && !result.incomplete && unique.length === target.item.refs.length;
      const jobs = pending ? null : result?.jobs.map(job => [job.kind, job.id, job.outcome, job.at]).sort();
      const facts = result && !stale ? unique.map<ChangeFact>(ref => ({
        kind: "checks", ref, state, at: Math.min(this.#now(), result.readAt),
        observation: peerId(JSON.stringify([binding(target.item), result.head, state, jobs])),
      })) : [];
      const lane: ChangeLane = { project: target.project, scope: target.changesScope, complete, facts };
      return [{ target, lane }];
    });
    const grants = (state.checks ?? []).filter(scope => validChecks(state, scope));
    return new Map([...viewers].map(viewer => {
      // A valid grant can outlive all its open PRs. Only the previously admitted viewer
      // has events to retain, and only currently allowed bindings supply new observations.
      const retained = new Map(grants.map(grant => {
        const scope = changeGrant(grant);
        const lane: ChangeLane = { project: grant.receiver.id, scope, complete: true, facts: [] };
        return [scope, lane];
      }));
      for (const { target, lane } of lanes) {
        const grant = retained.get(lane.scope);
        if (grant && this.#allowed(target, viewer)) {
          retained.set(lane.scope, { ...grant, complete: grant.complete && lane.complete, facts: [...grant.facts, ...lane.facts] });
        }
      }
      return [viewer, [...retained.values()]];
    }));
  }

  #allowed(target: Target, viewer?: string) {
    return !target.viewers || (viewer !== undefined && target.viewers.includes(viewer));
  }

  #view(target: Target): NonNullable<CheckView> {
    const entry = this.#cache.get(key(target));
    const result = entry?.direct ?? entry?.forwarded ?? null;
    return { repository: target.item.repository, number: target.item.number,
      source: !entry?.direct && result ? "source" : "host", result,
      stale: !!result && (this.#now() >= result.readAt + fresh || (!!entry?.direct && entry.failures > 0)) };
  }

  poll() {
    return this.#running ??= this.#step().catch(() => { this.clear(); }).finally(() => { this.#running = undefined; });
  }

  async #step() {
    if (this.#stop.signal.aborted || !this.#ready()) return;
    const now = this.#now();
    if (this.#viewers && this.#store.read().checks?.length) {
      const current = new Set(this.#viewers());
      this.#store.change(state => {
        for (const scope of state.checks ?? []) {
          for (const row of scope.rows) row.viewers = row.viewers.filter(id => current.has(id));
          retain(scope, row => row.confirmed + OPEN_FOR > now && row.viewers.length > 0);
        }
      });
    }
    if (!this.#viewers) {
      const registry = openRegistry(this.#store.home);
      for (const { id } of registry.list()) {
        this.#stop.signal.throwIfAborted();
        try { await registry.refreshPulls(id); }
        catch { /* The target lookup checks the project independently. */ }
      }
      if (!this.#ready()) return;
      this.#stop.signal.throwIfAborted();
    }
    const targets = this.#targets();
    this.#prune(targets);
    if (now < Math.max(this.#next, this.#reader.until)) return;
    const due = (target: Target) => this.#cache.get(key(target))?.due ?? 0;
    const target = targets.sort((a, b) => due(a) - due(b))[0];
    if (!target || due(target) > now) return;
    const id = key(target);
    const entry = this.#cache.get(id) ?? { due: 0, failures: 0 };
    this.#cache.set(id, entry);
    const live = () => this.#ready() && this.#cache.get(id) === entry && this.#targets(target.project).some(row => key(row) === id);
    const result = await this.#reader.read(target.item, live, this.#stop.signal, head => {
      if (entry.direct?.head !== head) delete entry.direct;
      if (entry.forwarded?.head !== head) delete entry.forwarded;
    });
    if (!live()) return;
    const at = this.#now();
    this.#next = at + this.#reader.interval;
    entry.due = at + 60_000;
    if (result === "unavailable" || result === "denied") {
      if (result === "denied") delete entry.direct;
      entry.due = at + Math.min(900_000, 30_000 * 2 ** ++entry.failures);
      return;
    }
    if (result === "changed") {
      entry.failures = 0;
      delete entry.direct;
      delete entry.forwarded;
      entry.due = at;
      return;
    }
    if (result === "closed") delete entry.direct;
    const confirmed = result === "closed" ? null : at;
    if (this.#viewers) {
      this.#store.change(state => {
        for (const scope of state.checks ?? []) {
          const row = scope.rows.find(one => key(remoteTarget(scope, one)) === id);
          if (row && confirmed !== null) row.confirmed = confirmed;
          else if (row) retain(scope, one => one !== row);
        }
      });
    } else {
      try {
        if (!await openRegistry(this.#store.home).confirmPull(target.project, target.item, confirmed, live)) return;
      } catch { return; }
    }
    entry.failures = 0;
    if (result === "closed") this.#cache.delete(id);
    else {
      delete entry.forwarded;
      entry.direct = result;
    }
  }
}
