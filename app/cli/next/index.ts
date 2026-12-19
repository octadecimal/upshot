import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

import { z } from "zod";

import { readBuildInfo } from "../../server/build-info/index.ts";
import { randomText, readIdentity } from "../../server/identity/index.ts";
import { EXIT_CODES, readRecord } from "../../server/instance/index.ts";
import { openPrivateFolder, type PrivateFolder } from "../../server/private-folder/index.ts";
import { openBrowser, startServerProcess } from "../../server/programs/index.ts";
import { describeBuild } from "../../shared/build-info.ts";
import { problemSchema, proofSchema, randomTextSchema, SERVER_STOPPING, sessionSchema, TICKET_NAME } from "../../shared/sign-in.ts";
import { type Command, type CommandContext, type CommandResult, failed, succeeded } from "../command/index.ts";
import { type Answer, Loopback, loopbackAddress, NoAnswer } from "../loopback/index.ts";

const START_DEADLINE = 15_000;
const STOP_DEADLINE = 6000;
const LOOK_AGAIN = 100;
/** A server that stops keeps the lock for a moment after its port closed, so a refused start is tried again. */
const START_AGAIN = 1000;

const ticketSchema = z.object({ ticket: randomTextSchema });
const nothing = z.object({});
type CommandPath = `/api/command/${string}`;

/**
 * This person's server, after it proved itself. Only then may it get the key that commands use, and only over
 * the connection that carried the proof. That connection closes after one request.
 */
interface Server {
  address: string;
  pid: number;
  get<Result>(path: CommandPath, schema: z.ZodType<Result>): Promise<Result>;
  tell<Result>(path: CommandPath, schema: z.ZodType<Result>): Promise<Result>;
}
type Found = { state: "running"; server: Server } | { state: "stopped" } | { state: "stopping" | "stranger" | "silent"; address: string; pid: number };

/** The server takes no new work, because its stop began. */
class Stopping extends Error {
  constructor() {
    super("The dashboard's server is stopping.");
  }
}

/** `upshot dashboard next`, `next status`, `next stop` and `next sign-out`. */
export const nextCommand: Command = (args, context) => {
  switch (args.join(" ")) {
    case "": return open(context, openBrowser);
    case "--no-open": return open(context, () => Promise.resolve(false));
    case "status": return status(context);
    case "stop": return stop(context);
    case "sign-out": return signOut(context);
    default: return null;
  }
};

async function open(context: CommandContext, show: typeof openBrowser): Promise<CommandResult> {
  const given = await getTicket(context);
  if (typeof given === "string") return failed(given);
  const link = `${given.address}/#${TICKET_NAME}=${given.ticket}`;
  const opened = await show(link, openPrivateFolder(context.home, { create: true }).emptyFolder());
  const about = `${describeBuild(readBuildInfo(context.folder))} runs at ${given.address}/`;
  return succeeded(opened
    ? `${about}\nIt is open in your browser.`
    : `${about}\nOpen this link within 30 seconds. It works once:\n${link}`);
}

async function status({ home }: CommandContext): Promise<CommandResult> {
  const found = await findServer(home);
  if (found.state !== "running") return notRunning(found);
  const info = await found.server.get("/api/command/status", sessionSchema);
  const preview = info.ready ? "" : ", a preview";
  return succeeded(`Upshot dashboard ${info.version} (build ${info.build}${preview}) runs at ${found.server.address}/ as process ${String(found.server.pid)}.`);
}

async function stop({ home }: CommandContext): Promise<CommandResult> {
  const found = await findServer(home);
  if (found.state !== "running" && found.state !== "stopping") return notRunning(found);
  if (found.state === "running") await unlessStopping(() => found.server.tell("/api/command/stop", nothing));
  const { pid } = found.state === "running" ? found.server : found;
  // The server clears its run from the record last, once everything is closed.
  const stopped = await waitFor(STOP_DEADLINE, () => Promise.resolve(hasRun(home) ? null : true));
  return stopped === null
    ? failed(`The dashboard's server was asked to stop and has not yet. It is process ${String(pid)}.`)
    : succeeded("The dashboard's server stopped. Every sign-in on this PC ended with it.");
}

function hasRun(home: string): boolean {
  const folder = openPrivateFolder(home, { create: false });
  return folder !== null && (readRecord(folder)?.run ?? null) !== null;
}

async function signOut({ home }: CommandContext): Promise<CommandResult> {
  const found = await findServer(home);
  if (found.state !== "running") return notRunning(found);
  const { ended } = await found.server.tell("/api/command/sign-out", z.object({ ended: z.int() }));
  return succeeded(`Signed out of ${String(ended)} browser ${ended === 1 ? "session" : "sessions"}.`);
}

function notRunning(found: Exclude<Found, { state: "running" }>): CommandResult {
  switch (found.state) {
    case "stopped": return succeeded("The dashboard's server is not running.");
    case "stopping": return succeeded("The dashboard's server is stopping. Every sign-in on this PC ends with it.");
    case "stranger": return succeeded(`The dashboard's server is not running. Another program answers at ${found.address}/, so do not use that address.`);
    case "silent": return failed(noAnswerFrom(found));
  }
}

function noAnswerFrom({ address, pid }: { address: string; pid: number }): string {
  return `Something holds ${address}/ and does not answer. The dashboard's server was process ${String(pid)}. End it if it still runs, then try again.`;
}

/**
 * Looks for this person's server, and makes whatever is at its address prove that it is the one. A server that
 * stops may close the connection before it answers, so a closed one gets a second look.
 */
async function findServer(home: string, lookAgain = true): Promise<Found> {
  const folder = openPrivateFolder(home, { create: false });
  const record = folder === null ? null : readRecord(folder);
  const identity = folder === null ? null : readIdentity(folder);
  if (record === null || record.run === null || identity === null) return { state: "stopped" };
  const { port, run: { id, pid, control } } = record;
  const address = loopbackAddress(port);
  const connection = new Loopback(port);
  const state = await proofOf(connection, (run, challenge, signature) => run === id && identity.proves(address, id, challenge, signature));
  if (state !== "running") connection.close();
  if (state === "closed" && lookAgain) {
    await pause(LOOK_AGAIN);
    return findServer(home, false);
  }
  if (state === "stopped") return { state };
  if (state !== "running") return { state: state === "closed" ? "silent" : state, address, pid };
  const ask = async <Result>(method: "GET" | "POST", path: CommandPath, schema: z.ZodType<Result>) => {
    try {
      const answer = await connection.ask(method, path, { authorization: `Upshot-Command ${control}`, ...(method === "POST" ? { body: {} } : {}) });
      if (isStopping(answer)) throw new Stopping();
      if (answer.status !== 200) throw new Error(`The dashboard's server refused ${path} with status ${String(answer.status)}.`);
      const checked = schema.safeParse(answer.body);
      if (!checked.success) throw new Error("The dashboard's server gave an answer that this version of Upshot cannot read.");
      return checked.data;
    } finally {
      connection.close();
    }
  };
  return { state, server: { address, pid, get: (path, schema) => ask("GET", path, schema), tell: (path, schema) => ask("POST", path, schema) } };
}

/** What the program at the other end of a connection is, by its answer to a challenge. */
async function proofOf(connection: Loopback, isProof: (run: string, challenge: string, signature: string) => boolean): Promise<Found["state"] | "closed"> {
  const challenge = randomText();
  try {
    const answer = await connection.ask("POST", "/api/proof", { body: { challenge } });
    if (isStopping(answer)) return "stopping";
    const proof = proofSchema.safeParse(answer.body);
    return proof.success && isProof(proof.data.run, challenge, proof.data.signature) ? "running" : "stranger";
  } catch (error) {
    if (error instanceof NoAnswer) return error.reason === "refused" ? "stopped" : error.reason;
    throw error;
  }
}

function isStopping({ status: code, body }: Answer): boolean {
  return code === 503 && problemSchema.safeParse(body).data?.error.code === SERVER_STOPPING;
}

/** The result of a request, or null when the server began to stop in the same moment. */
async function unlessStopping<Result>(request: () => Promise<Result>): Promise<Result | null> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof Stopping) return null;
    throw error;
  }
}

/**
 * A sign-in ticket from the running server, which is started first when there is none, or a message that says
 * why there is no ticket. Another command may start a server at the same moment, and the one before may still
 * be stopping. Whichever server gets the lock serves every command that waits.
 */
async function getTicket({ home, folder }: CommandContext): Promise<{ address: string; ticket: string } | string> {
  const own = openPrivateFolder(home, { create: true });
  const start = () => ({ at: performance.now(), process: startServerProcess(join(folder, "serve.mjs"), { folder: own.emptyFolder(), home }) });
  let started: ReturnType<typeof start> | null = null;
  const result = await waitFor(START_DEADLINE, async () => {
    const found = await findServer(home);
    if (found.state === "running") {
      const { server } = found;
      const given = await askForTicket(server);
      if (given !== null) return { address: server.address, ticket: given.ticket };
    }
    const code = started?.process.exitCode();
    const refused = code === EXIT_CODES.alreadyRunning;
    if (started === null || (refused && performance.now() - started.at >= START_AGAIN)) started = start();
    else if (code !== undefined && !refused) return notStarted(code, own);
    return null;
  });
  if (result !== null) return result;
  const found = await findServer(home);
  return found.state === "silent" ? noAnswerFrom(found) : notStarted(null, own);
}

/** Null when the server that proved itself is gone or stopping. The caller then looks again, from the start. */
async function askForTicket(server: Server): Promise<z.infer<typeof ticketSchema> | null> {
  try {
    return await unlessStopping(() => server.tell("/api/command/ticket", ticketSchema));
  } catch (error) {
    if (error instanceof NoAnswer) return null;
    throw error;
  }
}

/** Why a server's process ended, by its exit code. */
function notStarted(code: number | null, own: PrivateFolder): string {
  const file = own.file("dashboard.sqlite");
  switch (code) {
    case EXIT_CODES.newer:
      return "The dashboard's data was written by a newer version of Upshot, so this version left it as it is. Update Upshot, then try again.";
    case EXIT_CODES.unreadable:
      return `The dashboard's data file cannot be read: ${file}\nTry again. If that does not help, move it and the files beside it with the same name somewhere else. The dashboard then starts with an empty one.`;
    case EXIT_CODES.unsafe:
      return `The dashboard's data file is not a private file of its own: ${file}\nMove it and the files beside it with the same name somewhere else, then try again.`;
    case null:
    default:
      return `The dashboard's server did not start. Its log is ${own.file("server.log")}`;
  }
}

/** Asks again until there is a result, or gives null when the deadline passed. */
async function waitFor<Result>(deadline: number, look: () => Promise<Result | null>): Promise<Result | null> {
  const end = performance.now() + deadline;
  for (;;) {
    const result = await look();
    if (result !== null) return result;
    if (performance.now() >= end) return null;
    await pause(LOOK_AGAIN);
  }
}
