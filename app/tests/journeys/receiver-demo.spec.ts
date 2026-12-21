import assert from "node:assert/strict";

import { expect, test } from "@playwright/test";

import { createDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/index.ts";
import { WORKSPACE_PATH, workspaceView } from "../../shared/receiver-workspace.ts";
import { BUILD } from "./built-server.ts";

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
