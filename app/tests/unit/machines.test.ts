import assert from "node:assert/strict";
import childProcess, { type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import fs, { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import Fastify from "fastify";

import { writeManifest } from "../../build/manifest.ts";
import { buildNode } from "../../build/node.ts";
import { run } from "../../cli/index.ts";
import { openDataCore } from "../../server/data/index.ts";
import { addChecks, addRoutes } from "../../server/http/index.ts";
import { Identity, openIdentity, randomText } from "../../server/identity/index.ts";
import { openRegistry, publishObservation, runGitText } from "../../server/library/index.ts";
import { takeLock } from "../../server/lock/index.ts";
import { noLog } from "../../server/log/index.ts";
import { adminResult, MachineStore, machineSenderRoutes, openMachines, originFingerprint, paths, peerId, Receiver, registeredProject, Sender, type Transport } from "../../server/machines/index.ts";
import { Checks } from "../../server/machines/checks.ts";
import { GitHub } from "../../server/machines/github.ts";
import { begin } from "../../server/machines/channel.ts";
import { checkProject, refreshProject } from "../../server/machines/projects.ts";
import { PairingUncertain } from "../../server/machines/sender.ts";
import { GRANT_LIMIT, revisionOf } from "../../server/machines/state.ts";
import { machineTransport, SummaryEndpointUnavailable, tailnetAddress, type Connect } from "../../server/machines/transport.ts";
import { envelope, invitation, opening } from "../../server/machines/wire.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { machineAnswer, machineConsentVersion, machineSettings, machineSettingsPath } from "../../shared/machines.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { build, BUILD_INFO, newHome, start } from "./fixtures.ts";

function repository(home: string, name: string, url: string) {
  const root = join(home, name);
  mkdirSync(root);
  runGitText(root, ["init"]);
  runGitText(root, ["config", "remote.origin.url", url]);
  return root;
}

test("offline registration recreates an identical ID with a new private generation", () => {
  const home = newHome();
  const root = repository(home, "atlas", "git@code.example.test:Team/Atlas.git");
  const registry = openRegistry(home);
  const first = registry.register(root);
  const record = () => readFileSync(join(registry.store, "projects", first.id + ".json"), "utf8");
  const before = record();
  assert.match(before, /"generation":"[a-f0-9-]{36}"/i);
  registry.register(root);
  assert.equal(record(), before);
  registry.remove(first.id);
  assert.equal(registry.register(root).id, first.id);
  assert.notEqual(record(), before);
});

test("machine sharing is disabled in a fresh installation", async () => {
  const answer = await run(["dashboard", "machines", "status"], { home: newHome(), folder: build });
  assert.equal(answer.code, 0, answer.stderr);
  assert.match(answer.stdout, /sharing is off/i);
});


const destination = "https://office.example.ts.net:8443";
const ssh = "git@CODE.example.test:Team/Atlas.git";
const https = "https://user:password@code.example.test/Team/Atlas";
const payload = (grantId: string) => ({
  version: 1 as const, grantId, readHealth: "ok" as const, sampleHealth: "disabled" as const, assignments: [], samples: [], transitions: [], environments: [],
});

function machinePc(t: TestContext, now: () => number, transport: Transport, origin: string | null, home = newHome(), identity = new Identity(), followMachines = true) {
  const data = openDataCore({ home, ...BUILD_INFO, now, workerFile: join(build, "worker.mjs") });
  const stop = new CleanStop();
  stop.add("database", data.close);
  const parts = { home, built: build, launched: false, stop: () => undefined };
  const machines = openMachines({ data: followMachines ? data : { ...data, followMachines: () => undefined },
    stop, now, log: noLog, identity, transport, process: parts }, () => origin);
  const { receiver, sender } = machines;
  assert.ok(receiver && sender);
  const server = Fastify();
  t.after(() => stop.run(server));
  const host = "127.0.0.1:39991";
  const address = "http://" + host;
  const sessions = new PcSessions(now);
  const control = randomText();
  const authorization = "Bearer " + String(sessions.trade(sessions.createTicket()));
  const headers = { host, origin: address, authorization };
  addChecks(server, { address: () => address, sessions, control, stopping: () => false, log: noLog, sendPage: (_request, reply) => reply.send() });
  addRoutes(server, machines.localRoutes);
  const fetchSettings = () => server.inject({ method: "GET", url: machineSettingsPath, headers });
  return {
    home, identity, receiver, sender, stop: () => stop.run(server),
    fetchSettings,
    settings: async () => machineSettings.parse((await fetchSettings()).json()),
    async command(body: object) {
      const result = await server.inject({ method: "POST", url: "/api/command/machines", headers: { ...headers, authorization: "Upshot-Command " + control }, payload: body });
      return adminResult.parse(result.json());
    },
    post: (body: object) => server.inject({ method: "POST", url: machineSettingsPath, headers, payload: body }),
  };
}

test("PC settings and commands share pairing, dual approvals and offline revocation", async t => {
  let time = 150_000;
  let offline = false;
  const now = () => time;
  const unused: Transport = () => Promise.reject(new Error("The host never calls a sender."));
  const host = machinePc(t, now, unused, destination);
  const deliver: Transport = (address, path, body, signal) => {
    assert.equal(address, destination);
    signal.throwIfAborted();
    if (offline) return Promise.reject(new Error("Synthetic peer offline"));
    return path === paths.hello ? host.receiver.start(address, opening.parse(body)) : host.receiver.exchange(address, envelope.parse(body));
  };
  const laptop = machinePc(t, now, deliver, null);
  const desktopProject = openRegistry(host.home).register(repository(host.home, "atlas", https), "Atlas on desktop");
  const laptopProject = openRegistry(laptop.home).register(repository(laptop.home, "atlas", ssh), "Atlas on laptop");
  const cliCode = await host.command({ action: "invite", label: "Desktop" });
  assert.equal(cliCode.kind, "invitation");
  const senderTab = await laptop.settings();
  const inspect = machineAnswer.parse((await laptop.post({ action: "inspect-code", code: cliCode.code })).json());
  assert.deepEqual(inspect, { kind: "identity", identity: cliCode.identity, origin: destination });
  assert.equal((await laptop.post({ action: "pair", label: "Laptop", identity: cliCode.identity, code: cliCode.code, revision: senderTab.revision })).statusCode, 200);
  const senderView = await laptop.settings();
  assert.deepEqual(senderView.peers, []);
  assert.equal(senderView.receiver?.label, "Desktop");
  assert.equal((await host.settings()).invitation, null);
  assert.ok(!JSON.stringify(senderView).includes(cliCode.code));
  assert.equal((await laptop.post({ action: "mode", mode: "standalone", revision: senderView.revision })).statusCode, 409);

  const off = { action: "offer", project: laptopProject.id, receiver: cliCode.identity, fingerprint: originFingerprint(ssh), consentVersion: machineConsentVersion, revision: senderView.revision };
  const twoTabs = await Promise.all([laptop.post(off), laptop.post(off)]);
  assert.deepEqual(twoTabs.map(one => one.statusCode).sort(), [200, 409]);
  // A scheduled poll may already have captured state from before the write.
  await laptop.sender.poll();
  await laptop.sender.poll();
  const before = await host.settings();
  const unlock = takeLock(openPrivateFolder(host.home, { create: true }), "machines.lock");
  assert.ok(unlock);
  try { assert.deepEqual(await host.settings(), before); }
  finally { unlock(); }
  const pending = before.peers[0]?.grants[0];
  assert.ok(pending);
  assert.equal(pending.state, "approve-here");
  assert.equal((await laptop.settings()).receiver?.grants[0]?.state, "receiver-approval");
  assert.equal(host.receiver.latest().length, 0);

  const approve = { action: "approve", grant: pending.id, project: desktopProject.id, fingerprint: originFingerprint(https), consentVersion: machineConsentVersion, revision: before.revision };
  assert.equal((await host.command({ action: "approve", grant: pending.id, project: desktopProject.id, consentVersion: machineConsentVersion })).kind, "ok");
  assert.equal((await host.post(approve)).statusCode, 409);
  await laptop.sender.poll();
  await laptop.sender.poll();
  const granted = await laptop.settings();
  assert.equal(granted.receiver?.grants[0]?.state, "approved");
  assert.deepEqual(granted.receiver.grants[0].summary, { allowed: false, status: "off" });
  const enable = { action: "summary-enable", grant: pending.id, revision: granted.revision, consentVersion: SUMMARY_CONSENT };
  assert.equal((await laptop.post(enable)).statusCode, 200);
  assert.equal((await laptop.post(enable)).statusCode, 409);
  const consented = await laptop.settings();
  assert.equal(consented.receiver?.grants[0]?.summary?.allowed, true);
  assert.equal((await host.settings()).peers[0]?.grants[0]?.summary, undefined);
  const laptopStore = new MachineStore(laptop.home);
  laptopStore.change(state => {
    const grant = state.grants.find(one => one.id === pending.id);
    assert.ok(grant);
    delete grant.consentVersion;
  });
  const renewal = await laptop.settings();
  assert.equal(renewal.receiver?.grants[0]?.state, "renew-approval");
  assert.equal(renewal.receiver.grants[0].summary?.allowed, true);
  assert.equal((await laptop.post({ ...enable, revision: renewal.revision })).statusCode, 409);
  assert.equal((await laptop.post({ action: "summary-revoke", grant: pending.id, revision: consented.revision })).statusCode, 409);
  assert.equal((await laptop.post({ action: "summary-revoke", grant: pending.id, revision: renewal.revision })).statusCode, 200);
  assert.deepEqual((await laptop.settings()).receiver?.grants[0]?.summary, { allowed: false, status: "withdrawal-pending" });
  laptopStore.change(state => {
    const grant = state.grants.find(one => one.id === pending.id);
    assert.ok(grant);
    grant.consentVersion = machineConsentVersion;
  });
  await laptop.sender.sendReport(pending.id, { ...payload(pending.id), sampleHealth: "failed" });
  assert.equal((await host.settings()).peers[0]?.grants[0]?.activity, "read-incomplete");
  time += 61_000;
  const last = (await host.settings()).peers[0];
  assert.deepEqual([last?.health, last?.lastContact], ["offline", 150_000]);
  offline = true;
  const latest = await laptop.settings();
  assert.equal((await laptop.post({ action: "revoke", id: pending.id, revision: latest.revision })).statusCode, 200);
  await laptop.stop();
  const restarted = machinePc(t, now, deliver, null, laptop.home, laptop.identity);
  assert.equal((await restarted.settings()).receiver?.grants[0]?.notify, true);
  await host.stop();
  const resumedHost = machinePc(t, now, unused, destination, host.home, host.identity);
  const current = await resumedHost.settings();
  assert.equal(current.peers[0]?.health, "since-restart");
  const laptopId = peerId(laptop.identity.publicKey);
  assert.equal((await resumedHost.post({ action: "revoke", id: laptopId, revision: current.revision })).statusCode, 200);
  await resumedHost.stop();
  const restartedHost = machinePc(t, now, unused, destination, host.home, host.identity);
  const removed = (await restartedHost.settings()).peers[0];
  assert.deepEqual([removed?.health, removed?.notify], ["revoked", true]);
});

test("unreadable or resetting machine state gives offline-reset guidance", async t => {
  const pc = machinePc(t, () => 150_000, () => Promise.reject(new Error("Unexpected transport request")), destination);
  const folder = openPrivateFolder(pc.home, { create: true });
  folder.write("machines.json", "{");
  const reply = await pc.fetchSettings();
  assert.equal(reply.statusCode, 503);
  assert.match(reply.body, /offline reset/);
  assert.match(reply.body, /machine-sharing-unreadable/);
  folder.write("machines.json", JSON.stringify({ version: 1, resetting: true }));
  assert.match((await pc.fetchSettings()).body, /offline reset/);
});

test("pairing finishes when an unrelated revocation is acknowledged after the peer accepts", async t => {
  const fixture = pairedFixture(t);
  const oldPeer = new Identity().publicKey;
  fixture.b.change(state => {
    state.peers.push({ key: oldPeer, label: "Old desktop", origin: destination, role: "send", relationship: randomUUID(), revoked: true, notify: true });
  });
  const ready = Promise.withResolvers<undefined>();
  const release = Promise.withResolvers<undefined>();
  const sender = new Sender(fixture.b, fixture.senderKey, async (...args) => {
    const answer = await fixture.transport(...args);
    if (args[1] === paths.exchange) {
      ready.resolve(undefined);
      await release.promise;
      fixture.b.change(state => {
        const old = state.peers.find(peer => peer.key === oldPeer);
        if (old) old.notify = false;
      });
    }
    return answer;
  }, fixture.now);
  t.after(() => { release.resolve(undefined); return sender.close(); });
  const code = fixture.receiver.invite(destination, "Office");
  const pairing = sender.pair(code, "Laptop", revisionOf(fixture.b.read()));
  await Promise.race([ready.promise, pairing]);
  try { await assert.rejects(sender.pair(code, "Second browser"), /already in progress/); }
  finally { release.resolve(undefined); }
  await pairing;
  assert.deepEqual(fixture.b.status().peers.map(peer => peer.label), ["Office"]);
});

test("sender pairing refuses a reviewed revision that changes before the remote dispatch", async t => {
  const fixture = pairedFixture(t);
  const sender = new Sender(fixture.b, fixture.senderKey, async (...args) => {
    assert.equal(args[1], paths.hello, "The pairing request must not leave the source after its revision changed.");
    const answer = await fixture.transport(...args);
    fixture.b.change(state => { state.label = "Other local name"; });
    return answer;
  }, fixture.now);
  t.after(() => sender.close());
  const code = fixture.receiver.invite(destination, "Office");
  await assert.rejects(sender.pair(code, "Laptop", revisionOf(fixture.b.read())), /sharing changed/i);
  assert.equal(fixture.b.read().peers.length, 0);
  assert.equal(fixture.a.read().peers.length, 0);
});

test("the sender displays read health after a report is accepted", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant } = await fixture.approve("atlas");
  const inFlight = Promise.withResolvers<undefined>();
  const release = Promise.withResolvers<undefined>();
  fixture.pending(() => {
    inFlight.resolve(undefined);
    return release.promise;
  });
  const sent = fixture.sender.sendReport(grant, { ...payload(grant), sampleHealth: "failed" });
  await Promise.race([inFlight.promise, sent]);
  try { assert.equal(fixture.sender.activity(grant), "awaiting-report"); }
  finally { release.resolve(undefined); }
  assert.equal(await sent, true);
  assert.equal(fixture.sender.activity(grant), "read-incomplete");
});

test("owner-issued codes can finish via the command route and stale cancellation preserves a new code", async t => {
  let time = 170_000;
  const now = () => time;
  const host = machinePc(t, now, () => Promise.reject(new Error("Unexpected transport request")), destination);
  const laptop = machinePc(t, now, (_address, path, body) => path === paths.hello
    ? host.receiver.start(destination, opening.parse(body)) : host.receiver.exchange(destination, envelope.parse(body)), null);
  const { revision } = await host.settings();
  const issued = await host.post({ action: "invite", revision, label: "Desktop" });
  assert.equal(issued.headers["cache-control"], "no-store");
  const browserCode = machineAnswer.parse(issued.json());
  assert.equal(browserCode.kind, "invitation");
  assert.ok(!JSON.stringify(await host.settings()).includes(browserCode.code));
  time += 120_001;
  assert.equal((await host.settings()).invitation, null);
  const next = await host.post({ action: "invite", revision: (await host.settings()).revision, label: "Desktop" });
  const fresh = machineAnswer.parse(next.json());
  assert.equal(fresh.kind, "invitation");
  assert.equal((await host.post({ action: "cancel", invitation: browserCode.invitation.id })).statusCode, 409);
  assert.equal((await laptop.command({ action: "pair", code: fresh.code, label: "Laptop" })).kind, "ok");
  assert.equal((await host.settings()).peers[0]?.label, "Laptop");
  assert.equal((await host.settings()).invitation, null);
});

function pairedFixture(t: TestContext, versions?: number[], receiverVersions?: number[]) {
  const left = newHome();
  const right = newHome();
  const a = new MachineStore(left);
  const b = new MachineStore(right);
  let time = 100_000;
  const now = () => time;
  const receiverKey = openIdentity(openPrivateFolder(left, { create: true }));
  const senderKey = openIdentity(openPrivateFolder(right, { create: true }));
  let receiver = new Receiver(a, receiverKey, now, receiverVersions);
  let pending: ((signal: AbortSignal) => Promise<void>) | undefined;
  let offline = false;
  const captured: unknown[] = [];
  const transport: Transport = async (address, path, body, signal) => {
    assert.equal(address, destination);
    captured.push(body);
    if (offline) throw new Error("fixture disconnected");
    if (path === paths.hello || path === paths.summaryHello) return receiver.start(address, opening.parse(body), path === paths.summaryHello);
    await pending?.(signal);
    signal.throwIfAborted();
    return receiver.exchange(address, envelope.parse(body), path === paths.summaryExchange);
  };
  let sender = new Sender(b, senderKey, transport, now, versions);
  t.after(() => sender.close());
  async function approve(name: string, receiving = https, sending = ssh) {
    const local = openRegistry(left).register(repository(left, name, receiving));
    const remote = openRegistry(right).register(repository(right, name, sending));
    const grant = sender.offer(peerId(receiverKey.publicKey), remote.id, originFingerprint(sending));
    assert.equal(await sender.poll(), true);
    assert.equal(receiver.expected(local.id)[0]?.status, "pending");
    receiver.approve(grant, local.id);
    assert.equal(await sender.poll(), true);
    return { grant, local, remote };
  }
  return {
    a, b, receiverKey, senderKey, now, captured, transport, approve, left, right,
    pending: (value?: typeof pending) => { pending = value; },
    offline: (value: boolean) => { offline = value; },
    advance: (ms: number) => { time += ms; },
    get sender() { return sender; },
    get receiver() { return receiver; },
    async restart(afterVersions = versions) {
      await sender.close();
      receiver = new Receiver(a, receiverKey, now, receiverVersions);
      sender = new Sender(b, senderKey, transport, now, afterVersions);
    },
    pair: () => sender.pair(receiver.invite(destination, "Office"), "Laptop"),
  };
}

test("origin fingerprints use one Git fetch URL and isolate forks, aliases and multiple clones", () => {
  assert.equal(originFingerprint(ssh), originFingerprint(https));
  assert.equal(originFingerprint("ssh://git@code.example.test/Team/Atlas.git"), originFingerprint(ssh));
  assert.equal(originFingerprint("SSH://git@code.example.test:22/Team/Atlas.git"), originFingerprint(ssh));
  assert.notEqual(originFingerprint("https://code.example.test/team/Atlas"), originFingerprint(ssh));
  assert.notEqual(originFingerprint("https://code.example.test/Someone/Atlas"), originFingerprint(ssh));
  assert.throws(() => originFingerprint("git@alias:Team/Atlas"), /aliases/i);
  assert.throws(() => originFingerprint("https://code.example.test/Other/../Team/Atlas"));
  const home = newHome();
  const registry = openRegistry(home);
  const base = registry.register(repository(home, "uno", ssh));
  const clone = registry.register(repository(home, "two", https));
  runGitText(base.path, ["config", "remote.backup.url", "https://elsewhere.example.test/Other/Repo"]);
  const selected = registeredProject(home, base.id);
  assert.equal(selected.fingerprint, registeredProject(home, clone.id).fingerprint);
  assert.notEqual(selected.generation, registeredProject(home, clone.id).generation);
  runGitText(base.path, ["config", "--add", "remote.origin.url", https]);
  assert.throws(() => registeredProject(home, base.id), /one standard/i);
});

function syncGitCalls(t: TestContext) {
  const calls = t.mock.method(childProcess, "execFileSync");
  syncBuiltinESMExports();
  t.after(() => { calls.mock.restore(); syncBuiltinESMExports(); });
  return () => calls.mock.calls.filter(call => call.arguments[0] === "git").length;
}

test("steady sharing polls and summary rounds start zero synchronous Git commands", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant, local } = await fixture.approve("atlas");
  const project = registeredProject(fixture.left, local.id);
  fixture.a.change(state => {
    state.receiverProjects = [{ ...project, label: "Atlas", senders: [peerId(fixture.senderKey.publicKey)] }];
  });
  fixture.sender.summaryConsent(grant, true);
  let age = process.hrtime.bigint();
  t.mock.method(process.hrtime, "bigint", () => age);
  const count = syncGitCalls(t);
  const rounds: number[] = [];
  const summaries: number[] = [];
  for (let round = 0; round < 3; round++) {
    const before = count();
    assert.equal(await fixture.sender.poll(), true);
    rounds.push(count() - before);
    const beforeSummary = count();
    await fixture.sender.pollSummaries();
    summaries.push(count() - beforeSummary);
    fixture.advance(31_000);
    age += 31_000_000_000n;
  }
  assert.deepEqual({ polls: rounds, summaries }, { polls: [0, 0, 0], summaries: [0, 0, 0] });
});

test("a desktop receiver tick renews Git proof past its original expiry without a synchronous read", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { local } = await fixture.approve("atlas");
  const selected = registeredProject(fixture.left, local.id);
  let age = process.hrtime.bigint();
  t.mock.method(process.hrtime, "bigint", () => age);
  assert.equal(checkProject(fixture.left, selected), "current");
  t.mock.timers.enable({ apis: ["setInterval"] });
  const pc = machinePc(t, fixture.now, fixture.transport, null, fixture.left, fixture.receiverKey, false);
  const refresh = pc.receiver.refresh.bind(pc.receiver);
  let refreshed = Promise.withResolvers<undefined>();
  t.mock.method(pc.receiver, "refresh", () => {
    const state = refresh();
    refreshed.resolve(undefined);
    return state;
  });
  const count = syncGitCalls(t);
  for (let tick = 0; tick < 5; tick++) {
    refreshed = Promise.withResolvers<undefined>();
    age += 15_000_000_000n;
    t.mock.timers.tick(15_000);
    await refreshed.promise;
  }
  assert.equal(count(), 0);
});

test("a stopped sender does not refresh Git to send another report", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant, remote } = await fixture.approve("atlas");
  await fixture.sender.close();
  const later = process.hrtime.bigint() + 61_000_000_000n;
  t.mock.method(process.hrtime, "bigint", () => later);
  let reads = 0;
  t.mock.method(childProcess.ChildProcess.prototype, "emit", function (this: ChildProcess, event: string, ...args: unknown[]) {
    if (event === "exit" && this.spawnargs.includes(remote.path)) reads++;
    return EventEmitter.prototype.emit.bind(this)(event, ...args);
  });
  assert.equal(await fixture.sender.sendReport(grant, payload(grant)), false);
  assert.equal(reads, 0);
});

test("origin changes invalidate sharing even when config stat fields are identical", t => {
  const home = newHome();
  const path = repository(home, "atlas", ssh);
  const saved = registeredProject(home, openRegistry(home).register(path).id);
  const config = join(path, ".git", "config");
  const stat = fs.statSync(config, { bigint: true });
  const originalFstat = fs.fstatSync.bind(fs);
  const sameFile = t.mock.method(fs, "fstatSync", (...args: Parameters<typeof fs.fstatSync>) => {
    const info = originalFstat(...args);
    return info.ino === stat.ino && info.dev === stat.dev ? stat : info;
  });
  t.after(() => { sameFile.mock.restore(); syncBuiltinESMExports(); });
  const original = statSync;
  const fixed = t.mock.method(fs, "statSync", (...args: Parameters<typeof fs.statSync>) =>
    args[0] === config && args[1]?.bigint ? stat : original(...args));
  syncBuiltinESMExports();
  t.after(() => { fixed.mock.restore(); syncBuiltinESMExports(); });
  assert.equal(checkProject(home, saved), "current");
  const text = readFileSync(config, "utf8");
  writeFileSync(config, text.replace("Team/Atlas", "Fork/Atlas"));
  assert.equal(fs.statSync(config).size, text.length);
  assert.equal(checkProject(home, saved), "changed");
});

test("a failed refresh keeps the previous proof until its original expiry", async t => {
  const home = newHome();
  const { id, path } = openRegistry(home).register(repository(home, "atlas", ssh));
  const saved = registeredProject(home, id);
  let age = process.hrtime.bigint();
  t.mock.method(process.hrtime, "bigint", () => age);
  assert.equal(checkProject(home, saved), "current");
  age += 31_000_000_000n;
  t.mock.method(childProcess.ChildProcess.prototype, "emit", function (this: ChildProcess, event: string, ...args: unknown[]) {
    if (event === "close" && this.spawnargs.includes(path)) return EventEmitter.prototype.emit.bind(this)(event, 128, null);
    return EventEmitter.prototype.emit.bind(this)(event, ...args);
  });
  await refreshProject(home, saved);
  const count = syncGitCalls(t);
  assert.equal(checkProject(home, saved), "current");
  assert.equal(count(), 0);
  age += 29_000_000_000n;
  assert.equal(checkProject(home, saved), "current");
  assert.equal(count(), 2);
});

test("a stale generation cannot evict or block the current sharing proof", async t => {
  const home = newHome();
  const path = repository(home, "atlas", ssh);
  const registry = openRegistry(home);
  const saved = registeredProject(home, registry.register(path).id);
  const stale = { ...saved, generation: randomUUID() };
  let age = process.hrtime.bigint();
  t.mock.method(process.hrtime, "bigint", () => age);
  assert.equal(checkProject(home, saved), "current");
  const count = syncGitCalls(t);
  assert.equal(checkProject(home, stale), "changed");
  assert.equal(checkProject(home, saved), "current");
  age += 60_000_000_000n;
  await Promise.all([refreshProject(home, stale), refreshProject(home, saved)]);
  assert.equal(checkProject(home, saved), "current");
  assert.equal(count(), 0);
});

test("local pull associations reuse Git proof across checks polls past expiry", async t => {
  const home = newHome();
  const path = repository(home, "atlas", "https://github.com/Team/Atlas");
  const registry = openRegistry(home);
  const saved = registeredProject(home, registry.register(path).id);
  const now = 100_000;
  const item = { repository: "Team/Atlas", number: 1, run: randomUUID(), refs: ["atlas/1a"], published: now };
  registry.publishPull(saved.id, item, false);
  let age = process.hrtime.bigint();
  t.mock.method(process.hrtime, "bigint", () => age);
  const reader = new GitHub(() => now, () => Promise.reject(new Error("No fixture request")), () => undefined);
  const checks = new Checks(new MachineStore(home), () => now, undefined, reader);
  t.after(() => checks.close());
  const count = syncGitCalls(t);
  for (let round = 0; round < 3; round++) {
    await checks.poll();
    assert.deepEqual(registry.currentPulls(saved.id, now), [item]);
    age += 31_000_000_000n;
  }
  assert.equal(count(), 0);
});

test("pull confirmation reads an included origin again before removing the association", async () => {
  const home = newHome();
  const origin = "https://github.com/Team/Atlas";
  const path = repository(home, "atlas", origin);
  const include = join(path, ".git", "shared-origin");
  const setOrigin = (url: string) => writeFileSync(include, '[remote "origin"]\nurl = ' + url + "\n");
  runGitText(path, ["config", "--unset", "remote.origin.url"]);
  runGitText(path, ["config", "include.path", "shared-origin"]);
  setOrigin(origin);
  const registry = openRegistry(home);
  const { id } = registry.register(path);
  const item = { repository: "Team/Atlas", number: 1, run: randomUUID(), refs: ["atlas/1a"], published: 100_000 };
  registry.publishPull(id, item, false);
  assert.deepEqual(registry.currentPulls(id, item.published), [item]);
  setOrigin("https://github.com/Fork/Atlas");
  await registry.confirmPull(id, item, null);
  setOrigin(origin);
  assert.deepEqual(registry.currentPulls(id, item.published), [item]);
});

test("a repository origin change blocks the next report and restoring it restores project health", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant, remote } = await fixture.approve("atlas");
  const selected = registeredProject(fixture.right, remote.id);
  assert.equal(checkProject(fixture.right, selected), "current");
  runGitText(remote.path, ["remote", "set-url", "origin", "https://code.example.test/Other/Atlas"]);
  assert.equal(checkProject(fixture.right, selected), "changed");
  assert.equal(await fixture.sender.sendReport(grant, payload(grant)), false);
  assert.deepEqual(fixture.receiver.latest(), []);
  runGitText(remote.path, ["remote", "set-url", "origin", ssh]);
  assert.equal(checkProject(fixture.right, selected), "current");
});

test("sharing checks catch ambiguous origins, absent or regenerated registrations and replaced folders", () => {
  const home = newHome();
  const registry = openRegistry(home);
  const { id, path } = registry.register(repository(home, "atlas", ssh));
  const saved = registeredProject(home, id);
  assert.equal(checkProject(home, saved), "current");
  runGitText(path, ["config", "--add", "remote.origin.url", https]);
  assert.equal(checkProject(home, saved), "changed");
  runGitText(path, ["config", "--replace-all", "remote.origin.url", ssh]);
  assert.equal(checkProject(home, saved), "current");
  renameSync(path, join(home, "renamed"));
  assert.equal(checkProject(home, saved), "unavailable");
  repository(home, "atlas", "https://code.example.test/Other/Atlas");
  assert.equal(checkProject(home, saved), "changed");
  runGitText(path, ["remote", "set-url", "origin", ssh]);
  assert.equal(checkProject(home, saved), "current");
  registry.remove(id);
  assert.equal(checkProject(home, saved), "changed");
  assert.equal(registry.register(path).id, id);
  assert.equal(checkProject(home, saved), "changed");
  assert.equal(checkProject(home, registeredProject(home, id)), "current");
});

test("a separate Git directory reuses proof and detects a redirected Git file", t => {
  const home = newHome();
  const path = join(home, "atlas");
  const metadata = join(home, "metadata");
  mkdirSync(path);
  runGitText(path, ["init", "--separate-git-dir", metadata]);
  runGitText(path, ["config", "remote.origin.url", ssh]);
  const saved = registeredProject(home, openRegistry(home).register(path).id);
  assert.equal(checkProject(home, saved), "current");
  const count = syncGitCalls(t);
  assert.equal(checkProject(home, saved), "current");
  const reused = count();
  const other = repository(home, "other", "https://code.example.test/Other/Atlas");
  rmSync(join(path, ".git"));
  writeFileSync(join(path, ".git"), "gitdir: " + join(other, ".git") + "\n");
  assert.equal(checkProject(home, saved), "changed");
  assert.equal(reused, 0);
});

test("included Git config is read again when the sharing proof expires", t => {
  const home = newHome();
  const path = repository(home, "atlas", ssh);
  const include = join(path, ".git", "shared-origin");
  runGitText(path, ["config", "--unset", "remote.origin.url"]);
  runGitText(path, ["config", "include.path", "shared-origin"]);
  writeFileSync(include, '[remote "origin"]\nurl = ' + ssh + "\n");
  const saved = registeredProject(home, openRegistry(home).register(path).id);
  let time = process.hrtime.bigint();
  t.mock.method(process.hrtime, "bigint", () => time);
  assert.equal(checkProject(home, saved), "current");
  writeFileSync(include, '[remote "origin"]\nurl = https://code.example.test/Other/Atlas\n');
  time += 59_999_000_000n;
  const beforeExpiry = checkProject(home, saved);
  time += 1_000_000n;
  assert.equal(checkProject(home, saved), "changed");
  assert.equal(beforeExpiry, "current");
});

test("concurrent sharing rounds share a refresh and discard an origin changed during that read", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant, remote } = await fixture.approve("atlas");
  fixture.sender.summaryConsent(grant, true);
  const selected = registeredProject(fixture.right, remote.id);
  let time = process.hrtime.bigint();
  t.mock.method(process.hrtime, "bigint", () => time);
  assert.equal(checkProject(fixture.right, selected), "current");
  time += 31_000_000_000n;
  let reads = 0;
  t.mock.method(childProcess.ChildProcess.prototype, "emit", function (this: ChildProcess, event: string, ...args: unknown[]) {
    if (event === "exit" && this.spawnargs.includes(remote.path) && this.spawnargs.some(arg => arg.includes("repositoryformatversion"))) {
      reads++;
      if (reads === 1) runGitText(remote.path, ["remote", "set-url", "origin", "https://code.example.test/Other/Atlas"]);
    }
    return EventEmitter.prototype.emit.bind(this)(event, ...args);
  });
  await Promise.all([fixture.sender.poll(), fixture.sender.pollSummaries()]);
  assert.equal(reads, 1, "both lanes share the async config read");
  assert.equal(checkProject(fixture.right, selected), "changed");
  assert.equal(await fixture.sender.sendReport(grant, payload(grant)), false);
  assert.deepEqual(fixture.receiver.latest(), []);
});

test("sharing goes on after a move only while the new folder has the same origin", () => {
  const home = newHome();
  const registry = openRegistry(home);
  const { id, path } = registry.register(repository(home, "atlas", ssh));
  const saved = registeredProject(home, id, true);
  assert.equal(checkProject(home, saved), "current");
  const to = join(home, "renamed");
  renameSync(path, to);
  assert.equal(checkProject(home, saved), "unavailable");
  registry.move(id, to, true);
  assert.equal(checkProject(home, saved), "current");
  assert.deepEqual(registeredProject(home, id), saved);
  const fork = repository(home, "fork", "https://code.example.test/Someone/Atlas");
  rmSync(to, { recursive: true });
  registry.move(id, fork, true);
  assert.equal(checkProject(home, saved), "changed");
});

test("pinning, approvals, encrypted scoped reports and restart use fresh proof", async t => {
  const fixture = pairedFixture(t);
  const code = fixture.receiver.invite(destination, "Office");
  const decoded = invitation.parse(JSON.parse(Buffer.from(code, "base64url").toString("utf8")));
  await fixture.sender.pair(code, "Laptop");
  const outsider = new Sender(new MachineStore(newHome()), new Identity(), fixture.transport, fixture.now);
  t.after(() => outsider.close());
  await assert.rejects(outsider.pair(code, "Other"), /invitation|proof|pairing/i);
  assert.equal(fixture.a.status().peers.length, 1);
  const grant = await fixture.approve("atlas");
  assert.equal(fixture.receiver.expected(grant.local.id)[0]?.name, "Laptop");
  assert.ok(fixture.sender.correlation(grant.grant));
  assert.equal(await fixture.sender.sendReport(grant.grant, payload(grant.grant)), true);
  assert.deepEqual(fixture.receiver.latest().map(row => row.snapshot), [payload(grant.grant)]);
  const sent = JSON.stringify(fixture.captured);
  assert.ok(!sent.includes("sampleHealth") && !sent.includes(decoded.secret) && !sent.includes("Team/Atlas"));
  const last = envelope.parse(fixture.captured.at(-1));
  await assert.rejects(fixture.receiver.exchange(destination, last), /expired|replayed/i);
  await fixture.restart();
  await assert.rejects(fixture.receiver.exchange(destination, last), /expired|replayed/i);
  assert.deepEqual(fixture.receiver.latest(), []);
  await fixture.sender.poll();
  assert.equal(await fixture.sender.sendReport(grant.grant, payload(grant.grant)), true);
  assert.equal(fixture.receiver.latest().length, 1);
});

test("offline project and machine revocations survive restart and never resurrect an old registration", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const first = await fixture.approve("atlas");
  const second = await fixture.approve("grove", "https://code.example.test/Team/Grove", "git@code.example.test:Team/Grove.git");
  fixture.offline(true);
  fixture.b.revoke(first.grant);
  assert.equal(await fixture.sender.poll(), false);
  assert.ok(fixture.b.read().grants.find(one => one.id === first.grant)?.notify);
  await fixture.restart();
  fixture.offline(false);
  await fixture.sender.poll();
  assert.equal(fixture.a.read().grants.some(one => one.id === first.grant), false);
  assert.equal(await fixture.sender.sendReport(first.grant, payload(first.grant)), false);
  assert.equal(await fixture.sender.sendReport(second.grant, payload(second.grant)), true);
  const registry = openRegistry(fixture.left);
  fixture.offline(true);
  registry.remove(second.local.id);
  assert.equal(registry.register(second.local.path).id, second.local.id);
  await fixture.restart();
  fixture.offline(false);
  await fixture.sender.poll();
  assert.equal(await fixture.sender.sendReport(second.grant, payload(second.grant)), false);
  assert.deepEqual(fixture.receiver.expected(second.local.id), []);
  fixture.a.revoke(peerId(fixture.senderKey.publicKey));
  await fixture.sender.poll();
  assert.equal(fixture.b.read().peers.length, 0);
  assert.equal(fixture.a.read().peers.length, 0);
});

test("revoking while a report is in flight cancels it and leaves the other project available", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const first = await fixture.approve("atlas");
  const second = await fixture.approve("grove", "https://code.example.test/Team/Grove", "git@code.example.test:Team/Grove.git");
  const entered = Promise.withResolvers<undefined>();
  const hold = Promise.withResolvers<undefined>();
  fixture.pending(async () => {
    entered.resolve(undefined);
    await hold.promise;
  });
  const sending = fixture.sender.sendReport(first.grant, payload(first.grant));
  await entered.promise;
  fixture.sender.revoke(first.grant);
  fixture.pending();
  hold.resolve(undefined);
  assert.equal(await sending, false);
  assert.deepEqual(fixture.receiver.latest(), []);
  assert.equal(await fixture.sender.sendReport(second.grant, payload(second.grant)), true);
});

test("mixed feed versions and a changed key cannot resume export", async t => {
  const fixture = pairedFixture(t, [4]);
  await fixture.pair();
  const { grant, local } = await fixture.approve("atlas");
  assert.equal(fixture.sender.contact(grant)?.status, "update-required");
  assert.equal(fixture.receiver.expected(local.id)[0]?.status, "update required");
  assert.equal(await fixture.sender.sendReport(grant, payload(grant)), false);
  await fixture.restart([1, 2]);
  await fixture.sender.poll();
  assert.equal(await fixture.sender.sendReport(grant, payload(grant)), true);
  const wrong = new Receiver(fixture.a, new Identity(), fixture.now);
  const changeKey: Transport = (address, path, body) => Promise.resolve(path === paths.hello
    ? wrong.start(address, opening.parse(body)) : wrong.exchange(address, envelope.parse(body)));
  const sender = new Sender(fixture.b, fixture.senderKey, changeKey, fixture.now);
  t.after(() => sender.close());
  assert.equal(await sender.poll(), false);
  assert.equal(sender.contact(peerId(fixture.receiverKey.publicKey))?.status, "pairing required");
  assert.equal(await sender.sendReport(grant, payload(grant)), false);
});

test("a sender cannot switch roles or destinations until it revokes, and old invitations expire", async t => {
  const fixture = pairedFixture(t);
  const code = fixture.receiver.invite(destination, "Office");
  fixture.advance(120_001);
  await assert.rejects(fixture.sender.pair(code, "Laptop"), /invitation|pairing/i);
  await fixture.pair();
  const local = new Receiver(fixture.b, fixture.senderKey, fixture.now);
  assert.throws(() => local.invite(destination, "Laptop"), /revoke/i);
  const other = new Receiver(new MachineStore(newHome()), new Identity(), fixture.now);
  await assert.rejects(fixture.sender.pair(other.invite(destination, "Other"), "Laptop"), /revoke/i);
  const receiverAsSender = new Sender(fixture.a, fixture.receiverKey, fixture.transport, fixture.now);
  t.after(() => receiverAsSender.close());
  await assert.rejects(receiverAsSender.pair(other.invite(destination, "Other"), "Office"), /revoke/i);
});

test("unsafe or damaged state stops sharing, and offline reset rotates keys and generations", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { local } = await fixture.approve("atlas");
  const generation = registeredProject(fixture.left, local.id).generation;
  const folder = openPrivateFolder(fixture.left, { create: true });
  folder.write("machines.json", "{");
  assert.throws(() => fixture.receiver.latest(), /unreadable/i);
  const release = takeLock(folder);
  assert.ok(release);
  try { assert.throws(() => fixture.a.reset(), /stop the dashboard/i); }
  finally { release(); }
  folder.write("machines.json", JSON.stringify({ resetting: true }));
  await assert.rejects(start({ home: fixture.left }), /finish the offline machine sharing reset/i);
  fixture.a.reset();
  assert.notEqual(openIdentity(folder).publicKey, fixture.receiverKey.publicKey);
  assert.notEqual(registeredProject(fixture.left, local.id).generation, generation);
  assert.deepEqual(fixture.a.status().peers, []);
});

test("each sender has distinct permissions and shares only the receiver's project correlation key", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const first = await fixture.approve("atlas");
  const otherHome = newHome();
  const otherProject = openRegistry(otherHome).register(repository(otherHome, "atlas", ssh));
  const other = new Sender(new MachineStore(otherHome), new Identity(), fixture.transport, fixture.now);
  t.after(() => other.close());
  await other.pair(fixture.receiver.invite(destination, "Office"), "Spare");
  const second = other.offer(peerId(fixture.receiverKey.publicKey), otherProject.id, originFingerprint(ssh));
  await other.poll();
  assert.equal(await other.sendReport(first.grant, payload(first.grant)), false);
  assert.equal(await other.sendReport(second, payload(second)), false);
  fixture.receiver.approve(second, first.local.id);
  await other.poll();
  assert.equal(other.correlation(second), fixture.sender.correlation(first.grant));
  assert.equal(await other.sendReport(second, payload(second)), true);
  assert.equal(await fixture.sender.sendReport(first.grant, payload(first.grant)), true);
  assert.equal(fixture.receiver.latest().length, 2);
  fixture.a.revoke(first.grant);
  assert.deepEqual(fixture.receiver.latest().map(row => row.grant), [second]);
  fixture.b.revoke(first.grant);
  await fixture.sender.poll();
  assert.equal(fixture.a.read().grants.some(grant => grant.id === first.grant), false);
  assert.equal(fixture.b.read().grants.some(grant => grant.id === first.grant), false);
});

test("transient origin reads pause both ends without losing approvals or correlations", async t => {
  const fixture = pairedFixture(t);
  assert.equal(await fixture.sender.poll(), true);
  assert.equal(fixture.captured.length, 0);
  await fixture.pair();
  const { grant, local, remote } = await fixture.approve("atlas");
  const key = fixture.sender.correlation(grant);
  assert.ok(key);
  for (const project of [local, remote]) {
    const config = join(project.path, ".git", "config");
    const before = readFileSync(config);
    try {
      writeFileSync(config, "[broken");
      assert.equal(await fixture.sender.sendReport(grant, payload(grant)), false);
      await fixture.sender.poll();
      assert.equal(fixture.receiver.latest().length, project === local ? 0 : 1);
      assert.equal(fixture.a.read().grants[0]?.revoked, false);
      assert.equal(fixture.b.read().grants[0]?.revoked, false);
      assert.equal(fixture.a.read().correlations[0]?.key, key);
    } finally { writeFileSync(config, before); }
    await fixture.sender.poll();
    assert.equal(fixture.sender.correlation(grant), key);
    assert.equal(await fixture.sender.sendReport(grant, payload(grant)), true);
  }
  const senderRegistry = openRegistry(fixture.right);
  fixture.offline(true);
  senderRegistry.remove(remote.id);
  assert.equal(senderRegistry.register(remote.path).id, remote.id);
  await fixture.restart();
  await fixture.sender.poll();
  assert.ok(fixture.b.read().grants[0]?.notify);
  fixture.offline(false);
  await fixture.sender.poll();
  assert.equal(fixture.a.read().grants.length, 0);
});

test("a proven session is consumed before opening its one permitted envelope", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const relationship = fixture.b.read().peers[0]?.relationship;
  assert.ok(relationship);
  const opened = await begin(fixture.senderKey, destination, fixture.receiverKey.publicKey, { kind: "peer", relationship });
  const session = opened.finish(await fixture.receiver.start(destination, opened.opening));
  const malformed = await session.seal("request", 1, { action: "fixture-invalid" });
  await assert.rejects(fixture.receiver.exchange(destination, malformed));
  const valid = await session.seal("request", 1, { action: "check" });
  await assert.rejects(fixture.receiver.exchange(destination, valid), /expired|replayed/i);
});

test("a fresh invitation recovers when neither pairing confirmation reached the sender", async t => {
  const f = pairedFixture(t);
  const lost: Transport = async (address, path, body, signal) => {
    const result = await f.transport(address, path, body, signal);
    if (path === paths.exchange) throw new Error("Fixture lost the response.");
    return result;
  };
  const sender = new Sender(f.b, f.senderKey, lost, f.now);
  t.after(() => sender.close());
  await assert.rejects(sender.pair(f.receiver.invite(destination, "Office"), "Laptop"), (error: unknown) =>
    error instanceof PairingUncertain && /lost the response/i.test(String(error.cause)));
  assert.equal(f.a.read().peers.length, 1);
  assert.equal(f.b.read().peers.length, 0);
  f.a.revoke(peerId(f.senderKey.publicKey));
  const before = f.a.read().peers[0]?.relationship;
  await f.pair();
  assert.notEqual(f.a.read().peers[0]?.relationship, before);
  assert.equal(f.a.read().peers[0]?.relationship, f.b.read().peers[0]?.relationship);
  assert.deepEqual(f.a.read().grants, []);
});

test("receiver caps pending grants per peer and reclaims acknowledged revocations", async t => {
  const f = pairedFixture(t);
  await f.pair();
  const otherStore = new MachineStore(newHome());
  const otherKey = new Identity();
  const other = new Sender(otherStore, otherKey, f.transport, f.now);
  t.after(() => other.close());
  await other.pair(f.receiver.invite(destination, "Office"), "Spare");
  const first = f.b.read().peers[0]?.relationship;
  const second = otherStore.read().peers[0]?.relationship;
  assert.ok(first);
  assert.ok(second);
  const project = { id: "1".repeat(64), generation: randomUUID(), fingerprint: "2".repeat(64) };
  async function connect(key: Identity, relationship: string, id: string) {
    const opened = await begin(key, destination, f.receiverKey.publicKey, { kind: "grant", id, relationship });
    return opened.finish(await f.receiver.start(destination, opened.opening));
  }
  async function offer(key: Identity, relationship: string, id: string) {
    const active = await connect(key, relationship, id);
    const reply = await f.receiver.exchange(destination, await active.seal("request", 1, { action: "offer", project }));
    return active.open("response", reply);
  }
  const grants = Array.from({ length: GRANT_LIMIT }, () => randomUUID());
  for (const id of grants) {
    assert.deepEqual(await offer(f.senderKey, first, id), { status: "pending" });
    assert.deepEqual(await offer(otherKey, second, randomUUID()), { status: "pending" });
  }
  await assert.rejects(offer(f.senderKey, first, randomUUID()), /project limit/i);
  const burst = grants.slice(0, 6);
  await Promise.all(burst.map(id => connect(f.senderKey, first, id)));
  await assert.rejects(connect(f.senderKey, first, randomUUID()), /limit/i);
  await connect(otherKey, second, randomUUID());
  f.advance(15_001);
  const oldest = grants[0];
  assert.ok(oldest);
  f.a.revoke(oldest);
  const own = await connect(f.senderKey, first, oldest);
  const done = await f.receiver.exchange(destination, await own.seal("request", 1, { action: "ack" }));
  assert.deepEqual(await own.open("response", done), { status: "revoked" });
  assert.equal(f.a.read().grants.some(grant => grant.id === oldest), false);
  assert.deepEqual(await offer(f.senderKey, first, randomUUID()), { status: "pending" });
  await assert.rejects(offer(otherKey, second, randomUUID()), /project limit/i);
});

test("HTTPS machine transport restricts destination, wire size, response and deadlines", async t => {
  assert.equal(tailnetAddress("::ffff:100.64.0.5"), true);
  assert.equal(tailnetAddress("::ffff:6440:5"), true);
  assert.equal(tailnetAddress("fd7a:115c:a1e0::5"), true);
  for (const outside of ["::ffff:192.168.1.1", "100.128.0.1", "fd7a:115c:a1e1::1", "127.0.0.1", "2001:db8::1"]) {
    assert.equal(tailnetAddress(outside), false);
  }
  let calls = 0;
  let sent = 0;
  let closes = 0;
  let code = 200;
  let address = "::ffff:100.64.0.5";
  let data = Buffer.from('{"ok":true}');
  let hanging = false;
  const connect: Connect = (url, owner, length, _, events) => {
    calls++;
    assert.equal(url.href, destination + paths.hello);
    assert.equal(owner, destination);
    assert.equal(length, 2);
    queueMicrotask(() => { events.secured(address); });
    return {
      send() {
        sent++;
        if (hanging) return;
        queueMicrotask(() => { events.status(code); events.data(data); events.end(); });
      },
      close() { closes++; },
    };
  };
  const transport = machineTransport(connect);
  const signal = new AbortController();
  await assert.rejects(transport("https://public.example.test:8443", paths.hello, {}, signal.signal));
  await assert.rejects(transport("https://office.example.ts.net", paths.hello, {}, signal.signal));
  await assert.rejects(transport(destination, paths.hello, "z".repeat(65536), signal.signal), /too large/i);
  assert.equal(calls, 0);
  assert.deepEqual(await transport(destination, paths.hello, {}, signal.signal), { ok: true });
  code = 302;
  await assert.rejects(transport(destination, paths.hello, {}, signal.signal));
  code = 200;
  data = Buffer.alloc(65_537);
  await assert.rejects(transport(destination, paths.hello, {}, signal.signal));
  address = "192.168.1.1";
  await assert.rejects(transport(destination, paths.hello, {}, signal.signal));
  assert.equal(sent, 3);
  address = "100.64.0.5";
  await assert.rejects(transport(destination, paths.hello, {}, signal.signal, () => false));
  assert.equal(sent, 3);
  hanging = true;
  const pending = transport(destination, paths.hello, {}, signal.signal);
  signal.abort();
  await assert.rejects(pending);
  const keepAlive = setTimeout(() => undefined, 1000);
  t.after(() => { clearTimeout(keepAlive); });
  await assert.rejects(machineTransport(connect, 10)(destination, paths.hello, {}, new AbortController().signal));
  assert.equal(closes, 6);
});

test("a legacy listener's sign-in response marks only summary negotiation as update required", async t => {
  const legacy = Fastify();
  t.after(() => legacy.close());
  const hostStore = new MachineStore(newHome());
  const host = new Identity();
  const receiver = new Receiver(hostStore, host, Date.now);
  const owner = "tester@example.test";
  addChecks(legacy, { address: () => destination, sessions: new PcSessions(), control: randomText(),
    phone: { owner, paired: { state: { kind: "idle" } }, ready: () => true, observe: () => undefined },
    stopping: () => false, log: noLog, sendPage: (_request, reply) => reply.send() });
  addRoutes(legacy, machineSenderRoutes(receiver, () => destination).filter(route => route.path === paths.hello || route.path === paths.exchange));
  const connect: Connect = (url, origin, _length, _signal, events) => {
    queueMicrotask(() => { events.secured("100.64.0.5"); });
    return {
      send(payload) {
        void legacy.inject({ method: "POST", url: url.pathname, payload: payload.toString(),
          headers: { origin, host: url.host, "content-type": "application/json", "tailscale-user-login": owner } }).then(reply => {
          events.status(reply.statusCode);
          events.data(Buffer.from(reply.body));
          events.end();
        }, () => events.error());
      },
      close: () => undefined,
    };
  };
  const transport = machineTransport(connect);
  const signal = new AbortController().signal;
  await assert.rejects(transport(destination, paths.summaryHello, {}, signal), SummaryEndpointUnavailable);
  await assert.rejects(transport(destination, paths.hello, {}, signal), error => !(error instanceof SummaryEndpointUnavailable));
  await assert.rejects(transport(destination, paths.summaryExchange, {}, signal), error => !(error instanceof SummaryEndpointUnavailable));
  const senderStore = new MachineStore(newHome());
  const sender = new Sender(senderStore, new Identity(), transport, Date.now);
  t.after(() => sender.close());
  const local = openRegistry(hostStore.home).register(repository(hostStore.home, "atlas", ssh));
  const remote = openRegistry(senderStore.home).register(repository(senderStore.home, "atlas", ssh));
  await sender.pair(receiver.invite(destination, "Office"), "Laptop");
  const grant = sender.offer(peerId(host.publicKey), remote.id, originFingerprint(ssh));
  assert.equal(await sender.poll(), true);
  receiver.approve(grant, local.id);
  assert.equal(await sender.poll(), true);
  sender.summaryConsent(grant, true);
  await sender.pollSummaries();
  assert.equal(sender.summaryStatus(grant), "update-required");
  assert.equal(await sender.sendReport(grant, payload(grant)), true);
});

test("a slow activity grant leaves room for unrelated grants with bounded concurrency", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const [first, ...rest] = await approveProjects(fixture, ["Slow", "Grove", "Cedar", "Maple", "Ash"]);
  assert.ok(first);
  const blocked = Promise.withResolvers<undefined>();
  const reached = Promise.withResolvers<undefined>();
  let concurrent = 0;
  let peak = 0;
  const contacted = new Set<string>();
  const sender = new Sender(fixture.b, fixture.senderKey, async (address, path, input, signal) => {
    const scope = path === paths.hello ? opening.parse(input).hello.scope : undefined;
    if (scope?.kind !== "grant") return fixture.transport(address, path, input, signal);
    peak = Math.max(peak, ++concurrent);
    try {
      if (scope.id === first.grant) await blocked.promise;
      else {
        contacted.add(scope.id);
        if (contacted.size === rest.length) reached.resolve(undefined);
        // Keep independently admitted requests observable in the same turn.
        await new Promise<void>(resolve => setImmediate(resolve));
      }
      return await fixture.transport(address, path, input, signal);
    } finally { concurrent--; }
  }, fixture.now);
  t.after(() => sender.close());
  const polling = sender.poll();
  const timeout = setTimeout(() => reached.reject(new Error("Unrelated grants did not progress")), 8000).unref();
  try {
    await reached.promise;
    assert.ok(peak > 1 && peak <= 3, `Peak grant connections: ${String(peak)}`);
  } finally {
    clearTimeout(timeout);
    blocked.resolve(undefined);
    assert.equal(await polling, true);
  }
});

async function approveProjects(fixture: ReturnType<typeof pairedFixture>, names: readonly string[]) {
  const projects = names.map(name => {
    const url = "https://code.example.test/Fixture/" + name;
    const local = openRegistry(fixture.left).register(repository(fixture.left, name, url));
    const remote = openRegistry(fixture.right).register(repository(fixture.right, name, url));
    const grant = fixture.sender.offer(peerId(fixture.receiverKey.publicKey), remote.id, originFingerprint(url));
    return { grant, local };
  });
  assert.equal(await fixture.sender.poll(), true);
  for (const { grant, local } of projects) fixture.receiver.approve(grant, local.id);
  assert.equal(await fixture.sender.poll(), true);
  return projects;
}

test("a persistently failing activity grant cannot interrupt scheduled reports from a healthy grant", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const [failing, healthy] = await approveProjects(fixture, ["Failing", "Healthy"]);
  assert.ok(failing && healthy);
  const start = fixture.now();
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: fixture.now() });
  t.mock.method(performance, "now", fixture.now);
  const failedAttempts: number[] = [];
  let withdraw = false;
  const sender = new Sender(fixture.b, fixture.senderKey, (address, path, body, signal) => {
    const scope = path === paths.hello ? opening.parse(body).hello.scope : undefined;
    if (!withdraw && scope?.kind === "grant" && scope.id === failing.grant) {
      failedAttempts.push(fixture.now() - start);
      throw new Error("Fixture grant refused");
    }
    return fixture.transport(address, path, body, signal);
  }, fixture.now, undefined, (_project, id) => payload(id));
  t.after(() => sender.close());
  const poll = t.mock.method(sender, "poll");
  sender.start();
  for (let elapsed = 0; elapsed <= 180_000; elapsed += 5000) {
    const ms = elapsed === 0 ? 0 : 5000;
    fixture.advance(ms);
    t.mock.timers.tick(ms);
    await poll.mock.calls.at(-1)?.result;
    assert.deepEqual(fixture.receiver.latest().map(report => report.snapshot.grantId), [healthy.grant],
      `the healthy grant stays live at ${String(elapsed / 1000)} seconds`);
  }
  assert.deepEqual(failedAttempts, [0, 20_000, 60_000, 120_000, 180_000], "backoff skips at most two normal polls");
  withdraw = true;
  sender.revoke(failing.grant);
  t.mock.timers.tick(0);
  await poll.mock.calls.at(-1)?.result;
  assert.deepEqual(fixture.receiver.expected(failing.local.id), [], "a grant in backoff can be revoked immediately");
});

test("a single grant refusal retries on the next scheduled poll and keeps activity live", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant } = await fixture.approve("Transient");
  const start = fixture.now();
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: start });
  t.mock.method(performance, "now", fixture.now);
  const refused: number[] = [];
  const sender = new Sender(fixture.b, fixture.senderKey, (address, path, body, signal) => {
    const scope = path === paths.hello ? opening.parse(body).hello.scope : undefined;
    const elapsed = fixture.now() - start;
    if (scope?.kind === "grant" && scope.id === grant && (elapsed === 20_000 || elapsed === 60_000)) {
      refused.push(elapsed);
      throw new Error("Fixture transient grant refusal");
    }
    return fixture.transport(address, path, body, signal);
  }, fixture.now, undefined, (_project, id) => payload(id));
  t.after(() => sender.close());
  const poll = t.mock.method(sender, "poll");
  sender.start();
  for (let elapsed = 0; elapsed <= 80_000; elapsed += 5000) {
    const tick = elapsed === 0 ? 0 : 5000;
    fixture.advance(tick);
    t.mock.timers.tick(tick);
    await poll.mock.calls.at(-1)?.result;
    const [report] = fixture.receiver.latest();
    assert.equal(report?.snapshot.grantId, grant, `grant stays live at ${String(elapsed / 1000)} seconds`);
    const expected = elapsed < 40_000 ? 0 : elapsed < 80_000 ? 40_000 : 80_000;
    assert.equal(report.seen, start + expected, "each first refusal is retried at the next poll");
  }
  assert.deepEqual(refused, [20_000, 60_000]);
});

test("summary consent withdrawn while a grant waits for a lane keeps its withdrawal status", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const projects = await approveProjects(fixture, ["Pine", "Elm", "Oak", "Willow"]);
  const fourth = projects[3];
  assert.ok(fourth);
  const blocked = Promise.withResolvers<undefined>();
  const occupied = Promise.withResolvers<undefined>();
  const seen = new Set<string>();
  const sender = new Sender(fixture.b, fixture.senderKey, async (address, path, body, signal) => {
    if (path === paths.summaryHello) {
      const { scope } = opening.parse(body).hello;
      if (scope.kind === "grant") {
        seen.add(scope.id);
        if (seen.size === 3) occupied.resolve(undefined);
        await blocked.promise;
      }
    }
    return fixture.transport(address, path, body, signal);
  }, fixture.now);
  t.after(() => sender.close());
  for (const project of projects) sender.summaryConsent(project.grant, true);
  const polling = sender.pollSummaries();
  const timeout = setTimeout(() => occupied.reject(new Error("Summary lanes did not start")), 8000).unref();
  try {
    await occupied.promise;
    sender.summaryConsent(fourth.grant, false);
  } finally {
    clearTimeout(timeout);
    blocked.resolve(undefined);
    await polling;
  }
  const status = sender.summaryStatus(fourth.grant);
  assert.ok(status === undefined || status === "withdrawal-pending", `Withdrawn summary status: ${String(status)}`);
});

test("proof of a changed identity on the detail channel clears activity keys and stops detail publication", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant } = await fixture.approve("Details");
  const wrong = new Receiver(fixture.a, new Identity(), fixture.now);
  const sender = new Sender(fixture.b, fixture.senderKey, (address, path, body, signal) =>
    path === paths.workspaceHello ? wrong.start(address, opening.parse(body), "workspace")
      : fixture.transport(address, path, body, signal), fixture.now);
  t.after(() => sender.close());
  assert.equal(await sender.poll(), true);
  assert.ok(sender.correlation(grant));
  const peer = fixture.b.read().peers[0];
  assert.ok(peer);
  sender.summaryConsent(grant, true);
  sender.details.negotiate(peer, true);
  await sender.details.poll();
  assert.equal(sender.contact(peerId(peer.key))?.status, "pairing required");
  assert.equal(sender.correlation(grant), undefined);
  assert.equal(sender.details.status(grant), "incompatible");
});

test("proof of a changed identity during an activity report cancels other grants and clears their keys", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const [first, ...others] = await approveProjects(fixture, ["Fir", "Holly", "Birch"]);
  assert.ok(first);
  const wrong = new Receiver(fixture.a, new Identity(), fixture.now);
  const waiting = Promise.withResolvers<undefined>();
  const release = Promise.withResolvers<undefined>();
  const cancelled = Promise.withResolvers<undefined>();
  const signals = new Set<AbortSignal>();
  let armed = false;
  let firstExchanges = 0;
  const sender = new Sender(fixture.b, fixture.senderKey, async (address, path, body, signal) => {
    const input = path === paths.hello ? opening.parse(body) : undefined;
    const scope = input?.hello.scope;
    if (armed && scope?.kind === "grant") {
      if (scope.id !== first.grant) {
        signals.add(signal);
        signal.addEventListener("abort", () => {
          if ([...signals].every(other => other.aborted)) cancelled.resolve(undefined);
        }, { once: true });
        if (signals.size === others.length) waiting.resolve(undefined);
        await release.promise;
      } else if (++firstExchanges === 2) {
        await waiting.promise;
        assert.ok(input);
        return wrong.start(address, input);
      }
    }
    return fixture.transport(address, path, body, signal);
  }, fixture.now, undefined, (_project, id) => payload(id));
  t.after(() => sender.close());
  assert.equal(await sender.poll(), true);
  for (const project of [first, ...others]) assert.ok(sender.correlation(project.grant));
  armed = true;
  fixture.advance(1000);
  const polling = sender.poll();
  const timeout = setTimeout(() => cancelled.reject(new Error("The other grant requests were still active after trust failed")), 8000).unref();
  try {
    await cancelled.promise;
    assert.equal(sender.contact(peerId(fixture.receiverKey.publicKey))?.status, "pairing required");
    for (const project of [first, ...others]) assert.equal(sender.correlation(project.grant), undefined);
  } finally {
    clearTimeout(timeout);
    release.resolve(undefined);
    waiting.resolve(undefined);
    await polling;
  }
});

test("an incomplete summary exchange leaves room for another approved grant on the same sender", async t => {
  const host = new Identity();
  const key = new Identity();
  const receiverStore = new MachineStore(newHome());
  receiverStore.change(state => { state.receiverProjects = []; });
  const receiver = new Receiver(receiverStore, host, Date.now);
  const senderStore = new MachineStore(newHome());
  const sender = new Sender(senderStore, key, async (address, route, body) => {
    assert.equal(address, destination);
    if (route === paths.hello || route === paths.summaryHello) {
      return receiver.start(address, opening.parse(body), route === paths.summaryHello);
    }
    return receiver.exchange(address, envelope.parse(body), route === paths.summaryExchange);
  }, Date.now);
  t.after(() => sender.close());
  await sender.pair(receiver.invite(destination, "Office"), "Laptop");
  async function approve(name: string) {
    const url = "https://code.example.test/Team/" + name;
    const fingerprint = originFingerprint(url);
    const receiverProject = receiver.addProject(name, fingerprint, [peerId(key.publicKey)]);
    const source = openRegistry(senderStore.home).register(repository(senderStore.home, name, url));
    const grant = sender.offer(peerId(host.publicKey), source.id, fingerprint);
    assert.equal(await sender.poll(), true);
    receiver.approve(grant, receiverProject, undefined, fingerprint);
    assert.equal(await sender.poll(), true);
    sender.summaryConsent(grant, true);
    return { grant, receiverProject };
  }
  const first = await approve("Atlas");
  const second = await approve("Grove");
  await sender.pollSummaries();
  receiver.summaries.select(second.receiverProject, second.grant, null);
  const peer = senderStore.read().peers.find(one => one.role === "send");
  assert.ok(peer);
  const abandoned = await begin(key, destination, host.publicKey, { kind: "grant", id: first.grant, relationship: peer.relationship }, [1], [1]);
  await receiver.start(destination, abandoned.opening, true);
  await sender.pollSummaries();
  assert.equal(sender.summaryStatus(second.grant), "selected");
  assert.equal(await sender.sendReport(second.grant, payload(second.grant)), true);
  receiverStore.change(state => { state.receiverProjects = []; });
  await sender.pollSummaries();
  assert.equal(sender.summaryStatus(second.grant), "project-unavailable");
  receiverStore.revoke(second.grant);
  await sender.pollSummaries();
  assert.equal(sender.summaryStatus(second.grant), "grant-inactive");
});

test("a current desktop receiver reports unsupported summaries while accepting activity", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant } = await fixture.approve("atlas");
  fixture.sender.summaryConsent(grant, true);
  await fixture.sender.pollSummaries();
  assert.equal(fixture.sender.summaryStatus(grant), "summary-unsupported");
  assert.equal(await fixture.sender.sendReport(grant, payload(grant)), true);
});

test("current project approval delivers an activity snapshot and reports oversize as partial", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant } = await fixture.approve("atlas");
  const report = { version: 1, grantId: grant, readHealth: "ok", sampleHealth: "disabled", assignments: [], samples: [], transitions: [], environments: [] } satisfies ReturnType<typeof payload>;
  assert.equal(await fixture.sender.sendReport(grant, { ...report, assignments: [], samples: [], transitions: [], environments: [] }), true);
  assert.deepEqual(fixture.receiver.latest()[0]?.snapshot, report);
  const samples = Array.from({ length: 600 }, (_, index) => ({
    t3Key: index.toString(16).padStart(64, "0"), observedAt: fixture.now(), state: "started" as const, execution: { source: "reporter" as const },
  }));
  const worker = { kind: "current" as const, reference: { kind: "slice" as const, key: "atlas/2a" },
    assignmentKey: "e".repeat(64), runKey: "c".repeat(64), role: "implementation" as const,
    execution: { source: "reporter" as const }, state: "started" as const, firstObservedAt: fixture.now(), observedAt: fixture.now() };
  const suppression = { kind: "suppression" as const, assignmentKey: "f".repeat(64), runKey: worker.runKey,
    t3Key: "0".repeat(64), execution: worker.execution, observedAt: fixture.now() };
  const reset = { runKey: worker.runKey, sliceRef: "atlas/2a", state: "reset" as const, at: fixture.now() - 100 };
  const obsolete = Array.from({ length: 600 }, (_, index) => ({ ...reset, sliceRef: `atlas/${String(index)}`, state: "resumed" as const }));
  const dense = { ...report, assignments: [worker, suppression], transitions: [reset, ...obsolete] };
  assert.equal(await fixture.sender.sendReport(grant, dense), true);
  assert.deepEqual(fixture.receiver.latest()[0]?.snapshot, { ...dense, transitions: [reset] });
  assert.equal(await fixture.sender.sendReport(grant, { ...dense, samples, sampleHealth: "ok" }), true);
  const accepted = fixture.receiver.latest()[0]?.snapshot;
  assert.ok(accepted);
  assert.equal(accepted.readHealth, "partial");
  assert.deepEqual(accepted.transitions, [reset]);
  assert.ok(accepted.assignments.some(row => row.assignmentKey === worker.assignmentKey));
  assert.ok(accepted.assignments.some(row => row.assignmentKey === suppression.assignmentKey));
  assert.ok(accepted.samples.length > 0);

  const manyEndings = samples.map(({ t3Key }) => ({ ...suppression, assignmentKey: t3Key, t3Key }));
  const correlatedWorker = { ...worker, t3Key: "d".repeat(64) };
  assert.equal(await fixture.sender.sendReport(grant, { ...dense, sampleHealth: "ok", samples,
    assignments: [correlatedWorker, ...manyEndings] }), true);
  const limited = fixture.receiver.latest()[0]?.snapshot;
  assert.ok(limited);
  assert.equal(limited.correlationIncomplete, true);
  assert.deepEqual(limited.samples, []);
  assert.ok(limited.assignments.some(row => row.assignmentKey === worker.assignmentKey && row.kind === "current"));
  assert.deepEqual(limited.transitions, [reset]);
});

test("a crowded report retains the older sample needed by its kept binding", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant } = await fixture.approve("atlas");
  const at = fixture.now();
  const binding = { kind: "binding" as const, assignmentKey: "a".repeat(64), runKey: "b".repeat(64), t3Key: "c".repeat(64),
    execution: { source: "environment" as const, key: "d".repeat(64) }, reference: { kind: "slice" as const, key: "atlas/Aa" },
    role: "implementation" as const, firstObservedAt: at - 40_000, observedAt: at - 30_000 };
  const bound = { t3Key: binding.t3Key, observedAt: at - 20_000, state: "started" as const, boundOnly: true as const,
    execution: binding.execution };
  const independent = Array.from({ length: 600 }, (_, index) => ({
    t3Key: index.toString(16).padStart(64, "0"), observedAt: at, state: "started" as const, execution: { source: "reporter" as const },
  }));
  assert.equal(await fixture.sender.sendReport(grant, { ...payload(grant), version: 2, assignments: [binding],
    samples: [...independent, bound], sampleHealth: "ok" }), true);
  const received = fixture.receiver.latest()[0]?.snapshot;
  assert.ok(received);
  assert.equal(received.readHealth, "partial");
  assert.deepEqual(received.assignments, [binding]);
  assert.deepEqual(received.samples.find(row => row.t3Key === binding.t3Key), bound);
  assert.ok(received.samples.some(row => row.t3Key !== binding.t3Key));
});

test("letter-ID activity falls back for v1 without dropping numeric work", async t => {
  for (const versions of [[1], [1, 2]]) {
    const fixture = pairedFixture(t, undefined, versions);
    await fixture.pair();
    const { grant } = await fixture.approve("atlas");
    const at = fixture.now();
    const refs = ["atlas/Aa", "atlas/2a"];
    const assignments = refs.map((key, index) => ({ kind: "current" as const, reference: { kind: "slice" as const, key },
      assignmentKey: String(index).repeat(64), runKey: "a".repeat(64), role: "implementation" as const,
      execution: { source: "unknown" as const }, state: "started" as const, firstObservedAt: at, observedAt: at,
      t3Key: String(index + 2).repeat(64) }));
    const samples = assignments.map(({ t3Key }) => ({ t3Key, observedAt: at, state: "started" as const, execution: { source: "reporter" as const } }));
    assert.equal(await fixture.sender.sendReport(grant, { ...payload(grant), version: 2, assignments, samples, sampleHealth: "ok" }), true);
    const snapshot = fixture.receiver.latest()[0]?.snapshot;
    assert.ok(snapshot);
    assert.equal(snapshot.version, versions.length);
    assert.equal(snapshot.readHealth, versions.length === 1 ? "partial" : "ok");
    assert.deepEqual(snapshot.assignments, versions.length === 1 ? assignments.slice(1) : assignments);
    assert.deepEqual(snapshot.samples, versions.length === 1 ? samples.slice(1) : samples);
  }
});

test("pairing-era grants and timestamps outside tolerance cannot start real reporting", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant } = await fixture.approve("atlas");
  fixture.b.change(state => {
    const row = state.grants.find(row => row.id === grant);
    if (row) delete row.consentVersion;
  });
  assert.equal(await fixture.sender.sendReport(grant, payload(grant)), false);
  assert.deepEqual(fixture.receiver.latest(), []);
  fixture.b.change(state => {
    const row = state.grants.find(row => row.id === grant);
    if (row) row.consentVersion = 1;
  });
  const skewed = new Sender(fixture.b, fixture.senderKey, fixture.transport, () => fixture.now() + 5_001);
  assert.equal(await skewed.sendReport(grant, payload(grant)), false);
  assert.deepEqual(fixture.receiver.latest(), []);
  assert.equal(await fixture.sender.sendReport(grant, payload(grant)), true);
  fixture.advance(60_001);
  assert.deepEqual(fixture.receiver.latest(), []);
  assert.equal(fixture.receiver.expected(fixture.a.read().grants[0]?.receiver?.id ?? "")[0]?.status, "offline");
});

test("approved snapshots join local work across two homes without a shared plan file", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant, local, remote } = await fixture.approve("atlas");
  const built = join(newHome(), "built");
  mkdirSync(built);
  await buildNode(built, []);
  const info = writeManifest(built);
  for (const home of [fixture.left, fixture.right]) {
    runGitText(join(home, "atlas"), ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.test",
      "commit", "--allow-empty", "-m", "Initial local checkout"]);
  }
  const core = (home: string) => openDataCore({ home, now: fixture.now, build: info.build, version: "4.1.0",
    workerFile: join(built, "worker.mjs") });
  const desktop = core(fixture.left);
  const laptop = core(fixture.right);
  t.after(async () => { await Promise.all([desktop.close(), laptop.close()]); });
  const publish = (home: string, projectId: string, id: string) => {
    const observedAt = fixture.now();
    publishObservation(openRegistry(home), { version: 1, projectId, runId: randomUUID(), observedAt,
      assignments: [{ id, attemptId: "first", state: "started", title: id, sliceRef: "sync/28", startedAt: observedAt - 1_000 }] }, observedAt);
  };
  publish(fixture.left, local.id, "desktop-task");
  publish(fixture.right, remote.id, "laptop-task");
  const sender = new Sender(fixture.b, fixture.senderKey, fixture.transport, fixture.now, undefined, laptop.activityReport);
  t.after(() => sender.close());
  desktop.followMachines?.({ receiver: fixture.receiver, sender: fixture.sender });
  laptop.followMachines?.({ receiver: new Receiver(fixture.b, fixture.senderKey, fixture.now), sender });
  const tasks = (side: ReturnType<typeof core>, id: string) => {
    const data = side.sections.get(`project:${id}`)?.data;
    return data && "state" in data ? data.tasks ?? [] : [];
  };
  await Promise.all([desktop.refresh(), laptop.refresh()]);
  assert.equal(tasks(desktop, local.id).length, 1);
  assert.equal(await sender.poll(), true);
  assert.equal(fixture.receiver.latest()[0]?.snapshot.grantId, grant);
  await desktop.refresh();
  const joined = tasks(desktop, local.id);
  assert.equal(joined.length, 2);
  assert.equal(joined.filter(task => task.sliceRef === "sync/28").length, 2);
  assert.equal(tasks(laptop, remote.id).length, 1);
  const localView = () => {
    const section = laptop.sections.get(`project:${remote.id}`)?.data;
    return section && "sharing" in section ? section.sharing : undefined;
  };
  await laptop.refresh();
  assert.equal(localView()?.localOnly, true);
  assert.equal(localView()?.receiver?.origin, destination);

  fixture.offline(true);
  assert.equal(await sender.poll(), false);
  await laptop.refresh();
  assert.equal(localView()?.receiver, null);
  fixture.advance(40_000);
  await desktop.refresh();
  assert.equal(tasks(desktop, local.id).length, 2);
  fixture.advance(21_000);
  await desktop.refresh();
  assert.equal(tasks(desktop, local.id).length, 1);
});

test("scheduled machine reports survive a single dropped polling interval", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { grant } = await fixture.approve("atlas");
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: fixture.now() });
  const sender = new Sender(fixture.b, fixture.senderKey, fixture.transport, fixture.now, undefined, (_project, id) => payload(id));
  t.after(() => sender.close());
  const poll = t.mock.method(sender, "poll");
  const tick = (ms: number) => {
    const before = poll.mock.callCount();
    fixture.advance(ms);
    t.mock.timers.tick(ms);
    assert.equal(poll.mock.callCount(), before + 1, `the scheduler polls by ${String(fixture.now() - 100_000)} ms`);
  };
  sender.start();
  tick(0);
  assert.equal(await sender.poll(), true);
  assert.equal(fixture.receiver.latest()[0]?.snapshot.grantId, grant);

  fixture.offline(true);
  tick(20_000);
  assert.equal(await sender.poll(), false);
  fixture.offline(false);
  tick(20_000);
  assert.equal(await sender.poll(), true);
  fixture.advance(20_000);
  assert.equal(fixture.receiver.latest()[0]?.seen, 140_000);
});
