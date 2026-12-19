import { useEffect, useRef, useState } from "react";

import type { InboxSection, Question, Reply } from "../../shared/inbox.ts";
import { useIsConnected } from "../data/index.ts";
import { isSame, post } from "../sending/index.ts";
import type { SaveState } from "../ui/index.ts";
import { isLost, reasonOf } from "./confirm.tsx";
import { bodyOf, type Draft, draftOf, nextDraft, tidyDrafts, useDraft } from "./drafts.ts";
import { sendDraft } from "./send.ts";
import { isDraftNeeded, type Situation, situationOf } from "./situation.ts";

export interface Answer {
  situation: Situation;
  /** How the last send of these words went. */
  save: SaveState;
  /** Whether the draft is only in this page, because the browser has no room. */
  isOnlyHere: boolean;
  change: (changes: Partial<Pick<Draft, "option" | "note">>) => void;
  /** Starts to change a reply, with its own words or with those of a draft. */
  edit: (reply: Reply, words?: Draft) => void;
  discard: () => void;
  send: () => Promise<void>;
}

/** What the person writes for one question, and what became of it. Whoever uses it has the question's ID as its key. */
export function useAnswer(question: Question, replies: readonly Reply[]): Answer {
  const { draft: saved, keep, isOnlyHere } = useDraft(question.id);
  const isConnected = useIsConnected();
  const isSending = useRef(false);
  const [attempt, setAttempt] = useState<{ of: string; save: SaveState } | null>(null);
  const situation = situationOf(question, replies, saved);
  const draft = situation.show === "form" ? situation.draft : null;

  const send = async () => {
    if (situation.show !== "form" || !isConnected || isSending.current || !canSend(question, draft)) return;
    isSending.current = true;
    const words = nextDraft(question, situation, {}, crypto.randomUUID());
    const body = bodyOf(words);
    // Kept before it is sent. If the answer gets lost, also by a reload, the page still knows its own words.
    const sent = { ...words, sent: [...words.sent.filter((one) => !isSame(one, body)), body] };
    keep(sent);
    const tell = (save: SaveState) => { setAttempt({ of: nameOf(sent), save }); };
    tell({ state: "saving" });
    try {
      await sendDraft(post, question.id, words);
      tell({ state: "saved" });
    } catch (error) {
      tell({ state: "failed", reason: isLost(error) ? "No answer came, so this may not be saved. Your text is still here. Send it again: it is saved only once." : reasonOf(error) });
    }
    isSending.current = false;
  };

  return {
    situation,
    // What was said about other words does not count for these.
    save: attempt !== null && draft !== null && attempt.of === nameOf(draft) ? attempt.save : { state: "idle" },
    isOnlyHere,
    change: (changes) => { if (situation.show === "form") keep(nextDraft(question, situation, changes, crypto.randomUUID())); },
    edit: (reply, words) => {
      const fresh = draftOf(reply, question);
      keep(words === undefined ? fresh : { ...fresh, option: words.revision === question.revision ? words.option : null, note: words.note });
    },
    discard: () => { keep(null); },
    send,
  };
}

/** Whether a draft says something that this question takes. */
export function canSend({ options, allowText }: Question, draft: Draft | null): boolean {
  if (draft === null) return false;
  const { option, note } = bodyOf(draft);
  if (note !== null && !allowText) return false;
  return option === null ? note !== null : options.some(({ id }) => id === option);
}

function nameOf(draft: Draft): string {
  return JSON.stringify([draft.id, bodyOf(draft)]);
}

/** Deletes drafts that were sent or whose question is gone. Only data from the server itself can tell. */
export function useTidyDrafts(inbox: InboxSection | null): void {
  const isConnected = useIsConnected();
  useEffect(() => {
    if (isConnected && inbox !== null) tidyDrafts((draft, questionId) => isDraftNeeded(draft, questionId, inbox));
  }, [inbox, isConnected]);
}
