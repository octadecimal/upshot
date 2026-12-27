import { type IncomingHttpHeaders, request } from "node:http";
import { createServer } from "node:https";

import { expect } from "@playwright/test";

import { connection, opened } from "./built-server.ts";
import { localCertificate, rename, serveBrowser, test } from "./demo-site.ts";

const NAME = "dashboard.fixture.ts.net";
// Serve and the dashboard use the same port. Give the proxy its own loopback IP.
const PROXY = "127.0.0.2";

test.use({ launchOptions: ({}, use) => serveBrowser({}, options => use({
  args: [...options.args, `--host-resolver-rules=MAP ${NAME} ${PROXY}, MAP * ~NOTFOUND`, "--no-proxy-server"],
})) });

for (const relay of [false, true]) {
  test(`a ticket, live update and write work through ${relay ? "a rewriting relay" : "Serve forwarding"} @smoke`, async ({ demo, page }) => {
    const local = new URL(demo.address);
    const origin = `https://${NAME}:${local.port}`;
    const port = Number(local.port);
    const certificate = await localCertificate();
    const proxy = createServer({ key: certificate.private, cert: certificate.cert }, (incoming, outgoing) => {
      const headers: IncomingHttpHeaders = { ...incoming.headers, "x-forwarded-for": "100.64.0.1", "x-forwarded-proto": "https", "tailscale-user-login": "tester@example.test" };
      if (relay) {
        headers.host = local.host;
        if (headers.origin !== undefined) headers.origin = local.origin;
        if (headers.referer !== undefined) headers.referer = headers.referer.replace(origin, local.origin);
      }
      const call = request({ host: local.hostname, port, method: incoming.method, path: incoming.url, headers }, (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        response.on("error", () => outgoing.destroy()).pipe(outgoing);
      });
      call.on("error", () => outgoing.destroy());
      outgoing.once("close", () => call.destroy());
      incoming.pipe(call);
    });
    await new Promise<void>((resolve, reject) => { proxy.once("error", reject).listen(port, PROXY, resolve); });
    try {
      await page.goto(`${origin}/plans${new URL(demo.link()).hash}`);
      await opened(page);
      expect(new URL(page.url()).origin).toBe(origin);
      expect(new URL(page.url()).hash).toBe("");

      const main = page.getByRole("main");
      const project = (name: string) => main.getByRole("link", { name, exact: true }).or(main.getByRole("heading", { name, exact: true }));
      await expect(project("Atlas")).toBeVisible();
      rename(demo, "Atlas", "Atlas from the event stream");
      await expect(project("Atlas from the event stream")).toBeVisible();

      await connection(page).click();
      const written = page.waitForResponse(response => response.url() === `${origin}/api/sign-out` && response.request().method() === "POST");
      await page.getByRole("button", { name: "Sign out" }).click();
      expect((await written).status()).toBe(200);
      await expect(page.getByRole("heading", { name: "You are signed out" })).toBeVisible();
    } finally {
      proxy.closeAllConnections();
      await new Promise<void>((resolve) => { proxy.close(() => { resolve(); }); });
    }
  });
}
