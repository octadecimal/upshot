import { hookstate } from "@hookstate/core";
import type { z } from "zod";

import {
  buildSentence, type ChoiceKind, type HubStart, type HubStarts, pressAnswerSchema, startAnswerSchema, type StartKind, type StartRequest, THREADS_PATH, titleOf,
} from "../../shared/hub-threads.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { earlierWords, kindOfBox, LOST, NOT_SENT, OFF } from "./start-words.ts";

/** How long the page waits before it asks again what became of a press. */
const ASK_AGAIN = 3000;

interface Words {
  text: string;
  kind: StartKind;
}

export interface BoxState {
  text: string;
  /** The kind that the person chose. Without one the page guesses it. */
  chosen: ChoiceKind | null;
  /** The slice whose request "Build this slice" wrote into the box, until the box is empty again. */
  request: string | null;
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

type Result = Extract<z.infer<typeof startAnswerSchema>, { state: "accepted" }> | { state: "never" }
  /** `used` means that the ID of the press may have started a thread already, so no other press can take it. */
  | { state: "refused" | "used"; why: string };

const empty = (): BoxState => ({ text: "", chosen: null, request: null, phase: "ready", from: null, notice: null, kept: {} });

/**
 * What a person types to start a thread, and what became of each press. It lives only in this page's memory. One press is one ID,
 * and nothing here sends without a press.
 */
export class StartBox {
  readonly state = hookstate<BoxState>(empty());
  readonly #project: string;
  readonly #ask: typeof ask;
  readonly #pause: () => Promise<void>;
  /**
   * The last press that never arrived, of the box under null and of each failed start under its own press. The next one from the same
   * place takes its ID, so that the two cannot both start. It stays until the server has said what became of that ID.
   */
  readonly #unsent = new Map<string | null, { press: string; words: Words }>();

  constructor(project: string, askServer = ask, pause = () => new Promise<void>((resolve) => { setTimeout(resolve, ASK_AGAIN); })) {
    this.#project = project;
    this.#ask = askServer;
    this.#pause = pause;
  }

  get now(): BoxState {
    return this.state.get({ noproxy: true });
  }

  write(text: string): void {
    const { phase, chosen, request, from, notice } = this.now;
    if (phase !== "ready") return;
    const isEmpty = titleOf(text) === "";
    // A new text gets a new guess.
    this.#change({ text, chosen: isEmpty ? null : chosen, request: isEmpty ? null : request, notice: from === null ? null : notice });
  }

  /** Writes the request to build a slice into the box. It sends nothing: only the person's Enter does. False while the box is busy. */
  fill(slice: string): boolean {
    if (this.now.phase !== "ready") return false;
    this.#change({ text: buildSentence(slice), chosen: null, request: slice, ...(this.now.from === null ? { notice: null } : {}) });
    return true;
  }

  choose(kind: ChoiceKind): void {
    if (this.now.phase === "ready") this.#change({ chosen: kind });
  }

  /** Starts a thread from what the box holds. */
  async press(page: Page): Promise<void> {
    const { text } = this.now;
    if (titleOf(text) !== "") await this.#send({ text, kind: kindOfBox(this.now) }, null, page);
  }

  /** Starts a failed one again, as a new press that takes its place. */
  async again(failed: string, page: Page): Promise<void> {
    const words = this.now.kept[failed];
    if (words !== undefined) await this.#send(words, failed, page);
  }

  /** Starts another from the text of one that may have started, which keeps its row and its text. */
  async another(unclear: string, page: Page): Promise<void> {
    const words = this.now.kept[unclear];
    if (words !== undefined) await this.#send(words, unclear, page, false);
  }

  /** Says something under the box, such as what became of a row that is gone. */
  say(notice: string): void {
    if (this.now.phase === "ready") this.#change({ from: null, notice });
  }

  /** Lets go of a start's text, once it runs or its record is removed. */
  drop(press: string): void {
    this.#unsent.delete(press);
    if (press in this.now.kept) this.#change({ kept: this.#keptWithout(press) });
  }

  /** Lets go of the text of each start that has its thread, or whose record is gone. `readAgain` asks the server for its list now. */
  async settle(starts: readonly HubStart[], readAgain: () => Promise<HubStarts | null>): Promise<void> {
    for (const { press, state } of starts) if (state === "started") this.drop(press);
    const gone = Object.keys(this.now.kept).filter((kept) => !starts.some(({ press }) => press === kept));
    if (gone.length === 0) return;
    // This list can be from before a start. One that is asked for now is not.
    const newest = await readAgain();
    if (newest?.state !== "read") return;
    for (const kept of gone) if (!newest.starts.some(({ press }) => press === kept)) this.drop(kept);
  }

  async #send(words: Words, from: string | null, { run, accepted }: Page, isReplacing = from !== null): Promise<void> {
    // This is set before anything waits, so a second press in the same moment finds it.
    if (this.now.phase !== "ready") return;
    const earlier = this.#unsent.get(from);
    const press = earlier?.press ?? crypto.randomUUID();
    this.#change({ phase: "sending", from, notice: null });
    const replaced = isReplacing ? from : null;
    const result = await this.#resultOf({ project: this.#project, press, run, ...words, ...(replaced === null ? {} : { replaces: replaced }) });
    if (result.state === "never") {
      // Its row can be removed meanwhile, and its text with it.
      if (from === null || from in this.now.kept) this.#unsent.set(from, { press, words });
      this.#change({ phase: "ready", notice: NOT_SENT });
      return;
    }
    if (result.state !== "refused") this.#unsent.delete(from);
    if (result.state !== "accepted") {
      this.#change({ phase: "ready", notice: result.why });
      return;
    }
    const { start, isNew } = result;
    const keep = (sent: Words) => start.state === "started" ? {} : { [press]: sent };
    if (!isNew && earlier !== undefined && (earlier.words.text !== words.text || earlier.words.kind !== words.kind)) {
      // The press that seemed lost had arrived after all, with what the person had typed then.
      this.#change({ phase: "ready", notice: earlierWords(start.title), kept: { ...this.now.kept, ...keep(earlier.words) } });
      accepted(start, null);
      return;
    }
    const kept = { ...(replaced === null ? this.now.kept : this.#keptWithout(replaced)), ...keep(words) };
    this.#change({ phase: "ready", kept, ...(from === null ? { text: "", chosen: null, request: null } : {}) });
    accepted(start, replaced);
  }

  async #resultOf(request: StartRequest): Promise<Result> {
    try {
      const answer = await this.#ask("POST", `${THREADS_PATH}/starts`, startAnswerSchema, request);
      return answer.state === "off" ? { state: "refused", why: OFF } : answer;
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      // With any other problem the server refused the press, or the page did not send it.
      if (error.reason !== "unreachable" && error.reason !== "unreadable") {
        return { state: error.code === "press-used" ? "used" : "refused", why: error.reason === "refused" ? error.message : NOT_SENT };
      }
    }
    this.#change({ phase: "asking" });
    for (;;) {
      try {
        const known = await this.#ask("GET", `${THREADS_PATH}/starts/press?project=${request.project}&press=${request.press}&run=${encodeURIComponent(request.run)}`, pressAnswerSchema);
        if (known.state === "known") return { state: "accepted", isNew: false, start: known.start };
        return known.state === "never" ? { state: "never" } : { state: "used", why: LOST };
      } catch (error) {
        if (!(error instanceof ConnectionProblem)) throw error;
        if (error.reason !== "unreachable") return { state: "used", why: LOST };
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
