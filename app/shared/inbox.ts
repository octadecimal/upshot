import { z } from "zod";

import { localAction } from "./human-action.ts";
import { paragraphSchema, planReadSchema, planSourceSchema } from "./plan.ts";
import { hashSchema, lineSchema, planNameSchema, providerSchema, sliceRefSchema, textSchema, timeSchema } from "./values.ts";

const idSchema = z.uuid();

export const optionSchema = z.object({
  id: lineSchema(40),
  label: lineSchema(120),
  /** What choosing it leads to. */
  effect: textSchema(400).nullable(),
  suggested: z.boolean(),
});

/** What an agent writes when it asks or revises a question. */
export const questionTextSchema = z.object({
  text: textSchema(500),
  detail: textSchema(2000).nullable(),
  options: z.array(optionSchema).max(6).refine((options) => new Set(options.map(({ id }) => id)).size === options.length, "Give each option its own id."),
  allowText: z.boolean(),
});

/**
 * Something an agent wants to know. A question that must be answered in the agent's own chat has
 * `answerIn: "chat"`, and nothing may reply to it here.
 */
export const questionSchema = z.object({
  id: idSchema,
  projectId: hashSchema,
  plan: planNameSchema.nullable(),
  sliceRef: sliceRefSchema.nullable(),
  provider: providerSchema,
  ...questionTextSchema.shape,
  revision: z.int().positive(),
  /** The text before the last revision, and why it changed. */
  previous: z.object({ text: textSchema(500), reason: textSchema(400).nullable(), changedAt: timeSchema }).nullable(),
  askedAt: timeSchema,
  answerIn: z.enum(["dashboard", "chat"]),
  state: z.enum(["open", "answered", "withdrawn", "dismissed"]),
  action: localAction.optional(),
  /** When it stopped being open. */
  closedAt: timeSchema.optional(),
});
export type Question = z.infer<typeof questionSchema>;

/** A chosen option, a note, or both. */
export const replyBodySchema = z.object({ option: lineSchema(40).nullable(), note: textSchema(4000).nullable() })
  .refine(({ option, note }) => option !== null || note !== null, "Choose an option or write a note.");

export const replyTargetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("question"), questionId: idSchema, revision: z.int().positive() }),
  z.object({
    kind: z.literal("paragraph"),
    projectId: hashSchema,
    plan: planNameSchema,
    source: planSourceSchema,
    paragraph: paragraphSchema,
    /** The start of the paragraph's text, to show after it changed. */
    excerpt: z.string().max(400),
  }),
]);

/** Why a reply or comment was never used. The last two are about a comment's paragraph. */
export const outdatedReasonSchema = z.enum(["question-changed", "answered-in-chat", "withdrawn", "dismissed", "paragraph-changed", "version-gone"]);

/** A reply to a question, or a comment on a plan. Nothing in it is a command. */
export const replySchema = z.object({
  id: idSchema,
  target: replyTargetSchema,
  body: replyBodySchema,
  /** What the chosen option said when it was chosen. The question may have other options by now. A page never sends this. */
  optionLabel: lineSchema(120).optional(),
  /** Rises with each edit, so that an edit can name the version it saw. */
  version: z.int().positive(),
  state: z.enum(["waiting", "picked-up", "done", "outdated"]),
  from: z.discriminatedUnion("kind", [z.object({ kind: z.literal("pc") }), z.object({ kind: z.literal("device"), name: lineSchema(60) })]),
  delivery: z.literal("checkpoint"),
  sentAt: timeSchema,
  pickedUpAt: timeSchema.nullable(),
  /** The agent that took it. */
  pickedUpBy: providerSchema.nullable(),
  doneAt: timeSchema.nullable(),
  outdatedAt: timeSchema.nullable(),
  outdatedBecause: outdatedReasonSchema.optional(),
  result: lineSchema(400).nullable(),
});
export type Reply = z.infer<typeof replySchema>;

/** The section `inbox`. */
export const inboxSectionSchema = z.object({
  questions: z.array(questionSchema),
  replies: z.array(replySchema),
  readPlans: z.array(planReadSchema),
});
export type InboxSection = z.infer<typeof inboxSectionSchema>;

/** The result of something that the person closed, because its agent never said what it did. */
export const CLOSED_BY_PERSON = "Closed by you";
const NO_RESULT_AFTER = 2 * 60 * 60_000;

/** Whether an agent took this more than two hours ago and never finished it. The person may then close it. */
export function hasNoResult({ state, pickedUpAt }: Pick<Reply, "state" | "pickedUpAt">, now: number): boolean {
  return state === "picked-up" && pickedUpAt !== null && now - Date.parse(pickedUpAt) > NO_RESULT_AFTER;
}

const paragraphPlaceSchema = z.strictObject({ kind: z.literal("paragraph"), projectId: hashSchema, plan: planNameSchema, source: planSourceSchema, paragraph: paragraphSchema });
export type ParagraphPlace = z.infer<typeof paragraphPlaceSchema>;

/*
 * What a page sends, each with POST to `/api/inbox/<name>`. Every one may be sent again after a failure, and then
 * changes nothing more. `send` and `edit` answer with the reply as it is now, and the others with nothing.
 */
/** `send`: a reply or a comment. The page makes its `id`, so that sending it twice saves it once. */
export const sendRequestSchema = z.strictObject({
  id: idSchema,
  target: z.discriminatedUnion("kind", [z.strictObject({ kind: z.literal("question"), questionId: idSchema, revision: z.int().positive() }), paragraphPlaceSchema]),
  body: replyBodySchema,
});
export type SendRequest = z.infer<typeof sendRequestSchema>;
/** `edit`: new words for something that still waits. `version` is the one that the person saw. */
export const editRequestSchema = z.strictObject({ id: idSchema, version: z.int().positive(), body: replyBodySchema });
export type EditRequest = z.infer<typeof editRequestSchema>;
/** `close`: gives up on something that was picked up and has no result. */
export const closeRequestSchema = z.strictObject({ id: idSchema });
/** `dismiss`: drops an open question. Its agent hears of it when it next looks. */
export const dismissRequestSchema = z.strictObject({ questionId: idSchema });
/** `read`: marks this exact text of a proposed plan as read. */
export const readRequestSchema = planReadSchema.omit({ readAt: true }).strict();
export type ReadRequest = z.infer<typeof readRequestSchema>;

/** The codes with which the server refuses one of these requests. Its message says the same to the person. */
export const inboxRefusalSchema = z.enum([
  /** An agent was first. `pickedUpBy` in the section says which one. */
  "picked-up",
  /** Someone edited it elsewhere since this page read it. */
  "edited",
  /** The question has another revision now. */
  "question-changed",
  /** The question was answered, withdrawn or dismissed. */
  "question-closed",
  /** A reply to this question already waits. It can be edited. */
  "already-replied",
  "outdated",
  "finished",
  "paragraph-changed",
  "version-gone",
  /** The plan is no longer proposed with this text. */
  "plan-changed",
  /** The question has to be answered in the agent's chat. */
  "chat-only",
  /** The chosen option does not exist, or this takes no note or no option. */
  "invalid-body",
  /** It was picked up less than two hours ago, so its agent may still finish it. */
  "too-early",
  "not-found",
  /** The PC could not save it: the disk is full, or the data is in use. */
  "disk-full",
  "busy",
]);
export type InboxRefusal = z.infer<typeof inboxRefusalSchema>;
