import { createHash, randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

import { buildInfoSchema } from "../../shared/build-info.ts";
import { BUILD, type Result, start, test as base } from "./built-server.ts";

const REPOSITORY = join(import.meta.dirname, "..", "..", "..");
const stateSchema = z.object({
  current: z.string().nullable(), previous: z.string().nullable(), failed: z.array(z.object({ build: z.string() })), lastCrash: z.object({ reason: z.string() }).nullable(),
});
const recordSchema = z.object({ port: z.number(), run: z.object({ id: z.string(), pid: z.number() }).nullable() });

/** A plugin folder as a host keeps it, with built files that say they are another version. */
export class Plugin {
  readonly folder: string;
  readonly version: string;
  readonly build = randomBytes(6).toString("hex");

  constructor(parent: string, version: string, serve?: string) {
    this.version = version;
    this.folder = join(parent, `plugin ${version} ${this.build}`);
    cpSync(BUILD, this.dist, { recursive: true });
    const info = buildInfoSchema.parse(JSON.parse(readFileSync(join(this.dist, "build.json"), "utf8")));
    const files = { ...info.files };
    if (serve !== undefined) {
      writeFileSync(join(this.dist, "serve.mjs"), serve);
      files["serve.mjs"] = createHash("sha256").update(serve).digest("hex");
    }
    writeFileSync(join(this.dist, "build.json"), JSON.stringify({ ...info, version, build: this.build, files }));
  }

  get dist(): string {
    return join(this.folder, "dist");
  }

  get name(): string {
    return `${this.version}-${this.build}`;
  }

  /** Adds the rest of the plugin that `tools/upshot.mjs` needs. */
  withTools(): this {
    cpSync(join(REPOSITORY, "tools"), join(this.folder, "tools"), { recursive: true });
    cpSync(join(REPOSITORY, "package.json"), join(this.folder, "package.json"));
    return this;
  }
}

/** One person's home folder with several plugins. */
export class Machine {
  readonly root = mkdtempSync(join(tmpdir(), "upshot Zoë 日本 "));
  readonly home = join(this.root, "home");
  /** The private folder of the app. */
  readonly app = join(this.home, ".upshot-dashboard", "app");

  constructor() {
    mkdirSync(this.home);
  }

  plugin(version: string, serve?: string): Plugin {
    return new Plugin(this.root, version, serve);
  }

  /** What each command gets besides its home folder. */
  readonly variables: NodeJS.ProcessEnv = {};

  /** Runs `upshot dashboard next ...` from a plugin, with a stand-in for the login entry. */
  next(plugin: Plugin, ...args: string[]): Promise<Result> {
    return start([join(import.meta.dirname, "run-with-login.ts"), plugin.dist, "dashboard", "next", ...args], this.home, this.variables).done;
  }

  async link(plugin: Plugin, ...args: string[]): Promise<{ origin: string; stdout: string }> {
    const result = await this.next(plugin, "--no-open", ...args);
    const [link] = /http:\/\/127\.0\.0\.1:\d+\/#ticket=\S+/.exec(result.stdout) ?? [];
    if (link === undefined) throw new Error(`The command gave no link: ${result.stdout}${result.stderr}`);
    return { origin: new URL(link).origin, stdout: result.stdout };
  }

  has(...names: string[]): boolean {
    return existsSync(join(this.app, ...names));
  }

  files(): string[] {
    return readdirSync(this.app);
  }

  get state(): z.infer<typeof stateSchema> {
    return stateSchema.parse(JSON.parse(readFileSync(join(this.app, "startup.json"), "utf8")));
  }

  get run(): { id: string; pid: number } | null {
    return recordSchema.parse(JSON.parse(readFileSync(join(this.app, "server.json"), "utf8"))).run;
  }

  get hasEntry(): boolean {
    return existsSync(join(this.home, "login-entry.json"));
  }

  get events(): string[] {
    return readFileSync(join(this.app, "server.log"), "utf8").trim().split("\n").map((line) => z.object({ event: z.string() }).parse(JSON.parse(line)).event);
  }

  async remove(plugin: Plugin): Promise<void> {
    await this.next(plugin, "startup", "disable");
    // `rmSync` would end this process when a file in such a path is still in use.
    await expect(() => rm(this.root, { recursive: true })).toPass({ timeout: 20_000 });
  }
}

export const test = base.extend<{ machine: Machine }>({
  machine: async ({}, use) => {
    const machine = new Machine();
    await use(machine);
    await machine.remove(machine.plugin("0.0.1"));
  },
});
