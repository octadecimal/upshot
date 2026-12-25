import { demoT3Schema, type HubThread, type HubThreads, type LookAnswer, lookRequestSchema, messagesQuerySchema, type ThreadMessages, THREADS_PATH, threadsQuerySchema, threadsSwitchSchema } from "../../shared/hub-threads.ts";
import { readRegistrations } from "../builder/index.ts";
import { HubItems } from "../hub-items/index.ts";
import { type Area, type AreaContext, noBody, Problem, queryOf, type Route, route } from "../http/index.ts";
import { codeOf } from "../log/index.ts";
import { T3Unavailable } from "../programs/index.ts";
import { desktopCli, type T3Cli } from "../t3-sync/index.ts";
import { Codes } from "./codes.ts";
import { InventedT3 } from "./demo.ts";
import { lastMessages, listProject, shownThreads, shownWaiting } from "./reader.ts";
import { Replies } from "./replies.ts";
import { Starts } from "./starts.ts";
import { actionsAreOn, turnActions } from "./switch.ts";

/** A read must end within eight seconds, before the page gives up. What it leaves behind needs up to two of them to end. */
const READ_DEADLINE = 6000;

type Unread = Exclude<HubThreads["state"], "read">;

/** One read that several requests can wait for. */
interface Shared<Answer> {
  readonly answer: Promise<Answer | { state: Unread }>;
  readonly giveUp: () => void;
}

/**
 * The Hub's T3 threads, for this PC's own page only. T3 is asked when a page asks, and only while the person's switch is
 * on. Nothing that T3 says is stored or logged, but for the IDs of a thread that the Hub started. A demo always has its
 * invented T3, whatever `t3` is.
 */
export function openThreads(context: AreaContext, t3?: T3Cli): Area {
  const { data, log, stop } = context;
  const invented = data.isDemo ? new InventedT3(data.now) : null;
  const cli = invented?.ask ?? t3 ?? desktopCli(data.home);
  const codes = new Codes(data.database);
  const starts = new Starts(context, { cli, codes, folderOf });
  const items = new HubItems(data.database);
  const lists = new Map<string, Shared<HubThreads>>();
  const reads = new Map<string, Shared<ThreadMessages>>();
  const looks = new Map<string, Shared<LookAnswer>>();
  const replies = new Replies(context, {
    cli, codes, folderOf,
    // Who reads the thread after a reply must not join a read from before it.
    ended: (project, thread) => {
      lists.delete(project);
      reads.delete(`${project}/${thread}`);
    },
  });
  /** Every read that has not ended yet, also one that was given up. */
  const running = new Set<Promise<unknown>>();
  let current = new AbortController();
  let isStopping = false;
  stop.add("streams", async () => {
    isStopping = true;
    current.abort();
    await Promise.allSettled(running);
  });

  /**
   * Ends the reads under way and forgets them, so that no later request joins one. Who waits for one hears "off" at once,
   * and nothing is asked again for them.
   */
  function giveUpReads(): void {
    if (isStopping) return;
    for (const { giveUp } of [...lists.values(), ...reads.values(), ...looks.values()]) giveUp();
    current.abort();
    current = new AbortController();
    lists.clear();
    reads.clear();
    looks.clear();
  }

  /** The folder that T3 knows the project by. The invented T3 goes by the project's ID. */
  function folderOf(project: string): string {
    const known = data.isRegistered(project);
    const folder = invented === null ? readRegistrations(data.home).find(({ id }) => id === project)?.path ?? null : project;
    if (!known || folder === null) throw new Problem(404, "project-gone", "This project is no longer registered.");
    return folder;
  }

  /** Gives the kept items their links to T3. One that cannot be saved costs nobody the list, and the next list tries again. */
  function addLinks(project: string, threads: readonly HubThread[]): void {
    try {
      items.link(project, threads);
    } catch (error) {
      log("hub-item-links-not-saved", { code: codeOf(error) });
    }
  }

  /** Two windows that ask the same at once share one read. */
  async function ask<Answer>(shared: Map<string, Shared<Answer>>, key: string, work: (signal: AbortSignal) => Promise<Answer>) {
    if (!actionsAreOn(data.home)) return { state: "off" as const };
    const answer = await (shared.get(key) ?? start(shared, key, work)).answer;
    // The person may have turned the switch off meanwhile.
    return actionsAreOn(data.home) ? answer : { state: "off" as const };
  }

  function start<Answer>(shared: Map<string, Shared<Answer>>, key: string, work: (signal: AbortSignal) => Promise<Answer>): Shared<Answer> {
    const { promise, resolve } = Promise.withResolvers<Answer | { state: Unread }>();
    const own: Shared<Answer> = { answer: promise, giveUp: () => { resolve({ state: "off" }); } };
    const ended = work(AbortSignal.any([current.signal, AbortSignal.timeout(READ_DEADLINE)]))
      .catch((error: unknown) => ({ state: error instanceof T3Unavailable ? error.reason : "unreadable" as const }))
      .then((answer) => {
        running.delete(ended);
        // A read that was given up can end after a newer one took its place.
        if (shared.get(key) === own) shared.delete(key);
        resolve(answer);
      });
    running.add(ended);
    shared.set(key, own);
    return own;
  }

  const routes: Route[] = [
    route({
      method: "GET", path: THREADS_PATH, body: noBody,
      handle: ({ request }) => {
        const { project } = queryOf(threadsQuerySchema, request.query);
        const folder = folderOf(project);
        return ask(lists, project, async (signal) => {
          const before = starts.started(project);
          const listed = await listProject(cli, folder, signal);
          // Nothing is written once the switch is off or the server stops.
          if (!signal.aborted && actionsAreOn(data.home)) addLinks(project, listed.map(({ thread }) => thread));
          return starts.mark(project, shownThreads(listed), listed, before);
        });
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
          const { messages, waiting, seen } = await lastMessages(cli, listed, signal);
          // The page never gets a code, also not back from the thread that the server sent it to.
          return { state: "read", messages: messages.map(({ from, text }) => ({ from, text: codes.hide(text) })), waiting: shownWaiting(listed, waiting), seen };
        });
      },
    }),
    route({
      method: "POST", path: `${THREADS_PATH}/starts/look`, body: lookRequestSchema,
      handle: ({ body }) => {
        const folder = folderOf(body.project);
        const settled = starts.settled(body);
        if (settled !== null) return settled;
        // A second press while T3 is asked shares the first one's read.
        return ask(looks, `${body.project}/${body.press}/${body.thread ?? ""}`, async (signal): Promise<LookAnswer> => {
          const listed = await listProject(cli, folder, signal);
          // Nothing is written once the switch is off or the server stops.
          return signal.aborted || !actionsAreOn(data.home) ? { state: "off" } : starts.found(body, listed);
        });
      },
    }),
    route({
      method: "PUT", path: `${THREADS_PATH}/switch`, body: threadsSwitchSchema,
      handle: ({ body }) => {
        turnActions(data.home, body.isOn);
        if (!body.isOn) {
          giveUpReads();
          starts.giveUp("off");
          replies.giveUp("off");
        }
        log(body.isOn ? "t3-actions-on" : "t3-actions-off");
        return body;
      },
    }),
    ...starts.routes, ...replies.routes,
  ];
  if (invented !== null) {
    routes.push(
      route({ method: "GET", path: `${THREADS_PATH}/demo`, body: noBody, handle: () => ({ t3: invented.behavior }) }),
      route({
        method: "PUT", path: `${THREADS_PATH}/demo`, body: demoT3Schema,
        handle: ({ body }) => {
          invented.behave(body.t3);
          return body;
        },
      }),
    );
  }
  return { routes };
}

export { forgetCodes, type Sent, sentWith } from "./codes.ts";
export { forgetStarts } from "./records.ts";
