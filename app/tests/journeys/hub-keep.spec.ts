import { expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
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
test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "The Hub opens on desktop widths."); });

const harbor = idOf(0xa4);
const activityOf = (page: Page, title: string) => page.locator("[data-activity]").filter({ hasText: title });
const oneOffOf = (page: Page, title: string) => page.locator("[data-oneoff]").filter({ hasText: title });
const threadOf = (page: Page, title: string) => page.locator("[data-thread]").filter({ hasText: title });
const filterOf = (page: Page) => page.getByRole("navigation", { name: "Filter by type" });
const menuOf = async (page: Page, title: string) => {
  await page.getByRole("button", { name: `Choices for ${title}` }).click();
  return page.getByRole("group", { name: `Choices for ${title}` });
};

const KEPT = "Kept. It stays here when its session record is gone.";

test("keeps recent activity, undoes it and goes back @smoke", async ({ page }, testInfo) => {
  await page.goto(`/hub?project=${harbor}`);
  const filter = filterOf(page);
  await expect(filter.getByRole("link", { name: "One-offs 2" })).toBeVisible();
  await expect(filter.getByRole("link", { name: "All 13" })).toBeVisible();
  await expect(page.getByText("Keep an item to make it stay.")).toBeVisible();
  await expect(oneOffOf(page, "Sketch a quieter status page").getByRole("link", { name: /^Open in T3 Code/ })).toHaveAttribute("href", /^https:\/\/app\.t3\.codes\//);
  await expect(oneOffOf(page, "Measure cache warm-up").getByRole("link")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Start date unknown" })).toContainText("Sketch a quieter status page");

  const cold = "Look into slow cold starts";
  await activityOf(page, cold).getByRole("button", { name: `Keep ${cold} as a one-off` }).click();
  await expect(oneOffOf(page, cold)).toContainText(KEPT);
  await expect(oneOffOf(page, cold).getByRole("button", { name: `Undo for ${cold}` })).toBeFocused();
  await expect(activityOf(page, cold)).toHaveCount(0);
  await expect(filter.getByRole("link", { name: "One-offs 3" })).toBeVisible();
  await expect(filter.getByRole("link", { name: "All 13" })).toBeVisible();

  await oneOffOf(page, cold).getByRole("button", { name: `Undo for ${cold}` }).click();
  await expect(activityOf(page, cold)).toBeVisible();
  await expect(activityOf(page, cold).locator("[data-hub-stop]")).toBeFocused();
  await expect(oneOffOf(page, cold)).toHaveCount(0);

  // The menu keeps too, and takes the keyboard: arrows move in it, Escape closes it, and its letter keys do nothing.
  const menu = await menuOf(page, cold);
  await expect(menu.getByRole("button", { name: "Keep as one-off" })).toBeFocused();
  await page.keyboard.press("j");
  await expect(menu.getByRole("button", { name: "Keep as one-off" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await (await menuOf(page, cold)).getByRole("button", { name: "Keep as one-off" }).click();
  await expect(oneOffOf(page, cold)).toContainText(KEPT);
  await expectSound(page, "hub with a kept item");
  // The mockup's widths, to compare the two.
  for (const width of [390, 728, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await testInfo.attach(`hub-keep-${String(width)}.png`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  }

  // It is kept on the PC, and the line about the choice goes with the view.
  await page.reload();
  await expect(oneOffOf(page, cold)).toBeVisible();
  await expect(oneOffOf(page, cold)).not.toContainText(KEPT);

  await (await menuOf(page, cold)).getByRole("button", { name: "Back to recent activity" }).click();
  await expect(activityOf(page, cold)).toContainText("Back in recent activity. It goes when its session record goes.");
  await activityOf(page, cold).getByRole("button", { name: `Undo for ${cold}` }).click();
  await expect(oneOffOf(page, cold)).toBeVisible();
});

test("a row that leaves the chosen filter stays until the view changes", async ({ page }) => {
  await page.goto(`/hub?project=${harbor}&type=activity`);
  const title = "Tidy the release notes";
  await activityOf(page, title).getByRole("button", { name: `Keep ${title} as a one-off` }).click();
  await expect(oneOffOf(page, title)).toContainText(KEPT);
  await expect(page.locator("[data-oneoff]")).toHaveCount(1);

  await filterOf(page).getByRole("link", { name: /^One-offs/ }).click();
  await expect(page.locator("[data-oneoff]")).toHaveCount(3);
  await expect(page.locator("[data-activity]")).toHaveCount(0);
  await expect(page.locator("[data-plan]")).toHaveCount(0);
  await (await menuOf(page, title)).getByRole("button", { name: "Back to recent activity" }).click();
  await expect(activityOf(page, title)).toContainText("Back in recent activity.");

  await filterOf(page).getByRole("link", { name: /^All/ }).click();
  await filterOf(page).getByRole("link", { name: /^One-offs/ }).click();
  await expect(page.locator("[data-oneoff]")).toHaveCount(2);
  await expect(page.locator("[data-activity]")).toHaveCount(0);

  await page.goto(`/hub?project=${harbor}&still=open`);
  await expect(page.locator("[data-oneoff]")).toHaveCount(0);
  await expect(page.getByText(/2 one-offs and 4 recent activity items are hidden too/)).toBeVisible();
});

test("removes a one-off without a session record only after asking", async ({ page }) => {
  await page.goto(`/hub?project=${harbor}&type=oneoff`);
  const title = "Measure cache warm-up on a cold disk";
  const menu = await menuOf(page, title);
  await expect(menu.getByRole("button")).toHaveText(["Remove…"]);
  await menu.getByRole("button", { name: "Remove…" }).click();
  const dialog = page.getByRole("dialog", { name: "Remove this one-off?" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(oneOffOf(page, title)).toBeVisible();
  await (await menuOf(page, title)).getByRole("button", { name: "Remove…" }).click();
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(oneOffOf(page, title)).toHaveCount(0);
  await expect(oneOffOf(page, "Sketch a quieter status page").locator("[data-hub-stop]")).toBeFocused();

  await (await menuOf(page, "Sketch a quieter status page")).getByRole("button", { name: "Remove…" }).click();
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No one-offs yet" })).toBeVisible();
});

test("a choice that was not saved says so, and Try again saves it", async ({ page, problems }) => {
  await page.goto(`/hub?project=${harbor}`);
  const title = "Tidy the release notes";
  await page.route("**/api/hub-items/keep", (route) => route.abort());
  await activityOf(page, title).getByRole("button", { name: `Keep ${title} as a one-off` }).click();
  await expect(activityOf(page, title)).toContainText("Not saved. Your PC did not answer.");
  await expect(activityOf(page, title).getByRole("button", { name: "Try again" })).toBeFocused();
  await page.unroute("**/api/hub-items/keep");
  // The browser reports the request that this test dropped.
  problems.length = 0;
  await activityOf(page, title).getByRole("button", { name: "Try again" }).click();
  await expect(oneOffOf(page, title)).toContainText(KEPT);
});

test("a thread's row keeps the activity that it stands for, and shows it under One-offs", async ({ page }) => {
  await page.goto(`/hub?project=${harbor}`);
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn on T3 actions" }).click();
  const thread = "The Hub shows the wrong start date";
  const cold = "Look into slow cold starts";
  await expect(threadOf(page, thread)).toBeVisible();
  await expect(activityOf(page, cold)).toHaveCount(0);
  // A thread that stands for nothing has no menu.
  await expect(page.getByRole("button", { name: "Choices for Clear out old preview folders" })).toHaveCount(0);

  await (await menuOf(page, thread)).getByRole("button", { name: "Keep as one-off" }).click();
  await expect(threadOf(page, thread)).toContainText(KEPT);
  await expect(oneOffOf(page, cold)).toHaveCount(0);
  await expect(filterOf(page).getByRole("link", { name: "One-offs 3" })).toBeVisible();

  // The next read of T3's list gives the item its address.
  await page.goto(`/hub?project=${harbor}&type=oneoff`);
  await expect(oneOffOf(page, cold).getByRole("link", { name: /^Open in T3 Code/ })).toBeVisible();

  await filterOf(page).getByRole("link", { name: /^All/ }).click();
  await (await menuOf(page, thread)).getByRole("button", { name: "Back to recent activity" }).click();
  await expect(threadOf(page, thread)).toContainText("Back in recent activity.");
  await expect(filterOf(page).getByRole("link", { name: "One-offs 2" })).toBeVisible();
  await expectSound(page, "hub with a thread's menu");

  // With the switch off again, the one-offs and the activity stand in rows of their own.
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn off" }).click();
  await expect(activityOf(page, cold)).toBeVisible();
});
