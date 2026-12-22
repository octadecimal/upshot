import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync, realpathSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { connect, createServer as createSocketServer } from "node:net";
import { join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";

import { run } from "../../cli/index.ts";
import { randomText, readIdentity } from "../../server/identity/index.ts";
import { EXIT_CODES, readRecord, takeLock } from "../../server/instance/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { proofRequestSchema } from "../../shared/sign-in.ts";
import { build, buildWith, heldStop, legacyRecord, newHome, start } from "./fixtures.ts";

const ABOUT = "Upshot dashboard 4.0.0-preview.3 (build 0123456789ab, a preview)";

test("dashboard --version names the version, the build and that it is a preview", async () => {
  const home = newHome();
  assert.deepEqual(await run(["dashboard", "--version"], { folder: build, home }), { stdout: ABOUT, stderr: "", code: 0 });
  assert.ok(!existsSync(join(home, ".upshot-dashboard")));
});

test("a ready build is not called a preview", async () => {
  const folder = buildWith({ version: "4.0.0", ready: true });
  assert.equal((await run(["dashboard", "--version"], { folder })).stdout, "Upshot dashboard 4.0.0 (build 0123456789ab)");
});

const others: (Server | ReturnType<typeof createSocketServer>)[] = [];
after(() => { for (const server of others) server.close(); });

/** Another program on a port. It answers each request, and gives a list of what it was asked. */
async function otherProgram(port: number, answer: (path: string, body: string, port: number) => unknown): Promise<{ port: number; received: string[] }> {
  const received: string[] = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (part: Buffer) => { body += part.toString(); }).on("end", () => {
      received.push(`${request.url ?? ""} ${request.headers.authorization ?? "-"}`);
      response.setHeader("content-type", "application/json").end(JSON.stringify(answer(request.url ?? "", body, portOf(server))));
    });
  });
  others.push(server);
  await new Promise<void>((resolve) => { server.listen(port, "127.0.0.1", resolve); });
  return { port: portOf(server), received };
}

function portOf(server: Server): number {
  const listening = server.address();
  return typeof listening === "object" && listening !== null ? listening.port : 0;
}

async function until(done: () => boolean, what: string): Promise<void> {
  const end = performance.now() + 10_000;
  while (!done()) {
    if (performance.now() > end) throw new Error(`Waited in vain until ${what}.`);
    await pause(10);
  }
}

const ABSENT = [
  ["dashboard", "--version", "more"], ["dashboard", "other"], ["dashboard", "stop", "more"], ["dashboard", "startup", "other"],
  ["dashboard", "phone", "other"], ["inbox", "other"],
];
for (const args of ABSENT) {
  test(`a command that the build lacks says so: ${args.join(" ")}`, async () => {
    const result = await run(args, { folder: build, home: newHome() });
    assert.equal(result.code, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, new RegExp(`does not have \`upshot ${args.join(" ")}\``));
  });
}

test("a damaged build record is refused", async () => {
  const result = await run(["dashboard", "--version"], { folder: buildWith({ build: "not a build" }) });
  assert.equal(result.code, 1);
});

test("status, sign-out and stop say so when no server runs, and create nothing", async () => {
  const home = newHome();
  for (const command of ["status", "sign-out", "stop"]) {
    const result = await run(["dashboard", command], { folder: build, home });
    assert.deepEqual(result, { stdout: "The dashboard's server is not running.", stderr: "", code: 0 });
  }
  assert.ok(!existsSync(join(home, ".upshot-dashboard")));
});

test("a running server is found, gives a link that signs in, is signed out of and stops", async () => {
  const home = newHome();
  const { address, server, stopped } = await start({ home });
  const next = (...args: string[]) => run(["dashboard", ...args], { folder: build, home });
  assert.equal((await next("status")).stdout, `${ABOUT} runs at ${address}/ as process ${String(process.pid)}.`);

  const { stdout } = await next("--no-open");
  const [, ticket = ""] = /#ticket=([\w-]{43})$/.exec(stdout) ?? [];
  const headers = { host: new URL(address).host, origin: address };
  assert.equal((await server.inject({ method: "POST", url: "/api/sign-in", headers, payload: { ticket } })).statusCode, 200);

  assert.equal((await next("sign-out")).stdout, "Signed out of 1 browser session.");
  assert.match((await next("stop")).stdout, /^The dashboard's server stopped\./);
  await stopped;
  assert.equal((await next("status")).stdout, "The dashboard's server is not running.");
});

test("stop waits until the server closed everything, not only its port", async () => {
  const home = newHome();
  const { address } = await start({ home });
  const { hostname, port, host } = new URL(address);
  // A request whose body never comes keeps the server busy for a moment after its port closed.
  const unfinished = connect(Number(port), hostname);
  unfinished.on("error", () => undefined);
  await new Promise<void>((resolve) => {
    const head = `POST /api/proof HTTP/1.1\r\nHost: ${host}\r\nOrigin: ${address}\r\nContent-Type: application/json\r\nContent-Length: 9\r\nExpect: 100-continue\r\n\r\n`;
    unfinished.once("data", () => { resolve(); }).write(head);
  });
  assert.match((await run(["dashboard", "stop"], { folder: build, home })).stdout, /server stopped/);
  assert.equal(readRecord(openPrivateFolder(home, { create: true }))?.run, null);
});

/** What a program on the port can answer. The last one passes the question on to the real server and repeats its proof. */
const ANSWERS: readonly [string, (real: string, body: string) => Promise<string>][] = [
  ["nothing useful", () => Promise.resolve("{}")],
  ["a made-up proof", () => Promise.resolve(JSON.stringify({ run: randomUUID(), signature: "b".repeat(86) }))],
  ["the real server's proof", async (real, body) => {
    const response = await fetch(`${real}/api/proof`, { method: "POST", headers: { origin: real, "content-type": "application/json" }, body });
    return response.text();
  }],
];
for (const [label, answer] of ANSWERS) {
  test(`a program on the port that answers with ${label} gets only a challenge`, async () => {
    const home = newHome();
    const { address } = await start({ home });
    const received: string[] = [];
    const stranger = createServer((request, response) => {
      let body = "";
      request.on("data", (part: Buffer) => { body += part.toString(); }).on("end", () => {
        received.push(`${request.method ?? ""} ${request.url ?? ""} ${request.headers.authorization ?? "-"} ${body.replace(/[\w-]{43}/, "<challenge>")}`);
        void answer(address, body).then((text) => { response.end(text); });
      });
    });
    const port = await new Promise<number>((resolve) => {
      stranger.listen(0, "127.0.0.1", () => {
        const listening = stranger.address();
        resolve(typeof listening === "object" && listening !== null ? listening.port : 0);
      });
    });
    // The same key, run and command key as the real server, at the stranger's port.
    const folder = openPrivateFolder(home, { create: true });
    const record = readRecord(folder);
    folder.write("server.json", JSON.stringify({ ...record, port }));
    for (const command of ["status", "sign-out", "stop"]) {
      const result = await run(["dashboard", command], { folder: build, home });
      assert.match(result.stdout, /not running\. Another program answers/);
    }
    stranger.close();
    assert.deepEqual(new Set(received), new Set(['POST /api/proof - {"challenge":"<challenge>"}']));
    assert.equal(received.length, 3);
  });
}

test("a program that accepts a connection and stays silent is reported within seconds", async () => {
  const home = newHome();
  const { stop } = await start({ home });
  const folder = openPrivateFolder(home, { create: true });
  const record = readRecord(folder);
  await stop();
  const silent = createSocketServer((socket) => { socket.on("error", () => undefined); });
  await new Promise<void>((resolve) => { silent.listen(record?.port, "127.0.0.1", resolve); });
  folder.write("server.json", JSON.stringify(record));
  const result = await run(["dashboard", "status"], { folder: build, home });
  silent.close();
  assert.equal(result.code, 1);
  assert.match(result.stderr, /does not answer\. The dashboard's server was process \d+/);
});

test("a program that takes the port right after the proof gets no key, because the command opens no second connection", async () => {
  const home = newHome();
  const { server, address } = await start({ home });
  const port = Number(new URL(address).port);
  const stranger = Promise.withResolvers<{ received: string[] }>();
  server.server.on("request", (request, response) => {
    response.once("finish", () => {
      if (request.url !== "/api/proof") return;
      server.server.close(() => { void otherProgram(port, () => ({ ended: 1 })).then(stranger.resolve, stranger.reject); });
      server.server.closeAllConnections();
    });
  });
  const result = await run(["dashboard", "sign-out"], { folder: build, home });
  assert.deepEqual(result, { stdout: "", stderr: "The dashboard's server did not answer.", code: 1 });
  assert.deepEqual((await stranger.promise).received, []);
});

test("a server that closes the connection before it answers is looked for once more", async () => {
  const home = newHome();
  const { server } = await start({ home });
  server.server.once("request", (request) => { request.socket.destroy(); });
  assert.match((await run(["dashboard", "status"], { folder: build, home })).stdout, /runs at/);
});

test("a ticket in another form goes into no link", async () => {
  const home = newHome();
  const { stop } = await start({ home });
  await stop();
  const folder = openPrivateFolder(home, { create: true });
  const [key, id] = [readIdentity(folder), readRecord(folder)?.port];
  assert.ok(key !== null && id !== undefined);
  const runId = randomUUID();
  const { port } = await otherProgram(0, (path, body, at) => {
    if (path !== "/api/proof") return { ticket: "INJECTED&foo=bar" };
    const { challenge } = proofRequestSchema.parse(JSON.parse(body));
    return { run: runId, signature: key.prove(`http://127.0.0.1:${String(at)}`, runId, challenge) };
  });
  folder.write("server.json", JSON.stringify({ port, run: { id: runId, pid: process.pid, control: randomText() } }));
  const { stdout, stderr, code } = await run(["dashboard", "--no-open"], { folder: build, home });
  assert.equal(code, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, "The dashboard's server gave an answer that this version of Upshot cannot read.");
});

/** A server's process that only notes that it ran, and ends as one that found the lock held. */
const FINDS_THE_LOCK = `import { appendFileSync } from "node:fs";
appendFileSync(new URL("starts", import.meta.url), "started ");
process.exitCode = 3;`;
const startsOf = (folder: string) => (existsSync(join(folder, "starts")) ? readFileSync(join(folder, "starts"), "utf8").split(" ").length - 1 : 0);

test("a server that is stopping gives out no link, and the command waits for the next one", async () => {
  const home = newHome();
  const folder = buildWith({}, FINDS_THE_LOCK);
  const { stop, release } = heldStop();
  const first = await start({ home, stop });
  const stopping = first.stop();
  const asked = once(first.server.server, "request");
  const stopped = run(["dashboard", "stop"], { folder, home });
  await asked;
  const link = run(["dashboard", "--no-open"], { folder, home });
  try {
    await Promise.race([link, until(() => startsOf(folder) > 0, "the command started a server")]);
    for (const command of ["status", "sign-out"]) {
      assert.match((await run(["dashboard", command], { folder, home })).stdout, /^The dashboard's server is stopping\./);
    }
  } finally {
    release();
  }
  await stopping;
  assert.match((await stopped).stdout, /^The dashboard's server stopped\./);
  const { server, address } = await start({ home });
  const { stdout } = await link;
  const ticket = /#ticket=([\w-]{43})$/.exec(stdout)?.[1];
  const headers = { host: new URL(address).host, origin: address };
  assert.equal((await server.inject({ method: "POST", url: "/api/sign-in", headers, payload: { ticket } })).statusCode, 200);
});

const ON_THE_PORT: readonly [string, (port: number) => Promise<unknown>][] = [
  ["answers something else", (port) => otherProgram(port, () => ({}))],
  ["does not answer", async (port) => {
    const silent = createSocketServer((socket) => { socket.on("error", () => undefined); });
    others.push(silent);
    await new Promise<void>((resolve) => { silent.listen(port, "127.0.0.1", resolve); });
  }],
];
for (const [label, take] of ON_THE_PORT) {
  test(`a start that found the lock held is tried again while the program on the old port ${label}`, async () => {
    const home = newHome();
    const build3 = buildWith({}, FINDS_THE_LOCK);
    const crashed = await start({ home });
    const own = openPrivateFolder(home, { create: true });
    const record = JSON.stringify(readRecord(own));
    await crashed.stop();
    own.write("server.json", record);
    await take(Number(new URL(crashed.address).port));
    const release = takeLock(own);
    assert.ok(release !== null);
    const link = run(["dashboard", "--no-open"], { folder: build3, home });
    try {
      await until(() => startsOf(build3) > 1, "the command tried again");
    } finally {
      release();
    }
    const { address } = await start({ home });
    assert.ok((await link).stdout.includes(`${address}/#ticket=`));
  });
}

test("the server that a command starts uses the command's home folder", async () => {
  const home = newHome();
  const folder = buildWith({}, `import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
writeFileSync(new URL("home", import.meta.url), homedir());
process.exitCode = 1;`);
  const result = await run(["dashboard", "--no-open"], { folder, home });
  assert.match(result.stderr, /did not start/);
  assert.equal(realpathSync.native(readFileSync(join(folder, "home"), "utf8")), realpathSync.native(home));
});

const FAILED_STARTS: readonly [number, RegExp][] = [
  [EXIT_CODES.failed, /^The dashboard's server did not start\. Its log is .*server\.log$/],
  [EXIT_CODES.newer, /^The dashboard's data was written by a newer version of Upshot, so this version left it as it is\. Update Upshot, then try again\.$/],
  [EXIT_CODES.unreadable, /^The dashboard's data file cannot be read: .*dashboard\.sqlite\n.*The dashboard then starts with an empty one\.$/],
  [EXIT_CODES.unsafe, /^The dashboard's data file is not a private file of its own: .*dashboard\.sqlite\nMove it /],
];
for (const [code, message] of FAILED_STARTS) {
  test(`a server that ends with ${String(code)} makes the command say why`, async () => {
    const folder = buildWith({}, `process.exitCode = ${String(code)};`);
    const result = await run(["dashboard", "--no-open"], { folder, home: newHome() });
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, message);
  });
}

test("an unsafe 3.x record or refused keyed stop prevents a start", async () => {
  const home = newHome();
  const state = join(home, ".upshot-dashboard", "preview", "state");
  mkdirSync(state, { recursive: true, mode: 0o700 });
  const calls: string[] = [];
  const old = createServer((request, response) => {
    calls.push(`${request.method ?? ""} ${request.url ?? ""} ${request.headers.origin ?? "no origin"}`);
    response.writeHead(403).end();
  }).listen(0, "127.0.0.1");
  await once(old, "listening");
  try {
    const address = old.address();
    assert.ok(address !== null && typeof address !== "string");
    const { port } = address;
    const key = "a".repeat(64);
    const url = `http://localhost:${String(port)}/?key=${key}`;
    const info = { type: "server-started", host: "127.0.0.1", url_host: "localhost", port, url };
    for (const change of [{ host: "invalid" }, { url: url.replace("localhost", "invalid") }, { port: 0 }, { url: url.slice(0, -1) }, {}]) {
      writeFileSync(join(state, "server-info"), JSON.stringify({ ...info, ...change }), { mode: 0o600 });
      const result = await run(["dashboard", "serve", "--no-open"], { folder: build, home });
      assert.equal(result.code, 1);
      assert.match(result.stderr, /3.x/);
      if ("host" in change) assert.match(result.stderr, /server-info.*rename/i);
      assert.ok(!result.stderr.includes(key));
      assert.ok(!existsSync(join(home, ".upshot-dashboard", "app", "server.json")));
    }
    assert.deepEqual(calls, [`POST /__stop?key=${key} no origin`]);
  } finally {
    old.close();
  }
});

test("obsolete launch options give a replacement without starting anything", async () => {
  const home = newHome();
  for (const flag of ["--project", "--codex-capacity", "--observations", "--allow-downgrade", "--idle-timeout-minutes", "--stage"]) {
    const result = await run(["dashboard", "serve", flag], { folder: build, home });
    assert.equal(result.code, 2);
    assert.match(result.stderr, /Use upshot dashboard (serve|snapshot)/);
    assert.ok(result.stderr.includes(flag));
  }
  assert.ok(!existsSync(join(home, ".upshot-dashboard")));
});

for (const reply of ["closed", 404, 405, 200] as const) {
  test(`a leftover 3.x record does not block opening the dashboard when the port answers ${String(reply)}`, async () => {
    const home = newHome();
    const current = await start({ home });
    const calls: string[] = [];
    const old = createServer((request, response) => {
      calls.push(`${request.method ?? ""} ${request.url ?? ""}`);
      response.writeHead(Number(reply)).end("Another service");
    }).listen(0, "127.0.0.1");
    await once(old, "listening");
    try {
      const file = legacyRecord(home, portOf(old));
      if (reply === "closed") await new Promise<void>((resolve) => old.close(() => { resolve(); }));
      const result = await run(["dashboard", "serve"], { folder: build, home });
      assert.equal(result.code, 0, result.stderr);
      assert.ok(result.stdout.includes(current.address));
      assert.deepEqual(calls, reply === "closed" ? [] : [`POST /__stop?key=${"a".repeat(64)}`]);
      assert.ok(existsSync(file));
    } finally {
      if (old.listening) old.close();
    }
  });
}

test("3.x removing the record before its port closes is not a completed stop", async (t) => {
  const home = newHome();
  const current = await start({ home });
  const clock = performance.now.bind(performance);
  let elapsed = 0;
  t.mock.method(performance, "now", () => clock() + elapsed);
  let requests = 0;
  const old = createServer((_request, response) => {
    requests += 1;
    rmSync(file);
    response.writeHead(202).end(JSON.stringify({ status: "stopping" }));
  }).listen(0, "127.0.0.1");
  await once(old, "listening");
  const file = legacyRecord(home, portOf(old));
  old.on("connection", () => { if (requests > 0) elapsed += 3000; });
  try {
    const result = await run(["dashboard", "serve"], { folder: build, home });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /3.x.*still/i);
    assert.ok(!result.stdout.includes(current.address));
    assert.equal(requests, 1);
    assert.ok(elapsed >= 3000);
  } finally {
    old.close();
  }
});

test("a silent 3.x listener does not count as a closed port", async (t) => {
  const home = newHome();
  const timeout = new AbortController();
  t.mock.method(AbortSignal, "timeout", () => timeout.signal);
  const old = createServer(() => { timeout.abort(); }).listen(0, "127.0.0.1");
  await once(old, "listening");
  legacyRecord(home, portOf(old));
  try {
    const result = await run(["dashboard", "serve"], { folder: build, home });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /3.x.*still/i);
    assert.ok(!existsSync(join(home, ".upshot-dashboard", "app")));
  } finally {
    old.close();
  }
});
