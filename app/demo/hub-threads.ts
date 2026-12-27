import { idOf } from "./project.ts";

/** The two commands that read from the invented T3, in the form that the server asks the real one. */
type Command = { list: string } | { show: string; messages?: number };

interface InventedThread {
  id: string;
  title: string;
  status: "running" | "completed" | "failed";
  /** The requests that wait on the person. T3 names the questions among them. */
  waits?: { requests: number; questions?: readonly string[] };
  hoursAgo: number;
  /** When it last changed, where that was not at its start. */
  changedAt?: number;
  /** The pull requests that T3 lists for it, each with the state that T3 last saw. */
  pulls?: readonly (readonly [number, "open" | "merged" | "closed"])[];
  /** Null for messages that T3 cannot give in time. */
  messages: readonly (readonly ["user" | "assistant" | "system", string])[] | null;
}

export const INVENTED_ENVIRONMENT = "invented-environment";
const HOUR = 60 * 60 * 1000;

const THREADS: readonly InventedThread[] = [
  {
    id: "two-copies", title: "Why does the receiver keep two copies of a feed?", status: "completed", hoursAgo: 1, pulls: [[41, "open"]],
    messages: [
      ["user", "Why does the receiver keep two copies of a feed?"],
      ["assistant", "One is the last feed it accepted, the other is the one being checked. If the check fails, viewers keep the accepted one."],
    ],
  },
  {
    id: "weekly-digest", title: "A weekly digest of what merged", status: "running", waits: { requests: 1, questions: ["invented-question"] }, hoursAgo: 2, pulls: [[44, "open"]],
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
    id: "wrong-date", title: "The Hub shows the wrong start date", status: "running", hoursAgo: 5, pulls: [[41, "open"], [43, "open"], [38, "merged"]],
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
    id: "stopped-early", title: "Try a smaller image for the start page", status: "failed", hoursAgo: 52, pulls: [[12, "closed"]],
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

const LANTERN = idOf(0xa6);
/** The session hash of the invented map-check thread. */
export const MAP_CHECK_SESSION = "b45ce97bbde581f16b37ad31a79cdd907ffd0a3e22e33f83aebd720efcaf3c2e";

const LANTERN_THREADS: readonly InventedThread[] = [
  { id: "map-check", title: "Check the map controls", status: "running", hoursAgo: 1,
    messages: [["user", "Check the map controls"], ["assistant", "I’m checking how the layers work with the keyboard."]] },
  { id: "station-print", title: "Print station charts", status: "completed", hoursAgo: 25, pulls: [[403, "merged"]],
    messages: [["user", "Print station charts"], ["assistant", "The station chart fits on one page."]] },
  { id: "runbooks", title: "Review the old runbooks", status: "completed", hoursAgo: 48,
    messages: [["user", "Review the old runbooks"], ["assistant", "Two could use a shorter first step."]] },
];

/** A thread that somebody started in this demo. It stays in memory, and works for as long as the demo runs. */
export interface StartedInDemo { id: string; project: string; title: string; text: string; at: number }

/** A reply that somebody sent in this demo, which answered the question that waited or not. */
export interface SentInDemo { thread: string; text: string; at: number; answers: boolean }

function threadsOf(project: string, started: readonly StartedInDemo[], sent: readonly SentInDemo[], now: number): InventedThread[] {
  const threads = [
    ...started.filter((one) => one.project === project).map(({ id, title, text, at }): InventedThread => (
      { id, title, status: "running", hoursAgo: (now - at) / HOUR, messages: [["user", text], ["assistant", "On it. (Invented reply.)"]] })),
    ...project === LANTERN ? LANTERN_THREADS : project === idOf(0xa2) ? [...THREADS, ...MANY] : THREADS,
  ];
  return threads.map((thread) => withReplies(thread, sent.filter((one) => one.thread === `${thread.id}:${project}`)));
}

function withReplies(thread: InventedThread, sent: readonly SentInDemo[]): InventedThread {
  const last = sent.at(-1);
  if (last === undefined) return thread;
  const { waits, ...rest } = thread;
  const requests = (waits?.requests ?? 0) - sent.filter(({ answers }) => answers).length;
  return {
    ...rest, status: "running", changedAt: last.at,
    // A permission request stays, whatever is sent.
    ...waits === undefined || requests === 0 ? {} : { waits: { requests } },
    messages: thread.messages && [...thread.messages, ...sent.flatMap(({ text }) => [["user", text], ["assistant", "Got it. (Invented reply.)"]] as const)],
  };
}

/** The questions that wait in a thread, and whether it works on something. */
export function inventedWaits(id: string, now: number, started: readonly StartedInDemo[], sent: readonly SentInDemo[]): { questions: readonly string[]; isWorking: boolean } {
  const thread = threadsOf(id.split(":")[1] ?? "", started, sent, now).find((one) => id.startsWith(`${one.id}:`));
  return { questions: thread?.waits?.questions ?? [], isWorking: thread?.status === "running" };
}

/** What T3 would print for a command that reads, or null when it would fail. Each project has threads of its own. */
export function inventedThreads(command: Command, now: number, started: readonly StartedInDemo[] = [], sent: readonly SentInDemo[] = []): unknown {
  if ("list" in command) return threadsOf(command.list, started, sent, now).map((thread) => rowOf(thread, command.list, now));
  const [id = "", project = ""] = command.show.split(":");
  const thread = threadsOf(project, started, sent, now).find((one) => one.id === id);
  if (thread === undefined || (thread.messages === null && command.messages !== undefined)) return null;
  return {
    thread: {
      ...rowOf(thread, project, now), pendingRequestCount: thread.waits?.requests ?? 0,
      ...thread.waits?.questions === undefined ? {} : { pendingQuestionRequestIds: thread.waits.questions },
    },
    messages: (thread.messages === null || command.messages === undefined ? [] : thread.messages.slice(-command.messages)).map(([role, text]) => ({ role, text })),
  };
}

/** The invented repository of every pull request here, after its host. */
const ADDRESS = "github.com/example/demo";
const HOST_END = ADDRESS.indexOf("/");
export const DEMO_THREAD_ORIGIN = { host: ADDRESS.slice(0, HOST_END), repository: ADDRESS.slice(HOST_END + 1) };

function rowOf({ id, title, status, waits, hoursAgo, changedAt, pulls = [] }: InventedThread, project: string, now: number) {
  const at = new Date(now - hoursAgo * HOUR).toISOString();
  return {
    threadId: `${id}:${project}`, projectId: `project-${project}`, title, status, waitingForInput: waits !== undefined,
    link: `https://app.t3.codes/demo/${INVENTED_ENVIRONMENT}/${id}`, createdAt: at, updatedAt: changedAt === undefined ? at : new Date(changedAt).toISOString(),
    pullRequests: pulls.map(([number, state]) => ({
      ...DEMO_THREAD_ORIGIN, number, url: `https://${ADDRESS}/pull/${String(number)}`, state,
    })),
  };
}
