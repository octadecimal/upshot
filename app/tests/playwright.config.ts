import { defineConfig } from "@playwright/test";

/**
 * Browser journeys over a fresh build in `.build/`. Windows uses its installed Edge, so nothing is
 * downloaded there, and CI runs only the journeys marked @smoke on it.
 */
export default defineConfig({
  testDir: "journeys",
  outputDir: "../test-results",
  forbidOnly: process.env["CI"] !== undefined,
  fullyParallel: true,
  reporter: "list",
  use: process.platform === "win32" ? { channel: "msedge" } : {},
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
