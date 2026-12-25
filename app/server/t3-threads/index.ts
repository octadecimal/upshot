import { demoT3Schema, type HubThreads, messagesQuerySchema, type ThreadMessages, THREADS_PATH, threadsQuerySchema, threadsSwitchSchema } from "../../shared/hub-threads.ts";
import { readRegistrations } from "../builder/index.ts";
import { type Area, type AreaContext, noBody, Problem, type Route, route } from "../http/index.ts";
import { T3Unavailable } from "../programs/index.ts";
import { type Cli, desktopCli } from "../t3-sync/index.ts";
import { InventedT3 } from "./demo.ts";
import { lastMessages, listProject, shownThreads } from "./reader.ts";
import { actionsAreOn, turnActions } from "./switch.ts";

/** A read must end within eight seconds, before the page gives up. What it leaves behind needs up to two of them to end. */
const READ_DEADLINE = 6000;

type Unread = Exclude<HubThreads["state"], "read">;

/**
 * The Hub's T3 threads, for this PC's own page only. T3 is asked when a page asks, and only while the person's switch is
 * on. Nothing that T3 says is stored or logged. A demo always has its invented T3, whatever `t3` is.
 */
export function openThreads({ data, log, stop }: AreaContext, t3?: Cli): Area {
  const invented = data.isDemo ? new InventedT3(data.now) : null;
  const cli = invented?.ask ?? t3 ?? desktopCli(data.home);
  const lists = new Map<string, Promise<HubThreads>>();
  const reads = new Map<string, Promise<ThreadMessages>>();
  /** Every read that has not ended yet, also one that was given up. */
  const running = new Set<Promise<unknown>>();
  let current = new AbortController();
  let isStopping = false;
  stop.add("streams", async () => {
    isStopping = true;
    current.abort();
    await Promise.allSettled(running);
  });

  /** Ends the reads under way and forgets them, so that no later request joins one. */
  function giveUpReads(): void {
    if (isStopping) return;
    current.abort();
    current = new AbortController();
    lists.clear();
    reads.clear();
  }

  /** The folder that T3 knows the project by. The invented T3 goes by the project's ID. */
  function folderOf(project: string): string {
    const known = data.isRegistered(project);
    const folder = invented === null ? readRegistrations(data.home).find(({ id }) => id === project)?.path ?? null : project;
    if (!known || folder === null) throw new Problem(404, "project-gone", "This project is no longer registered.");
    return folder;
  }

  /**
   * Two windows that ask the same at once share one read. A request whose read was given up asks again within its own
   * deadline, unless the switch is off by then.
   */
  async function ask<Answer>(
    shared: Map<string, Promise<Answer | { state: Unread }>>, key: string, work: (signal: AbortSignal) => Promise<Answer>,
    deadline = AbortSignal.timeout(READ_DEADLINE),
  ): Promise<Answer | { state: Unread }> {
    if (!actionsAreOn(data.home)) return { state: "off" };
    const asked = current;
    let read = shared.get(key);
    if (read === undefined) {
      const own: Promise<Answer | { state: Unread }> = work(AbortSignal.any([asked.signal, deadline]))
        .catch((error: unknown) => ({ state: error instanceof T3Unavailable ? error.reason : "unreadable" as const }))
        .finally(() => {
          running.delete(own);
          // A read that was given up can end after a newer one took its place.
          if (shared.get(key) === own) shared.delete(key);
        });
      shared.set(key, own);
      running.add(own);
      read = own;
    }
    const answer = await read;
    if (asked !== current) return ask(shared, key, work, deadline);
    return actionsAreOn(data.home) ? answer : { state: "off" };
  }

  const routes: Route[] = [
    route({
      method: "GET", path: THREADS_PATH, body: noBody,
      handle: ({ request }) => {
        const { project } = queryOf(threadsQuerySchema, request.query);
        const folder = folderOf(project);
        return ask(lists, project, async (signal) => shownThreads(await listProject(cli, folder, signal)));
      },
    }),
    route({
      method: "GET", path: `${THREADS_PATH}/messages`, body: noBody,
      handle: ({ request }) => {
        const { project, thread } = queryOf(messagesQuerySchema, request.query);
        const folder = folderOf(project);
        return ask(reads, `${project}/${thread}`, async (signal): Promise<ThreadMessages> => {
          const listed = (await listProject(cli, folder, signal)).find((one) => one.thread.key === thread);
          if (listed === undefined) return { state: "gone" };
          // Turning the switch off also stops a read between its two commands.
          if (!actionsAreOn(data.home)) return { state: "off" };
          const { messages, waiting } = await lastMessages(cli, listed, signal);
          return { state: "read", messages, waiting: waiting && { questions: waiting.questions.length, permissions: waiting.permissions } };
        });
      },
    }),
    route({
      method: "PUT", path: `${THREADS_PATH}/switch`, body: threadsSwitchSchema,
      handle: ({ body }) => {
        turnActions(data.home, body.isOn);
        if (!body.isOn) giveUpReads();
        log(body.isOn ? "t3-actions-on" : "t3-actions-off");
        return body;
      },
    }),
  ];
  if (invented !== null) {
    routes.push(
      route({ method: "GET", path: `${THREADS_PATH}/demo`, body: noBody, handle: () => ({ t3: invented.behavior }) }),
      route({
        method: "PUT", path: `${THREADS_PATH}/demo`, body: demoT3Schema,
        handle: ({ body }) => {
          invented.behavior = body.t3;
          giveUpReads();
          return body;
        },
      }),
    );
  }
  return { routes };
}

function queryOf<Query>(schema: { safeParse: (query: unknown) => { success: true; data: Query } | { success: false } }, query: unknown): Query {
  const checked = schema.safeParse(query);
  if (!checked.success) throw new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
  return checked.data;
}
