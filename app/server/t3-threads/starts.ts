import { z } from "zod";

import {
  type HubStarts, type HubThreads, type LookAnswer, type LookRequest, pressAnswerSchema, pressQuerySchema, requestedSlice, startAnswerSchema, startRemovalSchema, type StartRequest,
  startRequestSchema, THREADS_PATH, titleOf,
} from "../../shared/hub-threads.ts";
import { buildableSlice } from "../../shared/hub.ts";
import { isHubSection } from "../../shared/sections.ts";
import { SERVER_STOPPING } from "../../shared/sign-in.ts";
import { type AreaContext, noBody, Problem, type Route, route } from "../http/index.ts";
import { codeOf } from "../log/index.ts";
import { NotLaunched, type StartCommand, T3Unavailable } from "../programs/index.ts";
import { type T3Cli, t3Id } from "../t3-sync/index.ts";
import { type Codes, originOf } from "./codes.ts";
import { isRival, threadsSince } from "./find.ts";
import { queryOf } from "./query.ts";
import { type ListedThread, listProject } from "./reader.ts";
import { type Ended, shownStart, type StartRecord, StartRecords } from "./records.ts";
import { actionsAreOn } from "./switch.ts";

/** How long the list just before the launch may take. What it leaves behind needs up to two seconds more to end. */
const CHECK_DEADLINE = 6000;
/** T3 makes a fix's worktree before it answers. */
const LAUNCH_DEADLINE = 60_000;

const startedSchema = z.object({ threadId: t3Id });

interface Options {
  cli: T3Cli;
  codes: Codes;
  /** The folder that T3 knows the project by. It throws when the project is gone. */
  folderOf: (project: string) => string;
}

/** A request to build a slice, which gets a code once its checks have passed. */
interface Build {
  readonly slice: string;
  readonly press: string;
  readonly pressedAt: string;
}

interface Running {
  readonly project: string;
  readonly end: AbortController;
  isLaunched: boolean;
  ended: Promise<void>;
}

/** Starts threads, one at a time for each project. No press starts two, and nothing is started again without one. */
export class Starts {
  readonly #context: AreaContext;
  readonly #options: Options;
  readonly #records: StartRecords;
  /** What this server runs now, by press. Until `isLaunched` it only checks. */
  readonly #running = new Map<string, Running>();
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
  start({ project, press, run, kind, text, replaces }: StartRequest): z.infer<typeof startAnswerSchema> {
    if (!this.#isOn()) return { state: "off" };
    const folder = this.#options.folderOf(project);
    // This request may have begun before the stop did.
    if (this.#isStopping) throw new Problem(503, SERVER_STOPPING, "The dashboard's server is stopping. Nothing was started.");
    this.#tidy();
    const earlier = this.#records.find(press);
    if (earlier?.project === project) return { state: "accepted", isNew: false, start: shownStart(earlier) };
    if (!this.#isThisRun(run)) {
      throw new Problem(409, "server-restarted", "The dashboard's server restarted since this page last heard from it. Nothing was started. Your text is still here, so try again.");
    }
    if (earlier !== null || this.#arrived.has(press)) throw new Problem(409, "press-used", "This was already sent once, so nothing was started now. Look for its thread in T3 Code, or try again to start another one.");
    const slice = kind === "build" ? this.#sliceOf(project, text) : null;
    if (kind === "build" && slice === null) {
      throw new Problem(409, "not-a-build", "This is not the request to build a slice that the Hub knows as proposed or authorized, so nothing was started. Your text is still here.");
    }
    const base = kind === "fix" || kind === "build" ? this.#baseOf(project) : null;
    const title = titleOf(text);
    const pressedAt = new Date(this.#context.now()).toISOString();
    // What was given up ends by itself, and launches nothing.
    const isBusy = [...this.#running.values()].some((one) => one.project === project && !one.end.signal.aborted);
    if (isBusy || !this.#records.begin({ press, project, title, kind, pressedAt, base }, replaces)) {
      throw new Problem(409, "busy", "Another thread is starting in this project. Your text is still here. Try again in a moment.");
    }
    this.#arrived.add(press);
    const running: Running = { project, end: new AbortController(), isLaunched: false, ended: Promise.resolve() };
    this.#running.set(press, running);
    const build = slice === null ? null : { slice, press, pressedAt };
    running.ended = this.#launch({ start: folder, title, text, ...(base === null ? {} : { worktree: base }) }, running, build).then((result) => {
      this.#running.delete(press);
      this.#end(press, result);
    });
    // What was just written, because a failure from here on must not look as if nothing started.
    return { state: "accepted", isNew: true, start: shownStart({ press, title, kind, pressed_at: pressedAt, state: "starting", reason: null, thread: null }) };
  }

  find({ project, press, run }: z.infer<typeof pressQuerySchema>): z.infer<typeof pressAnswerSchema> {
    if (!this.#isOn()) return { state: "off" };
    this.#tidy();
    const record = this.#records.find(press);
    if (record?.project === project) return { state: "known", start: shownStart(record) };
    return { state: record === null && this.#isThisRun(run) && !this.#arrived.has(press) ? "never" : "forgotten" };
  }

  remove({ project, press }: z.infer<typeof startRemovalSchema>): HubStarts {
    if (!this.#isOn()) return { state: "off" };
    this.#tidy();
    if (!this.#records.remove(project, press) && this.#records.find(press)?.project === project) throw new Problem(409, "still-starting", "This thread is still starting.");
    return this.list(project);
  }

  /** What a look for a start's thread says without asking T3, or null when T3's list has to be read. */
  settled({ project, press }: LookRequest): LookAnswer | null {
    if (!this.#isOn()) return { state: "off" };
    this.#tidy();
    const record = this.#records.find(press);
    if (record?.project !== project) return { state: "gone" };
    return record.state === "unclear" ? null : { state: "record", start: shownStart(record) };
  }

  /**
   * Looks in a list that was just read for the thread of a start that may have started. One that only this start can have made is
   * linked to its record, and so is the one that the person chose among those that fit.
   */
  found(request: LookRequest, listed: readonly ListedThread[]): LookAnswer {
    // The record can have gone or changed while T3 was asked.
    const known = this.settled(request);
    if (known !== null) return known;
    const { press, thread: chosen } = request;
    const record = this.#records.find(press);
    if (record === null) return { state: "gone" };
    const offered = this.#fitting(record, listed);
    const pick = chosen !== undefined ? offered.find(({ thread }) => thread.key === chosen) : offered.length === 1 ? offered[0] : undefined;
    // A thread that the person did not choose is linked only when no other start could have made it.
    const mayBeOf = (other: StartRecord, own: StartRecord) => chosen === undefined && isRival(other, own, pick);
    if (pick !== undefined && this.#records.link(press, pick.id, pick.environmentId, mayBeOf)) {
      this.#context.log("hub-start-found");
      return this.settled(request) ?? { state: "gone" };
    }
    // Nothing was linked. The answer is from the records as they are now.
    const now = this.settled(request);
    if (now !== null) return now;
    const fitting = this.#fitting(record, listed);
    return fitting.length === 0 ? { state: "none" } : { state: "several", matches: fitting.map(({ thread }) => thread) };
  }

  /** The listed threads that could be the start's and that no record has. */
  #fitting(record: StartRecord, listed: readonly ListedThread[]): ListedThread[] {
    const taken = this.#records.threads();
    return threadsSince(record, listed).filter(({ id, environmentId }) => !taken.has(`${environmentId}/${id}`));
  }

  /** The starts that have a thread, by its IDs. */
  started(project: string): Map<string, { press: string; kind: string }> {
    return new Map(this.#records.list(project).flatMap(({ press, kind, thread, environment }) => thread === null ? [] : [[`${String(environment)}/${thread}`, { press, kind }] as const]));
  }

  /**
   * Marks the threads that the Hub started, and names the starts whose threads the page does not get. `before` is what had started
   * when T3 was asked, because the list says nothing about a later one.
   */
  mark(project: string, shown: Extract<HubThreads, { state: "read" }>, listed: readonly ListedThread[], before: ReturnType<Starts["started"]>): HubThreads {
    const started = this.started(project);
    const inList = new Set(listed.map(({ id, environmentId }) => `${environmentId}/${id}`));
    const unlisted = [...before].flatMap(([thread, { press }]) => inList.has(thread) ? [] : [press]);
    const byKey = new Map(listed.flatMap(({ id, environmentId, thread }) => {
      const start = started.get(`${environmentId}/${id}`);
      return start === undefined ? [] : [[thread.key, start] as const];
    }));
    const threads = shown.threads.map((thread) => {
      const start = byKey.get(thread.key);
      byKey.delete(thread.key);
      return start === undefined ? thread : { ...thread, start };
    });
    return { ...shown, threads, ...(byKey.size === 0 ? {} : { moreStarts: [...byKey.values()].map(({ press }) => press) }), ...(unlisted.length === 0 ? {} : { unlisted }) };
  }

  /** Ends for good every start that T3's program was not run for yet. A thread that T3 already has the start of goes on. */
  giveUp(reason: "off" | "stopped"): void {
    for (const [press, { end, isLaunched }] of this.#running) {
      if (isLaunched || end.signal.aborted) continue;
      this.#end(press, { state: "not-started", reason });
      end.abort();
    }
  }

  #isThisRun(run: string): boolean {
    const server = this.#context.data.sections.get("server");
    return server?.name === "server" && server.data.runId === run;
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

  /**
   * The slice that a text asks to build: the text is exactly the one sentence for it, and the Hub's verified commit has it as
   * proposed or authorized, in a plan that is not superseded. Null for any other text, which gets no code.
   */
  #sliceOf(project: string, text: string): string | null {
    const slice = requestedSlice(text);
    const hub = this.#context.data.sections.get(`hub:${project}`);
    if (slice === null || hub === undefined || !isHubSection(hub) || hub.data.status !== "available") return null;
    return buildableSlice(hub.data, slice)?.ref ?? null;
  }

  /** Never fails. Until T3's program is run every failure is certain, and afterwards none is. */
  async #launch(command: StartCommand, running: Running, build: Build | null): Promise<Ended> {
    const { project, end: { signal: end } } = running;
    let repository: string | null = null;
    try {
      await listProject(this.#options.cli, command.start, AbortSignal.any([end, AbortSignal.timeout(CHECK_DEADLINE)]));
      // The demo's folders are invented, so it has no address to read.
      if (build !== null && !this.#context.data.isDemo) repository = await originOf(command.start);
      if (!this.#context.data.isRegistered(project)) throw new Error("The project is gone.");
    } catch (error) {
      return { state: "not-started", reason: error instanceof T3Unavailable ? error.reason : "unreadable" };
    }
    if (end.aborted || !this.#isOn()) return { state: "not-started", reason: "off" };
    // From here to the launch nothing waits, so a code is made only for a press that passed every check, and is recorded before T3
    // gets it.
    let code: ReturnType<Codes["make"]> | null = null;
    if (build !== null) {
      // The plans can have changed while T3 was asked.
      if (this.#sliceOf(project, command.text) !== build.slice) return { state: "not-started", reason: "no-code" };
      try {
        code = this.#options.codes.make({ action: "build", project, repository, folder: command.start, ...build });
      } catch (error) {
        this.#context.log("hub-code-not-saved", { code: codeOf(error) });
        return { state: "not-started", reason: "no-code" };
      }
    }
    running.isLaunched = true;
    try {
      const { output, environmentId } = await this.#options.cli({ ...command, text: command.text + (code?.lines ?? "") }, AbortSignal.any([end, AbortSignal.timeout(LAUNCH_DEADLINE)]));
      const answer: unknown = JSON.parse(output);
      return { state: "started", thread: startedSchema.parse(answer).threadId, environment: t3Id.parse(environmentId) };
    } catch (error) {
      if (!(error instanceof NotLaunched)) return { state: "unclear" };
      // No thread got the code, so nothing can show it.
      this.#forget(code);
      return { state: "not-started", reason: error instanceof T3Unavailable ? error.reason : "failed" };
    }
  }

  #forget(code: ReturnType<Codes["make"]> | null): void {
    try {
      code?.takeBack();
    } catch (error) {
      // Nobody has the code, so its record only stays until it is 30 days old.
      this.#context.log("hub-code-not-removed", { code: codeOf(error) });
    }
  }

  /** Writes how a start ended. The first end counts. */
  #end(press: string, ended: Ended): void {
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
    this.giveUp("stopped");
    for (const [press, { end, isLaunched }] of this.#running) {
      if (!isLaunched) continue;
      this.#end(press, { state: "unclear" });
      end.abort();
    }
    await Promise.all([...this.#running.values()].map(({ ended }) => ended));
  }

  /** Settles what nobody runs any more, and forgets the starts of projects that are gone. */
  #tidy(): void {
    if (this.#isStopping) return;
    try {
      this.#records.settle(new Set(this.#running.keys()));
      this.#records.prune((project) => this.#context.data.isRegistered(project));
      this.#options.codes.tidy(this.#context.now(), (project) => this.#context.data.isRegistered(project));
    } catch (error) {
      // Another program holds the database, or the system cannot say whether a project is registered. The next look tries again.
      this.#context.log("hub-starts-not-tidied", { code: codeOf(error) });
    }
  }
}
