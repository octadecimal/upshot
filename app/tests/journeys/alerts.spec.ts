import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

import { chromium, expect, test } from "@playwright/test";

import { ALERT_PATH } from "../../shared/alerts.ts";
import { type ActionCopy, WORKSPACE_PATH } from "../../shared/receiver-workspace.ts";
import { BUILD, connection } from "./built-server.ts";
import { expectSound } from "./checks.ts";
import { serveBrowser } from "./demo-site.ts";
import { receiverFixture, receiverHost, receiverOrigin } from "./receiver-fixture.ts";

test("the offline worker displays only a generic alert and opens the matching private route", async () => {
  const handlers = new Map<string, (event: object) => void>();
  const visible: unknown[] = [];
  const opened: string[] = [];
  const windows: object[] = [];
  const ref = randomUUID();
  const self = {
    location: { origin: receiverOrigin },
    addEventListener: (name: string, listener: (event: object) => void) => handlers.set(name, listener),
    registration: { showNotification: (title: string, options: unknown) => { visible.push(title, options); } },
    clients: { matchAll: () => windows, openWindow: (url: string) => opened.push(url) },
  };
  runInNewContext(readFileSync(join(BUILD, "client", "sw.js"), "utf8"), { self, URL });
  const pending: Promise<unknown>[] = [];
  const waitUntil = (task: Promise<unknown>) => pending.push(task);
  handlers.get("push")?.({ data: { json: () => ({ ref, text: "secret" }) }, waitUntil });
  expect(visible).toEqual(["Upshot", { body: "Work needs your attention. Open Companion to check.", tag: ref, data: { ref } }]);
  const tap = () => handlers.get("notificationclick")?.({ notification: { data: { ref }, close: () => undefined }, waitUntil });
  tap();
  await Promise.all(pending);
  const target = receiverOrigin + "/companion/needs-you?alert=" + ref;
  expect(opened).toEqual([target]);
  const focus = () => { opened.push("focus"); return Promise.resolve(); };
  windows.push({ url: receiverOrigin + "/companion", focus,
    navigate: (url: string) => { opened.push(url); return Promise.resolve({ focus }); } });
  tap();
  await Promise.all(pending);
  expect(opened).toEqual([target, target, "focus"]);
  windows[0] = { url: receiverOrigin + "/companion", focus, navigate: () => Promise.reject(new Error("closed")) };
  tap();
  await Promise.all(pending);
  expect(opened).toEqual([target, target, "focus", target]);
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
            options: { applicationServerKey: new Uint8Array([1, 2]).buffer },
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
            subscribe: () => {
              if (sessionStorage.getItem("subscribed")) throw new DOMException("Wrong key", "InvalidStateError");
              sessionStorage.setItem("subscribed", "yes");
              return Promise.resolve(fake);
            },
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
        await page.evaluate(() => { sessionStorage.removeItem("decision"); sessionStorage.setItem("subscribed", "old"); });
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
        const row: ActionCopy = {
          id: randomUUID(), project: "c".repeat(64), revision: 1, state: "open", text: "Check the fixture",
          legacyId: "d".repeat(64), source: "Source", replyIn: "chat", askedAt: Date.now(), confirmedUntil: 0,
          expiresAt: Date.now() + 3600000, request: { actor: "member", kind: "test", blocks: true, revision: "sha1",
            reason: "Test the change", unlocks: "Next step", slices: [] },
        };
        let loading = true;
        await page.route(receiverOrigin + WORKSPACE_PATH, route => route.fulfill({ json: { now: Date.now(), ...(!loading && { actions: [row] }),
          availability: { plans: "off", questions: "last-known", quota: "off" }, snapshots: [] } }));
        let unavailable = true;
        await page.route(receiverOrigin + ALERT_PATH, route => unavailable ? route.abort() : route.fulfill({ json: {
          id: row.id, project: row.project, revision: row.revision,
          state: row.state !== "open" ? "resolved" : row.confirmedUntil ? "open" : "stale",
        } }));
        await page.goto(receiverOrigin + "/companion/needs-you?alert=" + randomUUID());
        await expect(page.getByText(/Could not check this alert/)).toBeVisible();
        unavailable = false;
        const poll = { timeout: 15000 };
        await expect(page.getByText("Checking this alert…")).toBeVisible(poll);
        loading = false;
        await expect(page.getByText(/Open at last report · Check the fixture/)).toBeVisible(poll);
        row.revision++;
        row.text = "Edited fixture";
        row.confirmedUntil = Date.now() + 60000;
        await expect(page.getByText(/Blocked on you · Edited fixture/)).toBeVisible(poll);
        row.state = "answered";
        await expect(page.getByText("This request has been resolved.")).toBeVisible(poll);
        await page.unroute(receiverOrigin + ALERT_PATH);
        await page.goto(address);
        await enable.click();
        await expect(page.getByText("Quiet hours · Off")).toBeVisible();
        await page.goto(receiverOrigin + "/plans");
        await connection(page).click();
        await page.route(receiverOrigin + "/api/sign-out", route => route.abort());
        await page.getByRole("button", { name: "Sign out" }).click();
        await expect.poll(() => page.evaluate(() => sessionStorage.getItem("subscribed"))).toBeNull();
      } finally { await browser.close(); }
    });
  } finally {
    await receiver.close();
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
});
