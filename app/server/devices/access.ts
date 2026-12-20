import { randomInt } from "node:crypto";

import type { FastifyInstance } from "fastify";
import { z } from "zod";

import type { phoneStatus } from "../../shared/server.ts";
import type { AreaContext, Route } from "../http/index.ts";
import type { Identity } from "../identity/index.ts";
import { HOST, listenOnFreePort } from "../port/index.ts";
import { Pairing } from "./pairing.ts";
import { call, change, inspect, localNetwork, machine, type Network, PathCheck, reason, Refused } from "./tailscale.ts";

// Keep saved ports below Linux's automatic range and apart from the PC listener.
const FIRST_PORT = 30_000;
const LAST_PORT = 32_767;
const ruleSchema = machine.extend({ port: z.int().min(FIRST_PORT).max(LAST_PORT) });
type Rule = z.infer<typeof ruleSchema>;
const saved = ruleSchema.extend({ enabled: z.boolean(), collision: z.boolean().optional() }).or(z.literal("blocked"));
type Saved = z.infer<typeof saved>;
type Status = z.infer<typeof phoneStatus>;
type Preview = Rule & { action: "on" | "off" };
const targetOf = (rule: Rule) => `http://${HOST}:${String(rule.port)}`;
export interface Listener {
  origin: string;
  receiver?: boolean;
  owner: string;
  paired: Pairing;
  routes: readonly Route[];
  ready: () => boolean;
  observe: PathCheck["observe"];
}
export interface Context extends AreaContext {
  identity: Identity;
  run: string;
  network?: Network;
  listen: (options: Omit<Listener, "routes">) => FastifyInstance;
}

const COLLISION = "Another program holds the device port. Phone access was turned off and all pairings were removed. Turn it on again to choose a new port.";
const AGAIN = "The settings changed. Review the change again.";
const BUSY = "A phone access check is in progress. Try again in a moment.";
const OCCUPIED = "The HTTPS port is already in use or its settings changed. Check Tailscale Serve.";
const DELAYS = [5000, 15000];

/** One owner of the listener and of the change to Serve. Never remove a target that we cannot account for. */
export class Access {
  readonly paired: Pairing;
  readonly #context: Context;
  readonly #network: Network;
  readonly #path = new PathCheck();
  #saved: Saved | null = null;
  #preview: Preview | null = null;
  #problem: string | null = null;
  #listener: FastifyInstance | null = null;
  #online = false;
  #retry = 0;
  #timer: NodeJS.Timeout | undefined;
  #checking: AbortController | undefined;

  constructor(context: Context) {
    const { data, stop, now } = context;
    this.#context = context;
    this.#network = context.network ?? localNetwork(data.home, data.isDemo);
    this.paired = new Pairing(data.database, now, () => { this.#publish(); });
    const row = data.database.read((sql) => sql.prepare("SELECT settings FROM phone_access").get());
    if (row) {
      try { this.#saved = saved.parse(JSON.parse(z.string().parse(row["settings"]))); }
      catch { this.#problem = "Could not read phone access settings. Check Tailscale Serve before turning access on."; }
    }
    const leave = data.database.watch("devices", () => { this.#publish(); });
    stop.add("streams", () => {
      clearTimeout(this.#timer);
      this.#checking?.abort();
      leave();
      return this.#close();
    });
    this.#publish();
    if (this.#rule) queueMicrotask(() => { void this.act("status"); });
  }

  get #rule() {
    return this.#saved === "blocked" ? null : this.#saved;
  }

  get status(): Status {
    const pending = this.#preview;
    const rule = this.#rule;
    let problem = this.#problem;
    if (rule && !rule.enabled) {
      problem = "Phone access is off. The Serve rule may remain. Check port 8443 in Tailscale. Upshot will retry. " + (problem ?? "");
      if (rule.collision) problem = COLLISION + " " + problem;
    } else if (this.#saved === "blocked" && !pending) problem ??= COLLISION;
    return {
      enabled: rule?.enabled ?? false, online: this.#online, problem,
      address: this.#online && rule ? this.#network.originOf(rule.dns) : null,
      change: pending ? ["tailscale", ...change(pending.port, pending.action === "on")].join(" ") : null,
    };
  }

  #publish(): void {
    const { data, stop } = this.#context;
    if (stop.stopping) return;
    data.sections.set({ name: "devices", data: { devices: this.paired.list(), phone: this.status, pairing: this.paired.state } });
  }

  #save(value: Saved | null): void {
    this.#context.data.database.write("devices", (sql) => {
      if (value && value !== "blocked" && value.collision) sql.exec("DELETE FROM phones");
      if (value) sql.prepare("INSERT OR REPLACE INTO phone_access VALUES (1, ?)").run(JSON.stringify(value));
      else sql.exec("DELETE FROM phone_access");
    });
    this.#saved = value;
  }

  async #close(): Promise<void> {
    this.#online = false;
    this.paired.disconnect();
    const listener = this.#listener;
    this.#listener = null;
    if (listener) {
      const closing = listener.close();
      listener.server.closeAllConnections();
      await closing;
    }
  }

  async act(action: "on" | "off" | "status" | "cancel", confirm?: number): Promise<Status> {
    if (this.#checking || this.#context.stop.stopping) return { ...this.status, problem: BUSY };
    if (action === "cancel") {
      this.#preview = null;
      this.#publish();
      return this.status;
    }
    // A preview changes nothing, including the deadline for the next Funnel check.
    if (action === "off" && confirm === undefined && this.#rule?.enabled) {
      this.#preview = { ...this.#rule, action };
      this.#publish();
      return { ...this.status, problem: null };
    }
    clearTimeout(this.#timer);
    this.#checking = new AbortController();
    const controller = this.#checking;
    const { signal } = controller;
    const deadline = setTimeout(() => { controller.abort(); }, 8000);
    const expired = () => { void this.#close(); };
    signal.addEventListener("abort", expired, { once: true });
    try {
      this.#problem = null;
      await this.#perform(action, confirm, signal);
      signal.throwIfAborted();
      this.#retry = 0;
    } catch (error) {
      this.#problem = reason(error);
      if (action !== "status" || this.#preview?.action !== "off" || !this.#rule?.enabled) this.#preview = null;
      await this.#close();
    } finally {
      clearTimeout(deadline);
      signal.removeEventListener("abort", expired);
      this.#checking = undefined;
      if (this.#rule && !this.#stopping()) {
        const delay = this.#online ? 60_000 : DELAYS[this.#retry++] ?? 60_000;
        this.#timer = setTimeout(() => { void this.act("status"); }, delay).unref();
      }
      this.#publish();
    }
    return this.status;
  }

  #stopping(): boolean { return this.#context.stop.stopping; }

  async #perform(action: "on" | "off" | "status", confirm: number | undefined, signal: AbortSignal): Promise<void> {
    const previous = this.#rule;
    if (action === "off" && previous?.enabled) {
      // The local decision must be possible even when Tailscale cannot answer.
      if (this.#preview?.action !== action || previous.port !== confirm || this.#preview.port !== confirm) throw new Refused(AGAIN);
      this.#preview = null;
      this.#save({ ...previous, enabled: false });
      await this.#close();
    }
    const pending = this.#rule;
    if (pending && !pending.enabled) await this.#cleanup(pending, signal);
    if (action === "off") { this.#preview = null; return; }
    if (action === "status" && !this.#rule) return;

    const check = await inspect(this.#network, signal);
    const { dns, owner } = check;
    const current = this.#rule;
    if (current) {
      if (action === "on") this.#preview = null;
      if (current.dns !== dns || current.owner !== owner) throw new Refused("The Tailscale name or login changed. Turn phone access off and review your Serve settings.");
      if (check.target !== targetOf(current)) throw new Refused(OCCUPIED);
      await this.#open(current, signal);
    } else {
      if (check.occupied) throw new Refused(OCCUPIED);
      if (confirm === undefined) {
        this.#preview = { dns, owner, action: "on", port: randomInt(FIRST_PORT, LAST_PORT + 1) };
        return;
      }
      const preview = this.#preview;
      this.#preview = null;
      if (preview?.action !== "on" || preview.port !== confirm || preview.dns !== dns || preview.owner !== owner) throw new Refused(AGAIN);
      const rule = { dns, owner, port: confirm };
      await this.#open(rule, signal);
      // Until Serve acknowledges the change and we see our rule, a restart must undo it.
      this.#save({ ...rule, enabled: false });
      await call(this.#network, change(confirm, true), signal);
      const after = await inspect(this.#network, signal);
      if (after.dns !== dns || after.owner !== owner || after.target !== targetOf(rule)) {
        if (!after.proxies.includes(targetOf(rule))) this.#save(null);
        throw new Refused(OCCUPIED);
      }
      this.#save({ ...rule, enabled: true });
    }
    const { identity, run } = this.#context;
    const problem = await this.#path.check(this.#network.probe, this.#network.originOf(dns), owner, identity, run, signal);
    if (problem) throw new Refused(problem);
    signal.throwIfAborted();
    this.#online = true;
  }

  /** A changed or missing proxy is no longer ours. Never remove by port alone. */
  async #cleanup(rule: Rule, signal: AbortSignal): Promise<void> {
    const check = await inspect(this.#network, signal);
    const target = targetOf(rule);
    if (check.proxies.includes(target)) {
      if (check.dns !== rule.dns) throw new Refused("Serve cannot remove a rule under the old name. Review that rule in Tailscale.");
      if (check.owner !== rule.owner) throw new Refused("The login changed. Sign in as the original owner or review the rule in Tailscale.");
      if (check.target !== target) throw new Refused(OCCUPIED);
      await call(this.#network, change(rule.port, false), signal);
      const after = await inspect(this.#network, signal);
      if (after.proxies.includes(target)) throw new Refused("Serve still forwards to the device port.");
    }
    this.#save(this.#rule?.collision ? "blocked" : null);
  }

  async #open(settings: Rule, signal: AbortSignal): Promise<void> {
    if (this.#listener) return;
    const { owner, dns, port } = settings;
    const listener = this.#context.listen({
      owner, origin: this.#network.originOf(dns), paired: this.paired,
      ready: () => this.#online && this.#listener === listener, observe: this.#path.observe,
    });
    this.#listener = listener;
    try {
      await listenOnFreePort((candidate) => listener.listen({ host: HOST, port: candidate }), port, () => {
        throw new Refused("Another program holds the device port. Try again to choose a new one.");
      });
    } catch (error) {
      if (this.#rule && error instanceof Refused) {
        this.#save({ ...settings, enabled: false, collision: true });
        await this.#close();
        await this.#cleanup(settings, signal);
        throw new Refused(COLLISION);
      }
      throw error;
    }
  }
}
