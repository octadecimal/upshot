import type { HubThread, HubThreads, ThreadMessage, ThreadMessages } from "../../shared/hub-threads.ts";

export const STATE_WORDS: Readonly<Record<HubThread["state"], string>> = {
  working: "working", answered: "answered", waiting: "waiting on you", stopped: "not working", unknown: "state not known",
};

export const AUTHORS: Readonly<Record<ThreadMessage["from"], string>> = { sent: "Sent to the thread", agent: "Agent", t3: "T3 Code" };

type Unread = Exclude<HubThreads["state"], "read" | "off">;

/** Why the list has no threads, in words that promise no more than the server knows. */
export const UNREAD_WORDS: Readonly<Record<Unread, string>> = {
  closed: "T3 Code isn't running on this PC. Open it, and the threads appear here.",
  unsupported: "T3 actions work only with the T3 Code desktop app on Windows, and it was not found on this PC.",
  unreadable: "T3 Code gave no list that can be read. This repository may not be a project there, T3 Code may be slow, or the list may be too long.",
};

/**
 * What an opened thread says about waiting on the person. Its own answer wins over the row, which can be older. The row
 * still counts before that answer, and when the messages or what waits could not be read. It does not once the thread is
 * gone, T3 is closed or not installed, or T3 actions are off, because nothing confirms it then.
 */
export function waitingWords(row: HubThread["state"], answer: ThreadMessages | null): string | null {
  if (answer !== null && answer.state !== "read" && answer.state !== "unreadable") return null;
  if (answer?.state !== "read" || answer.waiting === null) {
    return row === "waiting" ? "This thread is waiting on you. Open it in T3 Code to see what it needs." : null;
  }
  const { questions, permissions } = answer.waiting;
  const requests = permissions === 1 ? "A permission request" : `${String(permissions)} permission requests`;
  if (questions === 0) return permissions === 0 ? null : `${requests} ${permissions === 1 ? "waits" : "wait"} in T3 Code. Open the thread there to decide.`;
  const also = permissions === 0 ? "" : ` ${requests} also ${permissions === 1 ? "waits" : "wait"} there.`;
  if (questions > 1) return `This thread is waiting on your answer to ${String(questions)} questions.${also} Read them in T3 Code.`;
  return `This thread is waiting on your answer.${also} The Hub can't show the question's choices. If the messages below don't have it, read it in T3 Code.`;
}

/** Whether a list that is newer than an opened thread's answer shows that the answer is out of date. */
export function contradicts(row: HubThread["state"], answer: ThreadMessages | null): boolean {
  if (answer === null || answer.state === "unreadable") return false;
  // The list has the thread, so it is not gone and T3 answers.
  if (answer.state !== "read") return true;
  return answer.waiting !== null && (answer.waiting.questions + answer.waiting.permissions > 0) !== (row === "waiting");
}

/** Why an opened thread shows no messages. */
export function unreadMessagesWords(state: Exclude<ThreadMessages["state"], "read">): string {
  switch (state) {
    case "gone": return "This thread is no longer in the project's list in T3 Code.";
    case "off": return "T3 actions are off.";
    case "closed": return "T3 Code isn't running on this PC, so its messages can't be read.";
    case "unsupported": return UNREAD_WORDS.unsupported;
    case "unreadable": return "The messages are not readable here. They may be too long, or T3 Code took too long.";
  }
}

export function moreWords(more: number): string | null {
  if (more === 0) return null;
  return `These are the 50 newest threads, and any older one that works or waits. T3 Code has ${String(more)} more.`;
}
