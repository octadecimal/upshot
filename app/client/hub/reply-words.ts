import type { HubReply, ReplyReason } from "../../shared/hub-replies.ts";
import { type HubThread, LONGEST_TEXT, type ThreadMessages, type ThreadPull, type ThreadWaiting } from "../../shared/hub-threads.ts";
import { UNREAD_WORDS } from "./threads-words.ts";

/**
 * What the page says of the last press. `other` was sent, but T3 took it for something else than the page showed. `not-sent` is certain,
 * and `unclear` is not known.
 */
export interface Outcome {
  kind: "sent" | "other" | "not-sent" | "unclear";
  words: string;
}

/** What the row of a closed thread says. A draft and a press without a good end stay in view under every filter. */
export type ReplyMark = "draft" | "sending" | Exclude<Outcome["kind"], "sent">;
export const MARK_WORDS: Readonly<Record<ReplyMark, string>> = {
  draft: "reply not sent yet", sending: "sending a reply…", other: "reply sent, please check", "not-sent": "reply not sent", unclear: "reply may not have arrived",
};

/** What Enter does with the text, in words that hold whatever T3 is set to. */
export function enterWords(state: HubThread["state"], waiting: NonNullable<ThreadWaiting>): string {
  if (waiting.questions > 0) return `sends this as your answer.${waiting.permissions > 0 ? " It doesn't decide the permission request." : ""}`;
  if (waiting.permissions > 0) return "sends it for the next turn. It doesn't decide the permission request.";
  switch (state) {
    case "working": return "sends it for the next turn. It doesn't interrupt the thread.";
    case "answered":
    case "stopped": return "starts a new turn.";
    case "waiting":
    case "unknown": return "sends it for the next turn, or starts one.";
  }
}

/** Why no reply can go to the thread as the page knows it, or null when one can. */
export function cannotReply(answer: ThreadMessages | null): string | null {
  switch (answer?.state) {
    case undefined: return "The Hub sends nothing until it has read this thread.";
    case "read":
      if (answer.waiting === null) return "T3 Code did not say clearly what waits in this thread, so the Hub can't send a reply. Open it in T3 Code.";
      return answer.waiting.questions > 1 ? "The Hub can answer only when one question waits. Open the thread in T3 Code to answer these." : null;
    case "unreadable": return "Without them the Hub can't send a reply. Open the thread in T3 Code.";
    case "gone": return "So the Hub can't send a reply.";
    case "off":
    case "closed":
    case "unsupported": return "The Hub can't send a reply now.";
  }
}

/** Why Enter does not send this text, or null when it does. */
export function tooLong(text: string): string | null {
  if (text.length <= LONGEST_TEXT) return null;
  return `This is ${text.length.toLocaleString("en-US")} characters long, and the Hub sends at most ${LONGEST_TEXT.toLocaleString("en-US")}. Shorten it to send it.`;
}

const KEPT = "Your text is still here.";
export const CHANGED_MEANWHILE = `What waits in this thread changed while you wrote, so nothing was sent. ${KEPT} Read the thread again. Then Enter sends it.`;
export const UNREAD_BEFORE = `You began to write before the Hub knew what waits in this thread, and a question does. Nothing was sent. ${KEPT} Read the thread. Then Enter sends it as your answer.`;
export const REPLY_NOT_SENT = `This was not sent. ${KEPT} You can try again.`;
export const REPLY_LOST = `Your PC did not say what became of this, so it may not have arrived. ${KEPT} Look at the thread before you send it again.`;
export const NOT_TAKEN = `The same question still waits, so your answer was not taken. ${KEPT} The question may need one of its choices, or it may be more than one. Open the thread in T3 Code to answer.`;
export const REPLY_ASKING = "Your PC did not answer. Checking what became of your text…";
export const REPLY_OFF = `T3 actions are off, so nothing was sent. ${KEPT}`;

/** What became of a reply. `hadQuestion` is whether the page showed a question at the press. */
export function outcomeOf({ state, reason, isOther }: HubReply, hadQuestion: boolean): Outcome {
  switch (state) {
    case "sending":
    case "unclear": return { kind: "unclear", words: `T3 Code didn't confirm this, so it may not have arrived. ${KEPT} The Hub won't send it again by itself. Look at the thread before you do.` };
    case "not-sent": return { kind: "not-sent", words: `${notSent(reason)} ${KEPT}` };
    case "sent": return isOther ? { kind: "other", words: "The question was gone by then, so T3 Code took your text as a message." } : { kind: "sent", words: "Sent." };
    case "answered":
      if (!isOther) return { kind: "sent", words: "T3 Code took your answer." };
      return { kind: "other", words: `${hadQuestion ? "Another question took the place of the one here" : "A question came up in the last moment"}, and T3 Code took your text as its answer. Check it in T3 Code.` };
  }
}

/** An earlier press arrived after all, and the person has changed the text since. */
export function earlierOutcome(earlier: Outcome): Outcome {
  const end = { sent: "and it was sent", other: "and it was sent", "not-sent": "but it was not sent", unclear: "but T3 Code didn't confirm it" }[earlier.kind];
  return { kind: earlier.kind === "unclear" ? "unclear" : "not-sent", words: `An earlier press had arrived after all, with what you had written then, ${end}. What is here now was not sent.` };
}

function notSent(reason: ReplyReason | null): string {
  switch (reason) {
    case "closed": return "T3 Code isn't running, so nothing was sent.";
    case "unsupported": return `${UNREAD_WORDS.unsupported} Nothing was sent.`;
    case "unreadable": return "T3 Code did not say clearly what waits in this thread, so nothing was sent. It may be slow.";
    case "gone": return "This thread is no longer in the project's list in T3 Code, so nothing was sent.";
    case "changed": return "Something else waits in this thread than this page showed, so nothing was sent. Read the thread again. Then Enter sends your text.";
    case "several": return "More than one question waits in this thread, so nothing was sent. Open it in T3 Code to answer.";
    case "off": return "T3 actions were turned off first, so nothing was sent.";
    case "stopped": return "The dashboard's server stopped first, so nothing was sent.";
    case "failed": return "T3 Code's command could not be run, so nothing was sent.";
    case "not-open": return "T3 Code does not list this pull request as open for this thread now, so nothing was sent.";
    case "waiting": return "A question or a permission request waits in this thread, so nothing was sent. Otherwise the approval could be taken as an answer to it.";
    case "new-messages": return "This thread has newer messages than this page showed, so nothing was sent. Read them, and press again if it still holds.";
    case "no-code": return "The Hub could not record the code for this, so nothing was sent.";
    case null: return "Nothing was sent.";
  }
}

/** Names one pull request among those of a thread. */
export function pullKey({ host, repository, number }: Pick<ThreadPull, "host" | "repository" | "number">): string {
  return `${host}/${repository}#${String(number)}`;
}

/** Why no approval can go to the thread as the page knows it, or null when one can. */
export function cannotApprove(answer: ThreadMessages | null): string | null {
  if (answer === null) return "The Hub sends nothing until it has read this thread.";
  if (answer.state !== "read") return "The Hub can't send an approval now.";
  if (answer.waiting === null || answer.seen === undefined) return "T3 Code did not say clearly what waits in this thread, so the Hub can't send an approval. Open it in T3 Code.";
  const { questions, permissions } = answer.waiting;
  if (questions + permissions === 0) return null;
  const what = questions > 0 && permissions > 0 ? "A question and a permission request wait" : questions > 0 ? "A question waits" : "A permission request waits";
  return `${what} in this thread, so the Hub sends no approval: it could be taken as an answer, or wait behind the request. Settle that first.`;
}

export const APPROVAL_NOT_SENT = "This was not sent. You can press again.";
export const APPROVAL_LOST = "Your PC did not say what became of this, so it may not have arrived. Look at the thread before you press again.";
export const APPROVAL_OFF = "T3 actions are off, so nothing was sent.";

/** What became of an approval. It says what was sent, and never what the thread or the pull request did with it. */
export function approvalOutcome({ state, reason }: HubReply): Outcome {
  switch (state) {
    case "sending":
    case "unclear": return { kind: "unclear", words: "T3 Code didn't confirm this, so the approval may not have arrived. The Hub won't send it again by itself. Look at the thread before you press again." };
    case "not-sent": return { kind: "not-sent", words: reason === "changed" ? "Something else waits in this thread than this page showed, so nothing was sent. Read the thread again before you press." : notSent(reason) };
    case "sent": return { kind: "sent", words: "Sent. What the thread does with it shows in T3 Code." };
    case "answered": return { kind: "other", words: "A question came up in the last moment, and this went to the thread as its answer. It does not count as an approval: the Hub deleted its code. Look at the thread in T3 Code." };
  }
}
