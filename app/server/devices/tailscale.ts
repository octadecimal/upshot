import { request } from "node:https";
import { userInfo } from "node:os";

import { z } from "zod";

import { proofSchema } from "../../shared/sign-in.ts";
import { type Identity, randomText } from "../identity/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { findProgram, runProgram } from "../programs/index.ts";

export interface Network {
  program: (args: readonly string[], signal: AbortSignal) => Promise<string>;
  probe: typeof probe;
  originOf: (dns: string) => string;
}

const PORT = "8443";
const HTTPS = "--https=" + PORT;
const MISSING = "Install Tailscale, then try again.";
const DENIED = "Tailscale denied the request. Check your permissions and try again.";
const INVALID = "Could not read Tailscale status. Check Tailscale and try again.";
const LATE = "Tailscale did not answer in time. Check the connection and try again.";

export class Refused extends Error {}

/** Never resolve a system program for a different home, even if a journey supplies a real search path. */
export function localNetwork(home: string, demo: boolean): Network {
  return {
    probe, originOf: (dns) => `https://${dns}:${PORT}`,
    program: async (args, signal) => {
      if (demo || home !== userInfo().homedir) throw new Refused("Phone access needs your own home folder outside the demo.");
      const found = findProgram("tailscale", process.env["PATH"]);
      if ("problem" in found) throw new Refused(MISSING);
      const folder = openPrivateFolder(home, { create: true }).emptyFolder();
      const env: Record<string, string> = { HOME: home, USERPROFILE: home };
      const result = await runProgram({ command: [...found.command, ...args], folder, env, signal });
      if (result.ended === "not-started") throw new Refused(MISSING);
      if (result.ended === "cut-off") throw new Refused(LATE);
      if (result.code !== 0) throw new Refused(DENIED);
      return result.output;
    },
  };
}

export function change(port: number, on: boolean): string[] {
  return ["serve", "--bg", HTTPS, `http://127.0.0.1:${String(port)}`, ...(on ? [] : ["off"])];
}

export async function call(network: Network, args: string[], signal: AbortSignal): Promise<string> {
  try {
    const result = await network.program(args, signal);
    signal.throwIfAborted();
    return result;
  } catch (error) {
    if (signal.aborted) throw new Refused(LATE);
    if (error instanceof Refused) throw error;
    throw new Refused(args[0] === "status" ? MISSING : DENIED);
  }
}

const dnsName = z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net$/);
export const machine = z.object({ dns: dnsName, owner: z.string().min(1).max(256).regex(/^[^\s,]+$/) });
const status = z.object({
  Self: z.object({ DNSName: z.string(), UserID: z.int(), KeyExpiry: z.unknown().optional(), Expired: z.unknown().optional(), Tags: z.array(z.string()).nullish() }),
  User: z.record(z.string(), z.object({ LoginName: z.string() })).nullish(),
  CertDomains: z.array(z.string()).nullish(),
});
const config = z.strictObject({
  Services: z.record(z.string(), z.unknown()).optional(),
  TCP: z.record(z.string(), z.looseObject({ HTTPS: z.boolean().optional() })).optional(),
  Web: z.record(z.string(), z.looseObject({ Handlers: z.record(z.string(), z.looseObject({ Proxy: z.string().optional() })) })).optional(),
  AllowFunnel: z.record(z.string(), z.boolean()).optional(),
  Foreground: z.record(z.string(), z.unknown()).optional(),
});

function json(text: string): unknown {
  try { return JSON.parse(text); } catch { throw new Refused(INVALID); }
}

export async function inspect(network: Network, signal: AbortSignal, receiver?: { adminPort: number; devicePort: number },
  verifyNode?: (node: z.infer<typeof machine> & { keyExpiry: string | null; keyExpired: boolean }) => void) {
  const raw = json(await call(network, ["status", "--json"], signal));
  if (z.object({ BackendState: z.string() }).parse(raw).BackendState !== "Running") throw new Refused(receiver ? "Sign in to Tailscale on the receiver." : "Sign in to Tailscale on this PC.");
  const { Self, User, CertDomains } = status.parse(raw);
  const owner = User?.[String(Self.UserID)]?.LoginName;
  if (Self.Tags?.length || !owner || Self.UserID === 0) {
    throw new Refused(receiver ? "The receiver is tagged or has no owner. Use an untagged host with your own Tailscale login."
      : "This PC is tagged or has no owner. Use a PC with your own Tailscale login.");
  }
  const dns = Self.DNSName.replace(/\.$/, "");
  if (!dnsName.safeParse(dns).success || !CertDomains?.includes(dns)) throw new Refused(receiver ? "Enable HTTPS names in Tailscale for the receiver." : "Enable HTTPS names in Tailscale for this PC.");
  const account = machine.parse({ dns, owner });
  const keyExpiry = receiver ? z.iso.datetime({ offset: true }).nullish().parse(Self.KeyExpiry) ?? null : null;
  const keyExpired = receiver && (Self.Expired === true || (keyExpiry !== null && Date.parse(keyExpiry) <= Date.now()));
  signal.throwIfAborted();
  verifyNode?.({ ...account, keyExpiry, keyExpired: keyExpired === true });
  const settings = json(await call(network, ["serve", "status", "--json"], signal));
  const parsed = config.parse(settings);
  if (receiver) {
    checkReceiverConfig(parsed, receiver);
    for (const nested of Object.values(parsed.Foreground ?? {})) checkReceiverConfig(config.parse(nested), receiver, true);
  }
  for (const nested of Object.values(parsed.Foreground ?? {})) {
    const foreground = config.parse(nested);
    if (foreground.Foreground || foreground.TCP?.[PORT] || Object.keys(foreground.Web ?? {}).some((name) => name.endsWith(":" + PORT)) ||
      Object.entries(foreground.AllowFunnel ?? {}).some(([name, allowed]) => allowed && name.endsWith(":" + PORT))) {
      throw new Refused("Another Serve or Funnel command is using the HTTPS port.");
    }
  }
  const key = `${dns}:${PORT}`;
  const onPort = (name: string) => name.endsWith(":" + PORT);
  if (Object.entries(parsed.AllowFunnel ?? {}).some(([name, allowed]) => onPort(name) && allowed)) throw new Refused("Funnel is on for this port. Disable public access in Tailscale.");
  const web = Object.keys(parsed.Web ?? {}).filter(onPort);
  const handlers = parsed.Web?.[key]?.Handlers;
  const tcp = parsed.TCP?.[PORT];
  const occupied = tcp !== undefined || web.length > 0;
  const proxies = web.flatMap((name) => Object.values(parsed.Web?.[name]?.Handlers ?? {}).map((handler) => handler.Proxy));
  const root = handlers?.["/"];
  const exact = tcp?.HTTPS && Object.keys(tcp).length === 1 && web.length === 1 &&
    Object.keys(parsed.Web?.[key] ?? {}).length === 1 && handlers && Object.keys(handlers).length === 1 &&
    root && Object.keys(root).length === 1;
  return { ...account, occupied, proxies, target: exact ? root.Proxy : undefined, keyExpiry, keyExpired };
}

/** A receiver's privileged socket must only be published by the pinned HTTPS rule. */
function checkReceiverConfig(
  settings: z.infer<typeof config>, { adminPort, devicePort }: { adminPort: number; devicePort: number }, foreground = false,
): void {
  if (Object.values(settings.AllowFunnel ?? {}).some(Boolean) || Object.keys(settings.Services ?? {}).length > 0) {
    throw new Refused("Cannot verify private receiver access while Funnel or Tailscale Services are configured.");
  }
  const reserved = [adminPort, devicePort];
  const forwarded = Object.values(settings.TCP ?? {}).some(handler => {
    const forward = handler["TCPForward"];
    const port = typeof forward === "string" ? /:(\d+)$/.exec(forward)?.[1] : undefined;
    return reserved.includes(Number(port));
  });
  if (forwarded) {
    throw new Refused("Another Serve rule forwards to a receiver port.");
  }
  for (const [name, entry] of Object.entries(settings.Web ?? {})) {
    for (const handler of Object.values(entry.Handlers)) {
      if (!handler.Proxy) continue;
      const target = new URL(handler.Proxy.replace(/^https\+insecure:/, "https:"));
      const port = target.port ? Number(target.port) : target.protocol === "http:" ? 80 : 443;
      if (port === adminPort || (port === devicePort && (foreground || !name.endsWith(":" + PORT)))) {
        throw new Refused("Another Serve rule forwards to a receiver port.");
      }
    }
  }
}

export function reason(error: unknown): string {
  return error instanceof Refused ? error.message : INVALID;
}

/** The only outbound request. The origin is made from this PC's certified Tailscale name and the fixed Serve port. */
function probe(origin: string, marker: string, signal: AbortSignal): Promise<unknown> {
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
  #observe: ((marker: string, host: string, login: string) => void) | undefined;

  observe = (marker: string | undefined, host: string | undefined, login: string | undefined): void => {
    if (marker) this.#observe?.(marker, host ?? "(none)", login ?? "(none)");
  };

  async check(send: typeof probe, origin: string, owner: string, identity: Identity, run: string, signal: AbortSignal): Promise<string | null> {
    const marker = randomText();
    const host = new URL(origin).host;
    const mismatch = Promise.withResolvers<string>();
    let arrived = false;
    const observe = (value: string, actualHost: string, actualLogin: string) => {
      if (value !== marker || signal.aborted) return;
      if (actualHost !== host || actualLogin !== owner) {
        mismatch.resolve(`Expected host ${host} and login ${owner}. Received host ${actualHost} and login ${actualLogin}.`);
      } else arrived = true;
    };
    this.#observe = observe;
    try {
      const result = send(origin, marker, signal).catch(() => null).then(response => {
        if (!arrived) return `Expected host ${host} and login ${owner}. Received no request.`;
        const proof = proofSchema.safeParse(response).data;
        return proof?.run === run && identity.proves(origin, run, marker, proof.signature)
          ? null : "Expected this dashboard’s proof. Serve returned a missing or invalid proof.";
      });
      return await Promise.race([result, mismatch.promise]);
    } finally {
      if (this.#observe === observe) this.#observe = undefined;
    }
  }
}
