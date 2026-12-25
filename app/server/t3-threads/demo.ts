import type { DemoT3 } from "../../shared/hub-threads.ts";
import { INVENTED_ENVIRONMENT, inventedThreads, type StartedInDemo } from "../../demo/index.ts";
import { type StartCommand, T3Unavailable } from "../programs/index.ts";
import type { T3Cli } from "../t3-sync/index.ts";

/** Long enough to see that a start is under way. */
const START_TAKES = 1200;

/** The demo's T3. It answers the same commands with invented threads and starts no program. */
export class InventedT3 {
  #behavior: DemoT3 = "answers";
  #changed = Promise.withResolvers<undefined>();
  readonly #now: () => number;
  readonly #started: StartedInDemo[] = [];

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

  readonly ask: T3Cli = async (command, signal) => {
    while (this.#behavior === "quiet") await Promise.race([silence(signal), this.#changed.promise]);
    if (this.#behavior === "closed") throw new T3Unavailable("closed");
    if ("start" in command) return { environmentId: INVENTED_ENVIRONMENT, output: JSON.stringify(await this.#start(command, signal)) };
    const answer = inventedThreads(command, this.#now(), this.#started);
    if (answer === null) throw new Error("Read failed.");
    return { environmentId: INVENTED_ENVIRONMENT, output: JSON.stringify(answer) };
  };

  async #start({ start: project, title, text }: StartCommand, signal: AbortSignal) {
    await Promise.race([silence(signal), new Promise((resolve) => { setTimeout(resolve, START_TAKES); })]);
    if (this.#behavior === "unsure") throw new Error("No answer.");
    const id = `started-${String(this.#started.length + 1)}`;
    this.#started.push({ id, project, title, text, at: this.#now() });
    if (this.#behavior === "lost") throw new Error("No answer.");
    return { threadId: `${id}:${project}` };
  }
}

function silence(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    const end = () => { reject(new Error("No answer.")); };
    if (signal.aborted) end();
    else signal.addEventListener("abort", end, { once: true });
  });
}
