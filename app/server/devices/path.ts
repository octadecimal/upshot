import { request } from "node:https";

import { proofSchema } from "../../shared/sign-in.ts";
import { type Identity, randomText } from "../identity/index.ts";

/** The only outbound request. The origin is made from this PC's certified Tailscale name and the fixed Serve port. */
export function probe(origin: string, marker: string, signal: AbortSignal): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const call = request(new URL("/api/proof", origin), {
      method: "POST", signal, agent: false,
      headers: { origin, "content-type": "application/json", "x-upshot-check": marker },
    }, (response) => {
      let text = "";
      response.on("data", (part: Buffer) => {
        text += part.toString();
        if (text.length > 4096) response.destroy(new Error("Oversized proof."));
      });
      response.once("error", reject);
      response.once("end", () => {
        try {
          const value: unknown = response.statusCode === 200 ? JSON.parse(text) : null;
          resolve(value);
        } catch {
          resolve(null);
        }
      });
    });
    call.once("error", reject);
    call.end(JSON.stringify({ challenge: marker }));
  });
}

/** Record the headers only for our own outstanding challenge, even when the listener rejects the host. */
export class PathCheck {
  #marker: string | undefined;
  #arrived: { host: string; login: string } | undefined;

  observe = (marker: string | undefined, host: string | undefined, login: string | undefined): void => {
    if (marker && marker === this.#marker) this.#arrived = { host: host ?? "(none)", login: login ?? "(none)" };
  };

  async check(send: typeof probe, origin: string, owner: string, identity: Identity, run: string, signal: AbortSignal): Promise<string | null> {
    const marker = randomText();
    this.#marker = marker;
    const response = await send(origin, marker, signal).catch(() => null);
    const arrived = this.#arrived;
    this.#arrived = undefined;
    this.#marker = undefined;
    const host = new URL(origin).host;
    if (arrived?.host !== host || arrived.login !== owner) {
      const actual = arrived ? `host ${arrived.host} and login ${arrived.login}` : "no request";
      return `Expected host ${host} and login ${owner}. Received ${actual}.`;
    }
    const proof = proofSchema.safeParse(response).data;
    return proof?.run === run && identity.proves(origin, run, marker, proof.signature)
      ? null : "Expected this dashboard’s proof. Serve returned a missing or invalid proof.";
  }
}
