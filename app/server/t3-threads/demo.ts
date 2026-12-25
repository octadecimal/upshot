import type { DemoT3 } from "../../shared/hub-threads.ts";
import { INVENTED_ENVIRONMENT, inventedThreads } from "../../demo/index.ts";
import { T3Unavailable } from "../programs/index.ts";
import type { Cli } from "../t3-sync/index.ts";

/** The demo's T3. It answers the same commands with invented threads and starts no program. */
export class InventedT3 {
  #behavior: DemoT3 = "answers";
  #changed = Promise.withResolvers<undefined>();
  readonly #now: () => number;

  constructor(now: () => number) {
    this.#now = now;
  }

  get behavior(): DemoT3 { return this.#behavior; }

  /** What hangs now is answered as the new behavior says, so nobody waits for a T3 that is quiet no more. */
  behave(behavior: DemoT3): void {
    this.#behavior = behavior;
    this.#changed.resolve(undefined);
    this.#changed = Promise.withResolvers<undefined>();
  }

  readonly ask: Cli = async (command, signal) => {
    while (this.#behavior === "quiet") await Promise.race([silence(signal), this.#changed.promise]);
    if (this.#behavior === "closed") throw new T3Unavailable("closed");
    const answer = inventedThreads(command, this.#now());
    if (answer === null) throw new Error("Read failed.");
    return { environmentId: INVENTED_ENVIRONMENT, output: JSON.stringify(answer) };
  };
}

function silence(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    const end = () => { reject(new Error("No answer.")); };
    if (signal.aborted) end();
    else signal.addEventListener("abort", end, { once: true });
  });
}
