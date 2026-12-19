import type { InboxSection, Question, Reply } from "../../shared/inbox.ts";
import { isSame } from "../sending/index.ts";
import { bodyOf, type Draft } from "./drafts.ts";

/** Why the person's text cannot be sent as it is: the agent or another device was first, or the question ended. */
export type Blocked = "picked-up" | "edited" | "replied" | "closed";

interface Replies {
  /** The reply that counts: it waits, was picked up, or is done. */
  reply: Reply | null;
  /** The newest reply that was not used. */
  earlier: Reply | null;
}
export interface Form {
  show: "form";
  draft: Draft | null;
  /** Whether it changes a reply that is saved. */
  isEdit: boolean;
  /** Whether the draft was written for earlier words of the question. Its note still counts, and its option does not. */
  isOlder: boolean;
}
export interface Kept {
  show: "kept";
  draft: Draft;
  because: Blocked;
}
/** What a question's screen shows, and the draft in it. The rules about who was first are the server's. */
export type Situation = Replies & (Form | Kept | { show: "chat" | "closed" | "reply" });

export function situationOf(question: Question, replies: readonly Reply[], saved: Draft | null): Situation {
  const own = replies.filter(({ target }) => target.kind === "question" && target.questionId === question.id);
  const reply = own.findLast(({ state }) => state !== "outdated") ?? null;
  const all = { reply, earlier: own.findLast(({ state }) => state === "outdated") ?? null };
  const draft = saved === null || isDelivered(saved, own) ? null : saved;
  // A change that was only begun says what the reply says, so nothing would be lost.
  const isEmpty = draft === null || [{ option: null, note: null }, reply?.body].some((body) => body !== undefined && isSame(bodyOf(draft), body));
  const kept = (because: Blocked): Situation => draft === null || isEmpty ? { ...all, show: reply === null ? "closed" : "reply" } : { ...all, show: "kept", draft, because };

  if (question.state === "open" && question.answerIn === "chat") return { ...all, show: "chat" };
  if (reply === null) {
    if (question.state !== "open") return kept("closed");
    const isOlder = draft !== null && draft.revision !== question.revision;
    // An option of the earlier words may mean something else now.
    return { ...all, show: "form", draft: isOlder ? { ...draft, option: null } : draft, isEdit: false, isOlder };
  }
  if (draft === null) return { ...all, show: "reply" };
  if (reply.state !== "waiting") return kept("picked-up");
  if (reply.id !== draft.id) return kept("replied");
  // A reply that says what this draft sent is the person's own, also when the answer to that request was lost.
  const version = isSent(draft, reply) ? reply.version : draft.version;
  if (version === null || version < reply.version) return kept("edited");
  return { ...all, show: "form", draft: { ...draft, version }, isEdit: true, isOlder: false };
}

function isSent({ sent }: Draft, { body }: Reply): boolean {
  return sent.some((one) => isSame(one, body));
}

/** Whether a reply already says exactly what the draft says, because it was sent. */
function isDelivered(draft: Draft, replies: readonly Reply[]): boolean {
  return replies.some((reply) => reply.id === draft.id && isSame(reply.body, bodyOf(draft)) && isSent(draft, reply));
}

export function isDraftNeeded(draft: Draft, questionId: string, { questions, replies }: InboxSection): boolean {
  return questions.some(({ id }) => id === questionId) && !isDelivered(draft, replies);
}

/** A reply to a question, or a comment, which has no question. */
export interface Listed {
  reply: Reply;
  question: Question | null;
}

/** When the reply got the state that it has now. */
export function changedAt({ outdatedAt, doneAt, pickedUpAt, sentAt }: Reply): string {
  return outdatedAt ?? doneAt ?? pickedUpAt ?? sentAt;
}

/** What the person sent, with the latest change first. What belongs to a question that the person dismissed shows nowhere. */
export function repliesIn({ questions, replies }: InboxSection, projectId: string | null): Listed[] {
  return replies.flatMap((reply): Listed[] => {
    const { target } = reply;
    if (target.kind === "paragraph") return projectId === null || target.projectId === projectId ? [{ reply, question: null }] : [];
    const question = questions.find(({ id }) => id === target.questionId);
    if (question === undefined || question.state === "dismissed") return [];
    return projectId === null || question.projectId === projectId ? [{ reply, question }] : [];
  }).sort((a, b) => Date.parse(changedAt(b.reply)) - Date.parse(changedAt(a.reply)));
}

/** Whether the question asks again, so that it is listed as a question and not as a reply. */
export function asksAgain({ reply, question }: Listed): boolean {
  return reply.state === "outdated" && question?.state === "open";
}
