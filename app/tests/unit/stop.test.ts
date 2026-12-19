import assert from "node:assert/strict";
import { test } from "node:test";

import Fastify from "fastify";

import { CleanStop } from "../../server/stop/index.ts";

/** Lets every promise that can settle do so. */
const settle = () => new Promise<void>((resolve) => { setImmediate(resolve); });

test("a stop closes streams, finishes requests, then writes, then the database", async () => {
  const order: string[] = [];
  const server = Fastify();
  server.addHook("onClose", () => { order.push("requests"); });
  const stop = new CleanStop();
  stop.add("database", () => { order.push("database"); });
  stop.add("writes", async () => { await settle(); order.push("writes"); });
  stop.add("streams", () => { order.push("streams"); });
  stop.add("streams", () => { throw new Error("one that fails"); });
  await stop.run(server);
  assert.deepEqual(order, ["streams", "requests", "writes", "database"]);
});

test("what hangs does not keep the database open, and a stop takes less than five seconds", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const never = () => new Promise<void>(() => undefined);
  const reached: string[] = [];
  const server = Fastify();
  server.addHook("onClose", never);
  const stop = new CleanStop();
  stop.add("streams", never);
  stop.add("writes", never);
  stop.add("database", () => { reached.push("database"); return never(); });
  const running = stop.run(server).then(() => { reached.push("stopped"); });
  for (let waited = 0; waited < 4900; waited += 100) {
    await settle();
    context.mock.timers.tick(100);
  }
  await settle();
  assert.deepEqual(reached, ["database", "stopped"]);
  await running;
});

test("a write that begins while the server stops is finished before the database closes", async () => {
  const order: string[] = [];
  const write = (name: string) => async () => {
    for (let turn = 0; turn < 5; turn += 1) await settle();
    order.push(name);
  };
  const server = Fastify();
  const stop = new CleanStop();
  stop.add("streams", async () => {
    stop.add("writes", write("a write during the streams"));
    await settle();
  });
  server.addHook("onClose", () => { stop.add("writes", write("a write during the requests")); });
  stop.add("writes", async () => {
    await settle();
    stop.add("writes", write("a write during the writes"));
  });
  stop.add("database", () => { order.push("database"); });
  await stop.run(server);
  assert.deepEqual(order.slice(-1), ["database"]);
  assert.deepEqual(new Set(order.slice(0, -1)), new Set(["a write during the streams", "a write during the requests", "a write during the writes"]));
});

test("a stream that opens while requests finish is closed, and its end is waited for", async () => {
  const order: string[] = [];
  const server = Fastify();
  const stop = new CleanStop();
  server.addHook("onClose", () => { stop.add("streams", async () => { await settle(); order.push("late stream"); }); });
  stop.add("database", () => { order.push("database"); });
  await stop.run(server);
  assert.deepEqual(order, ["late stream", "database"]);
});

test("the database has all the time that the other steps left", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const reached: string[] = [];
  const stop = new CleanStop();
  const worker = Promise.withResolvers<undefined>();
  stop.add("database", () => worker.promise);
  const running = stop.run(Fastify()).then(() => { reached.push("stopped"); });
  for (let waited = 0; waited < 4000; waited += 100) {
    await settle();
    context.mock.timers.tick(100);
  }
  await settle();
  assert.deepEqual(reached, []);
  worker.resolve(undefined);
  await running;
});

test("something added after the stop is closed at once", async () => {
  const stop = new CleanStop();
  await stop.run(Fastify());
  const closed: string[] = [];
  stop.add("streams", () => { closed.push("late stream"); });
  assert.deepEqual(closed, ["late stream"]);
});
