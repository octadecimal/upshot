import { z } from "zod";

import { COMPANION_POSITION_PREFIX } from "../../shared/companion-changes.ts";
import { receiverHeartbeat, receiverSessionPath, receiverSignIn, receiverTicketPath } from "../../shared/receiver-admin.ts";
import { type StreamEvent, streamEventSchema } from "../../shared/sections.ts";
import { problemSchema, proofSchema, proofText, randomTextSchema, SERVER_STOPPING, SIGNED_OUT, signInSchema, TICKET_NAME } from "../../shared/sign-in.ts";
import { PAGE } from "../page/index.ts";

/** Everything that the page saves starts with this, so that a sign-out can delete all of it. */
const SAVED = "upshot.";
const SIGN_IN = `${SAVED}sign-in`;
/** Written for a moment at a sign-out, because the other tabs cannot tell it from a server that restarted. */
const SIGN_OUT = `${SAVED}sign-out`;
const DEADLINE = 10_000;

/** Why a request gave no result. `unreadable` means that the answer has a form that this page does not know. */
export type Reason = "sign-in-needed" | "signed-out" | "different-server" | "unverified" | "unreachable" | "unreadable" | "refused";

export class ConnectionProblem extends Error {
  readonly reason: Reason;
  /** The server's code for a refusal that the screen itself handles. */
  readonly code: string;

  constructor(reason: Reason, code: string = reason, message = "The dashboard's server could not be used.") {
    super(message);
    this.reason = reason;
    this.code = code;
  }
}

/** What the server's routes take. */
export type Method = "GET" | "POST" | "PUT";
type SignIn = z.infer<typeof signInSchema>;

/** Takes the ticket out of the address at once, so that it is in no bookmark, history entry or copied link. */
export function takeTicket(): string | null {
  const ticket = new URLSearchParams(location.hash.slice(1)).get(TICKET_NAME);
  if (ticket === null) return null;
  history.replaceState(null, "", location.pathname + location.search);
  return randomTextSchema.safeParse(ticket).data ?? null;
}

/** Trades a ticket for the token that this browser keeps. The command proved the server just before it opened the page. */
export async function signIn(ticket: string): Promise<void> {
  const answer = signInSchema.parse(await readAnswer(await send("POST", "/api/sign-in", { body: { ticket }, deadline: AbortSignal.timeout(DEADLINE) })));
  keepSignIn(answer);
}

/** Pairing is the phone's sign-in. Only the signed-in requests that follow it carry a bearer token. */
export async function pairPhone(code: string, name: string): Promise<void> {
  const response = await send("POST", "/api/pair", { body: { code, name }, deadline: AbortSignal.timeout(DEADLINE) });
  if (response.status === 404) throw new ConnectionProblem("refused", "not-found");
  const answer = signInSchema.parse(await readAnswer(response));
  forgetCompanionPositions();
  keepSignIn(answer);
}

export function isSignedIn(): boolean {
  return savedSignIn() !== null;
}

/** Calls back when another tab of this browser signs in or out. */
export function onSignInChange(changed: () => void): () => void {
  const listen = (event: StorageEvent) => { if (event.key === SIGN_IN || event.key === null) changed(); };
  addEventListener("storage", listen);
  return () => { removeEventListener("storage", listen); };
}

/** Calls back when another tab of this browser signs out, and not when only the server restarted. */
export function onSignOut(signedOut: () => void): void {
  addEventListener("storage", ({ key, newValue }) => { if (key === SIGN_OUT && newValue !== null) signedOut(); });
}

/** Ends the session on the server when it can be reached, and deletes what this browser saved either way. */
export async function signOut(): Promise<void> {
  try {
    await ask("POST", "/api/sign-out", z.object({}), {});
  } catch {
    // The token is gone from this browser below. Nobody else has it, and it ends with the server.
  }
  deleteSaved();
}

let tellTrouble: (reason: Reason) => void = () => undefined;

/** Calls back when a request found that something is wrong with the connection. The live data then shows it. */
export function onTrouble(listener: typeof tellTrouble): void {
  tellTrouble = listener;
}

/**
 * Asks the server something. Trouble with the connection shows on the page by itself, so a screen only says what
 * became of its own request. A `refused` problem is for the screen: it has the server's code and words.
 */
export async function ask<Result>(method: Method, path: `/api/${string}`, schema: z.ZodType<Result>, body?: object, signal?: AbortSignal,
  report: "connection" | "optional" = "connection", accept?: string): Promise<Result> {
  try {
    const timeout = AbortSignal.timeout(DEADLINE);
    const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const answer = schema.safeParse(await readAnswer(await request(method, path, { body, deadline, accept })));
    if (!answer.success) throw new ConnectionProblem("unreadable");
    return answer.data;
  } catch (error) {
    if (!signal?.aborted && error instanceof ConnectionProblem && error.reason !== "refused" &&
      (report === "connection" || error.reason === "different-server" || error.reason === "signed-out" || error.reason === "sign-in-needed")) {
      tellTrouble(error.reason);
    }
    throw error;
  }
}

/** The server's event stream. It ends when the server closes it or `leaving` is aborted. */
export async function* events(leaving: AbortSignal, accept?: string): AsyncGenerator<StreamEvent> {
  // The deadline is for the answer. The stream itself stays open.
  const opening = new AbortController();
  const timer = setTimeout(() => { opening.abort(); }, DEADLINE);
  const response = await request("GET", "/api/events", { deadline: AbortSignal.any([leaving, opening.signal]), accept }).finally(() => { clearTimeout(timer); });
  if (!response.ok || response.body === null) {
    await readAnswer(response);
    throw new ConnectionProblem("unreadable");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read().catch(() => { throw new ConnectionProblem("unreachable"); });
      if (done) return;
      const parts = (text + decoder.decode(value, { stream: true })).split("\n\n");
      text = parts.pop() ?? "";
      for (const part of parts) yield readEvent(part);
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

function readEvent(text: string): StreamEvent {
  try {
    const value: unknown = JSON.parse(text.replace(/^data: /, ""));
    return streamEventSchema.parse(value);
  } catch {
    throw new ConnectionProblem("unreadable");
  }
}

interface Options {
  deadline: AbortSignal;
  body?: object | undefined;
  accept?: string | undefined;
  token?: string;
}

/**
 * Sends a request of the person who is signed in. Before the token or any text leaves the page, the server proves
 * each time that it is the one the person signed in to: another program may have taken its port since the last request.
 */
async function request(method: Method, path: string, options: Options): Promise<Response> {
  const saved = savedSignIn();
  if (saved === null) throw new ConnectionProblem("sign-in-needed");
  await prove(saved, options.deadline);
  const response = await send(method, path, { ...options, token: saved.token });
  if (response.status !== 401) return response;
  const code = problemSchema.safeParse(await response.json().catch(() => null)).data?.error.code;
  if (code === SIGNED_OUT) {
    // Another tab or the command may have signed in again since this request started.
    if (savedSignIn()?.token === saved.token) deleteSaved();
    throw new ConnectionProblem("signed-out");
  }
  if (savedSignIn()?.token === saved.token) {
    localStorage.removeItem(SIGN_IN);
    forgetCompanionPositions();
  }
  throw new ConnectionProblem("sign-in-needed");
}

function savedSignIn(): SignIn | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SIGN_IN) ?? "null");
    return signInSchema.safeParse(saved).data ?? null;
  } catch {
    return null;
  }
}

function keepSignIn(answer: SignIn): void {
  localStorage.setItem(SIGN_IN, JSON.stringify(answer));
  removeEventListener("storage", removeLateSave);
}

function forgetCompanionPositions() {
  for (const name of Object.keys(localStorage)) if (name.startsWith(COMPANION_POSITION_PREFIX)) localStorage.removeItem(name);
}

function deleteSaved(): void {
  addEventListener("storage", removeLateSave);
  localStorage.removeItem(SIGN_IN);
  for (const name of Object.keys(localStorage)) if (name.startsWith(SAVED)) localStorage.removeItem(name);
  localStorage.setItem(SIGN_OUT, "now");
  localStorage.removeItem(SIGN_OUT);
}

/** Another tab can finish a write that began before it saw the sign-out. */
function removeLateSave(event: StorageEvent): void {
  const { key, newValue, storageArea } = event;
  if (storageArea !== localStorage || key === null || newValue === null || !key.startsWith(SAVED)) return;
  if (isSignedIn()) {
    removeEventListener("storage", removeLateSave);
  } else if (key !== SIGN_IN) {
    localStorage.removeItem(key);
  }
}

async function prove({ publicKey }: SignIn, deadline: AbortSignal, run?: string): Promise<void> {
  const challenge = toText(crypto.getRandomValues(new Uint8Array(32)));
  const address = PAGE.supportsTailnet && location.hostname !== "127.0.0.1" ? location.origin : undefined;
  const response = await send("POST", "/api/proof", { body: { challenge, address }, deadline });
  if ([502, 503, 504].includes(response.status)) throw new ConnectionProblem("unreachable");
  if (!response.ok) throw new ConnectionProblem("unverified");
  const answer = proofSchema.safeParse(await readJson(response));
  if (!answer.success) throw new ConnectionProblem("unverified");
  const text = new TextEncoder().encode(proofText(location.origin, answer.data.run, challenge));
  const algorithm = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" };
  let proven: boolean;
  try {
    const signature = toBytes(answer.data.signature);
    // The server writes the two 32-byte P-256 signature values in IEEE P1363 form.
    if (signature.length !== 64) throw new ConnectionProblem("unverified");
    const key = await crypto.subtle.importKey("spki", toBytes(publicKey), algorithm, false, ["verify"]);
    proven = await crypto.subtle.verify(algorithm, key, signature, text);
  } catch {
    throw new ConnectionProblem("unverified");
  }
  if (!proven || (run !== undefined && run !== answer.data.run)) throw new ConnectionProblem("different-server");
}

export interface ReceiverAdminConnection {
  ask<Result>(method: "GET" | "POST", path: `/api/${string}`, schema: z.ZodType<Result>, body?: object): Promise<Result>;
  signOut(): Promise<void>;
}

/** Initial ticket entry trusts the verified SSH forward. Later requests prove the same receiver run first. */
export async function enterReceiverAdmin(ticket: string, leave: AbortController): Promise<{
  connection: ReceiverAdminConnection; lost: Promise<void>;
}> {
  const startup = AbortSignal.any([leave.signal, AbortSignal.timeout(DEADLINE)]);
  const auth = receiverSignIn.safeParse(await readAnswer(await send("POST", receiverTicketPath, { body: { ticket }, deadline: startup })));
  if (!auth.success) throw new ConnectionProblem("unreadable");
  const { token, run } = auth.data;
  const connected = async (method: "GET" | "POST", path: string, deadline: AbortSignal, body?: object) => {
    await prove(auth.data, deadline, run);
    deadline.throwIfAborted();
    return send(method, path, { body, token, deadline });
  };
  // Keep the stream attached to the page's lifetime, with a separate timeout for each heartbeat.
  let timer = setTimeout(() => { leave.abort(); }, DEADLINE);
  try {
    await prove(auth.data, startup, run);
    const response = await send("GET", receiverSessionPath, { token, deadline: leave.signal });
    if (!response.ok) await readAnswer(response);
    const reader = response.body?.getReader();
    if (!reader || (await reader.read()).done) throw new ConnectionProblem("unreachable");
    clearTimeout(timer);
    const watch = async () => {
      try {
        for (;;) {
          timer = setTimeout(() => { leave.abort(); }, receiverHeartbeat * 3);
          const { done } = await reader.read();
          clearTimeout(timer);
          if (done) return;
        }
      } catch {
        // The forward or page closed during a read.
      } finally {
        clearTimeout(timer);
        leave.abort();
      }
    };
    const lost = watch();
    const ask: ReceiverAdminConnection["ask"] = async (method, path, schema, body) => {
      const deadline = AbortSignal.any([leave.signal, AbortSignal.timeout(DEADLINE)]);
      try {
        const response = await connected(method, path, deadline, body);
        if (response.status === 401) throw new ConnectionProblem("sign-in-needed");
        const result = schema.safeParse(await readAnswer(response));
        if (!result.success) throw new ConnectionProblem("unreadable");
        return result.data;
      } catch (error) {
        if (!(error instanceof ConnectionProblem) || error.reason !== "refused") leave.abort();
        throw error;
      }
    };
    return {
      connection: { ask, async signOut() {
        try { await connected("POST", "/api/sign-out", AbortSignal.timeout(DEADLINE), {}); }
        finally { leave.abort(); }
      } },
      lost,
    };
  } catch (error) {
    clearTimeout(timer);
    leave.abort();
    throw error;
  }
}

async function send(method: Method, path: string, { body, token, deadline, accept }: Options): Promise<Response> {
  try {
    return await fetch(path, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
        ...(accept === undefined ? {} : { accept }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store", credentials: "omit", redirect: "error", signal: deadline,
    });
  } catch {
    throw new ConnectionProblem("unreachable");
  }
}

/** The body of an answer, or the server's reason for refusing. */
async function readAnswer(response: Response): Promise<unknown> {
  const body = await readJson(response);
  if (response.ok) return body;
  const problem = problemSchema.safeParse(body).data?.error;
  if (response.status === 503 && isStopping(problem)) throw new ConnectionProblem("unreachable");
  throw new ConnectionProblem("refused", problem?.code, problem?.message);
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => { throw new ConnectionProblem("unreachable"); });
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A server that is stopping refuses everything. Any other 503 says why the PC could not save something, such as a full disk. */
function isStopping(problem: { code: string } | undefined): boolean {
  return problem === undefined || problem.code === SERVER_STOPPING;
}

function toText(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function toBytes(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (character) => character.charCodeAt(0));
}
