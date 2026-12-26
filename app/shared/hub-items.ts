import { z } from "zod";

import { T3_APP } from "./hub-threads.ts";
import { hashSchema, planNameSchema, timeSchema } from "./values.ts";

/** The routes of the Hub's kept and archived items. Only the PC's own page has them, and they do not need T3 actions. */
export const ITEMS_PATH = "/api/hub-items";

/** The ID of the recent activity that an item came from. It is unique in its project only. */
const itemIdSchema = z.string().min(1).max(300);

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
});
export type HubItem = z.infer<typeof hubItemSchema>;

/** What is archived: a plan, by its file name, or a kept item. */
export const hubArchivedSchema = z.union([z.strictObject({ plan: planNameSchema }), z.strictObject({ item: itemIdSchema })]);
export type HubArchived = z.infer<typeof hubArchivedSchema>;

/** Everything that a project has kept and archived. Each change answers with it as it is afterwards. */
export const hubItemsSchema = z.object({ items: z.array(hubItemSchema), archived: z.array(hubArchivedSchema) });
export type HubItems = z.infer<typeof hubItemsSchema>;

export const itemsQuerySchema = z.strictObject({ project: hashSchema });
/** Keeps the recent activity with this ID, or forgets the kept item with it. The server takes the rest from what it has built. */
export const itemRequestSchema = z.strictObject({ project: hashSchema, id: itemIdSchema });
export const archiveRequestSchema = z.strictObject({ project: hashSchema, what: hubArchivedSchema });

/** `kept` is the item's ID. It is an earlier one when the same session was kept under another ID before. */
export const keptAnswerSchema = hubItemsSchema.extend({ kept: itemIdSchema });
