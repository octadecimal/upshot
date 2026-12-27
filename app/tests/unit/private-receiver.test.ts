import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createServer, request } from "node:http";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { run } from "../../cli/index.ts";
import { findServer } from "../../cli/server/index.ts";
import { openDatabase } from "../../server/database/index.ts";
import { type Network } from "../../server/devices/index.ts";
import { openIdentity } from "../../server/identity/index.ts";
import { Inbox } from "../../server/inbox/index.ts";
import { readRecord, RECEIVER_FILE, writeRecord } from "../../server/instance/index.ts";
import { startServer } from "../../server/listener/index.ts";
import { openRegistry, runGitText } from "../../server/library/index.ts";
import { MachineStore, originFingerprint, paths, peerId, Receiver, REPORT_CONSENT, revisionOf, Sender, SnapshotApprovals, SummaryEndpointUnavailable, type SnapshotApproval, type Transport } from "../../server/machines/index.ts";
import { accept, begin, type Channel } from "../../server/machines/channel.ts";
import { historyBinding } from "../../server/machines/history.ts";
import { quotaWindows, SnapshotFeeds } from "../../server/machines/snapshot-feeds.ts";
import { readSummary } from "../../server/machines/summary-source.ts";
import { envelope as machineEnvelope, opening, response as machineResponse } from "../../server/machines/wire.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { ReaderStore } from "../../server/quota/index.ts";
import { accessStatus, deviceSocket, receiverResult, receiverStatus, startReceiver } from "../../server/receiver/index.ts";
import { combinedView } from "../../server/receiver/view.ts";
import { SectionStore } from "../../server/sections/index.ts";
import type { ActivityReport } from "../../shared/activity-report.ts";
import { CHECKS_PATH, checkView } from "../../shared/checks.ts";
import { COMPANION_CHANGES, changePage } from "../../shared/companion-changes.ts";
import { machineSettingsPath } from "../../shared/machines.ts";
import { DETAIL_SETTINGS_PATH, PLAN_DETAIL_PATH, PLAN_DETAIL_STATUS, detailCopy, detailIndex } from "../../shared/plan-detail.ts";
import { SUMMARY_CONSENT, type SummarySnapshot } from "../../shared/plan-summary.ts";
import { receiverSessionPath, receiverSignIn, receiverTicket, receiverTicketPath } from "../../shared/receiver-admin.ts";
import { QUESTION_COVERAGE, type SnapshotPublication, type SnapshotScope, WORKSPACE_PATH, workspaceViewerView, workspaceView } from "../../shared/receiver-workspace.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { type Section, streamEventSchema } from "../../shared/sections.ts";
import { receiverConsentPath, SNAPSHOT_DISCLOSURE, type SnapshotOwnerAction, snapshotOwnerSettings } from "../../shared/snapshot-consent.ts";
import { HISTORY_PATH, HISTORY_SETTINGS_PATH, historyCopy, historyIndex } from "../../shared/timeline-history.ts";
import { build, newHome } from "./fixtures.ts";

const host = "receiver.example.ts.net:8443";
const origin = "https://" + host;
const owner = "person@example.test";
const headers = { host, origin, "tailscale-user-login": owner };
const fingerprint = originFingerprint("https://github.com/Team/Atlas");

test("the foreground receiver requires explicit distinct admin and privileged device ports", async () => {
  const result = await run(["dashboard", "receiver", "serve", "--admin-port", "8123", "--device-port", "8123"]);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /admin port.*device port/i);
});

test("activation checks the actual listening inode, configured port and account", () => {
  const activation = {
    platform: "linux", pid: 45, uid: 1000, accountHome: "/var/lib/upshot",
    env: { HOME: "/var/lib/upshot", LISTEN_PID: "45", LISTEN_FDS: "1" },
    privateHome: () => true, link: () => "socket:[456]",
    read: (path: string) => {
      if (path.endsWith("port_start")) return "1024";
      if (path.endsWith("/status")) return "CapPrm:\t0000000000000000\nCapEff:\t0000000000000000\nCapAmb:\t0000000000000000";
      return "0: 0100007F:0320 00000000:0000 0A 0:0 0:0 0 0 0 456";
    },
  };
  assert.equal(deviceSocket("/var/lib/upshot", 800, activation), 3);
  assert.throws(() => deviceSocket("/var/lib/upshot", 801, activation), /loopback/);
  assert.throws(() => deviceSocket("/var/lib/upshot", 800, { ...activation, uid: 0 }), /unprivileged/);
  assert.throws(() => deviceSocket("/var/lib/upshot", 800, { ...activation, link: () => "socket:[123]" }), /loopback/);
  assert.throws(() => deviceSocket("/var/lib/upshot", 800, { ...activation, env: { ...activation.env, LISTEN_FDS: "2" } }), /one systemd/);
});

test("a receiver refuses PC records without changing mode or inspecting Tailscale", async () => {
  const network: Network = {
    originOf: () => origin,
    program: () => assert.fail("A wrong-mode home must not inspect Tailscale."),
    probe: () => assert.fail("A wrong-mode home must not probe Tailscale."),
  };
  const options = { built: build, adminPort: 8231, devicePort: 800, network, socket: () => ({ host: "127.0.0.1" as const, port: 0 }) };
  for (const seed of ["server", "damaged server", "phone access", "sharing", "sharing label", "sharing mode"] as const) {
    const home = newHome();
    const folder = openPrivateFolder(home, { create: true });
    let stateFile: string;
    switch (seed) {
      case "server":
        stateFile = "server.json";
        writeRecord(folder, { port: 8230, run: null });
        break;
      case "damaged server":
        stateFile = "server.json";
        folder.write(stateFile, "{");
        break;
      case "phone access": {
        stateFile = "dashboard.sqlite";
        const database = openDatabase(folder.path);
        try { database.write("devices", sql => sql.prepare("INSERT INTO phone_access VALUES (1, ?)").run(JSON.stringify("blocked"))); }
        finally { database.close(); }
        break;
      }
      case "sharing":
      case "sharing label":
      case "sharing mode":
        stateFile = "machines.json";
        new MachineStore(home).change(state => {
          if (seed === "sharing mode") state.mode = "standalone";
          else state.label = "Fixture PC";
          if (seed === "sharing") state.peers.push({
            key: openIdentity(openPrivateFolder(newHome(), { create: true })).publicKey,
            label: "Fixture sender", role: "receive", origin, relationship: "a1648d27-7543-41fe-8f3c-33207aa319e5",
            revoked: false, notify: false,
          });
        });
        break;
    }
    const before: Buffer = readFileSync(folder.file(stateFile));
    await assert.rejects(async () => {
      const unexpected = await startReceiver({ ...options, home });
      await unexpected.stop();
    }, /dedicated home|separate dedicated account/, seed);
    assert.equal(folder.read(RECEIVER_FILE), null);
    assert.deepEqual(readFileSync(folder.file(stateFile)), before);
  }
});

test("refresh and viewer projection bound state reads across five projects and 24 approvals", t => {
  const store = new MachineStore(newHome());
  const senderKeys = [newHome(), newHome()].map(home => openIdentity(openPrivateFolder(home, { create: true })).publicKey);
  const viewers = ["a", "b", "c"].map(name => ({ id: name.repeat(64), name }));
  let eligible = viewers;
  const hash = (input: string) => createHash("sha256").update(input).digest("hex");
  store.change(state => {
    state.peers = senderKeys.map((key, index) => ({
      key, origin, role: "receive", label: `Sender ${String(index)}`, relationship: randomUUID(), revoked: false, notify: false,
    }));
    state.receiverProjects = Array.from({ length: 5 }, (_, i) => ({
      id: hash(`project-${String(i)}`), fingerprint: hash(`origin-${String(i)}`), generation: randomUUID(),
      label: `Project ${String(i)}`, senders: senderKeys.map(peerId),
    }));
    state.snapshots = { version: 1, rows: state.peers.flatMap(peer => Array.from({ length: 12 }, (_, i) => {
      const pool = hash(`pool-${String(i)}`);
      const scope = { feed: "quota", pool, window: "session", relationship: peer.relationship, disclosureVersion: SNAPSHOT_DISCLOSURE,
        generation: randomUUID(), audience: randomUUID(), approvalRevision: 1 } as const;
      const offer = { id: randomUUID(), relationship: peer.relationship, disclosureVersion: SNAPSHOT_DISCLOSURE,
        target: { feed: "quota", pool, window: "session" } } as const;
      const selection = { scope, viewers: viewers.slice(0, 2) };
      return { peer: peer.key, offer, selection, confirmed: { selection, readAfter: 0 }, retained: [], retired: null };
    })) };
  });
  const identity = openIdentity(openPrivateFolder(store.home, { create: true }));
  const approvals = new SnapshotApprovals(store, "receive", { viewers: () => eligible });
  const receiver = new Receiver(store, identity, Date.now, undefined, undefined, undefined, approvals);
  const refresh = combinedView(receiver, new SectionStore(Date.now), Date.now);
  const reads = t.mock.method(store, "read");
  for (const count of [0, 1, 3]) {
    reads.mock.resetCalls();
    refresh();
    const projected = receiver.workspaces(viewers.slice(0, count).map(({ id }) => id));
    viewers.slice(0, count).forEach(({ id }, index) => {
      assert.equal(projected.get(id)?.availability.quota, index === 2 ? "off" : "unknown");
    });
    assert.ok(reads.mock.callCount() <= 4, `${String(reads.mock.callCount())} reads for ${String(count)} viewers`);
  }
  const [first, second] = viewers;
  assert.ok(first && second);
  eligible = viewers.slice(1);
  assert.equal(receiver.workspace(first.id).availability.quota, "off");
  assert.equal(receiver.workspace(second.id).availability.quota, "unknown");
  senderKeys.forEach(key => { store.revoke(peerId(key)); });
  assert.equal(receiver.workspace(second.id).availability.quota, "off");
});

test("a private receiver keeps viewer, sender and command access separate and merges two consented installations", async t => {
  const home = newHome();
  let clock = Date.now();
  const firstClock = clock;
  const firstTick = performance.now();
  const now = () => clock;
  const tick = () => firstTick + clock - firstClock;
  const bind = createServer();
  await new Promise<void>(resolve => { bind.listen(0, "127.0.0.1", resolve); });
  const addr = bind.address();
  assert.ok(addr && typeof addr !== "string");
  const adminPort = addr.port;
  await new Promise<void>((resolve, reject) => { bind.close(error => error ? reject(error) : resolve()); });
  const checked: string[] = [];
  let login = owner;
  let backend = "Running";
  let tags: string[] = [];
  let funnel = false;
  let allowed = true;
  let target: string | null = null;
  let expires: string | null = "2099-01-01T00:00:00Z";
  let workingProbe = true;
  let checkGate: Promise<unknown> | undefined;
  let serveGate: Promise<unknown> | undefined;
  let fixtureApproval: { peer: string; approval: SnapshotApproval } | undefined;
  let expiringApproval: SnapshotApproval | undefined;
  let site: Awaited<ReturnType<typeof startReceiver>>;
  const network: Network = {
    originOf: () => origin,
    program: args => Promise.resolve().then(async () => {
      await checkGate;
      checked.push(args.join(" "));
      if (!allowed) throw new Error("denied");
      switch (args.join(" ")) {
        case "status --json": return JSON.stringify({ BackendState: backend, Self: { DNSName: "receiver.example.ts.net.", UserID: 1, Tags: tags, KeyExpiry: expires },
          User: { "1": { LoginName: login } }, CertDomains: ["receiver.example.ts.net"] });
        case "serve status --json":
          await serveGate;
          return JSON.stringify({
            ...(target === null ? {} : { TCP: { "8443": { HTTPS: true } }, Web: { [host]: { Handlers: { "/": { Proxy: target } } } } }),
            ...(funnel ? { AllowFunnel: { [host]: true } } : {}),
          });
        default: throw new Error("Unexpected program invocation");
      }
    }),
    async probe(_origin, marker) {
      if (!workingProbe) return null;
      const response = await site.device.inject({ method: "POST", url: "/api/proof", headers: { ...headers, "x-upshot-check": marker }, payload: { challenge: marker } });
      return response.json();
    },
  };
  const githubReads: string[] = [];
  const github = (path: string) => {
    githubReads.push(path);
    const sha = "e".repeat(40);
    const data = path.endsWith("/pulls/42") ? { state: "open", base: { repo: { full_name: "Team/Atlas" } }, number: 42, head: { sha } }
      : path.includes("/check-runs?") ? { total_count: 0, check_runs: [] } : { sha, total_count: 0, statuses: [] };
    return Promise.resolve({ status: 200, headers: {}, data });
  };
  const liveOptions = { home, built: build, adminPort, devicePort: 800, network, now, tick, github,
    socket: () => ({ host: "127.0.0.1" as const, port: 0 }) };
  const options = { ...liveOptions,
    snapshotAuthority: { lookup: (peer: string, scope: SnapshotScope) => {
      if (fixtureApproval?.peer !== peer) return undefined;
      return expiringApproval?.scope.generation === scope.generation ? expiringApproval : fixtureApproval.approval;
    } },
  };
  site = await startReceiver(options);
  t.after(() => site.stop());
  await assert.rejects(startReceiver(options), /launcher/);
  const pc = await run(["dashboard", "--no-open"], { home, folder: build });
  assert.match(pc.stderr, /configured for the private receiver/);
  const admin = async () => {
    const found = await findServer(home);
    assert.equal(found.state, "running");
    return found.server;
  };
  const configure = async (body: object) => (await admin()).tell("/api/command/receiver-access", accessStatus, body);
  const command = async (body: object) => (await admin()).tell("/api/command/receiver", receiverResult, body);
  const status = async () => (await admin()).get("/api/command/receiver", receiverStatus);
  const accessWhen = (matches: (access: ReturnType<typeof accessStatus.parse>) => boolean) =>
    waitFor(async () => (await status()).access, matches);
  const preview = { action: "preview", owner, acknowledged: true };
  const local = `http://127.0.0.1:${String(adminPort)}`;
  const localHeaders = { host: new URL(local).host, origin: local };
  const privateDir = openPrivateFolder(home, { create: false });
  assert.ok(privateDir);
  const record = readRecord(privateDir);
  assert.ok(record?.run);
  const controls = { ...localHeaders, authorization: "Upshot-Command " + record.run.control };
  assert.equal((await site.admin.inject({ url: "/", headers: { ...localHeaders, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" } })).statusCode, 200);
  assert.equal(site.admin.hasRoute({ method: "POST", url: "/api/pair" }), false);
  assert.equal(site.admin.hasRoute({ method: "POST", url: "/api/command/ticket" }), false);
  assert.equal(site.admin.hasRoute({ method: "GET", url: machineSettingsPath }), false);
  assert.equal(site.device.hasRoute({ method: "GET", url: machineSettingsPath }), false);
  assert.equal(site.device.hasRoute({ method: "GET", url: DETAIL_SETTINGS_PATH }), false);
  assert.equal(site.device.hasRoute({ method: "POST", url: DETAIL_SETTINGS_PATH }), false);
  assert.equal(site.device.hasRoute({ method: "POST", url: HISTORY_SETTINGS_PATH }), false);
  assert.equal(site.admin.hasRoute({ method: "GET", url: HISTORY_PATH }), false);
  assert.equal((await site.admin.inject({ url: "/api/command/receiver", headers: { ...controls, "x-forwarded-for": "127.0.0.1" } })).statusCode, 403);
  const tailHost = `admin.fixture.ts.net:${String(adminPort)}`;
  const tailAddress = `https://${tailHost}`;
  assert.equal((await site.admin.inject({ url: "/", headers: { host: tailHost, origin: tailAddress } })).statusCode, 421);
  assert.equal((await site.admin.inject({ method: "POST", url: "/api/proof", headers: localHeaders,
    payload: { challenge: "a".repeat(43), address: tailAddress } })).statusCode, 400);
  assert.equal((await site.admin.inject({ url: "/api/command/receiver", headers: localHeaders })).statusCode, 401);
  backend = "NeedsLogin";
  assert.match((await configure(preview)).problem ?? "", /sign in.*receiver/i);
  backend = "Running";
  login = "different@example.test";
  assert.match((await configure(preview)).problem ?? "", /owner/);
  login = owner;
  tags = ["tag:fixture"];
  assert.match((await configure(preview)).problem ?? "", /tagged/);
  tags = [];
  funnel = true;
  assert.match((await configure(preview)).problem ?? "", /Funnel/);
  funnel = false;
  target = local;
  assert.match((await configure(preview)).problem ?? "", /receiver port/);
  target = "http://127.0.0.1:800";
  assert.match((await configure(preview)).problem ?? "", /occupied/);
  target = null;
  assert.equal((await configure(preview)).change, "tailscale serve --bg --https=8443 http://127.0.0.1:800");
  await site.stop();
  site = await startReceiver(options);
  assert.equal((await status()).access.address, null);
  target = "http://127.0.0.1:800";
  workingProbe = false;
  assert.match((await configure({ action: "confirm" })).problem ?? "", /self-probe/);
  workingProbe = true;
  assert.equal((await configure({ action: "confirm" })).address, origin);
  const slow = Promise.withResolvers<undefined>();
  checkGate = slow.promise;
  try {
    const cli = await run(["dashboard", "receiver", "status"], { home, folder: build });
    assert.equal(cli.code, 0, "status must answer within the CLI deadline while a check is pending");
    assert.match(cli.stdout, /Private viewer address/);
  } finally {
    checkGate = undefined;
    slow.resolve(undefined);
  }
  const pair = (code: string, name = "Phone", header = headers) => site.device.inject({
    method: "POST", url: "/api/pair", headers: header, payload: { code, name },
  });
  const tokens = [];
  for (const name of ["Desktop browser", "Laptop browser", "Phone"]) {
    const { code } = await command({ action: "viewer-code" });
    assert.ok(code);
    assert.equal((await pair(code, name, { ...headers, "tailscale-user-login": "other@example.test" })).statusCode, 403);
    const wrong = await pair(code === "AAAAAA" ? "BBBBBB" : "AAAAAA", name);
    assert.equal(wrong.statusCode, 403);
    assert.match(wrong.body, /check the code on the receiver/i);
    const viewer = await pair(code, name);
    assert.equal(viewer.statusCode, 200);
    tokens.push(signInSchema.parse(viewer.json()).token);
    assert.equal((await pair(code)).statusCode, 404);
  }
  const token = tokens[2];
  assert.ok(token);
  const workspace = (viewer: string, accept = "application/json") => site.device.inject({
    url: WORKSPACE_PATH, headers: { ...headers, authorization: "Bearer " + viewer, accept },
  });
  const questionSources = async (viewer: string) => {
    const response = await workspace(viewer, QUESTION_COVERAGE);
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers.vary, "Accept");
    assert.equal(response.headers["cache-control"], "no-store");
    return workspaceViewerView.parse(response.json()).questionSources;
  };
  assert.equal((await site.device.inject({ url: "/api/session", headers: { ...headers, authorization: "Bearer " + token } })).statusCode, 200);
  assert.equal((await site.device.inject({ url: WORKSPACE_PATH, headers })).statusCode, 401);
  for (const viewer of tokens) {
    const response = await workspace(viewer);
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    const { snapshots, availability } = workspaceView.parse(response.json());
    assert.deepEqual(snapshots, []);
    assert.deepEqual(availability, { plans: "off", questions: "off", quota: "off" });
  }
  assert.deepEqual(await questionSources(token), []);
  for (const path of ["/api/plan-text", "/api/command/receiver", "/api/devices/access", "/api/settings/general", "/api/inbox"]) {
    assert.equal(site.device.hasRoute({ method: "GET", url: path }), false);
    assert.equal(site.device.hasRoute({ method: "POST", url: path }), false);
  }
  const receiverIdentity = (await status()).machines.identity;
  assert.ok(receiverIdentity);
  const persisted = new MachineStore(home);
  const privateMarker = "seeded-confidential-summary-fields";
  let pauseDesktop: (() => Promise<void>) | undefined;
  let oldReceiver = true;
  let onDesktopUpdate: (() => Promise<void>) | undefined;
  let desktopReadPending = false;
  let summaryReads = 0;
  let desktopCoverage: "available" | "unavailable" = "available";
  let desktopSliceState: "in progress" | "merged" = "in progress";
  let desktopSlices = ["1"];
  let desktopOversized = false;
  let afterDetailHello: (() => void) | undefined;
  let dropLaptopSummary = false;
  let laptopContacts = 0;
  let checkOpenings = 0;
  const senders = ["Desktop", "Laptop"].map(name => {
    const senderHome = newHome();
    const key = openIdentity(openPrivateFolder(senderHome, { create: true }));
    const store = new MachineStore(senderHome);
    const transport: Transport = async (_origin, url, payload) => {
      if (url === paths.workspaceHello && opening.parse(payload).hello.scope.kind === "checks") checkOpenings++;
      if (url === paths.hello) assert.doesNotMatch(JSON.stringify(payload), /"summary"/);
      assert.equal(JSON.stringify(payload).includes(privateMarker), false);
      if (oldReceiver && url === paths.summaryHello) throw new SummaryEndpointUnavailable();
      if (name === "Laptop" && url === paths.summaryHello) {
        laptopContacts++;
        if (dropLaptopSummary) throw new Error("The fixture is offline.");
      }
      if (name === "Desktop" && url === paths.exchange) await pauseDesktop?.();
      if (name === "Desktop" && url === paths.summaryExchange && desktopReadPending) {
        desktopReadPending = false;
        await onDesktopUpdate?.();
      }
      const answer = await site.device.inject({ method: "POST", url, headers: { ...headers, "content-type": "application/json" }, payload: JSON.stringify(payload) });
      if (answer.statusCode !== 200) throw new Error("Receiver refused the message");
      if (name === "Laptop" && url === paths.workspaceHello && opening.parse(payload).hello.scope.kind === "detail") {
        afterDetailHello?.();
      }
      return answer.json();
    };
    const sender = new Sender(store, key, transport, now, undefined, undefined, id => {
      summaryReads++;
      if (name === "Laptop") return readSummary(senderHome, id, now);
      desktopReadPending = true;
      if (desktopCoverage === "unavailable") return { coverage: "unavailable", readAt: now() };
      const plans: Extract<SummarySnapshot, { coverage: "available" }>["plans"] = [{
        key: "atlas", state: "active",
        slices: desktopSlices.map(id => ({ id, state: desktopSliceState })),
      }];
      if (desktopOversized) {
        for (let i = 0; i < 127; i++) {
          plans.push({ key: "a".repeat(120) + String(i), state: "active",
            slices: Array.from({ length: 4 }, (_, n) => ({ id: "s".repeat(60) + String(n), state: "in progress" })) });
        }
      }
      return { coverage: "available", readAt: now(), plans, revision: createHash("sha256").update(JSON.stringify(plans)).digest("hex") };
    });
    t.after(() => sender.close());
    runGitText(senderHome, ["init", "-b", "main"]);
    runGitText(senderHome, ["config", "remote.origin.url", "https://github.com/Team/Atlas"]);
    if (name === "Laptop") {
      mkdirSync(join(senderHome, "docs", "plans"), { recursive: true });
      writeFileSync(join(senderHome, "docs", "plans.md"), "# Planning index\n\n| Document | Read when |\n| --- | --- |\n"
        + `| [${privateMarker}](plans/laptop-only.md) | ${privateMarker} |\n`);
      writeFileSync(join(senderHome, "docs", "plans", "laptop-only.md"),
        `# ${privateMarker}\n\n**Status:** active\n\n[Planning index](../plans.md)\n\n**Goal** ${privateMarker}\n\n## Slices\n\n`
        + `### Slice 2: ${privateMarker}\n\n- **Status:** merged in #514\n\n**Outcome** ${privateMarker}\n`);
      runGitText(senderHome, ["add", "docs"]);
      runGitText(senderHome, ["-c", "user.name=Fixture", "-c", "user.email=test@example.test", "commit", "-m", privateMarker]);
      runGitText(senderHome, ["update-ref", "refs/remotes/origin/main", "HEAD"]);
    }
    const project = openRegistry(senderHome).register(senderHome);
    return { sender, key, project, name, store, transport };
  });
  for (const { sender, name } of senders) {
    const { code } = await command({ action: "invite", label: "Private VPS" });
    assert.ok(code);
    await sender.pair(code, name);
  }
  assert.equal(new MachineStore(home).read().mode, undefined);
  const addition = { action: "project-add", label: "Atlas", fingerprint, senders: senders.map(({ key }) => peerId(key.publicKey)) };
  const { project } = await command(addition);
  assert.ok(project);
  const changeFeed = (viewer?: string, cursor: string | null = null) => site.device.inject({
    method: "POST", url: COMPANION_CHANGES, payload: { project, cursor },
    headers: viewer === undefined ? headers : { ...headers, authorization: "Bearer " + viewer },
  });
  assert.equal((await changeFeed()).statusCode, 401);
  const initialChanges = await changeFeed(token);
  assert.equal(initialChanges.statusCode, 200);
  assert.equal(initialChanges.headers["cache-control"], "no-store");
  const baseline = changePage.parse(initialChanges.json());
  assert.deepEqual(baseline.rows, []);
  const otherViewer = tokens[0];
  assert.ok(otherViewer);
  const otherBaseline = changePage.parse((await changeFeed(otherViewer, baseline.cursor)).json());
  assert.equal(otherBaseline.gap, true);
  assert.notEqual(otherBaseline.cursor, baseline.cursor);
  // One poll can use separate 10-second exchanges for the peer and the grant.
  const waitForExchange = async <Result>(description: string, observe: () => Promise<Result>) =>
    t.waitFor(observe, { timeout: 25_000 }).catch((cause: unknown) => {
      throw new Error("Did not complete " + description, { cause });
    });
  const grants = await Promise.all(senders.map(async ({ sender, project: source, store, key, transport }) => {
    const grant = sender.offer(receiverIdentity, source.id, fingerprint);
    await waitForExchange("the project offer", async () => { assert.equal(await sender.poll(), true); });
    assert.match((await command({ action: "approve", grant, project, fingerprint: "0".repeat(64), consentVersion: REPORT_CONSENT })).error ?? "", /matching fingerprint/);
    assert.equal((await command({ action: "approve", grant, project, fingerprint, consentVersion: REPORT_CONSENT })).error, undefined);
    await waitForExchange("the approved grant check", async () => {
      await sender.poll();
      assert.ok(store.read().grants.some(one => one.id === grant && one.approval !== null),
        "The sender received the receiver's grant approval");
    });
    return { sender, grant, store, key, transport };
  }));
  const send = (index: number, kind: "worker" | "coordinator" | "sample" = "worker") => {
    const entry = grants[index];
    assert.ok(entry);
    return entry.sender.sendReport(entry.grant, report(entry.grant, index, kind, now()));
  };
  // Like the scheduled sender, retry a missed delivery with fresh evidence.
  const publish = (...args: Parameters<typeof send>) => waitForExchange("the activity report", async () => {
    assert.equal(await send(...args), true);
    return true;
  });
  const active = async () => {
    const { sections, ended, close } = await readStream(site, token);
    close();
    await ended;
    assert.deepEqual(sections.filter(({ name }) => name.includes("hub:")), [], "no receiver has a part of a Hub");
    const overview = sections.find(section => section.name === "overview");
    assert.equal(overview?.name, "overview");
    const row = sections.find(section => section.name === `project:${project}`);
    assert.ok(row && "tasks" in row.data);
    return { count: overview.data.activeCount, tasks: row.data.tasks, sources: row.data.sharing?.sources,
      summary: "summary" in row.data ? row.data.summary : undefined };
  };
  assert.deepEqual((await active()).count, { coverage: "incomplete", verified: 0 });
  assert.deepEqual((await active()).summary, { coverage: "off", source: null, lastRead: null, expiresAt: null, plans: [] });
  const fixtureSender = senders[0];
  assert.ok(fixtureSender);
  const fixturePeer = fixtureSender.store.read().peers[0];
  assert.ok(fixturePeer);
  const denied = {
    action: "workspace-update", version: 1, sentAt: now(),
    scope: { feed: "quota", relationship: fixturePeer.relationship, audience: randomUUID(), disclosureVersion: 1,
      approvalRevision: 1, generation: randomUUID(), pool: "a".repeat(64), window: "session" },
    result: { kind: "quota", readAt: now(), reading: { provider: "codex", remainingPercent: 40, resetAt: null } },
  } satisfies SnapshotPublication;
  const noAuthority = new Sender(fixtureSender.store, fixtureSender.key, () => {
    assert.fail("A source without authority must not contact the receiver.");
  }, now);
  assert.equal(await noAuthority.publishWorkspace(denied), false);
  const pathsUsed: string[] = [];
  const sourceApproved = new Sender(fixtureSender.store, fixtureSender.key, (...args) => {
    pathsUsed.push(args[1]);
    return fixtureSender.transport(...args);
  }, now, undefined, undefined, undefined, {
    lookup: (_peer, scope) => ({ scope: expiringApproval?.scope.generation === scope.generation ? expiringApproval.scope : denied.scope,
      viewers: new Set(["fixture-viewer"]), readAfter: now() - 1 }),
  });
  assert.equal(await sourceApproved.publishWorkspace(denied), false);
  assert.deepEqual(pathsUsed, [paths.workspaceHello, paths.workspaceExchange]);
  const [desktopToken, laptopToken] = tokens;
  assert.ok(desktopToken && laptopToken);
  const devices = (await command({ action: "viewer-list" })).viewers;
  const desktopViewer = devices?.find(viewer => viewer.name === "Desktop browser");
  const phoneViewer = devices?.find(viewer => viewer.name === "Phone");
  assert.ok(desktopViewer && phoneViewer);
  const allowedViewers = new Set([desktopViewer.id, phoneViewer.id]);
  fixtureApproval = { peer: fixtureSender.key.publicKey,
    approval: { scope: denied.scope, viewers: allowedViewers, readAfter: now() - 1 } };
  assert.equal(await sourceApproved.publishWorkspace(denied), true);
  const copies = async (viewer: string) => {
    const response = await workspace(viewer);
    assert.equal(response.statusCode, 200);
    return workspaceView.parse(response.json()).snapshots;
  };
  const desktopCopies = await copies(desktopToken);
  assert.equal(desktopCopies.length, 1);
  assert.equal(desktopCopies[0]?.kind, "quota");
  assert.deepEqual(await copies(laptopToken), []);
  assert.deepEqual(await copies(token), desktopCopies);
  allowedViewers.delete(phoneViewer.id);
  assert.deepEqual(await copies(token), [], "an open viewer loses withdrawn access on the next read");
  assert.deepEqual(await copies(desktopToken), desktopCopies, "the remaining audience keeps its snapshot");
  const expiring: SnapshotPublication = { ...denied,
    scope: { ...denied.scope, pool: "b".repeat(64), generation: randomUUID() },
    result: { kind: "quota", readAt: clock, reading: { provider: "codex", remainingPercent: 30, resetAt: clock + 10 } },
  };
  expiringApproval = { scope: expiring.scope, viewers: new Set([desktopViewer.id]), readAfter: clock - 1 };
  assert.equal(await sourceApproved.publishWorkspace(expiring), true);
  assert.equal((await copies(desktopToken)).length, 2);
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const attempts: AbortController[] = [];
  const deadlines = t.mock.method(AbortSignal, "timeout", (ms: number) => {
    if (ms !== 6000) return timeout(ms);
    const check = new AbortController();
    attempts.push(check);
    return check.signal;
  });
  const held = Promise.withResolvers<undefined>();
  const transientStream = await readStream(site, desktopToken);
  try {
    checkGate = held.promise;
    await status();
    await abortCheck(1);
    await waitFor(() => workspace(desktopToken), result => result.statusCode === 503);
    await transientStream.ended;
    clock += 10;
    checkGate = undefined;
    await waitFor(() => workspace(desktopToken), result => result.statusCode === 200);
    assert.equal(attempts.length, 2);
    assert.deepEqual(await copies(desktopToken), desktopCopies, "a verified retry keeps only the unexpired copy and its original deadline");
    assert.deepEqual(await copies(token), [], "a withdrawn viewer stays excluded after the retry");

    checkGate = held.promise;
    await status();
    await abortCheck(3);
    await waitFor(() => workspace(desktopToken), result => result.statusCode === 503);
    await abortCheck(4);
    await waitFor(() => workspace(desktopToken), result => result.statusCode === 421);
    checkGate = undefined;
    await accessWhen(access => access.address === origin);
    assert.deepEqual(await copies(desktopToken), [], "a later successful check cannot restore copies after two timeouts");
  } finally {
    deadlines.mock.restore();
    checkGate = undefined;
    expiringApproval = undefined;
    held.resolve(undefined);
    transientStream.close();
  }
  async function abortCheck(number: number) {
    const check = await waitFor(() => attempts[number - 1], value => value !== undefined);
    assert.ok(check);
    check.abort(new DOMException("Synthetic verification timeout", "TimeoutError"));
  }
  clock++;
  assert.equal(await sourceApproved.publishWorkspace({ ...denied, sentAt: clock, result: { ...denied.result, readAt: clock } }), true);
  const pendingServe = Promise.withResolvers<undefined>();
  serveGate = pendingServe.promise;
  login = "different@example.test";
  try {
    const drift = await accessWhen(access => access.address === null);
    assert.match(drift.problem ?? "", /owner.*changed/);
  } finally {
    login = owner;
    serveGate = undefined;
    pendingServe.resolve(undefined);
  }
  await accessWhen(access => access.address === origin);
  assert.deepEqual(await copies(desktopToken), [], "a trust mismatch discards the copy even after the original path is verified");
  clock++;
  assert.equal(await sourceApproved.publishWorkspace({ ...denied, sentAt: clock, result: { ...denied.result, readAt: clock } }), true);
  const staleGate = Promise.withResolvers<undefined>();
  checkGate = staleGate.promise;
  const afterFreshnessDeadline = Date.now() + 21_001;
  const wall = t.mock.method(Date, "now", () => afterFreshnessDeadline);
  try {
    const stale = await status();
    assert.equal(stale.access.address, null);
    assert.match(stale.access.problem ?? "", /out of date/);
    assert.notEqual((await workspace(desktopToken)).statusCode, 200);
  } finally {
    wall.mock.restore();
    checkGate = undefined;
    staleGate.resolve(undefined);
  }
  await accessWhen(access => access.address === origin);
  assert.deepEqual(await copies(desktopToken), []);
  clock++;
  assert.equal(await sourceApproved.publishWorkspace({ ...denied, sentAt: clock, result: { ...denied.result, readAt: clock } }), true);
  const publicStream = await readStream(site, desktopToken);
  publicStream.close();
  await publicStream.ended;
  assert.doesNotMatch(publicStream.wire.join(""), /"remainingPercent"|"snapshots"/);
  fixtureApproval = undefined;
  assert.deepEqual(await Promise.all([publish(0), publish(1)]), [true, true]);
  assert.deepEqual((await active()).count, { coverage: "complete", verified: 2 });
  const [desktopGrant, laptopGrant] = grants;
  assert.ok(desktopGrant && laptopGrant);
  const historyHeaders = { ...headers, authorization: "Bearer " + desktopToken };
  const getHistory = async () => {
    const response = await site.device.inject({ url: HISTORY_PATH, headers: historyHeaders });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.doesNotMatch(response.body, /Synthetic retry/);
    return historyIndex.parse(response.json());
  };
  const openHistory = async ({ scope, revision }: { scope: string; revision: string }) => {
    const response = await site.device.inject({ method: "POST", url: HISTORY_PATH, headers: historyHeaders, payload: { scope, revision } });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    return historyCopy.nullable().parse(response.json());
  };
  assert.equal((await site.device.inject({ url: HISTORY_PATH, headers })).statusCode, 401);
  const desktopApprovals = new SnapshotApprovals(desktopGrant.store, "send");
  const syncHistory = () => desktopGrant.sender.syncWorkspaceDecisions(fixturePeer, [], desktopApprovals);
  assert.equal(await syncHistory(), true);
  assert.equal(desktopGrant.sender.historyCompatibility(fixturePeer.relationship), "ready");
  const historyTarget = desktopGrant.sender.historyTargets().find(one => one.grant === desktopGrant.grant);
  assert.ok(historyTarget);
  const fixed = now();
  const publishHistory = () => desktopGrant.sender.publishHistory(desktopGrant.grant, boundProject => {
    assert.equal(boundProject, fixtureSender.project.id);
    return { kind: "history", readAt: now(), missing: 0, rejected: 0, evidence: [{
      attempt: "1".repeat(64), run: "2".repeat(64), plan: ["atlas", "Synthetic retry plan"], slice: ["Aa", "Synthetic retry slice"],
      role: "implementation", execution: "reporter", events: [["start", fixed - 2], ["end", fixed - 1, "completed"]],
    }] };
  }, undefined, historyTarget.scope);
  assert.equal(await publishHistory(), "accepted");
  assert.equal(await publishHistory(), "unchanged");
  const [privateScope] = (await getHistory()).scopes;
  assert.ok(privateScope);
  assert.equal(privateScope.project, project);
  assert.equal((await openHistory(privateScope))?.records.plans[0]?.[1], "Synthetic retry plan");
  assert.equal((await openHistory({ ...privateScope, revision: randomUUID() })), null);
  assert.doesNotMatch((await workspace(desktopToken)).body, /Synthetic retry|"history"/);
  const streamWithHistory = await readStream(site, desktopToken);
  streamWithHistory.close();
  await streamWithHistory.ended;
  assert.doesNotMatch(streamWithHistory.wire.join(""), /Synthetic retry|"history"/);
  clock += 10;
  assert.equal(await desktopGrant.sender.publishHistory(desktopGrant.grant, () => { throw new Error("private source path"); }, undefined, historyTarget.scope), "accepted");
  const [stale] = (await getHistory()).scopes;
  assert.equal(stale?.refresh, "stale");
  assert.equal(stale.expiresAt, privateScope.expiresAt);
  assert.equal((await openHistory(privateScope))?.records.plans[0]?.[1], "Synthetic retry plan");
  clock += 10;
  assert.equal(await publishHistory(), "accepted");
  const entered = Promise.withResolvers<AbortSignal>();
  const settleRead = Promise.withResolvers<never>();
  const withdrawn = desktopGrant.sender.publishHistory(desktopGrant.grant, async (_project, signal) => {
    entered.resolve(signal);
    return settleRead.promise;
  }, undefined, historyTarget.scope);
  const readingSignal = await entered.promise;
  desktopGrant.store.setHistory(desktopGrant.grant, false, revisionOf(desktopGrant.store.read()));
  desktopGrant.sender.historyTargets();
  assert.equal(readingSignal.aborted, true);
  settleRead.reject(new Error("private local path during withdrawal"));
  assert.equal(await withdrawn, "unavailable");
  assert.equal((await getHistory()).scopes[0]?.refresh, "ok", "withdrawal did not send a failed read");
  assert.equal(await publishHistory(), "disabled");
  assert.equal(await syncHistory(), true);
  assert.deepEqual((await getHistory()).scopes, []);
  assert.equal(await openHistory(privateScope), null);
  assert.equal(persisted.read().grants.find(grant => grant.id === desktopGrant.grant)?.historyPermission?.enabled, false);
  const activeHistoryGrant = desktopGrant.store.read().grants.find(grant => grant.id === desktopGrant.grant);
  const historyGrant = activeHistoryGrant && historyBinding(activeHistoryGrant);
  assert.ok(historyGrant);
  const workspaceScope = { kind: "workspace", relationship: fixturePeer.relationship } as const;
  const v2Exchange = async (message: object) => {
    const { opening, finish } = await begin(desktopGrant.key, origin, fixturePeer.key, workspaceScope, [2]);
    const channel = finish(await fixtureSender.transport(origin, paths.workspaceHello, opening, AbortSignal.timeout(5_000)));
    assert.equal(channel.version, 2);
    const sealed = await channel.seal("request", 1, message);
    const answer = await fixtureSender.transport(origin, paths.workspaceExchange, sealed, AbortSignal.timeout(5_000));
    return machineResponse.parse(await channel.open("response", machineEnvelope.parse(answer)));
  };
  assert.deepEqual(await v2Exchange({ action: "workspace-decisions", decisions: [] }), { status: "workspace-decisions", decisions: [] });
  const reenable = { ...historyGrant, permission: { enabled: true, revision: 3 } };
  assert.deepEqual(await v2Exchange({ action: "workspace-decisions", decisions: [], history: [reenable] }), { status: "update-required" });
  assert.deepEqual(await v2Exchange({ ...reenable, action: "timeline-history", version: 1, sentAt: now(),
    result: { kind: "failed", readAt: now() } }), { status: "update-required" });
  assert.equal(persisted.read().grants.find(grant => grant.id === desktopGrant.grant)?.historyPermission?.enabled, false);
  const select = (grant: string, previous: string | null = null) =>
    command({ action: "summary-select", project, grant, previous, consentVersion: SUMMARY_CONSENT });
  assert.match((await select(desktopGrant.grant)).error ?? "", /current plan summary consent/);
  desktopGrant.sender.summaryConsent(desktopGrant.grant, true);
  await desktopGrant.sender.pollSummaries();
  assert.equal(desktopGrant.sender.summaryStatus(desktopGrant.grant), "update-required");
  assert.equal(summaryReads, 0);
  assert.equal(await publish(0), true, "a legacy receiver can still receive v1 activity");
  oldReceiver = false;
  desktopGrant.store.change(state => {
    const permission = state.grants.find(one => one.id === desktopGrant.grant)?.summaryPermission;
    assert.ok(permission);
    delete permission.consentVersion;
  });
  await desktopGrant.sender.pollSummaries();
  assert.equal(desktopGrant.sender.summaryStatus(desktopGrant.grant), "consent-required");
  assert.equal(summaryReads, 0);
  assert.equal(await publish(0), true);
  desktopGrant.sender.summaryConsent(desktopGrant.grant, true);
  laptopGrant.sender.summaryConsent(laptopGrant.grant, true);
  await Promise.all(grants.map(one => one.sender.pollSummaries()));
  assert.equal(summaryReads, 0, "an offer cannot read a tree before the receiver selects it");
  const picks = await Promise.all([select(desktopGrant.grant), select(laptopGrant.grant)]);
  const pick = picks.findIndex(one => one.error === undefined);
  assert.notEqual(pick, -1);
  assert.equal(picks.filter(one => one.error === undefined).length, 1);
  const selection = async () => (await status()).projects.find(one => one.id === project)?.summarySource?.generation;
  if (pick === 1) {
    const previous = await selection();
    assert.ok(previous);
    assert.equal((await select(desktopGrant.grant, previous)).error, undefined);
  }
  await desktopGrant.sender.pollSummaries();
  const firstSummary = (await active()).summary;
  assert.deepEqual(firstSummary?.plans.map(plan => plan.key), ["atlas"]);
  assert.equal(firstSummary.lastRead, clock);
  assert.equal(firstSummary.expiresAt, clock + 60_000);
  const beforeSlice = changePage.parse((await changeFeed(token)).json());
  desktopCoverage = "unavailable";
  clock++;
  await desktopGrant.sender.pollSummaries();
  const delayed = changePage.parse((await changeFeed(token, beforeSlice.cursor)).json());
  assert.deepEqual(delayed.rows, []);
  assert.equal(delayed.gap, false);
  assert.equal(delayed.partial, true);
  desktopCoverage = "available";
  desktopSliceState = "merged";
  clock++;
  await desktopGrant.sender.pollSummaries();
  assert.deepEqual(changePage.parse((await changeFeed(token, beforeSlice.cursor)).json()).rows, [
    { kind: "slice", ref: "atlas/1", from: "in progress", to: "merged", at: clock },
  ]);
  desktopSliceState = "in progress";
  const details = await site.device.inject({ url: PLAN_DETAIL_PATH, headers: historyHeaders });
  assert.equal(details.statusCode, 200);
  assert.equal(details.headers["cache-control"], "no-store");
  const oldConsent = await selection();
  assert.ok(oldConsent);
  persisted.change(state => {
    const source = state.receiverProjects?.find(one => one.id === project)?.summarySource;
    assert.ok(source);
    delete source.consentVersion;
  });
  await desktopGrant.sender.pollSummaries();
  assert.equal(desktopGrant.sender.summaryStatus(desktopGrant.grant), "consent-required");
  assert.equal((await active()).summary?.coverage, "consent-required");
  assert.equal((await active()).count.verified, 2);
  assert.equal((await select(desktopGrant.grant, oldConsent)).error, undefined);
  clock++;
  await desktopGrant.sender.pollSummaries();
  const renewed = (await active()).summary;
  assert.equal(renewed?.coverage, "available");
  const previous = await selection();
  assert.ok(previous);
  const localGrant = desktopGrant.store.read().grants.find(one => one.id === desktopGrant.grant);
  assert.ok(localGrant?.receiver);
  const planScope = {
    feed: "plans", relationship: fixturePeer.relationship, audience: randomUUID(), disclosureVersion: 1,
    approvalRevision: 1, generation: randomUUID(), grant: desktopGrant.grant, project,
    senderGeneration: localGrant.sender.generation, receiverGeneration: localGrant.receiver.generation, sourceGeneration: previous,
  } as const;
  let readAfter = clock + 1;
  let sourceConsent = false;
  let retainedRead: SummarySnapshot | undefined;
  let onRetainedUpdate: (() => Promise<void>) | undefined;
  let onRetentionShort: (() => Promise<void>) | undefined;
  let readForShort = false;
  const retentionTransport: Transport = async (...args) => {
    if (args[1] === paths.workspaceExchange) await onRetainedUpdate?.();
    if (args[1] === paths.summaryExchange && readForShort) {
      readForShort = false;
      await onRetentionShort?.();
    }
    return desktopGrant.transport(...args);
  };
  const retention = new Sender(desktopGrant.store, desktopGrant.key, retentionTransport, now, undefined, undefined,
    () => { assert.ok(retainedRead); readForShort = onRetentionShort !== undefined; return retainedRead; }, {
      lookup: () => sourceConsent ? { scope: planScope, viewers: allowedViewers, readAfter } : undefined,
    });
  t.after(() => retention.close());
  assert.equal(await retention.publishPlanSummary(planScope), false, "base consent alone does not enable retention");
  clock++;
  sourceConsent = true;
  fixtureApproval = { peer: desktopGrant.key.publicKey, approval: { scope: planScope, viewers: allowedViewers, readAfter } };
  const planTree: Extract<SummarySnapshot, { coverage: "available" }>["plans"] = [
    { key: "atlas", state: "active", slices: [{ id: "1", state: "in progress" }] },
  ];
  const retained = (plans: typeof planTree, at = clock): SummarySnapshot => ({
    coverage: "available", plans, readAt: at, revision: createHash("sha256").update(JSON.stringify(plans)).digest("hex"),
  });
  retainedRead = retained(planTree, clock - 1);
  assert.equal(await retention.publishPlanSummary(planScope), true);
  assert.deepEqual(await copies(desktopToken), [], "an earlier short tree cannot become a saved copy");
  clock++;
  retainedRead = retained(planTree);
  assert.equal(await retention.publishPlanSummary(planScope), true);
  const savedTree = (await copies(desktopToken))[0];
  assert.deepEqual(savedTree, { kind: "plans", project, source: "Desktop", plans: planTree,
    lastRead: clock, expiresAt: clock + 72 * 60 * 60_000, refresh: "ok" });
  assert.deepEqual(await copies(laptopToken), []);
  clock++;
  retainedRead = { coverage: "unavailable", readAt: clock };
  assert.equal(await retention.publishPlanSummary(planScope), true);
  assert.deepEqual((await copies(desktopToken))[0], { ...savedTree, refresh: "unknown" });
  clock++;
  retainedRead = retained([]);
  assert.equal(await retention.publishPlanSummary(planScope), true);
  assert.deepEqual((await copies(desktopToken))[0], { ...savedTree, plans: [],
    lastRead: clock, expiresAt: clock + 72 * 60 * 60_000 });
  fixtureApproval = undefined;
  assert.deepEqual(await copies(desktopToken), []);
  assert.equal((await active()).summary?.coverage, "available", "retention withdrawal preserves the short summary");
  clock++;
  readAfter = clock;
  fixtureApproval = { peer: desktopGrant.key.publicKey, approval: { scope: planScope, viewers: allowedViewers, readAfter } };
  retainedRead = retained(planTree);
  assert.equal(await retention.publishPlanSummary(planScope), true);
  clock += 20_000;
  onDesktopUpdate = () => Promise.reject(new Error("Synthetic dropped summary"));
  await desktopGrant.sender.pollSummaries();
  onDesktopUpdate = undefined;
  assert.equal((await active()).summary?.expiresAt, renewed.expiresAt);
  clock += 20_000;
  desktopSlices = [];
  await desktopGrant.sender.pollSummaries();
  assert.deepEqual((await active()).summary?.plans[0]?.slices, []);
  assert.equal((await active()).summary?.expiresAt, clock + 60_000);
  clock += 20_000;
  desktopCoverage = "unavailable";
  await desktopGrant.sender.pollSummaries();
  assert.equal((await active()).summary?.coverage, "unavailable");
  assert.equal((await active()).summary?.lastRead, clock - 20_000);
  assert.equal((await active()).summary?.expiresAt, clock + 60_000);
  clock += 60_000;
  await publish(0);
  assert.equal((await active()).summary?.coverage, "stale");
  assert.equal((await active()).summary?.expiresAt, null);
  clock++;
  desktopCoverage = "available";
  desktopSlices = ["1"];
  await desktopGrant.sender.pollSummaries();
  assert.equal((await active()).summary?.plans[0]?.slices[0]?.id, "1");
  clock += 60_000;
  await Promise.all([publish(0), publish(1)]);
  assert.equal((await active()).summary?.coverage, "stale");
  assert.equal((await active()).count.verified, 2);
  assert.deepEqual((await copies(desktopToken))[0], { ...savedTree, lastRead: readAfter, expiresAt: readAfter + 72 * 60 * 60_000 });
  clock++;
  retainedRead = retained(planTree);
  const shortReady = Promise.withResolvers<undefined>();
  const finishShort = Promise.withResolvers<undefined>();
  onRetentionShort = () => { shortReady.resolve(undefined); return finishShort.promise; };
  const ordinaryRead = retention.pollSummaries();
  await shortReady.promise;
  const overlappingRetention = retention.publishPlanSummary(planScope);
  try {
    await Promise.resolve();
    sourceConsent = false;
  } finally {
    onRetentionShort = undefined;
    finishShort.resolve(undefined);
  }
  await ordinaryRead;
  assert.equal(await overlappingRetention, false);
  assert.equal(retention.summaryStatus(desktopGrant.grant), "selected", "withdrawing plan retention leaves the in-flight short update running");
  assert.equal((await active()).summary?.lastRead, clock);
  sourceConsent = true;
  clock++;
  desktopOversized = true;
  await desktopGrant.sender.pollSummaries();
  assert.equal((await active()).summary?.coverage, "unavailable");
  desktopOversized = false;
  clock++;
  retainedRead = retained(planTree);
  const retainedArrived = Promise.withResolvers<undefined>();
  const resumeRetained = Promise.withResolvers<undefined>();
  onRetainedUpdate = () => {
    retainedArrived.resolve(undefined);
    return resumeRetained.promise;
  };
  const delayedRetention = retention.publishPlanSummary(planScope);
  assert.equal(await Promise.race([retainedArrived.promise, delayedRetention]), undefined);
  const summaryArrived = Promise.withResolvers<undefined>();
  const resumeSummary = Promise.withResolvers<undefined>();
  onDesktopUpdate = () => {
    summaryArrived.resolve(undefined);
    return resumeSummary.promise;
  };
  const delayedSummary = desktopGrant.sender.pollSummaries();
  await summaryArrived.promise;
  try {
    assert.equal((await select(laptopGrant.grant, previous)).error, undefined);
    assert.deepEqual((await active()).summary?.plans, []);
    assert.deepEqual(await copies(desktopToken), []);
    await laptopGrant.sender.pollSummaries();
    assert.deepEqual((await active()).summary?.plans.map(plan => plan.key), ["laptop-only"]);
  } finally {
    onDesktopUpdate = undefined;
    onRetainedUpdate = undefined;
    resumeSummary.resolve(undefined);
    resumeRetained.resolve(undefined);
    await Promise.all([delayedSummary, delayedRetention]);
  }
  assert.equal(await delayedRetention, false, "the receiver rejects a publication in flight from the former source");
  assert.deepEqual((await active()).summary?.plans.map(plan => plan.key), ["laptop-only"]);
  assert.equal(await retention.publishPlanSummary(planScope), false, "the former source cannot publish again");
  const laptopLocal = laptopGrant.store.read().grants.find(one => one.id === laptopGrant.grant);
  const laptopPeer = laptopGrant.store.read().peers[0];
  const laptopGeneration = await selection();
  assert.ok(laptopLocal?.receiver && laptopPeer && laptopGeneration);
  const laptopScope = { ...planScope, relationship: laptopPeer.relationship, generation: randomUUID(), grant: laptopGrant.grant,
    senderGeneration: laptopLocal.sender.generation, receiverGeneration: laptopLocal.receiver.generation, sourceGeneration: laptopGeneration };
  clock++;
  const laptopApprovals = new SnapshotApprovals(laptopGrant.store, "send", { now });
  assert.equal(await laptopGrant.sender.syncWorkspaceDecisions(laptopPeer, [], laptopApprovals), true);
  await laptopGrant.sender.details.poll();
  const getDetails = async (accept?: string) => detailIndex.parse((await site.device.inject({ url: PLAN_DETAIL_PATH,
    headers: accept === undefined ? historyHeaders : { ...historyHeaders, accept } })).json());
  const [shared] = (await getDetails()).projects;
  assert.equal(shared?.coverage, "current");
  assert.ok(shared.revision);
  const openDetails = async () => detailCopy.nullable().parse((await site.device.inject({
    method: "POST", url: PLAN_DETAIL_PATH, headers: historyHeaders, payload: { project, revision: shared.revision },
  })).json());
  assert.equal((await openDetails())?.plans[0]?.slices[0]?.summary.text, privateMarker);
  const switchDetails = (enabled: boolean) => laptopGrant.store.setDetail(laptopGrant.grant, enabled, revisionOf(laptopGrant.store.read()));
  for (const interrupt of ["change after hello", "lost withdrawal response"]) {
    if (interrupt === "change after hello") {
      clock += 30_000;
      afterDetailHello = () => switchDetails(false);
    } else {
      switchDetails(false);
      afterDetailHello = () => { throw new Error("Lost hello response"); };
    }
    await laptopGrant.sender.details.poll();
    afterDetailHello = undefined;
    assert.equal((await getDetails()).projects[0]?.coverage, "current");
    clock += 1_500;
    await laptopGrant.sender.details.poll();
    assert.equal((await getDetails()).projects.length, 0, interrupt);
    assert.equal((await getDetails(PLAN_DETAIL_STATUS)).projects.find(row => row.project === project)?.reason, "off", interrupt);
    assert.equal(await openDetails(), null);
    assert.equal((await active()).summary?.coverage, "available");
    switchDetails(true);
    await laptopGrant.sender.details.poll();
    assert.equal((await getDetails()).projects[0]?.coverage, "current");
  }
  const laptopApproval = { scope: laptopScope, viewers: allowedViewers, readAfter: clock };
  fixtureApproval = { peer: laptopGrant.key.publicKey, approval: laptopApproval };
  const laptopRetention = new Sender(laptopGrant.store, laptopGrant.key, laptopGrant.transport, now, undefined, undefined,
    id => readSummary(laptopGrant.store.home, id, now), { lookup: () => laptopApproval });
  t.after(() => laptopRetention.close());
  assert.equal(await laptopRetention.publishPlanSummary(laptopScope), true);
  assert.deepEqual((await copies(desktopToken))[0], { kind: "plans", project, source: "Laptop",
    lastRead: clock, expiresAt: clock + 72 * 60 * 60_000, refresh: "ok",
    plans: [{ key: "laptop-only", state: "active", slices: [{ id: "2", state: "merged" }] }] });
  assert.equal(JSON.stringify(await active()).includes(privateMarker), false);
  assert.doesNotMatch(readFileSync(privateDir.file("machines.json"), "utf8"), /laptop-only|"plans"/);
  assert.equal(readFileSync(privateDir.file("server.log"), "utf8").includes(privateMarker), false);
  dropLaptopSummary = true;
  laptopGrant.sender.summaryConsent(laptopGrant.grant, false);
  await laptopGrant.sender.pollSummaries();
  assert.equal(laptopGrant.sender.summaryStatus(laptopGrant.grant), "withdrawal-pending");
  assert.equal((await active()).summary?.coverage, "available");
  dropLaptopSummary = false;
  const resumed = new Sender(laptopGrant.store, laptopGrant.key, laptopGrant.transport, now);
  try {
    await resumed.pollSummaries();
    assert.equal(resumed.summaryStatus(laptopGrant.grant), "off");
    const acknowledgedCalls = laptopContacts;
    await resumed.pollSummaries();
    await laptopGrant.sender.pollSummaries();
    assert.equal(laptopContacts, acknowledgedCalls, "an acknowledged withdrawal stays quiet after restart");
  } finally { await resumed.close(); }
  assert.equal((await active()).summary?.coverage, "off");
  assert.deepEqual(await copies(desktopToken), [], "known base withdrawal clears retention despite a current retention approval");
  assert.equal(await laptopRetention.publishPlanSummary(laptopScope), false);
  fixtureApproval = undefined;
  assert.equal((await active()).count.verified, 2);
  assert.equal((await select(desktopGrant.grant)).error, undefined);
  clock++;
  await desktopGrant.sender.pollSummaries();
  assert.equal((await active()).summary?.coverage, "available");
  assert.equal(await publish(0, "coordinator"), true);
  assert.equal(await publish(1, "sample"), true);
  const joined = await active();
  assert.equal(joined.count.verified, 1);
  assert.deepEqual(joined.tasks?.map(task => task.machine), ["Laptop"]);
  const senderState = desktopGrant.store.read();
  const checkTarget = senderState.grants.find(one => one.id === desktopGrant.grant);
  const peerForChecks = senderState.peers[0];
  assert.ok(checkTarget && peerForChecks);
  assert.deepEqual(githubReads, []);
  const registry = openRegistry(desktopGrant.store.home);
  assert.equal(checkOpenings, 0);
  const association = { run: randomUUID(), number: 42, repository: "Team/Atlas", refs: ["atlas/Aa", "atlas/5"], published: ++clock };
  registry.publishPull(checkTarget.sender.id, association, false);
  const checksRequest = { method: "POST", url: CHECKS_PATH, payload: { project, ref: "atlas/Aa" } } as const;
  assert.equal((await site.device.inject({ ...checksRequest, headers })).statusCode, 401);
  const readChecks = async () => checkView.parse((await site.device.inject({ ...checksRequest, headers: historyHeaders })).json());
  const checksOwner = new SnapshotApprovals(desktopGrant.store, "send", { now });
  assert.equal(await desktopGrant.sender.syncWorkspaceDecisions(peerForChecks, [], checksOwner), true);
  await desktopGrant.sender.pollSummaries();
  await t.waitFor(async () => { assert.equal((await readChecks())?.number, 42); });
  clock++;
  await desktopGrant.sender.pollSummaries();
  assert.equal(checkOpenings, 1);
  assert.doesNotMatch((await workspace(desktopToken)).body, /Team\/Atlas|atlas\/Aa/);
  await site.stop();
  clock += 61_000;
  site = await startReceiver(options);
  await accessWhen(access => access.address === origin);
  assert.equal((await active()).count.verified, 0);
  assert.equal((await active()).summary?.coverage, "unavailable", "a restart keeps the source permission and clears its tree");
  await t.waitFor(async () => { assert.deepEqual((await readChecks())?.result?.jobs, []); }, { timeout: 15_000 });
  assert.ok(githubReads.length >= 4);
  registry.publishPull(checkTarget.sender.id, association, true);
  await desktopGrant.sender.syncWorkspaceDecisions(peerForChecks, [], checksOwner);
  await desktopGrant.sender.pollSummaries();
  await t.waitFor(async () => { assert.equal(await readChecks(), null); });
  assert.equal(checkOpenings, 2);
  assert.equal((await active()).summary?.coverage, "available");
  const remembered = await selection();
  assert.ok(remembered);
  assert.equal((await command({ action: "summary-revoke", project, previous: remembered })).error, undefined);
  assert.equal(await readChecks(), null);
  assert.equal((await active()).summary?.coverage, "off");
  assert.equal((await select(desktopGrant.grant)).error, undefined);
  clock++;
  await desktopGrant.sender.pollSummaries();
  assert.equal((await active()).summary?.coverage, "available");
  assert.equal(await publish(1, "sample"), true);
  assert.equal(await publish(0, "coordinator"), true);
  assert.equal((await active()).count.verified, 1);
  await site.stop();
  site = await startReceiver(liveOptions);
  await accessWhen(access => access.address === origin);
  const adminOwner = await snapshotOwner(site, local, (await (await admin()).tell("/api/command/receiver-admin-ticket", receiverTicket)).ticket);
  try {
    const receiverKey = openIdentity(privateDir);
    let v2: Channel | undefined;
    const supportedV2 = new Sender(desktopGrant.store, desktopGrant.key, async (address, path, input) => {
      if (path === paths.workspaceHello) {
        const established = await accept(receiverKey, address, opening.parse(input), randomUUID(), [2]);
        v2 = established.channel;
        assert.equal(v2.version, 2);
        return established.answer;
      }
      assert.equal(path, paths.workspaceExchange);
      assert.ok(v2);
      assert.deepEqual(await v2.open("request", machineEnvelope.parse(input)), { action: "workspace-decisions", decisions: [] });
      return v2.seal("response", 1, { status: "workspace-decisions", decisions: [] });
    }, now);
    try {
      assert.equal(await supportedV2.syncWorkspaceDecisions(fixturePeer, [], desktopApprovals), true);
      assert.equal(supportedV2.historyCompatibility(fixturePeer.relationship), "incompatible");
      // The other approved grant is still on by default. A legacy peer must not invoke its read.
      const enabledV2 = new Sender(laptopGrant.store, laptopGrant.key, async (address, path, input) => {
        if (path === paths.workspaceHello) {
          const established = await accept(receiverKey, address, opening.parse(input), randomUUID(), [2]);
          v2 = established.channel;
          return established.answer;
        }
        assert.ok(v2);
        assert.deepEqual(await v2.open("request", machineEnvelope.parse(input)), { action: "workspace-decisions", decisions: [] });
        return v2.seal("response", 1, { status: "workspace-decisions", decisions: [] });
      }, now);
      try {
        const laptopPeer = laptopGrant.store.read().peers[0];
        assert.ok(laptopPeer);
        assert.equal(await enabledV2.syncWorkspaceDecisions(laptopPeer, [], new SnapshotApprovals(laptopGrant.store, "send")), true);
        assert.equal(await enabledV2.publishHistory(laptopGrant.grant, () => assert.fail("v2 must not read history")), "unavailable");
      } finally { await enabledV2.close(); }
    } finally { await supportedV2.close(); }
    const legacy = new Sender(desktopGrant.store, desktopGrant.key, async (address, path, input) => {
      assert.equal(path, paths.workspaceHello, "never send a decision or publication to a legacy workspace channel");
      return (await accept(receiverKey, address, opening.parse(input), randomUUID(), [1])).answer;
    }, now);
    try {
      assert.equal(await legacy.syncWorkspaceDecisions(fixturePeer, [], new SnapshotApprovals(desktopGrant.store, "send")), false);
      assert.equal(legacy.workspaceCompatibility(fixturePeer.relationship), "incompatible");
    } finally { await legacy.close(); }
    const sources = [desktopGrant, laptopGrant].map(entry => {
      const db = openDatabase(openPrivateFolder(entry.store.home, { create: true }).path);
      const readers = new ReaderStore(db);
      const inbox = new Inbox(db, now);
      let offline = false;
      const store = entry.store;
      const approvals = new SnapshotApprovals(store, "send", { now,
        compatibility: peer => sender.workspaceCompatibility(peer.relationship),
        questionOverflow: generation => feeds.questionOverflow(generation),
        quotaChoices: () => quotaWindows(readers).map(({ pool, window, label }) => ({ pool, window, label })) });
      const sender: Sender = new Sender(store, entry.key, (...args) => offline ? Promise.reject(new Error("Offline fixture")) : entry.transport(...args),
        now, undefined, undefined, id => entry === desktopGrant ? retained(planTree) : readSummary(store.home, id, now), approvals);
      let feeds: SnapshotFeeds = new SnapshotFeeds({ store, approvals, sender, inbox, readers, now, tick });
      const unwatch = db.watch("quota", () => { approvals.retireMissingQuota(); });
      const unwatchInbox = db.watch("inbox", () => { feeds.changed("questions"); });
      t.after(async () => { await feeds.close(); await sender.close(); unwatch(); unwatchInbox(); db.close(); });
      const readerScope = "fixture-reader-scope";
      const window = "300 min";
      const reading = (remaining: number) => {
        const run = readers.claim("codex", now());
        assert.ok(run);
        readers.finish("codex", run, { reading: { observedAt: now(), pools: [{
          id: "local-fixture-pool", name: "Fixture subscription", subscription: "", canSpendCredits: null,
          windows: [{ window, remaining, resetAt: null }],
        }] } }, now());
      };
      return {
        approvals, reading, inbox, readingsOn: () => { readers.enable("codex", { scope: readerScope, canSpendCredits: undefined }, now()); },
        readingsOff: () => { readers.disable("codex"); },
        tick: () => feeds.poll(), changed: () => { feeds.changed(); }, offline: (value: boolean) => { offline = value; },
        restartFeeds: async () => { await feeds.close(); feeds = new SnapshotFeeds({ store, approvals, sender, inbox, readers, now, tick }); },
      };
    });
    const [first, second] = sources;
    assert.ok(first && second);
    async function cycle(amount = 1) {
      for (let i = 0; i < amount; i++) {
        clock += 2_501;
        await Promise.all(sources.map(source => source.tick()));
      }
    }
    const before = await copies(desktopToken);
    await cycle();
    assert.deepEqual(before, []);
    assert.deepEqual(await copies(desktopToken), [], "an activity grant and an enabled reader give no quota access");
    for (const source of sources) {
      source.readingsOn();
      source.reading(44);
      const { quotaChoices, revision, compatibility } = source.approvals.settings();
      assert.equal(compatibility, "ready");
      const choice = quotaChoices?.[0];
      assert.ok(choice);
      source.approvals.change({ action: "offer-quota", pool: choice.pool, window: choice.window, revision, disclosureVersion: SNAPSHOT_DISCLOSURE });
      source.changed();
    }
    const grant = desktopGrant.store.read().grants.find(row => row.id === desktopGrant.grant);
    assert.ok(grant);
    const session = { id: randomUUID(), provider: "other" } as const;
    first.inbox.addSession(session, randomUUID());
    const question = first.inbox.ask(session, { projectId: grant.sender.id, text: "Approve the synthetic sample?", detail: null, options: [],
      allowText: true, plan: null, sliceRef: null, answerIn: "dashboard" });
    for (const feed of ["questions", "plans"] as const) {
      first.approvals.change({ action: "offer-project", feed, grant: grant.id, revision: first.approvals.settings().revision,
        disclosureVersion: SNAPSHOT_DISCLOSURE });
    }
    await cycle(3);
    const selectOffer = async (feed: "quota" | "questions" | "plans", source: string, viewers: string[], pool?: string, previous: string | null = null) => {
      const state = await adminOwner.settings();
      const row = state.records.find(row => row.offer.target.feed === feed && row.peer === source);
      assert.ok(row, `waiting for ${source} / ${feed}, found ${state.records.map(row => row.peer + "/" + row.offer.target.feed).join(", ")}`);
      await adminOwner.change({ action: "select", id: row.offer.id, viewers, revision: state.revision, disclosureVersion: SNAPSHOT_DISCLOSURE,
        previous, ...(pool ? { pool } : {}) });
      return row.offer.id;
    };
    const allowance = "b".repeat(64);
    const quotaId = await selectOffer("quota", "Desktop", [desktopViewer.id], allowance);
    const questionId = await selectOffer("questions", "Desktop", [desktopViewer.id, phoneViewer.id]);
    const planId = await selectOffer("plans", "Desktop", [desktopViewer.id]);
    first.changed();
    await cycle();
    first.reading(39);
    await cycle(2);
    assert.deepEqual(await copies(desktopToken), [], "the receiver selection alone does not publish data");
    const confirm = (source: typeof first, id: string) => {
      const { records, revision } = source.approvals.settings();
      const row = records.find(row => row.offer.id === id);
      assert.ok(row?.selection);
      source.approvals.change({ action: "confirm", id, revision, disclosureVersion: SNAPSHOT_DISCLOSURE, generation: row.selection.scope.generation });
      source.changed();
      return row.selection.scope.generation;
    };
    const generation = confirm(first, quotaId);
    confirm(first, questionId);
    confirm(first, planId);
    await cycle(3);
    first.reading(34);
    await cycle(9);
    assert.deepEqual((await copies(desktopToken)).map(row => row.kind).sort(), ["plans", "questions", "quota"]);
    assert.deepEqual((await copies(desktopToken)).find(row => row.kind === "plans")?.plans, planTree);
    assert.equal((await copies(desktopToken)).find(row => row.kind === "questions")?.questions[0]?.text, question.text);
    assert.deepEqual((await copies(token)).map(row => row.kind), ["questions"]);
    assert.deepEqual(await copies(laptopToken), []);
    const visibleQuestion = (await copies(token)).find(row => row.kind === "questions");
    assert.ok(visibleQuestion);
    assert.deepEqual(await questionSources(token), [{ project: visibleQuestion.project, source: "Desktop", status: "available" }]);
    assert.deepEqual(await questionSources(laptopToken), []);
    const extras = Array.from({ length: 32 }, (_, index) => first.inbox.ask(session, {
      projectId: grant.sender.id, text: `Synthetic overflow question ${String(index)}`, detail: null, options: [],
      allowText: true, plan: null, sliceRef: null, answerIn: "dashboard",
    }));
    const overflow = () => first.approvals.settings().records.find(row => row.offer.id === questionId)?.questionOverflow;
    await cycle(9);
    assert.equal(overflow(), "question-limit");
    assert.deepEqual((await copies(token)).find(row => row.kind === "questions"), { ...visibleQuestion, refresh: "unknown" });
    for (const extra of extras) first.inbox.dismiss(extra.id);
    await cycle(9);
    assert.equal(overflow(), undefined);
    assert.deepEqual(await questionSources(token), [{ project: visibleQuestion.project, source: "Desktop", status: "available" }]);
    const stream = await readStream(site, token);
    try {
      await selectOffer("questions", "Desktop", [desktopViewer.id], undefined,
        (await adminOwner.settings()).records.find(row => row.offer.id === questionId)?.selection?.scope.generation);
      await t.waitFor(() => assert.match(stream.wire.join(""), /"event":"workspace","visible":\[\]/));
      assert.deepEqual(await copies(token), []);
      assert.deepEqual(await questionSources(token), []);
      assert.deepEqual(await questionSources(desktopToken), [{ project: visibleQuestion.project, source: "Desktop", status: "missing" }]);
      assert.deepEqual((await copies(desktopToken)).map(row => row.kind).sort(), ["plans", "questions", "quota"]);
    } finally { stream.close(); await stream.ended; }
    const secondId = await selectOffer("quota", "Laptop", [desktopViewer.id], allowance, generation);
    assert.deepEqual((await copies(desktopToken)).map(row => row.kind).sort(), ["plans", "questions"]);
    second.changed();
    await cycle();
    confirm(second, secondId);
    await cycle();
    second.reading(61);
    await cycle(3);
    assert.equal((await copies(desktopToken)).find(row => row.kind === "quota")?.source, "Laptop");

    second.offline(true);
    second.readingsOff();
    second.readingsOn();
    second.reading(95);
    await second.restartFeeds();
    await cycle(2);
    assert.equal(second.approvals.settings().records.find(row => row.offer.id === secondId)?.state, "withdrawal-pending");
    assert.equal((await copies(desktopToken)).find(row => row.kind === "quota")?.source, "Laptop", "offline withdrawal preserves the deadline");
    second.offline(false);
    second.changed();
    await cycle(3);
    assert.deepEqual((await copies(desktopToken)).map(row => row.kind).sort(), ["plans", "questions"]);
    assert.equal(second.approvals.settings().records.find(row => row.offer.id === secondId)?.state, "off");
    const ownerState = await adminOwner.settings();
    await adminOwner.change({ action: "withdraw", id: planId, revision: ownerState.revision });
    assert.deepEqual((await copies(desktopToken)).map(row => row.kind), ["questions"]);
    first.changed();
    await cycle(4);
    assert.equal(first.approvals.settings().records.find(row => row.offer.id === planId)?.state, "off");

    await site.stop();
    site = await startReceiver(liveOptions);
    await accessWhen(access => access.address === origin);
    assert.deepEqual(await copies(desktopToken), []);
    first.changed();
    await cycle(9);
    assert.deepEqual((await copies(desktopToken)).map(row => row.kind), ["questions"], "only a fresh approved read restores data after restart");
    assert.deepEqual(await copies(token), []);
    first.inbox.withdraw(session, question.id, "answered-in-chat");
    await cycle(3);
    assert.deepEqual((await copies(desktopToken)).find(row => row.kind === "questions")?.questions, [], "an inbox change clears the open set between periodic reads");
  } finally { adminOwner.close(); }
  assert.equal(await publish(1, "sample"), true);
  assert.equal(await publish(0, "coordinator"), true);
  const left = grants[0];
  assert.ok(left);
  const arrived = Promise.withResolvers<undefined>();
  const continueSend = Promise.withResolvers<undefined>();
  pauseDesktop = () => {
    arrived.resolve(undefined);
    return continueSend.promise;
  };
  const late = send(0);
  await arrived.promise;
  try {
    await command({ action: "revoke", id: left.grant });
    const revoked = await active();
    assert.deepEqual(revoked.count, { coverage: "incomplete", verified: 1 });
    assert.equal(revoked.sources?.find(source => source.name === "Desktop")?.status, "sharing off");
    assert.equal(revoked.summary?.coverage, "off");
  } finally {
    pauseDesktop = undefined;
    continueSend.resolve(undefined);
  }
  assert.equal(await late, false);
  assert.equal(await send(0), false);
  const incomplete = await active();
  assert.deepEqual(incomplete.count, { coverage: "incomplete", verified: 1 });
  assert.equal(incomplete.sources?.find(source => source.name === "Desktop")?.status, "sharing off");
  const desktop = senders[0];
  assert.ok(desktop);
  await command({ action: "revoke", id: peerId(desktop.key.publicKey) });
  assert.equal((await active()).sources?.find(source => source.name === "Expected sender")?.status, "sharing off");
  const remaining = senders[1];
  assert.ok(remaining);
  assert.equal((await command({ action: "project-expect", id: project, senders: [peerId(remaining.key.publicKey)] })).error, undefined);
  assert.deepEqual((await active()).count, { coverage: "complete", verified: 1 });
  laptopGrant.sender.summaryConsent(laptopGrant.grant, true);
  await laptopGrant.sender.pollSummaries();
  assert.equal((await select(laptopGrant.grant)).error, undefined);
  await laptopGrant.sender.pollSummaries();
  assert.equal((await active()).summary?.coverage, "available");
  await command({ action: "project-remove", id: project });
  const removed = await readStream(site, token);
  removed.close();
  await removed.ended;
  assert.equal(removed.sections.some(section => section.name === `project:${project}`), false);
  const recreated = await command({ ...addition, senders: [peerId(remaining.key.publicKey)] });
  assert.ok(recreated.project);
  assert.notEqual(recreated.project, project);
  assert.equal(await send(1), false);
  const stream = await readStream(site, token);
  const viewers = (await command({ action: "viewer-list" })).viewers;
  const phone = viewers?.find(viewer => viewer.name === "Phone");
  assert.ok(phone);
  await command({ action: "viewer-revoke", id: phone.id });
  await stream.ended;
  assert.equal((await site.device.inject({ url: "/api/session", headers: { ...headers, authorization: "Bearer " + token } })).statusCode, 401);
  assert.equal((await workspace(token)).statusCode, 401);
  assert.equal((await changeFeed(token, baseline.cursor)).statusCode, 401);
  const another = tokens[0];
  assert.ok(another);
  const driftStream = await readStream(site, another);
  allowed = false;
  assert.equal((await accessWhen(access => access.address === null)).address, null);
  await driftStream.ended;
  assert.equal((await pair("AAAAAA")).statusCode, 421);
  allowed = true;
  expires = "2000-01-01T00:00:00Z";
  assert.match((await accessWhen(access => access.problem?.includes("expired") === true)).problem ?? "", /expired/);
  expires = null;
  workingProbe = false;
  const failed = await accessWhen(access => access.problem?.includes("self-probe") === true);
  assert.equal(failed.address, null);
  workingProbe = true;
  assert.equal((await accessWhen(access => access.address === origin)).address, origin);
  target = local;
  assert.equal((await accessWhen(access => access.address === null)).address, null);
  assert.match((await configure({ action: "off" })).cleanup ?? "", /operator cleanup/);
  assert.match(readFileSync(privateDir.file(RECEIVER_FILE), "utf8"), /"kind":"off"/);
  const reads = checked.length;
  await site.stop();
  site = await startReceiver(options);
  assert.equal((await status()).access.address, null);
  assert.equal(checked.length, reads);
  assert.ok(checked.every(cmd => cmd === "status --json" || cmd === "serve status --json"));
  assert.equal((await run(["dashboard", "receiver", "reset", "--confirm"], { home, folder: build })).code, 1);
  await site.stop();
  await assert.rejects(startServer({ home, folder: build }), /configured for the private receiver/);
  for (const args of [["status"], ["reset", "--confirm"]]) {
    const wrong = await run(["dashboard", "machines", ...args], { home, folder: build });
    assert.equal(wrong.code, 1);
    assert.match(wrong.stderr, /use dashboard receiver/i);
  }
  for (const change of [{ adminPort: adminPort === 8232 ? 8233 : 8232 }, { devicePort: 801 }]) {
    await assert.rejects(startReceiver({ ...options, ...change }), /ports differ/);
  }
  const occupant = createServer();
  await new Promise<void>((resolve, reject) => { occupant.once("error", reject).listen(adminPort, "127.0.0.1", resolve); });
  try {
    await assert.rejects(startReceiver(options), { code: "EADDRINUSE" });
    assert.ok(occupant.listening);
  } finally {
    await new Promise<void>(resolve => { occupant.close(() => { resolve(); }); });
  }
  const keyPath = privateDir.file("installation-key.pem");
  const heldKey = privateDir.file("fixture-held-key.pem");
  renameSync(keyPath, heldKey);
  mkdirSync(keyPath);
  try {
    const interrupted = await run(["dashboard", "receiver", "reset", "--confirm"], { home, folder: build });
    assert.equal(interrupted.code, 1);
    await assert.rejects(startReceiver(options), /previous sharing reset is incomplete/);
  } finally {
    rmdirSync(keyPath);
    renameSync(heldKey, keyPath);
  }
  const reset = await run(["dashboard", "receiver", "reset", "--confirm"], { home, folder: build });
  assert.equal(reset.code, 0, reset.stderr);
  site = await startReceiver(options);
  assert.equal((await admin()).address, local);
  const afterReset = await status();
  assert.notEqual(afterReset.machines.identity, receiverIdentity);
  assert.deepEqual(afterReset.projects, []);
  assert.deepEqual((await command({ action: "viewer-list" })).viewers, []);
  assert.deepEqual(readdirSync(home), [".upshot-dashboard"]);
});

function report(grantId: string, index: number, kind: "worker" | "coordinator" | "sample", time: number): ActivityReport {
  const reference = { kind: "slice", key: "atlas/1" } as const;
  const t3Key = "a".repeat(64);
  return {
    version: 1, grantId, readHealth: "ok", sampleHealth: kind === "sample" ? "ok" : "disabled",
    environments: [], transitions: [],
    assignments: kind === "sample" ? [] : [{
      kind: "current", reference, role: "implementation", state: "started", observedAt: time, firstObservedAt: time,
      assignmentKey: String(index + 1).repeat(64), runKey: String(index + 3).repeat(64),
      ...(kind === "coordinator" ? { t3Key, execution: { source: "unknown" as const } } : { execution: { source: "reporter" as const } }),
    }],
    samples: kind === "sample" ? [{ t3Key, state: "started", observedAt: time, execution: { source: "reporter" } }] : [],
  };
}

async function snapshotOwner(site: Awaited<ReturnType<typeof startReceiver>>, origin: string, ticket: string) {
  const headers = { origin, host: new URL(origin).host };
  const trade = await site.admin.inject({ method: "POST", url: receiverTicketPath, headers, payload: { ticket } });
  assert.equal(trade.statusCode, 200, trade.body);
  const auth = { ...headers, authorization: "Bearer " + receiverSignIn.parse(trade.json()).token };
  const controller = new AbortController();
  const tunnel = await fetch(origin + receiverSessionPath, { headers: auth, signal: controller.signal });
  assert.equal(tunnel.status, 200);
  const reader = tunnel.body?.getReader();
  assert.ok(reader);
  assert.equal((await reader.read()).done, false);
  reader.releaseLock();
  return {
    close: () => controller.abort(),
    settings: async () => {
      const result = await site.admin.inject({ url: receiverConsentPath, headers: auth });
      assert.equal(result.statusCode, 200, result.body);
      return snapshotOwnerSettings.parse(result.json());
    },
    change: async (action: SnapshotOwnerAction) => {
      const result = await site.admin.inject({ method: "POST", url: receiverConsentPath, headers: auth, payload: action });
      assert.equal(result.statusCode, 200, result.body);
    },
  };
}

async function waitFor<T>(read: () => T | Promise<T>, matches: (value: T) => boolean): Promise<T> {
  const deadline = performance.now() + 4500;
  for (;;) {
    const value = await read();
    if (matches(value)) return value;
    if (performance.now() >= deadline) assert.fail("The receiver did not reach the expected state");
    await delay(10);
  }
}

async function readStream(site: Awaited<ReturnType<typeof startReceiver>>, token: string) {
  const address = site.device.server.address();
  assert.ok(address && typeof address !== "string");
  const first = Promise.withResolvers<Section[]>();
  const ended = Promise.withResolvers<undefined>();
  const wire: string[] = [];
  const req = request({ host: "127.0.0.1", port: address.port, path: "/api/events", headers: { ...headers, authorization: "Bearer " + token } }, response => {
    if (response.statusCode !== 200) first.reject(new Error(`Unexpected stream status ${String(response.statusCode)}`));
    const sections: Section[] = [];
    let pending = "";
    response.setEncoding("utf8");
    response.on("data", (part: string) => {
      pending += part;
      const records = pending.split("\n\n");
      pending = records.pop() ?? "";
      for (const record of records) {
        wire.push(record);
        const event = streamEventSchema.parse(JSON.parse(record.slice(6)));
        if (event.event === "section") sections.push(event.section);
        if (event.event === "ready") first.resolve([...sections]);
      }
    });
    response.on("close", () => ended.resolve(undefined));
  });
  req.on("error", first.reject);
  req.setTimeout(3000, () => req.destroy(new Error("The disposable stream timed out")));
  req.end();
  return { sections: await first.promise, wire, ended: ended.promise, close: () => req.destroy() };
}
