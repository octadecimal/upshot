import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { test as base } from "@playwright/test";

const BUILD = join(import.meta.dirname, "..", "..", ".build");

/** A test whose page is served by the built server, from a fresh build, on a port of its own. */
export const test = base.extend<object, { address: string }>({
  address: [
    async ({}, use) => {
      const built: unknown = await import(pathToFileURL(join(BUILD, "server.mjs")).href);
      if (!isServerModule(built)) throw new Error("The built server has no createServer function.");
      const server = built.createServer(BUILD);
      const address = await server.listen({ host: "127.0.0.1", port: 0 });
      await use(address);
      await server.close();
    },
    { scope: "worker" },
  ],
  baseURL: async ({ address }, use) => { await use(address); },
  page: async ({ page, address }, use) => {
    // The server answers only at its root so far, so an address of a screen gets the page from there.
    await page.route((url) => url.origin === address && !/\.\w+$/.test(url.pathname), async (route) => {
      await route.fulfill({ response: await route.fetch({ url: `${address}/` }) });
    });
    await use(page);
  },
});

type ServerModule = Pick<typeof import("../../server/index.ts"), "createServer">;

function isServerModule(value: unknown): value is ServerModule {
  return typeof value === "object" && value !== null && "createServer" in value && typeof value.createServer === "function";
}
