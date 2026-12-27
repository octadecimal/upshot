import { hookstate } from "@hookstate/core";
import type { z } from "zod";

import { type ApprovalRequest, type HubReply, REPLIES_PATH, replyAnswerSchema, replyPressSchema, type ReplyRequest } from "../../shared/hub-replies.ts";
import { type HubThread, type HubThreads, type ThreadMessages, type ThreadPull, type ThreadWaiting, titleOf } from "../../shared/hub-threads.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import {
  APPROVAL_LOST, APPROVAL_NOT_SENT, APPROVAL_OFF, approvalOutcome, cannotApprove, cannotReply, CHANGED_MEANWHILE, earlierOutcome, NOT_TAKEN, type Outcome, outcomeOf, pullKey, REPLY_LOST,
  REPLY_NOT_SENT, REPLY_OFF, type ReplyMark, tooLong, UNREAD_BEFORE,
} from "./reply-words.ts";

/** How long the page waits between its questions while a reply is on its way, and while the PC does not answer. */
const PERIOD = 1000;
const ASK_AGAIN = 3000;

/** Stands for what waits in a thread that the person began to write to before the page could read it. No digest looks like this. */
const UNREAD = "unread";

export interface ReplyState {
  text: string;
  /** `asking` means that the PC does not answer, and the page goes on asking what became of the press. */
  phase: "ready" | "sending" | "asking";
  outcome: Outcome | null;
  /**
   * The last press on "Tested, merge": its pull request, and what became of it, which is null while it is on its way. The page has
   * neither its text nor its code.
   */
  approval: { pull: string; outcome: Outcome | null } | null;
  /** How many presses have ended. After each the thread is read again. */
  ended: number;
}

/** Whether the press that is on its way is an approval, and not what the box holds. */
export function isApproving({ phase, approval }: ReplyState): boolean {
  return phase !== "ready" && approval?.outcome === null;
}

type Result = Extract<z.infer<typeof replyPressSchema>, { state: "known" }> | { state: "never" | "lost" } | { state: "refused"; why: string };

/** What the boxes of a project share, and what a test replaces. */
interface Shared {
  changed: () => void;
  ended: () => void;
  ask: typeof ask;
  pause: (ms: number) => Promise<void>;
}

/**
 * What a person types to one thread, and what became of the last press. It lives only in this page's memory. One press is one ID,
 * and nothing here sends without a press.
 */
export class ReplyBox {
  readonly state = hookstate<ReplyState>({ text: "", phase: "ready", outcome: null, approval: null, ended: 0 });
  /** The thread as the page last knew it, for when T3's list no longer has it. */
  readonly thread: HubThread;
  readonly #project: string;
  readonly #shared: Shared;
  /**
   * What waited in the thread when the person last saw it, or null without a draft. It changes only when the page has told the person
   * to read the thread again, so whatever comes up otherwise costs one Enter that sends nothing.
   */
  #seen: string | null = null;
  /** Whether the words about the last press send the person to the thread, so that the read after it counts as seen. */
  #isToldToRead = false;
  /**
   * The question that the last press was to answer, once the server saw that very press end without a confirmation, and the words for
   * that.
   */
  #question: { digest: string; unclear: Outcome } | null = null;
  /**
   * The last press that never arrived. The next one takes its ID, so that the two cannot both send. It stays until the server has said
   * what became of that ID.
   */
  #unsent: { press: string; attempt: number } | null = null;
  /** The same for each pull request's "Tested, merge". */
  readonly #unsentApprovals = new Map<string, { press: string; attempt: number }>();
  /** The last attempt before the text changed. What arrived with this one or an earlier one is another text. */
  #changedAfter = 0;
  #isForgotten = false;
  #isOpen = false;
  /** Whether the open row had a mark, so that it may be in view only for that and stays when the mark goes. */
  #isHeld = false;

  constructor(project: string, thread: HubThread, shared: Shared) {
    this.#project = project;
    this.thread = thread;
    this.#shared = shared;
  }

  get now(): ReplyState {
    return this.state.get({ noproxy: true });
  }

  get mark(): ReplyMark | null {
    const { text, phase, outcome, approval } = this.now;
    if (phase !== "ready") return "sending";
    if (outcome !== null && outcome.kind !== "sent") return outcome.kind;
    // An approval that did not end well stays in view like a reply, because it is sent as one.
    if (approval?.outcome != null && approval.outcome.kind !== "sent") return approval.outcome.kind;
    return titleOf(text) === "" ? null : "draft";
  }

  get isHeld(): boolean {
    return this.#isHeld;
  }

  write(text: string, waiting: ThreadWaiting): void {
    if (this.now.phase !== "ready") return;
    this.#changedAfter = this.#unsent?.attempt ?? 0;
    this.#seen = titleOf(text) === "" ? null : this.#seen ?? waiting?.digest ?? UNREAD;
    this.#isToldToRead = false;
    this.#change({ text, outcome: null });
  }

  /** Sends what the box holds, to the thread as `answer` shows it. `run` is the run of the server that the page knows. */
  async press(answer: ThreadMessages | null, run: string): Promise<void> {
    const { phase, text } = this.now;
    // `sending` is set before anything waits, so a second press in the same moment finds it.
    if (phase !== "ready" || titleOf(text) === "" || tooLong(text) !== null || cannotReply(answer) !== null) return;
    if (answer?.state !== "read" || answer.waiting === null) return;
    const { digest, questions } = answer.waiting;
    const seen = this.#seen;
    this.#seen = digest;
    this.#isToldToRead = false;
    // Without a question the text goes out as the message that the person wrote.
    if (seen === UNREAD ? questions > 0 : seen !== digest) {
      this.#change({ outcome: { kind: "not-sent", words: seen === UNREAD ? UNREAD_BEFORE : CHANGED_MEANWHILE } });
      return;
    }
    const press = this.#unsent?.press ?? crypto.randomUUID();
    const attempt = (this.#unsent?.attempt ?? 0) + 1;
    this.#change({ phase: "sending", outcome: null });
    const result = await this.#resultOf(REPLIES_PATH, { project: this.#project, thread: this.thread.key, press, run, attempt, shown: digest, text }, { off: REPLY_OFF, notSent: REPLY_NOT_SENT });
    if (this.#isForgotten) return;
    if (result.state === "never") {
      this.#unsent = { press, attempt };
      this.#change({ phase: "ready", outcome: { kind: "not-sent", words: REPLY_NOT_SENT } });
      return;
    }
    if (result.state === "refused") {
      this.#change({ phase: "ready", outcome: { kind: "not-sent", words: result.why } });
      return;
    }
    const isEarlier = result.state === "known" && result.reply.attempt <= this.#changedAfter;
    this.#unsent = null;
    this.#changedAfter = 0;
    const outcome: Outcome = result.state === "known" ? outcomeOf(result.reply, questions === 1) : { kind: "unclear", words: REPLY_LOST };
    // An earlier press may have been for another question. And without the server that ran it, T3's program can still be running.
    const isOwn = result.state === "known" && result.reply.attempt === attempt;
    this.#question = isOwn && outcome.kind === "unclear" && questions === 1 ? { digest, unclear: outcome } : null;
    this.#isToldToRead = !isEarlier && (outcome.kind === "unclear" || (result.state === "known" && result.reply.reason === "changed"));
    const isGone = !isEarlier && (outcome.kind === "sent" || outcome.kind === "other");
    if (isGone) this.#seen = null;
    this.#change({ phase: "ready", outcome: isEarlier ? earlierOutcome(outcome) : outcome, ended: this.now.ended + 1, ...(isGone ? { text: "" } : {}) });
    this.#shared.ended();
  }

  /**
   * Sends "Tested, merge" for one pull request of the thread as `answer` shows it. The page names the pull request and what waited,
   * and the server writes the text. It leaves what the box holds alone.
   */
  async approve(pull: Pick<ThreadPull, "host" | "repository" | "number">, answer: ThreadMessages | null, run: string): Promise<void> {
    // `sending` is set before anything waits, so a second press in the same moment finds it.
    if (this.now.phase !== "ready" || cannotApprove(answer) !== null || answer?.state !== "read" || answer.waiting === null || answer.seen === undefined) return;
    const key = pullKey(pull);
    const unsent = this.#unsentApprovals.get(key);
    const press = unsent?.press ?? crypto.randomUUID();
    const attempt = (unsent?.attempt ?? 0) + 1;
    this.#change({ phase: "sending", approval: { pull: key, outcome: null } });
    const { host, repository, number } = pull;
    const request: ApprovalRequest = { project: this.#project, thread: this.thread.key, press, run, attempt, shown: answer.waiting.digest, seen: answer.seen, host, repository, number };
    const result = await this.#resultOf(`${REPLIES_PATH}/approval`, request, { off: APPROVAL_OFF, notSent: APPROVAL_NOT_SENT });
    if (this.#isForgotten) return;
    const end = (outcome: Outcome, hasEnded: boolean) => { this.#change({ phase: "ready", approval: { pull: key, outcome }, ...(hasEnded ? { ended: this.now.ended + 1 } : {}) }); };
    if (result.state === "never") {
      this.#unsentApprovals.set(key, { press, attempt });
      end({ kind: "not-sent", words: APPROVAL_NOT_SENT }, false);
      return;
    }
    if (result.state === "refused") {
      end({ kind: "not-sent", words: result.why }, false);
      return;
    }
    this.#unsentApprovals.delete(key);
    end(result.state === "known" ? approvalOutcome(result.reply) : { kind: "unclear", words: APPROVAL_LOST }, true);
    this.#shared.ended();
  }

  /** Takes what the page shows from a read that was asked for after the press number `ended` had ended. */
  reread(ended: number, answer: ThreadMessages | null): void {
    const { phase, outcome, ended: newest } = this.now;
    if (phase !== "ready" || ended !== newest || answer === null) return;
    const digest = answer.state === "read" ? answer.waiting?.digest ?? null : null;
    if (digest !== null) {
      if (this.#isToldToRead) this.#seen = digest;
      this.#isToldToRead = false;
    }
    if (this.#question === null || (outcome?.kind !== "unclear" && outcome?.words !== NOT_TAKEN)) return;
    // T3 can take a slow answer after a read that still had its question, so this holds only while the page shows that question.
    const next: Outcome = digest === this.#question.digest ? { kind: "not-sent", words: NOT_TAKEN } : this.#question.unclear;
    if (next.kind !== outcome.kind) this.#change({ outcome: next });
  }

  open(): void {
    this.#isOpen = true;
    this.release();
  }

  /** The person closed the thread, so they have read what became of a reply that was sent. */
  leave(): void {
    this.#isOpen = false;
    const { outcome, approval } = this.now;
    const isRead = (one: Outcome | null | undefined) => one?.kind === "sent" || one?.kind === "other";
    if (isRead(outcome) || isRead(approval?.outcome)) this.#change({ ...(isRead(outcome) ? { outcome: null } : {}), ...(isRead(approval?.outcome) ? { approval: null } : {}) });
    this.release();
  }

  /** The person changed the filter or opened or closed the thread. An open row is held from now on only for a mark that it has now. */
  release(): void {
    this.#isHeld = this.#isOpen && this.mark !== null;
    this.#shared.changed();
  }

  /** Lets go of everything, for the next person who signs in. */
  forget(): void {
    this.#isForgotten = true;
    this.#unsent = null;
    this.#unsentApprovals.clear();
    this.#change({ text: "", phase: "ready", outcome: null, approval: null });
  }

  /** Asks until the reply has ended. It never sends the text a second time. */
  async #resultOf(path: typeof REPLIES_PATH | `${typeof REPLIES_PATH}/approval`, request: ReplyRequest | ApprovalRequest, words: { off: string; notSent: string }): Promise<Result> {
    const { project, thread, press, run } = request;
    let reply: HubReply | null = null;
    try {
      const answer = await this.#shared.ask("POST", path, replyAnswerSchema, request);
      if (answer.state === "off") return { state: "refused", why: words.off };
      reply = answer.reply;
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      // With any other problem the server refused the press, or the page did not send it.
      if (error.reason !== "unreachable" && error.reason !== "unreadable") {
        return error.code === "press-used" ? { state: "lost" } : { state: "refused", why: error.reason === "refused" ? error.message : words.notSent };
      }
      this.#change({ phase: "asking" });
    }
    const query = new URLSearchParams({ project, thread, press, run }).toString();
    for (let isFirst = reply === null; ; isFirst = false) {
      if (reply !== null && reply.state !== "sending") return { state: "known", reply };
      if (!isFirst) await this.#shared.pause(this.now.phase === "asking" ? ASK_AGAIN : PERIOD);
      if (this.#isForgotten) return { state: "lost" };
      try {
        const known = await this.#shared.ask("GET", `${REPLIES_PATH}/press?${query}`, replyPressSchema);
        // Once the server had the press, only a server that knows nothing of it can say that it never arrived.
        if (known.state !== "known") return { state: known.state === "never" && reply === null ? "never" : "lost" };
        reply = known.reply;
        this.#change({ phase: "sending" });
      } catch (error) {
        if (!(error instanceof ConnectionProblem)) throw error;
        if (error.reason !== "unreachable") return { state: "lost" };
        this.#change({ phase: "asking" });
      }
    }
  }

  #change(changes: Partial<ReplyState>): void {
    this.state.set({ ...this.now, ...(this.#isForgotten ? { text: "", phase: "ready", outcome: null, approval: null } : changes) });
    this.#isHeld ||= this.#isOpen && this.mark !== null;
    this.#shared.changed();
  }
}

/** A thread whose row stays in view, because the person wrote to it and has to know of that. Without a mark it is open and held. */
export interface MarkedThread {
  thread: HubThread;
  mark: ReplyMark | null;
}

/** A thread with a draft or an unclear reply stays when T3 is closed or lists it no longer, but not when T3 actions are off. */
export function rowsWith(marked: readonly MarkedThread[], list: HubThreads | null, isStale: boolean): readonly HubThread[] {
  const listed = list?.state === "read" ? list.threads : [];
  if (list === null ? !isStale : list.state === "off") return [];
  const others = marked.filter(({ thread }) => !listed.some(({ key }) => key === thread.key));
  return [...listed, ...others.map(({ thread }): HubThread => ({ ...thread, state: "unknown" }))];
}

/** The boxes of one project's threads, one for each thread that was opened. */
export class ReplyBoxes {
  readonly marked = hookstate<readonly MarkedThread[]>([]);
  /** The places of marked rows, while the person looks at a different view. */
  readonly draftPlaces = new Map<string, string>();
  /** How many replies have ended here. After each the list of the threads is read again. */
  readonly ended = hookstate(0);
  readonly #project: string;
  readonly #shared: Shared;
  readonly #boxes = new Map<string, ReplyBox>();

  constructor(project: string, askServer = ask, pause = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); })) {
    this.#project = project;
    this.#shared = {
      ask: askServer, pause,
      changed: () => { this.#mark(); },
      ended: () => { this.ended.set((before) => before + 1); },
    };
  }

  of(thread: HubThread): ReplyBox {
    const box = this.#boxes.get(thread.key) ?? new ReplyBox(this.#project, thread, this.#shared);
    this.#boxes.set(thread.key, box);
    return box;
  }

  /** The person changed the filter, which may hide an open row now that nothing marks it any more. */
  release(): void {
    for (const box of this.#boxes.values()) box.release();
  }

  forget(): void {
    const boxes = [...this.#boxes.values()];
    this.#boxes.clear();
    this.draftPlaces.clear();
    for (const box of boxes) box.forget();
    this.#mark();
  }

  /** Typing changes the marks only when a draft begins or ends, so the timeline is not drawn again for each letter. */
  #mark(): void {
    const marked = [...this.#boxes.values()].flatMap(({ thread, mark, isHeld }) => mark === null && !isHeld ? [] : [{ thread, mark }]);
    const before = this.marked.get({ noproxy: true });
    if (marked.length === before.length && marked.every(({ thread, mark }, index) => before[index]?.mark === mark && before[index].thread.key === thread.key)) return;
    this.marked.set(marked);
  }
}
