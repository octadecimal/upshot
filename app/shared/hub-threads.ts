import { z } from "zod";

import { countSchema, hashSchema, timeSchema } from "./values.ts";

/** The routes of the Hub's T3 threads. Only the PC's own page has them. */
export const THREADS_PATH = "/api/hub-threads";
/** How many of a thread's last messages the Hub asks for. */
export const LAST_MESSAGES = 6;
/** How many of the newest threads the Hub shows. Older ones that work or wait come on top of them. */
export const NEWEST_THREADS = 50;
/** The only address that a link to a thread may have. */
export const T3_APP = "https://app.t3.codes/";

/** The consent for T3 actions. It is for every project of this PC. */
export const threadsSwitchSchema = z.strictObject({ isOn: z.boolean() });

/**
 * One T3 thread of the project. `key` is a hash, because the page never gets an ID of T3. `stopped` ended without
 * an answer or never ran, and `unknown` is a state of T3 that this version does not know.
 */
export const hubThreadSchema = z.object({
  key: hashSchema,
  title: z.string(),
  state: z.enum(["working", "answered", "waiting", "stopped", "unknown"]),
  startedAt: timeSchema,
  changedAt: timeSchema,
  link: z.string().startsWith(T3_APP).nullable(),
});
export type HubThread = z.infer<typeof hubThreadSchema>;

/**
 * Why T3 gave nothing: the switch is `off`, T3 is `closed`, this PC is `unsupported` because it has no T3 desktop app, or the
 * answer is `unreadable`, which also covers one that is too long or too slow.
 */
const UNREAD = ["off", "closed", "unsupported", "unreadable"] as const;

export const hubThreadsSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("read"), threads: z.array(hubThreadSchema), /** Threads that are not in `threads`. */ more: countSchema }),
  z.object({ state: z.enum(UNREAD) }),
]);
export type HubThreads = z.infer<typeof hubThreadsSchema>;

/** `sent` is what the thread was told, by the person or by another thread. T3 does not say which. */
export const threadMessageSchema = z.object({ from: z.enum(["sent", "agent", "t3"]), text: z.string() });
export type ThreadMessage = z.infer<typeof threadMessageSchema>;

/**
 * How many questions and permission requests of a thread wait on the person. Null when T3 does not say so clearly. The page
 * gets the numbers only, and never the IDs.
 */
const waitingSchema = z.object({ questions: countSchema, permissions: countSchema }).nullable();

/** `gone` is a thread that is not in the project's list, or not any more. */
export const threadMessagesSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("read"), messages: z.array(threadMessageSchema).max(LAST_MESSAGES), waiting: waitingSchema }),
  z.object({ state: z.enum([...UNREAD, "gone"]) }),
]);
export type ThreadMessages = z.infer<typeof threadMessagesSchema>;

export const threadsQuerySchema = z.strictObject({ project: hashSchema });
export const messagesQuerySchema = z.strictObject({ project: hashSchema, thread: hashSchema });

/** How the demo's invented T3 behaves. */
export const demoT3Schema = z.strictObject({ t3: z.enum(["answers", "closed", "quiet"]) });
export type DemoT3 = z.infer<typeof demoT3Schema>["t3"];
