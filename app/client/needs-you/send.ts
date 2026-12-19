import { type Post, sendWords } from "../sending/index.ts";
import { bodyOf, type Draft } from "./drafts.ts";

export type { Post };

/** Sends a draft as the reply to its question. */
export async function sendDraft(post: Post, questionId: string, draft: Draft): Promise<void> {
  const { id, revision, version, sent } = draft;
  await sendWords(post, { kind: "question", questionId, revision }, { id, version, body: bodyOf(draft), sent });
}
