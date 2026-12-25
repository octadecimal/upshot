import { z } from "zod";

import {
  type ApprovalRequest, approvalRequestSchema, approvalWords, type HubReply, REPLIES_PATH, replyAnswerSchema, replyPressSchema, replyQuerySchema, type ReplyReason, type ReplyRequest,
  replyRequestSchema,
} from "../../shared/hub-replies.ts";
import type { ThreadPull } from "../../shared/hub-threads.ts";
import { SERVER_STOPPING } from "../../shared/sign-in.ts";
import { type AreaContext, noBody, Problem, type Route, route } from "../http/index.ts";
import { codeOf } from "../log/index.ts";
import { NotLaunched, T3Unavailable } from "../programs/index.ts";
import { type T3Cli, t3Id } from "../t3-sync/index.ts";
import type { Codes } from "./codes.ts";
import { queryOf } from "./query.ts";
import { lastMessages, type ListedThread, listProject, shownWaiting, type Waiting, waitingIn } from "./reader.ts";
import { actionsAreOn } from "./switch.ts";

/** How long the look at the thread just before the send may take. What it leaves behind needs up to two seconds more to end. */
const CHECK_DEADLINE = 6000;
const SEND_DEADLINE = 30_000;

/** What T3 prints for a message that it took, and for a question that it answered. */
const takenSchema = z.discriminatedUnion("delivery", [
  z.object({ threadId: t3Id, delivery: z.enum(["started", "queued", "steered", "restarted"]) }),
  z.object({ threadId: t3Id, delivery: z.literal("answered"), requestId: z.string() }),
]);

interface Options {
  cli: T3Cli;
  codes: Codes;
  /** The folder that T3 knows the project by. It throws when the project is gone. */
  folderOf: (project: string) => string;
  /** Called when a reply ended, before anybody can hear of it. What was read of the thread until then is old. */
  ended: (project: string, thread: string) => void;
}

type Ended = Pick<HubReply, "state" | "reason" | "isOther">;

/** What a press sends: the person's text, or the approval of one pull request, whose text the server writes. */
type Message = { text: string } | { pull: Pick<ThreadPull, "host" | "repository" | "number">; seen: string };

/** One press, for as long as this server runs. It holds none of the text. */
interface Press {
  readonly project: string;
  readonly thread: string;
  readonly attempt: number;
  /** When the press arrived. The checks that follow take time, and a handoff that comes during them is later than the press. */
  readonly pressedAt: string;
  readonly end: AbortController;
  /** Until this is set the server only checks. */
  isLaunched: boolean;
  result: Ended;
  ended: Promise<void>;
}

const notSent = (reason: ReplyReason): Ended => ({ state: "not-sent", reason, isOther: false });
const UNCLEAR: Ended = { state: "unclear", reason: null, isOther: false };

/**
 * Sends a person's replies, one at a time for each thread. No press sends two, and nothing is sent again without one. The IDs of the
 * presses are only in memory, so after a restart nobody knows what became of an earlier one.
 */
export class Replies {
  readonly #context: AreaContext;
  readonly #options: Options;
  readonly #presses = new Map<string, Press>();
  #isStopping = false;

  constructor(context: AreaContext, options: Options) {
    this.#context = context;
    this.#options = options;
    context.stop.add("streams", () => this.#stop());
  }

  readonly routes: readonly Route[] = [
    route({ method: "POST", path: REPLIES_PATH, body: replyRequestSchema, handle: ({ body }) => this.send(body) }),
    route({ method: "POST", path: `${REPLIES_PATH}/approval`, body: approvalRequestSchema, handle: ({ body }) => this.approve(body) }),
    route({
      method: "GET", path: `${REPLIES_PATH}/press`, body: noBody,
      handle: ({ request }) => this.find(queryOf(replyQuerySchema, request.query)),
    }),
  ];

  /** Accepts a press at once. The check and the send run on in the server. */
  send({ text, ...press }: ReplyRequest): z.infer<typeof replyAnswerSchema> {
    return this.#accept(press, { text });
  }

  /**
   * Accepts a press on "Tested, merge" like a reply. Its text is the server's, with a code that is made once every check has
   * passed.
   */
  approve({ host, repository, number, seen, ...press }: ApprovalRequest): z.infer<typeof replyAnswerSchema> {
    return this.#accept(press, { pull: { host, repository, number }, seen });
  }

  #accept({ project, thread, press, run, shown, attempt }: Omit<ReplyRequest, "text">, message: Message): z.infer<typeof replyAnswerSchema> {
    const earlier = this.#presses.get(press);
    if (earlier !== undefined) {
      if (!isFor(earlier, project, thread)) throw new Problem(409, "press-used", "This was already sent once, so nothing was sent now.");
      return { state: "accepted", reply: shownReply(earlier) };
    }
    if (!this.#isOn()) return { state: "off" };
    const folder = this.#options.folderOf(project);
    // This request may have begun before the stop did.
    if (this.#isStopping) throw new Problem(503, SERVER_STOPPING, "The dashboard's server is stopping. Nothing was sent.");
    if (!this.#isThisRun(run)) {
      throw new Problem(409, "server-restarted", "The dashboard's server restarted since this page last heard from it. Nothing was sent. Your text is still here, so try again.");
    }
    if ([...this.#presses.values()].some((one) => one.thread === thread && one.result.state === "sending")) {
      throw new Problem(409, "busy", "Another reply is on its way to this thread, so nothing was sent. Your text is still here. Try again in a moment.");
    }
    const own: Press = {
      project, thread, attempt, pressedAt: new Date(this.#context.now()).toISOString(), end: new AbortController(), isLaunched: false,
      result: { state: "sending", reason: null, isOther: false }, ended: Promise.resolve(),
    };
    this.#presses.set(press, own);
    own.ended = this.#run(own, { folder, shown, press, message }).then((result) => { this.#end(own, result); });
    return { state: "accepted", reply: shownReply(own) };
  }

  /** The switch does not matter here, because T3 is not asked and the answer has nothing of T3's. */
  find({ project, thread, press, run }: z.infer<typeof replyQuerySchema>): z.infer<typeof replyPressSchema> {
    const own = this.#presses.get(press);
    if (own !== undefined && isFor(own, project, thread)) return { state: "known", reply: shownReply(own) };
    return { state: own === undefined && this.#isThisRun(run) ? "never" : "forgotten" };
  }

  /** Ends for good every reply that T3's program was not run for yet. One that T3 already has goes on. */
  giveUp(reason: "off" | "stopped"): void {
    for (const own of this.#presses.values()) {
      if (own.isLaunched || own.result.state !== "sending") continue;
      this.#end(own, notSent(reason));
      own.end.abort();
    }
  }

  #isThisRun(run: string): boolean {
    const server = this.#context.data.sections.get("server");
    return server?.name === "server" && server.data.runId === run;
  }

  #isOn(): boolean {
    return actionsAreOn(this.#context.data.home);
  }

  /** The switch, read again. A reply that was given up stays so when the switch is on again. */
  #mayGoOn({ end }: Press): boolean {
    return !end.signal.aborted && this.#isOn();
  }

  /** Never fails. Until T3's program is run every failure is certain, and afterwards none is. */
  async #run(own: Press, { folder, shown, press, message }: { folder: string; shown: string; press: string; message: Message }): Promise<Ended> {
    const { signal: end } = own.end;
    let listed: ListedThread | undefined;
    let waiting: Waiting | null;
    let seen: string | null = null;
    try {
      const signal = AbortSignal.any([end, AbortSignal.timeout(CHECK_DEADLINE)]);
      listed = (await listProject(this.#options.cli, folder, signal)).find((one) => one.thread.key === own.thread);
      if (listed === undefined) return notSent("gone");
      // Turning the switch off also stops the look between its two commands.
      if (!this.#mayGoOn(own)) return notSent("off");
      // An approval counts for the messages that the person saw, so T3 gives them again with what waits.
      if ("pull" in message) ({ waiting, seen } = await lastMessages(this.#options.cli, listed, signal));
      else waiting = await waitingIn(this.#options.cli, listed, signal);
      if (!this.#context.data.isRegistered(own.project)) throw new Error("The project is gone.");
    } catch (error) {
      return notSent(error instanceof T3Unavailable ? error.reason : "unreadable");
    }
    if (waiting === null) return notSent("unreadable");
    const pull = "pull" in message ? message.pull : null;
    // An approval would otherwise be taken as the answer to a question, or wait behind a request that the person has not decided.
    if (pull !== null && waiting.questions.length + waiting.permissions > 0) return notSent("waiting");
    if (shownWaiting(listed, waiting)?.digest !== shown) return notSent("changed");
    // The list was read after the press, so this is the state that T3 has of the pull request now.
    const isOpen = ({ host, repository, number, state }: ThreadPull) => state === "open" && host === pull?.host && repository === pull.repository && number === pull.number;
    if (pull !== null && listed.thread.pulls?.some(isOpen) !== true) return notSent("not-open");
    // A message that came since the page's read can be a handoff of a later revision, which the person did not see.
    if ("pull" in message && seen !== message.seen) return notSent("new-messages");
    // T3 refuses these itself, but by then its failure would look like any other.
    if (waiting.questions.length > 1) return notSent("several");
    if (!this.#mayGoOn(own)) return notSent("off");
    // From here to the send nothing waits, so a code is made only for a press that passed every check, and is recorded before T3
    // gets it.
    let code: ReturnType<Codes["make"]> | null = null;
    let text: string;
    if (pull === null) text = "text" in message ? message.text : "";
    else {
      try {
        code = this.#options.codes.make({
          action: "merge", project: own.project, press, pressedAt: own.pressedAt,
          repository: `${pull.host}/${pull.repository}`, number: pull.number, thread: listed.id, environment: listed.environmentId,
        });
      } catch (error) {
        this.#context.log("hub-code-not-saved", { code: codeOf(error) });
        return notSent("no-code");
      }
      text = approvalWords(pull.repository, pull.number) + code.lines;
    }
    own.isLaunched = true;
    try {
      const { output, environmentId } = await this.#options.cli({ send: listed.id, text }, AbortSignal.any([end, AbortSignal.timeout(SEND_DEADLINE)]));
      const answer: unknown = JSON.parse(output);
      const taken = takenSchema.parse(answer);
      if (taken.threadId !== listed.id || environmentId !== listed.environmentId) return UNCLEAR;
      const [question] = waiting.questions;
      // A question came up between the check and the send, and T3 took the approval as its answer. That approves nothing, so the
      // code must show nothing.
      if (taken.delivery === "answered") this.#forget(code);
      return taken.delivery === "answered"
        ? { state: "answered", reason: null, isOther: taken.requestId !== question }
        : { state: "sent", reason: null, isOther: question !== undefined };
    } catch (error) {
      if (!(error instanceof NotLaunched)) return UNCLEAR;
      // No thread got the code, so nothing can show it.
      this.#forget(code);
      return notSent(error instanceof T3Unavailable ? error.reason : "failed");
    }
  }

  #forget(code: ReturnType<Codes["make"]> | null): void {
    try {
      code?.takeBack();
    } catch (problem) {
      this.#context.log("hub-code-not-removed", { code: codeOf(problem) });
    }
  }

  /** The first end counts. */
  #end(own: Press, result: Ended): void {
    if (own.result.state !== "sending") return;
    own.result = result;
    this.#options.ended(own.project, own.thread);
    this.#context.log(`hub-reply-${result.state}`);
  }

  /** Ends what runs, and says at once how, for as long as this server still answers. */
  async #stop(): Promise<void> {
    this.#isStopping = true;
    this.giveUp("stopped");
    const running = [...this.#presses.values()];
    for (const own of running) {
      this.#end(own, UNCLEAR);
      own.end.abort();
    }
    await Promise.all(running.map(({ ended }) => ended));
  }
}

function isFor(own: Press, project: string, thread: string): boolean {
  return own.project === project && own.thread === thread;
}

function shownReply({ attempt, result }: Press): HubReply {
  return { attempt, ...result };
}
