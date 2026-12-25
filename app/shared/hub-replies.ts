import { z } from "zod";

import { LONGEST_TEXT, threadPullSchema, THREADS_PATH, titleOf } from "./hub-threads.ts";
import { hashSchema } from "./values.ts";

/** The routes of a reply in an opened thread. Only the PC's own page has them. */
export const REPLIES_PATH = `${THREADS_PATH}/replies`;

/** Names one press, the thread it was for, and the run of the server that the page knew. */
export const replyQuerySchema = z.strictObject({ project: hashSchema, thread: hashSchema, press: z.uuid(), run: z.string().max(100) });

/**
 * Sends a person's text to a thread. T3 takes it as the answer when one question waits there. `shown` is the digest of what
 * waited when the page read the thread, and nothing is sent when something else waits by now. An ID that never arrived is used
 * again, and `attempt` then tells the server's one press apart from the later ones.
 */
export const replyRequestSchema = replyQuerySchema.extend({
  shown: hashSchema, attempt: z.int().min(1).max(1_000_000),
  text: z.string().max(LONGEST_TEXT).refine((text) => titleOf(text) !== ""),
});
export type ReplyRequest = z.infer<typeof replyRequestSchema>;

/**
 * Sends "Tested, merge" for one pull request of a thread. The page sends no text: the server writes it, with a code that the page
 * never gets. `host`, `repository` and `number` only name one of the pull requests that T3 lists for the thread. `seen` is the
 * digest of the last messages that the page showed, and nothing is sent when the thread has other ones by now.
 */
export const approvalRequestSchema = replyQuerySchema.extend({
  shown: hashSchema, seen: hashSchema, attempt: z.int().min(1).max(1_000_000),
  ...threadPullSchema.pick({ host: true, repository: true, number: true }).shape,
});
export type ApprovalRequest = z.infer<typeof approvalRequestSchema>;

/** What an approval says, before the server adds its code. The page shows exactly this. */
export function approvalWords(repository: string, number: number): string {
  return `Tested, merge #${String(number)} in ${repository}. This approves the revision I was last given for testing, and no later one. If another thread owns the merge, pass this on to it with the code.`;
}

/**
 * Why nothing was sent, which is certain: T3 could not be asked (`closed`, `unsupported`, `unreadable`), the thread is `gone`,
 * something else waits there now (`changed`), `several` questions wait, the switch was `off` by then, the server `stopped` first,
 * or T3's program could not be run (`failed`). An approval is also not sent when T3 does not list its pull request as open for
 * the thread (`not-open`), when a question or a permission request waits there (`waiting`), when the thread has other last
 * messages than the page showed (`new-messages`), or when its code could not be recorded (`no-code`).
 */
export const replyReasonSchema = z.enum(["closed", "unsupported", "unreadable", "gone", "changed", "several", "off", "stopped", "failed", "not-open", "waiting", "new-messages", "no-code"]);
export type ReplyReason = z.infer<typeof replyReasonSchema>;

/**
 * What became of a reply. After T3's program was run, only its own confirmation makes it `sent` or `answered`, and anything else
 * is `unclear`. `isOther` is set when T3 took a message as an answer, or an answer as a message, because the thread changed in
 * the last moment.
 */
export const hubReplySchema = z.object({
  attempt: z.int(),
  state: z.enum(["sending", "not-sent", "sent", "answered", "unclear"]),
  reason: replyReasonSchema.nullable(),
  isOther: z.boolean(),
});
export type HubReply = z.infer<typeof hubReplySchema>;

export const replyAnswerSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("accepted"), reply: hubReplySchema }),
  z.object({ state: z.literal("off") }),
]);

/**
 * What the server knows of a press. `never` means that it did not arrive, so its ID can be used again. `forgotten` means that it
 * may have been sent: another run of the server had it, or it was for another thread.
 */
export const replyPressSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("known"), reply: hubReplySchema }),
  z.object({ state: z.enum(["never", "forgotten"]) }),
]);
