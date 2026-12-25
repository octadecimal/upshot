import type { DemoT3 } from "../../shared/hub-threads.ts";
import { INVENTED_ENVIRONMENT, inventedThreads, inventedWaits, type SentInDemo, type StartedInDemo } from "../../demo/index.ts";
import { type SendCommand, type StartCommand, T3Unavailable } from "../programs/index.ts";
import type { T3Cli } from "../t3-sync/index.ts";

/** Long enough to see that a start or a reply is under way. */
const START_TAKES = 1200;

/** The demo's T3. It answers the same commands with invented threads and starts no program. */
export class InventedT3 {
  #behavior: DemoT3 = "answers";
  #changed = Promise.withResolvers<undefined>();
  readonly #now: () => number;
  readonly #started: StartedInDemo[] = [];
  readonly #sent: SentInDemo[] = [];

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
    if ("send" in command) return { environmentId: INVENTED_ENVIRONMENT, output: JSON.stringify(await this.#send(command, signal)) };
    const answer = inventedThreads(command, this.#now(), this.#started, this.#sent);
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

  /** Like T3, this answers one waiting question, takes nothing while several wait, and otherwise queues the text. */
  async #send({ send: thread, text }: SendCommand, signal: AbortSignal) {
    await Promise.race([silence(signal), new Promise((resolve) => { setTimeout(resolve, START_TAKES); })]);
    const { questions, isWorking } = inventedWaits(thread, this.#now(), this.#started, this.#sent);
    if (this.#behavior === "unsure" || questions.length > 1) throw new Error("No answer.");
    const [question] = questions;
    this.#sent.push({ thread, text, at: this.#now(), answers: question !== undefined });
    if (this.#behavior === "lost") throw new Error("No answer.");
    if (question !== undefined) return { threadId: thread, requestId: question, delivery: "answered" };
    return { threadId: thread, delivery: isWorking ? "queued" : "started" };
  }
}

function silence(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    const end = () => { reject(new Error("No answer.")); };
    if (signal.aborted) end();
    else signal.addEventListener("abort", end, { once: true });
  });
}
