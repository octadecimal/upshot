import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

import { chromium, expect, test } from "@playwright/test";

import { ALERT_PATH } from "../../shared/alerts.ts";
import { BUILD } from "./built-server.ts";
import { expectSound } from "./checks.ts";
import { serveBrowser } from "./demo-site.ts";
import { receiverFixture, receiverHost, receiverOrigin } from "./receiver-fixture.ts";

test("the offline worker displays only a generic alert and opens the matching private route", async () => {
  const handlers = new Map<string, (event: object) => void>();
  const visible: unknown[] = [];
  const opened: string[] = [];
  const ref = randomUUID();
  const self = {
    location: { origin: receiverOrigin },
    addEventListener: (name: string, listener: (event: object) => void) => handlers.set(name, listener),
    registration: { showNotification: (title: string, options: unknown) => { visible.push(title, options); } },
    clients: { matchAll: () => [], openWindow: (url: string) => opened.push(url) },
  };
  runInNewContext(readFileSync(join(BUILD, "client", "sw.js"), "utf8"), { self, URL });
  const pending: Promise<unknown>[] = [];
  const waitUntil = (task: Promise<unknown>) => pending.push(task);
  handlers.get("push")?.({ data: { json: () => ({ ref, text: "secret" }) }, waitUntil });
  expect(visible).toEqual(["Upshot", { body: "Work needs your attention. Open Companion to check.", tag: ref, data: { ref } }]);
  handlers.get("notificationclick")?.({ notification: { data: { ref }, close: () => undefined }, waitUntil });
  await Promise.all(pending);
  expect(opened).toEqual([receiverOrigin + "/companion/needs-you?alert=" + ref]);
});

test("only Enable prompts a paired browser and quiet hours are optional @smoke", async ({}, info) => {
  test.skip(info.project.name !== "phone", "Exercises phone and wide Companion together.");
  test.setTimeout(90000);
  const home = mkdtempSync(join(tmpdir(), "upshot-alerts-"));
  const receiver = await receiverFixture(home, Date.now);
  try {
    await receiver.start();
    await serveBrowser({}, async ({ args }) => {
      const edge = process.platform === "win32" && process.env["PLAYWRIGHT_BROWSERS_PATH"] === undefined;
      const browser = await chromium.launch({ ...(edge ? { channel: "msedge" } : {}), args: [
        ...args, "--host-resolver-rules=MAP " + receiverHost + " 127.0.0.1:" + String(receiver.browserPort),
      ] });
      try {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const page = await context.newPage();
        await page.addInitScript(`(() => {
          const fake = {
            toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/fixture", expirationTime: null,
              keys: { auth: "A".repeat(22), p256dh: "B" + "A".repeat(86) } }),
            unsubscribe: () => { sessionStorage.removeItem("subscribed"); return Promise.resolve(true); },
          };
          Object.defineProperty(window, "Notification", { value: {
            get permission() { return sessionStorage.getItem("decision") ?? "default"; },
            requestPermission() {
              const count = Number(sessionStorage.getItem("prompts")) + 1;
              sessionStorage.setItem("prompts", String(count));
              const choice = count === 1 ? "denied" : "granted";
              sessionStorage.setItem("decision", choice);
              return Promise.resolve(choice);
            },
          } });
          Object.defineProperty(ServiceWorkerRegistration.prototype, "pushManager", { get: () => ({
            subscribe: () => { sessionStorage.setItem("subscribed", "yes"); return Promise.resolve(fake); },
            getSubscription: () => Promise.resolve(sessionStorage.getItem("subscribed") ? fake : null),
          }) });
        })();`);
        const { code } = await receiver.command({ action: "viewer-code" });
        assert.ok(code);
        const address = receiverOrigin + "/companion/receiver";
        await page.goto(address);
        await page.getByLabel("Name for this browser").fill("Phone");
        await page.getByLabel("Pairing code").fill(code);
        await page.getByRole("button", { name: "Pair", exact: true }).click();
        await page.getByRole("heading", { name: "Receiver", exact: true }).waitFor();
        await page.evaluate("navigator.serviceWorker.ready.then(() => undefined)");
        const prompts = () => page.evaluate(() => Number(sessionStorage.getItem("prompts")));
        const enable = page.getByRole("button", { name: "Enable alerts" });
        await expect(page.getByText(/external push service/)).toBeVisible();
        expect(await prompts()).toBe(0);
        await enable.click();
        await expect(page.getByText(/Notifications are blocked/)).toBeVisible();
        await page.reload();
        await expect(page.getByText(/Notifications are blocked/)).toBeVisible();
        expect(await prompts()).toBe(1);
        await page.evaluate(() => { sessionStorage.removeItem("decision"); });
        await page.reload();
        await enable.click();
        await expect(page.getByText("Quiet hours · Off")).toBeVisible();
        await page.getByText("Quiet hours · Off").click();
        await page.getByLabel("Time zone").selectOption("America/Los_Angeles");
        await page.getByRole("button", { name: "Save quiet hours" }).click();
        await expect(page.getByText("Quiet hours · On")).toBeVisible();
        await page.reload();
        await expect(page.getByLabel("Time zone")).toHaveValue("America/Los_Angeles");
        for (const width of [360, 390, 430, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          const panel = page.getByRole("region", { name: "Blocker alerts" });
          await expect(panel).toBeVisible();
          expect(await page.evaluate(`(() => {
            const panel = document.querySelector('[aria-label="Blocker alerts"]');
            return panel.scrollWidth <= panel.clientWidth;
          })()`)).toBe(true);
          if (width === 360 || width === 1440) await expectSound(page, "Alert settings");
          if (process.env["UPSHOT_ALERT_CAPTURES"]) await panel.screenshot({ path: info.outputPath(String(width) + ".png") });
        }
        await page.getByRole("button", { name: "Disable alerts" }).click();
        await expect(enable).toBeVisible();
        expect(await prompts()).toBe(2);
        await page.goto(receiverOrigin + "/companion/needs-you?alert=" + randomUUID());
        await expect(page.getByText("This request is unavailable.")).toBeVisible();
        await page.route(receiverOrigin + ALERT_PATH, route => route.fulfill({ json: {
          id: randomUUID(), project: "c".repeat(64), revision: 1, state: "resolved",
        } }));
        await page.goto(receiverOrigin + "/companion/needs-you?alert=" + randomUUID());
        await expect(page.getByText("This request has been resolved.")).toBeVisible();
      } finally { await browser.close(); }
    });
  } finally {
    await receiver.close();
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
});
