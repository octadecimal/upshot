import assert from "node:assert/strict";
import { test } from "node:test";

import { z } from "zod";

import { ask } from "../../client/connection/index.ts";

test("an interrupted proof body fails as a connection loss before any authenticated request", async context => {
  const saved = JSON.stringify({ token: "x".repeat(43), publicKey: "fixture" });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved } });
  context.after(() => { Reflect.deleteProperty(globalThis, "localStorage"); });
  const received: { path: unknown; authorization: string | null }[] = [];
  context.mock.method(globalThis, "fetch", (path: unknown, options: RequestInit) => {
    received.push({ path, authorization: new Headers(options.headers).get("authorization") });
    return Promise.resolve(new Response(new ReadableStream({
      start(controller) { controller.error(new TypeError("Body interrupted")); },
    })));
  });
  await assert.rejects(ask("GET", "/api/session", z.object({})), { reason: "unreachable" });
  assert.deepEqual(received, [{ path: "/api/proof", authorization: null }]);
});
