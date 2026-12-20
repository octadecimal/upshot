import type { InboxSection, Question, Reply } from "../inbox.ts";

/** The IDs of the questions that have a reply. As in `needsYou`, an outdated one is none, because the question changed after it. */
export function answeredBy(inbox: InboxSection | null): ReadonlySet<string> {
  return repliesWith(inbox, (state) => state !== "outdated");
}

function repliesWith(inbox: InboxSection | null, wants: (state: Reply["state"]) => boolean): ReadonlySet<string> {
  return new Set(inbox?.replies.flatMap(({ state, target }) => target.kind === "question" && wants(state) ? [target.questionId] : []));
}

/** What an open question needs next: an answer, another one because it changed, one in its agent's chat, or that the agent reads the reply. */
export type Next = "answer" | "answer-again" | "chat" | "wait";
const ORDER: readonly Next[] = ["answer", "answer-again", "chat", "wait"];

export interface OpenQuestion {
  question: Question;
  next: Next;
}

/** The open questions about a slice. Those that need the person here come first, and of equals the one that was asked first. */
export function openQuestions(inbox: InboxSection | null, projectId: string, sliceRef: string): OpenQuestion[] {
  const replied = answeredBy(inbox);
  const outdated = repliesWith(inbox, (state) => state === "outdated");
  const nextOf = ({ id, answerIn }: Question): Next => {
    if (replied.has(id)) return "wait";
    if (answerIn === "chat") return "chat";
    return outdated.has(id) ? "answer-again" : "answer";
  };
  return (inbox?.questions ?? [])
    .filter((question) => question.state === "open" && question.projectId === projectId && question.sliceRef === sliceRef)
    .map((question) => ({ question, next: nextOf(question) }))
    .sort((a, b) => ORDER.indexOf(a.next) - ORDER.indexOf(b.next) || Date.parse(a.question.askedAt) - Date.parse(b.question.askedAt));
}

export function waitingLabel(on: "you" | "reply"): string {
  return on === "you" ? "Waiting on you" : "Reply not read yet";
}

/** A slice may have several open questions. The person's turn takes precedence over pickup. */
export function waitingOn(inbox: InboxSection | null, projectId: string, slice: { ref: string; state: string }) {
  if (slice.state === "merged" || slice.state === "superseded" || slice.state === "not kept") return null;
  const first = openQuestions(inbox, projectId, slice.ref)[0];
  return first === undefined ? null : { id: first.question.id, label: waitingLabel(first.next === "wait" ? "reply" : "you") };
}
