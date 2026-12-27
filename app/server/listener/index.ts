import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";

import { pairRequest } from "../../shared/server.ts";
import { isTailnetAddress, proofRequestSchema, signInRequestSchema } from "../../shared/sign-in.ts";
import { readBuildInfo } from "../build-info/index.ts";
import { type DataCore, openDataCore, openDemoCore } from "../data/index.ts";
import { clearDemoHome, isDemoHome, readReceiverDemo, removeDemoHome } from "../demo-home/index.ts";
import { type Network, openDevices, Pairing, type PhoneListener } from "../devices/index.ts";
import { EXIT_CODES } from "../ending/index.ts";
import { openEvents } from "../events/index.ts";
import { addChecks, addRoutes, type Area, type AreaContext, emptyBody, hasForwardedHeaders, noBody, type OpenArea, Problem, type Route, route, routeWithoutSession, refuseUnreadable, type StopCode } from "../http/index.ts";
import { Identity, openIdentity, randomText } from "../identity/index.ts";
import { openHubItems } from "../hub-items/index.ts";
import { openInbox } from "../inbox/index.ts";
import { readRecord, receiverConfigured, takeLock, writeRecord } from "../instance/index.ts";
import { codeOf, type Log, noLog, openLog } from "../log/index.ts";
import type { LoginEntry } from "../login/index.ts";
import { demoChecks, demoCheckSummaries } from "../../demo/index.ts";
import { CHECKS_PATH, checkSelection, checkSummaries, checkView } from "../../shared/checks.ts";
import { openMachines, resetOutstanding } from "../machines/index.ts";
import { addPages } from "../pages/index.ts";
import { openPlanText } from "../plan-text/index.ts";
import { HOST, listenOnFreePort } from "../port/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { openQuota } from "../quota/index.ts";
import { PcSessions } from "../sessions/index.ts";
import { openSettings } from "../settings/index.ts";
import { openStartup } from "../startup/index.ts";
import { CleanStop } from "../stop/index.ts";
import type { T3Cli } from "../t3-sync/index.ts";
import { openThreads } from "../t3-threads/index.ts";
import { addReceiverDemo } from "./demo.ts";

const BODY_LIMIT = 64 * 1024;
const REQUEST_DEADLINE = 30_000;
/** Each later slice fills the module of its own area, and none of them edits this list. */
const AREAS: readonly OpenArea[] = [openQuota, openInbox, openPlanText, openSettings, openStartup, openHubItems];

interface Parts extends AreaContext {
  /** The folder that holds the built files. */
  folder: string;
  identity: Identity;
  sessions: PcSessions;
  /** Names this run of the server. A page that meets another one starts over. */
  run: string;
  control: string;
  /** The device listener has a separate origin, its own sessions and only shared routes. */
  listener: "pc" | "phone" | "receiver-admin";
  network?: Network;
  /** What asks the local T3 Code for the Hub. Only a test gives one. */
  t3?: T3Cli;
}

type RouteParts = AreaContext & Pick<Parts, "identity" | "sessions" | "run" | "network" | "t3">;
type Info = Pick<ReturnType<typeof readBuildInfo>, "build" | "version" | "ready">;

type Options = Partial<Omit<Parts, "listener">> & Pick<Parts, "data"> & (
  { listener?: "pc" } | { listener: "phone"; phone: PhoneListener } |
  { listener: "receiver-admin"; routes: readonly Route[]; adminSessions: Pick<PcSessions, "find"> }
);

/** Both listeners share the live services. The phone has its own address, sessions and route list. */
export function createServer(changes: Options): FastifyInstance {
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
  const phone = changes.listener === "phone" ? changes.phone : undefined;
  if (changes.listener === "phone" && (!phone || (!phone.owner && !phone.receiver) || !phone.origin.startsWith("https://") || !(phone.paired instanceof Pairing))) throw new Error("Incomplete device listener.");
  const info = readBuildInfo(parts.folder);
  let known: string | null = null;
  // Kept, because requests still arrive on open connections after the port closed.
  const address = (): string | null => {
    if (phone) return phone.origin;
    const [listening] = server.addresses();
    return known ??= typeof listening === "object" ? `http://${HOST}:${String(listening.port)}` : null;
  };
  const admin = changes.listener === "receiver-admin";
  const receiverDemo = !phone && !admin && parts.data.isDemo ? parts.data.receiverDemo : undefined;
  const tailnet = !phone && !admin && receiverDemo === undefined;
  const server: FastifyInstance = Fastify({
    logger: false,
    bodyLimit: BODY_LIMIT,
    requestTimeout: REQUEST_DEADLINE,
    exposeHeadRoutes: false,
    // Fastify's own answer during a stop would skip the checks.
    return503OnClosing: false,
    frameworkErrors: (error, request, reply) => { refuseUnreadable(error, request, reply, { address, log: parts.log, tailnet }); },
  });
  const page = addPages(server, parts.folder, info, receiverDemo !== undefined ? "receiver-demo"
    : admin ? "receiver-admin" : phone?.receiver ? "receiver" : parts.listener === "phone" ? "phone" : "pc");
  const sendPage: Parameters<typeof addChecks>[1]["sendPage"] = admin ? (_request, reply) => reply.code(404).send() : page;
  const demoSessions = { find: (token: string) => {
    const session = parts.sessions.find(token);
    return typeof session === "string" ? session : { ...session, audience: "phone" as const, device: "Demo viewer", deviceId: "demo-viewer" };
  } };
  addChecks(server, { address, tailnet, ...(phone ? { phone } : {}), sessions: receiverDemo !== undefined ? demoSessions
    : admin ? changes.adminSessions : phone?.paired ?? parts.sessions,
    control: parts.control, stopping: () => parts.stop.stopping, sendPage, log: parts.log });
  if (phone) {
    const shared = phone.routes.filter(({ audience, path, access }) => audience === "pc-and-phone" && path !== "/api/proof" && access === "session");
    const senders = phone.routes.filter(({ audience, access }) => audience === "machine-sender" && access === "machine-proof");
    addRoutes(server, [...shared, ...senders, proof(parts, address), routeWithoutSession({
      method: "POST", path: "/api/pair", access: "open", audience: "pc-and-phone", body: pairRequest,
      handle: ({ body }) => ({ token: phone.paired.pair(body.code, body.name), publicKey: parts.identity.publicKey }),
    })]);
  } else if (changes.listener === "receiver-admin") {
    addRoutes(server, [proof(parts, address), ...changes.routes]);
  } else if (receiverDemo !== undefined) {
    addReceiverDemo(server, receiverDemo, { ...parts, build: info.build });
    addRoutes(server, signIn(parts, address, info, false).routes);
  } else {
    addRoutes(server, routesOf(parts, address, info));
  }
  return server;
}

/** Every route of the server. The audience of each one says which listeners may have it. */
export function routesOf(parts: RouteParts, address: () => string | null, info: Info): Route[] {
  const areas = AREAS.map((open) => open(parts));
  const routes = [signIn(parts, address, info), openEvents({ ...parts, build: info.build }), openThreads(parts, parts.t3), ...areas].flatMap((area) => area.routes);
  const devices = openDevices({
    ...parts,
    listen: (options) => createServer({ ...parts, folder: parts.process.built, listener: "phone", phone: { ...options, routes } }),
  });
  routes.push(...devices.routes);
  const machines = openMachines(parts, devices.address);
  routes.push(...machines.senderRoutes, route({
    method: "POST", path: CHECKS_PATH, body: checkSelection, audience: "pc-and-phone",
    handle: ({ body }) => checkView.parse(parts.data.isDemo ? demoChecks(body.project, body.ref, parts.data.now())
      : machines.sender?.checks.view(body.project, body.ref) ?? null),
  }), route({
    method: "GET", path: CHECKS_PATH, body: noBody, audience: "pc-and-phone",
    handle: ({ session }) => checkSummaries.parse(parts.data.isDemo
      ? demoCheckSummaries(parts.data.sections.list(session.audience), parts.data.now()) : machines.sender?.checks.summaries() ?? []),
  }));
  return [...routes.filter(route => route.audience !== "machine-sender"), ...machines.localRoutes];
}

/** Proof, sign-in and sign-out for the page, and what Upshot's commands ask of a running server. */
function proof({ identity, run }: RouteParts, address: () => string | null, tailnet = false): Route {
  return routeWithoutSession({
    method: "POST", path: "/api/proof", access: "open", audience: "pc-and-phone",
    body: proofRequestSchema.extend({ address: (tailnet ? z.string() : z.never()).optional() }),
    handle: ({ body, request }) => {
      const own = address() ?? "";
      const target = body.address;
      const host = request.headers.host ?? "";
      const isLoopback = own === `http://${host}`;
      const forwardedHost = isLoopback ? request.headers["x-forwarded-host"] : host;
      if (tailnet && (target === undefined ? !isLoopback || hasForwardedHeaders(request)
        : !isTailnetAddress(target, own) || (forwardedHost !== undefined && target !== `https://${String(forwardedHost)}`))) {
        throw new Problem(403, "proof-address", "The dashboard cannot prove that address.");
      }
      return { run, signature: identity.prove(target ?? own, run, body.challenge) };
    },
  });
}

function signIn(parts: RouteParts, address: () => string | null, { build, version, ready }: Info, tailnet = true): Area {
  const { identity, sessions, log, process: { launched } } = parts;
  return {
    routes: [
      proof(parts, address, tailnet),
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
        method: "POST", path: "/api/sign-out", audience: "pc-and-phone", body: emptyBody,
        handle: ({ session }) => {
          session.signOut();
          return {};
        },
      }),
      routeWithoutSession({
        method: "GET", path: "/api/command/status", access: "command", body: noBody,
        handle: () => ({ build, version, ready, launched }),
      }),
      ...parts.data.sync ? [routeWithoutSession({
        method: "POST", path: "/api/command/t3-sync", access: "command", body: emptyBody,
        handle: () => parts.data.sync?.status(),
      })] : [],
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
  network?: Network;
  t3?: T3Cli;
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
    if (receiverConfigured(folder)) throw new Error("This home is configured for the private receiver.");
    if (resetOutstanding(folder)) throw new Error("Finish the offline machine sharing reset before restarting.");
    const saved = readRecord(folder)?.port ?? null;
    const [run, control] = [randomUUID(), randomText()];
    const { build, version } = readBuildInfo(built);
    const isDemo = isDemoHome(home);
    if (isDemo) clearDemoHome(home);
    const about = { home, build, version, runId: run };
    const receiverDemo = isDemo ? readReceiverDemo(home) : undefined;
    data = isDemo ? openDemoCore({ ...about, ...(receiverDemo === undefined ? {} : { receiverDemo }) })
      : openDataCore({ ...about, workerFile: options.workerFile ?? join(built, "worker.mjs"), now });
    stop.add("database", data.close);
    const stopped = Promise.withResolvers<StopCode>();
    let stopping: Promise<void> | undefined;
    const server = createServer({
      ...(options.network ? { network: options.network } : {}), ...(options.t3 ? { t3: options.t3 } : {}), folder: built, data, identity: openIdentity(folder), sessions: new PcSessions(now), run, control, log, stop, now: data.now,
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
