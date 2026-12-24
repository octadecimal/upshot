import assert from "node:assert/strict";
import { expect, mergeTests } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { isHubSection } from "../../shared/sections.ts";
import { opened } from "./built-server.ts";
import { expectSound, test as checked } from "./checks.ts";
import { serveBrowser, test as served } from "./demo-site.ts";

const test = mergeTests(served, checked).extend({
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});
test.use({ launchOptions: serveBrowser, scenario: "combined" });

const harbor = idOf(0xa4);
const HUB = `/hub?project=${harbor}`;

test("the Hub colors by area when asked, remembers it, and names what a plan follows", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Hub opens on desktop widths.");
  await page.setViewportSize({ width: 728, height: 900 });
  await page.goto(HUB);
  const row = (name: string) => page.locator(`[data-plan="${name}"]`);
  const choice = page.getByRole("group", { name: "Color by" });
  await expect(choice.getByRole("button", { name: "Type" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-area]")).toHaveCount(0);
  await testInfo.attach("hub-color-by-type", { body: await page.screenshot(), contentType: "image/png" });

  await choice.getByRole("button", { name: "Area" }).click();
  await expect(row("platform-migration.md").locator("[data-area]")).toHaveText("Platform");
  await expect(row("legacy-sync.md").locator("[data-area]")).toHaveText("Sync");
  await expect(row("empty-backlog.md").locator("[data-area]")).toHaveText("No area");
  await testInfo.attach("hub-color-by-area", { body: await page.screenshot(), contentType: "image/png" });
  await expectSound(page, "hub areas at 728px");

  await page.reload();
  await opened(page);
  await expect(choice.getByRole("button", { name: "Area" })).toHaveAttribute("aria-pressed", "true");

  // The followed plan is still open, and reads as ancestry, not as replaced.
  await row("platform-migration.md").getByRole("link", { name: /^Platform migration/ }).first().click();
  const ancestry = row("platform-migration.md").getByRole("region", { name: "Ancestry" });
  await expect(ancestry).toContainText("Follows Initial project setup and baseline checks");
  await expect(ancestry).toContainText("Followed by Telemetry export pipeline");
  await expect(row("platform-migration.md").locator("[data-replacement]")).toHaveCount(0);
  await expect(row("platform-migration.md")).toContainText("No replacement recorded");
  await testInfo.attach("hub-ancestry", { body: await page.screenshot(), contentType: "image/png" });
  await expectSound(page, "hub ancestry at 728px");

  await choice.getByRole("button", { name: "Type" }).click();
  await expect(page.locator("[data-area]")).toHaveCount(0);
});

test("a project without areas has no color choice, whatever the browser remembers", async ({ page, demo }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Hub opens on desktop widths.");
  const section = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(section && isHubSection(section) && section.data.status === "available");
  const hub = { ...section.data };
  delete hub.areas;
  demo.data.sections.set({ name: `hub:${harbor}`, data: hub });
  await page.evaluate(() => { localStorage.setItem("upshot:hub-color", "area"); });
  await page.goto(HUB);
  await expect(page.locator('[data-plan="platform-migration.md"]')).toBeVisible();
  await expect(page.getByRole("group", { name: "Color by" })).toHaveCount(0);
  await expect(page.locator("[data-area]")).toHaveCount(0);
});
