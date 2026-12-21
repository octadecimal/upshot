import { request } from "node:https";

import { problemSchema } from "../../shared/sign-in.ts";
import { origin, type Path, paths } from "./wire.ts";

export type Transport = (address: string, path: Path, body: unknown, signal: AbortSignal, ready?: () => boolean) => Promise<unknown>;
export class SummaryEndpointUnavailable extends Error {}
const LIMIT = 64 * 1024;
const TIMEOUT = 5_000;
const endpoints: ReadonlySet<string> = new Set(Object.values(paths));

export function tailnetAddress(address: string): boolean {
  let ipv4 = address;
  if (address.includes(":")) {
    let host: string;
    try { host = new URL("https://[" + address + "]/").hostname.slice(1, -1); } catch { return false; }
    if (host.startsWith("fd7a:115c:a1e0:")) return true;
    const mapped = /^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/.exec(host);
    if (!mapped?.[1] || !mapped[2]) return false;
    const high = Number.parseInt(mapped[1], 16);
    const low = Number.parseInt(mapped[2], 16);
    ipv4 = [high >> 8, high & 255, low >> 8, low & 255].join(".");
  }
  const octets = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(ipv4) ? ipv4.split(".").map(Number) : [];
  const second = octets[1];
  return octets[0] === 100 && second !== undefined && second >= 64 && second <= 127 && octets.every(part => part <= 255);
}

export interface Connection {
  send: (payload: Buffer) => void;
  close: () => void;
}
export interface Events {
  secured: (address: string | undefined) => void;
  status: (code: number | undefined) => void;
  data: (chunk: Buffer) => void;
  end: () => void;
  error: () => void;
}
export type Connect = (url: URL, origin: string, length: number, signal: AbortSignal, events: Events) => Connection;

const https: Connect = (url, origin, length, signal, events) => {
  const call = request(url, {
    method: "POST", agent: false, rejectUnauthorized: true, signal,
    headers: { origin, "content-type": "application/json", "content-length": length },
  }, response => {
    response.on("data", (chunk: Buffer) => { events.data(chunk); });
    response.on("end", events.end);
    response.on("error", events.error);
    response.on("aborted", events.error);
    events.status(response.statusCode);
  });
  call.on("error", events.error);
  call.on("socket", socket => {
    socket.once("secureConnect", () => { events.secured(socket.remoteAddress); });
  });
  return { send: payload => { call.end(payload); }, close: () => { call.destroy(); } };
};

/** Sends nothing before TLS, the tailnet address and the latest local approval are verified. */
export function machineTransport(connect: Connect = https, timeout = TIMEOUT): Transport {
  return async (address, path, body, signal, ready = () => true) => {
    origin.parse(address);
    if (!endpoints.has(path)) throw new Error("Unknown machine endpoint.");
    const payload = Buffer.from(JSON.stringify(body));
    if (payload.length > LIMIT) throw new Error("Machine request is too large.");
    const expires = performance.now() + timeout;
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
    deadline.throwIfAborted();
    let cancel: (() => void) | undefined;
    try {
      return await new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let total = 0;
        let sent = false;
        let ended = false;
        let status: number | undefined;
        const failed = (cause = new Error("The private receiver did not answer. Check its HTTPS address, Tailscale and machine sharing status.")) => {
          if (ended) return;
          ended = true;
          reject(cause);
          connection.close();
        };
        cancel = () => { failed(); };
        deadline.addEventListener("abort", cancel, { once: true });
        const connection = connect(new URL(path, address), address, payload.length, deadline, {
          secured: remote => {
            try {
              deadline.throwIfAborted();
              if (!remote || !tailnetAddress(remote) || !ready() || performance.now() >= expires) { failed(); return; }
              sent = true;
              connection.send(payload);
            } catch { failed(); }
          },
          status: code => {
            if (sent) status = code;
            if (status !== 200 && !(path === paths.summaryHello && status === 401)) {
              failed(sent && path === paths.summaryHello && code === 404 ? new SummaryEndpointUnavailable() : undefined);
            }
          },
          data: chunk => {
            total += chunk.length;
            if (total > LIMIT) failed();
            else if (!ended) chunks.push(chunk);
          },
          end: () => {
            if (ended || deadline.aborted || total > LIMIT) { failed(); return; }
            try {
              const json: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
              if (status !== 200) {
                const problem = problemSchema.safeParse(json);
                failed(status === 401 && problem.success && problem.data.error.code === "sign-in-needed"
                  ? new SummaryEndpointUnavailable() : undefined);
                return;
              }
              ended = true;
              resolve(json);
            }
            catch { failed(); }
          },
          error: () => { failed(); },
        });
      });
    } finally {
      if (cancel) deadline.removeEventListener("abort", cancel);
    }
  };
}

export const contact = machineTransport();
