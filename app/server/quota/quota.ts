import { setTimeout as pause } from "node:timers/promises";

import type { EnableReader, ReaderProvider, ReaderSettings } from "../../shared/quota.ts";
import type { Database } from "../database/index.ts";
import { codeOf, type Log } from "../log/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { type Evidence, evidenceOf, type Route, routeOf, type RouteEvidence } from "./evidence.ts";
import { type Outcome, type Readers, READERS } from "./readers.ts";
import { isClaimed, isDue, ReaderStore } from "./store.ts";
import { readStored } from "./stored.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const LOOK = 5 * SECOND;
const DEADLINE = 20 * SECOND;
/** How often a command looks whether another process finished the run that it waits for. */
const LOOK_AGAIN = 200;

export interface QuotaOptions {
  /** Null when there is none yet. Then only reading what is stored works. */
  database: Database | null;
  /** The folder that holds `.upshot-dashboard`. */
  home: string;
  env: NodeJS.ProcessEnv;
  now: () => number;
  log: Log;
  readers?: Readers;
}

/** The providers' quota: who may be read, the readings, and what they mean for a route. */
export class Quota {
  readonly #options: Required<QuotaOptions>;
  readonly #store: ReaderStore;
  readonly #running = new Set<{ provider: ReaderProvider; run: string; cut: AbortController; ended: Promise<undefined> }>();
  #closed = false;

  constructor(options: QuotaOptions) {
    this.#options = { readers: READERS, ...options };
    this.#store = new ReaderStore(options.database);
  }

  settings(): ReaderSettings {
    const { scopes } = this.#stored();
    return {
      readers: this.#store.list().map(({ provider, state, problem, needs, triedAt, reading, scope, credits }) => ({
        provider, state, problem, needs, triedAt: timeOf(triedAt), readAt: timeOf(reading?.observedAt ?? null), scope,
        scopes: scopes[provider],
        credits: credits === null ? null : { canSpend: credits.canSpend, at: new Date(credits.at).toISOString(), until: new Date(credits.until).toISOString() },
      })),
    };
  }

  /** Turns a reader on. When stored readings have several scopes, the person must choose, and nothing changes. */
  enable({ provider, scope, canSpendCredits }: EnableReader): { scope: string } | { choices: string[] } {
    if (canSpendCredits !== undefined && provider !== "claude") throw new Error("Only for Claude must the person say whether credits can be spent.");
    const choices = this.#stored().scopes[provider];
    const current = this.#store.get(provider).scope;
    const known = current !== null && choices.includes(current) ? current : choices.length > 1 ? null : choices[0] ?? current ?? "default";
    const chosen = scope ?? known;
    if (chosen === null) return { choices };
    this.#store.enable(provider, { scope: chosen, canSpendCredits }, this.#options.now());
    return { scope: chosen };
  }

  disable(provider: ReaderProvider): void {
    this.#store.disable(provider);
  }

  /**
   * Reads a provider unless there is a reading of at most this age, and says whether there is one then. A reader
   * that is off, or that waits after a failure, does not run. A run of another process serves this call too.
   */
  async readNow(provider: ReaderProvider, maxAge: number): Promise<boolean> {
    const { now } = this.#options;
    const asked = now();
    const hasReading = () => {
      const at = this.#store.get(provider).reading?.observedAt ?? -Infinity;
      return at <= now() && (at >= asked || now() - at <= maxAge);
    };
    while (!hasReading()) {
      const record = this.#store.get(provider);
      const isFree = !isClaimed(record, now());
      if (isFree && (this.#closed || !isDue(record, now(), 0))) return false;
      // Another process may take the reader in this moment, and is then waited for.
      if (!isFree || !(await this.#run(provider))) await pause(LOOK_AGAIN);
      const { problem, triedAt } = this.#store.get(provider);
      if (problem !== null && triedAt !== null && triedAt >= asked) return false;
    }
    return true;
  }

  /** Keeps the readings current until it is closed. `isBusy` says whether somebody looks at them or work runs. */
  collect(isBusy: () => boolean): { close: () => Promise<void> } {
    const failed = (error: unknown) => { this.#options.log("quota-failed", { code: codeOf(error) }); };
    const look = () => {
      try {
        const now = this.#options.now();
        const interval = isBusy() ? MINUTE : 5 * MINUTE;
        for (const record of this.#store.list()) if (isDue(record, now, interval)) this.#run(record.provider).catch(failed);
      } catch (error) {
        failed(error);
      }
    };
    const timer = setInterval(look, LOOK).unref();
    const unwatch = this.#options.database?.watch("quota", look);
    look();
    return {
      close: async () => {
        clearInterval(timer);
        unwatch?.();
        this.#closed = true;
        const runs = [...this.#running];
        for (const { provider, run, cut } of runs) {
          // Given back first, so that what the run still says counts for nothing.
          this.#store.release(provider, run);
          cut.abort();
        }
        await Promise.all(runs.map(({ ended }) => ended));
      },
    };
  }

  /** The stored and the collected readings, in the form that the routing selector takes. */
  evidence(): Evidence {
    const now = this.#options.now();
    return evidenceOf(this.#store.list(), this.#stored().capacity, now);
  }

  /**
   * The pools and the cost of a route. The reader's subscription is meant while the reader is on or has readings
   * of it, and otherwise the one that has stored readings.
   */
  route(route: Route, evidence: Evidence): RouteEvidence {
    const { state, scope, reading } = this.#store.get(route.provider);
    const stored = this.#stored().scopes[route.provider];
    const isMeant = scope !== null && (state === "on" || reading !== null || stored.includes(scope));
    return routeOf(route, evidence, isMeant ? scope : stored.length === 1 ? stored[0] ?? null : null);
  }

  #stored(): ReturnType<typeof readStored> {
    return readStored(this.#options.home, this.#options.now());
  }

  /** Runs a reader once. False means that another run had it already. */
  async #run(provider: ReaderProvider): Promise<boolean> {
    const { now } = this.#options;
    const { scope } = this.#store.get(provider);
    const run = scope === null ? null : this.#store.claim(provider, now());
    if (run === null || scope === null) return false;
    const cut = new AbortController();
    const { promise: ended, resolve } = Promise.withResolvers<undefined>();
    const entry = { provider, run, cut, ended };
    this.#running.add(entry);
    const deadline = setTimeout(() => { cut.abort(); }, DEADLINE);
    try {
      const outcome = await this.#read(provider, scope, cut.signal);
      if (!this.#closed) this.#store.finish(provider, run, outcome, now());
      return true;
    } finally {
      clearTimeout(deadline);
      this.#running.delete(entry);
      resolve(undefined);
    }
  }

  async #read(provider: ReaderProvider, scope: string, signal: AbortSignal): Promise<Outcome> {
    const { home, env, now, log, readers } = this.#options;
    try {
      const folder = openPrivateFolder(home, { create: true }).emptyFolder();
      return await readers[provider]({ home, folder, scope, env, now, signal });
    } catch (error) {
      log("quota-failed", { code: codeOf(error) });
      return { problem: "failed" };
    }
  }
}

function timeOf(at: number | null): string | null {
  return at === null ? null : new Date(at).toISOString();
}
