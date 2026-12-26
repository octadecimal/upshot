import { createHash, X509Certificate } from "node:crypto";
import { request } from "node:http";
import { createServer, request as secure } from "node:https";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { mergeTests, test as base, type Page } from "@playwright/test";
import { generate } from "selfsigned";
import { z } from "zod";

import type { Network } from "../../server/devices/index.ts";
import { phoneStatus } from "../../shared/server.ts";

import type { DemoScenario } from "../../demo/index.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { sectionSchema } from "../../shared/sections.ts";
import { type DemoServer, type DemoServerOptions, startDemoServer } from "../unit/demo-server.ts";
import { BUILD } from "./built-server.ts";
import { test as checked } from "./checks.ts";

type Start = (options?: Partial<DemoServerOptions> & { listener?: "pc" | "phone"; access?: boolean }) => Promise<DemoServer>;

/** Gives a test servers over invented data in this process, with the built page. They stop when the test ends. */
export const test = base.extend<{ scenario: DemoScenario; startDemo: Start; demo: DemoServer }>({
  scenario: ["busy", { option: true }],
  startDemo: async ({}, use) => {
    const root = mkdtempSync(join(tmpdir(), "upshot journey "));
    const servers: DemoServer[] = [];
    const saved = new Map<number, unknown>();
    await use(async ({ listener, access, ...options } = {}) => {
      const setup = { home: join(root, String(servers.length)), folder: BUILD, ...options };
      const server = listener === "phone" ? await withServe(setup, saved, access ?? true) : await startDemoServer(setup);
      servers.push(server);
      return server;
    });
    await Promise.all(servers.map((server) => server.stop()));
    rmSync(root, { recursive: true, maxRetries: 10, retryDelay: 100 });
  },
  demo: async ({ startDemo, scenario }, use) => { await use(await startDemo({ scenario })); },
});

/** A demo server behind a stand-in for Tailscale Serve, with phone access on. */
export function servePhone(options: DemoServerOptions): Promise<DemoServer> {
  return withServe(options, new Map(), true);
}

/** The same, for a test that fails when the page reports an error. The page goes before its server does, or it would report that. */
export const watched = mergeTests(test, checked).extend({
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await use(page);
  },
});

/** Gives a project another name in every section that has it. */
export function rename({ data: { sections } }: DemoServer, from: string, to: string): void {
  for (const section of sections.list("pc")) {
    const text = JSON.stringify(section).replaceAll(`"name":${JSON.stringify(from)}`, `"name":${JSON.stringify(to)}`);
    sections.set(sectionSchema.parse(JSON.parse(text)));
  }
}

/** Changes a project on the server, which sends it to the page. */
export function editProject({ data: { sections } }: DemoServer, id: string, change: (project: AvailableProject) => Partial<AvailableProject>): void {
  const section = sections.get(`project:${id}`);
  if (section === undefined || !("state" in section.data) || section.data.state !== "available") throw new Error("The demo has no such project.");
  sections.set({ name: `project:${id}`, data: { ...section.data, ...change(section.data) } });
}

/** Says whether the server has read every project, as `openDataCore` does. */
export function setReady({ data: { sections } }: DemoServer, ready: boolean): void {
  const server = sections.get("server");
  if (server?.name !== "server") throw new Error("The demo has no server section.");
  sections.set({ name: "server", data: { ...server.data, ready } });
}

let generated: ReturnType<typeof generate> | undefined;
export function localCertificate() {
  return generated ??= generate([{ name: "commonName", value: "127.0.0.1" }], {
    algorithm: "sha256", extensions: [{ name: "subjectAltName", altNames: [{ type: 7, ip: "127.0.0.1" }] }],
  });
}

/** Trust just this worker’s throwaway key, including requests made by an installed service worker. */
export async function serveBrowser({}, use: (options: { args: string[] }) => Promise<void>): Promise<void> {
  const { publicKey } = new X509Certificate((await localCertificate()).cert);
  const pin = createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("base64");
  await use({ args: ["--ignore-certificate-errors-spki-list=" + pin] });
}

const OWNER = "tester@example.test";
const NAME = "pc.example.ts.net";
const phones = z.array(z.object({ id: z.string(), digest: z.string(), name: z.string(), paired: z.number(), seen: z.number() }));

/** An HTTPS reverse proxy on loopback. The browser, including its worker, sees the same origin that the server signs. */
async function withServe(options: DemoServerOptions, saved: Map<number, unknown>, access: boolean): Promise<DemoServer> {
  const certificate = await localCertificate();
  let target = 0;
  const proxy = createServer({ key: certificate.private, cert: certificate.cert }, (incoming, outgoing) => {
    if (!target) { outgoing.destroy(); return; }
    const call = request({
      host: "127.0.0.1", port: target, method: incoming.method, path: incoming.url,
      headers: { ...incoming.headers, "tailscale-user-login": OWNER },
    }, (response) => {
      outgoing.writeHead(response.statusCode ?? 502, response.headers);
      response.on("error", () => outgoing.destroy()).pipe(outgoing);
    });
    call.on("error", () => outgoing.destroy());
    outgoing.once("close", () => call.destroy());
    incoming.pipe(call);
  });
  await new Promise<void>((resolve, reject) => { proxy.on("error", reject).listen(options.port ?? 0, "127.0.0.1", resolve); });
  const bound = proxy.address();
  if (!bound || typeof bound === "string") throw new Error("The Serve proxy did not start.");
  const address = `https://127.0.0.1:${String(bound.port)}`;
  const network: Network = {
    originOf: () => address,
    program: (args) => {
      const instruction = args.join(" ");
      if (instruction === "status --json") return Promise.resolve(JSON.stringify({
        BackendState: "Running", Self: { DNSName: NAME, UserID: 1 }, User: { 1: { LoginName: OWNER } }, CertDomains: [NAME],
      }));
      if (instruction === "serve status --json") return Promise.resolve(JSON.stringify(target ? {
        TCP: { 8443: { HTTPS: true } }, Web: { [NAME + ":8443"]: { Handlers: { "/": { Proxy: `http://127.0.0.1:${String(target)}` } } } },
      } : {}));
      const match = /^serve --bg --https=8443 http:\/\/127\.0\.0\.1:(3\d{4})( off)?$/.exec(instruction);
      if (!match) throw new Error("Unexpected Serve command.");
      target = match[2] ? 0 : Number(match[1]);
      return Promise.resolve("");
    },
    probe: (origin, marker, signal) => new Promise<unknown>((resolve, reject) => {
      const call = secure(address + "/api/proof", {
        ca: certificate.cert, method: "POST", signal, headers: { origin, "content-type": "application/json", "x-upshot-check": marker },
      }, (response) => {
        let text = "";
        response.on("data", (part: Buffer) => { text += part.toString(); });
        response.on("end", () => { resolve(JSON.parse(text)); });
      });
      call.on("error", reject).end(JSON.stringify({ challenge: marker }));
    }),
  };
  const close = async () => {
    proxy.closeAllConnections();
    await new Promise<void>((resolve) => { proxy.close(() => { resolve(); }); });
  };
  const pc = await startDemoServer({ ...options, network, port: 0 }).catch(async (error: unknown) => { await close(); throw error; });
  const { database } = pc.data;
  const before = saved.get(bound.port);
  if (before) database.write("devices", (sql) => {
    for (const row of phones.parse(before)) sql.prepare("INSERT INTO phones VALUES (?,?,?,?,?)").run(row.id, row.digest, row.name, row.paired, row.seen);
  });
  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    saved.set(bound.port, database.read((sql) => sql.prepare("SELECT * FROM phones").all()));
    await pc.stop();
    await close();
  };
  const demo = { ...pc, address, stop };
  try {
    if (access) {
      const status = await action(demo, "access", { action: "on" });
      const port = /:(\d+)$/.exec(phoneStatus.parse(status).change ?? "")?.[1];
      const result = phoneStatus.parse(await action(demo, "access", { action: "on", confirm: Number(port) }));
      if (!result.online) throw new Error(result.problem ?? "No device listener");
    }
    return demo;
  } catch (error) {
    await stop();
    throw error;
  }
}

async function action(demo: DemoServer, path: string, payload: object): Promise<unknown> {
  const { host, origin } = new URL(demo.link());
  const token = demo.sessions.trade(demo.sessions.createTicket());
  const reply = await demo.server.inject({ method: "POST", url: "/api/devices/" + path, headers: { host, origin, authorization: "Bearer " + String(token) }, payload });
  if (reply.statusCode !== 200) throw new Error("Device request failed: " + String(reply.statusCode));
  return reply.json();
}

export async function openDemoPage(page: Page, demo: DemoServer): Promise<void> {
  if (!demo.address.startsWith("https:")) { await page.goto(demo.link()); return; }
  await action(demo, "code", {});
  const section = demo.data.sections.get("devices");
  if (section?.name !== "devices" || section.data.pairing?.kind !== "active") throw new Error("No pairing code.");
  await page.goto(demo.address);
  await page.getByLabel("Pairing code").fill(section.data.pairing.code);
  await page.getByRole("button", { name: "Pair", exact: true }).click();
}

export async function removePhone(demo: DemoServer): Promise<void> {
  const section = demo.data.sections.get("devices");
  if (section?.name !== "devices") throw new Error("No devices.");
  await action(demo, "remove", { id: section.data.devices[0]?.id });
}
