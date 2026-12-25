import { z } from "zod";

import {
  type HubStarts, type HubThreads, pressAnswerSchema, pressQuerySchema, startAnswerSchema, startRemovalSchema, type StartRequest, startRequestSchema,
  THREADS_PATH, titleOf,
} from "../../shared/hub-threads.ts";
import { SERVER_STOPPING } from "../../shared/sign-in.ts";
import { type AreaContext, noBody, Problem, type Route, route } from "../http/index.ts";
import { codeOf } from "../log/index.ts";
import { NotLaunched, T3Unavailable } from "../programs/index.ts";
import { type T3Cli, t3Id } from "../t3-sync/index.ts";
import { queryOf } from "./query.ts";
import { type ListedThread, listProject } from "./reader.ts";
import { type Ended, shownStart, StartRecords } from "./records.ts";
import { actionsAreOn } from "./switch.ts";

/** How long the list just before the launch may take. What it leaves behind needs up to two seconds more to end. */
const CHECK_DEADLINE = 6000;
/** T3 makes a fix's worktree before it answers. */
const LAUNCH_DEADLINE = 60_000;

const startedSchema = z.object({ threadId: t3Id });

interface Options {
  cli: T3Cli;
  /** The folder that T3 knows the project by. It throws when the project is gone. */
  folderOf: (project: string) => string;
}

/** Starts threads, one at a time for each project. No press starts two, and nothing is started again without one. */
export class Starts {
  readonly #context: AreaContext;
  readonly #options: Options;
  readonly #records: StartRecords;
  /** What this server runs now, by press. */
  readonly #running = new Map<string, { project: string; end: AbortController; ended: Promise<void> }>();
  /** Every press that arrived in this run of the server, so that a removed one cannot start again. */
  readonly #arrived = new Set<string>();
  #isStopping = false;

  constructor(context: AreaContext, options: Options) {
    this.#context = context;
    this.#options = options;
    this.#records = new StartRecords(context.data.database);
    this.#tidy();
    context.data.sections.watch(({ name }) => { if (name === "overview") this.#tidy(); });
    context.stop.add("streams", () => this.#stop());
  }

  readonly routes: readonly Route[] = [
    route({
      method: "GET", path: `${THREADS_PATH}/starts`, body: noBody,
      handle: ({ request }) => this.list(queryOf(startRemovalSchema.pick({ project: true }), request.query).project),
    }),
    route({ method: "POST", path: `${THREADS_PATH}/starts`, body: startRequestSchema, handle: ({ body }) => this.start(body) }),
    route({
      method: "GET", path: `${THREADS_PATH}/starts/press`, body: noBody,
      handle: ({ request }) => this.find(queryOf(pressQuerySchema, request.query)),
    }),
    route({
      method: "POST", path: `${THREADS_PATH}/starts/remove`, body: startRemovalSchema,
      handle: ({ body }) => this.remove(body),
    }),
  ];

  list(project: string): HubStarts {
    if (!this.#isOn()) return { state: "off" };
    this.#options.folderOf(project);
    this.#tidy();
    return { state: "read", starts: this.#records.list(project).map(shownStart) };
  }

  /** Accepts a press at once, with its record written. What it starts runs on in the server. */
  start({ project, press, kind, text, replaces }: StartRequest): z.infer<typeof startAnswerSchema> {
    if (!this.#isOn()) return { state: "off" };
    const folder = this.#options.folderOf(project);
    // This request may have begun before the stop did.
    if (this.#isStopping) throw new Problem(503, SERVER_STOPPING, "The dashboard's server is stopping. Nothing was started.");
    this.#tidy();
    const earlier = this.#records.find(press);
    if (earlier !== null) return { state: "accepted", isNew: false, start: shownStart(earlier) };
    if (this.#arrived.has(press)) throw new Problem(409, "press-used", "This was sent before, and its record was removed. Send it again to start another thread.");
    const base = kind === "fix" ? this.#baseOf(project) : null;
    const title = titleOf(text);
    const pressedAt = new Date(this.#context.now()).toISOString();
    const isBusy = [...this.#running.values()].some((one) => one.project === project);
    if (isBusy || !this.#records.begin({ press, project, title, kind, pressedAt, base }, replaces)) {
      throw new Problem(409, "busy", "Another thread is starting in this project. Your text is still here. Try again in a moment.");
    }
    this.#arrived.add(press);
    const end = new AbortController();
    const ended = this.#launch({ start: folder, title, text, ...(base === null ? {} : { worktree: base }) }, project, end.signal)
      .then((result) => { this.#end(press, result); });
    this.#running.set(press, { project, end, ended });
    const record = this.#records.find(press);
    if (record === null) throw new Error("The start has no record.");
    return { state: "accepted", isNew: true, start: shownStart(record) };
  }

  find({ project, press, run }: z.infer<typeof pressQuerySchema>): z.infer<typeof pressAnswerSchema> {
    if (!this.#isOn()) return { state: "off" };
    this.#tidy();
    const record = this.#records.find(press);
    if (record?.project === project) return { state: "known", start: shownStart(record) };
    const server = this.#context.data.sections.get("server");
    const isSameRun = server?.name === "server" && server.data.runId === run;
    return { state: isSameRun && !this.#arrived.has(press) ? "never" : "forgotten" };
  }

  remove({ project, press }: z.infer<typeof startRemovalSchema>): HubStarts {
    if (!this.#isOn()) return { state: "off" };
    this.#tidy();
    if (!this.#records.remove(project, press) && this.#records.find(press) !== null) throw new Problem(409, "still-starting", "This thread is still starting.");
    return this.list(project);
  }

  /** Marks the threads that the Hub started, and names the starts whose threads the list leaves out. */
  mark(project: string, shown: Extract<HubThreads, { state: "read" }>, listed: readonly ListedThread[]): HubThreads {
    const started = new Map(this.#records.list(project).flatMap(({ press, kind, thread, environment }) => thread === null ? [] : [[`${String(environment)}/${thread}`, { press, kind }] as const]));
    const byKey = new Map(listed.flatMap(({ id, environmentId, thread }) => {
      const start = started.get(`${environmentId}/${id}`);
      return start === undefined ? [] : [[thread.key, start] as const];
    }));
    const threads = shown.threads.map((thread) => {
      const start = byKey.get(thread.key);
      byKey.delete(thread.key);
      return start === undefined ? thread : { ...thread, start };
    });
    return { ...shown, threads, ...(byKey.size === 0 ? {} : { moreStarts: [...byKey.values()].map(({ press }) => press) }) };
  }

  #isOn(): boolean {
    return actionsAreOn(this.#context.data.home);
  }

  /** The default branch that the Hub verified, which the page shows. */
  #baseOf(project: string): string {
    const hub = this.#context.data.sections.get(`hub:${project}`)?.data;
    if (hub === undefined || !("status" in hub) || hub.status !== "available") {
      throw new Problem(409, "no-base", "A fix needs its own worktree, and the Hub has no verified default branch to start it from. Nothing was started.");
    }
    return hub.branch;
  }

  /** Never fails. Until T3's program is run every failure is certain, and afterwards none is. */
  async #launch(command: Parameters<T3Cli>[0] & { start: string }, project: string, end: AbortSignal): Promise<Ended> {
    try {
      await listProject(this.#options.cli, command.start, AbortSignal.any([end, AbortSignal.timeout(CHECK_DEADLINE)]));
      if (!this.#context.data.isRegistered(project)) throw new Error("The project is gone.");
    } catch (error) {
      return { state: "not-started", reason: error instanceof T3Unavailable ? error.reason : "unreadable" };
    }
    if (end.aborted) return { state: "unclear" };
    if (!this.#isOn()) return { state: "not-started", reason: "off" };
    try {
      const { output, environmentId } = await this.#options.cli(command, AbortSignal.any([end, AbortSignal.timeout(LAUNCH_DEADLINE)]));
      const answer: unknown = JSON.parse(output);
      return { state: "started", thread: startedSchema.parse(answer).threadId, environment: t3Id.parse(environmentId) };
    } catch (error) {
      if (error instanceof T3Unavailable) return { state: "not-started", reason: error.reason };
      return error instanceof NotLaunched ? { state: "not-started", reason: "failed" } : { state: "unclear" };
    }
  }

  #end(press: string, ended: Ended): void {
    this.#running.delete(press);
    try {
      if (this.#records.end(press, ended)) this.#context.log(`hub-start-${ended.state}`);
    } catch (error) {
      // The database is closed or cannot be written. The start counts as unclear from the next look on.
      if (!this.#isStopping) this.#context.log("hub-start-not-saved", { code: codeOf(error) });
    }
  }

  /** Ends what runs. The records say so at once, because a program can take longer to end than the database stays open. */
  async #stop(): Promise<void> {
    this.#isStopping = true;
    const running = [...this.#running];
    for (const [press, { end }] of running) {
      this.#end(press, { state: "unclear" });
      end.abort();
    }
    await Promise.all(running.map(([, { ended }]) => ended));
  }

  /** Settles what nobody runs any more, and forgets the starts of projects that are gone. */
  #tidy(): void {
    if (this.#isStopping) return;
    try {
      this.#records.settle(new Set(this.#running.keys()));
      this.#records.prune((project) => this.#context.data.isRegistered(project));
    } catch (error) {
      // Another program holds the database, or the system cannot say whether a project is registered. The next look tries again.
      this.#context.log("hub-starts-not-tidied", { code: codeOf(error) });
    }
  }
}

