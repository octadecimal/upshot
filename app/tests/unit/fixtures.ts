import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";

import { type RunningServer, startServer, type StartOptions } from "../../server/index.ts";
import { CleanStop } from "../../server/stop/index.ts";

const root = mkdtempSync(join(tmpdir(), "upshot-server-"));
const running: Pick<RunningServer, "stop">[] = [];
after(async () => {
  await Promise.all(running.map((server) => server.stop()));
  rmSync(root, { recursive: true });
});

/** A folder that looks like a build: a page, a script and the record that lists them. */
export const build = join(root, "build");
const FILES = { "client/index.html": "<!doctype html><title>The page</title>", "client/app.js": "// the script\n" };
mkdirSync(join(build, "client"), { recursive: true });
for (const [name, text] of Object.entries(FILES)) writeFileSync(join(build, name), text);
export const BUILD_INFO = {
  build: "0123456789ab",
  version: "4.0.0-preview.3",
  ready: false,
  source: "0".repeat(64),
  files: Object.fromEntries(Object.entries(FILES).map(([name, text]) => [name, createHash("sha256").update(text).digest("hex")])),
};
writeFileSync(join(build, "build.json"), JSON.stringify(BUILD_INFO));
const WORKER = new URL("fake-worker.ts", import.meta.url);
writeFileSync(join(build, "worker.mjs"), `await import(${JSON.stringify(WORKER.href)});`);

let homes = 0;
export function newHome(): string {
  homes += 1;
  const home = join(root, `home ${String(homes)}`);
  mkdirSync(home);
  return home;
}

/** A folder that looks like another build. `serve` is the text of the module that runs as the server's process. */
export function buildWith(changes: Readonly<Record<string, unknown>>, serve = ""): string {
  const folder = join(newHome(), "build");
  mkdirSync(folder);
  writeFileSync(join(folder, "build.json"), JSON.stringify({ ...BUILD_INFO, ...changes }));
  writeFileSync(join(folder, "serve.mjs"), serve);
  return folder;
}

/** A stop that waits for one stream, until the test lets it go on. */
export function heldStop(): { stop: CleanStop; release: () => void } {
  const held = Promise.withResolvers<undefined>();
  const stop = new CleanStop();
  stop.add("streams", () => held.promise);
  return { stop, release: () => { held.resolve(undefined); } };
}

/** Stops a server when the test file ends, before its home folder is deleted. */
export function stopAtEnd(server: Pick<RunningServer, "stop">): void {
  running.push(server);
}

/** Starts a server in this process for a temporary home folder. It stops when the test file ends. */
export async function start(options: StartOptions = {}): Promise<RunningServer> {
  const server = await startServer({ home: newHome(), folder: build, ...options });
  if (server === null) throw new Error("Another server holds the lock.");
  running.push(server);
  return server;
}

/** A private record with the address and key format that 3.x used. */
export function legacyRecord(home: string, port: number): string {
  const state = join(home, ".upshot-dashboard", "preview", "state");
  mkdirSync(state, { recursive: true, mode: 0o700 });
  const file = join(state, "server-info");
  const url = `http://localhost:${String(port)}/?key=${"a".repeat(64)}`;
  writeFileSync(file, JSON.stringify({ type: "server-started", host: "127.0.0.1", url_host: "localhost", port, url }), { mode: 0o600 });
  return file;
}
