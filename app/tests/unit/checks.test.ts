import assert from "node:assert/strict";
import { connect } from "node:net";
import { test } from "node:test";

import type { InjectOptions } from "fastify";
import { z } from "zod";

import { readIdentity } from "../../server/identity/index.ts";

import { readRecord } from "../../server/instance/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { problemSchema, proofSchema, sessionSchema, signInSchema } from "../../shared/sign-in.ts";
import { startDemoServer } from "./demo-server.ts";
import { build, heldStop, newHome, start } from "./fixtures.ts";

let time = Date.parse("2026-12-19T12:00:00Z");
const home = newHome();
const { server, address } = await start({ home, now: () => time });
const host = new URL(address).host;
const control = readRecord(openPrivateFolder(home, { create: true }))?.run?.control ?? "";
const command = { host, origin: address, authorization: `Upshot-Command ${control}` };

async function newTicket(): Promise<string> {
  const response = await server.inject({ method: "POST", url: "/api/command/ticket", headers: command, payload: {} });
  return z.object({ ticket: z.string() }).parse(response.json()).ticket;
}

async function signIn(): Promise<Record<string, string>> {
  const response = await server.inject({
    method: "POST", url: "/api/sign-in", headers: { host, origin: address }, payload: { ticket: await newTicket() },
  });
  return { host, origin: address, authorization: `Bearer ${signInSchema.parse(response.json()).token}` };
}

const signedIn = await signIn();
const withoutOrigin = { host, authorization: signedIn["authorization"] ?? "" };
const ask = (options: InjectOptions) => server.inject({ method: "GET", url: "/api/session", headers: signedIn, ...options });
const port = new URL(address).port;
const tailHost = `my-pc.my-tailnet.ts.net:${port}`;
const tailAddress = `https://${tailHost}`;
const https = { "x-forwarded-proto": "https" };
const remote = { host: tailHost, origin: tailAddress, ...https };
const tailnet = { ...signedIn, ...remote };
const forwarded = { "x-forwarded-for": "100.64.0.1", "tailscale-user-login": "a@example.invalid" };

test("the PC accepts the tailnet host and forwarded loopback requests after sign-in", async () => {
  for (const headers of [tailnet, { ...tailnet, ...forwarded }, { ...signedIn, ...forwarded }]) {
    assert.equal((await ask({ headers })).statusCode, 200);
  }
  assert.equal((await ask({ headers: { ...withoutOrigin, ...https, host: tailHost, "sec-fetch-site": "same-origin" } })).statusCode, 200);
});

test("the PC bases host and origin checks on Host even when forwarding names another address", async () => {
  for (const host of ["evil.example", "my-pc.my-tailnet.ts.net:1"]) {
    const response = await ask({ headers: { ...tailnet, host, "x-forwarded-host": tailHost } });
    assert.equal(response.statusCode, 421);
    assert.equal(response.body, "");
  }
  const response = await ask({ headers: { ...tailnet, origin: "https://evil.example", "x-forwarded-host": "evil.example" } });
  assert.equal(response.statusCode, 403);
});

test("the PC proves the browser's address without changing existing loopback proofs", async () => {
  const identity = readIdentity(openPrivateFolder(home, { create: true }));
  assert.ok(identity);
  const challenge = "a".repeat(43);
  const proof = (headers: Record<string, string>, fields = {}) => server.inject({
    method: "POST", url: "/api/proof", headers, payload: { challenge, ...fields },
  });
  const loopback = { host, origin: address };
  for (const [headers, fields, expected] of [
    [loopback, {}, address], [loopback, { address: tailAddress }, tailAddress],
    [remote, { address: tailAddress }, tailAddress], [{ ...loopback, ...forwarded }, { address: tailAddress }, tailAddress],
    [{ ...loopback, "x-forwarded-host": tailHost }, { address: tailAddress }, tailAddress],
  ] as const) {
    const reply = await proof(headers, fields);
    assert.equal(reply.statusCode, 200);
    const { run, signature } = proofSchema.parse(reply.json());
    assert.ok(identity.proves(expected, run, challenge, signature));
    assert.equal(identity.proves(expected === address ? tailAddress : address, run, challenge, signature), false);
  }
  for (const headers of [remote, ...["tailscale-user-login", "x-forwarded-for", "forwarded", "x-real-ip", "via"].map(name => ({ ...loopback, [name]: "relay" }))]) {
    const reply = await proof(headers);
    assert.equal(reply.statusCode, 403);
    assert.equal(problemSchema.parse(reply.json()).error.code, "proof-address");
  }
  for (const value of [address, "https://my-pc.my-tailnet.ts.net:1", `https://evil.example:${port}`, `http://${tailHost}`]) {
    assert.equal((await proof(loopback, { address: value })).statusCode, 403, value);
  }
  assert.equal((await proof(remote, { address: `https://other.my-tailnet.ts.net:${port}` })).statusCode, 403);
  assert.equal((await proof(loopback, { address: 42 })).statusCode, 400);
});

test("a loopback proof binds the explicit address to a supplied forwarded host", async () => {
  for (const forwardedHost of [`other.my-tailnet.ts.net:${port}`, `${tailHost}, ${tailHost}`, ""]) {
    const reply = await server.inject({ method: "POST", url: "/api/proof", headers: { host, origin: address, "x-forwarded-host": forwardedHost },
      payload: { challenge: "a".repeat(43), address: tailAddress } });
    assert.equal(reply.statusCode, 403);
    assert.equal(problemSchema.parse(reply.json()).error.code, "proof-address");
  }
});

test("the receiver demo issues tickets only on direct loopback and refuses an explicit proof address", async (t) => {
  const demo = await startDemoServer({ home: newHome(), folder: build, receiverDemo: "live" });
  t.after(() => demo.stop());
  const own = { host: new URL(demo.address).host, origin: demo.address };
  const name = `demo.fixture.ts.net:${new URL(demo.address).port}`;
  const alias = `https://${name}`;
  const getDemo = (headers: Record<string, string>) => demo.server.inject({ url: "/demo", headers });
  const local = await getDemo(own);
  assert.match(String(local.headers.location), /#ticket=/);
  assert.equal((await getDemo({ ...own, ...forwarded })).statusCode, 403);
  assert.equal((await getDemo({ host: name, origin: alias, ...https })).statusCode, 421);
  const proof = await demo.server.inject({ method: "POST", url: "/api/proof", headers: own, payload: { challenge: "a".repeat(43), address: alias } });
  assert.equal(proof.statusCode, 400);
});

test("a tailnet Host requires the exact HTTPS forwarding marker", async () => {
  for (const headers of [{}, { "x-forwarded-proto": "http" }, { "x-forwarded-proto": "https, http" }]) {
    const response = await ask({ headers: { ...signedIn, host: tailHost, origin: tailAddress, ...headers } });
    assert.equal(response.statusCode, 421);
    assert.equal(response.body, "");
  }
});

test("a signed-in page reads the session, with headers that keep it out of other pages", async () => {
  const response = await ask({});
  assert.equal(response.statusCode, 200);
  assert.deepEqual(sessionSchema.parse(response.json()), { build: "0123456789ab", version: "4.0.0-preview.3", ready: false });
  const policy = String(response.headers["content-security-policy"]);
  assert.match(policy, /default-src 'none'.*frame-ancestors 'none'/);
  assert.doesNotMatch(policy, /unsafe/);
  assert.equal(response.headers["cache-control"], "no-store");
  assert.equal(response.headers["x-content-type-options"], "nosniff");
  assert.equal(response.headers["access-control-allow-origin"], undefined);
});

const WRONG_HOSTS = ["localhost", "evil.example", "127.0.0.1", `localhost:${new URL(address).port}`, `127.0.0.1:1`, `[::1]:${new URL(address).port}`, ""];
for (const wrong of WRONG_HOSTS) {
  for (const url of ["/", "/api/session", "/api/proof", "/absent", "/api/%zz"]) {
    test(`a wrong Host gets an empty refusal: "${wrong}" at ${url}`, async () => {
      const response = await ask({ url, headers: { ...signedIn, host: wrong } });
      assert.equal(response.statusCode, 421);
      assert.equal(response.body, "");
    });
  }
}

const REFUSED: readonly [string, InjectOptions, number, string][] = [
  ["a wrong Origin", { headers: { ...signedIn, origin: "http://127.0.0.1:1" } }, 403, "cross-site"],
  ["a null Origin", { headers: { ...signedIn, origin: "null" } }, 403, "cross-site"],
  ["no Origin on a write", { method: "POST", url: "/api/sign-out", headers: { ...withoutOrigin, "sec-fetch-site": "same-origin" }, payload: {} }, 403, "cross-site"],
  ["no Origin and no fetch metadata on a read", { headers: withoutOrigin }, 403, "cross-site"],
  ["a cross-site request", { headers: { ...signedIn, "sec-fetch-site": "cross-site" } }, 403, "cross-site"],
  ["a request from another port", { headers: { ...signedIn, "sec-fetch-site": "same-site" } }, 403, "cross-site"],
  ["a page that another site loads as a script", { url: "/app.js", headers: { host, "sec-fetch-site": "cross-site", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "script" } }, 403, "cross-site"],
  ["a page in another site's frame", { url: "/", headers: { host, "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "iframe" } }, 403, "cross-site"],
  ["a preflight from another site", { method: "OPTIONS", headers: { host, origin: "http://evil.example", "access-control-request-method": "POST" } }, 403, "cross-site"],
  ["a form post", { method: "POST", url: "/api/sign-out", headers: { ...signedIn, "content-type": "application/x-www-form-urlencoded" }, payload: "a=b" }, 415, "json-only"],
  ["a text post", { method: "POST", url: "/api/sign-out", headers: { ...signedIn, "content-type": "text/plain" }, payload: "{}" }, 415, "json-only"],
  ["a post without a type", { method: "POST", url: "/api/sign-out", headers: signedIn }, 415, "json-only"],
  ["the loopback origin on a tailnet host", { headers: { ...tailnet, origin: address } }, 403, "cross-site"],
  ["the tailnet origin on a loopback host", { headers: { ...signedIn, origin: tailAddress } }, 403, "cross-site"],
  ["another tailnet origin", { headers: { ...tailnet, origin: `https://other.my-tailnet.ts.net:${port}` } }, 403, "cross-site"],
  ["tailnet cross-site metadata", { headers: { ...tailnet, "sec-fetch-site": "cross-site" } }, 403, "cross-site"],
  ["a cross-site relay request", { headers: { ...signedIn, ...forwarded, "sec-fetch-site": "cross-site" } }, 403, "cross-site"],
  ["a non-JSON tailnet write", { method: "POST", url: "/api/sign-out", headers: tailnet }, 415, "json-only"],
  ["a tailnet request without a token", { headers: remote }, 401, "sign-in-needed"],
  ["Funnel on a tailnet host", { headers: { ...tailnet, "tailscale-funnel-request": "true" } }, 403, "forwarded"],
  ["Funnel through a loopback relay", { headers: { ...signedIn, "tailscale-funnel-request": "" } }, 403, "forwarded"],
  ["Funnel with an unreadable address", { url: "/api/%zz", headers: { ...tailnet, "tailscale-funnel-request": "true" } }, 403, "forwarded"],
  ["a valid command key on a tailnet host", { url: "/api/command/status", headers: { ...command, ...remote } }, 403, "forwarded"],
  ...["tailscale-user-login", "x-forwarded-for", "forwarded", "x-real-ip", "via"].map((name): [string, InjectOptions, number, string] =>
    [`a valid command key through ${name}`, { url: "/api/command/status", headers: { ...command, [name]: "relay" } }, 403, "forwarded"]),
  ["no token", { headers: { host, origin: address } }, 401, "sign-in-needed"],
  ["a token from another server", { headers: { ...signedIn, authorization: `Bearer ${"a".repeat(43)}` } }, 401, "session-ended"],
  ["a token in the address", { url: `/api/session?token=${signedIn["authorization"]?.slice(7) ?? ""}`, headers: { host, origin: address } }, 401, "sign-in-needed"],
  ["a token that looks like a command's key", { url: "/api/command/status" }, 401, "sign-in-needed"],
  ["a wrong command key", { method: "POST", url: "/api/command/ticket", headers: { ...command, authorization: `Upshot-Command ${"a".repeat(43)}` }, payload: {} }, 401, "sign-in-needed"],
  ["a command's key on a page's route", { headers: command }, 401, "sign-in-needed"],
  ["an unknown route without a token", { url: "/api/absent", headers: { host, origin: address } }, 401, "sign-in-needed"],
  ["an unknown route with a token", { url: "/api/absent" }, 404, "not-found"],
  ["an unknown field", { method: "POST", url: "/api/sign-out", payload: { extra: 1 } }, 400, "invalid-request"],
  ["a body that is not JSON", { method: "POST", url: "/api/sign-out", headers: { ...signedIn, "content-type": "application/json" }, payload: "{" }, 400, "invalid-request"],
  ["a body that would change a prototype", { method: "POST", url: "/api/sign-out", headers: { ...signedIn, "content-type": "application/json" }, payload: '{"__proto__":{}}' }, 400, "invalid-request"],
  ["an oversized body", { method: "POST", url: "/api/sign-out", payload: { text: "x".repeat(64 * 1024) } }, 413, "too-large"],
  ["an address that cannot be read", { url: "/api/%zz" }, 400, "invalid-request"],
  ["a tailnet address that cannot be read", { url: "/api/%zz", headers: tailnet }, 400, "invalid-request"],
];
for (const [label, options, status, code] of REFUSED) {
  test(`refused: ${label}`, async () => {
    const response = await ask(options);
    assert.equal(response.statusCode, status);
    const { error } = problemSchema.parse(response.json());
    assert.equal(error.code, code);
    assert.doesNotMatch(response.body, /FST_|node_modules|[\\/]app[\\/]|\n\s+at /, "no internal detail");
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(response.headers["access-control-allow-origin"], undefined);
  });
}

test("a browser's own read needs no Origin when its metadata says same origin", async () => {
  const response = await ask({ headers: { ...withoutOrigin, "sec-fetch-site": "same-origin" } });
  assert.equal(response.statusCode, 200);
});

test("a person can follow a link to the page, also to an address that only the client knows", async () => {
  const navigation = { host, "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
  for (const url of ["/", "/project/atlas"]) {
    const response = await ask({ url, headers: navigation });
    assert.equal(response.statusCode, 200);
    assert.match(response.body, /The page/);
    assert.equal(response.headers["content-type"], "text/html; charset=utf-8");
  }
  assert.equal((await ask({ url: "/api/session", headers: navigation })).statusCode, 403);
});

test("a file is compressed for a browser that takes it, and is not sent again when it is the same", async () => {
  const response = await ask({ url: "/app.js", headers: { host, "accept-encoding": "br, gzip" } });
  assert.equal(response.headers["content-encoding"], "gzip");
  assert.equal((await ask({ url: "/app.js", headers: { host, "accept-encoding": "gzip;q=0" } })).body, "// the script\n");
  const again = await ask({ url: "/app.js", headers: { host, "if-none-match": String(response.headers.etag) } });
  assert.equal(again.statusCode, 304);
  assert.equal(again.body, "");
});

test("a ticket works once, and not after 30 seconds", async () => {
  const trade = (ticket: string) => server.inject({ method: "POST", url: "/api/sign-in", headers: { host, origin: address }, payload: { ticket } });
  const ticket = await newTicket();
  time += 29_999;
  assert.equal((await trade(ticket)).statusCode, 200);
  for (const refused of [ticket, "a".repeat(43)]) {
    const response = await trade(refused);
    assert.equal(response.statusCode, 401);
    assert.equal(problemSchema.parse(response.json()).error.code, "ticket-refused");
  }
  const late = await newTicket();
  time += 30_000;
  assert.equal((await trade(late)).statusCode, 401);
});

test("one session writes at most 120 times a minute, and another is not slowed down", async () => {
  const [busy, calm] = [await signIn(), await signIn()];
  const write = (headers: Record<string, string>) => server.inject({ method: "POST", url: "/api/sign-out", headers, payload: { extra: 1 } });
  for (let count = 0; count < 120; count += 1) assert.equal((await write(busy)).statusCode, 400);
  const refused = await write(busy);
  assert.equal(refused.statusCode, 429);
  assert.equal(problemSchema.parse(refused.json()).error.code, "too-many-writes");
  assert.equal((await write(calm)).statusCode, 400);
  assert.equal((await ask({ headers: busy })).statusCode, 200, "reading still works");
  time += 60_000;
  assert.equal((await write(busy)).statusCode, 400);
});

test("sign-out ends one session and says so, and the command ends every session", async () => {
  const [first, second] = [await signIn(), await signIn()];
  const codeFor = async (headers: Record<string, string>) => {
    const response = await ask({ headers });
    return response.statusCode === 200 ? "works" : problemSchema.parse(response.json()).error.code;
  };
  assert.equal((await server.inject({ method: "POST", url: "/api/sign-out", headers: first, payload: {} })).statusCode, 200);
  assert.deepEqual([await codeFor(first), await codeFor(second)], ["signed-out", "works"]);
  const ended = await server.inject({ method: "POST", url: "/api/command/sign-out", headers: command, payload: {} });
  assert.equal(ended.statusCode, 200);
  assert.deepEqual([await codeFor(second), await codeFor(signedIn)], ["signed-out", "signed-out"]);
});

test("a real connection without a Host, or with broken HTTP, gets no detail", async () => {
  const send = (text: string) => new Promise<string>((resolve, reject) => {
    let answer = "";
    const socket = connect(Number(new URL(address).port), "127.0.0.1", () => socket.write(text));
    socket.on("data", (data) => { answer += data.toString(); }).once("close", () => { resolve(answer); }).once("error", reject);
  });
  assert.match(await send("GET / HTTP/1.0\r\n\r\n"), /^HTTP\/1\.1 421 [^]*\r\n\r\n$/);
  assert.match(await send("GET / HTTP/1.1\r\nConnection: close\r\n\r\n"), /^HTTP\/1\.1 4/);
  assert.doesNotMatch(await send("nonsense\r\n\r\n"), /\bat |node_modules/);
  for (const [target, extra] of [["/", "hOsT: other.example\r\n"], ["/", `HOST: ${host}\r\n`], [`${address}/`, ""], ["*", ""]] as const) {
    const response = await send(`GET ${target} HTTP/1.1\r\nHost: ${host}\r\n${extra}Connection: close\r\n\r\n`);
    assert.match(response, /^HTTP\/1\.1 421 [^]*\r\n\r\n$/, `${target} ${extra}`);
  }
});

test("a server that stops refuses as carefully as before, and takes no new work", async () => {
  const { stop, release } = heldStop();
  const stopping = await start({ stop });
  const { port, host: own } = new URL(stopping.address);
  const connection = async () => {
    const socket = connect(Number(port), "127.0.0.1");
    await new Promise<void>((resolve, reject) => { socket.once("connect", resolve).once("error", reject); });
    return (text: string) => new Promise<string>((resolve, reject) => {
      socket.once("data", (data) => { resolve(data.toString()); }).once("error", reject).write(text);
    });
  };
  const unfinished = await connection();
  const connections = await Promise.all(Array.from({ length: 6 }, connection));
  const write = `Origin: ${stopping.address}\r\nContent-Type: application/json\r\n`;
  // Waits for its body, so that the server is busy for a while after its port closed.
  await unfinished(`POST /api/proof HTTP/1.1\r\nHost: ${own}\r\n${write}Content-Length: 9\r\nExpect: 100-continue\r\n\r\n`);
  const done = stopping.stop();
  for (const step of ["while a stream closes", "while requests finish"]) {
    const [first, second, third] = connections.splice(0, 3);
    assert.ok(first !== undefined && second !== undefined && third !== undefined);
    const wrong = await first("GET /api/session HTTP/1.1\r\nHost: evil.example\r\n\r\n");
    assert.match(wrong, /^HTTP\/1\.1 421 [^]*\r\n\r\n$/, `${step}: an empty refusal`);
    assert.match(wrong, /content-security-policy: default-src 'none'/, step);
    assert.match(await second(`GET /api/session HTTP/1.1\r\nHost: ${own}\r\nOrigin: http://evil.example\r\n\r\n`), /^HTTP\/1\.1 403 /, step);
    const proof = `{"challenge":"${"a".repeat(43)}"}`;
    const refused = await third(`POST /api/proof HTTP/1.1\r\nHost: ${own}\r\n${write}Content-Length: ${String(proof.length)}\r\n\r\n${proof}`);
    assert.match(refused, /^HTTP\/1\.1 503 [^]*x-content-type-options: nosniff/, step);
    assert.match(refused, /"error":\{"code":"stopping","message":"The dashboard's server is stopping\./, step);
    release();
    // Its port closes as soon as the requests have their turn.
    for (let open = stopping.server.server.listening; open; open = stopping.server.server.listening) await new Promise((resolve) => { setImmediate(resolve); });
  }
  void unfinished("{}").catch(() => undefined);
  await done;
});
