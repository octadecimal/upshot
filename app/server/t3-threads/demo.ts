import type { DemoT3 } from "../../shared/hub-threads.ts";
import { INVENTED_ENVIRONMENT, inventedThreads } from "../../demo/index.ts";
import { T3Unavailable } from "../programs/index.ts";
import type { Cli } from "../t3-sync/index.ts";

/** The demo's T3. It answers the same commands with invented threads and starts no program. */
export class InventedT3 {
  behavior: DemoT3 = "answers";
  readonly #now: () => number;

  constructor(now: () => number) {
    this.#now = now;
  }

  readonly ask: Cli = async (command, signal) => {
    if (this.behavior === "closed") throw new T3Unavailable("closed");
    if (this.behavior === "quiet") await silence(signal);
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
