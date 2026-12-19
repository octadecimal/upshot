import type { z } from "zod";

import { type EditRequest, replySchema, type SendRequest } from "../../shared/inbox.ts";
import { ConnectionProblem } from "../connection/index.ts";
import { bodyOf, type Draft, isSame } from "./drafts.ts";

/** Sends a request of the inbox. A refusal is a `ConnectionProblem` with the server's code and words. */
export type Post = <Result>(name: "send" | "edit" | "dismiss" | "close", schema: z.ZodType<Result>, body: object) => Promise<Result>;

/**
 * Sends a draft. `draft.sent` holds what was sent under its ID before. When the answer to that was lost, the
 * server has those words, and gives them back in place of saving another reply. They then get the new words.
 */
export async function sendDraft(post: Post, questionId: string, draft: Draft): Promise<void> {
  const { id, revision, sent } = draft;
  const body = bodyOf(draft);
  let { version } = draft;
  if (version === null) {
    const request: SendRequest = { id, target: { kind: "question", questionId, revision }, body };
    const saved = await post("send", replySchema, request);
    if (isSame(saved.body, body)) return;
    if (!sent.some((one) => isSame(one, saved.body))) throw new ConnectionProblem("refused", "edited", "This was edited somewhere else. Your text was not sent.");
    version = saved.version;
  }
  const request: EditRequest = { id, version, body };
  await post("edit", replySchema, request);
}
