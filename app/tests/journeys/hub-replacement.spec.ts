import assert from "node:assert/strict";
import { expect, mergeTests } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import type { HubPlan, HubReplacement } from "../../shared/hub.ts";
import { isHubSection } from "../../shared/sections.ts";
import { planNamed, slice } from "../unit/plans-fixture.ts";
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

test("the Hub shows what was replaced, never built and unclear, and where the work went", async ({ page, demo }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Hub opens on desktop widths.");
  const section = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(section && isHubSection(section) && section.data.status === "available");
  const hub = section.data;
  const dropped: HubPlan = { ...planNamed("old-import.md", "Old importer"), state: "superseded", firstSeenAt: "2026-12-23T13:00:00.000Z", unreadableSlices: 0 };
  const moved: HubReplacement = {
    slice: "old-import/1",
    text: "[Import](platform-migration.md#slice-8)",
    targets: [{ plan: "platform-migration.md", slice: "platform-migration/8" }],
  };
  demo.data.sections.set({
    name: `hub:${harbor}`,
    data: {
      ...hub,
      plans: [dropped, ...hub.plans],
      slices: [...hub.slices, slice("old-import/1", "superseded", []), slice("old-import/2", "not kept", [])],
      replacements: [...hub.replacements ?? [], moved],
    },
  });

  await page.setViewportSize({ width: 728, height: 900 });
  await page.goto(HUB);
  const row = (name: string) => page.locator(`[data-plan="${name}"]`);
  const marks = (name: string) => page.locator(`[data-replacement="${name}"]`);
  await expect(marks("old-import.md")).toContainText(/Replaced\s*Nothing built\s*1 of 2 slices replaced\s*by Platform migration/);
  await expect(marks("legacy-sync.md")).toContainText("1 of 6 slices replaced");
  await expect(marks("legacy-sync.md")).toContainText("Replacement unclear");
  // A plan without a statement carries no mark on its row.
  await expect(marks("initial-release.md")).toHaveCount(0);
  // The header's own line is shown first, and the plan that only a slice names beside it.
  await expect(marks("legacy-sync.md")).toContainText(/by Platform migration.*slices also name Incremental cache warming/);
  await expect(marks("contradiction.md")).toContainText("Retired");
  await expect(marks("contradiction.md")).toContainText("The export was removed when telemetry was dropped.");
  await expect(row("platform-migration.md")).toContainText("Affects Workspaces, Storage");
  await expect(row("initial-release.md")).toContainText("Affected areas not recorded");
  await testInfo.attach("hub-replacement-rows", { body: await page.screenshot(), contentType: "image/png" });

  await row("legacy-sync.md").getByRole("link", { name: "Legacy polling sync" }).click();
  const details = row("legacy-sync.md").getByRole("region", { name: "Replacement" });
  await expect(details).toContainText("Replaced · 1 of 6 slices replaced");
  await expect(details).toContainText("This plan names Platform migration");
  await expect(details).toContainText("Its slices also name Incremental cache warming");
  await expect(details).toContainText("Replacement unclear for slice 6, written as");
  await expect(details).toContainText("the later merge design");
  await expect(details.getByRole("link", { name: /Background prefetcher/ })).toHaveAttribute("href", /slice=broken-slice(\/|%2F)2/);
  await expect(page.locator('[data-slice="legacy-sync/4"]')).toContainText("Replaced by broken-slice/2");
  await expect(page.locator('[data-slice="legacy-sync/6"]')).toContainText("Replacement unclear: the later merge design");
  await expectSound(page, "hub replacement at 728px");
  await testInfo.attach("hub-replacement-open", { body: await row("legacy-sync.md").screenshot(), contentType: "image/png" });

  await page.goto(`${HUB}&plan=initial-release.md`);
  await expect(row("initial-release.md").getByRole("region", { name: "Replacement" })).toHaveText("No replacement recorded");
});
