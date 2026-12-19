import type { z } from "zod";

import { type EditRequest, type Reply, replySchema, type SendRequest } from "../../shared/inbox.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";

export type Body = Reply["body"];

/** Sends a request of the inbox. A refusal is a `ConnectionProblem` with the server's code and words. */
export type Post = <Result>(name: "send" | "edit" | "dismiss" | "close", schema: z.ZodType<Result>, body: object) => Promise<Result>;

export const post: Post = (name, schema, body) => ask("POST", `/api/inbox/${name}`, schema, body);

export interface Words {
  /** It stays the same for every send of one reply or comment, so that sending twice saves one. */
  id: string;
  /** The version of the saved one that these words change, or null when none is known. */
  version: number | null;
  body: Body;
  /** Everything that was sent under this ID before. It tells the person's own words from an edit elsewhere. */
  sent: readonly Body[];
}

export function isSame(a: Body, b: Body): boolean {
  return a.option === b.option && a.note === b.note;
}

/**
 * Sends a reply or a comment. When the answer to an earlier try was lost, the server has those words, and gives them
 * back in place of saving another one. They then get the new words, unless another device changed them since.
 */
export async function sendWords(post: Post, target: SendRequest["target"], { id, version, body, sent }: Words): Promise<void> {
  let known = version;
  if (known === null) {
    const request: SendRequest = { id, target, body };
    const saved = await post("send", replySchema, request);
    if (isSame(saved.body, body)) return;
    if (!sent.some((one) => isSame(one, saved.body))) throw new ConnectionProblem("refused", "edited", "This was edited somewhere else. Your text was not sent.");
    known = saved.version;
  }
  const request: EditRequest = { id, version: known, body };
  await post("edit", replySchema, request);
}
