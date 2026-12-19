import assert from "node:assert/strict";
import { test } from "node:test";

import { openDemoCore } from "../../server/data/index.ts";
import { createServer } from "../../server/listener/index.ts";
import { ReaderStore } from "../../server/quota/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { readerSettingsSchema } from "../../shared/quota.ts";
import { build, newHome } from "./fixtures.ts";

test("a demo runs no reader, also not one that its database has as on", (t) => {
  const data = openDemoCore({ home: newHome(), build: "0123456789ab", version: "4.0.0" });
  const readers = new ReaderStore(data.database);
  readers.enable("codex", { scope: "default", canSpendCredits: undefined }, Date.now());
  const server = createServer({ data, folder: build });
  t.after(async () => {
    await server.close();
    await data.close();
  });
  // A collector takes each reader that is due as soon as it starts.
  assert.deepEqual([readers.get("codex").claimedUntil, readers.get("codex").triedAt], [null, null]);
});

test("a demo shows its readers as off and turns none on", async (t) => {
  const data = openDemoCore({ home: newHome(), build: "0123456789ab", version: "4.0.0" });
  const sessions = new PcSessions();
  const server = createServer({ data, sessions, folder: build });
  t.after(async () => {
    await server.close();
    await data.close();
  });
  const origin = await server.listen({ host: "127.0.0.1", port: 0 });
  const headers = { host: new URL(origin).host, origin, authorization: `Bearer ${sessions.trade(sessions.createTicket()) ?? ""}` };
  const settings = await server.inject({ method: "GET", url: "/api/quota/readers", headers });
  assert.deepEqual(readerSettingsSchema.parse(settings.json()).readers.map(({ state }) => state), ["off", "off", "off"]);
  for (const url of ["/api/quota/enable", "/api/quota/disable"]) {
    const refused = await server.inject({ method: "POST", url, headers, payload: { provider: "codex" } });
    assert.equal(refused.statusCode, 409);
    assert.match(refused.body, /"demo"/);
  }
});
