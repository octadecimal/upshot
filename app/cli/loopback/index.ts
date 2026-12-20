import { Agent, type ClientRequestArgs, request } from "node:http";
import { Duplex } from "node:stream";

const HOST = "127.0.0.1";
const DEADLINE = 3000;
const ANSWER_LIMIT = 64 * 1024;

export interface Answer {
  status: number;
  /** The parsed body, or null when it is not JSON. */
  body: unknown;
}

interface Question {
  body?: object;
  authorization?: string;
}

/** Why there is no answer: nothing listens there, the connection closed first, or the program there stays silent. */
export class NoAnswer extends Error {
  readonly reason: "refused" | "closed" | "silent";

  constructor(reason: NoAnswer["reason"]) {
    super("The dashboard's server did not answer.");
    this.reason = reason;
  }
}

export function loopbackAddress(port: number): string {
  return `http://${HOST}:${String(port)}`;
}

/** Opens one connection and never another, so every request reaches the program that answered the first one. */
class OneConnection extends Agent {
  #opened = false;

  constructor() {
    super({ keepAlive: true, maxSockets: 1 });
  }

  override createConnection(options: ClientRequestArgs, callback?: (error: Error | null, stream: Duplex) => void): Duplex | null | undefined {
    if (this.#opened) {
      callback?.(new Error("The connection is gone."), new Duplex());
      return undefined;
    }
    this.#opened = true;
    return super.createConnection(options, callback);
  }
}

/**
 * One connection to a server on this machine. This is the only way for a command to make a call, and it takes
 * a port and no host, so it cannot leave the machine. What a server proved holds for this connection only:
 * once it is gone, another program may have the port, and every further question gets no answer.
 */
export class Loopback {
  readonly #port: number;
  readonly #agent = new OneConnection();

  constructor(port: number) {
    this.#port = port;
  }

  close(): void {
    this.#agent.destroy();
  }

  /** 3.x accepts only the key in its own stop URL, without a browser Origin. */
  stopLegacy(key: string): Promise<Answer> {
    return this.#send("POST", `/__stop?key=${encodeURIComponent(key)}`, {});
  }

  /** Asks one question and waits for its answer. It follows no redirect. */
  ask(method: "GET" | "POST", path: `/api/${string}`, question: Question = {}): Promise<Answer> {
    return this.#send(method, path, question);
  }

  #send(method: "GET" | "POST", path: string, { body, authorization }: Question): Promise<Answer> {
    const { promise, resolve, reject } = Promise.withResolvers<Answer>();
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const call = request({
      host: HOST, port: this.#port, method, path, agent: this.#agent, signal: AbortSignal.timeout(path === "/api/command/phone" ? 10_000 : DEADLINE),
      headers: {
        ...(path.startsWith("/api/") ? { origin: loopbackAddress(this.#port) } : {}),
        ...(payload === undefined ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(payload) }),
        ...(authorization === undefined ? {} : { authorization }),
      },
    });
    call.once("error", (error) => { reject(new NoAnswer(reasonOf(error))); });
    call.once("response", (response) => {
      const parts: Buffer[] = [];
      let size = 0;
      response.on("data", (part: Buffer) => {
        size += part.length;
        if (size > ANSWER_LIMIT) call.destroy(new Error("The answer is too long."));
        else parts.push(part);
      });
      response.once("error", (error) => { reject(new NoAnswer(reasonOf(error))); });
      response.once("end", () => { resolve({ status: response.statusCode ?? 0, body: parse(Buffer.concat(parts).toString("utf8")) }); });
    });
    call.end(payload);
    return promise;
  }
}

function reasonOf(error: Error): NoAnswer["reason"] {
  const code = "code" in error ? error.code : null;
  if (code === "ECONNREFUSED") return "refused";
  return code === "ECONNRESET" || code === "EPIPE" ? "closed" : "silent";
}

function parse(text: string): unknown {
  try {
    const body: unknown = JSON.parse(text);
    return body;
  } catch {
    return null;
  }
}
