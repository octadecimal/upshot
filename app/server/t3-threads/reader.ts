import { createHash } from "node:crypto";

import { z } from "zod";

import { type HubThread, type HubThreads, LAST_MESSAGES, NEWEST_THREADS, T3_APP, type ThreadMessage, type ThreadPull, threadPullSchema, type ThreadWaiting } from "../../shared/hub-threads.ts";
import { countSchema, timeSchema, tokenSchema } from "../../shared/values.ts";
import { t3SessionKey } from "../library/index.ts";
import { active, type Cli, inactive, read, t3Id } from "../t3-sync/index.ts";

const LONGEST_TITLE = 300;
const MOST_PULLS = 20;

const listedSchema = z.object({
  threadId: t3Id, projectId: t3Id, environmentId: t3Id.optional(),
  title: z.string(), link: z.string().optional(), status: tokenSchema,
  // Set for a question and for a permission request alike. Only the opened thread tells them apart.
  waitingForInput: z.boolean().optional(),
  // A list that says nothing usable about pull requests still lists its threads.
  pullRequests: z.array(z.unknown()).max(1000).catch([]).default([]),
  createdAt: timeSchema, updatedAt: timeSchema,
});

const shownSchema = z.object({
  environmentId: t3Id.optional(),
  thread: z.object({
    threadId: t3Id, projectId: t3Id, environmentId: t3Id.optional(),
    // Null stands for a value that cannot be used, which must not cost the person the messages.
    pendingRequestCount: countSchema.nullable().catch(null),
    // T3 leaves this out when no question waits. The IDs are only compared, so their form is not checked.
    pendingQuestionRequestIds: z.array(z.string().min(1).max(1024)).max(100).nullable().catch(null).default([]),
  }),
  messages: z.array(z.object({ role: z.enum(["user", "assistant", "system"]), text: z.string() })).max(LAST_MESSAGES),
});

/** A thread that T3 lists for the project, with the IDs that never leave the server. */
export interface ListedThread {
  readonly id: string;
  readonly projectId: string;
  readonly environmentId: string;
  readonly thread: HubThread;
}

/** What waits on the person in a thread: the IDs of its questions, and the number of its permission requests. */
export interface Waiting {
  readonly questions: readonly string[];
  readonly permissions: number;
}

/** What the page gets of it. The digest is another one as soon as another question or another number of requests waits. */
export function shownWaiting(listed: ListedThread, waiting: Waiting | null): ThreadWaiting {
  if (waiting === null) return null;
  const { questions, permissions } = waiting;
  const digest = createHash("sha256").update(JSON.stringify(["waiting", listed.environmentId, listed.id, [...questions].sort(), permissions])).digest("hex");
  return { questions: questions.length, permissions, digest };
}

/**
 * The threads that the running T3 server lists for a project folder, newest first. A thread that is not in here is not
 * the project's, so nothing is read from it or sent to it. A list with another environment or two projects is refused.
 */
export async function listProject(cli: Cli, root: string, signal: AbortSignal): Promise<ListedThread[]> {
  const { data, local } = await read(cli, { list: root }, signal);
  const rows = z.array(listedSchema).max(4096).parse(data);
  if (rows.some((row) => row.projectId !== rows[0]?.projectId || (row.environmentId ?? local) !== local)) throw new Error("Another project or environment.");
  if (new Set(rows.map((row) => row.threadId)).size !== rows.length) throw new Error("Ambiguous list.");
  return rows.map((row) => ({ id: row.threadId, projectId: row.projectId, environmentId: local, thread: threadOf(row) }))
    .sort((a, b) => Date.parse(b.thread.startedAt) - Date.parse(a.thread.startedAt));
}

/** The newest threads and any older one that works or waits, with the number of the others. */
export function shownThreads(listed: readonly ListedThread[]): Extract<HubThreads, { state: "read" }> {
  const isShown = ({ thread: { state } }: ListedThread, index: number) => index < NEWEST_THREADS || state === "working" || state === "waiting";
  const threads = listed.filter(isShown).map(({ thread }) => thread);
  const others = listed.filter((one, index) => !isShown(one, index)).map(({ thread }) => thread.key);
  return { state: "read", threads, more: others.length, ...(others.length === 0 ? {} : { moreThreads: others }) };
}

/**
 * The last messages of a thread that the same T3 server just listed, and what waits on the person there. `waiting` is null
 * when T3 does not say so clearly.
 */
export async function lastMessages(cli: Cli, listed: ListedThread, signal: AbortSignal): Promise<{ messages: ThreadMessage[]; waiting: Waiting | null; seen: string }> {
  const { messages, thread } = await show(cli, listed, { show: listed.id, messages: LAST_MESSAGES }, signal);
  return {
    // As T3 gave them. Whoever passes them to a page hides the codes in them first.
    messages: messages.map(({ role, text }) => ({ from: role === "assistant" ? "agent" : role === "user" ? "sent" : "t3", text })),
    waiting: waitingOf(thread.pendingRequestCount, thread.pendingQuestionRequestIds),
    // Another one as soon as a message is added, or one of them changes.
    seen: createHash("sha256").update(JSON.stringify(["messages", listed.environmentId, listed.id, messages.map(({ role, text }) => [role, text])])).digest("hex"),
  };
}

/** Only what waits on the person in a thread. Without the messages T3 answers sooner, also for one that is too long to read. */
export async function waitingIn(cli: Cli, listed: ListedThread, signal: AbortSignal): Promise<Waiting | null> {
  const { thread } = await show(cli, listed, { show: listed.id }, signal);
  return waitingOf(thread.pendingRequestCount, thread.pendingQuestionRequestIds);
}

async function show(cli: Cli, listed: ListedThread, command: { show: string; messages?: typeof LAST_MESSAGES }, signal: AbortSignal) {
  const { data, local } = await read(cli, command, signal);
  const { environmentId = local, thread, messages } = shownSchema.parse(data);
  if ([local, environmentId, thread.environmentId ?? local].some((one) => one !== listed.environmentId)
    || thread.threadId !== listed.id || thread.projectId !== listed.projectId) throw new Error("Another thread.");
  return { thread, messages };
}

/** T3 counts every pending request and names the questions among them. The others are permission requests. */
function waitingOf(count: number | null, questions: readonly string[] | null): Waiting | null {
  if (count === null || questions === null || questions.length > count || new Set(questions).size !== questions.length) return null;
  return { questions, permissions: count - questions.length };
}

/** The pull requests that T3 names clearly, each once, and at most as many as the page takes. */
function pullsOf(listed: readonly unknown[]): ThreadPull[] {
  const pulls = new Map<string, ThreadPull>();
  for (const one of listed) {
    const pull = threadPullSchema.safeParse(one).data;
    if (pull !== undefined) pulls.set(`${pull.host}/${pull.repository}#${String(pull.number)}`, { host: pull.host, repository: pull.repository, number: pull.number, state: pull.state });
  }
  return [...pulls.values()].slice(0, MOST_PULLS);
}

function threadOf(row: z.infer<typeof listedSchema>): HubThread {
  const title = row.title.trim();
  const pulls = pullsOf(row.pullRequests);
  return {
    ...pulls.length === 0 ? {} : { pulls },
    key: t3SessionKey(row.threadId),
    title: title.length > LONGEST_TITLE ? `${title.slice(0, LONGEST_TITLE).trimEnd()}…` : title,
    state: stateOf(row),
    startedAt: row.createdAt,
    changedAt: row.updatedAt,
    link: appLink(row.link),
  };
}

function stateOf({ status, waitingForInput }: Pick<z.infer<typeof listedSchema>, "status" | "waitingForInput">): HubThread["state"] {
  if (waitingForInput === true) return "waiting";
  // T3 also calls a thread waiting while its own subagents work. Only the flag tells the two apart.
  if (status === "waiting" && waitingForInput === undefined) return "unknown";
  if (active.has(status)) return "working";
  if (status === "completed") return "answered";
  return inactive.has(status) ? "stopped" : "unknown";
}

function appLink(link: string | undefined): string | null {
  const address = link === undefined ? null : URL.parse(link)?.href ?? null;
  return address?.startsWith(T3_APP) === true ? address : null;
}
