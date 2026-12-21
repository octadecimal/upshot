import assert from "node:assert/strict";

import { expect, test } from "@playwright/test";

import { createDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/index.ts";
import { WORKSPACE_PATH, workspaceView } from "../../shared/receiver-workspace.ts";
import { BUILD } from "./built-server.ts";

test("receiver Timeline shows concurrent reports and keeps the local Timeline link", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    await page.goto(listener.address + "/demo");
    await expect(page).toHaveURL(listener.address + "/plans");
    await page.getByRole("link", { name: "Timeline", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Timeline history is unavailable" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open on this PC" })).toHaveAttribute("href", "/open-on-pc");
    const reports = page.getByRole("region", { name: "Reported work" });
    const desktop = reports.getByRole("button", { name: /offline-maps\/4.*Desktop/ });
    const laptop = reports.getByRole("button", { name: /offline-maps\/4.*Laptop/ });
    await expect(desktop).toBeVisible();
    await expect(laptop).toBeVisible();
    await desktop.click();
    await expect(page.getByRole("complementary", { name: "Inspector" })).toContainText("Desktop");
    await page.getByRole("button", { name: "2 hours", exact: true }).click();
    await expect(page.getByRole("button", { name: "2 hours", exact: true })).toHaveAttribute("aria-pressed", "true");
    const address = new URL(page.url());
    address.searchParams.set("item", "task:expired");
    await page.goto(address.href);
    await expect(page).not.toHaveURL(/[?&]item=/);
    await expect(page.getByRole("complementary", { name: "Inspector" })).toHaveCount(0);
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
