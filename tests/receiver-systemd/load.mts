import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { request as forward } from "node:http";
import { createServer, request } from "node:https";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { findServer } from "../../app/cli/server/index.ts";
import { openIdentity } from "../../app/server/identity/index.ts";
import { openRegistry, runGitText } from "../../app/server/library/index.ts";
import { MachineStore, originFingerprint, peerId, REPORT_CONSENT, Sender } from "../../app/server/machines/index.ts";
import { openPrivateFolder } from "../../app/server/private-folder/index.ts";
import { accessStatus, receiverResult, receiverStatus } from "../../app/server/receiver/index.ts";
import type { ActivityReport } from "../../app/shared/activity-report.ts";
import { streamEventSchema } from "../../app/shared/sections.ts";
import { signInSchema } from "../../app/shared/sign-in.ts";

const [, , mode, work, home, fixture] = process.argv;
assert.ok(work && home && fixture);
const testWork = work;
const host = "receiver.example.ts.net:8443";
const origin = "https://" + host;
const owner = "owner@example.test";
const key = readFileSync(join(fixture, "key.pem"));
const cert = readFileSync(join(fixture, "cert.pem"));
const proxy = createServer({ key, cert }, (incoming, outgoing) => {
  const upstream = forward({
    hostname: "127.0.0.1", port: 1023, path: incoming.url, method: incoming.method,
    headers: { ...incoming.headers, connection: "close", "tailscale-user-login": owner },
  }, response => {
    outgoing.writeHead(response.statusCode ?? 502, response.headers);
    response.pipe(outgoing);
  });
  upstream.on("error", () => { outgoing.destroy(); });
  outgoing.on("close", () => { upstream.destroy(); });
  incoming.pipe(upstream);
});

const pending = new Set<Sender>();
const mapping = (on: boolean) => writeFileSync(join(fixture, "serve.json"), JSON.stringify(on ? {
  TCP: { "8443": { HTTPS: true } },
  Web: { [host]: { Handlers: { "/": { Proxy: "http://127.0.0.1:1023" } } } },
} : {}));

function hit(path: string, options: { data?: unknown; token?: string; stream?: boolean } = {}) {
  return new Promise<{ code: number | undefined; body: string }>((resolve, reject) => {
    const { data, token, stream } = options;
    const call = request({
      host: "127.0.0.1", port: 8443, servername: "receiver.example.ts.net", ca: cert,
      agent: false, path, method: data === undefined ? "GET" : "POST",
      headers: { host, origin, ...(data === undefined ? {} : { "content-type": "application/json" }),
        ...(token ? { authorization: "Bearer " + token } : {}) },
    }, response => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", part => {
        body += part;
        if (stream && body.includes('data: {"event":"ready"}\n\n')) {
          resolve({ code: response.statusCode, body });
          call.destroy();
        }
      });
      response.on("end", () => resolve({ code: response.statusCode, body }));
      response.on("error", reject);
    });
    call.setTimeout(5000, () => call.destroy(new Error("Synthetic viewer or sender timed out")));
    call.on("error", reject);
    call.end(data === undefined ? undefined : JSON.stringify(data));
  });
}

async function until(check: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 70; attempt++) {
    if (await check()) return;
    await delay(100);
  }
  assert.fail("Synthetic grant or report did not arrive");
}

function report(grantId: string, index: number): ActivityReport {
  const now = Date.now();
  return {
    version: 1, grantId, readHealth: "ok", sampleHealth: "disabled",
    environments: [], transitions: [], samples: [],
    assignments: [{
      kind: "current", reference: { kind: "slice", key: "fixture/1" }, role: "implementation",
      state: "started", observedAt: now, firstObservedAt: now, assignmentKey: String(index + 1).repeat(64),
      runKey: String(index + 3).repeat(64), execution: { source: "reporter" },
    }],
  };
}

const address = "https://code.example.test/Team/Fixture";
const fingerprint = originFingerprint(address);
function makeSender(index: number) {
  const senderHome = join(testWork, `sender-${index}`);
  if (mode === "load") {
    mkdirSync(senderHome, { mode: 0o700 });
    runGitText(senderHome, ["init"]);
    runGitText(senderHome, ["config", "remote.origin.url", address]);
  }
  const identity = openIdentity(openPrivateFolder(senderHome, { create: true }));
  const store = new MachineStore(senderHome);
  const sender = new Sender(store, identity, async (_origin, path, data) => {
    const reply = await hit(path, { data });
    if (reply.code !== 200) throw new Error("Receiver refused the fixture sender");
    return JSON.parse(reply.body);
  }, Date.now);
  pending.add(sender);
  return { id: peerId(identity.publicKey), sender, store, project: openRegistry(senderHome).register(senderHome) };
}

try {
  await new Promise<void>((resolve, reject) => {
    proxy.once("error", reject);
    proxy.listen(8443, "127.0.0.1", resolve);
  });
  // Each authenticated Loopback connection is deliberately limited to one
  // command after its proof. Use the same lifetime as a terminal invocation.
  const admin = async () => {
    const found = await findServer(home);
    assert.equal(found.state, "running");
    return found.server;
  };
  const change = async (body: object) => (await admin()).tell("/api/command/receiver-access", accessStatus, body);
  const command = async (body: object) => {
    const result = await (await admin()).tell("/api/command/receiver", receiverResult, body);
    assert.equal(result.error, undefined);
    return result;
  };
  console.log(`Checking the synthetic Serve rule and self-probe (${mode}).`);
  mapping(false);
  assert.equal((await change({ action: "preview", owner, acknowledged: true })).problem, null);
  mapping(true);
  const access = await change({ action: "confirm" });
  assert.equal(access.address, origin, access.problem ?? "Fixture Serve check failed");
  const status = await (await admin()).get("/api/command/receiver", receiverStatus);
  const receiver = status.machines.identity;
  assert.ok(receiver);

  const senders = [0, 1].map(makeSender);
  const credentialFile = join(work, "synthetic-credentials.json");
  if (mode === "load") {
    console.log("Pairing three synthetic viewers and two synthetic senders.");
    const tokens: string[] = [];
    for (const name of ["Fixture phone", "Fixture laptop", "Fixture browser"]) {
      const { code } = await command({ action: "viewer-code" });
      assert.ok(code);
      const paired = await hit("/api/pair", { data: { name, code } });
      assert.equal(paired.code, 200);
      tokens.push(signInSchema.parse(JSON.parse(paired.body)).token);
    }
    for (const [index, { sender }] of senders.entries()) {
      const { code } = await command({ action: "invite", label: "Fixture receiver" });
      assert.ok(code);
      await sender.pair(code, `Fixture sender ${index + 1}`);
    }
    const { project } = await command({ action: "project-add", label: "Fixture", fingerprint, senders: senders.map(item => item.id) });
    assert.ok(project);
    const granted = await Promise.all(senders.map(async ({ sender, store, project: source }, index) => {
      const grant = sender.offer(receiver, source.id, fingerprint);
      await until(() => sender.poll());
      await command({ action: "approve", grant, project, fingerprint, consentVersion: REPORT_CONSENT });
      await until(async () => {
        await sender.poll();
        return store.read().grants.some(item => item.id === grant && item.approval !== null);
      });
      return { sender, grant, index };
    }));
    const publish = () => granted.map(({ sender, grant, index }) => until(() => sender.sendReport(grant, report(grant, index))));
    await Promise.all(publish());
    console.log("Reconnecting viewers while both synthetic senders report.");
    const cgroup = process.env["RECEIVER_CGROUP"];
    assert.ok(cgroup);
    const counter = (file: string, key: string) => {
      const value = Number(readFileSync(join(cgroup, file), "utf8").split("\n")
        .find(line => line.startsWith(key + " "))?.slice(key.length + 1));
      assert.ok(Number.isSafeInteger(value) && value >= 0, `Missing cgroup counter ${file}/${key}`);
      return value;
    };
    const usage = () => ({
      cpuMicros: counter("cpu.stat", "usage_usec"),
      throttledPeriods: counter("cpu.stat", "nr_throttled"),
      throttledMicros: counter("cpu.stat", "throttled_usec"),
      memoryLimitEvents: counter("memory.events", "max"),
      oomKills: counter("memory.events", "oom_kill"),
      taskLimitEvents: counter("pids.events", "max"),
    });
    const before = usage();
    const began = performance.now();
    let lastCpu = before.cpuMicros;
    let lastSample = began;
    let sampledCpuPercent = 0;
    let sampledTasks = 0;
    const sample = setInterval(() => {
      const currentCpu = counter("cpu.stat", "usage_usec");
      const now = performance.now();
      sampledCpuPercent = Math.max(sampledCpuPercent, (currentCpu - lastCpu) / ((now - lastSample) * 10));
      lastCpu = currentCpu;
      lastSample = now;
      sampledTasks = Math.max(sampledTasks, Number(readFileSync(join(cgroup, "pids.current"), "utf8")));
    }, 100);
    sample.unref();
    for (let round = 0; round < 10; round++) {
      await Promise.all([
        ...tokens.map(token => hit("/api/events", { token, stream: true }).then(answer => {
          assert.equal(answer.code, 200);
          const events = answer.body.split("\n\n").slice(0, -1).filter(line => line.startsWith("data: "))
            .map(line => streamEventSchema.parse(JSON.parse(line.slice(6))));
          const overview = events.find(event => event.event === "section" && event.section.name === "overview");
          assert.ok(overview?.event === "section" && overview.section.name === "overview");
          assert.deepEqual(overview.section.data.activeCount, { coverage: "complete", verified: 2 });
        })),
        ...publish(),
      ]);
      await delay(250);
    }
    clearInterval(sample);
    const after = usage();
    console.log(JSON.stringify({
      test: "two reporting senders, three viewers reconnecting ten times",
      elapsedMs: Math.round(performance.now() - began), cpuMicros: after.cpuMicros - before.cpuMicros,
      memoryPeakBytes: Number(readFileSync(join(cgroup, "memory.peak"), "utf8")),
      sampledCpuPercent: Math.round(sampledCpuPercent * 10) / 10, sampledTasks,
      throttledPeriods: after.throttledPeriods - before.throttledPeriods,
      throttledMicros: after.throttledMicros - before.throttledMicros,
      memoryLimitEvents: after.memoryLimitEvents - before.memoryLimitEvents,
      oomKills: after.oomKills - before.oomKills,
      taskLimitEvents: after.taskLimitEvents - before.taskLimitEvents,
    }));
    const viewers = (await command({ action: "viewer-list" })).viewers;
    const phone = viewers?.find(viewer => viewer.name === "Fixture phone");
    assert.ok(phone);
    await command({ action: "viewer-revoke", id: phone.id });
    const first = granted[0];
    assert.ok(first);
    await command({ action: "revoke", id: first.grant });
    const grants = granted.map(item => item.grant);
    writeFileSync(credentialFile, JSON.stringify({ tokens, grants, receiver }), { mode: 0o600 });
  } else {
    assert.equal(mode, "rollback");
    const saved = JSON.parse(readFileSync(credentialFile, "utf8"));
    assert.equal(receiver, saved.receiver);
    assert.equal((await hit("/api/session", { token: saved.tokens[0] })).code, 401);
    assert.equal((await hit("/api/session", { token: saved.tokens[1] })).code, 200);
    const [revoked, approved] = senders;
    assert.ok(revoked && approved);
    assert.equal(await revoked.sender.sendReport(saved.grants[0], report(saved.grants[0], 0)), false);
    await until(() => approved.sender.sendReport(saved.grants[1], report(saved.grants[1], 1)));
    console.log("Verified receiver identity and both viewer and sender revocations after rollback.");
  }
  assert.equal((await change({ action: "off" })).enabled, false);
} finally {
  for (const sender of pending) await sender.close();
  proxy.closeAllConnections();
  proxy.close();
}
