import { z } from "zod";

import { type HubThread, type HubThreads, LAST_MESSAGES, NEWEST_THREADS, T3_APP, type ThreadMessage } from "../../shared/hub-threads.ts";
import { timeSchema, tokenSchema } from "../../shared/values.ts";
import { t3SessionKey } from "../library/index.ts";
import { active, type Cli, inactive, read, t3Id } from "../t3-sync/index.ts";

const LONGEST_TITLE = 300;

const listedSchema = z.object({
  threadId: t3Id, projectId: t3Id, environmentId: t3Id.optional(),
  title: z.string(), link: z.string().optional(), status: tokenSchema,
  // Set for a question and for a permission request alike.
  waitingForInput: z.boolean().optional(),
  createdAt: timeSchema, updatedAt: timeSchema,
});

const shownSchema = z.object({
  environmentId: t3Id.optional(),
  thread: z.object({ threadId: t3Id, projectId: t3Id, environmentId: t3Id.optional() }),
  messages: z.array(z.object({ role: z.enum(["user", "assistant", "system"]), text: z.string() })).max(LAST_MESSAGES),
});

/** A thread that T3 lists for the project, with the IDs that never leave the server. */
export interface ListedThread {
  readonly id: string;
  readonly projectId: string;
  readonly environmentId: string;
  readonly thread: HubThread;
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
  const threads = listed.map(({ thread }) => thread)
    .filter(({ state }, index) => index < NEWEST_THREADS || state === "working" || state === "waiting");
  return { state: "read", threads, more: listed.length - threads.length };
}

/** The last messages of a thread that the same T3 server just listed. */
export async function lastMessages(cli: Cli, listed: ListedThread, signal: AbortSignal): Promise<ThreadMessage[]> {
  const { data, local } = await read(cli, { show: listed.id, messages: LAST_MESSAGES }, signal);
  const { environmentId = local, thread, messages } = shownSchema.parse(data);
  if ([local, environmentId, thread.environmentId ?? local].some((one) => one !== listed.environmentId)
    || thread.threadId !== listed.id || thread.projectId !== listed.projectId) throw new Error("Another thread.");
  return messages.map(({ role, text }) => ({ from: role === "assistant" ? "agent" : role === "user" ? "sent" : "t3", text }));
}

function threadOf(row: z.infer<typeof listedSchema>): HubThread {
  const title = row.title.trim();
  return {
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
