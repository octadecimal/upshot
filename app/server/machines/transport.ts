import { request } from "node:https";

import { origin, type Path, paths } from "./wire.ts";

export type Transport = (address: string, path: Path, body: unknown, signal: AbortSignal) => Promise<unknown>;

const LIMIT = 64 * 1024;
const TIMEOUT = 5_000;
const endpoints: ReadonlySet<string> = new Set(Object.values(paths));

export function tailnetAddress(address: string): boolean {
  const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(address) ? address.split(".").map(Number) : [];
  const second = ipv4[1];
  return (ipv4[0] === 100 && second !== undefined && second >= 64 && second <= 127 && ipv4.every(part => part <= 255)) ||
    /^fd7a:115c:a1e0:/i.test(address);
}

/** The only outbound machine path. It sends nothing before TLS and the tailnet address are verified. */
export const contact: Transport = (address, path, body, signal) => {
  origin.parse(address);
  if (!endpoints.has(path)) throw new Error("Unknown machine endpoint.");
  const payload = Buffer.from(JSON.stringify(body));
  if (payload.length > LIMIT) throw new Error("Machine request is too large.");
  return new Promise((resolve, reject) => {
    const unavailable = () => reject(new Error("The private receiver did not answer. Check its HTTPS address, Tailscale and machine sharing status."));
    const call = request(new URL(path, address), {
      method: "POST", agent: false, rejectUnauthorized: true,
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]),
      headers: { origin: address, "content-type": "application/json", "content-length": payload.length },
    }, response => {
      if (response.statusCode !== 200) {
        response.destroy();
        unavailable();
        return;
      }
      const chunks: Buffer[] = [];
      let total = 0;
      response.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > LIMIT) {
          response.destroy();
          unavailable();
        } else chunks.push(chunk);
      });
      response.on("end", () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
        catch { unavailable(); }
      });
      response.on("error", unavailable);
      response.on("aborted", unavailable);
    });
    call.on("error", unavailable);
    call.on("socket", socket => {
      socket.once("secureConnect", () => {
        if (socket.remoteAddress && tailnetAddress(socket.remoteAddress)) call.end(payload);
        else call.destroy(new Error("Receiver is outside the tailnet."));
      });
    });
  });
};
