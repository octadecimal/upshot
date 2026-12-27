import { z } from "zod";

import { countSchema, hashSchema, sliceRefSchema, timeSchema } from "./values.ts";

/** The routes of the Hub's T3 threads. Only the PC's own page has them. */
export const THREADS_PATH = "/api/hub-threads";
/** How many of a thread's last messages the Hub asks for. */
export const LAST_MESSAGES = 6;
/** How many of the newest threads the Hub shows. Older ones that work or wait come on top of them. */
export const NEWEST_THREADS = 50;
/** The only address that a link to a thread may have. */
export const T3_APP = "https://app.t3.codes/";

/**
 * A pull request that T3 lists for a thread, with the state that T3 last saw. The Hub does not ask the host, so it knows no
 * commit and no check. `state` is `unknown` for one that this version does not know.
 */
export const threadPullSchema = z.object({
  host: z.string().max(253).regex(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/),
  /** The owner and the name. */
  repository: z.string().max(200).regex(/^[\w.-]+\/[\w.-]+$/),
  number: z.int().positive(),
  state: z.enum(["open", "merged", "closed", "unknown"]).catch("unknown"),
});
export type ThreadPull = z.infer<typeof threadPullSchema>;

export function inThreadRepository(pull: ThreadPull, origin: Pick<ThreadPull, "host" | "repository"> | undefined): boolean {
  return origin?.host === pull.host && origin.repository === pull.repository.toLowerCase();
}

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
  /** Set when the Hub started this thread: the press and its kind. */
  start: z.object({ press: z.uuid(), kind: z.string() }).optional(),
  /** Its pull requests, as T3 lists them. Absent when it has none. */
  pulls: z.array(threadPullSchema).max(20).optional(),
});
export type HubThread = z.infer<typeof hubThreadSchema>;

/**
 * Why T3 gave nothing: the switch is `off`, T3 is `closed`, this PC is `unsupported` because it has no T3 desktop app, or the
 * answer is `unreadable`, which also covers one that is too long or too slow.
 */
const UNREAD = ["off", "closed", "unsupported", "unreadable"] as const;

export const hubThreadsSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("read"), threads: z.array(hubThreadSchema), /** Threads that are not in `threads`. */ more: countSchema,
    /** The hashes of those, so that the page knows that a session has a listed thread. */ moreThreads: z.array(hashSchema).optional(),
    /** The presses whose threads are among those. */ moreStarts: z.array(z.uuid()).optional(),
    /** The presses that had started a thread before T3 was asked for this list, and whose threads it does not have. */ unlisted: z.array(z.uuid()).optional() }),
  z.object({ state: z.enum(UNREAD) }),
]);
export type HubThreads = z.infer<typeof hubThreadsSchema>;

/** `sent` is what the thread was told, by the person or by another thread. T3 does not say which. */
export const threadMessageSchema = z.object({ from: z.enum(["sent", "agent", "t3"]), text: z.string() });
export type ThreadMessage = z.infer<typeof threadMessageSchema>;

/**
 * How many questions and permission requests of a thread wait on the person. Null when T3 does not say so clearly. The page
 * gets the numbers and a digest of what waits, and never the IDs. It sends the digest back with a reply.
 */
const waitingSchema = z.object({ questions: countSchema, permissions: countSchema, digest: hashSchema }).nullable();
export type ThreadWaiting = z.infer<typeof waitingSchema>;

/** `gone` is a thread that is not in the project's list, or not any more. */
export const threadMessagesSchema = z.discriminatedUnion("state", [
  // `seen` is a digest of these messages as T3 gave them. The page sends it back with an approval, which counts only for them.
  z.object({ state: z.literal("read"), messages: z.array(threadMessageSchema).max(LAST_MESSAGES), waiting: waitingSchema, seen: hashSchema.optional() }),
  z.object({ state: z.enum([...UNREAD, "gone"]) }),
]);
export type ThreadMessages = z.infer<typeof threadMessagesSchema>;

export const threadsQuerySchema = z.strictObject({ project: hashSchema });
export const messagesQuerySchema = z.strictObject({ project: hashSchema, thread: hashSchema });

/**
 * How the demo's invented T3 behaves. `unsure` and `lost` confirm no start and no reply, and only with `lost` the thread runs or gets
 * the reply all the same.
 */
export const demoT3Schema = z.strictObject({ t3: z.enum(["answers", "closed", "quiet", "unsure", "lost"]) });
export type DemoT3 = z.infer<typeof demoT3Schema>["t3"];

/** The longest message that starts a thread. It fits a request, whatever its characters. */
export const LONGEST_TEXT = 8000;
const LONGEST_TITLE = 80;
/** How many starts the server remembers for a project. */
export const MOST_STARTS = 500;

/** The kinds that a person chooses between. A fix gets a new worktree from the default branch. For the others T3 decides, by its setting for where new threads start. */
export const choiceKindSchema = z.enum(["idea", "fix", "question"]);
export type ChoiceKind = z.infer<typeof choiceKindSchema>;
/**
 * `build` is the request that "Build this slice" writes, unedited. It gets a worktree like a fix, and a code that the server makes
 * and adds, which the page never gets.
 */
export const startKindSchema = z.enum([...choiceKindSchema.options, "build"]);
export type StartKind = z.infer<typeof startKindSchema>;

/** The one sentence that asks for a slice to be built. */
export function buildSentence(slice: string): string {
  return `Use upshot-build to build ${slice}.`;
}

/** The slice that a text asks to build, or null when it is not exactly that one sentence. */
export function requestedSlice(text: string): string | null {
  const slice = /^Use upshot-build to build (\S+)\.$/.exec(text)?.[1];
  return slice !== undefined && sliceRefSchema.safeParse(slice).success && buildSentence(slice) === text ? slice : null;
}

/** A character that a person can see. U+2800 is a braille pattern without dots. */
const VISIBLE = /[^\p{White_Space}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;

/**
 * The title of a thread: the first line of its message that shows something, from there up to 80 characters. Empty when none does,
 * and such a text starts nothing.
 */
export function titleOf(text: string): string {
  const line = text.toWellFormed().split(/[\r\n\u2028\u2029]/).find((one) => VISIBLE.test(one)) ?? "";
  return Array.from(line.replace(/\p{Cc}/gu, " ").slice(Math.max(0, line.search(VISIBLE)))).slice(0, LONGEST_TITLE).join("").trimEnd();
}

/** The ID of one press. It never starts more than one thread, however often it arrives. */
const pressSchema = z.uuid();

/** The run of the server that the page knew at the press. */
const runSchema = z.string().max(100);

/**
 * Starts a thread. The page sends no folder, branch or ID of T3. `replaces` is a start that failed, whose row this one takes.
 * Another run of the server refuses the press, because only the run that got it knows whether its record was removed.
 */
export const startRequestSchema = z.strictObject({
  project: hashSchema, press: pressSchema, run: runSchema, kind: startKindSchema,
  text: z.string().max(LONGEST_TEXT).refine((text) => titleOf(text) !== ""),
  replaces: pressSchema.optional(),
});
export type StartRequest = z.infer<typeof startRequestSchema>;

/**
 * What became of a start. `not-started` is certain, because T3's program was not run. After that only T3's answer with a thread
 * makes it `started`, and anything else is `unclear`.
 */
export const startStateSchema = z.enum(["starting", "not-started", "started", "unclear"]);
/**
 * Why nothing started: T3 gave no list just before, the switch was `off` by then, the server `stopped` first, the program could not be
 * run (`failed`), or a build request could get no code (`no-code`), because its slice changed or the code could not be recorded.
 */
export const startReasonSchema = z.enum(["closed", "unsupported", "unreadable", "off", "stopped", "failed", "no-code"]);

/** One start that the Hub remembers. `kind` can be one that this version does not know. */
export const hubStartSchema = z.object({
  press: pressSchema, title: z.string(), kind: z.string(), pressedAt: timeSchema,
  state: startStateSchema, reason: startReasonSchema.nullable(),
  /** The started thread, by the same hash as in the list. */
  thread: hashSchema.nullable(),
});
export type HubStart = z.infer<typeof hubStartSchema>;

export const hubStartsSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("read"), starts: z.array(hubStartSchema) }),
  z.object({ state: z.literal("off") }),
]);
export type HubStarts = z.infer<typeof hubStartsSchema>;

/** `isNew` is false when the press had arrived before. Its start is then the earlier one, whatever this request says. */
export const startAnswerSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("accepted"), isNew: z.boolean(), start: hubStartSchema }),
  z.object({ state: z.literal("off") }),
]);

export const pressQuerySchema = z.strictObject({ project: hashSchema, press: pressSchema, run: runSchema });
/**
 * What the server knows of a press. `never` means that it did not arrive, so its ID can be used again. `forgotten` means that it
 * may have started a thread: its record was removed, or another run of the server has none.
 */
export const pressAnswerSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("known"), start: hubStartSchema }),
  z.object({ state: z.enum(["never", "forgotten", "off"]) }),
]);

/**
 * Looks in T3's list for the thread of a start that may have started: one with the record's title that was created since the
 * press. `thread` is the one that the person chose, when several could be it. It never starts anything.
 */
export const lookRequestSchema = z.strictObject({ project: hashSchema, press: pressSchema, thread: hashSchema.optional() });
export type LookRequest = z.infer<typeof lookRequestSchema>;

/**
 * `record` is the start as it is now, with the found thread once one is linked to it. `several` could each be it. `none` says that
 * no such thread was found, and not that nothing started. `gone` is a record that the project does not have.
 */
export const lookAnswerSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("record"), start: hubStartSchema }),
  z.object({ state: z.literal("several"), matches: z.array(hubThreadSchema).min(1) }),
  z.object({ state: z.enum(["none", "gone", ...UNREAD]) }),
]);
export type LookAnswer = z.infer<typeof lookAnswerSchema>;

/** Removes the record of a start. The thread stays in T3. */
export const startRemovalSchema = z.strictObject({ project: hashSchema, press: pressSchema });
