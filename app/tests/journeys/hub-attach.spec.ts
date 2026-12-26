import assert from "node:assert/strict";
import { existsSync } from "node:fs";

import { expect, type Locator, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { HubItems, seedItems } from "../../server/hub-items/index.ts";
import type { AvailableHub } from "../../shared/hub.ts";
import { PLAN_GONE } from "../../shared/hub-items.ts";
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
const cold = "Look into slow cold starts";
const tidy = "Tidy the release notes";
const disk = "Measure cache warm-up on a cold disk";
const status = "Sketch a quieter status page";
const [migration, warming, telemetry, legacy] = [
  "Platform migration and modular runtime boundaries across workspaces", "Incremental cache warming", "Telemetry export pipeline", "Legacy polling sync",
];

const activityOf = (page: Page, title: string) => page.locator("[data-activity]").filter({ hasText: title });
const oneOffOf = (page: Page, title: string) => page.locator("[data-oneoff]").filter({ hasText: title });
const planOf = (page: Page, name: string) => page.locator(`[data-plan="${name}.md"]`);
const titleOf = (row: Locator) => row.locator("[data-hub-stop]").first();
const filterOf = (page: Page, name: RegExp) => page.getByRole("navigation", { name: "Filter by type" }).getByRole("link", { name });
const menuButton = (page: Page, title: string) => page.getByRole("button", { name: `Choices for ${title}` });
const menuOf = async (page: Page, title: string) => {
  await menuButton(page, title).click();
  return page.getByRole("group", { name: `Choices for ${title}` });
};
const fieldOf = (page: Page) => page.getByRole("combobox", { name: "Find a plan to attach to" });
const undoOf = (row: Locator, title: string) => row.getByRole("button", { name: `Undo for ${title}` });
const lookAgain = (page: Page) => page.evaluate("dispatchEvent(new Event('focus'))");
const hasFocus = async (one: Locator) => await one.and(one.page().locator(":focus")).count() > 0;
const isFocusLost = (page: Page) => page.evaluate("document.activeElement === null || document.activeElement === document.body");

/** Opens the field for an item and types in it. */
async function find(page: Page, title: string, words = ""): Promise<Locator> {
  await (await menuOf(page, title)).getByRole("button", { name: /^Attach to a/ }).click();
  await expect(fieldOf(page)).toBeFocused();
  await page.keyboard.type(words);
  return page.getByRole("listbox", { name: "Plans" }).getByRole("option");
}

async function attach(page: Page, title: string, words: string): Promise<void> {
  await find(page, title, words);
  await page.keyboard.press("Enter");
  await expect(fieldOf(page)).toHaveCount(0);
}

/** The last choice of a kept item's menu, with its second line. */
const ARCHIVE = /^Archive/;
const lineOf = (page: Page, title: string) => page.locator("[data-hub-left]").filter({ hasText: title });
const archivedOf = (page: Page) => page.getByRole("navigation", { name: "Narrow the Hub" }).getByRole("link", { name: /archived$/ });
const archive = async (page: Page, title: string) => { await (await menuOf(page, title)).getByRole("button", { name: ARCHIVE }).click(); };
const ring = (color: string) => new RegExp(`ring-${color}`);
/** Plans of the open list whose text is higher than their row, or that lie on the one before. */
const cramped = (page: Page) => page.evaluate(`[...document.querySelectorAll("[role=listbox] [role=option]")].filter((one) =>
  one.scrollHeight > one.clientHeight + 1 || (one.previousElementSibling?.getBoundingClientRect().bottom ?? -Infinity) > one.getBoundingClientRect().top + 0.5
).map((one) => one.textContent)`);

/** Changes the Hub on the server, which sends it to the page. */
function editHub(demo: DemoServer, change: (hub: AvailableHub) => Partial<AvailableHub>): void {
  const hub = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(hub && isHubSection(hub) && hub.data.status === "available");
  demo.data.sections.set({ name: `hub:${harbor}`, data: { ...hub.data, ...change(hub.data) } });
}
const loseActivity = (demo: DemoServer, title: string) => {
  editHub(demo, ({ activity }) => ({ activity: { partial: false, items: activity?.items.filter((one) => one.title !== title) ?? [] } }));
};

test("attaches recent activity, moves it, detaches it, and undoes each @smoke", async ({ page }) => {
  await page.goto(HUB);
  const migrationRow = planOf(page, "platform-migration");
  await expect(page.locator("[data-hub-attached]")).toHaveCount(1);
  await expect(planOf(page, "broken-slice")).toContainText("1 one-off attached");

  const options = await find(page, cold);
  await expect(options).toHaveCount(7);
  await expect(options.first()).toHaveText(/^Platform migration.*active · Dec 18$/);
  // Replaced plans come last, also after those without a start date.
  await expect(options.nth(5)).toContainText("start date unknown");
  await expect(options.last()).toHaveText(/^Legacy polling sync ?superseded · Dec 14$/);
  await expectSound(page, "hub with the field that finds a plan");
  await fieldOf(page).fill("nothing like it");
  await expect(options).toHaveText(["No plan has “nothing like it” in its name."]);
  await page.keyboard.press("Enter");
  await fieldOf(page).fill("MIGRATION platform");
  await options.first().click();

  const row = oneOffOf(page, cold);
  await expect(row).toContainText(`Attached to${migration}`);
  await expect(undoOf(row, cold)).toBeFocused();
  await expect(activityOf(page, cold)).toHaveCount(0);
  await expect(migrationRow).toContainText("1 one-off attached");
  await expect(filterOf(page, /^One-offs 3/)).toBeVisible();

  await undoOf(row, cold).click();
  await expect(activityOf(page, cold)).toBeVisible();
  await expect(titleOf(activityOf(page, cold))).toBeFocused();
  await expect(migrationRow).not.toContainText("attached");

  await attach(page, cold, "platform");
  await expect(row).toContainText(`Attached to${migration}`);
  // Moving it offers every plan but its own, and Undo gives back the one before.
  await expect(await find(page, cold)).toHaveCount(6);
  await page.keyboard.type("telemetry");
  await page.keyboard.press("Enter");
  await expect(row).toContainText(`Attached to${telemetry}`);
  await expect(migrationRow).not.toContainText("attached");
  await undoOf(row, cold).click();
  await expect(row).toContainText(`Attached to${migration}`);
  await expect(undoOf(row, cold)).toHaveCount(0);

  await expect((await menuOf(page, cold)).getByRole("button")).toHaveText(["Attach to another plan…", "Detach", ARCHIVE]);
  await page.getByRole("button", { name: "Detach" }).click();
  await expect(row).toContainText("Detached. It is a one-off again.");
  await expect(row).toContainText("No plan");
  await undoOf(row, cold).click();
  await expect(row).toContainText(`Attached to${migration}`);

  // It is kept on the PC, and the Undo goes with the view.
  await page.reload();
  await expect(row).toContainText(`Attached to${migration}`);
  await expect(undoOf(row, cold)).toHaveCount(0);
  await expectSound(page, "hub with an attached item");
});

test("an attached item changes nothing else about its plan or the project", async ({ page }) => {
  await page.goto(HUB);
  const plan = planOf(page, "initial-release");
  await expect(plan).toContainText("Relied on by at least 3 slices in at least 3 plans, at least 2 still open");
  const [before, summary] = [await plan.innerText(), await page.locator("main header").first().innerText()];
  await attach(page, cold, "initial");
  await expect(plan).toContainText("1 one-off attached");
  expect((await plan.innerText()).replace(/\s*1 one-off attached/, "")).toBe(before);
  expect(await page.locator("main header").first().innerText()).toBe(summary);
});

test("the field and an attached item fit the mockup's widths", async ({ page }, testInfo) => {
  const capture = async (name: string, ...widths: number[]) => {
    for (const width of widths) {
      // A tall window, because a picture of the full page makes the window tiny for a moment, which ends the view.
      await page.setViewportSize({ width, height: 1900 });
      await page.evaluate("scrollTo(0, 0)");
      await testInfo.attach(`hub-attach-${name}-${String(width)}.png`, { body: await page.screenshot(), contentType: "image/png" });
      await expectSound(page, `hub ${name} at ${String(width)}`);
    }
  };
  await page.goto(HUB);
  await find(page, cold);
  await capture("field", 728, 1280);
  await page.keyboard.type("platform");
  await page.keyboard.press("Enter");
  await expect(undoOf(oneOffOf(page, cold), cold)).toBeVisible();
  await planOf(page, "broken-slice").getByText("1 one-off attached").click();
  // In the narrowest the PC's page says to use a wider window.
  await capture("attached", 728, 1280, 390);
});

test("only the keyboard: finds a plan, attaches, follows both links and detaches", async ({ page }) => {
  const press = async (...keys: string[]) => { for (const key of keys) await page.keyboard.press(key); };
  /** Opens the menu, whose first choice then has the focus, and takes the second one. */
  const second = async (first: RegExp) => {
    await press("Enter");
    await expect(page.getByRole("group", { name: `Choices for ${cold}` }).getByRole("button", { name: first })).toBeFocused();
    await press("ArrowDown", "Enter");
  };
  await page.goto(HUB);
  await expect(activityOf(page, cold)).toBeVisible();
  await titleOf(planOf(page, "platform-migration")).focus();
  for (let tries = 0; tries < 12 && !await hasFocus(titleOf(activityOf(page, cold))); tries += 1) await press("j");
  await expect(titleOf(activityOf(page, cold))).toBeFocused();
  await press("Tab", "Tab");
  await expect(menuButton(page, cold)).toBeFocused();
  await second(/^Keep/);
  await expect(fieldOf(page)).toBeFocused();
  // Letters and the slash are text here, and Escape closes the field alone.
  await press("j", "k", "/", "n");
  await expect(fieldOf(page)).toHaveValue("jk/n");
  await press("Escape");
  await expect(fieldOf(page)).toHaveCount(0);
  await expect(menuButton(page, cold)).toBeFocused();
  await second(/^Keep/);
  await expect(fieldOf(page)).toHaveValue("");

  const marked = page.getByRole("option", { selected: true });
  await expect(marked).toContainText(migration);
  await press("ArrowUp");
  await expect(marked).toContainText(legacy);
  await expect(marked).toBeInViewport();
  await expect(fieldOf(page)).toHaveAttribute("aria-activedescendant", await marked.getAttribute("id") ?? "none");
  await press("ArrowDown", "ArrowDown");
  await expect(marked).not.toContainText(migration);
  await page.keyboard.type("cache");
  await expect(marked).toContainText(warming);
  await press("Enter");
  const row = oneOffOf(page, cold);
  await expect(row).toContainText(`Attached to${warming}`);
  await expect(undoOf(row, cold)).toBeFocused();

  await press("Shift+Tab");
  await expect(row.getByRole("link", { name: warming })).toBeFocused();
  await press("Enter");
  const plan = planOf(page, "broken-slice");
  await expect(titleOf(plan)).toHaveAttribute("aria-expanded", "true");
  await expect(titleOf(plan)).toBeFocused();
  await expect(plan.getByRole("button", { name: disk })).toBeVisible();
  await expect(page).toHaveURL(/plan=broken-slice\.md/);
  while (!await hasFocus(plan.getByRole("button", { name: cold }))) await press("Tab");
  await press("Enter");
  await expect(titleOf(row)).toBeFocused();
  await expect(row).toBeInViewport();
  while (!await hasFocus(menuButton(page, cold))) await press("Tab");
  await second(/^Attach/);
  await expect(row).toContainText("Detached.");
  await expect(undoOf(row, cold)).toBeFocused();
  await press("Enter");
  await expect(row).toContainText(`Attached to${warming}`);
  await expect(titleOf(row)).toBeFocused();
});

test("links between an item and its plan leave a filter that hides the other, and Back returns to it", async ({ page }) => {
  await page.goto(`${HUB}&type=oneoff`);
  await expect(page.locator("[data-oneoff]")).toHaveCount(2);
  await oneOffOf(page, disk).getByRole("link", { name: warming }).click();
  const plan = planOf(page, "broken-slice");
  await expect(titleOf(plan)).toBeFocused();
  await expect(plan).toBeInViewport();
  await expect(filterOf(page, /^All/)).toHaveAttribute("aria-current", "true");
  await page.goBack();
  await expect(page.locator("[data-plan]")).toHaveCount(0);
  await expect(oneOffOf(page, disk)).toBeVisible();

  await filterOf(page, /^Plans/).click();
  await plan.getByText("1 one-off attached").click();
  await plan.getByRole("button", { name: disk }).click();
  await expect(titleOf(oneOffOf(page, disk))).toBeFocused();
  await expect(oneOffOf(page, disk)).toHaveClass(/ring-sky/);
  await expect(filterOf(page, /^All/)).toHaveAttribute("aria-current", "true");
  await page.getByRole("heading", { level: 2, name: "Harbor" }).click();
  await expect(oneOffOf(page, disk)).not.toHaveClass(/ring-sky/);

  // With another plan open, the link takes its place, so one Back closes either.
  await titleOf(planOf(page, "platform-migration")).click();
  await oneOffOf(page, disk).getByRole("link", { name: warming }).click();
  await expect(titleOf(plan)).toHaveAttribute("aria-expanded", "true");
  await page.goBack();
  await expect(page.locator('main [data-hub-stop][aria-expanded="true"]')).toHaveCount(0);
});

test("a plan that was renamed is named as not found, and the item can be attached again and given back", async ({ page, demo }) => {
  await page.goto(HUB);
  const row = oneOffOf(page, status);
  await expect(row).toContainText("Plan not found: quiet-status");
  await expect(row.getByRole("link", { name: /^Open in T3 Code/ })).toBeVisible();
  await attach(page, status, "early");
  await expect(row).toContainText("Attached toEarly architecture notes");
  await undoOf(row, status).click();
  await expect(row).toContainText("Plan not found: quiet-status");

  // A rename while the page is open, and back.
  await expect(oneOffOf(page, disk)).toContainText(`Attached to${warming}`);
  const rename = (from: string, to: string) => { editHub(demo, ({ plans }) => ({ plans: plans.map((plan) => plan.name === from ? { ...plan, name: to } : plan) })); };
  rename("broken-slice.md", "warming.md");
  await expect(oneOffOf(page, disk)).toContainText("Plan not found: broken-slice");
  await expect(page.locator("[data-hub-attached]")).toHaveCount(0);
  rename("warming.md", "broken-slice.md");
  await expect(planOf(page, "broken-slice")).toContainText("1 one-off attached");
});

test("a replaced or archived plan can be chosen and says so, and an archived one-off is left out", async ({ page, demo }) => {
  const items = new HubItems(demo.data.database);
  items.archive(harbor, { plan: "contradiction.md" }, () => true);
  await page.goto(HUB);
  await expect(await find(page, tidy, "telemetry")).toHaveText([/complete · archived · Dec 15$/]);
  await fieldOf(page).fill("legacy");
  await page.keyboard.press("Enter");
  await expect(oneOffOf(page, tidy)).toContainText(`Attached to${legacy}`);
  await expect(planOf(page, "legacy-sync")).toContainText("1 one-off attached");
  items.archive(harbor, { item: "harbor-notes" }, () => true);
  await lookAgain(page);
  await expect(planOf(page, "legacy-sync")).not.toContainText("attached");
});

test("an attached one-off that is archived keeps its plan, and each Undo gives back its own choice", async ({ page }) => {
  await page.goto(HUB);
  await attach(page, disk, "telemetry");
  const row = oneOffOf(page, disk);
  await expect(undoOf(row, disk)).toBeFocused();
  await expect(planOf(page, "contradiction")).toContainText("1 one-off attached");
  await archive(page, disk);
  await expect(lineOf(page, disk)).toContainText("Archived. Nothing is deleted.");
  await expect(undoOf(lineOf(page, disk), disk)).toBeFocused();
  await expect(planOf(page, "contradiction")).not.toContainText("attached");
  // The line took the place of the one about the plan, so its Undo brings the item back and leaves it attached.
  await undoOf(lineOf(page, disk), disk).click();
  await expect(row).toContainText(`Attached to${telemetry}`);
  await expect(undoOf(row, disk)).toHaveCount(0);
  await expect(titleOf(row)).toBeFocused();
  await expect(planOf(page, "contradiction")).toContainText("1 one-off attached");

  await archive(page, disk);
  await archivedOf(page).click();
  await expect(row).toContainText("Archived");
  await expect(row.getByText("Attached to")).toHaveCount(0);
  await expect(menuButton(page, disk)).toHaveCount(0);
  await page.getByRole("button", { name: `Bring back ${disk}` }).click();
  await expect(undoOf(lineOf(page, disk), disk)).toBeFocused();
  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(row).toContainText(`Attached to${telemetry}`);
});

test("another window's archive takes the place of a line about a plan, which is back with the row", async ({ page }) => {
  await page.goto(HUB);
  await attach(page, disk, "telemetry");
  const row = oneOffOf(page, disk);
  await expect(undoOf(row, disk)).toBeFocused();
  const other = await page.context().newPage();
  await other.goto(HUB);
  await archive(other, disk);
  await expect(undoOf(lineOf(other, disk), disk)).toBeVisible();
  await lookAgain(page);
  await expect(lineOf(page, disk)).toContainText("Archived. Nothing is deleted.");
  await expect(undoOf(lineOf(page, disk), disk)).toBeFocused();
  await undoOf(lineOf(other, disk), disk).click();
  await expect(oneOffOf(other, disk)).toBeVisible();
  await lookAgain(page);
  await expect(row).toContainText(`Attached to${telemetry}`);
  await undoOf(row, disk).click();
  await expect(row).toContainText(`Attached to${warming}`);

  // An open field goes with a row that another window archives.
  await find(page, disk, "early");
  await archive(other, disk);
  await expect(lineOf(other, disk)).toBeVisible();
  await lookAgain(page);
  await expect(fieldOf(page)).toHaveCount(0);
  await expect(undoOf(lineOf(page, disk), disk)).toBeFocused();
});

test("links lead between a one-off and an archived plan, over the two views", async ({ page }) => {
  await page.goto(HUB);
  await archive(page, warming);
  await expect(lineOf(page, warming)).toBeVisible();
  const row = oneOffOf(page, disk);
  await expect(row).toContainText(`Attached to${warming}`);
  // The plan's line is still at its place here, and the link goes to its row in the other view.
  await row.getByRole("link", { name: warming }).click();
  const plan = planOf(page, "broken-slice");
  await expect(page).toHaveURL(`${HUB}&plan=broken-slice.md&only=archived`);
  await expect(titleOf(plan)).toBeFocused();
  await expect(titleOf(plan)).toHaveAttribute("aria-expanded", "true");
  await plan.getByRole("button", { name: disk }).click();
  await expect(page).toHaveURL(HUB);
  await expect(titleOf(row)).toBeFocused();
  await expect(row).toHaveClass(ring("sky"));
  await page.goBack();
  await expect(titleOf(plan)).toHaveAttribute("aria-expanded", "true");
  await page.goBack();
  await expect(row).toBeVisible();

  // It can be attached to an archived plan, and that does not bring the plan back.
  await expect(await find(page, tidy, "incremental")).toHaveText([/active · archived · Dec 16$/]);
  await page.keyboard.press("Enter");
  await expect(oneOffOf(page, tidy)).toContainText(`Attached to${warming}`);
  await expect(plan).toHaveCount(0);
  await archivedOf(page).click();
  await expect(plan).toContainText("2 one-offs attached");
});

test("one save at a time runs for a one-off, be it about its plan or its archive", async ({ page }) => {
  await page.goto(HUB);
  await expect(oneOffOf(page, disk)).toBeVisible();
  const gate = Promise.withResolvers<undefined>();
  const writes: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST" && request.url().includes("/api/hub-items/")) writes.push(new URL(request.url()).pathname); });
  await page.route("**/api/hub-items/attach", async (route) => {
    await gate.promise;
    await route.continue();
  });
  await attach(page, disk, "telemetry");
  await expect.poll(() => writes).toEqual(["/api/hub-items/attach"]);
  await archive(page, disk);
  gate.resolve(undefined);
  await expect(oneOffOf(page, disk)).toContainText(`Attached to${telemetry}`);
  await expect(lineOf(page, disk)).toHaveCount(0);
  expect(writes).toEqual(["/api/hub-items/attach"]);
});

test("a menu at the lower edge of the window opens inside it, with every choice in the mockup's order", async ({ page }) => {
  await page.goto(HUB);
  await expect(oneOffOf(page, disk)).toBeVisible();
  await page.evaluate(`{ const button = document.querySelector('[aria-label="Choices for ${disk}"]'); scrollBy(0, button.getBoundingClientRect().bottom - innerHeight + 8); }`);
  const menu = await menuOf(page, disk);
  await expect(menu.getByRole("button")).toHaveText(["Attach to another plan…", "Detach", "Remove…", "ArchiveHides it here. Deletes nothing."]);
  const { y, height } = await boxOf(menu, "the menu");
  expect(y).toBeGreaterThanOrEqual(0);
  expect(y + height).toBeLessThanOrEqual(await page.evaluate<number>("innerHeight"));
});

test("the focus stays on the page when attaching takes the last row out of a filter", async ({ page, demo }) => {
  editHub(demo, ({ activity }) => ({ activity: { partial: false, items: activity?.items.filter(({ title }) => title === cold) ?? [] } }));
  await page.goto(`${HUB}&type=activity`);
  await expect(page.locator("[data-activity]")).toHaveCount(1);
  await find(page, cold, "telemetry");
  const other = await page.context().newPage();
  await other.goto(HUB);
  await attach(other, cold, "telemetry");
  await expect(undoOf(oneOffOf(other, cold), cold)).toBeVisible();
  // The other window did the same, so this press leaves no line and nothing holds the row here.
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-hub-row]")).toHaveCount(0);
  await expect(filterOf(page, /^Recent activity 0/)).toBeFocused();
});

test("the same choice in two windows is one, and another one is never overwritten", async ({ page }) => {
  await page.goto(HUB);
  await find(page, disk, "telemetry");
  const other = await page.context().newPage();
  await other.goto(HUB);
  await attach(other, disk, "telemetry");
  await expect(oneOffOf(other, disk)).toContainText(`Attached to${telemetry}`);
  await page.keyboard.press("Enter");
  await expect(oneOffOf(page, disk)).toContainText(`Attached to${telemetry}`);
  // Only the first press changed the item. Make a move here before testing a stale Undo.
  await expect(undoOf(oneOffOf(page, disk), disk)).toHaveCount(0);
  await expect(titleOf(oneOffOf(page, disk))).toBeFocused();
  await attach(page, disk, "legacy");
  await expect(undoOf(oneOffOf(page, disk), disk)).toBeFocused();
  await lookAgain(other);
  await expect(oneOffOf(other, disk)).toContainText(legacy);

  // The other window moves it on. This one still shows the Undo, which then does nothing.
  await attach(other, disk, "early");
  await expect(oneOffOf(other, disk)).toContainText("Attached toEarly");
  await undoOf(oneOffOf(page, disk), disk).click();
  await expect(oneOffOf(page, disk)).toContainText("Attached toEarly");
  await expect(undoOf(oneOffOf(page, disk), disk)).toHaveCount(0);
  await expect(titleOf(oneOffOf(page, disk))).toBeFocused();

  // An Undo that has the focus goes when another window changed the item, and the focus stays in the row.
  await attach(page, disk, "telemetry");
  await expect(undoOf(oneOffOf(page, disk), disk)).toBeFocused();
  await lookAgain(other);
  await (await menuOf(other, disk)).getByRole("button", { name: "Detach" }).click();
  await expect(oneOffOf(other, disk)).toContainText("Detached.");
  await lookAgain(page);
  await expect(oneOffOf(page, disk)).toContainText("No plan");
  await expect(titleOf(oneOffOf(page, disk))).toBeFocused();
});

test("recent activity that another window attached to the same plan first gets no Undo here", async ({ page }) => {
  await page.goto(HUB);
  await find(page, cold, "telemetry");
  const other = await page.context().newPage();
  await other.goto(HUB);
  await attach(other, cold, "telemetry");
  await expect(undoOf(oneOffOf(other, cold), cold)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(oneOffOf(page, cold)).toContainText(`Attached to${telemetry}`);
  await expect(titleOf(oneOffOf(page, cold))).toBeFocused();
  await expect(undoOf(oneOffOf(page, cold), cold)).toHaveCount(0);
  await expect((await menuOf(page, cold)).getByRole("button")).toHaveText(["Attach to another plan…", "Detach", ARCHIVE]);
});

test("a plan that is gone at the press says so, offers no Try again, and leaves the item where it is", async ({ page, problems }) => {
  const words = "The Hub does not have this plan any more, so nothing was attached to it.";
  await page.goto(HUB);
  // The page still shows the plan that the server has lost.
  await page.route(/\/api\/hub-items\/(attach|keep)$/, (route) => route.fulfill({ status: 409, json: { error: { code: PLAN_GONE, message: words } } }));
  await attach(page, disk, "telemetry");
  const row = oneOffOf(page, disk);
  await expect(row).toContainText(words);
  await expect(row).toContainText(`Attached to${warming}`);
  await expect(row.getByRole("button", { name: /^(Try again|Undo) for/ })).toHaveCount(0);
  await expect(titleOf(row)).toBeFocused();
  await attach(page, cold, "telemetry");
  await expect(activityOf(page, cold)).toContainText(words);
  await expect(activityOf(page, cold)).toContainText("No plan recorded");
  await expectSound(page, "hub with a plan that is gone");
  // It ends with the view, like what a choice did.
  await filterOf(page, /^One-offs/).click();
  await expect(row).toContainText(`Attached to${warming}`);
  await expect(row).not.toContainText(words);
  problems.length = 0;
});

test("a field closes when a thread's row takes its item, and does not come back with the item's row", async ({ page }) => {
  await page.goto(HUB);
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn on T3 actions" }).click();
  const thread = page.locator("[data-thread]").filter({ hasText: "The Hub shows the wrong start date" });
  const invented = page.getByRole("group", { name: "How the invented T3 Code behaves" });
  await expect(thread).toBeVisible();
  await invented.getByRole("button", { name: "is closed" }).click();
  await find(page, cold, "early");
  await invented.getByRole("button", { name: "answers" }).click();
  await expect(thread).toBeVisible();
  await expect(fieldOf(page)).toHaveCount(0);
  await invented.getByRole("button", { name: "is closed" }).click();
  await expect(activityOf(page, cold)).toBeVisible();
  await expect(fieldOf(page)).toHaveCount(0);
});

test("an open field keeps what was typed when another window keeps the activity, and goes with its item", async ({ page, demo }) => {
  await page.goto(HUB);
  await find(page, cold, "telem");
  const items = new HubItems(demo.data.database);
  const other = await page.context().newPage();
  await other.goto(HUB);
  await activityOf(other, cold).getByRole("button", { name: `Keep ${cold} as a one-off` }).click();
  await expect(oneOffOf(other, cold)).toBeVisible();
  await lookAgain(page);
  await expect(oneOffOf(page, cold)).toBeVisible();
  await expect(fieldOf(page)).toHaveValue("telem");
  await expect(fieldOf(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(oneOffOf(page, cold)).toContainText(`Attached to${telemetry}`);
  // It was a one-off before, so Undo detaches it and does not take it back to recent activity.
  await undoOf(oneOffOf(page, cold), cold).click();
  await expect(oneOffOf(page, cold)).toContainText("No plan");

  await find(page, cold, "telem");
  loseActivity(demo, cold);
  items.forget(harbor, "harbor-session", null);
  await lookAgain(page);
  await expect(oneOffOf(page, cold)).toHaveCount(0);
  await expect(fieldOf(page)).toHaveCount(0);
  expect(await isFocusLost(page)).toBe(false);

  // A change of the view closes it too.
  await find(page, tidy, "telem");
  await filterOf(page, /^Recent activity/).click();
  await expect(activityOf(page, tidy)).toBeVisible();
  await expect(fieldOf(page)).toHaveCount(0);
});

test("an Undo never deletes an item whose record is gone, nor takes it from a plan", async ({ page, demo }) => {
  await page.goto(HUB);
  await attach(page, cold, "early");
  await expect(undoOf(oneOffOf(page, cold), cold)).toBeFocused();
  loseActivity(demo, cold);
  await expect(undoOf(oneOffOf(page, cold), cold)).toHaveCount(0);
  await expect(oneOffOf(page, cold)).toContainText("Attached toEarly");
  await expect(titleOf(oneOffOf(page, cold))).toBeFocused();
  await expect((await menuOf(page, cold)).getByRole("button")).toHaveText(["Attach to another plan…", "Detach", "Remove…", ARCHIVE]);
  await page.keyboard.press("Escape");

  // This window still shows it as kept without a plan, and its Undo would forget it.
  await activityOf(page, tidy).getByRole("button", { name: `Keep ${tidy} as a one-off` }).click();
  await expect(undoOf(oneOffOf(page, tidy), tidy)).toBeFocused();
  new HubItems(demo.data.database).attach(harbor, "harbor-notes", { plan: "early-notes.md", was: null }, () => true);
  await page.keyboard.press("Enter");
  await expect(oneOffOf(page, tidy)).toContainText("Attached toEarly");
});

test("a choice that was not saved says so with its row, and Try again saves it", async ({ page, problems }) => {
  await page.goto(HUB);
  await page.route("**/api/hub-items/attach", (route) => route.abort());
  await attach(page, disk, "telemetry");
  const row = oneOffOf(page, disk);
  await expect(row).toContainText("Not saved. Your PC did not answer.");
  await expect(row.getByRole("button", { name: `Try again for ${disk}` })).toBeFocused();
  await filterOf(page, /^One-offs/).click();
  await expect(row).toContainText("Not saved.");
  await page.unroute("**/api/hub-items/attach");
  problems.length = 0;
  await row.getByRole("button", { name: `Try again for ${disk}` }).click();
  await expect(row).toContainText(`Attached to${telemetry}`);
});

test("a choice that was not saved gives way to where another window took the item", async ({ page, problems }) => {
  await page.goto(HUB);
  const row = oneOffOf(page, disk);
  const again = page.getByRole("button", { name: `Try again for ${disk}` });
  const other = await page.context().newPage();
  await other.goto(HUB);
  await page.route("**/api/hub-items/attach", (route) => route.abort());
  await attach(page, disk, "telemetry");
  await expect(again).toBeFocused();
  problems.length = 0;
  // Nothing changed in the other window, so the line stays.
  await lookAgain(page);
  await expect(again).toBeFocused();
  await attach(other, disk, "early");
  await expect(oneOffOf(other, disk)).toContainText("Attached toEarly");
  await lookAgain(page);
  await expect(row).toContainText("Attached toEarly");
  await expect(row).not.toContainText("Not saved.");
  await expect(titleOf(row)).toBeFocused();

  // The other window made the very choice that failed here.
  await attach(page, disk, "telemetry");
  await expect(again).toBeFocused();
  problems.length = 0;
  await attach(other, disk, "telemetry");
  await expect(oneOffOf(other, disk)).toContainText(`Attached to${telemetry}`);
  await lookAgain(page);
  await expect(row).toContainText(`Attached to${telemetry}`);
  await expect(row).not.toContainText("Not saved.");
});

test("a choice that was not saved is not offered again for a one-off that another window archived", async ({ page, problems }) => {
  await page.goto(HUB);
  const row = oneOffOf(page, disk);
  await page.route("**/api/hub-items/attach", (route) => route.abort());
  await attach(page, disk, "telemetry");
  await expect(row).toContainText("Not saved.");
  problems.length = 0;
  const other = await page.context().newPage();
  await other.goto(HUB);
  await archive(other, disk);
  await expect(lineOf(other, disk)).toBeVisible();
  await lookAgain(page);
  await expect(lineOf(page, disk)).toContainText("Archived. Nothing is deleted.");
  await archivedOf(page).click();
  await expect(row).toContainText("Archived");
  await expect(row).not.toContainText("Not saved.");
  await expect(page.getByRole("button", { name: `Try again for ${disk}` })).toHaveCount(0);
});

test("a click on the focused Undo of a filter's last row leaves the focus on the page", async ({ page, demo }) => {
  editHub(demo, ({ activity }) => ({ activity: { partial: false, items: activity?.items.filter(({ title }) => title === cold) ?? [] } }));
  await page.goto(`${HUB}&type=activity`);
  await page.getByRole("button", { name: `Keep ${cold} as a one-off` }).click();
  const undo = page.getByRole("button", { name: `Undo for ${cold}` });
  await expect(undo).toBeFocused();
  // Another window attached it meanwhile, so the Undo does nothing, and the row leaves this filter with its line.
  const other = await page.context().newPage();
  await other.goto(HUB);
  await attach(other, cold, "telemetry");
  await expect(undoOf(oneOffOf(other, cold), cold)).toBeVisible();
  await undo.click();
  await expect(page.locator("[data-hub-row]")).toHaveCount(0);
  await expect(filterOf(page, /^Recent activity 0/)).toBeFocused();
});

test("a thread's row attaches the item that it stands for, says where it is, and is what the plan links to", async ({ page }) => {
  await page.goto(HUB);
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn on T3 actions" }).click();
  const thread = page.locator("[data-thread]").filter({ hasText: "The Hub shows the wrong start date" });
  await find(page, "The Hub shows the wrong start date", "early");
  await expect(page.getByRole("region", { name: `Attach ${cold} to a plan` })).toBeVisible();
  await expect(thread).toHaveClass(ring("edge-strong"));
  await page.keyboard.press("Enter");
  await expect(thread).toContainText(`${cold}Attached toEarly architecture notes`);
  await expect(undoOf(thread, cold)).toBeFocused();
  await expect(thread.getByText("Attached to")).toHaveCount(1);
  const plan = planOf(page, "early-notes");
  await plan.getByText("1 one-off attached").click();
  await plan.getByRole("button", { name: cold }).click();
  await expect(titleOf(thread)).toBeFocused();
  await expect(thread).toHaveClass(ring("sky"));
  await expectSound(page, "hub with a thread's attached item");
  await (await menuOf(page, "The Hub shows the wrong start date")).getByRole("button", { name: "Detach" }).click();
  await expect(thread).toContainText(`${cold}Detached.`);
});

test("without its plans the Hub names an item's plan, offers no other, and can detach it", async ({ page, demo }) => {
  demo.data.sections.set({ name: `hub:${harbor}`, data: { id: harbor, name: "Harbor", status: "unavailable", reason: "unreadable" } });
  await page.goto(HUB);
  const row = oneOffOf(page, disk);
  await expect(row).toContainText("Attached tobroken-slice");
  await expect(row.getByRole("link")).toHaveCount(0);
  await expect(oneOffOf(page, status)).toContainText("Attached toquiet-status");
  await expect((await menuOf(page, disk)).getByRole("button")).toHaveText(["Detach", ARCHIVE]);
  await page.getByRole("button", { name: "Detach" }).click();
  await expect(row).toContainText("Detached.");
});

test("a plan's list finds an item that the page had left out", async ({ page, demo }) => {
  const now = Date.now();
  seedItems(demo.data.database, harbor, Array.from({ length: 55 }, (_, index) => ({
    activity: { id: `many-${String(index)}`, title: `Kept work ${String(index)}`, role: "Session" as const, startedAt: new Date(now - index * 60_000).toISOString(), notFound: null },
    link: null, ...index === 54 ? { plan: "early-notes.md" } : {},
  })));
  await page.goto(HUB);
  await expect(oneOffOf(page, "Kept work 0")).toBeVisible();
  await expect(oneOffOf(page, "Kept work 54")).toHaveCount(0);
  await planOf(page, "early-notes").getByText("1 one-off attached").click();
  await planOf(page, "early-notes").getByRole("button", { name: "Kept work 54" }).click();
  await expect(titleOf(oneOffOf(page, "Kept work 54"))).toBeFocused();
});

test("a long plan name, and text at 200% with wide letters, stay readable inside the narrowest Hub", async ({ page, demo }) => {
  await page.setViewportSize({ width: 701, height: 900 });
  const long = `Incremental cache warming ${"for every workspace that shares a build machine ".repeat(4)}`.trim();
  editHub(demo, ({ plans }) => ({ plans: plans.map((plan) => plan.name === "broken-slice.md" ? { ...plan, title: long } : plan) }));
  await page.goto(HUB);
  await attach(page, cold, "platform");
  await expect(await find(page, tidy)).toHaveCount(7);
  await expect(page.getByRole("option", { name: long })).toBeVisible();
  expect(await cramped(page)).toEqual([]);
  await page.evaluate("document.documentElement.style.fontSize = '200%'");
  await planOf(page, "platform-migration").getByText("1 one-off attached").click();
  await expectSound(page, "hub with an open field and large text");
  // With wider letters the app's own bar no longer fits, and the Hub does.
  await page.evaluate("document.documentElement.style.letterSpacing = '0.12em'");
  const outside = await page.evaluate(`[...document.querySelectorAll("main *:not(.sr-only)")]
    .filter((one) => one.getBoundingClientRect().right > document.documentElement.clientWidth || (one.closest("[role=listbox]") !== null && one.scrollWidth > one.clientWidth + 1))
    .map((one) => one.outerHTML.slice(0, 120))`);
  expect(outside).toEqual([]);
  expect(await cramped(page)).toEqual([]);
});

test("a plan suggestion fits the approved widths and large text", async ({ page }, testInfo) => {
  await page.goto(HUB);
  await activityOf(page, cold).getByRole("button", { name: `Keep ${cold} as a one-off` }).click();
  await expect(oneOffOf(page, cold)).toContainText("Part of this plan?");
  await page.reload();
  const panel = page.getByRole("region", { name: `Suggested plan for ${cold}` });
  await expect(panel).toBeVisible();
  // Finish removes the approved mockup. Include its captures beside the result while it is here.
  const source = new URL("../../../docs/plans/mockups/hub-view/26.html", import.meta.url);
  const mockup = existsSync(source) ? await page.context().newPage() : null;
  await mockup?.emulateMedia({ colorScheme: "dark" });
  await mockup?.goto(source.href);
  if (mockup !== null) await expect(mockup.locator("html")).toHaveAttribute("data-theme", "dark");
  for (const width of [1280, 728, 390]) {
    for (const view of [page, mockup]) {
      if (view === null) continue;
      await view.setViewportSize({ width, height: 1650 });
      if (view === page && width === 390) await expect(page.getByText("Open the Hub on your PC")).toBeVisible();
      else await expect(view.getByText("Part of this plan?")).toBeVisible();
      await view.evaluate("scrollTo(0, 0)");
      await testInfo.attach(`hub-suggest-${view === page ? "result" : "mockup"}-${String(width)}.png`, { body: await view.screenshot(), contentType: "image/png" });
    }
  }
  await mockup?.close();
  await page.setViewportSize({ width: 701, height: 900 });
  await expect(panel).toBeVisible();
  await page.evaluate("document.documentElement.style.fontSize = '200%'");
  await expectSound(page, "a suggested plan with large text");
  await page.evaluate("document.documentElement.style.letterSpacing = '0.12em'");
  expect(await page.evaluate(`[...document.querySelectorAll("main *:not(.sr-only)")]
    .filter((one) => one.getBoundingClientRect().right > document.documentElement.clientWidth)
    .map((one) => one.outerHTML.slice(0, 120))`)).toEqual([]);
});

test("the suggestion explains the branch and each answer has Undo @smoke", async ({ page, demo }) => {
  await page.goto(HUB);
  const row = oneOffOf(page, cold);
  const panel = page.getByRole("region", { name: `Suggested plan for ${cold}` });
  const undo = undoOf(row, cold);
  const again = async () => { await (await menuOf(page, cold)).getByRole("button", { name: "Suggest a plan again" }).click(); };
  await expect(panel).toHaveCount(0);
  await activityOf(page, cold).getByRole("button", { name: `Keep ${cold} as a one-off` }).click();
  await expect(panel).toContainText("platform-migration-6");
  await expect(panel.getByRole("link")).toHaveText(migration);
  await expect(panel.getByRole("button")).toHaveText(["Attach", "Keep as one-off", "Not this plan"]);
  await expectSound(page, "suggested plan");
  for (const name of ["Not this plan", "Keep as one-off"]) {
    await panel.getByRole("button", { name }).click();
    await expect(panel).toHaveCount(0);
    await expect(undo).toBeFocused();
    await undo.click();
    await expect(panel).toBeVisible();
  }
  await panel.getByRole("button", { name: "Attach" }).click();
  await expect(row).toContainText(`Attached to${migration}`);
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(panel).toBeVisible();
  await attach(page, cold, "early");
  await (await menuOf(page, cold)).getByRole("button", { name: "Detach" }).click();
  await expect(undo).toBeFocused();
  await expect(panel).toHaveCount(0);
  await again();
  await expect(panel).toBeVisible();
  await undo.click();
  await expect(panel).toHaveCount(0);
  await (await menuOf(page, cold)).getByRole("button", { name: "Back to recent activity" }).click();
  await undoOf(activityOf(page, cold), cold).click();
  await expect(row).toBeVisible();
  await expect(panel).toHaveCount(0);
  await page.reload();
  await again();
  await expect(panel).toBeVisible();
  await filterOf(page, /^One-offs/).click();
  editHub(demo, ({ activity }) => ({ activity: { partial: true, items: activity?.items ?? [] } }));
  await expect(panel).toHaveCount(0);
  await expect(page.getByText(/the Hub suggests no plans/)).toBeVisible();
});

test("One-offs draws a pull suggestion with the first rows when the threads arrive shortly afterwards", async ({ page, demo }) => {
  editHub(demo, (hub) => {
    assert.ok(hub.activity);
    return {
      origin: { host: "github.com", repository: "example/demo" },
      slices: hub.slices.map((slice) => slice.ref === "platform-migration/6" ? { ...slice, prs: [{ number: 41, url: null }] } : slice),
      activity: { ...hub.activity, items: hub.activity.items.map((one) => ({ ...one, branches: [] })) },
    };
  });
  await page.goto(HUB);
  await activityOf(page, cold).getByRole("button", { name: `Keep ${cold} as a one-off` }).click();
  await expect(oneOffOf(page, cold)).toBeVisible();
  await page.getByRole("button", { name: "Turn on T3 actions" }).click();
  await expect(page.locator("[data-thread]").first()).toBeVisible();
  await page.addInitScript(`{
    const observer = new MutationObserver(() => {
      if (document.querySelector("[data-oneoff]") === null) return;
      observer.disconnect();
      document.documentElement.dataset["firstSuggestion"] = String(document.body.innerText.includes("T3 Code lists pull request #41"));
    });
    observer.observe(document, { subtree: true, childList: true });
  }`);
  await page.route("**/api/hub-threads?*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 70));
    await route.continue();
  });
  await page.goto(`${HUB}&type=oneoff`);
  await expect(oneOffOf(page, cold)).toContainText("T3 Code lists pull request #41 for this work. Slice 6 of this plan names it.");
  await expect(page.locator("html")).toHaveAttribute("data-first-suggestion", "true");
});

test("answering on the thread row survives a filter change, an archive and a second window", async ({ page, demo, problems }) => {
  await page.goto(HUB);
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn on T3 actions" }).click();
  const title = "The Hub shows the wrong start date";
  await (await menuOf(page, title)).getByRole("button", { name: "Keep as one-off" }).click();
  const thread = page.locator("[data-thread]").filter({ hasText: title });
  const panel = thread.getByRole("region", { name: `Suggested plan for ${cold}` });
  await expect(panel).toBeVisible();
  await page.route("**/api/hub-items/attach", (route) => route.abort());
  await panel.getByRole("button", { name: "Not this plan" }).click();
  const retry = thread.getByRole("button", { name: /Try again for/ });
  await expect(retry).toBeFocused();
  expect(problems.shift()).toContain("net::ERR_FAILED");
  await filterOf(page, /^Plans/).click();
  await filterOf(page, /^All/).click();
  await page.unroute("**/api/hub-items/attach");
  await retry.click();
  await expect(panel).toHaveCount(0);
  await undoOf(thread, cold).click();
  await expect(panel).toBeVisible();
  const other = await page.context().newPage();
  await other.goto(demo.link());
  await opened(other);
  await other.goto(HUB);
  await other.getByRole("button", { name: "Not this plan" }).click();
  await expect(other.getByRole("button", { name: `Undo for ${cold}` })).toBeFocused();
  // Still showing the old question here. The same answer twice is a no-op, not a conflict.
  const saved = page.waitForResponse("**/api/hub-items/attach");
  await panel.getByRole("button", { name: "Not this plan" }).click();
  expect(await (await saved).json()).toMatchObject({ changed: false });
  await expect(page.getByText(/changed meanwhile/)).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  await expect(undoOf(thread, cold)).toHaveCount(0);
  await (await menuOf(page, title)).getByRole("button", { name: "Suggest a plan again" }).click();
  await expect(panel).toBeVisible();
  await expect(undoOf(thread, cold)).toBeVisible();
  await lookAgain(other);
  await other.getByRole("region", { name: `Suggested plan for ${cold}` }).getByRole("button", { name: "Keep as one-off" }).click();
  await expect(other.getByRole("button", { name: `Undo for ${cold}` })).toBeFocused();
  await lookAgain(page);
  await expect(undoOf(thread, cold)).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  await (await menuOf(page, title)).getByRole("button", { name: "Suggest a plan again" }).click();
  await expect(panel).toBeVisible();
  await filterOf(page, /^One-offs/).click();
  await archive(page, cold);
  await expect(page.getByText("Part of this plan?")).toHaveCount(0);
  await undoOf(lineOf(page, cold), cold).click();
  await expect(oneOffOf(page, cold)).toContainText("Part of this plan?");
});
