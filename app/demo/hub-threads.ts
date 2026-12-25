import { idOf } from "./project.ts";

/** The two commands that the invented T3 answers, in the form that the server asks the real one. */
type Command = { list: string } | { show: string; messages?: number };

interface InventedThread {
  id: string;
  title: string;
  status: "running" | "completed" | "failed";
  /** The requests that wait on the person. T3 names the questions among them. */
  waits?: { requests: number; questions?: readonly string[] };
  hoursAgo: number;
  /** Null for messages that T3 cannot give in time. */
  messages: readonly (readonly ["user" | "assistant" | "system", string])[] | null;
}

export const INVENTED_ENVIRONMENT = "invented-environment";
const HOUR = 60 * 60 * 1000;

const THREADS: readonly InventedThread[] = [
  {
    id: "two-copies", title: "Why does the receiver keep two copies of a feed?", status: "completed", hoursAgo: 1,
    messages: [
      ["user", "Why does the receiver keep two copies of a feed?"],
      ["assistant", "One is the last feed it accepted, the other is the one being checked. If the check fails, viewers keep the accepted one."],
    ],
  },
  {
    id: "weekly-digest", title: "A weekly digest of what merged", status: "running", waits: { requests: 1, questions: ["invented-question"] }, hoursAgo: 2,
    messages: [
      ["user", "A weekly digest of what merged"],
      ["assistant", "I compared three ways to send it. One choice decides the rest, so I stopped to ask.\n\nWhere should the digest arrive: on the Dashboard, or as a T3 thread?"],
    ],
  },
  {
    id: "old-previews", title: "Clear out old preview folders", status: "running", waits: { requests: 1 }, hoursAgo: 3,
    messages: [
      ["user", "Clear out old preview folders"],
      ["assistant", "Four folders are older than a month. I need your permission to delete them."],
    ],
  },
  {
    id: "wrong-date", title: "The Hub shows the wrong start date", status: "running", hoursAgo: 5,
    messages: [
      ["user", "The Hub shows the wrong start date"],
      ["assistant", "I can see it with a plan that was renamed. I am writing a test for that now."],
      ["user", "Also look at plans that were moved into a folder."],
      ["assistant", "Will do. That case reads the same history, so one test can cover both."],
    ],
  },
  {
    id: "long-log", title: "Read through a very long build log", status: "completed", hoursAgo: 28, messages: null,
  },
  {
    id: "stopped-early", title: "Try a smaller image for the start page", status: "failed", hoursAgo: 52,
    messages: [
      // Markup, an address and a path, which the page must show as text.
      ["user", 'Use <img src="start.png" onerror="alert(1)"> or <a href="https://example.com/">this</a>, **not** [the old one](https://example.com/old).\nIt is at https://example.com/start.png and C:\\invented\\site\\start.png'],
      ["system", "The run ended before an answer."],
    ],
  },
];

/** More threads than the Hub shows, for the project named Grove. */
const MANY: readonly InventedThread[] = Array.from({ length: 58 }, (_none, index): InventedThread => ({
  id: `earlier-${String(index + 1)}`, title: `Earlier question ${String(58 - index)}`, status: "completed", hoursAgo: 72 + index * 9,
  messages: [["user", `Earlier question ${String(58 - index)}`], ["assistant", "Answered."]],
}));

/** A thread that somebody started in this demo. It stays in memory, and works for as long as the demo runs. */
export interface StartedInDemo { id: string; project: string; title: string; text: string; at: number }

/** What T3 would print for a command, or null when it would fail. Each project has threads of its own. */
export function inventedThreads(command: Command, now: number, started: readonly StartedInDemo[] = []): unknown {
  const threadsOf = (project: string): InventedThread[] => [
    ...started.filter((one) => one.project === project).map(({ id, title, text, at }): InventedThread => (
      { id, title, status: "running", hoursAgo: (now - at) / HOUR, messages: [["user", text], ["assistant", "On it. (Invented reply.)"]] })),
    ...project === idOf(0xa2) ? [...THREADS, ...MANY] : THREADS,
  ];
  if ("list" in command) return threadsOf(command.list).map((thread) => rowOf(thread, command.list, now));
  const [id = "", project = ""] = command.show.split(":");
  const thread = threadsOf(project).find((one) => one.id === id);
  if (thread?.messages == null) return null;
  return {
    thread: {
      ...rowOf(thread, project, now), pendingRequestCount: thread.waits?.requests ?? 0,
      ...thread.waits?.questions === undefined ? {} : { pendingQuestionRequestIds: thread.waits.questions },
    },
    messages: (command.messages === undefined ? [] : thread.messages.slice(-command.messages)).map(([role, text]) => ({ role, text })),
  };
}

function rowOf({ id, title, status, waits, hoursAgo }: InventedThread, project: string, now: number) {
  const at = new Date(now - hoursAgo * HOUR).toISOString();
  return {
    threadId: `${id}:${project}`, projectId: `project-${project}`, title, status, waitingForInput: waits !== undefined,
    link: `https://app.t3.codes/demo/${INVENTED_ENVIRONMENT}/${id}`, createdAt: at, updatedAt: at,
  };
}
