import { randomInt } from "node:crypto";

import type { FastifyInstance } from "fastify";
import { z } from "zod";

import type { phoneStatus } from "../../shared/server.ts";
import type { AreaContext, Route } from "../http/index.ts";
import type { Identity } from "../identity/index.ts";
import { HOST, listenOnFreePort } from "../port/index.ts";
import { Pairing } from "./pairing.ts";
import { PathCheck } from "./path.ts";
import { call, change, inspect, localNetwork, machine, type Network, reason, Refused } from "./tailscale.ts";

const saved = machine.extend({ port: z.int().min(30000).max(39999), enabled: z.boolean() });
type Saved = z.infer<typeof saved>;
type Status = z.infer<typeof phoneStatus>;
type Preview = Saved & { action: "on" | "off" };
export interface Listener {
  origin: string;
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
    if (this.#saved?.enabled) queueMicrotask(() => { void this.act("status"); });
  }

  get status(): Status {
    const pending = this.#preview;
    return {
      enabled: this.#saved !== null, online: this.#online, problem: this.#problem,
      address: this.#online && this.#saved ? this.#network.originOf(this.#saved.dns) : null,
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
      this.#preview = null;
      await this.#close();
    } finally {
      clearTimeout(deadline);
      signal.removeEventListener("abort", expired);
      this.#checking = undefined;
      if (this.#saved?.enabled && !this.#stopping()) {
        const delay = this.#online ? 60_000 : DELAYS[this.#retry++] ?? 60_000;
        this.#timer = setTimeout(() => { void this.act("status"); }, delay).unref();
      }
      this.#publish();
    }
    return this.status;
  }

  #stopping(): boolean { return this.#context.stop.stopping; }

  async #perform(action: "on" | "off" | "status", confirm: number | undefined, signal: AbortSignal): Promise<void> {
    const previous = this.#saved;
    if (action === "off" && !previous) return;
    const check = await inspect(this.#network, signal);
    const { dns, owner } = check;
    if (previous && (previous.dns !== dns || previous.owner !== owner)) throw new Refused("The Tailscale name or login changed. Check your Serve settings.");
    if (previous && check.target !== `http://${HOST}:${String(previous.port)}`) {
      if (action === "off" && !check.occupied) {
        await this.#close();
        this.#save(null);
        return;
      }
      throw new Refused(OCCUPIED);
    }
    if (!previous && check.occupied) throw new Refused(OCCUPIED);
    if (action === "status" && !previous) return;
    if (action === "off" || (action === "on" && !previous)) {
      if (confirm === undefined) {
        this.#preview = { dns, owner, action, enabled: action === "on", port: previous?.port ?? randomInt(30000, 40000) };
        return;
      }
      const pending = this.#preview;
      this.#preview = null;
      if (action !== pending?.action || pending.port !== confirm || pending.dns !== dns || pending.owner !== owner) throw new Refused(AGAIN);
      const settings = saved.parse(pending);
      if (action === "off") {
        this.#save(settings);
        await this.#close();
        await call(this.#network, change(confirm, false), signal);
        this.#save(null);
        return;
      }
      await this.#open(settings);
      await call(this.#network, change(confirm, true), signal);
      this.#save(settings);
      const after = await inspect(this.#network, signal);
      if (after.dns !== dns || after.owner !== owner || after.target !== `http://${HOST}:${String(confirm)}`) throw new Refused(OCCUPIED);
    } else if (previous?.enabled) {
      await this.#open(previous);
    } else {
      throw new Refused("Finish turning off phone access before turning it on.");
    }
    const { identity, run } = this.#context;
    const problem = await this.#path.check(this.#network.probe, this.#network.originOf(dns), owner, identity, run, signal);
    if (problem) throw new Refused(problem);
    signal.throwIfAborted();
    this.#online = true;
  }

  async #open(settings: Saved): Promise<void> {
    if (this.#listener) return;
    const { owner, dns, port } = settings;
    const listener = this.#context.listen({
      owner, origin: this.#network.originOf(dns), paired: this.paired,
      ready: () => this.#online && this.#listener === listener, observe: this.#path.observe,
    });
    this.#listener = listener;
    try {
      await listenOnFreePort((candidate) => listener.listen({ host: HOST, port: candidate }), port, () => {
        throw new Refused("Another program holds the device port. Turn access off and on to choose a new one.");
      });
    } catch (error) {
      if (this.#saved && error instanceof Refused) {
        this.#save({ ...settings, enabled: false });
        this.paired.forgetAll();
      }
      throw error;
    }
  }
}
