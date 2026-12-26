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

test("an unreadable record is said above the timeline", async ({ page, demo }, { project }) => {
  test.skip(project.name !== "desktop", "The Hub opens on desktop widths.");
  await page.goto(`/hub?project=${harbor}`);
  const hub = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(hub && isHubSection(hub) && hub.data.status === "available" && hub.data.activity);
  demo.data.sections.set({ name: `hub:${harbor}`, data: { ...hub.data, activity: { ...hub.data.activity, partial: true } } });
  await expect(page.getByRole("heading", { level: 3, name: "Some activity could not be read" })).toBeVisible();
  await expectSound(page, "hub with activity that could not all be read");
});

test("recent activity shares the timeline, and the filter in the address shows one type", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Hub opens on desktop widths.");
  await page.goto(`/hub?project=${harbor}`);
  const filter = page.getByRole("navigation", { name: "Filter by type" });
  const rows = page.locator("[data-activity]");
  await expect(filter.getByRole("link", { name: "All 13" })).toHaveAttribute("aria-current", "true");
  await expect(rows).toHaveCount(4);
  await expect(page.locator("[data-plan]")).toHaveCount(7);
  await expect(rows.filter({ hasText: "Look into slow cold starts" })).toContainText("No plan recorded");
  await expect(rows.filter({ hasText: "Draft the offline mode plan" })).toContainText("Plan not found: offline-mode");
  await expect(page.getByRole("region", { name: "Start date unknown" })).toContainText("Tidy the release notes");
  await expect(page.getByText(/older activity may be missing/)).toBeVisible();

  await filter.getByRole("link", { name: "Recent activity 4" }).click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&type=activity`);
  await expect(page.locator("[data-plan]")).toHaveCount(0);
  await expect(rows).toHaveCount(4);

  await filter.getByRole("link", { name: "Plans 7" }).click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&type=plan`);
  await expect(rows).toHaveCount(0);
  await expect(page.locator("[data-plan]")).toHaveCount(7);

  // A plan opens into its waves and closes again without losing the filter.
  const open = page.getByRole("link", { name: "Legacy polling sync" });
  await open.click();
  await expect(open).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(`/hub?project=${harbor}&plan=legacy-sync.md&type=plan`);
  await open.click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&type=plan`);

  await page.goBack();
  await expect(rows).toHaveCount(4);
  await filter.getByRole("link", { name: "All 13" }).click();
  await expect(page).toHaveURL(`/hub?project=${harbor}`);

  for (const width of [728, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expectSound(page, `hub activity at ${String(width)}px`);
    await testInfo.attach(`hub-activity-${String(width)}.png`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  }
});
