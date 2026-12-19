import { useMemo, useState, useSyncExternalStore } from "react";
import { z } from "zod";

import { type Question, type Reply, replyBodySchema } from "../../shared/inbox.ts";

/** Starts with `upshot.`, so that a sign-out deletes every draft. */
const PREFIX = "upshot.reply-draft.";

const draftSchema = z.object({
  /** The reply's ID. It stays the same for every send of these words, so that sending twice saves one reply. */
  id: z.uuid(),
  /** The words of the question that it answers. */
  revision: z.int().positive(),
  /** The version of the saved reply that it changes, or null for a new reply. */
  version: z.int().positive().nullable(),
  option: z.string().nullable(),
  note: z.string(),
  /** Everything that was sent under this ID. It tells the person's own reply from one that was edited elsewhere. */
  sent: z.array(replyBodySchema),
});
/** A reply that the person is writing. */
export type Draft = z.infer<typeof draftSchema>;
export type Body = Reply["body"];

export function readDraft(text: string | null): Draft | null {
  try {
    const value: unknown = JSON.parse(text ?? "null");
    return draftSchema.safeParse(value).data ?? null;
  } catch {
    return null;
  }
}

/** What a draft says, as the server takes it. A pasted control character would make the server refuse all of it. */
export function bodyOf({ option, note }: Pick<Draft, "option" | "note">): Body {
  const text = note.replace(/[^\P{Cc}\t\n\r]/gu, "").trim();
  return { option, note: text === "" ? null : text };
}

export function isSame(a: Body, b: Body): boolean {
  return a.option === b.option && a.note === b.note;
}

/** A draft that changes a saved reply. */
export function draftOf({ id, version, body }: Reply, { revision }: Question): Draft {
  return { id, version, revision, option: body.option, note: body.note ?? "", sent: [] };
}

/** The draft after a change. Other words of the question make another reply of it, which needs the ID that is given. */
export function nextDraft(question: Question, form: { draft: Draft | null; isOlder: boolean }, changes: Partial<Pick<Draft, "option" | "note">>, newId: string): Draft {
  const { draft, isOlder } = form;
  if (draft !== null && !isOlder) return { ...draft, ...changes };
  return { id: newId, version: null, revision: question.revision, option: null, note: draft?.note ?? "", sent: [], ...changes };
}

const listeners = new Set<() => void>();

function watch(changed: () => void): () => void {
  listeners.add(changed);
  // Another tab of this browser writes to the same storage.
  addEventListener("storage", changed);
  return () => {
    listeners.delete(changed);
    removeEventListener("storage", changed);
  };
}

/** Saves a draft in this browser, or deletes it. Returns whether the browser had room for it. */
function save(questionId: string, draft: Draft | null): boolean {
  let isSaved = true;
  try {
    if (draft === null) localStorage.removeItem(PREFIX + questionId);
    else localStorage.setItem(PREFIX + questionId, JSON.stringify(draft));
  } catch {
    isSaved = false;
  }
  for (const changed of listeners) changed();
  return isSaved;
}

export interface DraftStore {
  draft: Draft | null;
  /** Keeps the draft, or forgets it when it is null. */
  keep: (draft: Draft | null) => void;
  /** Whether the draft is only in this page, because the browser has no room. */
  isOnlyHere: boolean;
}

/** The draft for one question. It is kept in this browser until it is sent or thrown away. */
export function useDraft(questionId: string): DraftStore {
  const text = useSyncExternalStore(watch, () => localStorage.getItem(PREFIX + questionId));
  const stored = useMemo(() => readDraft(text), [text]);
  const [unsaved, setUnsaved] = useState<Draft | null>(null);
  return {
    draft: unsaved ?? stored,
    keep: (draft) => { setUnsaved(save(questionId, draft) ? null : draft); },
    isOnlyHere: unsaved !== null,
  };
}

/** Deletes the drafts that nobody needs any more. */
export function tidyDrafts(isNeeded: (draft: Draft, questionId: string) => boolean): void {
  for (const name of Object.keys(localStorage)) {
    if (!name.startsWith(PREFIX)) continue;
    const questionId = name.slice(PREFIX.length);
    const draft = readDraft(localStorage.getItem(name));
    if (draft === null || !isNeeded(draft, questionId)) save(questionId, null);
  }
}
