import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

import Fastify, { type FastifyInstance } from "fastify";

import type { Audience } from "../../shared/sections.ts";
import { proofRequestSchema, signInRequestSchema } from "../../shared/sign-in.ts";
import { readBuildInfo } from "../build-info/index.ts";
import { type DataCore, openDataCore, openDemoCore } from "../data/index.ts";
import { clearDemoHome, isDemoHome, removeDemoHome } from "../demo-home/index.ts";
import { openDevices } from "../devices/index.ts";
import { EXIT_CODES } from "../ending/index.ts";
import { openEvents } from "../events/index.ts";
import { addChecks, addRoutes, type Area, type AreaContext, emptyBody, noBody, type OpenArea, Problem, type Route, route, routeWithoutSession, refuseUnreadable, type StopCode } from "../http/index.ts";
import { Identity, openIdentity, randomText } from "../identity/index.ts";
import { openInbox } from "../inbox/index.ts";
import { readRecord, takeLock, writeRecord } from "../instance/index.ts";
import { codeOf, type Log, noLog, openLog } from "../log/index.ts";
import type { LoginEntry } from "../login/index.ts";
import { addPages } from "../pages/index.ts";
import { openPlanText } from "../plan-text/index.ts";
import { HOST, listenOnFreePort } from "../port/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { openQuota } from "../quota/index.ts";
import { PcSessions } from "../sessions/index.ts";
import { openSettings } from "../settings/index.ts";
import { openStartup } from "../startup/index.ts";
import { CleanStop } from "../stop/index.ts";

const BODY_LIMIT = 64 * 1024;
const REQUEST_DEADLINE = 30_000;
/** Each later slice fills the module of its own area, and none of them edits this list. */
const AREAS: readonly OpenArea[] = [openQuota, openInbox, openPlanText, openSettings, openStartup, openDevices];

interface Parts extends AreaContext {
  /** The folder that holds the built files. */
  folder: string;
  identity: Identity;
  sessions: PcSessions;
  /** Names this run of the server. A page that meets another one starts over. */
  run: string;
  control: string;
  /** Which page it gives. Only the page of the device listener installs itself and works while the server is away. */
  listener: Audience;
}

type RouteParts = AreaContext & Pick<Parts, "identity" | "sessions" | "run">;
type Info = Pick<ReturnType<typeof readBuildInfo>, "build" | "version" | "ready">;

/** The PC listener, with its checks ahead of every route. `startServer` is what a command runs. */
export function createServer(changes: Partial<Parts> & Pick<Parts, "data">): FastifyInstance {
  const parts: Parts = {
    folder: import.meta.dirname,
    identity: new Identity(),
    sessions: new PcSessions(),
    run: randomUUID(),
    control: randomText(),
    listener: "pc",
    log: noLog,
    stop: new CleanStop(),
    now: Date.now,
    process: { home: changes.data.home, built: changes.folder ?? import.meta.dirname, launched: false, stop: () => undefined },
    ...changes,
  };
  const info = readBuildInfo(parts.folder);
  let known: string | null = null;
  // Kept, because requests still arrive on open connections after the port closed.
  const address = (): string | null => {
    const [listening] = server.addresses();
    return known ??= typeof listening === "object" ? `http://${HOST}:${String(listening.port)}` : null;
  };
  const server: FastifyInstance = Fastify({
    logger: false,
    bodyLimit: BODY_LIMIT,
    requestTimeout: REQUEST_DEADLINE,
    exposeHeadRoutes: false,
    // Fastify's own answer during a stop would skip the checks.
    return503OnClosing: false,
    frameworkErrors: (error, request, reply) => { refuseUnreadable(error, request, reply, { address, log: parts.log }); },
  });
  const sendPage = addPages(server, parts.folder, info, parts.listener);
  addChecks(server, { address, sessions: parts.sessions, control: parts.control, stopping: () => parts.stop.stopping, sendPage, log: parts.log });
  addRoutes(server, routesOf(parts, address, info));
  return server;
}

/** Every route of the server. The audience of each one says which listeners may have it. */
export function routesOf(parts: RouteParts, address: () => string | null, info: Info): Route[] {
  const areas = AREAS.map((open) => open(parts));
  return [signIn(parts, address, info), openEvents({ ...parts, build: info.build }), ...areas].flatMap(({ routes }) => routes);
}

/** Proof, sign-in and sign-out for the page, and what Upshot's commands ask of a running server. */
function signIn(parts: RouteParts, address: () => string | null, { build, version, ready }: Info): Area {
  const { identity, sessions, run, log, process: { launched } } = parts;
  return {
    routes: [
      routeWithoutSession({
        method: "POST", path: "/api/proof", access: "open", audience: "pc-and-phone", body: proofRequestSchema,
        handle: ({ body }) => ({ run, signature: identity.prove(address() ?? "", run, body.challenge) }),
      }),
      routeWithoutSession({
        method: "POST", path: "/api/sign-in", access: "open", body: signInRequestSchema,
        handle: ({ body }) => {
          const token = sessions.trade(body.ticket);
          if (token === null) throw new Problem(401, "ticket-refused", "This sign-in link was already used, or it is too old.");
          log("signed-in");
          return { token, publicKey: identity.publicKey };
        },
      }),
      route({
        method: "GET", path: "/api/session", body: noBody,
        handle: () => ({ build, version, ready }),
      }),
      route({
        method: "POST", path: "/api/sign-out", body: emptyBody,
        handle: ({ session }) => {
          session.signOut();
          return {};
        },
      }),
      routeWithoutSession({
        method: "GET", path: "/api/command/status", access: "command", body: noBody,
        handle: () => ({ build, version, ready, launched }),
      }),
      routeWithoutSession({
        method: "POST", path: "/api/command/ticket", access: "command", body: emptyBody,
        handle: () => ({ ticket: sessions.createTicket() }),
      }),
      routeWithoutSession({
        method: "POST", path: "/api/command/sign-out", access: "command", body: emptyBody,
        handle: () => ({ ended: sessions.endAll() }),
      }),
      routeWithoutSession({
        method: "POST", path: "/api/command/stop", access: "command", body: emptyBody,
        handle: () => {
          parts.process.stop(EXIT_CODES.stopped);
          return {};
        },
      }),
    ],
  };
}

export interface StartOptions {
  home?: string;
  folder?: string;
  now?: () => number;
  pickPort?: () => number;
  stop?: CleanStop;
  workerFile?: string;
  /** Whether the launcher started this server and starts the next one. */
  launched?: boolean;
  login?: LoginEntry;
}

export interface RunningServer {
  readonly server: FastifyInstance;
  readonly address: string;
  /** Starts a clean stop. Asking again returns the same one. */
  readonly stop: () => Promise<void>;
  /** Resolves once everything is closed and another server may start, with how the process should end. */
  readonly stopped: Promise<StopCode>;
  readonly log: Log;
}

/** Starts this person's one server. `null` means that one already runs, or is still stopping. */
export async function startServer(options: StartOptions = {}): Promise<RunningServer | null> {
  const { home = homedir(), folder: built = import.meta.dirname, now = Date.now, stop = new CleanStop(), launched = false } = options;
  const folder = openPrivateFolder(home, { create: true });
  const log = openLog(folder);
  const release = takeLock(folder);
  if (release === null) {
    log("already-running");
    return null;
  }
  let data: DataCore | undefined;
  try {
    const saved = readRecord(folder)?.port ?? null;
    const [run, control] = [randomUUID(), randomText()];
    const { build, version } = readBuildInfo(built);
    const isDemo = isDemoHome(home);
    if (isDemo) clearDemoHome(home);
    const about = { home, build, version, runId: run };
    data = isDemo ? openDemoCore(about) : openDataCore({ ...about, workerFile: options.workerFile ?? join(built, "worker.mjs"), now });
    stop.add("database", data.close);
    const stopped = Promise.withResolvers<StopCode>();
    let stopping: Promise<void> | undefined;
    const server = createServer({
      folder: built, data, identity: openIdentity(folder), sessions: new PcSessions(now), run, control, log, stop, now: data.now,
      process: { home, built, launched, login: options.login, stop: (code) => { void stopOnce(code); } },
    });
    const port = await listenOnFreePort((candidate) => server.listen({ host: HOST, port: candidate }), saved, options.pickPort);
    const finish = async (code: StopCode) => {
      try {
        await stop.run(server);
        writeRecord(folder, { port, run: null });
        log(code === EXIT_CODES.handedOver ? "handed-over" : "stopped");
      } finally {
        release();
        // The server that takes over runs in the same home folder.
        if (isDemo && code !== EXIT_CODES.handedOver) await removeDemoHome(home);
        stopped.resolve(code);
      }
    };
    const stopOnce = (code: StopCode = EXIT_CODES.stopped) => stopping ??= finish(code);
    writeRecord(folder, { port, run: { id: run, pid: process.pid, control } });
    log(saved !== null && saved !== port ? "started-on-another-port" : "started");
    return { server, address: `http://${HOST}:${String(port)}`, stop: () => stopOnce(), stopped: stopped.promise, log };
  } catch (error) {
    log("start-failed", { code: codeOf(error) });
    await data?.close();
    release();
    throw error;
  }
}
