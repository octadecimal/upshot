import { hookstate } from "@hookstate/core";
import type { z } from "zod";

import {
  type HubStart, pressAnswerSchema, startAnswerSchema, type StartKind, type StartRequest, THREADS_PATH,
} from "../../shared/hub-threads.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { earlierWords, guessKind, LOST, NOT_SENT, OFF } from "./start-words.ts";

/** How long the page waits before it asks again what became of a press. */
const ASK_AGAIN = 3000;

interface Words {
  text: string;
  kind: StartKind;
}

export interface BoxState {
  text: string;
  /** The kind that the person chose. Without one the page guesses it. */
  chosen: StartKind | null;
  /** `asking` means that the answer to a press was lost, and the page asks what became of it. */
  phase: "ready" | "sending" | "asking";
  /** The failed start that the last press tried again, or null when it came from the box. */
  from: string | null;
  /** Why the last press gave no start. */
  notice: string | null;
  /** The whole text of the starts that this page sent and that have not become threads. */
  kept: Readonly<Partial<Record<string, Words>>>;
}

interface Page {
  /** The run of the server that the page knows. */
  run: string;
  accepted: (start: HubStart, replaced: string | null) => void;
}

type Result = Extract<z.infer<typeof startAnswerSchema>, { state: "accepted" }> | { state: "never" } | { state: "refused"; why: string };

const empty = (): BoxState => ({ text: "", chosen: null, phase: "ready", from: null, notice: null, kept: {} });

/**
 * What a person types to start a thread, and what became of each press. It lives only in this page's memory. One press is one ID,
 * and nothing here sends without a press.
 */
export class StartBox {
  readonly state = hookstate<BoxState>(empty());
  readonly #project: string;
  readonly #ask: typeof ask;
  readonly #pause: () => Promise<void>;
  /** The last press when it never arrived. The next one takes its ID, so that the two cannot both start. */
  #unsent: { press: string; words: Words } | null = null;

  constructor(project: string, askServer = ask, pause = () => new Promise<void>((resolve) => { setTimeout(resolve, ASK_AGAIN); })) {
    this.#project = project;
    this.#ask = askServer;
    this.#pause = pause;
  }

  get now(): BoxState {
    return this.state.get({ noproxy: true });
  }

  write(text: string): void {
    const { phase, chosen, from, notice } = this.now;
    if (phase !== "ready") return;
    // A new text gets a new guess.
    this.#change({ text, chosen: text.trim() === "" ? null : chosen, notice: from === null ? null : notice });
  }

  choose(kind: StartKind): void {
    if (this.now.phase === "ready") this.#change({ chosen: kind });
  }

  /** Starts a thread from what the box holds. */
  async press(page: Page): Promise<void> {
    const { text, chosen } = this.now;
    if (text.trim() !== "") await this.#send({ text, kind: chosen ?? guessKind(text) }, null, page);
  }

  /** Starts a failed one again, as a new press that takes its place. */
  async again(failed: string, page: Page): Promise<void> {
    const words = this.now.kept[failed];
    if (words !== undefined) await this.#send(words, failed, page);
  }

  /** Lets go of a start's text, once it runs or its record is removed. */
  drop(press: string): void {
    if (press in this.now.kept) this.#change({ kept: this.#keptWithout(press) });
  }

  async #send(words: Words, from: string | null, { run, accepted }: Page): Promise<void> {
    // This is set before anything waits, so a second press in the same moment finds it.
    if (this.now.phase !== "ready") return;
    const earlier = this.#unsent;
    this.#unsent = null;
    const press = earlier?.press ?? crypto.randomUUID();
    this.#change({ phase: "sending", from, notice: null });
    const result = await this.#resultOf({ project: this.#project, press, ...words, ...(from === null ? {} : { replaces: from }) }, run);
    if (result.state === "never") {
      this.#unsent = { press, words };
      this.#change({ phase: "ready", notice: NOT_SENT });
      return;
    }
    if (result.state === "refused") {
      this.#change({ phase: "ready", notice: result.why });
      return;
    }
    const { start, isNew } = result;
    if (!isNew && earlier !== null && (earlier.words.text !== words.text || earlier.words.kind !== words.kind)) {
      // The press that seemed lost had arrived after all, with what the person had typed then.
      this.#change({ phase: "ready", notice: earlierWords(start.title), kept: { ...this.now.kept, [press]: earlier.words } });
      accepted(start, null);
      return;
    }
    const kept = { ...(from === null ? this.now.kept : this.#keptWithout(from)), [press]: words };
    this.#change({ phase: "ready", kept, ...(from === null ? { text: "", chosen: null } : {}) });
    accepted(start, from);
  }

  async #resultOf(request: StartRequest, run: string): Promise<Result> {
    try {
      const answer = await this.#ask("POST", `${THREADS_PATH}/starts`, startAnswerSchema, request);
      return answer.state === "off" ? { state: "refused", why: OFF } : answer;
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      // With any other problem the server refused the press, or the page did not send it.
      if (error.reason !== "unreachable" && error.reason !== "unreadable") return { state: "refused", why: error.reason === "refused" ? error.message : NOT_SENT };
    }
    this.#change({ phase: "asking" });
    for (;;) {
      try {
        const known = await this.#ask("GET", `${THREADS_PATH}/starts/press?project=${request.project}&press=${request.press}&run=${encodeURIComponent(run)}`, pressAnswerSchema);
        if (known.state === "known") return { state: "accepted", isNew: false, start: known.start };
        return known.state === "never" ? { state: "never" } : { state: "refused", why: LOST };
      } catch (error) {
        if (!(error instanceof ConnectionProblem)) throw error;
        if (error.reason !== "unreachable") return { state: "refused", why: LOST };
      }
      await this.#pause();
    }
  }

  #keptWithout(press: string): BoxState["kept"] {
    return Object.fromEntries(Object.entries(this.now.kept).filter(([one]) => one !== press));
  }

  #change(changes: Partial<BoxState>): void {
    this.state.set({ ...this.now, ...changes });
  }
}
