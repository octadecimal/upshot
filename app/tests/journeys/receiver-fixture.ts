import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { join } from "node:path";

import { findServer } from "../../cli/server/index.ts";
import type { Network } from "../../server/devices/index.ts";
import { openIdentity } from "../../server/identity/index.ts";
import { Inbox } from "../../server/inbox/index.ts";
import { buildSliceSnapshot, openRegistry, readSummaryPlanTexts, runGitText } from "../../server/library/index.ts";
import { MachineStore, originFingerprint, peerId, Sender, SnapshotApprovals, type Transport } from "../../server/machines/index.ts";
import { quotaWindows, SnapshotFeeds } from "../../server/machines/snapshot-feeds.ts";
import { readSummary } from "../../server/machines/summary-source.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { ReaderStore } from "../../server/quota/index.ts";
import { accessStatus, receiverResult, receiverStatus, startReceiver } from "../../server/receiver/index.ts";
import type { ActivityReport } from "../../shared/activity-report.ts";
import { receiverTicket } from "../../shared/receiver-admin.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { BUILD } from "./built-server.ts";
import { localCertificate } from "./demo-site.ts";

export const receiverHost = "combined.example.ts.net:8443";
export const receiverOrigin = "https://" + receiverHost;
export const planPrivate = "Synthetic private prose";
export const quotaPrivate = "Synthetic pool account";

/** Substitute only the network and socket-activation boundaries used by the systemd fixture. */
export async function receiverFixture(home: string, now: () => number, github?: Parameters<typeof startReceiver>[0]["github"]) {
  const reservation = createServer();
  await new Promise<void>(resolve => { reservation.listen(0, "127.0.0.1", resolve); });
  const reserved = reservation.address();
  assert.ok(reserved && typeof reserved !== "string");
  await new Promise<void>((resolve, reject) => { reservation.close(error => error ? reject(error) : resolve()); });
  const adminOrigin = `http://127.0.0.1:${String(reserved.port)}`;
  const owner = "combined-owner@example.test";
  const headers = { host: receiverHost, origin: receiverOrigin, "tailscale-user-login": owner };
  let mapping = false;
  let reachable = true;
  let site: Awaited<ReturnType<typeof startReceiver>> | undefined;
  let activityTrace = "";
  const network: Network = {
    originOf: () => receiverOrigin,
    program: args => {
      switch (args.join(" ")) {
        case "status --json": return Promise.resolve(JSON.stringify({
          BackendState: "Running", Self: { DNSName: "combined.example.ts.net.", UserID: 1 },
          User: { 1: { LoginName: owner } }, CertDomains: ["combined.example.ts.net"],
        }));
        case "serve status --json": return Promise.resolve(JSON.stringify(mapping ? {
          TCP: { "8443": { HTTPS: true } },
          Web: { [receiverHost]: { Handlers: { "/": { Proxy: "http://127.0.0.1:800" } } } },
        } : {}));
        default: return Promise.reject(new Error("Unexpected fixture network command."));
      }
    },
    async probe(_origin, marker) {
      assert.ok(site);
      const response = await site.device.inject({ method: "POST", url: "/api/proof",
        headers: { ...headers, "x-upshot-check": marker }, payload: { challenge: marker } });
      return response.json();
    },
  };
  const cert = await localCertificate();
  const proxy = createHttpsServer({ key: cert.private, cert: cert.cert }, (incoming, outgoing) => {
    const target = site?.device.server.address();
    if (!reachable || !target || typeof target === "string" || incoming.headers.host !== receiverHost) {
      outgoing.destroy();
      return;
    }
    const upstream = request({
      hostname: "127.0.0.1", port: target.port, method: incoming.method, path: incoming.url,
      headers: { ...incoming.headers, "tailscale-user-login": owner },
    }, response => {
      outgoing.writeHead(response.statusCode ?? 502, response.headers);
      if (incoming.url === "/api/events") response.on("data", (chunk: Buffer) => {
        if (activityTrace.length < 256 * 1024) activityTrace += chunk.toString("utf8");
      });
      response.on("error", () => outgoing.destroy()).pipe(outgoing);
    });
    upstream.on("error", () => outgoing.destroy());
    outgoing.on("close", () => upstream.destroy());
    incoming.pipe(upstream);
  });
  await new Promise<void>((resolve, reject) => { proxy.once("error", reject).listen(0, "127.0.0.1", resolve); });
  const bound = proxy.address();
  assert.ok(bound && typeof bound !== "string");
  const admin = async () => {
    const result = await findServer(home);
    assert.equal(result.state, "running");
    return result.server;
  };
  const status = async () => (await admin()).get("/api/command/receiver", receiverStatus);
  const access = async (payload: object) => (await admin()).tell("/api/command/receiver-access", accessStatus, payload);
  const command = async (payload: object) => {
    const result = await (await admin()).tell("/api/command/receiver", receiverResult, payload);
    assert.equal(result.error, undefined);
    return result;
  };
  const start = async () => {
    site = await startReceiver({ home, built: BUILD, adminPort: reserved.port, devicePort: 800, now, tick: now,
      push: () => Promise.reject(new Error("External push is disabled in browser fixtures.")),
      network, ...(github === undefined ? {} : { github }), socket: () => ({ host: "127.0.0.1", port: 0 }) });
    if (!mapping) {
      assert.ok((await access({ action: "preview", owner, acknowledged: true })).change);
      mapping = true;
      assert.equal((await access({ action: "confirm" })).address, receiverOrigin);
    }
  };
  const stop = async () => { await site?.stop(); site = undefined; };
  const transport: Transport = async (origin, url, payload, signal, allowed) => {
    assert.equal(origin, receiverOrigin);
    signal.throwIfAborted();
    if (!site || !reachable || allowed?.() === false) throw new Error("Fixture receiver unavailable.");
    const response = await site.device.inject({ method: "POST", url, headers: { ...headers, "content-type": "application/json" },
      payload: JSON.stringify(payload) });
    if (response.statusCode !== 200) throw new Error(`Fixture machine request returned ${String(response.statusCode)}.`);
    return response.json();
  };
  return {
    adminOrigin, browserPort: bound.port, command, status, start, stop, transport,
    get activityTrace() { return activityTrace; },
    ticket: async () => (await admin()).tell("/api/command/receiver-admin-ticket", receiverTicket),
    disconnect: () => { reachable = false; proxy.closeAllConnections(); },
    reconnect: () => { reachable = true; },
    close: async () => {
      try { await stop(); }
      finally {
        proxy.closeAllConnections();
        await new Promise<void>(resolve => { proxy.close(() => { resolve(); }); });
      }
    },
  };
}

export function checkout(home: string, key: string, upstream = true,
  fixture?: { origin: string; plans: Readonly<Record<string, { title: string; markdown: string }>> }) {
  const folder = join(home, key);
  mkdirSync(join(folder, "docs", "plans"), { recursive: true });
  const url = fixture?.origin ?? `https://code.example.test/Team/${key}`;
  runGitText(folder, ["init", "-b", "main"]);
  runGitText(folder, ["config", "remote.origin.url", url]);
  const plans = fixture?.plans ?? { survey: { title: planPrivate,
    markdown: `# ${planPrivate}\n\n**Status:** active\n\n[Planning index](../plans.md)\n\n**Goal** ${planPrivate}\n\n## Slices\n\n`
      + `### Slice 1: ${planPrivate}\n\n- **Status:** in progress\n\n**Outcome** ${planPrivate}\n` } };
  writeFileSync(join(folder, "docs", "plans.md"), "# Planning index\n\n| Document | Read when |\n| --- | --- |\n"
    + Object.entries(plans).map(([name, { title }]) => `| [${title}](plans/${name}.md) | ${title} |\n`).join(""));
  for (const [name, plan] of Object.entries(plans)) writeFileSync(join(folder, "docs", "plans", name + ".md"), plan.markdown);
  runGitText(folder, ["add", "docs"]);
  runGitText(folder, ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "commit", "-m", "Add fixture plans"]);
  if (upstream) {
    runGitText(folder, ["update-ref", "refs/remotes/origin/main", "HEAD"]);
    runGitText(folder, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main"]);
  }
  const project = openRegistry(home).register(folder);
  const read = readSummary(home, project.id, Date.now);
  if (upstream && read.coverage !== "available") {
    const texts = readSummaryPlanTexts(folder);
    assert.fail(texts ? JSON.stringify(buildSliceSnapshot(texts).problems) : "Missing default plan files.");
  }
  assert.equal(read.coverage, upstream ? "available" : "unavailable");
  return { project, fingerprint: originFingerprint(url) };
}

export function sourceFixture(site: DemoServer, transport: Transport, now: () => number, label: string) {
  const { home, database: db, isRegistered } = site.data;
  const registry = openRegistry(home);
  // The demo inbox also serves the synthetic Git checkouts registered for this source.
  site.data.isRegistered = id => isRegistered(id) || registry.list().some(project => project.id === id);
  const store = new MachineStore(home);
  const readers = new ReaderStore(db);
  const inbox = new Inbox(db, now);
  const agent = { id: randomUUID(), provider: "codex" as const };
  inbox.addSession(agent, randomUUID());
  // Use the same local fixture identity across a graceful sender restart.
  const identity = openIdentity(openPrivateFolder(home, { create: true }));
  let sender: Sender;
  let feeds: SnapshotFeeds;
  const approvals = new SnapshotApprovals(store, "send", {
    now, compatibility: peer => sender.workspaceCompatibility(peer.relationship),
    quotaChoices: () => quotaWindows(readers).map(({ pool, window, label }) => ({ pool, window, label })),
  });
  const start = () => {
    sender = new Sender(store, identity, transport, now, undefined, undefined, id => readSummary(home, id, now), approvals);
    feeds = new SnapshotFeeds({ store, approvals, sender, inbox, readers, now, tick: now });
  };
  start();
  return {
    label, store, approvals, start, inbox, agent,
    id: peerId(identity.publicKey),
    get sender() { return sender; },
    pollFeeds: () => feeds.poll(),
    stop: async () => { await feeds.close(); await sender.close(); },
    quota: (resetAt: number) => {
      if (readers.get("codex").state === "off") readers.enable("codex", { scope: quotaPrivate, canSpendCredits: undefined }, now());
      const run = readers.claim("codex", now());
      assert.ok(run);
      readers.finish("codex", run, { reading: { observedAt: now(), pools: [{
        id: quotaPrivate, name: quotaPrivate, subscription: quotaPrivate, canSpendCredits: null,
        windows: [{ window: "weekly", remaining: 63, resetAt }],
      }] } }, now());
      const choice = approvals.settings().quotaChoices?.[0];
      assert.ok(choice);
      return { pool: choice.pool, window: choice.window };
    },
  };
}

export function report(grantId: string, label: string, at: number, wait: boolean): ActivityReport {
  const key = (name: string) => createHash("sha256").update(`${grantId}/${label}/${name}`).digest("hex");
  return {
    version: 2, grantId, readHealth: "ok", sampleHealth: "disabled", environments: [], samples: [],
    assignments: [{ kind: "current", reference: { kind: "slice", key: "survey/Aa" },
      role: "implementation", state: "started", assignmentKey: key("worker"), runKey: key("run"),
      execution: { source: "reporter" }, observedAt: at, firstObservedAt: at - 10_000, startedAt: at - 10_000 }],
    transitions: wait ? [{ runKey: key("wait"), sliceRef: "survey/2", state: "ci", at: at - 5_000 }] : [],
  };
}
