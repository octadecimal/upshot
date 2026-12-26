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

served("Back from a link that was opened in a new tab stays in the app", async ({ startDemo, page, context }, { project }) => {
  test.skip(project.name !== "phone", "The phone's Hub is for a paired device.");
  test.setTimeout(120_000);
  const demo = await startDemo({ listener: "phone", scenario: "combined" });
  await openDemoPage(page, demo);
  await opened(page);
  const hub = `${demo.address}/hub?project=${harbor}`;
  const plans = `${demo.address}/plans?project=${harbor}`;
  const migration = `${hub}&plan=platform-migration.md`;
  const row = (tab: Page, name: string) => tab.locator(`[data-plan='${name}'] > a`);
  const back = (tab: Page) => tab.getByRole("button", { name: "Back" }).click();
  const filter = (tab: Page) => tab.getByRole("navigation", { name: "Filter by type" }).getByRole("link", { name: /^All/ });
  let last: Page | null = null;
  const fresh = async (url: string) => {
    // Each tab holds a stream open, and a browser allows few connections to one server.
    await last?.close();
    const tab = last = await context.newPage();
    await tab.goto(url);
    return tab;
  };

  // Another plan takes the open one's place.
  let tab = await fresh(migration);
  await row(tab, "legacy-sync.md").click();
  await expect(tab).toHaveURL(`${hub}&plan=legacy-sync.md`);
  await back(tab);
  await expect(tab).toHaveURL(hub);
  await back(tab);
  await expect(tab).toHaveURL(plans);

  // The plan is closed by its row.
  tab = await fresh(migration);
  await row(tab, "platform-migration.md").click();
  await expect(tab).toHaveURL(hub);
  await back(tab);
  await expect(tab).toHaveURL(plans);

  // The sheet of a link with a plan and a slice is closed.
  tab = await fresh(`${migration}&sheet=platform-migration%2F1`);
  await tab.getByRole("button", { name: "Close" }).click();
  await expect(tab).toHaveURL(migration);
  await back(tab);
  await expect(tab).toHaveURL(hub);
  await back(tab);
  await expect(tab).toHaveURL(plans);

  // The active filter does nothing while no plan is open.
  tab = await fresh(hub);
  await expect(filter(tab)).toBeVisible();
  const entry = await tab.evaluate("history.state?.key ?? null");
  await filter(tab).click();
  await expect(tab).toHaveURL(hub);
  expect(await tab.evaluate("history.state?.key ?? null")).toBe(entry);
  await back(tab);
  await expect(tab).toHaveURL(plans);

  // From Plans, the active filter closes the open plan and leaves no press that does nothing.
  tab = await fresh(plans);
  await tab.getByRole("link", { name: "Hub of Harbor" }).click();
  await row(tab, "platform-migration.md").click();
  await expect(tab).toHaveURL(migration);
  await filter(tab).click();
  await expect(tab).toHaveURL(hub);
  await back(tab);
  await expect(tab).toHaveURL(plans);

  // A plan that the page does not show has nothing to close.
  tab = await fresh(`${hub}&plan=gone.md`);
  await expect(filter(tab)).toBeVisible();
  await back(tab);
  await expect(tab).toHaveURL(plans);
});

served("project names keep their place in Plans at large text", async ({ startDemo, page }, { project }) => {
  test.skip(project.name !== "phone", "The phone's Hub is for a paired device.");
  const demo = await startDemo({ listener: "phone", scenario: "combined" });
  await openDemoPage(page, demo);
  await opened(page);
  await page.goto(`${demo.address}/plans`);
  await setText(page, "200%");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["Harbor", "Atlas"]) {
      const heading = page.getByRole("heading", { level: 2, name, exact: true });
      await expect(heading).toBeVisible();
      const clipped = await page.evaluate(`[...document.querySelectorAll("main h2")].filter((one) => one.textContent === ${JSON.stringify(name)}).map((one) => one.scrollWidth - one.clientWidth)[0]`);
      const box = await heading.boundingBox();
      expect(box?.width, `${name} at ${String(width)}px`).toBeGreaterThan(60);
      expect(clipped, `${name} at ${String(width)}px`).toBeLessThanOrEqual(0);
    }
  }
});

served("a slice that the sheet leads to starts at its top, with the focus", async ({ startDemo, page }, { project }) => {
  test.skip(project.name !== "phone", "The phone's Hub is for a paired device.");
  const demo = await startDemo({ listener: "phone", scenario: "combined" });
  await openDemoPage(page, demo);
  await opened(page);
  await page.setViewportSize({ width: 390, height: 460 });
  await page.goto(`${demo.address}/hub?project=${harbor}&plan=platform-migration.md&sheet=platform-migration%2F6`);
  const link = page.getByRole("dialog").getByRole("link", { name: /^platform-migration\/1 ·/ });
  await link.scrollIntoViewIfNeeded();
  await link.click();
  const body = page.getByRole("dialog", { name: "platform-migration/1" }).locator("[tabindex='0']");
  await expect(body).toBeFocused();
  expect(await page.evaluate(`document.querySelector("dialog [tabindex='0']").scrollTop`)).toBe(0);
});

served("an open plan links its replacement as the sheet links a slice", async ({ startDemo, page }, { project }) => {
  test.skip(project.name !== "phone", "The phone's Hub is for a paired device.");
  const demo = await startDemo({ listener: "phone", scenario: "combined" });
  await openDemoPage(page, demo);
  await opened(page);
  await page.goto(`${demo.address}/hub?project=${harbor}&plan=legacy-sync.md`);
  const links = page.getByRole("region", { name: "Replacement" }).getByRole("link");
  await expect(links.first()).toBeVisible();
  for (const link of await links.all()) {
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(24);
    await expect(link).toHaveCSS("text-decoration-line", "underline");
  }
  // Why a plan was retired shows once, on its row.
  await page.goto(`${demo.address}/hub?project=${harbor}&plan=contradiction.md`);
  const retired = page.locator("[data-plan='contradiction.md']");
  await expect(retired.getByRole("region", { name: "Replacement" })).toBeVisible();
  await expect(retired.getByText(/^Retired: /)).toHaveCount(1);
});

served("a page from another version says so, and offers to reload", async ({ startDemo, page, context }, { project }) => {
  test.skip(project.name !== "phone", "The phone's Hub is for a paired device.");
  const demo = await startDemo({ listener: "phone", scenario: "combined" });
  await openDemoPage(page, demo);
  await opened(page);
  // Another version of the server sends events in a form that this page cannot read.
  await context.route("**/api/events", (route) => route.fulfill({ status: 200, contentType: "text/event-stream", body: 'data: "another version"\n\n' }));
  await page.goto(`${demo.address}/hub?project=${harbor}`);
  await expect(page.getByRole("heading", { name: "Upshot was updated" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reload the page" })).toBeVisible();
  await expect(page.getByText("The Hub is not kept on this phone")).toHaveCount(0);
});

served("nothing pushes the Hub sideways when the font is wider", async ({ startDemo, page }, { project }) => {
  test.skip(project.name !== "phone", "The phone's Hub is for a paired device.");
  const demo = await startDemo({ listener: "phone", scenario: "combined" });
  await openDemoPage(page, demo);
  await opened(page);
  await page.setViewportSize({ width: 320, height: 844 });
  // Fonts differ between systems. Wide spacing between the letters stands in for a wider one than any of them.
  for (const [state, shows] of [
    ["", page.getByRole("navigation", { name: "Filter by type" })],
    ["&plan=broken-slice.md", page.getByRole("heading", { name: "These waves are incomplete" })],
    ["&plan=legacy-sync.md", page.getByRole("region", { name: "Replacement" })],
    ["&plan=legacy-sync.md&sheet=legacy-sync%2F4", page.getByRole("dialog")],
  ] as const) {
    await page.goto(`${demo.address}/hub?project=${harbor}${state}`);
    await expect(shows).toBeVisible();
    await page.evaluate("document.documentElement.style.fontSize = '200%'; document.documentElement.style.letterSpacing = '0.25em'");
    for (const part of ["document.documentElement", "document.querySelector('dialog [tabindex=\\'0\\']')"]) {
      const over = await page.evaluate(`((one) => one === null ? 0 : one.scrollWidth - one.clientWidth)(${part})`);
      expect(over, `${state === "" ? "the timeline" : state} is too wide`).toBe(0);
    }
  }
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
