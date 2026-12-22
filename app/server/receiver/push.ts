import { generateKeyPairSync } from "node:crypto";
import { lookup } from "node:dns";
import { request } from "node:https";

import { buildPushPayload } from "@block65/webcrypto-web-push";
import ipaddr from "ipaddr.js";
import { z } from "zod";

import { type Subscription, subscription } from "../../shared/alerts.ts";

export const signingKeys = z.object({ publicKey: z.string(), privateKey: z.string() });
type Keys = z.infer<typeof signingKeys>;

export function generateKeys(): Keys {
  const pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const { x, y, d } = z.object({ x: z.string(), y: z.string(), d: z.string() }).parse(pair.privateKey.export({ format: "jwk" }));
  const raw = Buffer.concat([Buffer.of(4), Buffer.from(x, "base64url"), Buffer.from(y, "base64url")]);
  return { publicKey: raw.toString("base64url"), privateKey: d };
}

export function publicAddress(address: string) {
  return ipaddr.IPv4.isValidFourPartDecimal(address) && ipaddr.parse(address).range() === "unicast";
}

export type PreparePush = (sub: Subscription, keys: Keys, ref: string, signal: AbortSignal) => Promise<() => Promise<number>>;

export function message(sub: Subscription, keys: Keys, ref: string) {
  return buildPushPayload({ data: { ref }, options: { ttl: 45, urgency: "high" } }, sub,
    { ...keys, subject: "https://github.com/octadecimal/upshot" });
}

export const preparePush: PreparePush = async (sub, keys, ref, signal) => {
  const target = new URL(subscription.parse(sub).endpoint);
  const payload = await message(sub, keys, ref);
  // No pooled socket, proxy, redirect handling or second resolution. TLS still verifies the service name.
  return () => new Promise<number>((resolve, reject) => {
    const call = request(target, {
      method: "POST", headers: payload.headers, agent: false, family: 4, rejectUnauthorized: true,
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      lookup(host, _options, done) {
        lookup(host, 4, (error, address) => {
          if (error || !publicAddress(address)) done(new Error("Push service unavailable."), "", 4);
          else done(null, address, 4);
        });
      },
    }, response => {
      resolve(response.statusCode ?? 0);
      response.destroy();
    });
    call.on("error", reject);
    call.end(payload.body);
  });
};
