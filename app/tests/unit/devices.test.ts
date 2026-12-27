import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer as standIn, request } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { run } from "../../cli/index.ts";
import { openDemoCore } from "../../server/data/index.ts";
import { openDatabase } from "../../server/database/index.ts";
import * as devices from "../../server/devices/index.ts";
import { noBody, route } from "../../server/http/index.ts";
import { Identity, randomText } from "../../server/identity/index.ts";
import { createServer, routesOf } from "../../server/listener/index.ts";
import { openMachines, paths } from "../../server/machines/index.ts";
import { begin } from "../../server/machines/channel.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { proofSchema, signInSchema } from "../../shared/sign-in.ts";
import { build, BUILD_INFO, newHome, start } from "./fixtures.ts";

const owner = "person@example.test";
const host = "machine.example.ts.net:8443";
const origin = `https://${host}`;
const headers = { host, origin, "tailscale-user-login": owner };
const day = 86_400_000;

async function phone(t: TestContext, machines = false) {
  const home = newHome();
  const data = openDemoCore({ home, ...BUILD_INFO });
  const stop = new CleanStop();
  const identity = new Identity();
  const sessions = new PcSessions();
  let time = data.now();
  const now = () => time;
  const logged: string[] = [];
  const parts = { data, stop, now, log: (event: string, details?: object) => { logged.push(JSON.stringify({ event, details })); }, identity, sessions, run: randomUUID(), folder: build,
    process: { home, built: build, launched: false, stop: () => undefined } };
  const routes = routesOf(parts, () => null, BUILD_INFO);
  const sharing = machines ? openMachines({ ...parts, data: { ...data, isDemo: false } }, () => origin) : undefined;
  if (sharing) routes.push(...sharing.senderRoutes);
  routes.push(route({ method: "GET", path: "/api/new", body: noBody, handle: () => ({}) }));
  stop.add("database", data.close);
  const pcData = openDemoCore({ home: newHome(), ...BUILD_INFO });
  stop.add("database", pcData.close);
  const pc = createServer({ ...parts, data: pcData });
  const address = await pc.listen({ host: "127.0.0.1", port: 0 });
  t.after(() => stop.run(pc));
  assert.ok("Pairing" in devices, "the phone needs separate pairing sessions");
  const paired = new devices.Pairing(data.database, now, () => undefined);
  const server = createServer({ ...parts, listener: "phone", phone: { owner, origin, paired, routes, ready: () => true, observe: () => undefined } });
  await server.ready();
  t.after(() => server.close());
  const pair = (code: string) => server.inject({ method: "POST", url: "/api/pair", headers, payload: { code, name: "<My phone>" } });
  const token = async () => signInSchema.parse((await pair(paired.issue())).json()).token;
  const read = (key: string) => server.inject({ method: "GET", url: "/api/plan-text", headers: { ...headers, authorization: `Bearer ${key}` } });
  return { server, pc, logged, data, address, sessions, paired, routes, identity, pair, token, read, sharing, advance: (ms: number) => { time += ms; } };
}

test("a device has only shared routes and accepts only its own tokens", async (t) => {
  const { server, pc, address, sessions, token, read, routes } = await phone(t);
  const key = await token();
  for (const { method, path: url, audience } of routes) {
    assert.equal(server.hasRoute({ method, url }), audience === "pc-and-phone", url);
    if (audience !== "pc") continue;
    const response = await server.inject({ method, url, headers: { ...headers, authorization: `Bearer ${key}` }, ...(method === "GET" ? {} : { payload: {} }) });
    assert.equal(response.statusCode, 404, url);
  }
  const ticket = sessions.createTicket();
  assert.equal((await read(ticket)).statusCode, 401);
  const pcToken = sessions.trade(ticket);
  assert.ok(pcToken);
  assert.equal((await read(pcToken)).statusCode, 401);
  assert.equal((await pc.inject({ method: "GET", url: "/api/session", headers: { origin: address, host: new URL(address).host, authorization: `Bearer ${key}` } })).statusCode, 401);
  assert.equal((await server.inject({ method: "GET", url: "/api/events", headers })).statusCode, 401);
});

test("machine messages use exact write-only device routes, owner, origin and proof", async t => {
  const { server, pc, token, identity, sharing, advance } = await phone(t, true);
  assert.ok(sharing?.receiver);
  sharing.receiver.invite(origin, "Office");
  const sender = new Identity();
  const challenge = await begin(sender, origin, identity.publicKey, { kind: "pair" });
  const payload = challenge.opening;
  assert.equal(pc.hasRoute({ method: "POST", url: paths.hello }), false);
  assert.equal(server.hasRoute({ method: "GET", url: paths.hello }), false);
  const post = (headers: Record<string, string>, url: string = paths.hello) => server.inject({ method: "POST", url, headers, payload });
  const phoneToken = await token();
  for (const outside of [
    { ...headers, "tailscale-user-login": "stranger" },
    { ...headers, "tailscale-funnel-request": "true" },
    { ...headers, origin: "https://other.example.ts.net:8443" },
    { ...headers, authorization: "Bearer " + phoneToken },
    { ...headers, authorization: "Upshot-Command " + randomText() },
    { ...headers, "sec-fetch-site": "same-origin" },
  ]) assert.equal((await post(outside)).statusCode, 403);
  assert.equal((await post({ ...headers, host: "other.example.ts.net:8443" })).statusCode, 421);
  assert.equal((await post(headers, paths.hello + "?unexpected=1")).statusCode, 403);
  const oversized = await server.inject({ method: "POST", url: paths.hello, headers, payload: { text: "x".repeat(65_536) } });
  assert.equal(oversized.statusCode, 413);
  const opened = await post(headers);
  assert.equal(opened.statusCode, 200);
  const channel = challenge.finish(opened.json());
  advance(15_001);
  const late = await server.inject({
    method: "POST", url: paths.exchange, headers,
    payload: await channel.seal("request", 1, { action: "check" }),
  });
  assert.equal(late.statusCode, 403);
  assert.equal((await server.inject({ method: "GET", url: "/api/events", headers })).statusCode, 401);
});

test("machine administration requires a local PC browser session and code responses are private", async t => {
  const { server, pc, address, sessions, token } = await phone(t);
  const url = "/api/settings/machines";
  const local = { origin: address, host: new URL(address).host };
  const pcKey = sessions.trade(sessions.createTicket());
  assert.ok(pcKey);
  const phoneKey = await token();
  const read = (key: string) => pc.inject({ method: "GET", url, headers: { ...local, authorization: "Bearer " + key } });
  assert.equal((await read(phoneKey)).statusCode, 401);
  assert.equal((await server.inject({ method: "GET", url, headers: { ...headers, authorization: "Bearer " + phoneKey } })).statusCode, 404);
  const state = await read(pcKey);
  assert.equal(state.statusCode, 200);
  assert.equal(state.headers["cache-control"], "no-store");
});

test("even files and proof need the exact Serve host, owner and no Funnel, then the browser origin", async (t) => {
  const { server, identity } = await phone(t);
  const challenge = randomText();
  const proof = (values: Record<string, string>) => server.inject({ method: "POST", url: "/api/proof", headers: values, payload: { challenge } });
  const wrong = await proof({ host: "changed" });
  assert.equal(wrong.statusCode, 421);
  assert.equal(wrong.body, "");
  for (const values of [{ host, origin }, { ...headers, "tailscale-user-login": "other" }, { ...headers, "tailscale-funnel-request": "true" },
    { ...headers, origin: "http://127.0.0.1" }, { ...headers, "sec-fetch-site": "cross-site" }]) {
    assert.equal((await proof(values)).statusCode, 403);
    assert.equal((await server.inject({ method: "GET", url: "/", headers: values })).statusCode, 403);
  }
  const { run, signature } = proofSchema.parse((await proof(headers)).json());
  assert.ok(identity.proves(origin, run, challenge, signature));
  assert.equal((await server.inject({ method: "POST", url: "/api/proof", headers, payload: { challenge, address: origin } })).statusCode, 400);
});

test("pairing has one code, two minutes, five guesses and only one winner", async (t) => {
  const { paired, pair, advance } = await phone(t);
  assert.equal((await pair("ABCDEF")).statusCode, 404);
  const old = paired.issue();
  const current = paired.issue();
  assert.match(current, /^[A-Z2-9]{6}$/);
  assert.equal((await pair(old)).statusCode, 403);
  for (let attempt = 1; attempt < 5; attempt++) assert.equal((await pair("000000")).statusCode, 403);
  assert.equal((await pair(current)).statusCode, 404);
  assert.equal(paired.state.kind, "cancelled");
  const expires = paired.issue();
  advance(120_000);
  assert.equal((await pair(expires)).statusCode, 404);
  const last = paired.issue();
  const results = await Promise.all([pair(last), pair(last)]);
  assert.deepEqual(results.map((one) => one.statusCode).sort(), [200, 404]);
  assert.equal((await pair(last)).statusCode, 404);
});

test("only hashes survive and removal ends a session immediately, idle phones expire after 30 days", async (t) => {
  const { paired, token, read, advance, data } = await phone(t);
  const key = await token();
  assert.ok(!JSON.stringify(data.database.read((sql) => sql.prepare("SELECT * FROM phones").all())).includes(key));
  const found = paired.find(key);
  assert.ok(typeof found !== "string");
  assert.equal(found.device, "<My phone>");
  assert.equal(found.audience, "phone");
  let closed = false;
  found.onEnd(() => { closed = true; });
  const device = paired.list()[0];
  assert.ok(device);
  paired.remove(device.id);
  assert.equal(paired.state.kind, "idle");
  assert.equal(closed, true);
  assert.equal(found.isOpen(), false);
  assert.equal((await read(key)).statusCode, 401);
  const other = await token();
  advance(29 * day);
  assert.equal(typeof paired.find(other), "object");
  advance(30 * day);
  assert.equal((await read(other)).statusCode, 401);
});

test("phone commands need the PC server and a temporary home can never run Tailscale", async () => {
  const home = newHome();
  const command = (action: string) => run(["dashboard", "phone", action], { home, folder: build });
  assert.match((await command("status")).stderr, /open the dashboard/i);
  await start({ home });
  assert.match((await command("on")).stderr, /home folder/);
});

class Fake {
  mode = "ok";
  readonly hung = Promise.withResolvers<undefined>();
  port = 0;
  calls: string[] = [];
  login = owner;
  name = "machine.example.ts.net";
  originOf = (dns: string) => `https://${dns}:8443`;
  program = (args: readonly string[], signal: AbortSignal): Promise<string> => {
    const command = args.join(" ");
    this.calls.push(command);
    if (this.mode === "missing") return Promise.reject(new Error("missing"));
    if (command === "status --json") return Promise.resolve(JSON.stringify({
      BackendState: this.mode === "out" ? "NeedsLogin" : "Running", CertDomains: this.mode === "no-https" ? [] : [this.name],
      Self: { DNSName: this.name + ".", UserID: 8, Tags: this.mode === "tagged" ? ["tag:server"] : [] }, User: { 8: { LoginName: this.login } },
    }));
    if (command === "serve status --json") {
      if (this.mode === "hang") {
        this.hung.resolve(undefined);
        return new Promise((_resolve, reject) => signal.addEventListener("abort", () => { reject(new Error("late")); }));
      }
      if (this.mode === "broken") return Promise.resolve("?");
      const proxy = this.mode === "changed" ? 1234 : this.port;
      return Promise.resolve(JSON.stringify({
        TCP: proxy || this.mode === "used" ? { 8443: { HTTPS: true } } : {},
        Web: proxy ? { [host]: { Handlers: { "/": { Proxy: `http://127.0.0.1:${String(proxy)}` } } } } : {},
        AllowFunnel: this.mode === "funnel" ? { [host]: true } : {},
      }));
    }
    if (this.mode === "denied") return Promise.reject(new Error("denied"));
    this.port = command.endsWith(" off") ? 0 : Number(command.split(":").at(-1));
    if (this.mode === "lost") return Promise.reject(new Error("no reply"));
    if (this.mode === "replaced") this.port = 1234;
    return Promise.resolve("");
  };
  probe = (address: string, marker: string, signal: AbortSignal) => new Promise<unknown>((resolve, reject) => {
    assert.equal(address, origin);
    const call = request({ host: "127.0.0.1", port: this.port, method: "POST", path: "/api/proof", signal,
      headers: { host: this.mode === "host" ? "changed" : host, origin, "x-upshot-check": marker, "content-type": "application/json",
        ...(this.mode === "anonymous" ? {} : { "tailscale-user-login": owner }) } }, (response) => {
      let text = "";
      response.on("data", (part: Buffer) => { text += part.toString(); });
      response.on("end", () => { resolve(this.mode === "bad-proof" || !text ? null : JSON.parse(text)); });
    });
    call.on("error", reject).end(JSON.stringify({ challenge: marker }));
  });
}

async function setup() {
  const home = newHome();
  const network = new Fake();
  const running = await start({ home, network });
  const cli = (...args: string[]) => run(["dashboard", "phone", ...args], { home, folder: build });
  const enable = async () => {
    const preview = await cli("on");
    const port = /127\.0\.0\.1:(\d+)/.exec(preview.stdout)?.[1];
    assert.ok(port, JSON.stringify(preview));
    assert.equal(network.port, 0);
    assert.ok(preview.stdout.includes("tailscale serve --bg --https=8443 http://127.0.0.1:" + port + " off"));
    assert.ok(preview.stdout.includes("upshot dashboard phone on --confirm " + port));
    return cli("on", "--confirm", port);
  };
  return { network, cli, enable, running, home };
}

test("phone on explains unmet requirements, shows one exact change and never replaces another service", async () => {
  const { network, cli, enable } = await setup();
  for (const [state, reason] of [["missing", /install/i], ["out", /sign in/i], ["no-https", /HTTPS/], ["tagged", /tagged/], ["used", /use/], ["broken", /read/], ["funnel", /Funnel/]] as const) {
    network.mode = state;
    assert.match((await cli("on")).stderr, reason);
    assert.equal(network.port, 0);
  }
  network.mode = "denied";
  assert.match((await enable()).stderr, /denied/);
  network.mode = "ok";
  assert.equal((await enable()).code, 0);
  const port = network.port;
  assert.ok(network.calls.includes(`serve --bg --https=8443 http://127.0.0.1:${String(port)}`));
  network.mode = "changed";
  assert.match((await cli("status")).stderr, /changed|use/);
  assert.match((await turnOff(cli, port)).stdout, /is off/);
  assert.ok(!network.calls.some((call) => call.endsWith(" off")));
  assert.ok(!network.calls.some((call) => /reset|funnel/i.test(call)));
});

test("the real path must show the intended host, login and proof, and status rechecks it", async () => {
  const { network, enable, cli } = await setup();
  network.mode = "host";
  assert.match((await enable()).stderr, /changed/);
  for (const [state, reason] of [["anonymous", /login/], ["bad-proof", /proof/], ["broken", /read/], ["funnel", /Funnel/]] as const) {
    network.mode = state;
    assert.match((await cli("status")).stderr, reason);
    await assert.rejects(fetch(`http://127.0.0.1:${String(network.port)}/`));
  }
  network.mode = "ok";
  assert.match((await cli("status")).stdout, /on/);
  network.name = "renamed.example.ts.net";
  assert.match((await cli("status")).stderr, /changed/);
  network.name = "machine.example.ts.net";
  const port = network.port;
  assert.match((await cli("off")).stdout, /--confirm/);
  assert.equal((await cli("off", "--confirm", String(port))).code, 0);
  assert.deepEqual(network.calls.slice(-3), [`serve --bg --https=8443 http://127.0.0.1:${String(port)} off`, "status --json", "serve status --json"]);
});

test("a hung Serve check cuts access at its deadline and retries after 5, 15, then 60 seconds", async (t) => {
  const { network, cli, enable } = await setup();
  assert.equal((await enable()).code, 0);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  network.mode = "hang";
  const pending = cli("status");
  const before = network.calls.length;
  await network.hung.promise;
  assert.equal(network.calls.length, before + 2);
  t.mock.timers.tick(8000);
  assert.match((await pending).stderr, /time/);
  await assert.rejects(fetch(`http://127.0.0.1:${String(network.port)}/`));
  network.mode = "broken";
  for (const ms of [5000, 15000, 60000]) {
    const count = network.calls.length;
    t.mock.timers.tick(ms - 1);
    assert.equal(network.calls.length, count);
    t.mock.timers.tick(1);
    await new Promise<void>((resolve) => { setImmediate(resolve); });
    assert.equal(network.calls.length, count + 2);
  }
});

test("malformed, ambiguous or foreground public forwarding cannot authorize a change", async () => {
  const { network, cli } = await setup();
  const normal = network.program;
  for (const unsafe of [{ unknown: true }, { Foreground: { another: { AllowFunnel: { [host]: true } } } }, { AllowFunnel: { [host]: "true" } }]) {
    network.program = (args, signal) => args[0] === "serve" ? Promise.resolve(JSON.stringify(unsafe)) : normal(args, signal);
    assert.equal((await cli("on")).code, 1);
  }
});

test("a request without an active code gets the same empty refusal even with malformed input", async (t) => {
  const { server, logged, paired, pair } = await phone(t);
  const missing = await server.inject({ method: "POST", url: "/api/pair", headers, payload: {} });
  assert.equal(missing.statusCode, 404);
  assert.equal(missing.body, "");
  const code = paired.issue();
  const key = signInSchema.parse((await pair(code)).json()).token;
  for (const secret of [code, key, owner, host]) assert.ok(!logged.join("").includes(secret));
});

test("the PC can abandon a preview and a stale confirmation cannot change Serve", async () => {
  const { cli, network, running, home: runningHome } = await setup();
  const preview = await cli("on");
  const port = /:(\d+)/.exec(preview.stdout)?.[1] ?? "";
  assert.ok(port);
  const { server, address } = running;
  const login = await run(["dashboard", "--no-open"], { home: runningHome, folder: build });
  const pc = { host: new URL(address).host, origin: address };
  const trade = await server.inject({ method: "POST", url: "/api/sign-in", headers: pc, payload: { ticket: login.stdout.split("#ticket=")[1] } });
  const token = signInSchema.parse(trade.json()).token;
  const cancel = await server.inject({ method: "POST", url: "/api/devices/access", headers: { ...pc, authorization: "Bearer " + token }, payload: { action: "cancel" } });
  assert.equal(cancel.statusCode, 200);
  assert.equal((await cli("on", "--confirm", port)).code, 1);
  assert.equal(network.port, 0);
});

test("a stranger on the device port at startup revokes every pairing and receives no request", async (t) => {
  const { cli, enable, network, running, home } = await setup();
  assert.equal((await enable()).code, 0);
  const database = openDatabase(join(home, ".upshot-dashboard/app"));
  database.write("devices", (sql) => sql.prepare("INSERT INTO phones VALUES (?,?,?,?,?)")
    .run("a".repeat(64), "b".repeat(64), "pocket", Date.now(), Date.now()));
  database.close();
  await running.stop();
  let asked = false;
  const other = standIn((_request, response) => { asked = true; response.end(); });
  await new Promise<void>((resolve, reject) => { other.once("error", reject).listen(network.port, "127.0.0.1", resolve); });
  t.after(() => { other.close(); });
  network.mode = "denied";
  const restarted = await start({ home, network });
  assert.match((await settled(cli)).stderr, /another program.*rule may remain/i);
  assert.ok(network.port);
  network.mode = "ok";
  assert.match((await cli("status")).stderr, /another program/i);
  assert.equal(network.port, 0);
  await restarted.stop();
  await start({ home, network });
  assert.match((await settled(cli)).stderr, /another program/i);
  assert.match((await cli("on")).stdout, /--confirm/);
  const after = openDatabase(join(home, ".upshot-dashboard/app"));
  assert.equal(after.read((sql) => sql.prepare("SELECT * FROM phones").all()).length, 0);
  after.close();
  assert.equal(asked, false);
  assert.ok(!(await readFile(join(home, ".upshot-dashboard/app/server.log"), "utf8")).includes(host));
});

type Setup = Awaited<ReturnType<typeof setup>>;

async function settled(cli: Setup["cli"]) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const result = await cli("status");
    if (!result.stderr.includes("in progress")) return result;
  }
  throw new Error("The startup check did not settle.");
}

async function turnOff(cli: Setup["cli"], port: number) {
  const preview = await cli("off");
  assert.match(preview.stdout, /--confirm/);
  return cli("off", "--confirm", String(port));
}

test("off survives a new identity, even when an old DNS rule needs manual removal", async () => {
  for (const change of ["name", "login"]) {
    const { enable, cli, network } = await setup();
    assert.equal((await enable()).code, 0);
    if (change === "name") network.name = "renamed.example.ts.net";
    else network.login = "another@example.test";
    const result = await turnOff(cli, network.port);
    assert.match(result.stderr, /off.*rule may remain/i);
    if (change === "name") assert.match(result.stderr, /old name/);
    assert.ok(!network.calls.some((command) => command.endsWith(" off")));
    network.port = 0;
    assert.match((await cli("status")).stdout, /is off/);
    assert.match((await cli("on")).stdout, /--confirm/);
  }
});

test("confirmed off stays off through failed checks and restarts, then removes only our rule", async () => {
  for (const mode of ["missing", "out", "funnel", "broken", "denied"]) {
    const { enable, cli, network, running, home } = await setup();
    assert.equal((await enable()).code, 0);
    const port = network.port;
    network.mode = mode;
    const result = await turnOff(cli, port);
    assert.match(result.stderr, /off.*rule may remain/i);
    await assert.rejects(fetch(`http://127.0.0.1:${String(port)}/`));
    assert.equal(network.port, port);
    await running.stop();
    await start({ home, network });
    assert.match((await settled(cli)).stderr, /off.*rule may remain/i);
    network.mode = "ok";
    assert.match((await cli("status")).stdout, /is off/);
    assert.equal(network.port, 0);
    await assert.rejects(fetch(`http://127.0.0.1:${String(port)}/`));
  }
});

test("an on command that changed Serve but lost the reply leaves a recoverable rule", async () => {
  const { enable, cli, network, running, home } = await setup();
  network.mode = "lost";
  assert.equal((await enable()).code, 1);
  assert.ok(network.port);
  await running.stop();
  network.mode = "ok";
  await start({ home, network });
  assert.match((await settled(cli)).stdout, /is off/);
  assert.equal(network.port, 0);
  assert.match((await cli("on")).stdout, /--confirm/);
});

test("a replacement during on belongs to someone else and leaves access off", async () => {
  const { enable, cli, network } = await setup();
  network.mode = "replaced";
  assert.match((await enable()).stderr, /in use/);
  assert.equal(network.port, 1234);
  assert.match((await cli("off")).stdout, /is off/);
  assert.ok(!network.calls.some((command) => command.endsWith(" off")));
  network.port = 0;
  assert.match((await cli("on")).stdout, /--confirm/);
});

test("off never removes a matching target with extra settings", async () => {
  const { enable, cli, network } = await setup();
  assert.equal((await enable()).code, 0);
  const original = network.program;
  network.program = (args, signal) => args.join(" ") === "serve status --json" ? Promise.resolve(JSON.stringify({
    TCP: { 8443: { HTTPS: true } }, Web: { [host]: { Handlers: { "/": {
      Proxy: "http://127.0.0.1:" + String(network.port), AddHeaders: { key: "value" },
    } } } },
  })) : original(args, signal);
  assert.match((await turnOff(cli, network.port)).stderr, /rule may remain/);
  assert.ok(!network.calls.some((command) => command.endsWith(" off")));
});

test("previewing off cannot postpone a scheduled security check", async (t) => {
  const { enable, network, cli } = await setup();
  assert.equal((await enable()).code, 0);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  assert.equal((await cli("status")).code, 0);
  t.mock.timers.tick(59_000);
  assert.match((await cli("off")).stdout, /--confirm/);
  network.mode = "funnel";
  const count = network.calls.length;
  t.mock.timers.tick(1000);
  await new Promise<void>((resolve) => { setImmediate(resolve); });
  assert.equal(network.calls.length, count + 2);
});

test("phone access offers a port below the automatic range and retries safely after a collision", async () => {
  const { cli, network, enable } = await setup();
  let port = 0;
  for (let i = 0; i < 16; i += 1) {
    const preview = await cli("on");
    port = Number(/--confirm (\d+)/.exec(preview.stdout)?.[1]);
    assert.ok(port >= 30000 && port < 32768, String(port));
  }
  const other = standIn();
  await new Promise<void>((resolve, reject) => { other.once("error", reject).listen(port, "127.0.0.1", resolve); });
  try {
    const result = await cli("on", "--confirm", String(port));
    assert.equal(result.code, 1);
    assert.match(result.stderr, /holds the device port.*try again/i);
    assert.equal(network.port, 0);
    assert.ok(!network.calls.some((call) => call.startsWith("serve --")));
  } finally {
    await new Promise<void>((resolve) => other.close(() => { resolve(); }));
  }
  assert.equal((await enable()).code, 0);
  assert.ok(network.port);
});
