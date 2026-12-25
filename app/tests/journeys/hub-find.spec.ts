import { expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { opened } from "./built-server.ts";
import { expectSound, test as checked } from "./checks.ts";
import { test as served } from "./demo-site.ts";

const test = mergeTests(served, checked).extend({
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});

const harbor = idOf(0xa4);

const boxIn = (page: Page) => page.getByRole("region", { name: "Start a thread" });
const fieldOf = (page: Page) => boxIn(page).getByRole("textbox");
const startOf = (page: Page, title: string) => page.locator("[data-start]").filter({ hasText: title });
const threadOf = (page: Page, title: string) => page.locator("[data-thread]").filter({ hasText: title });

async function turnOn(page: Page): Promise<void> {
  await page.goto(`/hub?project=${harbor}`);
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn on T3 actions" }).click();
  await expect(fieldOf(page)).toBeVisible();
}

async function behave(page: Page, words: string): Promise<void> {
  const choice = page.getByRole("group", { name: "How the invented T3 Code behaves" }).getByRole("button", { name: words });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
}

async function send(page: Page, text: string): Promise<void> {
  await fieldOf(page).fill(text);
  await fieldOf(page).press("Enter");
  await expect(startOf(page, text).first()).toContainText("may have started");
}

test.use({ scenario: "combined" });
test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "The Hub opens on desktop widths."); });

test("the box points to what is already here, and Enter still starts a thread @smoke", async ({ page }) => {
  await turnOn(page);
  await fieldOf(page).fill("The Hub shows the wrong start date");
  const here = boxIn(page).getByRole("list", { name: "Already here:" });
  await expect(here.getByRole("link").first()).toContainText("The Hub shows the wrong start date");
  expect(await here.getByRole("link").count()).toBeLessThanOrEqual(3);
  // A filter that hides the thread goes away with the link.
  await page.getByRole("navigation", { name: "Filter by type" }).getByRole("link", { name: /^Plans/ }).click();
  await expect(threadOf(page, "The Hub shows the wrong start date")).toHaveCount(0);
  await here.getByRole("link", { name: /Thread:.*wrong start date/ }).click();
  const thread = threadOf(page, "The Hub shows the wrong start date");
  await expect(thread.getByRole("button").first()).toBeFocused();
  await expect(thread.getByRole("button").first()).toHaveAttribute("aria-expanded", "true");
  await expect(fieldOf(page)).toHaveValue("The Hub shows the wrong start date");
  // The row takes the focus once, and not again when it comes back.
  const types = page.getByRole("navigation", { name: "Filter by type" });
  await types.getByRole("link", { name: /^Plans/ }).click();
  await expect(thread).toHaveCount(0);
  await types.getByRole("link", { name: /^All/ }).click();
  await expect(thread).toBeVisible();
  await expect(types.getByRole("link", { name: /^All/ })).toBeFocused();
  await fieldOf(page).focus();
  await fieldOf(page).press("Enter");
  await expect(threadOf(page, "The Hub shows the wrong start date")).toHaveCount(2);
});

test("a start whose answer was lost is found, or said not to be found, and nothing starts by itself", async ({ page }) => {
  await turnOn(page);
  const presses: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST" && request.url().endsWith("/api/hub-threads/starts")) presses.push(request.url()); });
  await behave(page, "confirms no start");
  await send(page, "Pin a plan");
  const row = startOf(page, "Pin a plan");
  await row.getByRole("button", { name: "Look for it in T3 Code" }).click();
  await expect(row).toContainText("No such thread was found.");
  await expect(row).toContainText("That doesn't show that nothing started.");
  expect(presses).toHaveLength(1);
  await behave(page, "loses a start's answer");
  await row.getByRole("button", { name: "Start another anyway" }).click();
  await expect(startOf(page, "Pin a plan")).toHaveCount(2);
  expect(presses).toHaveLength(2);
  const newest = startOf(page, "Pin a plan").first();
  await expect(newest).toContainText("may have started");
  // The older row cannot know whose the thread is, so the person is asked.
  const older = startOf(page, "Pin a plan").last();
  await older.getByRole("button", { name: "Look for it in T3 Code" }).click();
  await expect(older.getByRole("list", { name: "Threads that could be from this start" }).getByRole("listitem")).toHaveCount(1);
  await newest.getByRole("button", { name: "Look for it in T3 Code" }).click();
  await newest.getByRole("button", { name: "This is it" }).click();
  await expect(startOf(page, "Pin a plan")).toHaveCount(1);
  await expect(threadOf(page, "Pin a plan")).toContainText("Idea");
  await expect(boxIn(page)).toContainText("Found the thread, and linked it to that start.");
  await expect(fieldOf(page)).toBeFocused();
  expect(presses).toHaveLength(2);
});

test("a look that finds no record lets go of the text at once", async ({ page }) => {
  await turnOn(page);
  await behave(page, "confirms no start");
  await send(page, "Pin a plan");
  const row = startOf(page, "Pin a plan");
  await expect(row.getByRole("button", { name: "Start another anyway" })).toBeVisible();
  // The list that would be read next does not answer, so only the look can tell the page.
  await page.route("**/api/hub-threads/starts?*", () => undefined);
  await page.route("**/api/hub-threads/starts/look", (route) => route.fulfill({ json: { state: "gone" } }));
  await row.getByRole("button", { name: "Look for it in T3 Code" }).click();
  await expect(row).toContainText("This start is no longer remembered.");
  await expect(row.getByRole("button", { name: "Start another anyway" })).toHaveCount(0);
});

test("a session that is a listed thread has one row, and every filter still shows its own", async ({ page }) => {
  await page.goto(`/hub?project=${harbor}`);
  const activity = page.locator("[data-activity]");
  await expect(activity).toHaveCount(4);
  await turnOn(page);
  await expect(page.locator("[data-thread]")).toHaveCount(6);
  await expect(activity).toHaveCount(3);
  await expect(activity.filter({ hasText: "Look into slow cold starts" })).toHaveCount(0);
  const types = page.getByRole("navigation", { name: "Filter by type" });
  await expect(types.getByRole("link", { name: /^Recent activity/ })).toContainText("4");
  await types.getByRole("link", { name: /^Recent activity/ }).click();
  await expect(activity).toHaveCount(4);
  // What "Still open" hides counts each session once, whatever type the address names.
  await page.getByRole("link", { name: /still open$/ }).click();
  await expect(page.getByText("3 recent activity items and 6 threads are hidden too.")).toBeVisible();
});

test("an unclear start with its choices is accessible and fits", async ({ page }, testInfo) => {
  test.slow();
  await turnOn(page);
  await behave(page, "loses a start's answer");
  await send(page, "Pin a plan to the top of the Hub");
  await startOf(page, "Pin a plan to the top").getByRole("button", { name: "Start another anyway" }).click();
  await expect(startOf(page, "Pin a plan to the top")).toHaveCount(2);
  await expect(startOf(page, "Pin a plan to the top").first()).toContainText("may have started");
  const older = startOf(page, "Pin a plan to the top").last();
  await older.getByRole("button", { name: "Look for it in T3 Code" }).click();
  await expect(older.getByRole("list", { name: "Threads that could be from this start" })).toBeVisible();
  // The keyboard goes through the row in the order that it is seen.
  await older.getByRole("button", { name: "Look for it in T3 Code" }).focus();
  for (const next of [older.getByRole("button", { name: "Start another anyway" }), older.getByRole("button", { name: "Remove" }), older.getByRole("link", { name: /^Open in T3 Code/ }).first()]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
  }
  for (const width of [728, 1280]) {
    await page.setViewportSize({ width, height: 1100 });
    await fieldOf(page).fill("The Hub shows the wrong start date on a plan");
    await expectSound(page, `the box and the unclear rows at ${String(width)}px`);
    await testInfo.attach(`hub-find-${String(width)}.png`, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });
  }
});
