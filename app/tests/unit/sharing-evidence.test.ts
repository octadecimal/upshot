import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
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
  adminResult, MachineStore, openMachines, paths, registeredProject, type Transport,
} from "../../server/machines/index.ts";
import { checkActionProject, checkProject, refreshProject } from "../../server/machines/projects.ts";
import { envelope, opening } from "../../server/machines/wire.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { machineSettings, machineSettingsPath } from "../../shared/machines.ts";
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
  const origAsync = childProcess.execFile;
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
  const m2 = t.mock.method(childProcess, "execFile", (file: string, args?: readonly string[], options?: childProcess.ExecFileOptions | null, callback?: (err: childProcess.ExecFileException | null, stdout: string | Buffer, stderr: string | Buffer) => void) => {
    if (active && file === "git" && args?.includes("config") && callback) {
      queueMicrotask(() => { callback(makeError(), "", ""); });
      return new childProcess.ChildProcess();
    }
    return origAsync(file, args, options, callback);
  });
  const restore = () => { active = false; m1.mock.restore(); m2.mock.restore(); syncBuiltinESMExports(); };
  t.after(restore);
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
  const envKey = process.platform === "win32" ? "USERPROFILE" : "HOME";
  const prevHome = process.env[envKey];
  writeFileSync(join(home, ".gitconfig"), "[core]\n\trepositoryformatversion = 0\n");
  process.env[envKey] = home;
  try {
    writeFileSync(join(repo, ".git", "config"), "");
    assert.equal(checkProject(home, saved), "unavailable");
  } finally {
    if (prevHome === undefined) Reflect.deleteProperty(process.env, envKey);
    else process.env[envKey] = prevHome;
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
