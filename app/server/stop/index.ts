import type { FastifyInstance } from "fastify";

/** What a stop closes, in this order. Requests finish after the streams, because an open stream is a request. */
const ORDER = ["streams", "requests", "writes", "database"] as const;
export type StopStage = Exclude<(typeof ORDER)[number], "requests">;

/** How long each step may take. The database has the time that is left, which is at least half a second. */
const LIMITS = { streams: 1000, requests: 2000, writes: 1000 };
/** A stop takes less than five seconds, with a moment to spare for what comes after it. */
const WHOLE_STOP = 4500;

type Close = () => unknown;

/** The things to close when the server stops. Each area adds its own. */
export class CleanStop {
  readonly #waiting = new Map<Close, StopStage>();
  readonly #closing = new Set<Promise<void>>();
  #step = -1;

  /** True from the moment that a stop begins. The server then takes no new work. */
  get stopping(): boolean {
    return this.#step >= 0;
  }

  /**
   * Adds something to close. Returns what takes it out again, for something that closed by itself. What is
   * added during a stop is closed in its turn, or at once when its turn has come, and the stop waits for it.
   */
  add(stage: StopStage, close: Close): () => void {
    const closer = () => close();
    if (ORDER.indexOf(stage) <= this.#step) this.#close(closer);
    else this.#waiting.set(closer, stage);
    return () => { this.#waiting.delete(closer); };
  }

  /** Closes everything in order. A step that fails or takes too long does not keep the next one from running. */
  async run(server: FastifyInstance): Promise<void> {
    const whole = timer(WHOLE_STOP);
    this.#begin("streams");
    await this.#finish(timer(LIMITS.streams));
    this.#begin("requests");
    this.#close(() => server.close());
    await this.#finish(timer(LIMITS.requests));
    server.server.closeAllConnections();
    this.#begin("writes");
    await this.#finish(timer(LIMITS.writes));
    this.#begin("database");
    await this.#finish(whole);
  }

  #begin(step: (typeof ORDER)[number]): void {
    this.#step = ORDER.indexOf(step);
    for (const [close, stage] of this.#waiting) {
      if (stage !== step) continue;
      this.#waiting.delete(close);
      this.#close(close);
    }
  }

  #close(close: Close): void {
    const closing = settled(close).then(() => { this.#closing.delete(closing); });
    this.#closing.add(closing);
  }

  /** Waits for everything that closes now, also for what is added meanwhile, and gives up when the time is over. */
  async #finish({ over, cancel }: ReturnType<typeof timer>): Promise<void> {
    while (this.#closing.size > 0) {
      const isOver = await Promise.race([Promise.all(this.#closing).then(() => false), over]);
      if (isOver) this.#closing.clear();
    }
    cancel();
  }
}

async function settled(close: Close): Promise<void> {
  try {
    await close();
  } catch {
    // The stop goes on. What failed to close ends with the process.
  }
}

function timer(limit: number): { over: Promise<true>; cancel: () => void } {
  const { promise, resolve } = Promise.withResolvers<true>();
  const timeout = setTimeout(() => { resolve(true); }, limit);
  return { over: promise, cancel: () => { clearTimeout(timeout); } };
}
