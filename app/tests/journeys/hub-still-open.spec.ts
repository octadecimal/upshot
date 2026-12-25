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

test("Still open narrows the Hub to plans with work left, held in the address @smoke", async ({ page, demo }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Hub opens on desktop widths.");
  await page.goto(`/hub?project=${harbor}`);
  const choice = page.getByRole("navigation", { name: "Narrow the Hub" }).getByRole("link");
  const rows = page.locator("[data-plan]");
  const names = async () => Promise.all((await rows.all()).map((row) => row.getAttribute("data-plan")));

  // Off at first.
  await expect(choice).toHaveText("4 plans still open");
  await expect(choice).not.toHaveAttribute("aria-current");
  await expect(rows).toHaveCount(7);
  const everything = await names();

  await choice.press("Enter");
  await expect(page).toHaveURL(`/hub?project=${harbor}&still=open`);
  await expect(choice).toHaveAttribute("aria-current", "true");
  await expect(page.getByText("3 plans are hidden: they have nothing still open, or were replaced.")).toBeVisible();
  const hidden = ["empty-backlog.md", "legacy-sync.md", "initial-release.md"];
  // The same order, and the undated plan stays in its own group.
  await expect.poll(names).toEqual(everything.filter((name) => !hidden.includes(name ?? "")));
  await expect(page.getByRole("region", { name: "Start date unknown" })).toContainText("Early architecture notes");
  // The header still counts the whole project.
  await expect(page.getByText(/7 plans · at least 11 slices still open/)).toBeVisible();

  for (const width of [728, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expectSound(page, `hub still open at ${String(width)}px (dark)`);
    await testInfo.attach(`hub-still-open-${String(width)}.png`, { body: await page.screenshot(), contentType: "image/png" });
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 728, height: 900 });
  await expectSound(page, "hub still open at 728px (light)");

  // A reload and Back keep the choice, and Show everything clears it.
  await page.reload();
  await expect(rows).toHaveCount(4);
  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(page).toHaveURL(`/hub?project=${harbor}`);
  await expect(rows).toHaveCount(7);
  await page.goBack();
  await expect(rows).toHaveCount(4);

  // Nothing left to show.
  const section = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(section && isHubSection(section) && section.data.status === "available");
  const hub = section.data;
  demo.data.sections.set({
    name: `hub:${harbor}`,
    data: { ...hub, slices: hub.slices.map((slice) => ({ ...slice, state: "merged" })), plans: hub.plans.map((plan) => ({ ...plan, unreadableSlices: 0 })) },
  });
  await expect(page.getByRole("heading", { name: "Nothing still open" })).toBeVisible();
  await expect(page.getByText("7 plans are hidden: they have nothing still open, or were replaced.")).toBeVisible();
  await expect(rows).toHaveCount(0);

  // A plan whose readable slices are all done, with one that could not be read, stays but is not counted as certain.
  demo.data.sections.set({
    name: `hub:${harbor}`,
    data: { ...hub, slices: hub.slices.map((slice) => ({ ...slice, state: "merged" })), plans: hub.plans.map((plan) => ({ ...plan, unreadableSlices: plan.name === "broken-slice.md" ? 1 : 0 })) },
  });
  await expect(choice).toHaveText("at least 0 plans still open");
  await expect(rows).toHaveCount(1);
});

test("Still open hides recent activity, keeps the type filter for later, and keeps waves and reach", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Hub opens on desktop widths.");
  await page.goto(`/hub?project=${harbor}&type=activity`);
  const choice = page.getByRole("navigation", { name: "Narrow the Hub" }).getByRole("link");
  const filter = page.getByRole("navigation", { name: "Filter by type" });
  const plans = page.locator("[data-plan]");
  const activity = page.locator("[data-activity]");
  const reach = page.locator('[data-plan="platform-migration.md"] summary');
  await expect(activity).toHaveCount(4);
  await expect(plans).toHaveCount(0);

  // On, plans alone are shown, though the address still names activity.
  await choice.click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&type=activity&still=open`);
  await expect(plans).toHaveCount(4);
  await expect(activity).toHaveCount(0);
  await expect(filter).toHaveCount(0);
  await expect(page.getByText(/older activity may be missing/)).toHaveCount(0);
  await expect(page.getByText("4 recent activity items are hidden too.")).toBeVisible();

  // Off again, the type filter is as it was.
  await choice.click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&type=activity`);
  await expect(activity).toHaveCount(4);

  // Opening and closing a plan keeps the choice, and its reach is still said.
  await page.goto(`/hub?project=${harbor}`);
  const said = await page.locator('[data-plan="platform-migration.md"] summary').innerText();
  await choice.click();
  await expect(reach).toHaveText(said);
  const open = page.locator('[data-plan="platform-migration.md"]').getByRole("link", { name: /^Platform migration/ });
  await open.click();
  await expect(open).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(`/hub?project=${harbor}&plan=platform-migration.md&still=open`);
  await expect(page.locator('[data-plan="platform-migration.md"]').getByText("Wave 1")).toBeVisible();
  await expectSound(page, "hub still open with a plan in waves");
  await open.click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&still=open`);
  await expect(plans).toHaveCount(4);

  // A plan that the choice hides does not count as open: Back from a visible one keeps the choice and the Hub.
  await choice.click();
  await page.getByRole("link", { name: "Legacy polling sync" }).click();
  await choice.click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&plan=legacy-sync.md&still=open`);
  await open.click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&plan=platform-migration.md&still=open`);
  await page.goBack();
  await expect(page).toHaveURL(`/hub?project=${harbor}&plan=legacy-sync.md&still=open`);
  await expect(plans).toHaveCount(4);

  // Show everything brings back the whole timeline.
  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(page).toHaveURL(`/hub?project=${harbor}&plan=legacy-sync.md`);
  await expect(plans).toHaveCount(7);
  await expect(activity).toHaveCount(4);
});
