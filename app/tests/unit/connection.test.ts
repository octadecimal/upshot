import assert from "node:assert/strict";
import { test } from "node:test";

import { z } from "zod";

import { ask } from "../../client/connection/index.ts";

test("gateway failures and interrupted proof bodies stop before any authenticated request", async context => {
  const saved = JSON.stringify({ token: "x".repeat(43), publicKey: "fixture" });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved } });
  context.after(() => { Reflect.deleteProperty(globalThis, "localStorage"); });
  const received: { path: unknown; authorization: string | null }[] = [];
  let status: 502 | 503 | 504 | null = 502;
  context.mock.method(globalThis, "fetch", (path: unknown, options: RequestInit) => {
    received.push({ path, authorization: new Headers(options.headers).get("authorization") });
    if (status !== null) return Promise.resolve(new Response("Gateway unavailable", { status }));
    return Promise.resolve(new Response(new ReadableStream({
      start(controller) { controller.error(new TypeError("Body interrupted")); },
    })));
  });
  for (const failed of [502, 503, 504, null] as const) {
    status = failed;
    await assert.rejects(ask("GET", "/api/session", z.object({})), { reason: "unreachable" });
  }
  assert.deepEqual(received, Array.from({ length: 4 }, () => ({ path: "/api/proof", authorization: null })));
});
