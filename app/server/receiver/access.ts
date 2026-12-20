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

interface AccessContext { run: string; identity: Identity; paired: Pairing; disconnect: () => void }

export class ExternalAccess {
  readonly #folder: PrivateFolder;
  readonly #context: AccessContext;
  readonly #network: Network;
  readonly #path = new PathCheck();
  #saved: Saved;
  #bound: Rule | null = null;
  #online = false;
  #problem: string | null = null;
  #expiry: string | null = null;
  #checking: AbortController | null = null;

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
  ready = (): boolean => this.#online;
  observe = this.#path.observe;

  get status(): z.infer<typeof accessStatus> {
    const access = this.#saved.access;
    const recorded = access.kind === "preview" ? access.rule : access.kind === "off" ? access.previous : null;
    return {
      enabled: access.kind === "enabled", address: this.ready() ? this.origin : null,
      change: access.kind === "preview" ? command(access.rule) : null,
      cleanup: recorded ? `Check ${recorded.dns}:8443 → ${recorded.target} for any outstanding operator cleanup.` : null,
      problem: this.#problem, keyExpiry: this.#expiry,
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
        await this.#verify(current.rule, signal);
        signal.throwIfAborted();
        this.persist({ kind: "enabled", rule: current.rule });
        this.#online = true;
      });
    }
    return this.status;
  }

  async recheck(): Promise<void> {
    const current = this.#saved.access;
    if (current.kind !== "enabled" || this.#checking) return;
    await this.#check(async signal => {
      await this.#verify(current.rule, signal);
      signal.throwIfAborted();
      this.#online = true;
    });
  }

  disconnect(): void {
    this.#checking?.abort();
    this.#bound = null;
    this.#online = false;
    this.#context.paired.disconnect();
    this.#context.disconnect();
  }

  async #inspect(signal: AbortSignal) {
    const observed = await inspect(this.#network, signal, this.#saved);
    this.#expiry = observed.keyExpiry;
    if (observed.keyExpired) throw new Error("The Tailscale node key expired. Reauthenticate and recheck the Serve rule.");
    return observed;
  }

  async #verify(expected: Rule, signal: AbortSignal): Promise<void> {
    const observed = await this.#inspect(signal);
    signal.throwIfAborted();
    if (observed.dns !== expected.dns || observed.owner !== expected.owner || observed.target !== expected.target) {
      throw new Error("The verified Tailscale owner, HTTPS name or Serve target changed.");
    }
    this.#bound = expected;
    const { identity, run } = this.#context;
    const problem = await this.#path.check(this.#network.probe, this.origin, expected.owner, identity, run, signal);
    signal.throwIfAborted();
    if (problem) throw new Error("The private Serve self-probe failed. Check reachability and the proxy configuration.");
  }

  async #check(work: (signal: AbortSignal) => Promise<void>): Promise<void> {
    if (this.#checking) throw new Error("A receiver access check is in progress.");
    const controller = new AbortController();
    this.#checking = controller;
    try {
      await work(AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]));
      this.#problem = null;
    } catch (error) {
      if (!controller.signal.aborted) {
        this.#problem = error instanceof Error && !(error instanceof z.ZodError) && error.constructor === Error ? error.message : reason(error);
        this.disconnect();
      }
    } finally {
      this.#checking = null;
    }
  }
}

function command({ target }: Rule): string {
  return `tailscale serve --bg --https=8443 ${target}`;
}
