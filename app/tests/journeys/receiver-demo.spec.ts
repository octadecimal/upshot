import assert from "node:assert/strict";

import { expect, test } from "@playwright/test";

import { createDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/index.ts";
import { WORKSPACE_PATH, workspaceView } from "../../shared/receiver-workspace.ts";
import { HISTORY_PATH, historyCopy, historyIndex } from "../../shared/timeline-history.ts";
import { BUILD } from "./built-server.ts";

test("Retriever settings keeps viewer access and the Timeline address @smoke", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    const requests: string[] = [];
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/")) requests.push(`${request.method()} ${url.origin}${url.pathname}`);
    });
    await page.goto(listener.address + "/demo");
    await expect(page).toHaveURL(listener.address + "/plans");
    await page.getByRole("link", { name: "Timeline", exact: true }).click();
    await expect(page.getByRole("main").getByRole("heading", { name: "Timeline", level: 1 })).toBeAttached();
    await expect(page.getByRole("main").getByRole("heading", { name: "Atlas", exact: true })).toBeVisible();
    const address = page.url();
    const retriever = page.getByRole("link", { name: "Retriever module settings" });
    await expect(retriever).toHaveAccessibleDescription("Connected");
    await retriever.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/settings\?section=machines$/);
    await expect(page.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Reporting sources" })).toContainText("Desktop");
    await expect(page.getByRole("region", { name: "Sharing on this device" })).toContainText("approved work");
    await expect(page.getByRole("link", { name: "Companion" })).toHaveCount(0);
    await page.getByRole("link", { name: "Back to Timeline" }).click();
    await expect(page).toHaveURL(address);
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
    const directReadsFrom = requests.length;
    for (const section of ["devices", "routing", "machines"]) {
      await page.goto(listener.address + "/settings?section=" + section);
      await expect(page).toHaveURL(listener.address + "/settings?section=" + section);
      await expect(page.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Settings" }).getByRole("link")).toHaveCount(1);
      await expect(page.getByRole("switch", { includeHidden: true })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Paired viewers", includeHidden: true })).toHaveCount(0);
    }
    const viewerReads = [
      `POST ${listener.address}/api/proof`, `POST ${listener.address}/api/sign-in`,
      `GET ${listener.address}/api/events`, `GET ${listener.address}${WORKSPACE_PATH}`,
    ];
    const timelineReads = [`GET ${listener.address}${HISTORY_PATH}`, `POST ${listener.address}${HISTORY_PATH}`];
    expect(requests).toContain(`GET ${listener.address}/api/events`);
    expect(requests.filter(request => ![...viewerReads, ...timelineReads].includes(request))).toEqual([]);
    expect(requests.slice(directReadsFrom).filter(request => !viewerReads.includes(request))).toEqual([]);
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("changing projects from a receiver slice returns to a useful reader view", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    await page.goto(listener.address + "/demo");
    await page.getByRole("link", { name: /offline-maps\/Aa/ }).first().click();
    await expect(page.getByRole("heading", { name: "offline-maps/Aa", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Project Atlas" }).click();
    await page.getByRole("group", { name: "Choose a project" }).getByRole("link", { name: "Mosaic" }).click();
    await expect(page).toHaveURL(/\/list\?project=/);
    await expect(page.getByRole("heading", { name: "Slice summary unavailable" })).toHaveCount(0);
    await page.getByRole("link", { name: "Quota", exact: true }).click();
    await expect(page.getByRole("button", { name: "All plans" })).toHaveCount(0);
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("receiver Timeline shows concurrent reports and keeps the local Timeline link", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    await page.goto(listener.address + "/demo");
    await expect(page).toHaveURL(listener.address + "/plans");
    const historyRequests: string[] = [];
    page.on("request", request => {
      if (request.url().endsWith(HISTORY_PATH)) historyRequests.push(request.method());
    });
    const records = page.waitForResponse(response => response.url().endsWith(HISTORY_PATH) && response.request().method() === "POST");
    await page.getByRole("link", { name: "Timeline", exact: true }).click();
    const first = await records;
    expect(first.headers()["cache-control"]).toBe("no-store");
    expect(historyCopy.parse(await first.json()).records.slices[0]?.[2]).toBe("Cache the walking route");
    await expect(page.getByRole("heading", { name: "Timeline history is unavailable" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open on this PC" })).toHaveAttribute("href", "/open-on-pc");
    const reports = page.getByRole("region", { name: "Reported work" });
    const desktop = reports.getByRole("button", { name: /offline-maps\/Aa.*Desktop/ });
    const laptop = reports.getByRole("button", { name: /offline-maps\/Aa.*Laptop/ });
    await expect(desktop).toBeVisible();
    await expect(laptop).toBeVisible();
    await desktop.click();
    const inspector = page.getByRole("complementary", { name: "Inspector" });
    await expect(inspector).toContainText("Desktop");
    await expect(inspector).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "offline-maps/Aa · Desktop" })).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(inspector).toHaveCount(0);
    await expect(desktop).toBeFocused();
    await laptop.click();
    await inspector.getByRole("button", { name: "Close" }).click();
    await expect(laptop).toBeFocused();

    const group = page.getByRole("group", { name: "Range of time" });
    const initial = group.getByRole("button", { name: "30 minutes", exact: true });
    const longer = group.getByRole("button", { name: "2 hours", exact: true });
    await expect(initial).toHaveAttribute("aria-pressed", "true");
    await expect(longer).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await longer.click();
    await page.mouse.move(0, 0);
    await expect(longer).toHaveAttribute("aria-pressed", "true");
    await expect(initial).toHaveAttribute("aria-pressed", "false");
    await expect(longer).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const refresh = await page.waitForResponse(response => response.url().endsWith(HISTORY_PATH) && response.request().method() === "GET");
    expect(historyIndex.parse(await refresh.json()).scopes).toHaveLength(1);
    expect(historyRequests).toEqual(["GET", "POST", "GET"]);
    const address = new URL(page.url());
    address.searchParams.set("plan", "color-tools");
    address.searchParams.set("item", "task:expired");
    await page.goto(address.href);
    await expect(page).not.toHaveURL(/[?&]item=/);
    await expect(desktop).toHaveCount(0);
    await expect(reports.getByRole("button", { name: /color-tools\/3.*Laptop/ })).toBeVisible();
    await expect(inspector).toHaveCount(0);
    const beforeCompanion = historyRequests.length;
    const companion = page.waitForResponse(response => response.url().endsWith(WORKSPACE_PATH) && response.ok());
    await page.goto(listener.address + "/companion");
    await companion;
    expect(historyRequests).toHaveLength(beforeCompanion);
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("the receiver demo clears its verified viewer data on connection loss @smoke", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("lost"), folder: BUILD });
  assert.ok(listener);
  try {
    const reading = page.waitForResponse(response => response.url().endsWith(WORKSPACE_PATH) && response.ok());
    await page.goto(listener.address + "/demo");
    const workspace = workspaceView.parse(await (await reading).json());
    expect(workspace.snapshots).toHaveLength(6);
    await expect(page).toHaveURL(listener.address + "/plans");
    await expect(page.getByRole("heading", { name: "Plans", exact: true }).first()).toBeVisible();
    const atlas = page.getByText("Atlas", { exact: true }).first();
    await expect(atlas).toBeVisible();
    await expect(page.getByRole("heading", { name: "Receiver unreachable" })).toBeVisible();
    await expect(atlas).toHaveCount(0);
  } finally {
    await page.close();
    await listener.stop();
  }
});
