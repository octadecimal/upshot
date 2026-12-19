import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

import { expect } from "@playwright/test";
import { z } from "zod";

import { takeLock } from "../../server/instance/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { openStore } from "../unit/store-fixture.ts";
import { BUILD, start, test } from "./built-server.ts";
import { startStranger } from "./stranger.ts";

const recordSchema = z.object({ port: z.number(), run: z.object({ pid: z.number(), control: z.string() }).nullable() });
const events = (log: string) => log.trim().split("\n").map((line) => z.object({ event: z.string() }).parse(JSON.parse(line)).event);

test("commands that start at once leave one server, which stops cleanly @smoke", async ({ installation }) => {
  const links = await Promise.all([1, 2, 3].map(() => installation.link()));
  const addresses = new Set(links.map((link) => new URL(link).origin));
  expect(addresses.size).toBe(1);
  expect(new Set(links).size).toBe(3);
  expect(events(installation.file("server.log")).filter((event) => event === "started")).toHaveLength(1);
  expect((await installation.next("status")).stdout).toContain([...addresses][0] ?? "none");
  expect(await installation.next("stop")).toMatchObject({ code: 0, stderr: "" });
  expect(recordSchema.parse(JSON.parse(installation.file("server.json"))).run).toBeNull();
  expect((await installation.next("status")).stdout).toBe("The dashboard's server is not running.");
});

test("a server that was killed leaves nothing in the way, and the next one keeps its address @smoke", async ({ installation }) => {
  const first = new URL(await installation.link());
  const { run } = recordSchema.parse(JSON.parse(installation.file("server.json")));
  if (run === null) throw new Error("No server runs.");
  process.kill(run.pid, "SIGKILL");
  await expect.poll(async () => (await installation.next("status")).stdout).toBe("The dashboard's server is not running.");
  expect(new URL(await installation.link()).origin).toBe(first.origin);
});

test("a command that meets a server which is still stopping starts the next one", async ({ installation }) => {
  const release = takeLock(openPrivateFolder(installation.home, { create: true }));
  if (release === null) throw new Error("The lock is taken.");
  const link = installation.link();
  try {
    await expect(() => { expect(installation.file("server.log")).toContain("already-running"); }).toPass({ timeout: 10_000 });
  } finally {
    release();
  }
  expect(await link).toContain("#ticket=");
});

test("data that a newer version wrote is left alone, and the command says so @smoke", async ({ installation }) => {
  await installation.link();
  await installation.next("stop");
  const file = join(installation.home, ".upshot-dashboard", "app", "dashboard.sqlite");
  const sql = new DatabaseSync(file);
  sql.exec("INSERT INTO areas (area, version) VALUES ('activity', 99) ON CONFLICT (area) DO UPDATE SET version = 99");
  sql.close();
  const before = readFileSync(file);
  expect(await installation.next("--no-open")).toMatchObject({ code: 1, stdout: "", stderr: expect.stringContaining("written by a newer version of Upshot") });
  expect(readFileSync(file).equals(before)).toBe(true);
});

test("the server reads a registered project, and a stop leaves a closed database @smoke", async ({ installation }) => {
  const { register, publish } = openStore(installation.home);
  const { id } = register("Atlas");
  publish(id, "started");
  await installation.link();
  const file = join(installation.home, ".upshot-dashboard", "app", "dashboard.sqlite");
  // The worker read the task with Git's help, and the server noted when it reported.
  const reports = () => {
    const sql = new DatabaseSync(file, { readOnly: true, timeout: 1000 });
    try {
      return sql.prepare("SELECT project FROM reports").all();
    } finally {
      sql.close();
    }
  };
  await expect.poll(reports).toEqual([{ project: id }]);
  const before = performance.now();
  expect(await installation.next("stop")).toMatchObject({ code: 0, stderr: "" });
  expect(performance.now() - before).toBeLessThan(5000);
  expect(existsSync(`${file}-wal`)).toBe(false);
});

test("a program that took the port is sent a challenge and no ticket, and the server moves for good @smoke", async ({ installation }) => {
  const first = new URL(await installation.link());
  const before = recordSchema.parse(JSON.parse(installation.file("server.json")));
  await installation.next("stop");
  // What a crash leaves behind: a record that still names a run.
  writeFileSync(join(installation.home, ".upshot-dashboard", "app", "server.json"), JSON.stringify({ ...before, run: { id: "x", pid: 1, control: "secret-control", ...before.run } }));
  const stranger = await startStranger(Number(first.port), { type: "application/json", body: "{}" });
  const link = new URL(await installation.link());
  expect(link.port).not.toBe(first.port);
  expect(stranger.received.length).toBeGreaterThan(0);
  for (const request of stranger.received) {
    expect(request).toMatch(/^POST \/api\/proof\n[^]*\n\n\{"challenge":"[\w-]{43}"\}$/);
    expect(request).not.toContain(before.run?.control);
    expect(request).not.toContain(link.hash.slice("#ticket=".length));
  }
  await stranger.close();
  await installation.next("stop");
  expect(new URL(await installation.link()).port).toBe(link.port);
});

/**
 * Records every outgoing connection, name lookup, datagram and program start of a process, whatever module asks,
 * and where each connection goes.
 */
const SPY = `import { createHook } from "node:async_hooks";
import { appendFileSync } from "node:fs";
import { Socket } from "node:net";
const types = new Set(["TCPCONNECTWRAP", "UDPSENDWRAP", "PIPECONNECTWRAP", "GETADDRINFOREQWRAP", "GETNAMEINFOREQWRAP", "QUERYWRAP", "PROCESSWRAP"]);
const note = (text) => appendFileSync(process.env.SPY_LOG, text + "\\n");
createHook({ init(_id, type) { if (types.has(type)) note(type); } }).enable();
const connect = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const [{ host, port }] = [args].flat(2);
  note("to " + host + ":" + port);
  return connect.apply(this, args);
};
note("watching");`;

test("the server connects only to its own port, looks up no name and starts no program @smoke", async ({ installation }) => {
  const [spy, log] = [join(installation.home, "spy.mjs"), join(installation.home, "spy.log")];
  writeFileSync(spy, SPY);
  const watched = (...args: string[]) => start(["--import", pathToFileURL(spy).href, ...args], installation.home, { SPY_LOG: log });

  const control = 'const net = await import("node:net"); const dns = await import("node:dns/promises"); net.connect({ port: 1, host: "127.0.0.1" }).on("error", () => {}); await dns.lookup("localhost");';
  await watched("--input-type=module", "-e", control).done;
  expect(new Set(readFileSync(log, "utf8").trim().split("\n"))).toEqual(new Set(["watching", "to 127.0.0.1:1", "TCPCONNECTWRAP", "GETADDRINFOREQWRAP"]));

  writeFileSync(log, "");
  const server = watched(join(BUILD, "serve.mjs"));
  await expect.poll(async () => (await installation.next("status")).stdout).toContain("as process");
  const link = new URL(await installation.link());
  const ask = async (method: string, path: string, body?: object, token?: string) => {
    const response = await fetch(link.origin + path, {
      method,
      headers: { origin: link.origin, ...(body ? { "content-type": "application/json" } : {}), ...(token === undefined ? {} : { authorization: `Bearer ${token}` }) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    expect(response.status, path).toBe(200);
    return response.text();
  };
  const { token } = z.object({ token: z.string() }).parse(JSON.parse(await ask("POST", "/api/sign-in", { ticket: link.hash.slice("#ticket=".length) })));
  await ask("GET", "/");
  await ask("GET", "/app.js");
  await ask("POST", "/api/proof", { challenge: "a".repeat(43) });
  await ask("GET", "/api/session", undefined, token);
  await ask("POST", "/api/sign-out", {}, token);
  await installation.next("sign-out");
  await installation.next("stop");
  expect((await server.done).code).toBe(0);
  // One look at whether its port is free, before it listens there. The worker's only programs are Git.
  expect(readFileSync(log, "utf8")).toBe(`watching\nto 127.0.0.1:${link.port}\nTCPCONNECTWRAP\n`);
});

test("the command opens the browser with the link, which is not printed", async ({ installation }) => {
  test.skip(process.platform !== "linux", "Only Linux finds its opener on the search path, where a test can put another.");
  const programs = join(installation.home, "programs");
  mkdirSync(programs);
  writeFileSync(join(programs, "xdg-open"), `#!/bin/sh\npwd > "${installation.home}/opened"\nprintf '%s\\n' "$@" >> "${installation.home}/opened"\n`);
  chmodSync(join(programs, "xdg-open"), 0o755);
  const { stdout } = await installation.next([], { DISPLAY: ":99", PATH: `${programs}:${process.env["PATH"] ?? ""}` });
  expect(stdout).toContain("It is open in your browser.");
  expect(stdout).not.toContain("ticket");
  const [folder, link, ...more] = readFileSync(join(installation.home, "opened"), "utf8").trim().split("\n");
  expect(folder).toContain(join(".upshot-dashboard", "app", "empty"));
  expect(link).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#ticket=[\w-]{43}$/);
  expect(more).toEqual([]);
});
