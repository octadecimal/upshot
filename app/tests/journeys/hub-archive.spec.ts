import assert from "node:assert/strict";

import { expect, mergeTests, type Page, type TestInfo } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import type { AvailableHub } from "../../shared/hub.ts";
import { isHubSection } from "../../shared/sections.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { opened } from "./built-server.ts";
import { boxOf, expectSound, test as checked } from "./checks.ts";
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
const HUB = `/hub?project=${harbor}`;
const ARCHIVED = `${HUB}&only=archived`;
const WORDS = "Archived. Nothing is deleted.";
const BACK = "Back at its place in the timeline.";
const migration = "Platform migration and modular runtime boundaries across workspaces";
const legacy = "Legacy polling sync";
const disk = "Measure cache warm-up on a cold disk";
const tidy = "Tidy the release notes";

const planOf = (page: Page, name: string) => page.locator(`[data-plan="${name}.md"]`);
const titleOf = (page: Page, name: string) => planOf(page, name).locator("a[data-hub-stop][aria-expanded]");
const oneOffOf = (page: Page, title: string) => page.locator("[data-oneoff]").filter({ hasText: title });
const activityOf = (page: Page, title: string) => page.locator("[data-activity]").filter({ hasText: title });
/** The line that stands where a row was. */
const lineOf = (page: Page, title: string) => page.locator("[data-hub-left]").filter({ hasText: title });
const undoOf = (page: Page, title: string) => page.getByRole("button", { name: `Undo for ${title}` });
const filterOf = (page: Page) => page.getByRole("navigation", { name: "Filter by type" });
const narrowOf = (page: Page) => page.getByRole("navigation", { name: "Narrow the Hub" });
const archivedOf = (page: Page) => narrowOf(page).getByRole("link", { name: /archived$/i });
const stillOf = (page: Page) => narrowOf(page).getByRole("link", { name: /still open$/ });
const lookAgain = (page: Page) => page.evaluate("dispatchEvent(new Event('focus'))");
async function choose(page: Page, title: string, choice: string | RegExp): Promise<void> {
  await page.getByRole("button", { name: `Choices for ${title}` }).click();
  await page.getByRole("group", { name: `Choices for ${title}` }).getByRole("button", { name: choice }).click();
}
const archive = (page: Page, title: string) => choose(page, title, /^Archive/);
async function remove(page: Page, title: string): Promise<void> {
  await choose(page, title, /^Remove/);
  await page.getByRole("dialog", { name: "Remove this one-off?" }).getByRole("button", { name: "Remove", exact: true }).click();
}
/** What the page asks the PC to change from now on. */
function writesOf(page: Page): string[] {
  const writes: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST" && request.url().includes("/api/hub-items/")) writes.push(request.url()); });
  return writes;
}
function hubOf(demo: DemoServer): AvailableHub {
  const section = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(section && isHubSection(section) && section.data.status === "available");
  return section.data;
}
/** The mockup's widths in a tall window. A picture of the full page would make the window tiny for a moment, which ends the view. */
async function capture(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  for (const width of [728, 1280]) {
    await page.setViewportSize({ width, height: 1700 });
    await testInfo.attach(`${name}-${String(width)}.png`, { body: await page.screenshot(), contentType: "image/png" });
  }
}
const change = (demo: DemoServer, edit: Partial<AvailableHub>) => { demo.data.sections.set({ name: `hub:${harbor}`, data: { ...hubOf(demo), ...edit } }); };

test("archives a plan and a one-off, undoes it, and brings one back from the archived view @smoke", async ({ page }, testInfo) => {
  await page.goto(HUB);
  await expect(filterOf(page).getByRole("link", { name: "Plans 7" })).toBeVisible();
  await expect(archivedOf(page)).toHaveCount(0);
  const reach = await planOf(page, "initial-release").locator("summary").innerText();
  const header = await page.getByText(/7 plans · at least 11 slices still open/).innerText();

  await page.getByRole("button", { name: `Choices for ${migration}` }).click();
  const menu = page.getByRole("group", { name: `Choices for ${migration}` });
  await expect(menu.getByRole("button")).toHaveText(["ArchiveHides it here. Deletes nothing."]);
  await expect(menu.getByRole("button")).toBeFocused();
  await menu.getByRole("button").click();
  await expect(lineOf(page, migration)).toContainText(WORDS);
  await expect(undoOf(page, migration)).toBeFocused();
  await expect(planOf(page, "platform-migration")).toHaveCount(0);
  await expect(filterOf(page).getByRole("link", { name: "Plans 6" })).toBeVisible();
  await expect(filterOf(page).getByRole("link", { name: "All 12" })).toBeVisible();
  await expect(stillOf(page)).toHaveText("3 plans still open");
  await expect(archivedOf(page)).toHaveText("1 archived");
  // The project's totals and what relies on a plan still count it.
  await expect(page.getByText(header)).toBeVisible();
  await expect(planOf(page, "initial-release").locator("summary")).toHaveText(reach);

  await undoOf(page, migration).click();
  await expect(titleOf(page, "platform-migration")).toBeFocused();
  await expect(archivedOf(page)).toHaveCount(0);
  await expect(filterOf(page).getByRole("link", { name: "Plans 7" })).toBeVisible();

  await archive(page, migration);
  await expect(undoOf(page, migration)).toBeFocused();
  await archive(page, disk);
  await expect(lineOf(page, disk)).toContainText(WORDS);
  await expect(filterOf(page).getByRole("link", { name: "One-offs 1" })).toBeVisible();
  await expect(archivedOf(page)).toHaveText("2 archived");
  await expectSound(page, "hub with archived lines");
  await capture(page, testInfo, "hub-archive-lines");

  await archivedOf(page).click();
  await expect(page).toHaveURL(ARCHIVED);
  await expect(archivedOf(page)).toHaveAttribute("aria-current", "true");
  await expect(page.getByText("Only what you archived. It is out of the timeline, and nothing else about it changed.")).toBeVisible();
  await expect(page.locator("main [data-hub-stop]")).toHaveCount(2);
  await expect(filterOf(page)).toHaveCount(0);
  await expect(page.locator("[data-hub-left], [data-activity], [data-thread]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Choices for/ })).toHaveCount(0);
  await expect(planOf(page, "platform-migration")).toContainText("Archived");
  await expectSound(page, "hub archived view");
  await capture(page, testInfo, "hub-archived");

  // It is kept on the PC, and a plan opens there as in the timeline.
  await page.reload();
  await expect(page.locator("main [data-hub-stop]")).toHaveCount(2);
  await titleOf(page, "platform-migration").click();
  await expect(page).toHaveURL(`${HUB}&plan=platform-migration.md&only=archived`);
  await expect(planOf(page, "platform-migration").getByText("Wave 1")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(ARCHIVED);

  await page.getByRole("button", { name: `Bring back ${disk}` }).click();
  await expect(lineOf(page, disk)).toContainText(BACK);
  await expect(undoOf(page, disk)).toBeFocused();
  await expect(archivedOf(page)).toHaveText("1 archived");
  await undoOf(page, disk).click();
  await expect(oneOffOf(page, disk).locator("[data-hub-stop]")).toBeFocused();
  await expect(archivedOf(page)).toHaveText("2 archived");
  await page.getByRole("button", { name: `Bring back ${disk}` }).click();
  await expect(lineOf(page, disk)).toContainText(BACK);

  // Leaving moves the focus to the filters, and the lines go with the view.
  await page.getByRole("link", { name: "Show everything" }).press("Enter");
  await expect(page).toHaveURL(HUB);
  await expect(filterOf(page).getByRole("link", { name: /^All/ })).toBeFocused();
  await expect(oneOffOf(page, disk)).toBeVisible();
  await expect(page.locator("[data-hub-left]")).toHaveCount(0);
  await expect(planOf(page, "platform-migration")).toHaveCount(0);
  await expect(archivedOf(page)).toHaveText("1 archived");
});

test("an empty archive says so, and an address with both choices shows the archive", async ({ page }) => {
  await page.goto(`${HUB}&still=open&only=archived`);
  await expect(page.getByRole("heading", { name: "Nothing is archived" })).toBeVisible();
  await expect(archivedOf(page)).toHaveText("0 archived");
  await expect(page.locator("[data-plan], [data-oneoff], [data-activity]")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "T3 actions" })).toHaveCount(0);
  await archivedOf(page).click();
  await expect(page).toHaveURL(HUB);
  await expect(page.locator("[data-plan]")).toHaveCount(7);
  await expect(archivedOf(page)).toHaveCount(0);
});

test("each filter leaves out what is archived, and says so where nothing else is left", async ({ page, demo }) => {
  await page.goto(`${HUB}&still=open`);
  await archive(page, migration);
  await expect(lineOf(page, migration)).toContainText(WORDS);
  await expect(stillOf(page)).toHaveText("3 plans still open");
  await expect(page.getByText(/^3 plans are hidden: they have nothing still open/)).toBeVisible();

  await page.goto(`${HUB}&type=oneoff`);
  await archive(page, disk);
  await archive(page, "Sketch a quieter status page");
  await expect(page.locator("[data-hub-left]")).toHaveCount(2);
  await filterOf(page).getByRole("link", { name: /^Plans/ }).click();
  await expect(page.locator("[data-plan]")).toHaveCount(6);
  await filterOf(page).getByRole("link", { name: "One-offs 0" }).click();
  await expect(page.getByRole("heading", { name: "Every one-off is archived" })).toBeVisible();

  const only = hubOf(demo).plans.filter(({ name }) => name === "platform-migration.md");
  change(demo, { plans: only });
  await filterOf(page).getByRole("link", { name: "Plans 0" }).click();
  await expect(page.getByRole("heading", { name: "Every plan is archived" })).toBeVisible();
  await stillOf(page).click();
  await expect(page.getByText("Every plan with a slice left to build is archived.")).toBeVisible();
});

test("a link to an archived plan opens it in the archived view, and one to a plan that is back opens the timeline", async ({ page }) => {
  await page.goto(HUB);
  await archive(page, legacy);
  await expect(lineOf(page, legacy)).toBeVisible();
  await page.goto(`${HUB}&plan=legacy-sync.md&type=activity`);
  await expect(page).toHaveURL(`${HUB}&plan=legacy-sync.md&only=archived`);
  await expect(titleOf(page, "legacy-sync")).toHaveAttribute("aria-expanded", "true");
  await expect(titleOf(page, "legacy-sync")).toBeInViewport();

  // Bringing back the open plan closes it, and one Back press does not reopen it.
  await page.getByRole("button", { name: `Bring back ${legacy}` }).click();
  await expect(lineOf(page, legacy)).toContainText(BACK);
  await expect(page).toHaveURL(ARCHIVED);
  await page.goto(`${ARCHIVED}&plan=legacy-sync.md`);
  await expect(page).toHaveURL(`${HUB}&plan=legacy-sync.md`);
  await expect(titleOf(page, "legacy-sync")).toHaveAttribute("aria-expanded", "true");
});

test("archiving an open plan closes it, and Undo gives its row back", async ({ page }) => {
  await page.goto(HUB);
  await titleOf(page, "initial-release").click();
  await expect(page).toHaveURL(`${HUB}&plan=initial-release.md`);
  await archive(page, "Initial project setup and baseline checks");
  await expect(undoOf(page, "Initial project setup and baseline checks")).toBeFocused();
  await expect(page).toHaveURL(HUB);
  await expect(undoOf(page, "Initial project setup and baseline checks")).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(titleOf(page, "initial-release")).toBeFocused();
  await expect(titleOf(page, "initial-release")).toHaveAttribute("aria-expanded", "false");
});

test("another window's archive leaves a line here with its Undo, and takes no focus away", async ({ page }) => {
  await page.goto(HUB);
  await titleOf(page, "legacy-sync").focus();
  const other = await page.context().newPage();
  await other.goto(HUB);
  await archive(other, legacy);
  await expect(lineOf(other, legacy)).toBeVisible();
  const below = page.locator('[data-plan="initial-release.md"]');
  const before = await boxOf(below, "the row below");
  await lookAgain(page);
  await expect(lineOf(page, legacy)).toContainText(WORDS);
  await expect(undoOf(page, legacy)).toBeFocused();
  // Nothing moves under the pointer.
  expect((await boxOf(below, "the row below")).y).toBe(before.y);

  // Brought back over there, the row is here again. An Undo that no longer holds writes nothing.
  await undoOf(other, legacy).click();
  await expect(planOf(other, "legacy-sync")).toBeVisible();
  const writes = writesOf(page);
  await undoOf(page, legacy).click();
  await expect(titleOf(page, "legacy-sync")).toBeFocused();
  expect(writes).toEqual([]);
});

test("a choice that was not saved says so with its row over a change of filter, and Try again saves it", async ({ page, problems }) => {
  await page.goto(HUB);
  await page.route("**/api/hub-items/archive", (route) => route.abort());
  await archive(page, legacy);
  await expect(planOf(page, "legacy-sync")).toContainText("Not saved. Your PC did not answer.");
  await expect(page.getByRole("button", { name: `Try again for ${legacy}` })).toBeFocused();
  await filterOf(page).getByRole("link", { name: /^Plans/ }).click();
  await expect(planOf(page, "legacy-sync")).toContainText("Not saved.");
  await page.unroute("**/api/hub-items/archive");
  await page.getByRole("button", { name: `Try again for ${legacy}` }).click();
  await expect(lineOf(page, legacy)).toContainText(WORDS);

  // An Undo that fails says so in the line.
  await page.route("**/api/hub-items/bring-back", (route) => route.abort());
  await undoOf(page, legacy).click();
  await expect(lineOf(page, legacy)).toContainText("Not saved. Your PC did not answer.");
  await page.unroute("**/api/hub-items/bring-back");
  await page.getByRole("button", { name: `Try again for ${legacy}` }).click();
  await expect(planOf(page, "legacy-sync")).toBeVisible();
  await expect(planOf(page, "legacy-sync")).not.toContainText("Not saved.");
  problems.length = 0;
});

test("a choice that was not saved does not take its row into the other view", async ({ page, problems }) => {
  await page.goto(HUB);
  await archive(page, disk);
  await expect(lineOf(page, disk)).toContainText(WORDS);
  await page.route("**/api/hub-items/archive", (route) => route.abort());
  await archive(page, legacy);
  await expect(planOf(page, "legacy-sync")).toContainText("Not saved.");
  await archivedOf(page).click();
  await expect(oneOffOf(page, disk)).toBeVisible();
  await expect(page.locator("main [data-hub-stop]")).toHaveCount(1);

  await page.route("**/api/hub-items/bring-back", (route) => route.abort());
  await page.getByRole("button", { name: `Bring back ${disk}` }).click();
  await expect(oneOffOf(page, disk)).toContainText("Not saved.");
  await page.getByRole("link", { name: "Show everything" }).click();
  // Each line is still with its own row, where that row belongs.
  await expect(planOf(page, "legacy-sync")).toContainText("Not saved.");
  await expect(page.locator("[data-oneoff], [data-hub-left]").filter({ hasText: disk })).toHaveCount(0);
  await archivedOf(page).click();
  await expect(oneOffOf(page, disk)).toContainText("Not saved.");
  await page.unroute("**/api/hub-items/bring-back");
  await page.getByRole("button", { name: `Try again for ${disk}` }).click();
  await expect(lineOf(page, disk)).toContainText(BACK);
  problems.length = 0;
});

test("an earlier choice that was not saved gives way to what another window did in this view", async ({ page, problems }) => {
  await page.goto(HUB);
  await archive(page, disk);
  await expect(lineOf(page, disk)).toContainText(WORDS);
  await page.route("**/api/hub-items/archive", (route) => route.abort());
  await archive(page, legacy);
  await expect(planOf(page, "legacy-sync")).toContainText("Not saved.");
  await archivedOf(page).click();
  await expect(oneOffOf(page, disk)).toBeVisible();
  const other = await page.context().newPage();
  await other.goto(HUB);
  await archive(other, legacy);
  await expect(lineOf(other, legacy)).toContainText(WORDS);
  await lookAgain(page);
  await expect(planOf(page, "legacy-sync")).toBeVisible();
  await undoOf(other, legacy).click();
  await expect(planOf(other, "legacy-sync")).toBeVisible();
  await lookAgain(page);
  await expect(lineOf(page, legacy)).toContainText(BACK);
  await expect(undoOf(page, legacy)).toBeVisible();
  await expect(lineOf(page, legacy)).not.toContainText("Not saved.");
  problems.length = 0;
});

test("a choice about a one-off that another window took away offers nothing and sends nothing", async ({ page, problems }) => {
  await page.goto(HUB);
  await page.getByRole("button", { name: `Keep ${tidy} as a one-off` }).click();
  await expect(oneOffOf(page, tidy)).toBeVisible();
  await page.route("**/api/hub-items/archive", (route) => route.abort());
  await archive(page, tidy);
  await expect(oneOffOf(page, tidy)).toContainText("Not saved.");
  const other = await page.context().newPage();
  await other.goto(HUB);
  await choose(other, tidy, "Back to recent activity");
  await expect(activityOf(other, tidy)).toBeVisible();
  await lookAgain(page);
  await expect(activityOf(page, tidy)).toBeVisible();
  await expect(page.getByRole("button", { name: `Try again for ${tidy}` })).toHaveCount(0);

  await page.unroute("**/api/hub-items/archive");
  await archive(page, disk);
  await expect(lineOf(page, disk)).toContainText(WORDS);
  await archivedOf(page).click();
  await page.getByRole("button", { name: `Bring back ${disk}` }).click();
  await expect(lineOf(page, disk)).toContainText(BACK);
  await lookAgain(other);
  await remove(other, disk);
  await expect(oneOffOf(other, disk)).toHaveCount(0);
  const writes = writesOf(page);
  await undoOf(page, disk).click();
  await expect(page.getByText(`${disk} changed meanwhile, so nothing was done.`)).toBeAttached();
  await expect(lineOf(page, disk)).toHaveCount(0);
  expect(writes).toEqual([]);
  problems.length = 0;
});

test("one save at a time runs for a one-off, whatever the choices are", async ({ page }) => {
  await page.goto(HUB);
  await page.getByRole("button", { name: `Keep ${tidy} as a one-off` }).click();
  await expect(oneOffOf(page, tidy)).toBeVisible();
  const gate = Promise.withResolvers<undefined>();
  await page.route("**/api/hub-items/archive", async (route) => {
    await gate.promise;
    await route.continue();
  });
  const writes = writesOf(page);
  await archive(page, tidy);
  await expect.poll(() => writes.length).toBe(1);
  await choose(page, tidy, "Back to recent activity");
  gate.resolve(undefined);
  await expect(lineOf(page, tidy)).toContainText(WORDS);
  expect(writes).toEqual([expect.stringContaining("/archive")]);
});

test("the focus stays on the page when the last row goes without a line", async ({ page }) => {
  await page.goto(HUB);
  await archive(page, disk);
  await expect(lineOf(page, disk)).toContainText(WORDS);
  const other = await page.context().newPage();
  await other.goto(HUB);
  await archivedOf(page).click();
  await page.getByRole("button", { name: `Bring back ${disk}` }).focus();
  await other.goto(ARCHIVED);
  await other.getByRole("button", { name: `Bring back ${disk}` }).click();
  await expect(lineOf(other, disk)).toContainText(BACK);
  await other.goto(HUB);
  await remove(other, disk);
  await expect(oneOffOf(other, disk)).toHaveCount(0);
  await lookAgain(page);
  await expect(page.getByRole("heading", { name: "Nothing is archived" })).toBeVisible();
  await expect(stillOf(page)).toBeFocused();
});

test("a thread that waits keeps its row when the one-off of the same work is archived", async ({ page, demo }) => {
  await page.goto(HUB);
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn on T3 actions" }).click();
  const waiting = page.locator("[data-thread]").filter({ hasText: /waiting/i }).first();
  await expect(waiting).toBeVisible();
  const key = await waiting.getAttribute("data-thread");
  assert.ok(key);
  const name = await waiting.locator("bdi").innerText();
  const { activity } = hubOf(demo);
  assert.ok(activity);
  const title = "Answer about the waiting thread";
  change(demo, { activity: { ...activity, items: [...activity.items, { id: "waits", title, role: "Session", startedAt: null, notFound: null, sessions: [key] }] } });
  await page.getByRole("button", { name: `Choices for ${name}` }).click();
  const menu = page.getByRole("group", { name: `Choices for ${name}` });
  await menu.getByRole("button", { name: "Keep as one-off" }).click();
  await expect(filterOf(page).getByRole("link", { name: "One-offs 3" })).toBeVisible();
  // The thread's row offers no Archive, also not for what it stands for.
  await page.getByRole("button", { name: `Choices for ${name}` }).click();
  await expect(menu.getByRole("button")).toHaveText(["Attach to a plan…", "Back to recent activity"]);
  await page.keyboard.press("Escape");

  await filterOf(page).getByRole("link", { name: /^One-offs/ }).click();
  await archive(page, title);
  await expect(lineOf(page, title)).toBeVisible();
  await filterOf(page).getByRole("link", { name: /^All/ }).click();
  await expect(waiting).toBeVisible();
  await expect(page.locator(`[data-thread="${key}"]`)).toBeVisible();
  await expect(page.getByRole("button", { name: `Choices for ${name}` })).toHaveCount(0);
  // Neither it nor its activity comes back as a row of its own.
  await expect(page.locator("[data-oneoff], [data-activity], [data-hub-left]").filter({ hasText: title })).toHaveCount(0);
  await archivedOf(page).click();
  await expect(oneOffOf(page, title)).toBeVisible();
  await expect(page.locator("[data-thread]")).toHaveCount(0);
});

test("a renamed plan shows again, and its old name is not counted", async ({ page, demo }) => {
  await page.goto(HUB);
  await archive(page, legacy);
  await expect(archivedOf(page)).toHaveText("1 archived");
  const { plans } = hubOf(demo);
  change(demo, { plans: plans.map((plan) => plan.name === "legacy-sync.md" ? { ...plan, name: "polling-sync.md" } : plan) });
  await expect(planOf(page, "polling-sync")).toBeVisible();
  await expect(archivedOf(page)).toHaveCount(0);
  await expect(page.locator("[data-hub-left]")).toHaveCount(0);
});

test("archived one-offs can be brought back where the plans cannot be read", async ({ page, demo }) => {
  await page.goto(HUB);
  await archive(page, legacy);
  await expect(lineOf(page, legacy)).toBeVisible();
  demo.data.sections.set({ name: `hub:${harbor}`, data: { id: harbor, name: "Harbor", status: "unavailable", reason: "missing-folder" } });
  await expect(page.locator("[data-oneoff]")).toHaveCount(2);
  // The page cannot say which archived plans still exist, so no view gives an exact number.
  await expect(archivedOf(page)).toHaveText("Archived");
  await archive(page, disk);
  await expect(lineOf(page, disk)).toContainText(WORDS);
  await expect(archivedOf(page)).toHaveText("at least 1 archived");
  await archivedOf(page).click();
  await expect(archivedOf(page)).toHaveText("at least 1 archived");
  await expect(oneOffOf(page, disk)).toBeVisible();
  await expect(page.locator("[data-oneoff]")).toHaveCount(1);
  await expect(page.getByText("Archived plans are listed here once the plans can be read again.")).toBeVisible();
  await page.getByRole("button", { name: `Bring back ${disk}` }).click();
  await expect(lineOf(page, disk)).toContainText(BACK);
  await expect(archivedOf(page)).toHaveText("Archived");
  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(page.locator("[data-oneoff]")).toHaveCount(2);
  await expect(archivedOf(page)).toHaveText("Archived");
});

test("without an answer about the archive the plans show, and nothing claims that it is empty", async ({ page, problems }) => {
  await page.route("**/api/hub-items?*", (route) => route.fulfill({ json: { nonsense: true } }));
  await page.goto(ARCHIVED);
  await expect(page.getByText("Your PC did not say what you kept or archived.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing is archived" })).toHaveCount(0);
  await expect(archivedOf(page)).toHaveText("Archived");
  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(page.locator("[data-plan]")).toHaveCount(7);
  problems.length = 0;
});

test("a slow answer about the archive takes the plan out and hands its focus on, and brings a linked one into view", async ({ page }) => {
  await page.goto(HUB);
  await archive(page, legacy);
  await expect(lineOf(page, legacy)).toBeVisible();
  let gate = Promise.withResolvers<undefined>();
  await page.route("**/api/hub-items?*", async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.goto(HUB);
  await titleOf(page, "legacy-sync").focus();
  gate.resolve(undefined);
  await expect(planOf(page, "legacy-sync")).toHaveCount(0);
  await expect(titleOf(page, "initial-release")).toBeFocused();
  await expect(page.locator("[data-hub-left]")).toHaveCount(0);

  gate = Promise.withResolvers<undefined>();
  await page.goto(`${HUB}&plan=legacy-sync.md`);
  await expect(titleOf(page, "legacy-sync")).toHaveAttribute("aria-expanded", "true");
  gate.resolve(undefined);
  await expect(page).toHaveURL(`${HUB}&plan=legacy-sync.md&only=archived`);
  await expect(titleOf(page, "legacy-sync")).toHaveAttribute("aria-expanded", "true");
  await expect(titleOf(page, "legacy-sync")).toBeInViewport();
});

test("the keyboard moves through lines and archived rows, and large text fits", async ({ page }) => {
  await page.goto(HUB);
  await archive(page, migration);
  await expect(undoOf(page, migration)).toBeFocused();
  await page.keyboard.press("j");
  await page.keyboard.press("k");
  await expect(undoOf(page, migration)).toBeFocused();
  await archivedOf(page).press("Enter");
  await expect(titleOf(page, "platform-migration")).toBeVisible();
  await page.keyboard.press("j");
  await expect(titleOf(page, "platform-migration")).toBeFocused();
  await page.keyboard.press("/");
  await expect(stillOf(page)).toBeFocused();
  // The narrowest width that shows this page. With wider letters the app's own bar no longer fits, and the Hub does.
  const pastTheEdge = async () => {
    await page.evaluate("document.documentElement.style.letterSpacing = '0.12em'");
    const count = await page.evaluate("[...document.querySelectorAll('main *')].filter((one) => one.getBoundingClientRect().right > document.documentElement.clientWidth).length");
    await page.evaluate("document.documentElement.style.letterSpacing = ''");
    return count;
  };
  await page.setViewportSize({ width: 701, height: 900 });
  await page.evaluate("document.documentElement.style.fontSize = '200%'");
  await expectSound(page, "hub archived view with large text");
  expect(await pastTheEdge()).toBe(0);
  await page.getByRole("button", { name: `Bring back ${migration}` }).click();
  await expect(lineOf(page, migration)).toContainText(BACK);
  await expectSound(page, "hub archived line with large text");
  expect(await pastTheEdge()).toBe(0);
});
