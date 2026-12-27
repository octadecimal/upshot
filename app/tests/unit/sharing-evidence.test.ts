import assert from "node:assert/strict";
import childProcess, { type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import fs, { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { createServer } from "node:net";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import Fastify from "fastify";
import { z } from "zod";

import { openDataCore } from "../../server/data/index.ts";
import { addChecks, addRoutes } from "../../server/http/index.ts";
import { Identity, randomText } from "../../server/identity/index.ts";
import { openRegistry, runGitText } from "../../server/library/index.ts";
import { openLog } from "../../server/log/index.ts";
import {
  adminResult, MachineStore, openMachines, paths, peerId, Receiver, registeredProject, revisionOf, type Transport,
} from "../../server/machines/index.ts";
import { checkActionProject, checkProject, refreshProject } from "../../server/machines/projects.ts";
import { envelope, opening } from "../../server/machines/wire.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { startReceiver } from "../../server/receiver/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { machineSettings, machineSettingsPath } from "../../shared/machines.ts";
import { receiverMachinesPath, receiverSessionPath, receiverSignIn, receiverTicket, receiverTicketPath } from "../../shared/receiver-admin.ts";
import { build, BUILD_INFO, newHome } from "./fixtures.ts";

const destination = "https://office.example.ts.net:8443";
const ssh = "git@CODE.example.test:Team/Atlas.git";
const https = "https://user:password@code.example.test/Team/Atlas";
const payload = (grantId: string) => ({
  version: 1 as const, grantId, readHealth: "ok" as const, sampleHealth: "disabled" as const,
  assignments: [], samples: [], transitions: [], environments: [],
});

function repository(home: string, name: string, url: string) {
  const root = join(home, name);
  mkdirSync(root, { recursive: true });
  runGitText(root, ["init"]);
  runGitText(root, ["config", "remote.origin.url", url]);
  return root;
}

const logLine = z.object({ event: z.string(), code: z.string().optional(), count: z.number().optional() });

function readLogEvents(home: string) {
  const text = openPrivateFolder(home, { create: false })?.read("server.log") ?? "";
  return text.trim().split("\n").filter(Boolean).map(line => logLine.parse(JSON.parse(line)));
}

function machinePc(t: TestContext, now: () => number, transport: Transport, origin: string | null, home = newHome(), identity = new Identity()) {
  const folder = openPrivateFolder(home, { create: true });
  const log = openLog(folder);
  const data = openDataCore({ home, ...BUILD_INFO, now, workerFile: join(build, "worker.mjs") });
  const stop = new CleanStop();
  stop.add("database", data.close);
  const parts = { home, built: build, launched: false, stop: () => undefined };
  const machines = openMachines({ data, stop, now, log, identity, transport, process: parts }, () => origin);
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
  addChecks(server, { address: () => address, sessions, control, stopping: () => false, log, sendPage: (_request, reply) => reply.send() });
  addRoutes(server, machines.localRoutes);
  return {
    home, identity, receiver, sender, log,
    settings: async () => machineSettings.parse((await server.inject({ method: "GET", url: machineSettingsPath, headers })).json()),
    async command(body: object) {
      const result = await server.inject({ method: "POST", url: "/api/command/machines", headers: { ...headers, authorization: "Upshot-Command " + control }, payload: body });
      return adminResult.parse(result.json());
    },
    post: (body: object) => server.inject({ method: "POST", url: machineSettingsPath, headers, payload: body }),
  };
}

function pairedPcFixture(t: TestContext) {
  let time = 150_000;
  let sentReports = 0;
  const now = () => time;
  const unused: Transport = () => Promise.reject(new Error("The host never calls a sender."));
  const host = machinePc(t, now, unused, destination);
  const deliver: Transport = (address, path, body, signal) => {
    signal.throwIfAborted();
    if (path === paths.hello) {
      const parsed = opening.parse(body);
      if (parsed.hello.scope.kind !== "peer" && parsed.hello.scope.kind !== "pair") sentReports++;
    }
    return path === paths.hello ? host.receiver.start(address, opening.parse(body)) : host.receiver.exchange(address, envelope.parse(body));
  };
  const laptop = machinePc(t, now, deliver, null);
  const hostRepo = repository(host.home, "atlas", https);
  const laptopRepo = repository(laptop.home, "atlas", ssh);
  const hostProject = openRegistry(host.home).register(hostRepo, "Atlas on host");
  const laptopProject = openRegistry(laptop.home).register(laptopRepo, "Atlas on laptop");
  return {
    host, laptop, hostRepo, laptopRepo, hostProject, laptopProject,
    advance(ms: number) { time += ms; },
    sentCount() { return sentReports; },
    resetSentCount() { sentReports = 0; },
    async pairAndApprove() {
      const invite = await host.command({ action: "invite", label: "Host" });
      assert.equal(invite.kind, "invitation");
      assert.equal((await laptop.command({ action: "pair", code: invite.code, label: "Laptop" })).kind, "ok");
      const offer = await laptop.command({ action: "offer", receiver: invite.identity, project: laptopProject.id, fingerprint: registeredProject(laptop.home, laptopProject.id).fingerprint, consentVersion: 1 });
      assert.equal(offer.kind, "offer");
      await laptop.sender.poll();
      assert.equal((await host.command({ action: "approve", grant: offer.grant, project: hostProject.id, consentVersion: 1 })).kind, "ok");
      await laptop.sender.poll();
      return offer.grant;
    },
  };
}

function failGitConfig(t: TestContext, mode: "exit-1-empty" | "exit-1-partial" | "exit-128" | "killed") {
  let active = true;
  const origSync = childProcess.execFileSync;
  const failedAsync = new WeakSet<ChildProcess>();
  const makeError = (): Error & childProcess.ExecFileException => {
    if (mode === "exit-1-empty") return Object.assign(new Error("git failed"), { status: 1, code: 1, stdout: "" });
    if (mode === "exit-1-partial") return Object.assign(new Error("git failed"), { status: 1, code: 1, stdout: "local\0core.repositoryformatversion\n0\0" });
    if (mode === "exit-128") return Object.assign(new Error("git fatal"), { status: 128, code: 128, stdout: "" });
    const signal: NodeJS.Signals = "SIGKILL";
    return Object.assign(new Error("git killed"), { signal, killed: true, stdout: "" });
  };
  const m1 = t.mock.method(childProcess, "execFileSync", (file: string, args?: readonly string[], options?: childProcess.ExecFileSyncOptions) => {
    if (active && file === "git" && args?.includes("config")) throw makeError();
    return origSync(file, args, options);
  });
  const m2 = t.mock.method(childProcess.ChildProcess.prototype, "emit", function (this: ChildProcess, event: string, ...args: unknown[]) {
    if (active && this.spawnargs.includes("config") && this.spawnargs.some(arg => arg.includes("repositoryformatversion"))) {
      if (event === "exit") {
        failedAsync.add(this);
        return EventEmitter.prototype.emit.call(this, "error", makeError());
      }
      if (event === "close" && failedAsync.has(this)) return true;
    }
    return EventEmitter.prototype.emit.apply(this, [event, ...args]);
  });
  const restore = () => { active = false; m1.mock.restore(); m2.mock.restore(); syncBuiltinESMExports(); };
  t.after(restore);
  syncBuiltinESMExports();
  return restore;
}

for (const mode of ["exit-1-empty", "exit-1-partial", "exit-128", "killed"] as const) {
  test(`controlled Git failure (${mode}) pauses sharing without ending approval and resumes on good read`, async t => {
    const fixture = pairedPcFixture(t);
    const grant = await fixture.pairAndApprove();
    const saved = registeredProject(fixture.laptop.home, fixture.laptopProject.id);
    let clock = process.hrtime.bigint();
    t.mock.method(process.hrtime, "bigint", () => clock);

    const restore = failGitConfig(t, mode);
    clock += 61_000_000_000n;

    assert.equal(checkProject(fixture.laptop.home, saved), "unavailable");
    await refreshProject(fixture.laptop.home, saved);
    assert.equal(checkProject(fixture.laptop.home, saved), "unavailable");
    assert.equal(await checkActionProject(fixture.laptop.home, saved), false);

    fixture.resetSentCount();
    await fixture.laptop.sender.poll();
    await fixture.laptop.sender.poll();
    assert.equal(await fixture.laptop.sender.sendReport(grant, payload(grant)), false);
    assert.equal(fixture.sentCount(), 0);
    assert.equal(new MachineStore(fixture.laptop.home).read().grants.find(g => g.id === grant)?.revoked, false);
    assert.equal(readLogEvents(fixture.laptop.home).filter(e => e.event === "approval-paused").length, 1);

    restore();
    assert.equal(checkProject(fixture.laptop.home, saved), "current");
    assert.equal(await fixture.laptop.sender.sendReport(grant, payload(grant)), true);
    assert.equal(readLogEvents(fixture.laptop.home).filter(e => e.event === "approval-resumed").length, 1);
  });
}

test("missing, empty, and cut off .git/config pause sharing without ending approval and resume on restore", async t => {
  const fixture = pairedPcFixture(t);
  const grant = await fixture.pairAndApprove();
  const saved = registeredProject(fixture.laptop.home, fixture.laptopProject.id);
  const configPath = join(fixture.laptopRepo, ".git", "config");
  const original = readFileSync(configPath, "utf8");

  for (const broken of ["missing", "", "[core\n", "[core]\n\trepositoryformatversion = 0\n[remote \"origin\"]\n\turl ="] as const) {
    if (broken === "missing") rmSync(configPath, { force: true });
    else writeFileSync(configPath, broken);

    assert.equal(checkProject(fixture.laptop.home, saved), "unavailable");
    await refreshProject(fixture.laptop.home, saved);
    assert.equal(checkProject(fixture.laptop.home, saved), "unavailable");
    assert.equal(await checkActionProject(fixture.laptop.home, saved), false);
    assert.equal(await fixture.laptop.sender.sendReport(grant, payload(grant)), false);
    assert.equal(new MachineStore(fixture.laptop.home).read().grants.find(g => g.id === grant)?.revoked, false);
  }

  writeFileSync(configPath, original);
  assert.equal(checkProject(fixture.laptop.home, saved), "current");
  assert.equal(await fixture.laptop.sender.sendReport(grant, payload(grant)), true);
});

test("user-level settings holding core.repositoryformatversion do not prove an empty repository config", () => {
  const home = newHome();
  const repo = repository(home, "atlas", ssh);
  const id = openRegistry(home).register(repo).id;
  const saved = registeredProject(home, id);
  const prevHome = process.env["HOME"];
  const prevProfile = process.env["USERPROFILE"];
  writeFileSync(join(home, ".gitconfig"), "[core]\n\trepositoryformatversion = 0\n");
  process.env["HOME"] = home;
  process.env["USERPROFILE"] = home;
  try {
    writeFileSync(join(repo, ".git", "config"), "");
    const seen = runGitText(repo, ["config", "--includes", "--null", "--show-scope", "--get-regexp", "^(core\\.repositoryformatversion|remote\\.origin\\.url)$"]);
    assert.equal(seen, "global\0core.repositoryformatversion\n0\0");
    assert.equal(checkProject(home, saved), "unavailable");
  } finally {
    if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
    else process.env["HOME"] = prevHome;
    if (prevProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
    else process.env["USERPROFILE"] = prevProfile;
  }
});

test("healthy repository with an origin address but no repositoryformatversion stays usable", () => {
  const home = newHome();
  const repo = repository(home, "atlas", ssh);
  const id = openRegistry(home).register(repo).id;
  const saved = registeredProject(home, id);
  writeFileSync(join(repo, ".git", "config"), `[remote "origin"]\n\turl = ${ssh}\n`);
  assert.equal(checkProject(home, saved), "current");
});

test("approval-ended logs exact codes once per ended approval on sender and receiver", async t => {
  // 1. origin-missing, origin-changed, origin-ambiguous, registration-changed
  for (const kind of ["origin-missing", "origin-changed", "origin-ambiguous", "registration-changed"] as const) {
    const fixture = pairedPcFixture(t);
    await fixture.pairAndApprove();
    if (kind === "origin-missing") runGitText(fixture.laptopRepo, ["remote", "remove", "origin"]);
    else if (kind === "origin-changed") runGitText(fixture.laptopRepo, ["remote", "set-url", "origin", "https://code.example.test/Other/Atlas"]);
    else if (kind === "origin-ambiguous") runGitText(fixture.laptopRepo, ["config", "--add", "remote.origin.url", https]);
    else openRegistry(fixture.laptop.home).remove(fixture.laptopProject.id);

    await fixture.laptop.sender.poll();
    await fixture.laptop.sender.poll();
    const ended = readLogEvents(fixture.laptop.home).filter(e => e.event === "approval-ended");
    assert.deepEqual(ended.map(e => e.code), [kind]);
  }

  // 2. page and peer-revoked
  {
    const fixture = pairedPcFixture(t);
    const grant = await fixture.pairAndApprove();
    const settings = await fixture.laptop.settings();
    const res = await fixture.laptop.post({ action: "revoke", id: grant, revision: settings.revision });
    assert.equal(res.statusCode, 200);
    await fixture.laptop.sender.poll();
    assert.deepEqual(readLogEvents(fixture.laptop.home).filter(e => e.event === "approval-ended").map(e => e.code), ["page"]);
    assert.deepEqual(readLogEvents(fixture.host.home).filter(e => e.event === "approval-ended").map(e => e.code), ["peer-revoked"]);
  }

  // 3. command (via HTTP and via external MachineStore write noticed by running server)
  {
    const fixture = pairedPcFixture(t);
    const grant = await fixture.pairAndApprove();
    await fixture.host.command({ action: "revoke", id: grant });
    assert.deepEqual(readLogEvents(fixture.host.home).filter(e => e.event === "approval-ended").map(e => e.code), ["command"]);
  }
  {
    const fixture = pairedPcFixture(t);
    const grant = await fixture.pairAndApprove();
    new MachineStore(fixture.laptop.home).revoke(grant);
    await fixture.laptop.sender.poll();
    assert.deepEqual(readLogEvents(fixture.laptop.home).filter(e => e.event === "approval-ended").map(e => e.code), ["command"]);
  }

  // 4. reset
  {
    const home = newHome();
    const repo = repository(home, "atlas", ssh);
    const project = openRegistry(home).register(repo);
    const store = new MachineStore(home);
    const key = new Identity().publicKey;
    store.change(state => {
      state.peers.push({ key, label: "Host", role: "send", origin: destination, relationship: "00000000-0000-4000-8000-000000000001", revoked: false, notify: false });
      state.grants.push({
        id: "00000000-0000-4000-8000-000000000002", peer: key,
        sender: { id: project.id, generation: "00000000-0000-4000-8000-000000000003", fingerprint: "a".repeat(64) },
        receiver: null, approval: null, revoked: false, notify: false,
      });
    });
    store.reset();
    assert.deepEqual(readLogEvents(home).filter(e => e.event === "approval-ended").map(e => e.code), ["reset"]);
  }
});

test("a config read that races a rewrite is unavailable and the next check decides", async t => {
  let clock = process.hrtime.bigint();
  t.mock.method(process.hrtime, "bigint", () => clock);
  for (const kind of ["missing", "different", "second"] as const) {
    const fixture = pairedPcFixture(t);
    const grant = await fixture.pairAndApprove();
    const saved = registeredProject(fixture.laptop.home, fixture.laptopProject.id);
    clock += 61_000_000_000n;

    const origSync = childProcess.execFileSync;
    let raced = false;
    const mock = t.mock.method(childProcess, "execFileSync", (file: string, args?: readonly string[], options?: childProcess.ExecFileSyncOptions) => {
      const output = origSync(file, args, options);
      if (!raced && file === "git" && args?.includes("config")) {
        raced = true;
        if (kind === "missing") origSync("git", ["-C", fixture.laptopRepo, "remote", "remove", "origin"]);
        else if (kind === "different") origSync("git", ["-C", fixture.laptopRepo, "remote", "set-url", "origin", "https://code.example.test/Other/Atlas"]);
        else origSync("git", ["-C", fixture.laptopRepo, "config", "--add", "remote.origin.url", https]);
      }
      return output;
    });
    syncBuiltinESMExports();
    try {
      assert.equal(checkProject(fixture.laptop.home, saved), "unavailable");
      assert.equal(new MachineStore(fixture.laptop.home).read().grants.find(g => g.id === grant)?.revoked, false);
    } finally {
      mock.mock.restore();
      syncBuiltinESMExports();
    }
    assert.equal(checkProject(fixture.laptop.home, saved), "changed");
  }
});

test("MachineStore.change logs only what was saved and ignores a briefly absent store file", t => {
  const home = newHome();
  const folder = openPrivateFolder(home, { create: true });
  const log = openLog(folder);
  const store = new MachineStore(home, log);
  const key = new Identity().publicKey;
  const grantA = "00000000-0000-4000-8000-000000000011";
  const grantB = "00000000-0000-4000-8000-000000000012";
  const project = { id: "a".repeat(64), generation: "00000000-0000-4000-8000-000000000013", fingerprint: "b".repeat(64) };

  store.change(state => {
    state.peers.push({ key, label: "Host", role: "send", origin: destination, relationship: "00000000-0000-4000-8000-000000000010", revoked: false, notify: false });
    state.grants.push({ id: grantA, peer: key, sender: project, receiver: null, approval: null, revoked: false, notify: false });
  });

  // 1. Throw inside work logs nothing and leaves tracked set intact.
  assert.throws(() => {
    store.change(state => {
      const target = state.grants.find(g => g.id === grantA);
      if (target) store.endGrant(target, true, "page");
      state.grants.push({ id: grantB, peer: key, sender: project, receiver: null, approval: null, revoked: false, notify: false });
      throw new Error("boom");
    });
  });
  assert.equal(readLogEvents(home).filter(e => e.event === "approval-ended").length, 0);
  assert.equal(store.read().grants.length, 1);
  assert.equal(readLogEvents(home).filter(e => e.event === "approval-ended").length, 0);

  // 2. Failed validation logs nothing and leaves tracked set intact.
  assert.throws(() => {
    store.change(state => {
      const target = state.grants.find(g => g.id === grantA);
      if (target) store.endGrant(target, true, "page");
      state.label = "";
    });
  });
  assert.equal(readLogEvents(home).filter(e => e.event === "approval-ended").length, 0);
  assert.equal(store.read().grants.length, 1);
  assert.equal(readLogEvents(home).filter(e => e.event === "approval-ended").length, 0);

  // 3. Failed write logs nothing and leaves tracked set intact.
  const machinesFile = folder.file("machines.json");
  const savedJson = readFileSync(machinesFile, "utf8");
  const rename = fs.renameSync;
  const full = t.mock.method(fs, "renameSync", (from: fs.PathLike, to: fs.PathLike) => {
    if (to === machinesFile) throw Object.assign(new Error("The disk is full."), { code: "ENOSPC" });
    rename(from, to);
  });
  try {
    assert.throws(() => {
      store.change(state => {
        const target = state.grants.find(g => g.id === grantA);
        if (target) store.endGrant(target, true, "page");
      });
    }, { code: "ENOSPC" });
  } finally {
    full.mock.restore();
  }
  assert.equal(readLogEvents(home).filter(e => e.event === "approval-ended").length, 0);
  assert.equal(store.read().grants.length, 1);
  assert.equal(readLogEvents(home).filter(e => e.event === "approval-ended").length, 0);

  // 4. Briefly absent store file is not a command.
  rmSync(machinesFile);
  assert.equal(store.read().grants.length, 0);
  folder.write("machines.json", savedJson);
  assert.equal(store.read().grants.length, 1);
  assert.equal(readLogEvents(home).filter(e => e.event === "approval-ended").length, 0);

  // 5. reset() on the same store object logs one reset and no command.
  store.reset();
  assert.equal(store.read().grants.length, 0);
  assert.deepEqual(readLogEvents(home).filter(e => e.event === "approval-ended").map(e => e.code), ["reset"]);
});

test("sender logs approval-paused and approval-resumed when peer is offline", async t => {
  let offline = false;
  const time = 150_000;
  const now = () => time;
  const unused: Transport = () => Promise.reject(new Error("Host never sends."));
  const host = machinePc(t, now, unused, destination);
  const deliver: Transport = (address, path, body, signal) => {
    signal.throwIfAborted();
    if (offline) return Promise.reject(new Error("Offline"));
    return path === paths.hello ? host.receiver.start(address, opening.parse(body)) : host.receiver.exchange(address, envelope.parse(body));
  };
  const laptop = machinePc(t, now, deliver, null);
  const hostRepo = repository(host.home, "atlas", https);
  const laptopRepo = repository(laptop.home, "atlas", ssh);
  const hostProject = openRegistry(host.home).register(hostRepo);
  const laptopProject = openRegistry(laptop.home).register(laptopRepo);
  const invite = await host.command({ action: "invite", label: "Host" });
  assert.equal(invite.kind, "invitation");
  assert.equal((await laptop.command({ action: "pair", code: invite.code, label: "Laptop" })).kind, "ok");
  const offer = await laptop.command({ action: "offer", receiver: invite.identity, project: laptopProject.id, fingerprint: registeredProject(laptop.home, laptopProject.id).fingerprint, consentVersion: 1 });
  assert.equal(offer.kind, "offer");
  await laptop.sender.poll();
  assert.equal((await host.command({ action: "approve", grant: offer.grant, project: hostProject.id, consentVersion: 1 })).kind, "ok");
  await laptop.sender.poll();

  offline = true;
  const configPath = join(laptopRepo, ".git", "config");
  const original = readFileSync(configPath, "utf8");
  writeFileSync(configPath, "");
  await laptop.sender.poll();
  await laptop.sender.poll();
  assert.equal(readLogEvents(laptop.home).filter(e => e.event === "approval-paused").length, 1);

  writeFileSync(configPath, original);
  await laptop.sender.poll();
  await laptop.sender.poll();
  assert.equal(readLogEvents(laptop.home).filter(e => e.event === "approval-resumed").length, 1);
});

async function freePort() {
  const server = createServer();
  await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
  const addr = server.address();
  assert.ok(addr && typeof addr !== "string");
  const { port } = addr;
  await new Promise<void>((resolve, reject) => { server.close(err => err ? reject(err) : resolve()); });
  return port;
}

test("receiver logs page from browser route and command from CLI route on revoke", async t => {
  for (const via of ["page", "command"] as const) {
    const home = newHome();
    const privateDir = openPrivateFolder(home, { create: true });
    const adminPort = await freePort();
    const site = await startReceiver({
      home, built: build, adminPort, devicePort: 443, socket: () => ({ host: "127.0.0.1" as const, port: 0 }),
      now: Date.now, tick: () => performance.now(),
    });
    t.after(() => site.stop());
    const { run: { control } } = z.object({ run: z.object({ control: z.string() }) }).parse(JSON.parse(privateDir.read("server.json") ?? "{}"));
    const store = new MachineStore(home);
    const key = new Identity().publicKey;
    const grantId = "00000000-0000-4000-8000-000000000022";
    const project = { id: "a".repeat(64), generation: "00000000-0000-4000-8000-000000000023", fingerprint: "b".repeat(64) };
    store.change(state => {
      state.peers.push({ key, label: "Laptop", role: "receive", origin: destination, relationship: "00000000-0000-4000-8000-000000000021", revoked: false, notify: false });
      state.grants.push({ id: grantId, peer: key, sender: project, receiver: null, approval: null, revoked: false, notify: false });
    });
    const rev = revisionOf(store.read());
    const adminUrl = `http://127.0.0.1:${String(adminPort)}`;
    if (via === "command") {
      const res = await site.admin.inject({
        method: "POST", url: "/api/command/receiver",
        headers: { origin: adminUrl, host: `127.0.0.1:${String(adminPort)}`, authorization: `Upshot-Command ${control}` },
        payload: { action: "revoke", id: grantId },
      });
      assert.equal(res.statusCode, 200);
    } else {
      const headers = { origin: adminUrl, host: `127.0.0.1:${String(adminPort)}` };
      const ticketRes = await site.admin.inject({
        method: "POST", url: "/api/command/receiver-admin-ticket",
        headers: { ...headers, authorization: `Upshot-Command ${control}` },
        payload: {},
      });
      assert.equal(ticketRes.statusCode, 200);
      const { ticket } = receiverTicket.parse(ticketRes.json());
      const trade = await site.admin.inject({ method: "POST", url: receiverTicketPath, headers, payload: { ticket } });
      assert.equal(trade.statusCode, 200);
      const auth = { ...headers, authorization: "Bearer " + receiverSignIn.parse(trade.json()).token };
      const controller = new AbortController();
      t.after(() => { controller.abort(); });
      const tunnel = await fetch(`${adminUrl}${receiverSessionPath}`, { headers: auth, signal: controller.signal });
      assert.equal(tunnel.status, 200);
      const reader = tunnel.body?.getReader();
      assert.ok(reader);
      assert.equal((await reader.read()).done, false);
      reader.releaseLock();
      const res = await site.admin.inject({
        method: "POST", url: receiverMachinesPath, headers: auth,
        payload: { action: "revoke", id: grantId, revision: rev },
      });
      assert.equal(res.statusCode, 200);
      controller.abort();
    }
    const ended = readLogEvents(home).filter(e => e.event === "approval-ended");
    assert.deepEqual(ended.map(e => e.code), [via]);
    assert.ok(privateDir.read("server.log") !== null);
  }
});

test("register and move succeed for a healthy repository without format version or origin, while path failures still throw", () => {
  const home = newHome();
  const repoA = join(home, "repo-a");
  mkdirSync(repoA, { recursive: true });
  runGitText(repoA, ["init"]);
  writeFileSync(join(repoA, ".git", "config"), "");
  const registry = openRegistry(home);
  const entry = registry.register(repoA);
  assert.equal(entry.path, fs.realpathSync.native(repoA));

  const repoB = join(home, "repo-b");
  mkdirSync(repoB, { recursive: true });
  runGitText(repoB, ["init"]);
  writeFileSync(join(repoB, ".git", "config"), "");
  rmSync(repoA, { recursive: true, force: true });
  const moved = registry.move(entry.id, repoB, true);
  assert.equal(moved.origin, null);
  assert.equal(moved.moved, true);

  const notGit = join(home, "not-git");
  mkdirSync(notGit, { recursive: true });
  assert.throws(() => registry.move(entry.id, notGit, false));
});

test("a move is refused when its new folder goes away during the checks", t => {
  const home = newHome();
  const from = repository(home, "from", ssh);
  const to = repository(home, "to", ssh);
  const registry = openRegistry(home);
  const { id, path } = registry.register(from);
  rmSync(from, { recursive: true, force: true });
  const execute = childProcess.execFileSync;
  const mock = t.mock.method(childProcess, "execFileSync", (file: string, args?: readonly string[], options?: childProcess.ExecFileSyncOptions) => {
    const output = execute(file, args, options);
    if (args?.includes("worktree") && fs.existsSync(to)) fs.renameSync(to, join(home, "gone"));
    return output;
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => registry.move(id, to, true), /verify the local Git repository root|unavailable/);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(registry.list().find(one => one.id === id)?.path, path);
});

test("approval-ended logs peer-mismatch, project-removed, and sender-removed once each", async t => {
  // peer-mismatch
  {
    const fixture = pairedPcFixture(t);
    const grant = await fixture.pairAndApprove();
    new MachineStore(fixture.laptop.home).change(state => {
      const target = state.grants.find(g => g.id === grant);
      assert.ok(target);
      target.approval = "00000000-0000-4000-8000-000000000099";
    });
    await fixture.laptop.sender.poll();
    assert.deepEqual(readLogEvents(fixture.laptop.home).filter(e => e.event === "approval-ended").map(e => e.code), ["peer-mismatch"]);
  }

  // project-removed and sender-removed on receiver
  for (const kind of ["project-removed", "sender-removed"] as const) {
    const home = newHome();
    const folder = openPrivateFolder(home, { create: true });
    const log = openLog(folder);
    const store = new MachineStore(home, log);
    const receiver = new Receiver(store, new Identity(), Date.now, undefined, undefined, undefined, undefined, undefined, log);
    const senderKey = new Identity().publicKey;
    const senderKey2 = new Identity().publicKey;
    const senderHash = peerId(senderKey);
    const senderHash2 = peerId(senderKey2);
    const fp = "a".repeat(64);
    store.change(state => {
      state.receiverProjects = [];
      state.peers.push(
        { key: senderKey, label: "Laptop", role: "receive", origin: destination, relationship: "00000000-0000-4000-8000-000000000031", revoked: false, notify: false },
        { key: senderKey2, label: "Desktop", role: "receive", origin: destination, relationship: "00000000-0000-4000-8000-000000000035", revoked: false, notify: false },
      );
    });
    const projectId = receiver.addProject("Atlas", fp, [senderHash, senderHash2]);
    store.change(state => {
      const p = state.receiverProjects?.[0];
      assert.ok(p);
      state.grants.push({
        id: "00000000-0000-4000-8000-000000000032", peer: senderKey,
        sender: { id: "b".repeat(64), generation: "00000000-0000-4000-8000-000000000033", fingerprint: fp },
        receiver: { id: p.id, generation: p.generation, fingerprint: fp },
        approval: "00000000-0000-4000-8000-000000000034", consentVersion: 1, revoked: false, notify: false,
      });
    });
    if (kind === "project-removed") receiver.removeProject(projectId);
    else receiver.expectSenders(projectId, [senderHash2]);
    assert.deepEqual(readLogEvents(home).filter(e => e.event === "approval-ended").map(e => e.code), [kind]);
  }
});
