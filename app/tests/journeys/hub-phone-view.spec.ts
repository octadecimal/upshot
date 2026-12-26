import { expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { opened } from "./built-server.ts";
import { expectSound, test as checked } from "./checks.ts";
import { openDemoPage, serveBrowser, test as served } from "./demo-site.ts";

const test = mergeTests(served, checked);
test.use({ launchOptions: serveBrowser, reducedMotion: "reduce", scenario: "combined" });

const harbor = idOf(0xa4);
const WIDTHS = [320, 390, 430];

async function atEveryWidth(page: Page, where: string): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    await expectSound(page, `${where} at ${String(width)}px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

async function setText(page: Page, size: string): Promise<void> {
  await page.evaluate(`document.documentElement.style.fontSize = '${size}'`);
}

test("a paired phone reads a project's Hub, and Back closes each step @smoke", async ({ startDemo, page }, { project }) => {
  test.skip(project.name !== "phone", "The phone's Hub is for a paired device.");
  test.setTimeout(90_000);
  const demo = await startDemo({ listener: "phone", scenario: "combined" });
  const threadRequests: string[] = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/api/hub")) threadRequests.push(request.url()); });
  await openDemoPage(page, demo);
  await opened(page);
  await page.goto(`${demo.address}/plans`);
  await page.getByRole("link", { name: "Hub of Harbor" }).click();
  await expect(page).toHaveURL(`${demo.address}/hub?project=${harbor}`);
  await expect(page.getByRole("heading", { level: 1, name: "Hub" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByText(/7 plans · at least 11 slices still open/)).toBeVisible();
  await expect(page.getByText(/main @ [0-9a-f]{7} · as last fetched/)).toBeVisible();
  await expect(page.getByText("T3 threads show only on your PC, so none are listed or counted here. Older recent activity may be missing.")).toBeVisible();
  const filter = page.getByRole("navigation", { name: "Filter by type" });
  await expect(filter.getByRole("link")).toHaveText([/^All\s*11$/, /^Plans\s*7$/, /^Recent activity\s*4$/]);
  await expect(page.getByRole("region", { name: "Start date unknown" })).toContainText("Early architecture notes");
  // It reads only: there is no box, switch, reply or other control besides Back.
  const main = page.getByRole("main");
  await expect(main.getByRole("textbox")).toHaveCount(0);
  await expect(main.getByRole("switch")).toHaveCount(0);
  await expect(main.getByRole("button")).toHaveAccessibleName("Back");
  await atEveryWidth(page, "the timeline");

  await filter.getByRole("link", { name: /^Recent activity/ }).click();
  await expect(page.locator("[data-plan]")).toHaveCount(0);
  await page.goBack();

  await page.locator("[data-plan='platform-migration.md'] > a").click();
  await expect(page).toHaveURL(`${demo.address}/hub?project=${harbor}&plan=platform-migration.md`);
  const open = page.locator("[data-plan='platform-migration.md']");
  await expect(open.getByRole("list", { name: "Wave 1" })).toBeVisible();
  await expect(open).toContainText("A wave is a slice's depth");
  await expect(open).toContainText("No replacement recorded");
  await expect(open).toContainText("Affects Workspaces, Storage");
  await atEveryWidth(page, "an open plan");

  await open.locator("[data-slice='platform-migration/6']").getByRole("link").click();
  const sheet = page.getByRole("dialog", { name: "platform-migration/6" });
  await expect(sheet).toContainText("Workspace boundary lint rule");
  await expect(sheet).toContainText("When its checks pass");
  await expect(sheet).toContainText("Needed by");
  await atEveryWidth(page, "a slice's sheet");

  // Another slice takes the sheet's place, so one Back still closes it.
  await sheet.getByRole("link", { name: /^platform-migration\/1 ·/ }).click();
  await expect(page.getByRole("dialog", { name: "platform-migration/1" })).toContainText("#301");
  await page.getByRole("link", { name: "Read it in the plan" }).click();
  await expect(page).toHaveURL(new RegExp(`/plan\\?project=${harbor}&plan=platform-migration\\.md&slice=platform-migration%2F1$`));
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "platform-migration/1" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(`${demo.address}/hub?project=${harbor}&plan=platform-migration.md`);
  await page.goBack();
  await expect(page).toHaveURL(`${demo.address}/hub?project=${harbor}`);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(`${demo.address}/plans`);

  // A plan with a slice that could not be read, at large text.
  await page.goto(`${demo.address}/hub?project=${harbor}&plan=broken-slice.md`);
  await expect(page.getByRole("heading", { name: "These waves are incomplete" })).toBeVisible();
  await setText(page, "200%");
  await atEveryWidth(page, "an unreadable slice at 200% text");
  await page.locator("[data-slice='broken-slice/2']").getByRole("link").click();
  await expect(page.getByRole("dialog", { name: "broken-slice/2" })).toBeVisible();
  await atEveryWidth(page, "a sheet at 200% text");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(threadRequests, "a phone asks nothing about threads").toEqual([]);
});

served("a link straight to an open plan closes the plan first, and the PC going away keeps the page", async ({ startDemo, page }, { project }) => {
  test.skip(project.name !== "phone", "The phone's Hub is for a paired device.");
  test.setTimeout(90_000);
  const demo = await startDemo({ listener: "phone", scenario: "combined" });
  await openDemoPage(page, demo);
  await opened(page);
  await page.evaluate("navigator.serviceWorker.ready.then(() => undefined)");
  await page.goto(`${demo.address}/hub?project=${harbor}&plan=legacy-sync.md`);
  await expect(page.locator("[data-plan='legacy-sync.md']")).toContainText("Replaced by Platform migration");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(`${demo.address}/hub?project=${harbor}`);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(`${demo.address}/plans?project=${harbor}`);
  await page.getByRole("link", { name: "Hub of Harbor" }).click();
  await expect(page.locator("[data-plan='platform-migration.md'] > a")).toBeVisible();

  await demo.stop();
  await expect(page.getByRole("link", { name: /^Can't reach your PC\. Showing what it sent at \d{2}:\d{2}\./ })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-plan='platform-migration.md'] > a")).toBeVisible();
  await atEveryWidth(page, "the PC away later");

  // Loaded anew with the PC away, the phone has no Hub to show, because it keeps none.
  await page.reload();
  await expect(page.getByRole("heading", { name: "The Hub is not kept on this phone" })).toBeVisible({ timeout: 30_000 });
  await atEveryWidth(page, "the PC away from the start");
});

served("a narrow window on the PC keeps its message", async ({ demo, page }, { project }) => {
  test.skip(project.name !== "phone", "A narrow window.");
  await page.goto(demo.link());
  await opened(page);
  await page.goto(`${demo.address}/plans`);
  await expect(page.getByRole("link", { name: "Hub of Harbor" })).toHaveCount(0);
  await page.goto(`${demo.address}/hub?project=${harbor}`);
  await expect(page.getByRole("heading", { name: "Open the Hub on your PC" })).toBeVisible();
});
