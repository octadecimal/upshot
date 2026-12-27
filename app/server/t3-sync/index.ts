import { z } from "zod";

import type { ActivityReport } from "../../shared/activity-report.ts";
import { t3AttemptId } from "../library/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { MAX_T3_SHOWS, type Sample, type Target } from "../protocol/index.ts";
import { type Cli, desktopCli, listThreads, type ProjectTarget, RejectedCheckout, showThread, WAITS_ON_WORKERS } from "./reader.ts";

export { active, type Cli, desktopCli, inactive, read, type T3Cli, t3Id } from "./reader.ts";

const FILE = "t3-sync";
const PERIOD = 30_000;
const MAX_ROOTS = 4;
/** No detail starts later than this after its root did, so the first root of a poll always finishes in time. */
const LAST_DETAIL = 16_000;

export function consent(home: string, change?: boolean): boolean {
  const folder = openPrivateFolder(home, { create: change !== undefined });
  if (change !== undefined) folder?.write(FILE, change ? "enabled" : "disabled");
  return folder?.read(FILE) === "enabled";
}

export const syncStatus = z.object({ enabled: z.boolean(), lastSuccess: z.number().nullable(), failed: z.boolean() });

/** Oldest confirmations first, with a reserved place for a rotating discovery even under overload. */
function select<T>(items: T[], age: (item: T) => number | undefined, offset: number, limit: number) {
  function rotate(group: T[]) {
    const start = offset % Math.max(1, group.length);
    return [...group.slice(start), ...group.slice(0, start)];
  }
  const known = rotate(items.filter(item => age(item) !== undefined)).sort((a, b) => (age(a) ?? 0) - (age(b) ?? 0));
  const newItems = rotate(items.filter(item => age(item) === undefined));
  const first = known.splice(0, 1);
  const discovery = newItems.splice(0, 1);
  return [...first, ...discovery, ...known, ...newItems].slice(0, limit);
}

interface Options {
  home: string;
  now: () => number;
  cli?: Cli | undefined;
  healthChanged?: (id?: string) => void;
  changed: (id: string, samples: Sample[]) => void;
}

/** One per live server. No tabs, worker threads or command processes own timers or samples. */
export class T3Sync {
  readonly #options: Options;
  readonly #cli: Cli;
  readonly #samples = new Map<string, Sample[]>();
  readonly #offsets = new Map<string, number>();
  readonly #health = new Map<string, { at: number; ok: boolean; deferred: boolean }>();
  #deferredRoots = new Set<string>();
  /** The order in which roots last had a read that the poll's limit did not cut short. */
  readonly #finished = new Map<string, number>();
  #reads = 0;
  #roots = new Map<string, ProjectTarget>();
  #ready = false;
  #enabled = false;
  #lastSuccess: number | null = null;
  #failed = false;
  #timer: NodeJS.Timeout | undefined;
  #expiry: NodeJS.Timeout | undefined;
  #running: AbortController | undefined;
  #closed = false;

  constructor(options: Options) {
    this.#options = options;
    this.#cli = options.cli ?? desktopCli(options.home);
  }

  follow(targets: Map<string, Target>): void {
    const seen = new Set<string>();
    const duplicate = new Set<string>();
    for (const { common } of targets.values()) {
      if (seen.has(common)) duplicate.add(common);
      seen.add(common);
    }
    const roots = new Map<string, ProjectTarget>();
    for (const [id, target] of targets) {
      if (!duplicate.has(target.common)) roots.set(id, { ...target, id });
    }
    for (const [id, before] of this.#roots) {
      const target = roots.get(id);
      if (target?.common !== before.common || target.root !== before.root) {
        this.#set(id, []);
        this.#offsets.delete(id);
        this.#health.delete(id);
        this.#deferredRoots.delete(id);
        this.#finished.delete(id);
      } else {
        // Preserve registration identity across scans, never across removal and re-registration.
        roots.set(id, before);
      }
    }
    this.#roots = roots;
    const first = !this.#ready;
    this.#ready = true;
    const wasEnabled = this.#enabled;
    this.status();
    if (first && wasEnabled) this.#start();
  }

  /** CLI poll health. The worker separately reports checkout coverage per project, including rejected rows. */
  status(): z.infer<typeof syncStatus> {
    let enabled = false;
    try { enabled = !this.#closed && consent(this.#options.home); } catch { /* Fail closed. */ }
    if (enabled !== this.#enabled) {
      this.#enabled = enabled;
      if (enabled) {
        this.#timer = setInterval(() => { this.#start(); }, PERIOD).unref();
        this.#start();
      } else {
        clearInterval(this.#timer);
        this.#running?.abort();
        this.#failed = false;
        this.#lastSuccess = null;
        for (const id of this.#samples.keys()) this.#set(id, []);
        this.#offsets.clear();
        this.#health.clear();
        this.#deferredRoots.clear();
        this.#finished.clear();
      }
      if (!this.#closed) this.#options.healthChanged?.();
    }
    return { enabled, lastSuccess: this.#lastSuccess, failed: this.#failed };
  }

  activity(id: string, now: number): { sampleHealth: ActivityReport["sampleHealth"]; samples: readonly Sample[]; deferred: boolean } {
    if (!this.status().enabled) return { sampleHealth: "disabled", samples: [], deferred: false };
    const last = this.#health.get(id);
    const deferred = this.#deferredRoots.has(id) || last?.deferred === true;
    if (!last || last.at > now || now - last.at >= PERIOD * 2) return { sampleHealth: "unread", samples: [], deferred };
    return {
      sampleHealth: last.ok ? "ok" : "failed",
      samples: (this.#samples.get(id) ?? []).filter(sample => sample.observedAt <= now && now - sample.observedAt < PERIOD * 2),
      deferred,
    };
  }

  close(): void {
    this.#closed = true;
    this.#samples.clear();
    this.status();
    clearTimeout(this.#expiry);
  }

  #set(id: string, samples: Sample[]): void {
    if (this.#closed) return;
    const before = this.#samples.get(id) ?? [];
    if (JSON.stringify(before) === JSON.stringify(samples)) return;
    if (samples.length === 0) this.#samples.delete(id);
    else this.#samples.set(id, samples);
    this.#options.changed(id, samples);
    this.#scheduleExpiry();
  }

  #scheduleExpiry(): void {
    clearTimeout(this.#expiry);
    const times = [...this.#samples.values()].flat().map(sample => sample.observedAt);
    if (!times.length) return;
    this.#expiry = setTimeout(() => {
      const now = this.#options.now();
      for (const [id, samples] of this.#samples) this.#set(id, samples.filter(s => s.observedAt <= now && now - s.observedAt < PERIOD * 2));
      this.#scheduleExpiry();
    }, Math.max(1, Math.min(...times) + PERIOD * 2 - this.#options.now())).unref();
  }

  #start(): void {
    if (!this.#enabled || !this.#ready || this.#running) return;
    const run = new AbortController();
    this.#running = run;
    const signal = AbortSignal.any([run.signal, AbortSignal.timeout(24_000)]);
    void this.#poll(signal, run.signal).catch(() => false).then(success => {
      this.#running = undefined;
      if (run.signal.aborted) {
        this.#start();
        return;
      }
      this.#failed = !success || signal.aborted;
      if (!this.#failed) this.#lastSuccess = this.#options.now();
    });
  }

  #cancelled(signal: AbortSignal): boolean {
    return signal.aborted || !this.status().enabled;
  }

  /** The longest wait goes first, so every root gets its turn however slow the others are. Active roots come next. */
  #select(): Map<string, ProjectTarget> {
    const age = (id: string) => this.#samples.get(id)?.[0]?.observedAt ?? Infinity;
    const [longest, ...others] = [...this.#roots].sort(([a], [b]) => (this.#finished.get(a) ?? 0) - (this.#finished.get(b) ?? 0));
    if (!longest) return new Map();
    // Two roots without samples keep their order.
    others.sort(([a], [b]) => age(a) === age(b) ? 0 : age(a) - age(b));
    return new Map([longest, ...others.slice(0, MAX_ROOTS - 1)]);
  }

  async #poll(signal: AbortSignal, stopped: AbortSignal): Promise<boolean> {
    let success = true;
    const selected = this.#select();
    for (const id of this.#roots.keys()) if (!selected.has(id)) this.#deferredRoots.add(id);
    for (const [id, target] of selected) {
      if (this.#cancelled(signal)) {
        if (!this.#cancelled(stopped)) {
          for (const [skipped, root] of selected) if (this.#roots.get(skipped) === root) this.#deferredRoots.add(skipped);
        }
        return false;
      }
      selected.delete(id);
      if (this.#roots.get(id) !== target) continue;
      let complete = true;
      const started = this.#options.now();
      try {
        const rows = await listThreads(this.#cli, target, signal);
        if (this.#roots.get(id) !== target) continue;
        const before = new Map(this.#samples.get(id)?.map(sample => [sample.sessionKey, sample]));
        for (const { inactive, key, item } of rows) {
          const prior = before.get(key);
          if (inactive || (prior && item.latestRunId && prior.attemptId !== t3AttemptId(item.threadId, item.latestRunId))) before.delete(key);
        }
        // A new list can retract child evidence before its show slot comes around.
        const knownChildren = new Set(rows.filter(row => row.supervisor && row.item.status === "running").map(row => row.key));
        for (const [key, sample] of before) {
          if (sample.verifiedChild && !knownChildren.has(key)) {
            before.set(key, { ...sample, verifiedChild: undefined });
          }
        }
        const offset = this.#offsets.get(id) ?? 0;
        const eligible = rows.filter(row => row.candidate);
        const candidates = select(eligible, row => before.get(row.key)?.observedAt, offset, MAX_T3_SHOWS);
        this.#offsets.set(id, offset + 1);
        let attempted = 0;
        let unseenWorkers = false;
        for (const candidate of candidates) {
          if (this.#cancelled(signal)) break;
          if (this.#roots.get(id) !== target || this.#options.now() - started > LAST_DETAIL) break;
          attempted++;
          try {
            const sample = await showThread(this.#cli, target, candidate, signal, this.#options.now);
            if (sample === WAITS_ON_WORKERS) unseenWorkers = true;
            if (sample === WAITS_ON_WORKERS || sample === null) before.delete(candidate.key);
            else before.set(sample.sessionKey, sample);
          } catch (error) {
            if (error instanceof RejectedCheckout) before.delete(candidate.key);
            if (this.#roots.get(id) === target) complete = false;
          }
        }
        if (this.#cancelled(stopped)) return false;
        if (this.#roots.get(id) !== target) continue;
        const now = this.#options.now();
        const beforeHealth = this.activity(id, now).sampleHealth;
        complete &&= !signal.aborted;
        this.#deferredRoots.delete(id);
        this.#health.set(id, { at: now, ok: complete, deferred: attempted < eligible.length || unseenWorkers });
        this.#set(id, [...before.values()].filter(s => now - s.observedAt < PERIOD * 2)
          .sort((a, b) => a.observedAt - b.observedAt));
        if (beforeHealth !== (complete ? "ok" : "failed")) this.#options.healthChanged?.(id);
      } catch {
        if (this.#roots.get(id) === target && !this.#cancelled(stopped)) {
          complete = false;
          this.#deferredRoots.delete(id);
          const now = this.#options.now();
          const beforeHealth = this.activity(id, now).sampleHealth;
          this.#health.set(id, { at: now, ok: false, deferred: false });
          if (beforeHealth !== "failed") this.#options.healthChanged?.(id);
        }
      }
      if (!signal.aborted && this.#roots.get(id) === target) this.#finished.set(id, ++this.#reads);
      success &&= complete;
    }
    return success;
  }
}
