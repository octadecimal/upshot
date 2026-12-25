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
