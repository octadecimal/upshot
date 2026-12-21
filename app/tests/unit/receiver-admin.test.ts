import assert from "node:assert/strict";
import { createServer } from "node:http";
import { setTimeout as pause } from "node:timers/promises";
import { test } from "node:test";

import { issueReceiverAdminTicket } from "../../cli/receiver/index.ts";
import { findServer } from "../../cli/server/index.ts";
import { Identity } from "../../server/identity/index.ts";
import { readRecord, writeRecord } from "../../server/instance/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { startReceiver } from "../../server/receiver/index.ts";
import { receiverMachines, receiverMachinesPath, receiverSessionPath, receiverSignIn, receiverTicket, receiverTicketPath, receiverViewersPath } from "../../shared/receiver-admin.ts";
import { receiverConsentPath, snapshotOwnerSettings } from "../../shared/snapshot-consent.ts";
import { build, newHome } from "./fixtures.ts";

test("receiver admin tickets prove the command listener and expire on the original run", async t => {
  const home = newHome();
  let tick = 100;
  const reservation = createServer();
  await new Promise<void>(resolve => { reservation.listen(0, "127.0.0.1", resolve); });
  const address = reservation.address();
  assert.ok(address && typeof address !== "string");
  const adminPort = address.port;
  const options = {
    home, built: build, adminPort, devicePort: 800,
    socket: () => ({ host: "127.0.0.1" as const, port: 0 }), tick: () => tick,
    network: {
      originOf: () => "https://receiver.example.ts.net:8443",
      program: () => assert.fail("The admin transport must not run Tailscale."),
      probe: () => assert.fail("The admin transport must not probe Tailscale."),
    },
  };
  try {
    await assert.rejects(startReceiver(options), /EADDRINUSE/);
  } finally {
    await new Promise<void>((resolve, reject) => { reservation.close(error => error ? reject(error) : resolve()); });
  }
  let site = await startReceiver(options);
  t.after(() => site.stop());
  const origin = `http://127.0.0.1:${String(adminPort)}`;
  const headers = { origin, host: new URL(origin).host };
  const get = (url: string, token: string) => site.admin.inject({ url, headers: { ...headers, authorization: "Bearer " + token } });
  const trade = (ticket: string, extra: Record<string, string> = {}) => site.admin.inject({
    method: "POST", url: receiverTicketPath, headers: { ...headers, ...extra }, payload: { ticket },
  });
  const issue = async () => {
    const result = await findServer(home);
    assert.equal(result.state, "running");
    return (await result.server.tell("/api/command/receiver-admin-ticket", receiverTicket)).ticket;
  };
  const tty = { input: true, output: true };
  const configuration = JSON.stringify({ adminPort, devicePort: options.devicePort });
  for (const terminal of [{ input: false, output: true }, { input: true, output: false }]) {
    const refused = await issueReceiverAdminTicket(home, configuration, terminal);
    assert.equal(refused.code, 1);
    assert.equal(refused.stdout, "");
    assert.match(refused.stderr, /private terminal/);
  }
  const stopped = await issueReceiverAdminTicket(newHome(), configuration, tty);
  assert.equal(stopped.code, 1);
  assert.equal(stopped.stdout, "");
  const wrongPort = await issueReceiverAdminTicket(home, JSON.stringify({
    adminPort: adminPort === 1024 ? 1025 : 1024, devicePort: options.devicePort,
  }), tty);
  assert.match(wrongPort.stderr, /configured receiver admin port/);
  assert.equal(wrongPort.stdout, "");
  const open = async (token: string) => {
    const tunnel = new AbortController();
    const stream = await fetch(origin + receiverSessionPath, { headers: { origin, authorization: "Bearer " + token }, signal: tunnel.signal });
    assert.equal(stream.status, 200);
    const reader = stream.body?.getReader();
    assert.ok(reader);
    assert.equal((await reader.read()).done, false);
    reader.releaseLock();
    return tunnel;
  };

  const folder = openPrivateFolder(home, { create: false });
  assert.ok(folder);
  const key = folder.read("installation-key.pem");
  assert.ok(key);
  const record = readRecord(folder);
  assert.ok(record?.run);
  folder.write("installation-key.pem", new Identity().toPem());
  assert.equal((await findServer(home)).state, "stranger");
  const wrongIdentity = await issueReceiverAdminTicket(home, configuration, tty);
  assert.equal(wrongIdentity.code, 1);
  assert.equal(wrongIdentity.stdout, "");
  folder.write("installation-key.pem", key);
  writeRecord(folder, { ...record, run: { ...record.run, id: "different-run" } });
  const wrongRun = await issueReceiverAdminTicket(home, configuration, tty);
  assert.equal(wrongRun.code, 1);
  assert.equal(wrongRun.stdout, "");
  writeRecord(folder, record);
  assert.equal((await site.admin.inject({
    method: "POST", url: "/api/command/receiver-admin-ticket", headers, payload: {},
  })).statusCode, 401);
  const issued = await issueReceiverAdminTicket(home, configuration, tty);
  assert.equal(issued.code, 0);
  assert.equal(issued.stderr, "");
  assert.ok(issued.stdout.startsWith(`Receiver admin at ${origin}/ through the verified SSH forward.`));
  assert.ok(!issued.stdout.includes(record.run.control) && !issued.stdout.includes("#ticket="));
  const expired = issued.stdout.split("\n")[1];
  assert.match(expired ?? "", /^[\w-]{43}$/);
  assert.ok(expired);
  tick += 30_000;
  assert.equal((await trade(expired)).statusCode, 401);
  const ticket = await issue();
  assert.equal((await trade(ticket, { host: "localhost:" + String(adminPort) })).statusCode, 421);
  assert.equal((await trade(ticket, { origin: "https://fixture.example" })).statusCode, 403);
  assert.equal((await trade(ticket, { "x-real-ip": "127.0.0.1" })).statusCode, 403);
  const signedIn = await trade(ticket);
  assert.equal(signedIn.statusCode, 200);
  assert.equal(signedIn.headers["cache-control"], "no-store");
  const { token, run } = receiverSignIn.parse(signedIn.json());
  assert.equal((await trade(ticket)).statusCode, 401);
  assert.equal((await get(receiverMachinesPath, token)).statusCode, 401);
  assert.equal((await get(receiverConsentPath, token)).statusCode, 401);
  const tunnel = await open(token);
  const settings = await get(receiverMachinesPath, token);
  assert.equal(settings.statusCode, 200);
  assert.equal(receiverMachines.parse(settings.json()).projects.length, 0);
  assert.equal((await get(receiverViewersPath, token)).statusCode, 200);
  const snapshotSettings = await get(receiverConsentPath, token);
  assert.equal(snapshotSettings.statusCode, 200);
  assert.deepEqual(snapshotOwnerSettings.parse(snapshotSettings.json()).records, []);
  for (const route of ["/api/settings/machines", "/api/settings/general", "/api/events", "/api/inbox", "/api/plan-text", "/api/session"]) {
    assert.equal((await get(route, token)).statusCode, 404, route);
  }
  assert.equal((await get("/api/command/receiver", token)).statusCode, 401);
  assert.equal(site.device.hasRoute({ url: receiverTicketPath, method: "POST" }), false);
  assert.equal(site.device.hasRoute({ url: receiverMachinesPath, method: "GET" }), false);
  assert.equal(site.device.hasRoute({ url: receiverViewersPath, method: "POST" }), false);
  assert.equal(site.device.hasRoute({ url: receiverSessionPath, method: "GET" }), false);

  tunnel.abort();
  let disconnected = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if ((await get(receiverMachinesPath, token)).statusCode === 401) { disconnected = true; break; }
    await pause(20);
  }
  assert.ok(disconnected, "The bearer token must stop working after its connection closes.");
  assert.equal((await get(receiverSessionPath, token)).statusCode, 401);
  const beforeRestart = await issue();
  await assert.rejects(issue(), /429/);
  for (let count = 0; count < 5; count++) assert.equal((await trade(expired)).statusCode, 401);
  assert.equal((await trade(beforeRestart)).statusCode, 429);

  await site.stop();
  site = await startReceiver(options);
  assert.equal((await trade(beforeRestart)).statusCode, 401);
  const replacement = receiverSignIn.parse((await trade(await issue())).json());
  assert.notEqual(replacement.run, run);
  assert.equal((await get(receiverMachinesPath, token)).statusCode, 401);
  await open(replacement.token);
  tick += 600_000;
  assert.equal((await get(receiverMachinesPath, replacement.token)).statusCode, 401);

  const last = receiverSignIn.parse((await trade(await issue())).json());
  await open(last.token);
  assert.equal((await site.admin.inject({ method: "POST", url: "/api/sign-out",
    headers: { ...headers, authorization: "Bearer " + last.token }, payload: {} })).statusCode, 200);
  assert.equal((await get(receiverMachinesPath, last.token)).statusCode, 401);
});
