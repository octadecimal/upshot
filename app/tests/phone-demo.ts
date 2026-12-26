/**
 * Opens the demo as a paired phone sees it, in a narrow browser window: `npm run build`, then `node tests/phone-demo.ts`.
 * The data is invented. Closing the window stops the server and deletes its folder.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium, type Page } from "@playwright/test";

import { BUILD } from "./journeys/built-server.ts";
import { openDemoPage, serveBrowser, servePhone } from "./journeys/demo-site.ts";

const home = mkdtempSync(join(tmpdir(), "upshot phone demo "));
const demo = await servePhone({ home, folder: BUILD, scenario: "combined" });
let args: string[] = [];
await serveBrowser({}, (options) => { args = options.args; return Promise.resolve(); });
const browser = await chromium.launch({ ...process.platform === "win32" ? { channel: "msedge" } : {}, headless: false, args });
const page: Page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
page.on("close", () => { void browser.close(); });
browser.on("disconnected", () => {
  void demo.stop().then(() => {
    rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    process.exit();
  });
});
await openDemoPage(page, demo);
await page.getByRole("navigation", { name: "Main" }).waitFor();
await page.goto(`${demo.address}/plans`);
console.log("The demo's phone page is open. Under Plans, press Hub beside Harbor. Close the window to stop.");
