import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { Pairing } from "../../server/devices/index.ts";
import { createServer } from "../../server/listener/index.ts";
import type { Audience } from "../../shared/sections.ts";
import { startDemoServer } from "./demo-server.ts";
import { BUILD_INFO, newHome, stopAtEnd } from "./fixtures.ts";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0x00]);
const FILES = {
  "client/index.html": "<!doctype html><title>{{build}} {{listener}}</title>",
  "client/app.js": "// {{build}} stays as it is here\n",
  "client/icon-192.png": PNG,
  "client/manifest.webmanifest": "{}",
  "client/sw.js": 'const BUILD = "{{build}}"; const FILES = "{{files}}".split(" ");',
};

/** A build with every kind of page file. */
function pageBuild(): string {
  const folder = join(newHome(), "build");
  mkdirSync(join(folder, "client"), { recursive: true });
  for (const [name, content] of Object.entries(FILES)) writeFileSync(join(folder, name), content);
  const files = Object.fromEntries(Object.entries(FILES).map(([name, content]) => [name, createHash("sha256").update(content).digest("hex")]));
  writeFileSync(join(folder, "build.json"), JSON.stringify({ ...BUILD_INFO, files }));
  return folder;
}

async function openSite(listener: Audience): Promise<(path: string) => Promise<Response>> {
  const folder = pageBuild();
  const server = await startDemoServer({ home: join(newHome(), "demo"), folder });
  stopAtEnd(server);
  if (listener === "pc") return (path) => fetch(server.address + path);
  const paired = new Pairing(server.data.database, server.data.now, () => undefined);
  const phone = createServer({ folder, data: server.data, listener, phone: {
    owner: "member", origin: "https://pc.example.ts.net", routes: [], paired, ready: () => true, observe: () => undefined,
  } });
  stopAtEnd({ stop: () => phone.close() });
  return async (path) => {
    const reply = await phone.inject({ method: "GET", url: path, headers: { host: "pc.example.ts.net", "tailscale-user-login": "member" } });
    return new Response(reply.body, { status: reply.statusCode, headers: { "content-type": String(reply.headers["content-type"]) } });
  };
}

test("the page learns its build and its listener, and other files are sent as they are", async () => {
  const load = await openSite("pc");
  assert.equal(await (await load("/")).text(), `<!doctype html><title>${BUILD_INFO.build} pc</title>`);
  assert.equal(await (await load("/app.js")).text(), FILES["client/app.js"]);
  const icon = await load("/icon-192.png");
  assert.equal(icon.headers.get("content-type"), "image/png");
  assert.ok(Buffer.from(await icon.arrayBuffer()).equals(PNG));
  assert.equal((await load("/manifest.webmanifest")).headers.get("content-type"), "application/manifest+json");
});

test("only the device listener gives a service worker, which knows its build and the app's files", async () => {
  const refused = await (await openSite("pc"))("/sw.js");
  assert.ok(!refused.headers.get("content-type")?.includes("javascript"));
  assert.ok(!(await refused.text()).includes("const FILES"));

  const load = await openSite("phone");
  assert.match(await (await load("/")).text(), / phone</);
  const worker = await load("/sw.js");
  assert.equal(worker.headers.get("content-type"), "text/javascript; charset=utf-8");
  assert.equal(await worker.text(), `const BUILD = "${BUILD_INFO.build}"; const FILES = "/ /app.js /icon-192.png /manifest.webmanifest".split(" ");`);
});
