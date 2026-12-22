import type { DataCore } from "../data/index.ts";
import type { Sender } from "./sender.ts";

const TICK = 2_500;
const READ_INTERVAL = 20_000;
// Leave room in the receiver's 35-opening workspace limit for the other feeds.
const MIN_READ_SPACING = 10_000;

/** Read at most one due project at a time. The sender serializes writes with other workspace feeds. */
export class HistoryFeed {
  readonly #stop = new AbortController();
  readonly #next = new Map<string, number>();
  readonly #sender: Sender;
  readonly #source: NonNullable<DataCore["history"]>;
  #running: Promise<unknown> | undefined;
  #timer: NodeJS.Timeout | undefined;
  #nextRead = 0;

  constructor(sender: Sender, source: NonNullable<DataCore["history"]>) {
    this.#sender = sender;
    this.#source = source;
  }

  start(): void {
    this.#timer ??= setInterval(() => this.changed(), TICK).unref();
    this.changed();
  }

  changed(): void {
    if (this.#stop.signal.aborted) return;
    try {
      const targets = this.#sender.historyTargets();
      this.#source.sampleHistory(targets);
      const active = new Set(targets.map(target => target.scope));
      for (const scope of this.#next.keys()) if (!active.has(scope)) this.#next.delete(scope);
      const now = performance.now();
      if (this.#running || now < this.#nextRead) return;
      const target = targets.filter(one => one.publish && (this.#next.get(one.scope) ?? 0) <= now)
        .sort((a, b) => (this.#next.get(a.scope) ?? 0) - (this.#next.get(b.scope) ?? 0))[0];
      if (!target) return;
      this.#nextRead = now + MIN_READ_SPACING;
      this.#next.set(target.scope, now + READ_INTERVAL);
      this.#running = this.#sender.publishHistory(target.grant, (project, signal) => {
        const key = this.#sender.correlation(target.grant);
        if (!key) throw new Error("The approved project has no current history key.");
        return this.#source.localHistory(project, target.scope, Buffer.from(key, "base64url"), signal);
      }, this.#stop.signal, target.scope).finally(() => { this.#running = undefined; });
    } catch {
      // If local sharing state cannot be verified, discard volatile samples and try again on the next tick.
      this.#source.sampleHistory([]);
    }
  }

  close() {
    this.#stop.abort();
    clearInterval(this.#timer);
    this.#source.sampleHistory([]);
    return this.#running;
  }
}
