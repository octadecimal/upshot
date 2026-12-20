import { setTimeout as pause } from "node:timers/promises";

import { z } from "zod";

import { randomText, readIdentity } from "../../server/identity/index.ts";
import { readRecord } from "../../server/instance/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { problemSchema, proofSchema, SERVER_STOPPING, sessionSchema } from "../../shared/sign-in.ts";
import { type Answer, Loopback, loopbackAddress, NoAnswer } from "../loopback/index.ts";

const LOOK_AGAIN = 100;
const STOP_DEADLINE = 6000;

/** What a command learns about a running server. `launched` says that it starts again after a crash. */
export const statusSchema = sessionSchema.extend({ launched: z.boolean() });
export const nothing = z.object({});
type CommandPath = `/api/command/${string}`;

/**
 * This person's server, after it proved itself. Only then may it get the key that commands use, and only over
 * the connection that carried the proof. That connection closes after one request.
 */
export interface Server {
  address: string;
  pid: number;
  get<Result>(path: CommandPath, schema: z.ZodType<Result>): Promise<Result>;
  tell<Result>(path: CommandPath, schema: z.ZodType<Result>, body?: object): Promise<Result>;
}
export type Found = { state: "running"; server: Server } | { state: "stopped" } | { state: "stopping" | "stranger" | "silent"; address: string; pid: number };

/** The server takes no new work, because its stop began. */
class Stopping extends Error {
  constructor() {
    super("The dashboard's server is stopping.");
  }
}

/**
 * Looks for this person's server, and makes whatever is at its address prove that it is the one. A server that
 * stops may close the connection before it answers, so a closed one gets a second look.
 */
export async function findServer(home: string, lookAgain = true): Promise<Found> {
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
  const ask = async <Result>(method: "GET" | "POST", path: CommandPath, schema: z.ZodType<Result>, body: object = {}) => {
    try {
      const answer = await connection.ask(method, path, { authorization: `Upshot-Command ${control}`, ...(method === "POST" ? { body } : {}) });
      if (isStopping(answer)) throw new Stopping();
      if (answer.status !== 200) throw new Error(`The dashboard's server refused ${path} with status ${String(answer.status)}.`);
      const checked = schema.safeParse(answer.body);
      if (!checked.success) throw new Error("The dashboard's server gave an answer that this version of Upshot cannot read.");
      return checked.data;
    } finally {
      connection.close();
    }
  };
  return { state, server: { address, pid, get: (path, schema) => ask("GET", path, schema), tell: (path, schema, body) => ask("POST", path, schema, body) } };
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
export async function unlessStopping<Result>(request: () => Promise<Result>): Promise<Result | null> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof Stopping) return null;
    throw error;
  }
}

/** Asks again until there is a result, or gives null when the deadline passed. */
export async function waitFor<Result>(deadline: number, look: (remaining: number) => Promise<Result | null>): Promise<Result | null> {
  const end = performance.now() + deadline;
  for (;;) {
    const remaining = end - performance.now();
    if (remaining <= 0) return null;
    const result = await look(remaining);
    if (result !== null) return result;
    const left = end - performance.now();
    if (left <= 0) return null;
    await pause(Math.min(LOOK_AGAIN, left));
  }
}

/**
 * Waits until a server has closed everything. The server clears its run from the record last. False means
 * that the time was over first.
 */
export async function hasStopped(home: string): Promise<boolean> {
  return await waitFor(STOP_DEADLINE, () => Promise.resolve(hasRun(home) ? null : true)) !== null;
}

function hasRun(home: string): boolean {
  const folder = openPrivateFolder(home, { create: false });
  return folder !== null && (readRecord(folder)?.run ?? null) !== null;
}

/** Null when the server that proved itself is gone or stopping. The caller then looks again, from the start. */
export async function unlessGone<Result>(request: () => Promise<Result>): Promise<Result | null> {
  try {
    return await unlessStopping(request);
  } catch (error) {
    if (error instanceof NoAnswer) return null;
    throw error;
  }
}

export function noAnswerFrom({ address, pid }: { address: string; pid: number }): string {
  return `Something holds ${address}/ and does not answer. The dashboard's server was process ${String(pid)}. End it if it still runs, then try again.`;
}
