import { useEffect, useState } from "react";

import { type EditRequest, type InboxRefusal, type ParagraphPlace, replySchema, type SendRequest } from "../../shared/inbox.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import type { Comment } from "./comments.ts";
import type { Draft, DraftPlace } from "./drafts.ts";
import { drafts } from "./use-drafts.ts";

const LONGEST = 4000;
/** An agent was first, or the comment is over. Its words cannot change any more, so the text can only become a new comment. */
const OVER: ReadonlySet<string> = new Set<InboxRefusal>(["picked-up", "finished", "outdated"]);

interface ComposerOptions {
  place: DraftPlace;
  target: ParagraphPlace;
  /** The comment whose words change, or null for a new one. */
  comment: Comment | null;
  /** Every comment on this version. One of them may be this draft, saved by a request whose answer was lost. */
  comments: readonly Comment[];
  onSent: () => void;
}

type Progress = { state: "idle" | "sending" | "sent" } | { state: "failed"; reason: string };

export interface Composer {
  text: string;
  write: (text: string) => void;
  send: () => Promise<void>;
  /** Gives the text up. */
  drop: () => void;
  progress: Progress;
  /** What keeps the text from being sent, or null. Empty text needs no words. */
  problem: string | null;
  isEmpty: boolean;
  /** Whether the browser could not keep the draft. */
  isOnlyHere: boolean;
  /** `replace` is a change over words that came from elsewhere since the person began. */
  action: "send" | "send-new" | "save" | "replace";
}

/** A comment while it is written. The browser keeps it until the server has it, and it has one ID for all that time. */
export function useComposer({ place, target, comment, comments, onSent }: ComposerOptions): Composer {
  const [kept, setKept] = useState<Draft>(() => drafts.find(place) ?? begin(place, comment));
  const [progress, setProgress] = useState<Progress>({ state: "idle" });
  const [isOnlyHere, setOnlyHere] = useState(false);
  // The answer was lost, and the comment is there with these words.
  const isSaved = kept.version === null && comments.some(({ id, body }) => id === kept.id && body.note === kept.text.trim());
  useEffect(() => { if (isSaved) drafts.delete(place, kept.id); }, [isSaved, place, kept.id]);

  const isSending = progress.state === "sending";
  const text = isSaved && !isSending ? "" : kept.text;
  const note = text.trim();
  const isNew = comment === null || kept.version === null || comment.state !== "waiting";

  const keep = (draft: Draft) => {
    setKept(draft);
    if (draft.version === null && draft.text.trim() === "") drafts.delete(place, draft.id);
    else setOnlyHere(!drafts.save(draft));
  };
  const send = async () => {
    if (isSending || note === "") return;
    const draft = isNew && kept.version !== null ? { ...kept, id: crypto.randomUUID(), version: null } : kept;
    keep(draft);
    setProgress({ state: "sending" });
    try {
      if (isNew) await sendNew(draft.id, target, note);
      else await edit({ id: comment.id, version: comment.version, body: { option: null, note } });
      drafts.delete(place, draft.id);
      setKept(begin(place, null));
      setProgress({ state: "sent" });
      onSent();
    } catch (error) {
      const refusal = error instanceof ConnectionProblem && error.reason === "refused" ? error : null;
      if (refusal !== null && OVER.has(refusal.code)) keep({ ...draft, id: crypto.randomUUID(), version: null });
      setProgress({ state: "failed", reason: refusal?.message ?? "This was not sent, or the answer was lost. Your text is still here, and sending it again saves it once." });
    }
  };
  return {
    text, send, isOnlyHere,
    drop: () => { drafts.delete(place, kept.id); },
    progress: isSaved && progress.state === "failed" ? { state: "sent" } : progress,
    isEmpty: note === "" || (!isNew && note === comment.body.note),
    problem: note.length > LONGEST ? `A comment has room for ${String(LONGEST)} characters, and this has ${String(note.length)}.` : null,
    action: !isNew ? comment.version === kept.version || comment.body.note === note ? "save" : "replace" : comment === null ? "send" : "send-new",
    write: (typed) => {
      // Text pasted from a terminal may hold control characters, which a comment cannot.
      keep({ ...isSaved ? begin(place, null) : kept, text: typed.replace(/(?![\t\n\r])\p{Cc}/gu, "") });
      setProgress({ state: "idle" });
    },
  };
}

function begin(place: DraftPlace, comment: Comment | null): Draft {
  return { ...place, id: comment?.id ?? crypto.randomUUID(), version: comment?.version ?? null, text: comment?.body.note ?? "" };
}

async function sendNew(id: string, target: ParagraphPlace, note: string): Promise<void> {
  const request: SendRequest = { id, target, body: { option: null, note } };
  const saved = await ask("POST", "/api/inbox/send", replySchema, request);
  // An earlier request was saved although its answer was lost, and the person changed the text since.
  if (saved.body.note !== note) await edit({ id, version: saved.version, body: request.body });
}

async function edit(request: EditRequest): Promise<void> {
  await ask("POST", "/api/inbox/edit", replySchema, request);
}
