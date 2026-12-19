import assert from "node:assert/strict";
import { connect, type Socket } from "node:net";
import { join } from "node:path";
import { after, test, type TestContext } from "node:test";

import { PcSessions, type Session } from "../../server/sessions/index.ts";
import type { SectionContent, StreamEvent } from "../../shared/sections.ts";
import { problemSchema } from "../../shared/sign-in.ts";
import { type DemoServer, type DemoServerOptions, startDemoServer } from "./demo-server.ts";
import { BUILD_INFO, build, newHome, stopAtEnd } from "./fixtures.ts";
import { authorize, openStream } from "./stream-fixture.ts";

const HEARTBEAT = 15_000;
const MEGABYTE = 1024 * 1024;
async function start(options: Partial<DemoServerOptions> = {}): Promise<DemoServer> {
  const server = await startDemoServer({ home: join(newHome(), "demo"), folder: build, ...options });
  stopAtEnd(server);
  return server;
}

function signIn({ sessions }: DemoServer): string {
  const token = sessions.trade(sessions.createTicket());
  assert.ok(token !== null);
  return token;
}

const overview = (verified: number): SectionContent => ({ name: "overview", data: { projects: [], activeCount: { coverage: "complete", verified } } });
const isOverview = (verified: number) => (event: StreamEvent) => event.event === "section" && event.section.name === "overview" && event.section.data.activeCount.verified === verified;
const isReady = (event: StreamEvent) => event.event === "ready";
const isHeartbeat = (event: StreamEvent) => event.event === "heartbeat";

/** Lets time pass for the server's timers only. The connections stay real. */
function holdTimers(context: TestContext): (milliseconds: number) => void {
  context.mock.timers.enable({ apis: ["setInterval"] });
  return (milliseconds) => { context.mock.timers.tick(milliseconds); };
}

test("a stream says which server it is, sends every section, and then each change whole", async () => {
  const server = await start();
  const stream = await openStream(server.address, signIn(server));
  await stream.until(isReady);
  const [hello, ...others] = stream.events;
  const run = server.data.sections.get("server");
  assert.ok(run?.name === "server");
  assert.deepEqual(hello, { event: "hello", runId: run.data.runId, build: BUILD_INFO.build, now: "2026-12-19T14:32:00.000Z", isDemo: true });
  assert.deepEqual(others, [...server.data.sections.list("pc").map((section) => ({ event: "section", section })), { event: "ready" }]);

  server.data.sections.set(overview(41));
  server.data.sections.set(overview(42));
  await stream.until(isOverview(42));
  assert.deepEqual(stream.events.slice(others.length + 1).map((event) => event.event === "section" ? event.section.revision : null), [2, 3].map((step) => step + (revisionOf(others) - 1)));
  stream.leave();
});

function revisionOf(events: readonly StreamEvent[]): number {
  const found = events.find((event) => event.event === "section" && event.section.name === "overview");
  return found?.event === "section" ? found.section.revision : 0;
}

test("a stream needs a session, and is not kept by any store", async () => {
  const server = await start();
  const refused = await fetch(`${server.address}/api/events`, { headers: { origin: server.address } });
  assert.equal(refused.status, 401);
  const leaving = new AbortController();
  const response = await fetch(`${server.address}/api/events`, { headers: authorize(server.address, signIn(server)), signal: leaving.signal });
  assert.equal(response.headers.get("content-type"), "text/event-stream; charset=utf-8");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  leaving.abort();
});

/** Sessions of paired phones, which Slice 16 adds. Only what they may see differs here. */
class PhoneSessions extends PcSessions {
  override find(token: string): ReturnType<PcSessions["find"]> {
    const session = super.find(token);
    return typeof session === "string" ? session : { ...session, audience: "phone" } satisfies Session;
  }
}

test("a phone's stream never holds the devices, at the start or after a change", async () => {
  const server = await start({ sessions: new PhoneSessions() });
  const stream = await openStream(server.address, signIn(server));
  await stream.until(isReady);
  server.data.sections.set({ name: "devices", data: { devices: [] } });
  server.data.sections.set(overview(43));
  await stream.until(isOverview(43));
  const names = stream.events.flatMap((event) => event.event === "section" ? [event.section.name] : []);
  assert.ok(names.includes("quota"));
  assert.ok(!names.includes("devices"));
  stream.leave();
});

test("a quiet stream has a heartbeat every 15 seconds", async (context) => {
  const pass = holdTimers(context);
  const server = await start();
  const stream = await openStream(server.address, signIn(server));
  await stream.until(isReady);
  pass(HEARTBEAT - 1);
  server.data.sections.set(overview(44));
  await stream.until(isOverview(44));
  assert.ok(!stream.events.some(isHeartbeat));
  pass(1);
  await stream.until(isHeartbeat);
  pass(HEARTBEAT);
  server.data.sections.set(overview(45));
  await stream.until(isOverview(45));
  assert.equal(stream.events.filter(isHeartbeat).length, 2);
  stream.leave();
});

test("a stream ends at once when its own session ends, and another one goes on", async () => {
  const server = await start();
  const [mine, other] = [signIn(server), signIn(server)];
  const [ended, open] = [await openStream(server.address, mine), await openStream(server.address, other)];
  await Promise.all([ended, open].map((stream) => stream.until(isReady)));
  const answer = await fetch(`${server.address}/api/sign-out`, { method: "POST", headers: { ...authorize(server.address, mine), "content-type": "application/json" }, body: "{}" });
  assert.equal(answer.status, 200);
  await ended.closed;
  server.data.sections.set(overview(46));
  await open.until(isOverview(46));
  assert.equal(server.sessions.endAll(), 1);
  await open.closed;
});

test("a stream ends when its session makes room for a newer one, and by the next heartbeat when it ran out", async (context) => {
  const pass = holdTimers(context);
  let now = 0;
  const server = await start({ sessions: new PcSessions(() => now) });
  const oldest = await openStream(server.address, signIn(server));
  await oldest.until(isReady);
  const tokens = Array.from({ length: 100 }, () => signIn(server));
  await oldest.closed;
  const stream = await openStream(server.address, tokens[99] ?? "");
  await stream.until(isReady);
  now += 30 * 24 * 60 * 60 * 1000;
  pass(HEARTBEAT);
  await stream.closed;
  assert.ok(!stream.events.some(isHeartbeat));
});

test("a clean stop ends every stream first, without waiting for its reader", async () => {
  const server = await start();
  const stream = await openStream(server.address, signIn(server));
  await stream.until(isReady);
  const before = performance.now();
  await server.stop();
  await stream.closed;
  assert.ok(performance.now() - before < 1000, "the stream did not use up the time of its stage");
});

test("the 21st stream is refused with a reason, and a stream that left makes room", async () => {
  const server = await start();
  const token = signIn(server);
  const streams = await Promise.all(Array.from({ length: 20 }, () => openStream(server.address, token)));
  const more = () => fetch(`${server.address}/api/events`, { headers: authorize(server.address, token), signal: AbortSignal.timeout(5000) });
  const refused = await more();
  assert.equal(refused.status, 429);
  assert.equal(problemSchema.parse(await refused.json()).error.code, "too-many-streams");
  streams.pop()?.leave();
  let status = 429;
  while (status === 429) ({ status } = await more());
  assert.equal(status, 200);
  for (const stream of streams) stream.leave();
});

const stalled: Socket[] = [];
after(() => { for (const socket of stalled) socket.destroy(); });

/** A reader that takes nothing after the first bytes, as a phone with a bad connection. Its socket is open all the time. */
async function openStalled({ address }: DemoServer, token: string): Promise<void> {
  const { host, port } = new URL(address);
  const socket = connect(Number(port), "127.0.0.1");
  const first = new Promise<void>((resolve, reject) => { socket.once("readable", resolve).once("error", reject); });
  socket.on("error", () => undefined);
  socket.write(`GET /api/events HTTP/1.1\r\nHost: ${host}\r\nOrigin: ${address}\r\nAuthorization: Bearer ${token}\r\n\r\n`);
  await first;
  stalled.push(socket);
}

/** A change of about 100 KB. */
const large = (step: number): SectionContent => ({
  name: "overview",
  data: { projects: [{ id: "a".repeat(64), name: `${String(step)} ${"x".repeat(100_000)}`, state: "available", progress: null, activeCount: { coverage: "complete", verified: 0 } }], activeCount: { coverage: "complete", verified: step } },
});

test("a reader that stops reading is closed once it is 1 MB behind, and nobody else notices", async () => {
  const events: string[] = [];
  const server = await start({ log: (event) => { events.push(event); } });
  const token = signIn(server);
  const reader = await openStream(server.address, token);
  await reader.until(isReady);
  await openStalled(server, token);
  let step = 0;
  while (!events.includes("stream-behind")) {
    step += 1;
    // The system takes some of it in the reader's place, and no more than its own buffers hold.
    assert.ok(step < 500, "the server goes on keeping what nobody reads");
    server.data.sections.set(large(step));
    await reader.until(isOverview(step));
  }
  assert.ok(step > MEGABYTE / 100_000, "a reader may be a little behind");
  assert.deepEqual(events.filter((event) => event === "stream-behind"), ["stream-behind"]);
  server.data.sections.set(large(step + 1));
  await reader.until(isOverview(step + 1));
  reader.leave();
});

test("a first set that is larger than 1 MB reaches a reader that takes it", async () => {
  const server = await start();
  for (let project = 0; project < 20; project += 1) {
    const id = project.toString(16).padStart(64, "0");
    server.data.sections.set({ name: "quota", data: { coverage: "unavailable", pools: [] } });
    server.data.sections.set({ name: `project:${id}`, data: { id, name: "x".repeat(200_000), state: "unavailable", reason: "no-answer" } });
  }
  const stream = await openStream(server.address, signIn(server));
  await stream.until(isReady);
  assert.equal(stream.events.filter((event) => event.event === "section" && event.section.name.startsWith("project:000000")).length, 20);
  stream.leave();
});
