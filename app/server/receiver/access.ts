import { z } from "zod";

import { inspect, localNetwork, machine, type Network, type Pairing, PathCheck, reason } from "../devices/index.ts";
import type { Identity } from "../identity/index.ts";
import { RECEIVER_FILE } from "../instance/index.ts";
import type { PrivateFolder } from "../private-folder/index.ts";
import { ports } from "./socket.ts";

const rule = machine.strict().extend({ target: z.string() });
const saved = ports.extend({
  version: z.literal(1),
  access: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("off"), previous: rule.nullable() }),
    z.strictObject({ kind: z.literal("preview"), rule }),
    z.strictObject({ kind: z.literal("enabled"), rule }),
  ]),
}).superRefine((value, result) => {
  const current = value.access.kind === "off" ? value.access.previous : value.access.rule;
  if (current && current.target !== targetOf(value.devicePort)) result.addIssue({ code: "custom", message: "Wrong receiver proxy target." });
});
type Saved = z.infer<typeof saved>;
type Ports = z.infer<typeof ports>;
type Rule = z.infer<typeof rule>;
const targetOf = (port: number) => `http://127.0.0.1:${String(port)}`;
export const ACCESS_REFRESH_MS = 15_000;
const CHECK_MS = 6000;
const RETRY_DELAY_MS = 2500;
const RETENTION_MS = 15_000;
const timeoutMessage = "Private access verification timed out. Check Tailscale and the Serve rule.";
const keyExpiredMessage = "The Tailscale node key expired. Reauthenticate and recheck the Serve rule.";

export const accessRequest = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("preview"), owner: machine.shape.owner, acknowledged: z.literal(true) }),
  z.strictObject({ action: z.enum(["confirm", "off", "status"]) }),
]);
export const accessStatus = z.strictObject({
  enabled: z.boolean(), address: z.string().nullable(), change: z.string().nullable(),
  problem: z.string().nullable(), cleanup: z.string().nullable(), keyExpiry: z.string().nullable(),
});

export function loadReceiver(folder: PrivateFolder, requested: Ports): Saved {
  const raw = folder.read(RECEIVER_FILE);
  if (raw === null) return saved.parse({ ...requested, version: 1, access: { kind: "off", previous: null } });
  const config = saved.parse(JSON.parse(raw));
  if (config.adminPort !== requested.adminPort || config.devicePort !== requested.devicePort) {
    throw new Error("The requested ports differ from the private receiver configuration.");
  }
  return config;
}

interface AccessContext {
  run: string;
  identity: Identity;
  paired: Pairing;
  suspend: () => void;
  resume: () => void;
  disconnect: () => void;
}

function deadline(ms: number) {
  const wall = Date.now() + ms;
  const tick = performance.now() + ms;
  return () => Date.now() >= wall || performance.now() >= tick;
}

export class ExternalAccess {
  readonly #folder: PrivateFolder;
  readonly #context: AccessContext;
  readonly #network: Network;
  readonly #path = new PathCheck();
  #saved: Saved;
  #bound: Rule | null = null;
  #verified: { expired: () => boolean; keyExpiry: string | null } | null = null;
  #problem: string | null = null;
  #expiry: string | null = null;
  #checking: AbortController | null = null;
  #retry: NodeJS.Timeout | undefined;
  #discard: NodeJS.Timeout | undefined;

  constructor(folder: PrivateFolder, config: Saved, context: AccessContext, home: string, network?: Network) {
    this.#folder = folder;
    this.#saved = config;
    this.#context = context;
    const service = network ?? localNetwork(home, false);
    this.#network = {
      ...service,
      program: (args, signal) => {
        const command = args.join(" ");
        if (command !== "status --json" && command !== "serve status --json") throw new Error("Receiver requires read-only Tailscale status.");
        return service.program(args, signal);
      },
    };
  }

  get owner(): string { return this.#bound?.owner ?? ""; }
  get origin(): string { return this.#bound ? this.#network.originOf(this.#bound.dns) : "https://receiver-disabled.invalid"; }
  ready = (): boolean => this.#verified !== null && this.#verificationProblem() === null;
  observe = this.#path.observe;

  #verificationProblem(): string | null {
    if (!this.#verified) return null;
    const { keyExpiry, expired } = this.#verified;
    if (keyExpiry !== null && Date.parse(keyExpiry) <= Date.now()) return keyExpiredMessage;
    return expired() ? "Private access verification is out of date." : null;
  }

  get status(): z.infer<typeof accessStatus> {
    const access = this.#saved.access;
    const recorded = access.kind === "preview" ? access.rule : access.kind === "off" ? access.previous : null;
    return {
      enabled: access.kind === "enabled", address: this.ready() ? this.origin : null,
      change: access.kind === "preview" ? command(access.rule) : null,
      cleanup: recorded ? `Check ${recorded.dns}:8443 → ${recorded.target} for any outstanding operator cleanup.` : null,
      problem: this.#verificationProblem() ?? this.#problem, keyExpiry: this.#expiry,
    };
  }

  persist(access = this.#saved.access): void {
    const value = saved.parse({ ...this.#saved, access });
    this.#folder.write(RECEIVER_FILE, JSON.stringify(value));
    this.#saved = value;
  }

  async act(request: z.infer<typeof accessRequest>): Promise<z.infer<typeof accessStatus>> {
    const current = this.#saved.access;
    if (request.action === "off") {
      const access = { kind: "off", previous: current.kind === "off" ? current.previous : current.rule } as const;
      this.disconnect();
      // A failed disk write cannot revive the running listener through its recheck timer.
      this.#saved = { ...this.#saved, access };
      this.persist();
      this.#problem = null;
    } else if (request.action === "preview") {
      if (current.kind === "enabled") throw new Error("Disable the current receiver rule before previewing a new setup.");
      await this.#check(async signal => {
        const observed = await this.#inspect(signal);
        signal.throwIfAborted();
        if (observed.owner !== request.owner) throw new Error("The Tailscale owner does not match the expected login.");
        if (observed.occupied) throw new Error("Tailscale HTTPS port 8443 is occupied. Check the existing service before proceeding.");
        this.persist({ kind: "preview", rule: { dns: observed.dns, owner: observed.owner, target: targetOf(this.#saved.devicePort) } });
      });
    } else if (request.action === "confirm") {
      if (current.kind !== "preview") throw new Error("Preview the private Serve rule before confirming.");
      await this.#check(async signal => {
        const keyExpiry = await this.#verify(current.rule, signal);
        signal.throwIfAborted();
        this.persist({ kind: "enabled", rule: current.rule });
        this.#verified = { expired: deadline(ACCESS_REFRESH_MS + CHECK_MS), keyExpiry };
      });
    } else {
      void this.recheck();
    }
    return this.status;
  }

  async recheck(): Promise<void> {
    const problem = this.#verificationProblem();
    if (problem !== null) {
      this.#problem = problem;
      this.disconnect();
    }
    const current = this.#saved.access;
    if (current.kind !== "enabled" || this.#checking || this.#discard !== undefined) return;
    await this.#recheck(current.rule);
  }

  async #recheck(rule: Rule, retentionExpired?: () => boolean): Promise<void> {
    await this.#check(async signal => {
      const keyExpiry = await this.#verify(rule, signal);
      signal.throwIfAborted();
      if (retentionExpired) {
        if (retentionExpired()) throw new Error(timeoutMessage);
        this.#context.resume();
        if (retentionExpired()) throw new Error(timeoutMessage);
      }
      this.#clearRetry();
      this.#verified = { expired: deadline(ACCESS_REFRESH_MS + CHECK_MS), keyExpiry };
    }, retentionExpired === undefined);
  }

  #suspend(rule: Rule): void {
    this.#verified = null;
    const expired = deadline(RETENTION_MS);
    this.#discard = setTimeout(() => { this.disconnect(); }, RETENTION_MS).unref();
    this.#retry = setTimeout(() => {
      this.#retry = undefined;
      if (expired()) this.disconnect();
      else void this.#recheck(rule, expired);
    }, RETRY_DELAY_MS).unref();
    this.#context.paired.disconnect();
    this.#context.suspend();
  }

  #clearRetry(): void {
    clearTimeout(this.#retry);
    clearTimeout(this.#discard);
    this.#retry = this.#discard = undefined;
  }

  disconnect(): void {
    this.#clearRetry();
    this.#checking?.abort();
    this.#bound = null;
    this.#verified = null;
    this.#context.paired.disconnect();
    this.#context.disconnect();
  }

  #inspect(signal: AbortSignal, expected?: Rule) {
    return inspect(this.#network, signal, this.#saved, observed => {
      this.#expiry = observed.keyExpiry;
      if (observed.keyExpired) throw new Error(keyExpiredMessage);
      if (expected && (observed.dns !== expected.dns || observed.owner !== expected.owner)) {
        throw new Error("The verified Tailscale owner, HTTPS name or Serve target changed.");
      }
    });
  }

  async #verify(expected: Rule, signal: AbortSignal): Promise<string | null> {
    const observed = await this.#inspect(signal, expected);
    signal.throwIfAborted();
    if (observed.target !== expected.target) {
      throw new Error("The verified Tailscale owner, HTTPS name or Serve target changed.");
    }
    this.#bound = expected;
    const { identity, run } = this.#context;
    const problem = await this.#path.check(this.#network.probe, this.origin, expected.owner, identity, run, signal);
    signal.throwIfAborted();
    if (problem) throw new Error("The private Serve self-probe failed. Check reachability and the proxy configuration.");
    if (observed.keyExpiry && Date.parse(observed.keyExpiry) <= Date.now()) throw new Error(keyExpiredMessage);
    return observed.keyExpiry;
  }

  async #check(work: (signal: AbortSignal) => Promise<void>, retry = false): Promise<void> {
    if (this.#checking) throw new Error("A receiver access check is in progress.");
    const controller = new AbortController();
    this.#checking = controller;
    const timeout = AbortSignal.timeout(CHECK_MS);
    const signal = AbortSignal.any([controller.signal, timeout]);
    const cancelled = Promise.withResolvers<never>();
    const cancel = () => { cancelled.reject(signal.reason); };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      signal.throwIfAborted();
      await Promise.race([work(signal), cancelled.promise]);
      this.#problem = null;
    } catch (error) {
      if (!controller.signal.aborted) {
        if (timeout.aborted) this.#problem = timeoutMessage;
        else this.#problem = error instanceof Error && error.constructor === Error ? error.message : reason(error);
        const access = this.#saved.access;
        if (timeout.aborted && retry && access.kind === "enabled" && this.#verified
          && (this.#verified.keyExpiry === null || Date.parse(this.#verified.keyExpiry) > Date.now())) this.#suspend(access.rule);
        else this.disconnect();
      }
    } finally {
      signal.removeEventListener("abort", cancel);
      this.#checking = null;
    }
  }
}

function command({ target }: Rule): string {
  return `tailscale serve --bg --https=8443 ${target}`;
}
