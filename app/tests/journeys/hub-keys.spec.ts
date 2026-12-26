import assert from "node:assert/strict";
import { expect, type Locator, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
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
test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "The Hub opens on desktop widths."); });

const harbor = idOf(0xa4);
const HUB = `/hub?project=${harbor}`;
const PLAN = "platform-migration.md";

const stopsOf = (page: Page) => page.locator("main [data-hub-stop]");
const titleOf = (page: Page) => page.locator(`[data-plan="${PLAN}"] a[data-hub-stop][aria-expanded]`);
/** Recent activity shows once the kept items are read, which moves the rows below it. */
const settled = (page: Page) => expect(page.locator("[data-activity]").first()).toBeVisible();
const slicesOf = (page: Page) => page.locator(`[data-plan="${PLAN}"] [data-slice] [data-hub-stop]`);
const threadOf = (page: Page, title: string) => page.locator("[data-thread]").filter({ hasText: title });
const fieldOf = (page: Page) => page.getByRole("region", { name: "Start a thread" }).getByRole("textbox");
const keysOf = (page: Page) => page.locator("main [data-hub-keys]");

async function turnOn(page: Page): Promise<void> {
  await page.goto(HUB);
  await page.getByRole("region", { name: "T3 actions" }).getByRole("button", { name: "Turn on T3 actions" }).click();
  await expect(fieldOf(page)).toBeVisible();
  await expect(page.locator("[data-thread]")).toHaveCount(6);
}

/** The focus is on this element, and the person can see that it is. */
async function focused(target: Locator): Promise<void> {
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  await expect(target.and(target.page().locator(":focus-visible"))).toHaveCount(1);
}

/** Leaves the focus on nothing, as after a press beside every control. */
const away = (page: Page) => page.evaluate("document.activeElement instanceof HTMLElement && document.activeElement.blur()");

/** Whether the page took the press for itself. */
const taken = (page: Page, key: string, held: Record<string, boolean> = {}) => page.evaluate(
  `!document.activeElement.dispatchEvent(new KeyboardEvent("keydown", ${JSON.stringify({ key, ...held, bubbles: true, cancelable: true })}))`);

test("J and K move through the rows and an open plan's slices, Enter opens and Esc closes @smoke", async ({ page }) => {
  await page.goto(HUB);
  await settled(page);
  await expect(titleOf(page)).toBeVisible();
  await expect(keysOf(page)).toHaveText(/J and K move\s*Enter opens\s*Esc closes\s*\/ goes to the filters/);
  await expect(keysOf(page)).not.toContainText("goes to the box");
  // Without a box there is nothing for N to reach.
  expect(await taken(page, "n")).toBe(false);

  const stops = stopsOf(page);
  const count = await stops.count();
  expect(count).toBeGreaterThan(2);
  await page.keyboard.press("k");
  await expect(stops.first()).not.toBeFocused();
  for (let index = 0; index < count; index++) {
    await page.keyboard.press("j");
    await focused(stops.nth(index));
  }
  await page.keyboard.press("j");
  await focused(stops.last());
  await page.keyboard.press("k");
  await focused(stops.nth(count - 2));

  // Enter opens the plan, and J goes on through its slices to their links to the plan.
  await away(page);
  const title = titleOf(page);
  for (let index = 0; index < count; index++) {
    await page.keyboard.press("j");
    if (await title.and(page.locator(":focus")).count() === 1) break;
  }
  await focused(title);
  await page.keyboard.press("Enter");
  await expect(title).toHaveAttribute("aria-expanded", "true");
  const slices = slicesOf(page);
  await page.keyboard.press("j");
  await focused(slices.first());
  await page.keyboard.press("j");
  await focused(slices.nth(1));
  await page.keyboard.press("k");
  await focused(slices.first());
  await page.keyboard.press("k");
  await focused(title);

  // Esc from a slice closes the plan and returns the focus to its row. It is the Back button's close.
  await page.keyboard.press("j");
  await page.keyboard.press("Escape");
  await expect(title).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(HUB);
  await focused(title);
  expect(await taken(page, "Escape")).toBe(false);
  await page.goBack();
  await expect(page).not.toHaveURL(/plan=/);

  // Closing a second plan goes back to where the first one was opened, and still shows the row that keeps the focus.
  await page.goto(HUB);
  await settled(page);
  await titleOf(page).click();
  const bottom = page.locator("[data-plan] a[data-hub-stop][aria-expanded]").last();
  await bottom.click();
  await expect(bottom).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(bottom).toHaveAttribute("aria-expanded", "false");
  await focused(bottom);

  // The letter keys can be turned off, by keyboard too. The choice stays after a reload, and Esc and Enter go on.
  await page.goto(HUB);
  await settled(page);
  await page.getByRole("button", { name: "Turn keys off" }).focus();
  await page.keyboard.press("Enter");
  const turnOn = keysOf(page).getByRole("button", { name: "Turn on" });
  await focused(turnOn);
  await expect(keysOf(page)).toHaveText(/^Letter keys are off\.\s*Turn on$/);
  for (const key of ["j", "k", "/", "n"]) expect(await taken(page, key), key).toBe(false);
  await page.reload();
  await settled(page);
  await expect(turnOn).toBeVisible();
  expect(await taken(page, "j")).toBe(false);
  await titleOf(page).focus();
  await page.keyboard.press("Enter");
  await expect(titleOf(page)).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(titleOf(page)).toHaveAttribute("aria-expanded", "false");
  await turnOn.click();
  await expect(page.getByRole("button", { name: "Turn keys off" })).toBeFocused();
  // The button stands after every row, so K is the way back from it.
  await page.keyboard.press("k");
  await focused(stopsOf(page).last());
});

test("the keys stay quiet for typing, modifiers and questions, and each goes where it says", async ({ page }) => {
  await turnOn(page);
  await expect(keysOf(page)).toContainText("N goes to the box");
  const field = fieldOf(page);

  // N goes to the box without writing its letter, and in the box every key is only text.
  await away(page);
  await page.keyboard.press("n");
  await focused(field);
  await expect(field).toHaveValue("");
  await page.keyboard.type("jkn/");
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("jkn/");
  await focused(field);

  await field.fill("");
  await away(page);
  for (const held of ["ctrlKey", "altKey", "metaKey", "shiftKey", "isComposing"]) {
    for (const key of ["j", "k", "/", "n", "Escape"]) expect(await taken(page, key, { [held]: true }), `${held} ${key}`).toBe(false);
  }
  await expect(stopsOf(page).and(page.locator(":focus"))).toHaveCount(0);

  // A question over the page keeps every key.
  await page.evaluate("const dialog = document.createElement('dialog'); dialog.id = 'question'; document.body.append(dialog); dialog.showModal()");
  for (const key of ["j", "/", "n", "Escape"]) expect(await taken(page, key), key).toBe(false);
  await page.evaluate("document.querySelector('#question').remove()");
  expect(await taken(page, "j")).toBe(true);

  // A thread opens with Enter. A draft stays when Esc closes it, and Esc does nothing while the person types.
  const thread = threadOf(page, "Why does the receiver keep two copies of a feed?");
  const toggle = thread.locator("[data-hub-stop]");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const reply = thread.getByRole("textbox", { name: "Reply to this thread" });
  await reply.fill("Keep this");
  await reply.press("Escape");
  await reply.press("j");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(reply).toBeFocused();
  await reply.fill("Keep this");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await focused(toggle);
  await page.keyboard.press("Enter");
  await expect(reply).toHaveValue("Keep this");

  // With a plan and a thread open, Esc closes the one that holds the focus, and neither from elsewhere.
  await titleOf(page).click();
  await expect(titleOf(page)).toHaveAttribute("aria-expanded", "true");
  await away(page);
  expect(await taken(page, "Escape")).toBe(false);
  await slicesOf(page).first().focus();
  await page.keyboard.press("Escape");
  await expect(titleOf(page)).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await focused(titleOf(page));
  // Now one is open, so Esc closes it from any row.
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await focused(toggle);

  // "/" goes to the current type filter, under each of them, and to "Still open" while that hides the filter.
  for (const type of ["All", "Plans", "Recent activity", "Threads"]) {
    const filter = page.getByRole("navigation", { name: "Filter by type" }).getByRole("link", { name: new RegExp(`^${type}`) });
    await filter.click();
    await expect(filter).toHaveAttribute("aria-current", "true");
    await away(page);
    await page.keyboard.press("/");
    await focused(filter);
    const count = await stopsOf(page).count();
    expect(count, type).toBeGreaterThan(0);
    await page.keyboard.press("j");
    await focused(stopsOf(page).first());
  }
  const still = page.getByRole("navigation", { name: "Narrow the Hub" }).getByRole("link");
  await still.click();
  await expect(still).toHaveAttribute("aria-current", "true");
  await away(page);
  await page.keyboard.press("/");
  await focused(still);
});

test("an undated group is walked last, and the focus stays through a live update", async ({ page, demo }, testInfo) => {
  const section = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(section && isHubSection(section) && section.data.status === "available");
  const hub = section.data;
  const undated = { ...planNamed("old-idea.md", "An idea with no first day"), firstSeenAt: null, unreadableSlices: 0 };
  const show = (plans: typeof hub.plans) => {
    demo.data.sections.set({ name: `hub:${harbor}`, data: { ...hub, plans, slices: [...hub.slices, slice("old-idea/1", "proposed")] } });
  };
  show([...hub.plans, undated]);
  await page.goto(HUB);
  const last = page.getByRole("region", { name: "Start date unknown" }).locator("[data-hub-stop]").last();
  await expect(last).toHaveText(undated.title);
  // Recent activity shows once the kept items are read, and it is walked too.
  await expect(page.locator("[data-activity]").first()).toBeVisible();
  const count = await stopsOf(page).count();
  for (let index = 0; index < count; index++) await page.keyboard.press("j");
  await focused(last);

  show([...hub.plans, { ...undated, title: "An idea that got a new name" }]);
  await expect(last).toHaveText("An idea that got a new name");
  await focused(last);
  await page.keyboard.press("k");
  await focused(stopsOf(page).nth(count - 2));

  // The line that names the keys, and the visible focus, at the widths of the review. A narrow window has no Hub yet.
  for (const width of [390, 728, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${HUB}&plan=${PLAN}`);
    if (width === 390) {
      await expect(page.getByText("Open the Hub on your PC")).toBeVisible();
      await expect(keysOf(page)).toHaveCount(0);
    } else {
      await titleOf(page).focus();
      await page.keyboard.press("j");
      await focused(slicesOf(page).first());
      await expectSound(page, `hub keys at ${String(width)}px`);
    }
    await testInfo.attach(`hub-keys-focus-${String(width)}.png`, { body: await page.screenshot(), contentType: "image/png" });
    if (width === 390) continue;
    await keysOf(page).scrollIntoViewIfNeeded();
    await testInfo.attach(`hub-keys-line-${String(width)}.png`, { body: await page.screenshot(), contentType: "image/png" });
  }
});
