import { z } from "zod";

import { T3_APP } from "./hub-threads.ts";
import { hashSchema, planNameSchema, timeSchema } from "./values.ts";

/** The routes of the Hub's kept and archived items. Only the PC's own page has them, and they do not need T3 actions. */
export const ITEMS_PATH = "/api/hub-items";
/** The code of a refusal because another window changed the item. The page then reads the items again. */
export const ITEM_CHANGED = "item-changed";
/** The code of a refusal because the Hub has no plan with this name any more. The same request can only be refused again. */
export const PLAN_GONE = "plan-not-in-hub";

/** The ID of the recent activity that an item came from. It is unique in its project only. */
const itemIdSchema = z.string().min(1).max(300);

const declinedSchema = z.union([z.literal("all"), z.array(planNameSchema).min(1)]).nullable();
export const suggestionsSchema = z.strictObject({ before: declinedSchema, after: declinedSchema });
export type SuggestionChange = z.infer<typeof suggestionsSchema>;

/** A piece of work that the person kept. It stays when its session record is gone. */
export const hubItemSchema = z.object({
  id: itemIdSchema,
  title: z.string(),
  /** The role that the activity had. It can be one that this version does not know. */
  type: z.string(),
  startedAt: timeSchema.nullable(),
  /** The hashes of its sessions, by which the page finds its activity and its T3 thread. */
  sessions: z.array(hashSchema),
  /** Its thread in T3 Code. Null until a list of T3 named exactly one. */
  link: z.string().startsWith(T3_APP).nullable(),
  /** The file name of the plan that the person attached it to. The Hub's commit may not have that plan any more. */
  plan: planNameSchema.nullable(),
  /** The plans the person declined, or all suggestions. Null until they decline one. */
  declined: declinedSchema,
});
export type HubItem = z.infer<typeof hubItemSchema>;

/** What is archived: a plan, by its file name, or a kept item. */
export const hubArchivedSchema = z.union([z.strictObject({ plan: planNameSchema }), z.strictObject({ item: itemIdSchema })]);
export type HubArchived = z.infer<typeof hubArchivedSchema>;

/** Everything that a project has kept and archived. Each change answers with it as it is afterwards. */
export const hubItemsSchema = z.object({ items: z.array(hubItemSchema), archived: z.array(hubArchivedSchema) });
export type HubItems = z.infer<typeof hubItemsSchema>;

export const itemsQuerySchema = z.strictObject({ project: hashSchema });
/** Keeps the recent activity with this ID, attached to `plan` if there is one. The server takes the rest from what it has built. */
export const keepRequestSchema = z.strictObject({ project: hashSchema, id: itemIdSchema, plan: planNameSchema.optional(), restore: declinedSchema.optional() });
/** The plan that the page shows for the item. With another one by now, another window changed it, and nothing is done. */
const wasSchema = planNameSchema.nullable();
/** Forgets the kept item with this ID. */
export const forgetRequestSchema = z.strictObject({ project: hashSchema, id: itemIdSchema, was: wasSchema.default(null), declined: declinedSchema.default(null) });
/** Attaches the kept item to a plan of the Hub, or detaches it. An Undo can name a plan that the Hub does not have any more. */
export const attachRequestSchema = z.strictObject({
  project: hashSchema, id: itemIdSchema, plan: planNameSchema.nullable(), was: wasSchema, isUndo: z.boolean().optional(),
  suggestions: suggestionsSchema.optional(),
});
/** Only a write that changed something offers Undo. */
export const attachAnswerSchema = hubItemsSchema.extend({ changed: z.boolean() });
export const archiveRequestSchema = z.strictObject({ project: hashSchema, what: hubArchivedSchema });

/**
 * `kept` is the item's ID. It is an earlier one when the same session was kept under another ID before. `did` is what
 * this request changed: with a plan, a kept item that had none is `attached`, and for one that was at that plan already it did nothing.
 */
export const keptAnswerSchema = hubItemsSchema.extend({ kept: itemIdSchema, did: z.enum(["kept", "attached", "nothing"]) });
