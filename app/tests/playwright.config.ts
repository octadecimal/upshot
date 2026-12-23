import { defineConfig } from "@playwright/test";

const PROCESSES = /(?:processes|quota)\.spec\.ts/;
const SIGN_IN = /sign-in\.spec\.ts/;
/** The sign-in rests on browser behavior, so it is tested in Firefox too. On Windows, only where Playwright's own copy was asked for. */
const hasFirefox = process.platform !== "win32" || process.env["PLAYWRIGHT_BROWSERS_PATH"] !== undefined;
const chromium = process.platform === "win32" && process.env["PLAYWRIGHT_BROWSERS_PATH"] === undefined ? { channel: "msedge" } : {};

/**
 * Browser journeys over a fresh build in `.build/`. Windows uses its installed Edge, so nothing is
 * downloaded there, and CI runs only the journeys marked @smoke on it.
 */
export default defineConfig({
  testDir: "journeys",
  outputDir: "../test-results",
  forbidOnly: process.env["CI"] !== undefined,
  // Hosted Windows runners sometimes stall all workers for 40–60 seconds about ten minutes into a job.
  // Give setup time to recover. The list reporter still reports a test that needed the retry as flaky.
  ...(process.platform === "win32" && process.env["CI"] !== undefined ? { timeout: 90_000, retries: 1 } : {}),
  fullyParallel: true,
  reporter: "list",
  // CI merges the reports of its jobs into one. The tag keeps one system's run of a journey apart from
  // another's, so only a test that passed on a retry in the same job is marked flaky.
  ...(process.env["RUNNER_OS"] === undefined ? {} : { tag: `@${process.env["RUNNER_OS"]}` }),
  projects: [
    { name: "phone", testIgnore: PROCESSES, use: { ...chromium, viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "desktop", testIgnore: PROCESSES, use: { ...chromium, viewport: { width: 1440, height: 900 } } },
    ...(hasFirefox ? [{ name: "firefox", testMatch: SIGN_IN, use: { browserName: "firefox" as const } }] : []),
    // No browser: the built command and server as processes.
    { name: "processes", testMatch: PROCESSES },
  ],
});
