import { z } from "zod";

import { openPrivateFolder } from "../private-folder/index.ts";
import type { Sample, Target } from "../protocol/index.ts";
import { type Cli, desktopCli, listThreads, showThread } from "./reader.ts";

export { desktopCli, type Cli } from "./reader.ts";

const FILE = "t3-sync";
const PERIOD = 30_000;
const MAX_ROOTS = 4;
const MAX_SHOWS = 4;

export function consent(home: string, change?: boolean): boolean {
  const folder = openPrivateFolder(home, { create: change !== undefined });
  if (change !== undefined) folder?.write(FILE, change ? "enabled" : "disabled");
  return folder?.read(FILE) === "enabled";
}

export const syncStatus = z.object({ enabled: z.boolean(), lastSuccess: z.number().nullable(), failed: z.boolean() });

/** Oldest confirmations first, with a reserved place for a rotating discovery even under overload. */
function select<T>(items: T[], age: (item: T) => number | undefined, offset: number, limit: number) {
  const start = offset % Math.max(1, items.length);
  const rotated = [...items.slice(start), ...items.slice(0, start)];
  const known = rotated.filter(item => age(item) !== undefined).sort((a, b) => (age(a) ?? 0) - (age(b) ?? 0));
  const newItems = rotated.filter(item => age(item) === undefined);
  const first = known.splice(0, 1);
  const discovery = newItems.splice(0, 1);
  return [...first, ...discovery, ...known, ...newItems].slice(0, limit);
}

interface Options {
  home: string;
  now: () => number;
  cli?: Cli | undefined;
  changed: (id: string, samples: Sample[]) => void;
}

/** One per live server. No tabs, worker threads or command processes own timers or samples. */
export class T3Sync {
  readonly #options: Options;
  readonly #cli: Cli;
  readonly #samples = new Map<string, Sample[]>();
  readonly #offsets = new Map<string, number>();
  #roots = new Map<string, Target>();
  #ready = false;
  #offset = 0;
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
    const roots = new Map([...targets].filter(([, target]) => !duplicate.has(target.common)));
    for (const [id, before] of this.#roots) {
      const target = roots.get(id);
      if (target?.common !== before.common) {
        this.#set(id, []);
        this.#offsets.delete(id);
      } else {
        this.#set(id, (this.#samples.get(id) ?? []).filter(sample => target.checkouts.includes(sample.checkout)));
      }
    }
    this.#roots = roots;
    const first = !this.#ready;
    this.#ready = true;
    const wasEnabled = this.#enabled;
    this.status();
    if (first && wasEnabled) this.#start();
  }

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
      }
    }
    return { enabled, lastSuccess: this.#lastSuccess, failed: this.#failed };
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
    void this.#poll(signal).catch(() => false).then(success => {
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

  async #poll(signal: AbortSignal): Promise<boolean> {
    let success = true;
    const selected = select([...this.#roots], ([id]) => this.#samples.get(id)?.[0]?.observedAt, this.#offset++, MAX_ROOTS);
    for (const [id, target] of selected) {
      if (this.#cancelled(signal) || this.#roots.get(id)?.common !== target.common) return false;
      try {
        const rows = await listThreads(this.#cli, target, signal);
        const before = new Map(this.#samples.get(id)?.map(sample => [sample.sessionKey, sample]));
        for (const row of rows) if (row.inactive) before.delete(row.key);
        const offset = this.#offsets.get(id) ?? 0;
        const candidates = select(rows.filter(row => row.candidate), row => before.get(row.key)?.observedAt, offset, MAX_SHOWS);
        this.#offsets.set(id, offset + 1);
        for (const candidate of candidates) {
          if (this.#cancelled(signal) || this.#roots.get(id)?.common !== target.common) return false;
          try {
            const sample = await showThread(this.#cli, target, candidate, signal, this.#options.now);
            if (sample) before.set(sample.sessionKey, sample);
            else before.delete(candidate.key);
          } catch {
            success = false;
          }
        }
        const current = this.#roots.get(id);
        if (this.#cancelled(signal) || current?.common !== target.common) return false;
        const now = this.#options.now();
        this.#set(id, [...before.values()].filter(s => now - s.observedAt < PERIOD * 2 && current.checkouts.includes(s.checkout))
          .sort((a, b) => a.observedAt - b.observedAt));
      } catch {
        success = false;
      }
    }
    return success;
  }
}
