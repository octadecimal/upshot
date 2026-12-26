import assert from "node:assert/strict";

import { expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { seedItems } from "../../server/hub-items/index.ts";
import type { HubActivity, HubActivityItem } from "../../shared/hub.ts";
import { isHubSection } from "../../shared/sections.ts";
import type { DemoServer } from "../unit/demo-server.ts";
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
  const menu = page.getByRole("group", { name: `Choices for ${title}` });
  // The menu moves the focus a moment after it shows. A test that moves it earlier would lose that.
  await expect(menu.getByRole("button").first()).toBeFocused();
  return menu;
};

const KEPT = "Kept. It stays here when its session record is gone.";

test("keeps recent activity, undoes it and goes back @smoke", async ({ page }, testInfo) => {
  await page.goto(`/hub?project=${harbor}`);
  const filter = filterOf(page);
  await expect(filter.getByRole("link", { name: "One-offs 2" })).toBeVisible();
  await expect(filter.getByRole("link", { name: "All 13" })).toBeVisible();
  await expect(page.getByText("Keep an item to make it stay.")).toBeVisible();
  await expect(oneOffOf(page, "Sketch a quieter status page").getByRole("link", { name: /^Open in T3 Code/ })).toHaveAttribute("href", /^https:\/\/app\.t3\.codes\//);
  await expect(oneOffOf(page, "Measure cache warm-up").getByRole("link", { name: /^Open in T3 Code/ })).toHaveCount(0);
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
  await expect(menu.getByRole("button")).toHaveText(["Attach to another plan…", "Detach", "Remove…", /^Archive/]);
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
  await expect(page.getByRole("navigation", { name: "Filter by type" }).getByRole("link", { name: "One-offs 0" })).toBeFocused();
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

const cold = "Look into slow cold starts";
const tidy = "Tidy the release notes";
const disk = "Measure cache warm-up on a cold disk";
const lookAgain = (page: Page) => page.evaluate("dispatchEvent(new Event('focus'))");
const keepOn = (page: Page, title: string) => activityOf(page, title).getByRole("button", { name: `Keep ${title} as a one-off` }).click();

/** Changes the Hub's recent activity on the server, which sends it to the page. */
function editActivity(demo: DemoServer, change: (items: readonly HubActivityItem[]) => Partial<HubActivity>): void {
  const hub = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(hub && isHubSection(hub) && hub.data.status === "available" && hub.data.activity);
  demo.data.sections.set({ name: `hub:${harbor}`, data: { ...hub.data, activity: { ...hub.data.activity, ...change(hub.data.activity.items) } } });
}

const forgetRecord = (demo: DemoServer, title: string) => { editActivity(demo, (items) => ({ items: items.filter((one) => one.title !== title) })); };

/** Holds the answer to a request until the test lets it go. */
async function held(page: Page, path: string): Promise<{ release: () => void; asked: Promise<undefined> }> {
  const gate = Promise.withResolvers<undefined>();
  const asked = Promise.withResolvers<undefined>();
  let isFirst = true;
  await page.route(path, async (route) => {
    if (!isFirst) { await route.continue(); return; }
    isFirst = false;
    // A change is made before its answer is held. A read is held before it is made.
    const response = route.request().method() === "POST" ? await route.fetch() : null;
    asked.resolve(undefined);
    await gate.promise;
    if (response === null) await route.continue();
    else await route.fulfill({ response });
  });
  return { release: () => { gate.resolve(undefined); }, asked: asked.promise };
}

test("an Undo goes once it would delete for good, or once another window changed the item", async ({ page, demo }) => {
  await page.goto(`/hub?project=${harbor}`);
  await keepOn(page, cold);
  await expect(oneOffOf(page, cold)).toContainText(KEPT);
  forgetRecord(demo, cold);
  await expect(oneOffOf(page, cold).getByRole("button", { name: `Undo for ${cold}` })).toHaveCount(0);
  await expect(oneOffOf(page, cold)).toBeVisible();

  await keepOn(page, tidy);
  await expect(oneOffOf(page, tidy)).toContainText(KEPT);
  const other = await page.context().newPage();
  await other.goto(`/hub?project=${harbor}`);
  await (await menuOf(other, tidy)).getByRole("button", { name: "Back to recent activity" }).click();
  await expect(activityOf(other, tidy)).toBeVisible();
  await lookAgain(page);
  await expect(activityOf(page, tidy)).toBeVisible();
  await expect(activityOf(page, tidy).getByRole("button", { name: `Undo for ${tidy}` })).toHaveCount(0);
});

test("an Undo looks again at what is kept when it is pressed", async ({ page }) => {
  await page.goto(`/hub?project=${harbor}`);
  await keepOn(page, tidy);
  await expect(oneOffOf(page, tidy)).toContainText(KEPT);
  const other = await page.context().newPage();
  await other.goto(`/hub?project=${harbor}`);
  await (await menuOf(other, tidy)).getByRole("button", { name: "Back to recent activity" }).click();
  await expect(activityOf(other, tidy)).toBeVisible();
  const writes: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST" && request.url().includes("/api/hub-items/")) writes.push(request.url()); });
  await oneOffOf(page, tidy).getByRole("button", { name: `Undo for ${tidy}` }).click();
  await expect(activityOf(page, tidy)).toBeVisible();
  expect(writes).toEqual([]);
});

test("without all session records nothing can be removed, and an open menu does not turn into another choice", async ({ page, demo }) => {
  await page.goto(`/hub?project=${harbor}`);
  await keepOn(page, cold);
  const menu = await menuOf(page, cold);
  await menu.getByRole("button", { name: "Back to recent activity" }).focus();
  forgetRecord(demo, cold);
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: `Choices for ${cold}` })).toBeFocused();

  await expect((await menuOf(page, disk)).getByRole("button", { name: "Remove…" })).toBeVisible();
  await page.keyboard.press("Escape");
  editActivity(demo, () => ({ partial: true }));
  await expect(page.getByRole("heading", { name: "Some activity could not be read" })).toBeVisible();
  for (const [title, choices] of [[disk, ["Attach to another plan…", "Detach", /^Archive/]], [cold, ["Attach to a plan…", /^Archive/]]] as const) {
    await expect((await menuOf(page, title)).getByRole("button")).toHaveText(choices);
    await page.keyboard.press("Escape");
  }
});

test("the Hub shows before the kept items are read", async ({ page }) => {
  const list = await held(page, "**/api/hub-items?*");
  await page.goto(`/hub?project=${harbor}`);
  await expect(page.locator("[data-plan]")).toHaveCount(7);
  await expect(filterOf(page).getByRole("link", { name: "Plans 7" })).toBeVisible();
  await expect(filterOf(page).getByRole("link", { name: "Recent activity", exact: true })).toBeVisible();
  await expect(page.locator("[data-activity], [data-oneoff]")).toHaveCount(0);
  list.release();
  await expect(page.locator("[data-oneoff]")).toHaveCount(2);
  await expect(page.locator("[data-activity]")).toHaveCount(4);
});

test("a late answer to a save does not hide a newer choice", async ({ page }) => {
  await page.goto(`/hub?project=${harbor}`);
  const save = await held(page, "**/api/hub-items/keep");
  await keepOn(page, cold);
  await save.asked;
  const other = await page.context().newPage();
  await other.goto(`/hub?project=${harbor}`);
  await keepOn(other, tidy);
  await expect(oneOffOf(other, tidy)).toContainText(KEPT);
  await lookAgain(page);
  await expect(oneOffOf(page, tidy)).toBeVisible();
  save.release();
  await expect(oneOffOf(page, cold)).toContainText(KEPT);
  await expect(oneOffOf(page, tidy)).toBeVisible();
});

test("a choice that was not saved stays with its row over a change of filter", async ({ page, problems }) => {
  await page.goto(`/hub?project=${harbor}`);
  await page.route("**/api/hub-items/keep", (route) => route.abort());
  await keepOn(page, tidy);
  await expect(activityOf(page, tidy)).toContainText("Not saved.");
  await filterOf(page).getByRole("link", { name: /^Plans/ }).click();
  await expect(activityOf(page, tidy)).toHaveCount(0);
  await filterOf(page).getByRole("link", { name: /^Recent activity/ }).click();
  await expect(activityOf(page, tidy)).toContainText("Not saved.");
  problems.length = 0;
});

test("a thread's row with several pieces of work tells them apart and names what it kept", async ({ page, demo }) => {
  await page.goto(`/hub?project=${harbor}`);
  const second = "Profile the cold start";
  editActivity(demo, (items) => ({ items: [...items, ...items.filter((one) => one.title === cold).map((one) => ({ ...one, id: "second", title: second, role: "Review" as const }))] }));
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn on T3 actions" }).click();
  const thread = "The Hub shows the wrong start date";
  const menu = await menuOf(page, thread);
  await expect(menu.getByRole("button")).toHaveText([
    `Keep as one-off${cold} · Session`, `Attach to a plan…${cold} · Session`, `Keep as one-off${second} · Review`, `Attach to a plan…${second} · Review`,
  ]);
  const first = await held(page, "**/api/hub-items/keep");
  await menu.getByRole("button", { name: `Keep as one-off ${cold}` }).click();
  await first.asked;
  // A second item of the same row is kept while the first is still on its way.
  await (await menuOf(page, thread)).getByRole("button", { name: `Keep as one-off ${second}` }).click();
  await expect(threadOf(page, thread)).toContainText(`${second}${KEPT}`);
  await expect(threadOf(page, thread).getByRole("button", { name: `Undo for ${second}` })).toBeVisible();
  first.release();
  await expect(filterOf(page).getByRole("link", { name: "One-offs 4" })).toBeVisible();

  // Under one type the items have rows of their own, and the thread's row offers nothing for them.
  await filterOf(page).getByRole("link", { name: /^Threads/ }).click();
  await expect(threadOf(page, thread)).toBeVisible();
  await expect(page.getByRole("button", { name: `Choices for ${thread}` })).toHaveCount(0);
});

test("a long list of one-offs is cut also where the plans cannot be read", async ({ page, demo }) => {
  seedItems(demo.data.database, harbor, Array.from({ length: 53 }, (_, index) => ({
    activity: { id: `many-${String(index)}`, title: `Kept work ${String(index)}`, role: "Session" as const, startedAt: null, notFound: null }, link: null,
  })));
  demo.data.sections.set({ name: `hub:${harbor}`, data: { id: harbor, name: "Harbor", status: "unavailable", reason: "missing-folder" } });
  await page.goto(`/hub?project=${harbor}`);
  await expect(page.locator("[data-oneoff]")).toHaveCount(50);
  await expect(page.getByText("5 older one-offs are not listed here.")).toBeVisible();
  await expect(page.locator("main p.sr-only[role=status]")).toHaveCount(1);
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(page.locator("[data-oneoff]")).toHaveCount(55);
});

test("kept items that cannot be read do not restart the live data", async ({ page, problems }) => {
  let streams = 0;
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/events") streams += 1; });
  await page.route("**/api/hub-items?*", (route) => route.fulfill({ json: { nonsense: true } }));
  await page.goto(`/hub?project=${harbor}`);
  await expect(page.getByText("Your PC did not say what you kept or archived.")).toBeVisible();
  await expect(page.locator("[data-activity]")).toHaveCount(4);
  const before = streams;
  await lookAgain(page);
  await page.waitForTimeout(4000);
  expect(streams).toBe(before);
  problems.length = 0;
});

test("a read that is quick draws the rows once", async ({ page }) => {
  await page.route("**/api/hub-items?*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 60));
    await route.continue();
  });
  await page.goto(`/hub?project=${harbor}`);
  await page.locator("[data-plan]").first().waitFor();
  // No second look: the rows are there with the plans.
  expect(await page.locator("[data-activity]").count()).toBe(4);
});

for (const pressed of [false, true]) {
  test(`kept items that come late ${pressed ? "leave the page where the person is" : "bring the linked plan back into view"}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 420 });
    const list = await held(page, "**/api/hub-items?*");
    await page.goto(`/hub?project=${harbor}&plan=early-notes.md`);
    const title = page.locator('[data-plan="early-notes.md"] a[data-hub-stop][aria-expanded]');
    await expect(title).toBeInViewport();
    if (pressed) await page.keyboard.press("Shift");
    list.release();
    await expect(page.locator("[data-oneoff]")).toHaveCount(2);
    if (pressed) await expect(title).not.toBeInViewport();
    else await expect(title).toBeInViewport();
  });
}

test("a project without plans says that it reads what was kept, not that it is empty", async ({ page, demo }) => {
  const hub = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(hub && isHubSection(hub) && hub.data.status === "available" && hub.data.activity);
  demo.data.sections.set({ name: `hub:${harbor}`, data: { ...hub.data, plans: [], slices: [], activity: { ...hub.data.activity, items: [] } } });
  const list = await held(page, "**/api/hub-items?*");
  await page.goto(`/hub?project=${harbor}`);
  await expect(page.getByText("Reading what you kept")).toBeVisible();
  await expect(page.getByRole("heading", { name: "This project has no plans" })).toHaveCount(0);
  list.release();
  await expect(page.locator("[data-oneoff]")).toHaveCount(2);
});

test("a menu that was closed does not take the focus later", async ({ page, demo }) => {
  await page.goto(`/hub?project=${harbor}`);
  await keepOn(page, cold);
  const menu = await menuOf(page, cold);
  await menu.getByRole("button", { name: "Back to recent activity" }).focus();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.getByRole("heading", { level: 2, name: "Harbor" }).click();
  editActivity(demo, (items) => ({ partial: true, items: items.filter((one) => one.title !== cold) }));
  await expect(page.getByRole("heading", { name: "Some activity could not be read" })).toBeVisible();
  // The line's Undo goes with the choice that the menu had.
  await expect(page.getByRole("button", { name: `Undo for ${cold}` })).toHaveCount(0);
  await expect(oneOffOf(page, cold).locator(":focus")).toHaveCount(0);
});

test("Back to recent activity looks again at what is kept when the record has another ID", async ({ page, demo }) => {
  await page.goto(`/hub?project=${harbor}`);
  await keepOn(page, cold);
  await expect(oneOffOf(page, cold)).toContainText(KEPT);
  editActivity(demo, (items) => ({ items: items.map((one) => one.title === cold ? { ...one, id: "renamed" } : one) }));
  const other = await page.context().newPage();
  await other.goto(`/hub?project=${harbor}`);
  await (await menuOf(other, cold)).getByRole("button", { name: "Back to recent activity" }).click();
  await expect(activityOf(other, cold)).toBeVisible();
  const writes: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST" && request.url().includes("/api/hub-items/")) writes.push(request.url()); });
  await (await menuOf(page, cold)).getByRole("button", { name: "Back to recent activity" }).click();
  await expect(activityOf(page, cold)).toBeVisible();
  expect(writes).toEqual([]);
});
